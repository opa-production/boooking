import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  NAKURU_LOCATIONS,
  DAMAGE_WAIVER_PRICE_PER_DAY,
  formatKES,
  daysBetween,
  addDays,
} from '../data.js';
import { useCar, unavailableDateSet, deliveryFeeLabel } from '../cars.js';
import { getPendingDriverHire, clearPendingDriverHire } from '../driverHandoff.js';
import { getCarAvailability, NTSA_LICENCE_CHECK } from '../api.js';
import { useApp } from '../store.jsx';
import { CarPhoto, Toggle, BackButton, BookingSteps, StickyActionBar } from '../components.jsx';
import { DateRangeCalendar, fmtShort } from '../Calendar.jsx';
import Dialog from '../Dialog.jsx';
import BookingGate from '../BookingGate.jsx';
import VerifyDialog from '../Verify.jsx';
import { missingForBooking, ageFromDob, saveBookingDraft, takeBookingDraft } from '../readiness.js';
import {
  CalendarIcon,
  MapPinIcon,
  SteeringIcon,
  UsersIcon,
  PhoneIcon,
  CarIcon,
  CreditCardIcon,
  ClockIcon,
  XIcon,
} from '../icons.jsx';

const TIMES = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '16:00', '18:00'];

// Only the damage waiver is charged today (flat KES 250/day server-side);
// premium tiers land later, so the card is visible but not selectable yet.
const PROTECTION_OPTIONS = [
  {
    id: 'basic',
    name: 'Basic protection',
    price: 'Included',
    desc: 'Comprehensive insurance with every trip. You stay responsible for accidental damage up to the excess.',
  },
  {
    id: 'waiver',
    name: 'Damage waiver',
    price: `${formatKES(DAMAGE_WAIVER_PRICE_PER_DAY)}/day`,
    desc: 'Reduces your responsibility for accidental damage. Theft protection included.',
    tag: 'Popular',
  },
  {
    id: 'premium',
    name: 'Premium protection',
    price: 'Coming soon',
    desc: 'Lowest damage responsibility and priority roadside assistance.',
    disabled: true,
  },
];

