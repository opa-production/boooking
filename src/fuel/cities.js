// Search over the bundled African city list (src/data/cities.js): instant,
// offline, no API key. Kenya first, then larger places.

import { CITIES, COUNTRY_NAMES } from './cities-data.js';

/** Lowercase, no accents or punctuation, single spaces, no trailing "city". */
export const normalizeTown = (s) => String(s || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\s+city$/, '');

const rows = CITIES.map(([name, cc, lat, lng, population]) => ({
  name,
  cc,
  country: COUNTRY_NAMES[cc] || cc,
  lat,
  lng,
  population,
  key: normalizeTown(name),
}));

const toCity = ({ key, ...city }) => city;

/**
 * Up to `limit` cities for what's been typed: names that start with it first,
 * then names with a later word that does ("salaam" → Dar es Salaam).
 */
export function searchCities(query, limit = 6) {
  const q = normalizeTown(query);
  if (!q) return [];
  const starts = [];
  const words = [];
  for (const r of rows) {
    if (r.key.startsWith(q)) starts.push(r);
    else if (r.key.split(' ').some((w) => w.startsWith(q))) words.push(r);
    if (starts.length >= limit) break;
  }
  return [...starts, ...words].slice(0, limit).map(toCity);
}

/** The listed city with this name (any case/accents), or null. */
export function findCity(name) {
  const k = normalizeTown(name);
  if (!k) return null;
  const hit = rows.find((r) => r.key === k);
  return hit ? toCity(hit) : null;
}

/** "Nairobi" for Kenyan towns, "Kampala, Uganda" elsewhere. */
export const cityLabel = (city) => (city.cc === 'KE' ? city.name : `${city.name}, ${city.country}`);
