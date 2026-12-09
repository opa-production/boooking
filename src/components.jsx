import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from './store.jsx';
import { formatKES } from './data.js';
import { deliveryBadge } from './cars.js';
import logomarkUrl from './assets/logomark.svg';
import blueMarkUrl from './assets/blue.png';
import emptyVideo from './assets/empty.webm';
import {
  UserIcon,
  SuitcaseIcon,
  LogOutIcon,
  CheckIcon,
  ChevronDownIcon,
  HeartIcon,
  HeartOutlineIcon,
  ChatIcon,
  CreditCardIcon,
  BellIcon,
  CarIcon,
  ArrowLeftIcon,
  MailIcon,
  PhoneIcon,
  MapPinIcon,
  XBrandIcon,
  InstagramIcon,
  TikTokIcon,
  LinkedInIcon,
  WhatsAppIcon,
  SunIcon,
  MoonIcon,
  XIcon,
  SteeringIcon,
  UsersIcon,
  ClockIcon,
  SearchIcon,
} from './icons.jsx';

/** Floating back arrow, far left — shown on pages that have a page to go back to. */
export function BackButton({ to }) {
  const navigate = useNavigate();
  return (
    <button
      className="back-fab"
      aria-label="Go back"
      onClick={() => (to ? navigate(to) : navigate(-1))}
    >
      <ArrowLeftIcon size={20} />
    </button>
  );
}

/** Car photo: shimmer placeholder while loading, fade-in when ready,
 * icon fallback if the image fails. The frame always fills its parent so
 * object-fit: cover crops around the center instead of showing the top slice. */
