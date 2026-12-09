import React, { useEffect, useMemo, useRef, useState } from 'react';
import Dialog from './Dialog.jsx';
import { FuelIcon, MinusIcon, PlusIcon, SwapIcon } from './icons.jsx';
import { searchCities, cityLabel } from './fuel/cities.js';
import {
  DEFAULT_PUMP_PRICES,
  DRIVING_STYLES,
  estimateTrip,
  formatEngine,
  getEngineCc,
  getPumpPrices,
  getRoadKm,
  normaliseFuel,
  placeFor,
  roadKm,
} from './fuel/estimate.js';

// The car-page fuel estimate, as in the app (FuelEstimateScreen): the renter
// puts in where they're going and gets a rough range for the fuel bill.

const money = (n) => `KES ${Math.round(n).toLocaleString('en-KE')}`;

/** The card on the car page that opens the estimate. */
export function FuelEstimateCard({ car }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="fuel-card" onClick={() => setOpen(true)}>
        <span className="fuel-card-icon" aria-hidden="true">
          <FuelIcon size={22} />
        </span>
        <span className="fuel-card-text">
          <b>Going far?</b>
          <span>See roughly what fuel will cost for your trip.</span>
        </span>
        <span className="fuel-card-action">Estimate</span>
      </button>
      {open && <FuelEstimateDialog car={car} onClose={() => setOpen(false)} />}
    </>
  );
}