export default function Booking() {
  const { id } = useParams();
  const { car, loading, error } = useCar(id);

  if (loading) {
    return (
      <div className="page">
        <div className="container">
          <div className="booking-layout" aria-hidden="true">
            <div className="form-card">
              {Array.from({ length: 4 }, (_, i) => (
                <div className="field" key={i}>
                  <div className="skel-line" style={{ width: '32%', height: 12, marginTop: 0 }} />
                  <div className="skel-line" style={{ width: '100%', height: 46 }} />
                </div>
              ))}
            </div>
            <aside className="side-sticky">
              <div className="form-card">
                <div className="skel-line" style={{ width: '55%', height: 20, marginTop: 0 }} />
                <div className="skel-line" style={{ width: '100%', height: 130 }} />
                <div
                  className="skel-line"
                  style={{ width: '100%', height: 46, marginTop: 20 }}
                />
              </div>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  if (error || !car) {
    return (
      <div className="page container">
        <div className="empty">
          {error ? `Couldn't load this car — ${error}.` : 'Car not found.'}{' '}
          <Link to="/">Back to browsing</Link>
        </div>
      </div>
    );
  }

  return <BookingForm car={car} />;
}

function BookingForm({ car }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, kyc } = useApp();
  // The form as it was before the renter stepped away to finish their profile.
  const [draft] = useState(() => takeBookingDraft(car.id) || {});
  const [gateOpen, setGateOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [ageOpen, setAgeOpen] = useState(false);
  // Set when the flow should carry on after the profile changes (back from the
  // profile page, or an ID check just passed); runs once `user` has updated.
  const [resume, setResume] = useState(Boolean(location.state?.resume));
  // ID photos with an Ardena admin (Dojah couldn't decide): booking waits for them.
  const idCheckWaiting = Boolean(kyc && kyc.status !== 'approved' && kyc.awaiting_review);
  const minDays = car.minRentalDays;

  // A saved draft's dates only count while they're still in the future.
  const draftDates = draft.pickupDate && draft.pickupDate > addDays(new Date(), 0);
  const [pickupDate, setPickupDate] = useState(
    draftDates ? draft.pickupDate : addDays(new Date(), 1)
  );
  const [dropoffDate, setDropoffDate] = useState(
    draftDates ? draft.dropoffDate : addDays(new Date(), 1 + minDays)
  );
  // Which row's editor is open: dates | handoff | drive | protection | pay | notes
  const [editing, setEditing] = useState(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [pickupTime, setPickupTime] = useState(draft.pickupTime || '10:00');
  const [dropoffTime, setDropoffTime] = useState(draft.dropoffTime || '10:00');
  const [sameDropoff, setSameDropoff] = useState(draft.sameDropoff ?? true);
  const [dropoffLocation, setDropoffLocation] = useState(draft.dropoffLocation || '');
  const [driveType, setDriveType] = useState(
    draft.driveType && car.driveTypes.includes(draft.driveType)
      ? draft.driveType
      : car.driveTypes.length === 1
        ? car.driveTypes[0]
        : null
  );
  // Sensible defaults, still switchable: basic protection + self check-in.
  const [protection, setProtection] = useState(draft.protection || 'basic');
  const [checkIn, setCheckIn] = useState(draft.checkIn || 'self');
  const damageWaiver = protection === 'waiver';
  const [notes, setNotes] = useState(draft.notes || '');
  const [unavailable, setUnavailable] = useState(() => new Set());
  // Pickup at the host's spot, or delivered to the renter (and collected from there).
  const [handoff, setHandoff] = useState(
    draft.handoff === 'delivery' && car.deliveryAvailable ? 'delivery' : 'pickup'
  );
  const [deliveryCity, setDeliveryCity] = useState(
    draft.deliveryCity || (car.deliveryCities.length === 1 ? car.deliveryCities[0].city : '')
  );
  const [deliveryAddress, setDeliveryAddress] = useState(draft.deliveryAddress || '');
  // { latitude, longitude } from "Use my current location"
  const [pin, setPin] = useState(draft.pin || null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');
  const [paymentMode, setPaymentMode] = useState(draft.paymentMode || 'full');
  // A driver hired first (Ardena Chauffeurs) who will drive this car.
  const [driverHire, setDriverHire] = useState(getPendingDriverHire);
  const delivering = handoff === 'delivery';
  const deliveryChoice = car.deliveryCities.find((d) => d.city === deliveryCity) || null;

  // Grey out already-booked / blocked days for the next four months.
  useEffect(() => {
    let on = true;
    getCarAvailability(car.id, addDays(new Date(), 0), addDays(new Date(), 120))
      .then((availability) => {
        if (on) setUnavailable(unavailableDateSet(availability));
      })
      .catch(() => {
        /* calendar simply shows all days as selectable */
      });
    return () => {
      on = false;
    };
  }, [car.id]);

  const days = dropoffDate ? daysBetween(pickupDate, dropoffDate) : 0;

  const rangeBlocked = useMemo(() => {
    if (!dropoffDate) return false;
    for (let d = pickupDate; d < dropoffDate; d = addDays(d, 1)) {
      if (unavailable.has(d)) return true;
    }
    return false;
  }, [pickupDate, dropoffDate, unavailable]);

  // An estimate to choose with; the payment page shows the server's own figures.
  const pricing = useMemo(() => {
    const subtotal = days * car.pricePerDay;
    const waiver = damageWaiver ? days * DAMAGE_WAIVER_PRICE_PER_DAY : 0;
    const deposit = car.deposit || 0;
    const deliveryFee = delivering && deliveryChoice ? deliveryChoice.fee : 0;
    return { subtotal, waiver, deposit, deliveryFee, total: subtotal + waiver + deposit + deliveryFee };
  }, [car, days, damageWaiver, delivering, deliveryChoice]);

  const tooShort = Boolean(dropoffDate) && days < minDays;
  const dropoffPoint = sameDropoff ? car.locationName : dropoffLocation;
  const splitPay = paymentMode === 'pay_on_pickup';
  const totalLabel = splitPay ? 'Trip total' : 'Total due now';

  // Asked only on tap; the server turns the coordinates into an address.
  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setLocateError('Your browser can’t share your location. Type the address instead.');
      return;
    }
    setLocating(true);
    setLocateError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPin({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setLocateError(
          err.code === 1
            ? 'Location is blocked for this site. Allow it, or type the address.'
            : 'Couldn’t get your location. Type the address instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  // Everything blocking "Continue to payment", so the button can say why.
  const missing = [];
  if (!dropoffDate) missing.push('trip dates');
  else if (tooShort) missing.push(`at least ${minDays} day${minDays > 1 ? 's' : ''}`);
  if (rangeBlocked) missing.push('available dates');
  if (delivering) {
    if (!deliveryChoice) missing.push('a delivery city');
    if (!deliveryAddress.trim() && !pin) missing.push('a delivery address');
  } else if (!dropoffPoint) missing.push('a drop-off point');
  if (!driveType) missing.push('drive type');
  if (!protection) missing.push('protection');
  if (!checkIn) missing.push('check-in');
  if (idCheckWaiting) missing.push('your ID check to finish');
  const canContinue = missing.length === 0;
  // Self-drive with no hired driver: the licence is checked with NTSA at payment.
  const selfDrive = driveType === 'self' && !driverHire;

  const currentDraft = () => ({
    pickupDate,
    dropoffDate,
    pickupTime,
    dropoffTime,
    sameDropoff,
    dropoffLocation,
    driveType,
    protection,
    checkIn,
    notes,
    handoff,
    deliveryCity,
    deliveryAddress,
    pin,
    paymentMode,
  });

  const goFinishProfile = () => {
    saveBookingDraft(car.id, currentDraft());
    navigate('/profile', { state: { returnTo: `/book/${car.id}` } });
  };

  // "Continue to payment": first make sure the account can book at all, so the
  // renter learns what's missing here, with a way to fix it, not as an error later.
  const tryContinue = () => {
    if (!canContinue) return;
    if (missingForBooking(user, kyc).length) {
      setGateOpen(true);
      return;
    }
    const age = ageFromDob(user?.dob);
    if (car.minAge && age != null && age < car.minAge) {
      setAgeOpen(true);
      return;
    }
    continueToPayment();
  };

  useEffect(() => {
    // Wait for the ID check status too, or a verified renter is sent round again.
    if (!resume || !user || kyc === undefined) return;
    setResume(false);
    // Clear the flag from history so Back/refresh doesn't fire it again.
    if (location.state?.resume) navigate('.', { replace: true, state: {} });
    tryContinue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume, user, kyc]);

  const continueToPayment = () => {
    navigate('/pay', {
      state: {
        draft: currentDraft(),
        car,
        pickupDate,
        pickupTime,
        dropoffDate,
        dropoffTime,
        pickupLocation: car.locationName,
        dropoffLocation: dropoffPoint,
        delivery: delivering
          ? {
              city: deliveryChoice.city,
              address: deliveryAddress.trim() || null,
              ...(pin || {}),
              source: pin ? 'current_location' : 'typed',
            }
          : null,
        paymentMode,
        chauffeurBookingId: driverHire?.id || null,
        driverName: driverHire?.name || null,
        driveType,
        damageWaiver,
        checkIn,
        notes,
        days,
        ...pricing,
      },
    });
  };

  const protectionChoice = PROTECTION_OPTIONS.find((o) => o.id === protection);
  const driveLabel = driveType === 'self' ? 'Self drive' : driveType === 'chauffeur' ? 'With chauffeur' : null;
  const checkInLabel = checkIn === 'assisted' ? 'Assisted by host' : 'Self check-in';
  const datesLabel = dropoffDate
    ? `${fmtShort(pickupDate)}, ${pickupTime} – ${fmtShort(dropoffDate)}, ${dropoffTime}`
    : `${fmtShort(pickupDate)} – add a return date`;
  const handoffLabel = delivering
    ? deliveryChoice
      ? `Delivered in ${deliveryChoice.city}${deliveryAddress.trim() ? ` · ${deliveryAddress.trim()}` : pin ? ' · your location' : ''}`
      : 'Delivery: choose a city and address'
    : `${car.locationName}, ${car.city}${sameDropoff ? ' · return here' : dropoffLocation ? ` · return at ${dropoffLocation}` : ''}`;
  const close = () => setEditing(null);

  return (
    <div className="page booking-page checkout">
      <div className="container checkout-wrap">
        <BackButton to={`/cars/${car.id}`} />
        <BookingSteps current={1} />

        <h1 className="checkout-title">Confirm and book</h1>

        <div className="co-card">
          <div className="co-car">
            <CarPhoto car={car} className="co-pic" />
            <div>
              <b>{car.name}</b>
              <span className="co-meta">
                {car.rating ? `★ ${car.rating.toFixed(1)} · ` : ''}
                {formatKES(car.pricePerDay)} / day
              </span>
            </div>
          </div>

          <Row
            label="Dates"
            value={`${datesLabel}${days ? ` · ${days} day${days === 1 ? '' : 's'}` : ''}`}
            onChange={() => setEditing('dates')}
            warn={
              tooShort
                ? `This car needs at least ${minDays} day${minDays > 1 ? 's' : ''}.`
                : rangeBlocked
                ? 'Some of these days are already booked.'
                : null
            }
          />
          <Row
            label={delivering ? 'Delivery' : 'Pickup'}
            value={handoffLabel}
            onChange={() => setEditing('handoff')}
            warn={!delivering && !sameDropoff && !dropoffLocation ? 'Choose where you’ll return the car.' : null}
          />
          <Row
            label="Driving"
            value={driveLabel ? `${driveLabel} · ${checkInLabel}` : 'Choose self drive or a chauffeur'}
            onChange={() => setEditing('drive')}
            action={driveLabel ? 'Change' : 'Choose'}
          />
          <Row
            label="Protection"
            value={`${protectionChoice?.name} · ${protectionChoice?.price}`}
            onChange={() => setEditing('protection')}
          />
          {car.payOnPickupAvailable && (
            <Row
              label="How you pay"
              value={splitPay ? 'Part now, the rest at pickup' : 'Pay in full now'}
              onChange={() => setEditing('pay')}
            />
          )}
          <Row
            label="Special requests"
            value={notes.trim() || 'None'}
            onChange={() => setEditing('notes')}
            action={notes.trim() ? 'Edit' : 'Add'}
          />
          <Row
            label="Total price"
            value={formatKES(pricing.total)}
            strong
            onChange={() => setShowBreakdown((v) => !v)}
            action={showBreakdown ? 'Hide' : 'Details'}
          />
          {showBreakdown && (
            <div className="breakdown co-breakdown">
              <div className="row">
                <span>
                  {formatKES(car.pricePerDay)} × {days} day{days === 1 ? '' : 's'}
                </span>
                <span>{formatKES(pricing.subtotal)}</span>
              </div>
              {damageWaiver && (
                <div className="row">
                  <span>Damage waiver</span>
                  <span>{formatKES(pricing.waiver)}</span>
                </div>
              )}
              {pricing.deposit > 0 && (
                <div className="row">
                  <span>Refundable deposit</span>
                  <span>{formatKES(pricing.deposit)}</span>
                </div>
              )}
              {delivering && deliveryChoice && (
                <div className="row">
                  <span>Delivery &amp; collection</span>
                  <span>{deliveryFeeLabel(deliveryChoice)}</span>
                </div>
              )}
              <div className="row total">
                <span>{totalLabel}</span>
                <span>{formatKES(pricing.total)}</span>
              </div>
              {pricing.deposit > 0 && (
                <p className="breakdown-note">The deposit is refunded to you after the trip.</p>
              )}
              {splitPay && (
                <p className="breakdown-note">Exact amounts for now and at pickup are on the next step.</p>
              )}
            </div>
          )}
        </div>

        {driverHire && (
          <div className="co-note">
            <UsersIcon size={16} />
            <span>
              <b>{driverHire.name || 'Your Ardena driver'}</b> will drive this car, so you don’t need a
              driving licence for this booking.
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Book without this driver"
              onClick={() => {
                clearPendingDriverHire();
                setDriverHire(null);
              }}
            >
              <XIcon size={14} />
            </button>
          </div>
        )}

        {idCheckWaiting && (
          <div className="co-note">
            <span>
              <b>We&apos;re verifying your ID.</b> You can book as soon as it&apos;s done; we&apos;ll text
              and email you, usually within a few hours.
            </span>
          </div>
        )}

        <p className="co-fine">
          {car.minAge ? <>Drivers must be {car.minAge} or older. </> : null}
          {selfDrive
            ? NTSA_LICENCE_CHECK
              ? 'Before you pay, we check your ID and driving licence with NTSA. You only do it once.'
              : 'Before you pay, we check your ID and ask for your driving licence details. You only do it once.'
            : 'We confirm your ID before your first trip. You only do it once.'}
        </p>

        <button
          className="btn-primary btn-block cta-desktop-only co-cta"
          disabled={!canContinue}
          onClick={tryContinue}
        >
          Continue to payment
        </button>
        {!canContinue && (
          <p className="missing-hint">
            Still needed: <b>{missing.join(' · ')}</b>
          </p>
        )}
      </div>

      {/* ---------- editors, one per row ---------- */}
      <Dialog open={editing === 'dates'} onClose={close} title="Trip dates">
        <div className="co-cal">
          <DateRangeCalendar
            start={pickupDate}
            end={dropoffDate}
            minDate={addDays(new Date(), 1)}
            disabledDates={unavailable}
            onChange={(st, en) => {
              setPickupDate(st);
              setDropoffDate(en);
            }}
          />
        </div>
        <div className="two-col">
          <div className="field">
            <label>Pickup time</label>
            <div className="control">
              <select value={pickupTime} onChange={(e) => setPickupTime(e.target.value)}>
                {TIMES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label>Return time</label>
            <div className="control">
              <select value={dropoffTime} onChange={(e) => setDropoffTime(e.target.value)}>
                {TIMES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
        {(tooShort || rangeBlocked) && (
          <p className="co-warn">
            {tooShort
              ? `This car needs at least ${minDays} day${minDays > 1 ? 's' : ''}. Pick a later return date.`
              : 'Some of those days are already booked. Choose dates around the greyed-out ones.'}
          </p>
        )}
        <button className="btn-dark btn-block" onClick={close} disabled={!dropoffDate}>
          Done
        </button>
      </Dialog>

      <Dialog open={editing === 'handoff'} onClose={close} title="Getting the car">
        {car.deliveryAvailable && (
          <div className="seg co-seg">
            <button type="button" className={`choice-btn${!delivering ? ' selected' : ''}`} onClick={() => setHandoff('pickup')}>
              <MapPinIcon size={16} /> Pickup
            </button>
            <button type="button" className={`choice-btn${delivering ? ' selected' : ''}`} onClick={() => setHandoff('delivery')}>
              <CarIcon size={16} /> Delivery
            </button>
          </div>
        )}
        {delivering ? (
          <>
            <div className="field">
              <label>Delivery city</label>
              <div className="control">
                <select value={deliveryCity} onChange={(e) => setDeliveryCity(e.target.value)}>
                  <option value="">Choose a city…</option>
                  {car.deliveryCities.map((d) => (
                    <option key={d.city} value={d.city}>
                      {d.city} · {deliveryFeeLabel(d)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label>Delivery address</label>
              <div className="control">
                <MapPinIcon size={17} style={{ color: 'var(--hint)' }} />
                <input
                  placeholder={pin ? 'Add a note, e.g. Gate B, blue building' : 'Street, building or landmark'}
                  value={deliveryAddress}
                  maxLength={500}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                />
              </div>
              <div className="locate-row">
                {pin ? (
                  <span className="locate-done">
                    <MapPinIcon size={14} /> Using your current location
                    <button type="button" className="link" onClick={() => setPin(null)} aria-label="Stop using my location">
                      <XIcon size={13} />
                    </button>
                  </span>
                ) : (
                  <button type="button" className="link" onClick={useMyLocation} disabled={locating}>
                    {locating ? 'Finding you…' : 'Use my current location'}
                  </button>
                )}
              </div>
              {locateError && <span className="field-error">{locateError}</span>}
            </div>
            <p className="co-fine left">Delivered to you and collected from the same address at the end of the trip.</p>
          </>
        ) : (
          <>
            <div className="co-static">
              <MapPinIcon size={17} />
              <span>
                <b>Pickup at the host&apos;s spot</b>
                {car.locationName}, {car.city}
              </span>
            </div>
            <div className="toggle-row">
              <div className="t-label">
                <b>Return to the same place</b>
                <span>Drop the car where you picked it up</span>
              </div>
              <Toggle on={sameDropoff} onChange={setSameDropoff} />
            </div>
            {!sameDropoff && (
              <div className="field">
                <div className="control">
                  <select value={dropoffLocation} onChange={(e) => setDropoffLocation(e.target.value)}>
                    <option value="">Choose a drop-off point…</option>
                    {NAKURU_LOCATIONS.map((l) => (
                      <option key={l.id} value={l.name}>
                        {l.name} — {l.address}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </>
        )}
        <button className="btn-dark btn-block" onClick={close}>
          Done
        </button>
      </Dialog>

      <Dialog open={editing === 'drive'} onClose={close} title="Driving">
        <div className="field">
          <label>Who drives</label>
          <div className="seg co-seg">
            {car.driveTypes.map((t) => (
              <button key={t} type="button" className={`choice-btn${driveType === t ? ' selected' : ''}`} onClick={() => setDriveType(t)}>
                {t === 'self' ? (
                  <>
                    <SteeringIcon size={16} /> Self drive
                  </>
                ) : (
                  <>
                    <UsersIcon size={16} /> With chauffeur
                  </>
                )}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Check-in</label>
          <div className="seg co-seg">
            <button type="button" className={`choice-btn${checkIn === 'self' ? ' selected' : ''}`} onClick={() => setCheckIn('self')}>
              <PhoneIcon size={16} /> Self check-in
            </button>
            <button type="button" className={`choice-btn${checkIn === 'assisted' ? ' selected' : ''}`} onClick={() => setCheckIn('assisted')}>
              <UsersIcon size={16} /> Assisted by host
            </button>
          </div>
        </div>
        <button className="btn-dark btn-block" onClick={close} disabled={!driveType}>
          Done
        </button>
      </Dialog>

      <Dialog open={editing === 'protection'} onClose={close} title="Protection">
        <div className="protect-list">
          {PROTECTION_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={opt.disabled}
              className={`protect-card${protection === opt.id ? ' selected' : ''}${opt.disabled ? ' disabled' : ''}`}
              onClick={() => !opt.disabled && setProtection(opt.id)}
            >
              <span className="radio-dot" />
              <span className="protect-main">
                <span className="protect-name">
                  {opt.name}
                  {opt.tag && <em className="protect-tag">{opt.tag}</em>}
                </span>
                <span className="protect-desc">{opt.desc}</span>
              </span>
              <b className="protect-price">{opt.price}</b>
            </button>
          ))}
        </div>
        <button className="btn-dark btn-block" onClick={close} style={{ marginTop: 18 }}>
          Done
        </button>
      </Dialog>

      <Dialog open={editing === 'pay'} onClose={close} title="How you pay">
        <div className="seg co-seg">
          <button type="button" className={`choice-btn${!splitPay ? ' selected' : ''}`} onClick={() => setPaymentMode('full')}>
            <CreditCardIcon size={16} /> Pay now
          </button>
          <button type="button" className={`choice-btn${splitPay ? ' selected' : ''}`} onClick={() => setPaymentMode('pay_on_pickup')}>
            <ClockIcon size={16} /> Pay on pickup
          </button>
        </div>
        {splitPay && (
          <p className="co-fine left">
            Pay Ardena’s fee{car.deposit ? ' and the deposit' : ''}
            {delivering ? ' and the delivery fee' : ''} now, and the rest when you get the car.
          </p>
        )}
        <button className="btn-dark btn-block" onClick={close}>
          Done
        </button>
      </Dialog>

      <Dialog open={editing === 'notes'} onClose={close} title="Special requests">
        <div className="field">
          <div className="control">
            <textarea
              placeholder="Child seat, airport pickup, extra driver…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              autoFocus
            />
          </div>
        </div>
        <button className="btn-dark btn-block" onClick={close}>
          Done
        </button>
      </Dialog>

      <StickyActionBar
        info={
          <>
            <span className="sab-label">{totalLabel}</span>
            <b>{formatKES(pricing.total)}</b>
          </>
        }
      >
        <button className="btn-primary" disabled={!canContinue} onClick={tryContinue}>
          Continue to payment
        </button>
      </StickyActionBar>

      <BookingGate
        open={gateOpen}
        user={user}
        onClose={() => setGateOpen(false)}
        onGoProfile={goFinishProfile}
        onVerifyId={() => {
          setGateOpen(false);
          setVerifyOpen(true);
        }}
      />

      <VerifyDialog
        open={verifyOpen}
        need="id"
        onClose={() => setVerifyOpen(false)}
        onDone={() => {
          setVerifyOpen(false);
          setResume(true);
        }}
      />

      <Dialog
        open={ageOpen}
        onClose={() => setAgeOpen(false)}
        title={`This car is for drivers ${car.minAge} and over`}
      >
        <p className="gate-lead">
          The host rents this car to drivers aged {car.minAge} and over, and the date of birth on
          your verified ID puts you under that. Plenty of other cars have a lower age limit.
        </p>
        <div className="gate-actions">
          <button className="btn-primary btn-block" onClick={() => navigate('/')}>
            Browse other cars
          </button>
          <button className="btn-secondary btn-block" onClick={() => setAgeOpen(false)}>
            Close
          </button>
        </div>
      </Dialog>
    </div>
  );
}

/** One line of the summary: label, value, and a small grey button. */
function Row({ label, value, onChange, action = 'Change', warn, strong }) {
  return (
    <div className="co-row">
      <div className="co-row-text">
        <span className="co-label">{label}</span>
        <span className={`co-value${strong ? ' strong' : ''}`}>{value}</span>
        {warn && <span className="co-row-warn">{warn}</span>}
      </div>
      <button type="button" className="co-change" onClick={onChange}>
        {action}
      </button>
    </div>
  );
}