export function CarPhoto({ car, index = 0, className, onClick }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = car.photos[index] || car.photos[0];
  const frameCls = className ? `${className} photo-frame` : 'photo-frame';
  const clickProps = onClick
    ? { onClick, role: 'button', tabIndex: 0, style: { cursor: 'zoom-in' } }
    : {};
  if (failed || !src) {
    return (
      <div className={frameCls} {...clickProps}>
        <div className="ph" style={{ background: 'linear-gradient(135deg, var(--skel-a), var(--skel-b))' }}>
          <CarIcon size={44} style={{ color: 'var(--text-faint)' }} />
        </div>
      </div>
    );
  }
  return (
    <div className={frameCls} {...clickProps}>
      {!loaded && <div className="img-skel" />}
      <img
        src={src}
        alt={car.name}
        loading="lazy"
        className={loaded ? 'loaded' : ''}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

/** Checkout progress indicator: Trip details → Payment → Confirmed.
 * `current` is 1-based; earlier steps render as done (check), later as pending. */
export function BookingSteps({ current }) {
  const steps = ['Trip details', 'Payment', 'Confirmed'];
  return (
    <div className="booking-steps" aria-label={`Step ${current} of ${steps.length}`}>
      {steps.map((label, i) => {
        const n = i + 1;
        const state = n < current ? 'done' : n === current ? 'active' : '';
        return (
          <React.Fragment key={label}>
            <div className={`bstep ${state}`}>
              <span className="bstep-dot">{n < current ? <CheckIcon size={14} /> : n}</span>
              <span className="bstep-label">{label}</span>
            </div>
            {i < steps.length - 1 && (
              <span className={`bstep-line${n < current ? ' done' : ''}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

/** Fixed bottom action bar for the key checkout steps (Reserve / Continue to
 * payment / Pay). Phones only — it keeps the primary CTA in reach without
 * scrolling down to the summary card. On desktop it's hidden (CSS) and the
 * in-card button is used instead. `info` is an optional left-side summary
 * (price / total); `children` is the button. */
export function StickyActionBar({ info, children }) {
  return (
    <div className="sticky-action-bar">
      {info && <div className="sab-info">{info}</div>}
      <div className="sab-action">{children}</div>
    </div>
  );
}

/** Reusable empty state. `variant="animation"` shows the empty.webm hero loop
 * (for full-page empties); `variant="compact"` shows an icon in a tinted circle
 * (for panels and inline empties). `action` is an optional button/link node. */
export function EmptyState({ variant = 'animation', icon, title, message, action }) {
  return (
    <div className={`empty-state${variant === 'compact' ? ' empty-state--compact' : ''}`}>
      {variant === 'animation' ? (
        <video className="empty-anim" src={emptyVideo} autoPlay loop muted playsInline />
      ) : (
        icon && <span className="empty-state-icon">{icon}</span>
      )}
      {title && <b>{title}</b>}
      {message && <p>{message}</p>}
      {action}
    </div>
  );
}

/** Shimmer placeholder card shown while the car list loads. */
export function CarCardSkeleton() {
  return (
    <div className="car-card" aria-hidden="true">
      <div className="car-photo">
        <div className="img-skel" />
      </div>
      <div className="car-body">
        <div className="skel-line" style={{ width: '62%' }} />
        <div className="skel-line" style={{ width: '38%' }} />
      </div>
    </div>
  );
}

/** Mastercard interlocking-circles mark (inline SVG, no asset needed). */
export function MastercardMark({ height = 21 }) {
  return (
    <svg
      className="mc-logo"
      style={{ height, width: (height * 36) / 22 }}
      viewBox="0 0 36 22"
      aria-label="Mastercard"
    >
      <circle cx="13" cy="11" r="10" fill="#eb001b" />
      <circle cx="23" cy="11" r="10" fill="#f79e1b" />
      <path d="M18 3.2a10 10 0 0 1 0 15.6 10 10 0 0 1 0-15.6z" fill="#ff5f00" />
    </svg>
  );
}

/** User avatar: profile photo from the API when set, initials otherwise. */
export function Avatar({ user, size = 36, fontSize }) {
  const [failed, setFailed] = useState(false);
  const initials =
    `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'A';
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: fontSize || Math.round(size * 0.36) }}
    >
      {user.avatarUrl && !failed ? (
        <img src={user.avatarUrl} alt={user.firstName} onError={() => setFailed(true)} />
      ) : (
        initials
      )}
    </span>
  );
}

export function CarCard({ car }) {
  const { wishlist, toggleWish } = useApp();
  const navigate = useNavigate();
  const wished = wishlist.has(car.id);
  const delivery = deliveryBadge(car);
  return (
    <Link to={`/cars/${car.id}`} className="car-card">
      <div className="car-photo">
        <CarPhoto car={car} />
        <button
          className="wish-btn"
          aria-label="Save to wishlist"
          onClick={(e) => {
            e.preventDefault();
            if (!toggleWish(car.id)) navigate('/login', { state: { next: '/' } });
          }}
        >
          <HeartIcon filled={wished} size={20} />
        </button>
      </div>
      <div className="car-body">
        <div className="car-title-row">
          <div className="car-title">{car.name}</div>
          <div className="rating">{car.rating ? `★ ${car.rating.toFixed(1)}` : 'New'}</div>
        </div>
        <div className="car-price">
          <b>{formatKES(car.pricePerDay)}</b> <span>/ day</span>
        </div>
        {(delivery || car.payOnPickupAvailable) && (
          <div className="car-perks">
            {delivery && (
              <span>
                <CarIcon size={13} /> {delivery}
              </span>
            )}
            {car.payOnPickupAvailable && (
              <span>
                <ClockIcon size={13} /> Pay on pickup
              </span>
            )}
          </div>
        )}
      </div>
    </Link>
  );
}

export function Toggle({ on, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`switch${on ? ' on' : ''}`}
      onClick={() => onChange(!on)}
    />
  );
}

function AccountMenu() {
  const { user, authPending, signOut } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  if (!user) {
    // A returning session is still hydrating — reserve the space but don't flash
    // "Log in" before we know whether they're signed in.
    if (authPending) return <span className="account-placeholder" aria-hidden="true" />;
    return (
      <Link to="/login" className="btn-primary" style={{ padding: '11px 24px' }}>
        Log in
      </Link>
    );
  }

  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <div className="account-wrap" ref={ref}>
      <button className="account-btn" onClick={() => setOpen((v) => !v)}>
        <Avatar user={user} />
        <span className="account-name">{user.firstName}</span>
        <ChevronDownIcon size={15} style={{ color: 'var(--hint)' }} />
      </button>
      {open && (
        <div className="account-menu">
          <div className="who">
            <b>{user.fullName || 'Your account'}</b>
            <span>{user.email || user.phone}</span>
          </div>
          <button className="menu-item" onClick={() => go('/profile')}>
            <UserIcon size={17} /> Profile
          </button>
          <button className="menu-item" onClick={() => go('/trips')}>
            <SuitcaseIcon size={17} /> My trips
          </button>
          <button className="menu-item" onClick={() => go('/chauffeurs')}>
            <UsersIcon size={17} /> Hire a driver
          </button>
          <button className="menu-item" onClick={() => go('/drive')}>
            <SteeringIcon size={17} /> Drive with Ardena
          </button>
          <button className="menu-item" onClick={() => go('/messages')}>
            <ChatIcon size={17} /> Messages
          </button>
          <button className="menu-item" onClick={() => go('/notifications')}>
            <BellIcon size={17} /> Notifications
          </button>
          <button className="menu-item" onClick={() => go('/wishlist')}>
            <HeartOutlineIcon size={17} /> Wishlist
          </button>
          <button className="menu-item" onClick={() => go('/payments')}>
            <CreditCardIcon size={17} /> Payment methods
          </button>
          <button
            className="menu-item danger"
            onClick={() => {
              setOpen(false);
              signOut();
              navigate('/');
            }}
          >
            <LogOutIcon size={17} /> Log out
          </button>
        </div>
      )}
    </div>
  );
}


const APP_BANNER_KEY = 'ardena.appBannerDismissed';

/** A small, friendly "keep going in the app" nudge — mobile only, dismissible,
 * and remembered so it never nags twice. Deep-links into the native Ardena app
 * (Android package com.ardena.client), falling back to the relevant store. */
export function AppBanner() {
  // null until we know we're on a phone and the user hasn't dismissed it.
  const [platform, setPlatform] = useState(null);

  useEffect(() => {
    let stored;
    try {
      stored = localStorage.getItem(APP_BANNER_KEY);
    } catch {
      stored = null;
    }
    if (stored === '1') return;
    const ua = navigator.userAgent || '';
    if (/android/i.test(ua)) setPlatform('android');
    else if (/iphone|ipad|ipod/i.test(ua)) setPlatform('ios');
  }, []);

  if (!platform) return null;

  // Android: open the app if it's installed (App Links), else land on Play.
  const androidHref =
    'intent://booking.ardena.co.ke/#Intent;scheme=https;package=com.ardena.client;' +
    'S.browser_fallback_url=' +
    encodeURIComponent('https://play.google.com/store/apps/details?id=com.ardena.client') +
    ';end';
  const href = platform === 'android' ? androidHref : 'https://apps.apple.com/app/id6772513965';

  const dismiss = () => {
    try {
      localStorage.setItem(APP_BANNER_KEY, '1');
    } catch {
      /* private mode — just hide for this session */
    }
    setPlatform(null);
  };

  return (
    <div className="app-banner" role="complementary" aria-label="Open in the Ardena app">
      <span className="app-banner-mark">
        <img src={blueMarkUrl} alt="" />
      </span>
      <div className="app-banner-copy">
        <b>Smoother in the app</b>
        <span>Book, pay and chat in a tap</span>
      </div>
      <a className="app-banner-open" href={href}>
        Open
      </a>
      <button className="app-banner-close" aria-label="Not now" onClick={dismiss}>
        <XIcon size={15} />
      </button>
    </div>
  );
}

/** Cars / Chauffeurs switch, shown in the header on phones only. */
function ModeSwitch() {
  const { pathname } = useLocation();
  const chauffeurs = pathname.startsWith('/chauffeurs') || pathname.startsWith('/driver-hires');
  // Only where it's a real choice: browsing cars or browsing drivers.
  if (pathname !== '/' && !chauffeurs) return null;
  return (
    <div className="mode-switch" role="tablist" aria-label="Browse">
      <Link to="/" role="tab" aria-selected={!chauffeurs} className={chauffeurs ? '' : 'active'}>
        <CarIcon size={15} /> Cars
      </Link>
      <Link
        to="/chauffeurs"
        role="tab"
        aria-selected={chauffeurs}
        className={chauffeurs ? 'active' : ''}
      >
        <UsersIcon size={15} /> Chauffeurs
      </Link>
    </div>
  );
}

export function Header() {
  // Flat at the top of the page; the shadow only appears once you scroll.
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`header${scrolled ? ' scrolled' : ''}`}>
      <div className="header-inner">
        <Link to="/" className="logo" aria-label="Ardena">
          <img src={logomarkUrl} alt="Ardena" className="logo-mark-img" />
        </Link>
        {/* Phones hide the nav links, so cars and chauffeurs get a switch up top. */}
        <ModeSwitch />
        <nav className="header-nav">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Browse cars
          </NavLink>
          <NavLink to="/trips" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            My trips
          </NavLink>
          <NavLink to="/chauffeurs" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Hire a driver
          </NavLink>
          <AccountMenu />
        </nav>
      </div>
    </header>
  );
}

// Routes that show the floating tab bar on phones and tablets. Screens with
// their own bottom bar (car page, checkout, chat) or a single task (sign-in)
// leave it out so nothing stacks at the bottom.
const TABBAR_ROUTES = [/^\/$/, /^\/chauffeurs$/, /^\/wishlist$/, /^\/trips$/, /^\/profile$/, /^\/notifications$/, /^\/payments$/];

/** Floating dark glass pill of icons (phones and tablets), the same tabs as the app. */
export function TabBar() {
  const { user } = useApp();
  const { pathname } = useLocation();
  if (!TABBAR_ROUTES.some((re) => re.test(pathname))) return null;

  const explore = pathname === '/' || pathname.startsWith('/chauffeurs');
  const tabs = [
    { to: '/', label: 'Explore', Icon: SearchIcon, active: explore },
    { to: '/wishlist', label: 'Wishlist', Icon: HeartOutlineIcon, active: pathname === '/wishlist' },
    { to: '/trips', label: 'Trips', Icon: SuitcaseIcon, active: pathname.startsWith('/trips') },
    { to: '/messages', label: 'Messages', Icon: ChatIcon, active: pathname === '/messages' },
    user
      ? { to: '/profile', label: 'Profile', Icon: UserIcon, active: pathname === '/profile' }
      : { to: '/login', label: 'Log in', Icon: UserIcon, active: false },
  ];

  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map(({ to, label, Icon, active }) => (
        <Link
          key={to}
          to={to}
          className={`tab${active ? ' active' : ''}`}
          aria-current={active ? 'page' : undefined}
          aria-label={label}
          title={label}
        >
          <Icon size={21} />
        </Link>
      ))}
    </nav>
  );
}
