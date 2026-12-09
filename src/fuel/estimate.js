// Ported from ardena-app src/utils/fuelEstimate.js; keep the two in step.
// Trip fuel estimate: a rough range for what fuel will cost on a renter's own
// trip, so they aren't surprised after they've booked.
//
// Where the numbers come from (see FUEL_ESTIMATE_API.md):
//   - engine size: the car's `engine_cc`, from the host or the backend's AI
//     lookup; 1500 cc when a car has none yet
//   - pump prices: GET /api/v1/fuel-prices for the car's town, falling back to
//     the built-in figures below for any fuel type it doesn't return
//   - road distance: GET /api/v1/route-distance (driving distance from
//     Mapbox, via the backend); straight-line × a road factor until it
//     answers, or when it can't
//
// It is always shown as a range and called an estimate, never a quote.

import { findCity } from './cities.js';

const API = 'https://api.ardena.xyz/api/v1';

// ─── Pump prices (KSh per litre / per kWh) ───────────────────────────────────
// Built-in figures: used until the backend answers, and for any fuel type it
// has no price for.
export const DEFAULT_PUMP_PRICES = {
  Petrol: 177,
  Diesel: 167,
  Hybrid: 177, // runs on petrol
  CNG: 150,
  Electric: 28, // per kWh, home/public charging blend
};

const priceCache = new Map(); // town -> Promise<prices>

/**
 * Today's prices for a town, merged over the built-in ones. Never throws: on
 * any failure it resolves to the built-in prices. Cached for the session.
 */
