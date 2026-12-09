import React, { useEffect, useMemo, useRef, useState } from 'react';
import { COUNTRIES, PRIORITY_ISO, findCountry } from './countries.js';
import { CheckIcon, SearchIcon } from './icons.jsx';

/**
 * A country's flag as a small image. Emoji flags don't draw on Windows (they
 * show as two letters), so the picture comes from flagcdn, with the emoji as
 * the fallback if it can't load.
 */
export function Flag({ country, size = 22 }) {
  const [failed, setFailed] = useState(false);
  if (!country) return null;
  if (failed) {
    return (
      <span className="flag flag-emoji" style={{ fontSize: size * 0.8 }} aria-hidden="true">
        {country.flag}
      </span>
    );
  }
  const iso = country.iso2.toLowerCase();
  return (
    <img
      className="flag"
      src={`https://flagcdn.com/w40/${iso}.png`}
      srcSet={`https://flagcdn.com/w80/${iso}.png 2x`}
      width={size}
      height={Math.round(size * 0.72)}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

const PINNED = PRIORITY_ISO.map(findCountry).filter(Boolean);

const matches = (c, q) => {
  if (!q) return true;
  const digits = q.replace(/\D/g, '');
  return (
    c.name.toLowerCase().includes(q) ||
    c.iso2.toLowerCase() === q ||
    (digits && c.dial.startsWith(digits))
  );
};

/**
 * The country button that sits inside the phone field, and the searchable
 * list it opens: pinned East African countries first, then everyone A–Z.
 */
export default function CountryPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrapRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const q = query.trim().toLowerCase().replace(/^\+/, '');
  const rows = useMemo(() => {
    if (q) return COUNTRIES.filter((c) => matches(c, q)).map((c) => ({ c, key: c.iso2 }));
    return [
      ...PINNED.map((c) => ({ c, key: `p-${c.iso2}`, pinned: true })),
      ...COUNTRIES.map((c) => ({ c, key: c.iso2 })),
    ];
  }, [q]);

  useEffect(() => {
    if (!open) return undefined;
    setActive(0);
    searchRef.current?.focus();
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [open]);

  useEffect(() => setActive(0), [q]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (c) => {
    onChange(c);
    setOpen(false);
    setQuery('');
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(rows.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (rows[active]) choose(rows[active].c);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="cp" ref={wrapRef}>
      <button
        type="button"
        className="cp-btn"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Country code: ${value.name} +${value.dial}. Change`}
      >
        <Flag country={value} />
        <span className="cp-dial">+{value.dial}</span>
        <span className="cp-caret" aria-hidden="true" />
      </button>

      {open && (
        <div className="cp-pop" onKeyDown={onKeyDown}>
          <div className="cp-search">
            <SearchIcon size={16} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country or code"
              aria-label="Search country or code"
              autoComplete="off"
            />
          </div>
          <ul className="cp-list" role="listbox" ref={listRef} aria-label="Countries">
            {rows.length === 0 && <li className="cp-empty">No country matches “{query}”</li>}
            {rows.map(({ c, key, pinned }, i) => (
              <React.Fragment key={key}>
                {!q && i === PINNED.length && <li className="cp-divider" aria-hidden="true" />}
                <li
                  role="option"
                  aria-selected={c.iso2 === value.iso2}
                  data-active={i === active}
                  className={`cp-row${i === active ? ' active' : ''}${pinned ? ' pinned' : ''}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(c)}
                >
                  <Flag country={c} />
                  <span className="cp-name">{c.name}</span>
                  <span className="cp-code">+{c.dial}</span>
                  {c.iso2 === value.iso2 && <CheckIcon size={15} />}
                </li>
              </React.Fragment>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