function Ring({ segments, low, high, label, emptyText }) {
  const total = segments.reduce((sum, s) => sum + s.km, 0);
  const r = 70;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="fuel-ring">
      <svg viewBox="0 0 180 180" width="180" height="180" aria-hidden="true">
        <circle cx="90" cy="90" r={r} fill="none" stroke="var(--divider)" strokeWidth="14" />
        {total > 0 &&
          segments
            .filter((s) => s.km > 0)
            .map((s) => {
              const len = (s.km / total) * circ;
              const el = (
                <circle
                  key={s.key}
                  cx="90"
                  cy="90"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="14"
                  strokeDasharray={`${Math.max(len - 3, 0)} ${circ}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 90 90)"
                  strokeLinecap="butt"
                />
              );
              offset += len;
              return el;
            })}
      </svg>
      <div className="fuel-ring-center">
        {low != null ? (
          <>
            <span className="fuel-ring-label">{label}</span>
            <b>{money(low)}</b>
            <span className="fuel-ring-high">to {money(high)}</span>
          </>
        ) : (
          <span className="fuel-ring-empty">{emptyText}</span>
        )}
      </div>
    </div>
  );
}

/** From and To in one block, like a maps app, with town suggestions below. */
function RouteFields({ from, to, onPick, onSwap }) {
  const [focused, setFocused] = useState(null);
  const [query, setQuery] = useState('');
  const results = useMemo(() => (focused && query.trim() ? searchCities(query, 5) : []), [focused, query]);
  const toRef = useRef(null);

  const choose = (city) => {
    const which = focused;
    onPick(which, city);
    setQuery('');
    setFocused(null);
    if (which === 'from' && !to) toRef.current?.focus();
    else document.activeElement?.blur();
  };

  const field = (key, value, placeholder, ref) => (
    <input
      ref={ref}
      className="route-input"
      value={focused === key ? query : value}
      placeholder={focused === key && value ? value : placeholder}
      onChange={(e) => setQuery(e.target.value)}
      onFocus={() => {
        setFocused(key);
        setQuery('');
      }}
      onBlur={() => setTimeout(() => setFocused((f) => (f === key ? null : f)), 150)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && results[0]) {
          e.preventDefault();
          choose(results[0]);
        }
      }}
      autoComplete="off"
      aria-label={placeholder}
    />
  );

  return (
    <div className="route-wrap">
      <div className="route-box">
        <div className="route-rail" aria-hidden="true">
          <span className="dot hollow" />
          <span className="line" />
          <span className="dot" />
        </div>
        <div className="route-fields">
          {field('from', from, 'Pickup town')}
          <span className="route-sep" />
          {field('to', to, 'Where to?', toRef)}
        </div>
        <button type="button" className="route-swap" onClick={onSwap} aria-label="Swap from and to">
          <SwapIcon size={18} />
        </button>
      </div>
      {results.length > 0 && (
        <ul className="route-results" role="listbox">
          {results.map((city) => (
            <li key={`${city.name}-${city.cc}-${city.lat}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(city)}
              >
                <b>{city.name}</b>
                <span>{city.country}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stepper({ label, value, onMinus, onPlus, minusDisabled }) {
  return (
    <div className="fuel-row">
      <span className="fuel-row-label">{label}</span>
      <div className="stepper">
        <button type="button" onClick={onMinus} disabled={minusDisabled} aria-label={`Less ${label}`}>
          <MinusIcon size={15} />
        </button>
        <b>{value}</b>
        <button type="button" onClick={onPlus} aria-label={`More ${label}`}>
          <PlusIcon size={15} />
        </button>
      </div>
    </div>
  );
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function FuelEstimateDialog({ car, onClose }) {
  const fuel = normaliseFuel(car.fuel);
  const electric = fuel === 'Electric';
  const carCity = String(car.city || '').trim();
  const carSpot = car.latitude != null && car.longitude != null ? { lat: Number(car.latitude), lng: Number(car.longitude) } : null;
  const engine = useMemo(() => getEngineCc({ engine_cc: car.engineCc, engine_cc_source: car.engineCcSource }), [car]);

  const [from, setFrom] = useState({ name: carCity, place: placeFor(carCity) || carSpot });
  const [to, setTo] = useState({ name: '', place: null });
  const [trip, setTrip] = useState('round');
  const [localKm, setLocalKm] = useState(20);
  const [style, setStyle] = useState('mixed');
  const [price, setPrice] = useState(DEFAULT_PUMP_PRICES[fuel]);
  const [showNote, setShowNote] = useState(false);
  const priceTouched = useRef(false);

  // Today's pump price for the car's town, unless the renter has set their own.
  useEffect(() => {
    let live = true;
    getPumpPrices(carCity).then((prices) => {
      if (live && !priceTouched.current && prices[fuel]) setPrice(prices[fuel]);
    });
    return () => {
      live = false;
    };
  }, [carCity, fuel]);

  // Road distance once the backend answers; a straight-line guess until then.
  const [routed, setRouted] = useState(null);
  const routeKey =
    from.place && to.place
      ? [from.place, to.place].map((p) => `${Number(p.lat).toFixed(2)},${Number(p.lng).toFixed(2)}`).sort().join('|')
      : '';
  useEffect(() => {
    if (!routeKey) return undefined;
    let live = true;
    getRoadKm(from.place, to.place).then((km) => {
      if (live && km) setRouted({ key: routeKey, km });
    });
    return () => {
      live = false;
    };
  }, [routeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const oneWayKm = routed && routed.key === routeKey ? routed.km : roadKm(from.place, to.place);
  const tripKm = oneWayKm * (trip === 'round' ? 2 : 1) + localKm;
  const result = oneWayKm > 0 ? estimateTrip({ km: tripKm, cc: engine.cc, fuel, pricePerUnit: price, style }) : null;

  const segments = [
    { key: 'there', label: 'There', km: oneWayKm, color: 'var(--primary)' },
    { key: 'back', label: 'Back', km: trip === 'round' ? oneWayKm : 0, color: '#16181d' },
    { key: 'around', label: 'Around', km: localKm, color: '#f5a524' },
  ];

  const onPick = (which, city) => {
    const next = { name: cityLabel(city), place: { lat: city.lat, lng: city.lng } };
    (which === 'from' ? setFrom : setTo)(next);
  };

  const setOwnPrice = (fn) => {
    priceTouched.current = true;
    setPrice(fn);
  };

  return (
    <Dialog open onClose={onClose} title="Fuel estimate">
      <p className="fuel-sub">
        {[car.year, car.name].filter(Boolean).join(' ')} · {formatEngine(engine.cc)} {fuel}
      </p>

      <Ring
        segments={segments}
        low={result?.low ?? null}
        high={result?.high ?? null}
        label={electric ? 'Charging, roughly' : 'Fuel, roughly'}
        emptyText="Where are you going?"
      />
      {result && (
        <>
          <div className="fuel-legend">
            {segments
              .filter((s) => s.km > 0)
              .map((s) => (
                <span key={s.key}>
                  <i style={{ background: s.color }} />
                  {s.label} <b>{Math.round(s.km)} km</b>
                </span>
              ))}
          </div>
          <p className="fuel-total">
            {Math.round(tripKm)} km in all · about {Math.round(result.units)} {result.unitLabel}
          </p>
        </>
      )}

      <div className="fuel-block">
        <RouteFields
          from={from.name}
          to={to.name}
          onPick={onPick}
          onSwap={() => {
            setFrom(to);
            setTo(from);
          }}
        />
        <Segmented
          label="Trip"
          value={trip}
          onChange={setTrip}
          options={[
            { value: 'one', label: 'One way' },
            { value: 'round', label: 'Round trip' },
          ]}
        />
      </div>

      <div className="fuel-block">
        <Stepper
          label="Driving around there"
          value={`${localKm} km`}
          onMinus={() => setLocalKm((k) => Math.max(0, k - 10))}
          onPlus={() => setLocalKm((k) => k + 10)}
          minusDisabled={localKm <= 0}
        />
        <Stepper
          label={electric ? 'Price per kWh' : 'Price per litre'}
          value={money(price)}
          onMinus={() => setOwnPrice((p) => Math.max(1, Math.round(p) - 1))}
          onPlus={() => setOwnPrice((p) => Math.round(p) + 1)}
          minusDisabled={price <= 1}
        />
        <div className="fuel-row stacked">
          <span className="fuel-row-label">How you drive</span>
          <Segmented
            label="How you drive"
            value={style}
            onChange={setStyle}
            options={DRIVING_STYLES.map(({ value, label }) => ({ value, label }))}
          />
        </div>
      </div>

      <button type="button" className="fuel-note-toggle" onClick={() => setShowNote((v) => !v)} aria-expanded={showNote}>
        An estimate, not a quote
      </button>
      {showNote && (
        <p className="fuel-note">
          Worked out from the car&apos;s engine size{engine.source === 'default' ? ' (a typical one, as this car has none listed yet)' : ''},
          the road distance and today&apos;s pump price. Traffic, hills, the AC and passengers all move the real figure, so
          it&apos;s shown as a range. Fuel is paid by you and isn&apos;t part of the booking price.
        </p>
      )}
    </Dialog>
  );
}