export function getPumpPrices(town) {
  const key = String(town || '').trim().toLowerCase();
  if (priceCache.has(key)) return priceCache.get(key);

  const load = (async () => {
    try {
      const q = key ? `?town=${encodeURIComponent(String(town).trim())}` : '';
      const res = await fetch(`${API}/fuel-prices` + q, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const got = {};
      Object.entries(data?.prices || {}).forEach(([fuel, price]) => {
        const n = Number(price);
        if (Number.isFinite(n) && n > 0) got[normaliseFuel(fuel)] = n;
      });
      if (got.Petrol && !got.Hybrid) got.Hybrid = got.Petrol;
      return { ...DEFAULT_PUMP_PRICES, ...got, live: Object.keys(got).length > 0 };
    } catch (_) {
      priceCache.delete(key); // try again next time
      return { ...DEFAULT_PUMP_PRICES, live: false };
    }
  })();
  priceCache.set(key, load);
  return load;
}

// Road distance is longer than a straight line. 1.25 lands close to the real
// figure on Kenyan intercity routes (Nakuru to Kisumu ≈ 185 km by road).
const ROAD_FACTOR = 1.25;

// How much worse (or better) than the book figure each driving style is.
export const DRIVING_STYLES = [
  { value: 'gentle', label: 'Gentle', factor: 0.92 },
  { value: 'mixed', label: 'Mixed', factor: 1 },
  { value: 'hard', label: 'Hard', factor: 1.15 },
];

// ─── Consumption by engine size ─────────────────────────────────────────────────
// Real-world km per litre for a typical car in each band. Diesels go further
// per litre at the same size; hybrids further still.
const PETROL_KM_PER_L = [
  [1000, 18],
  [1300, 16],
  [1500, 14.5],
  [1800, 13],
  [2000, 11.5],
  [2500, 10],
  [3000, 8.5],
  [4000, 7],
  [Infinity, 6],
];

const kmPerLitreFor = (cc, fuel) => {
  const band = PETROL_KM_PER_L.find(([max]) => cc <= max) || PETROL_KM_PER_L[PETROL_KM_PER_L.length - 1];
  const petrol = band[1];
  switch (fuel) {
    case 'Diesel': return petrol * 1.2;
    case 'Hybrid': return petrol * 1.5;
    case 'CNG': return petrol * 1.05;
    default: return petrol;
  }
};

// Electric cars: km per kWh, a little worse for bigger cars.
const kmPerKwhFor = (cc) => (cc && cc > 2000 ? 5 : 6.5);

/** "Petrol" from whatever the API sent ("petrol", "Super", "PETROL"…). */
export const normaliseFuel = (raw) => {
  const s = String(raw || '').toLowerCase();
  if (s.includes('diesel')) return 'Diesel';
  if (s.includes('hybrid')) return 'Hybrid';
  if (s.includes('electric') || s === 'ev') return 'Electric';
  if (s.includes('cng') || s === 'gas') return 'CNG';
  // "Gasoline" is how the API stores petrol.
  return 'Petrol';
};

// ─── Engine size ─────────────────────────────────────────────────────────────
const FALLBACK_CC = 1500;

/**
 * The car's engine size in cc and where it came from:
 * { cc, source: 'host' | 'estimated' | 'default' }. 'estimated' = the
 * backend's AI lookup; 'default' = the car has none yet, so a typical size.
 */
export function getEngineCc(car) {
  const given = Number(car?.engine_cc ?? car?.engine_capacity ?? car?.cc);
  if (Number.isFinite(given) && given > 0) {
    return { cc: given, source: car?.engine_cc_source === 'host' ? 'host' : 'estimated' };
  }
  return { cc: FALLBACK_CC, source: 'default' };
}

/** "1.5L" from 1500. */
export const formatEngine = (cc) => `${(Math.round(cc / 100) / 10).toFixed(1)}L`;

// ─── Engine size choices for hosts (listing flow and Edit car) ─────────────────
// Optional. A host who isn't sure picks "Not sure" and the backend looks it up.
export const ENGINE_NOT_SURE = 'Not sure';
const ENGINE_SIZES = [1000, 1300, 1500, 1800, 2000, 2500, 3000, 3500, 4000, 4500];
const engineOptionLabel = (cc) => (cc >= 4500 ? 'Above 4.0L' : `${formatEngine(cc)} (${cc} cc)`);

/** Picker labels: "Not sure", then "1.0L (1000 cc)" … "Above 4.0L". */
export const ENGINE_SIZE_OPTIONS = [ENGINE_NOT_SURE, ...ENGINE_SIZES.map(engineOptionLabel)];

/** The picker label for a stored cc (nearest choice), or '' when there's none. */
export const engineLabelFor = (cc) => {
  const n = Number(cc);
  if (!Number.isFinite(n) || n <= 0) return '';
  const nearest = ENGINE_SIZES.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
  return engineOptionLabel(nearest);
};

/** The cc for a picker label, or null for "Not sure". */
export const engineCcFromLabel = (label) => {
  const hit = ENGINE_SIZES.find((cc) => engineOptionLabel(cc) === label);
  return hit ?? null;
};

// ─── Distance ─────────────────────────────────────────────────────────────────
const haversineKm = (a, b) => {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** A town's position: the bundled city list first. */
export const placeFor = (name) => {
  const city = findCity(name);
  return city ? { name: city.name, lat: city.lat, lng: city.lng } : null;
};

/** Rough road km between two places ({lat, lng}), one way. */
export const roadKm = (from, to) => {
  if (!from || !to) return 0;
  return haversineKm(from, to) * ROAD_FACTOR;
};

// The backend rounds points to 2 decimals (about 1 km) and treats A to B and
// B to A as one route; the session cache keys the same way, so swapping the
// two places or reopening the page costs no request.
const routeCache = new Map(); // "a|b" -> Promise<number|null>
const pointKey = (p) => `${Number(p.lat).toFixed(2)},${Number(p.lng).toFixed(2)}`;

/**
 * Driving distance in km between two places ({lat, lng}), one way, or null
 * when the backend can't say (offline, no route, rate-limited…). Never throws.
 */
export function getRoadKm(from, to) {
  if (!from || !to) return Promise.resolve(null);
  const a = pointKey(from);
  const b = pointKey(to);
  if (a === b) return Promise.resolve(null);
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  if (routeCache.has(key)) return routeCache.get(key);

  const load = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const q = `?from=${encodeURIComponent(a)}&to=${encodeURIComponent(b)}`;
      const res = await fetch(`${API}/route-distance` + q, {
        headers: { accept: 'application/json' },
        signal: controller?.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const km = Number(data?.km);
      // A road is never shorter than the straight line; anything that is
      // came from the wrong place, so keep the app's own figure.
      const straight = haversineKm(from, to);
      if (data?.source !== 'routing' || !Number.isFinite(km) || km <= 0 || km < straight * 0.9) {
        if (data?.source === 'unavailable') routeCache.delete(key); // try again next time
        return null;
      }
      return km;
    } catch (_) {
      routeCache.delete(key); // try again next time
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  })();
  routeCache.set(key, load);
  return load;
}

// ─── The estimate ───────────────────────────────────────────────────────────────
const roundTo = (n, step) => Math.round(n / step) * step;

/**
 * @param {object} p
 * @param {number} p.km            total trip kilometres
 * @param {number} p.cc            engine size
 * @param {string} p.fuel          normalised fuel type
 * @param {number} p.pricePerUnit  KSh per litre (per kWh for electric)
 * @param {string} p.style         driving style value
 * @returns {{ low, high, units, unitLabel, efficiency, efficiencyLabel }}
 */
export function estimateTrip({ km, cc, fuel, pricePerUnit, style }) {
  const styleFactor = DRIVING_STYLES.find((s) => s.value === style)?.factor ?? 1;
  const electric = fuel === 'Electric';
  const efficiency = electric ? kmPerKwhFor(cc) : kmPerLitreFor(cc, fuel);

  const units = (km / efficiency) * styleFactor;
  const cost = units * pricePerUnit;

  // ±12%: traffic, hills, AC and passengers all move the real figure.
  return {
    low: roundTo(cost * 0.88, 50),
    high: roundTo(cost * 1.12, 50),
    units,
    unitLabel: electric ? 'kWh' : 'L',
    efficiency,
    efficiencyLabel: electric ? 'km/kWh' : 'km/L',
  };
}
