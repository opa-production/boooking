import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import Dialog from '../Dialog.jsx';
import { Avatar } from '../components.jsx';
import * as api from '../api.js';
import { useToast } from '../toast.jsx';
import { bookingChecklist, idVerified } from '../readiness.js';
import {
  CheckIcon,
  ShieldIcon,
  IdCardIcon,
  ChevronRightIcon,
  CogIcon,
  CreditCardIcon,
  SteeringIcon,
  LogOutIcon,
} from '../icons.jsx';

// Lower-case, like the app sends them.
const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

function ReadonlyRow({ label, value, empty }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className={`control readonly${value ? '' : ' empty'}`}>{value || empty || '—'}</div>
    </div>
  );
}

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Read-only verification status. Checks are only ever started inside a booking
 * (people were starting checks they didn't need from here), so this card
 * explains when they happen and offers no button.
 */
function VerificationCard() {
  const { kyc } = useApp();
  const [licence, setLicence] = useState(undefined);

  useEffect(() => {
    let on = true;
    api
      .getDrivingLicense()
      .then((d) => on && setLicence(api.unwrapLicence(d)))
      .catch(() => on && setLicence(null));
    return () => {
      on = false;
    };
  }, []);

  const loading = kyc === undefined || licence === undefined;
  const idVerified = kyc?.status === 'approved';
  const idWaiting = kyc?.status === 'pending' && kyc?.awaiting_review;
  const licenceVerified = api.isLicenceVerified(licence);

  const rows = [
    {
      key: 'id',
      icon: <ShieldIcon size={18} />,
      label: 'ID verification',
      ok: idVerified,
      status: idVerified
        ? `Verified${kyc?.verified_at ? ` ${fmtDate(kyc.verified_at)}` : ''}`
        : idWaiting
          ? 'Being reviewed by our team'
          : 'Checked when you book',
    },
    {
      key: 'licence',
      icon: <IdCardIcon size={18} />,
      label: 'Driving licence',
      ok: licenceVerified,
      status: licenceVerified
        ? `Verified${licence?.source === 'ntsa' ? ' with NTSA' : ''}${licence?.expiry_date ? ` · expires ${fmtDate(licence.expiry_date)}` : ''}`
        : licence
          ? 'Added · our team will check it'
          : 'Checked when you book a self-drive trip',
    },
  ];

  return (
    <div className="form-card">
      <h2 className="profile-h2">Verification</h2>
      <div className="verify-rows">
        {rows.map((r) => (
          <div className="verify-row" key={r.key}>
            <span className="verify-row-icon">{r.icon}</span>
            <span className="verify-row-main">
              <b>{r.label}</b>
              <span>{loading ? 'Checking…' : r.status}</span>
            </span>
            {!loading && r.ok && (
              <span className="verified-mark">
                <CheckIcon size={12} /> Verified
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="profile-note">
        There&apos;s nothing to do here. We verify your ID, and your licence for self-drive trips,
        inside your first booking, just before you pay. It&apos;s done once and shared with the
        Ardena app.
      </p>
    </div>
  );
}

export function Profile() {
  const { user, updateProfile, kyc } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const { state } = useLocation();
  // Sent here from a booking: show what's missing, then go straight back.
  const returnTo = state?.returnTo || null;

  const fromUser = () => ({
    fullName: user.fullName || '',
    phone: user.phone || '',
    gender: (user.gender || '').toLowerCase(),
    bio: user.bio || '',
    idNumber: user.idNumber || '',
    dob: user.dob ? String(user.dob).slice(0, 10) : '',
  });
  const [form, setForm] = useState(fromUser);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  // The profile re-hydrates from the backend after mount — keep the form in sync
  // until the user starts editing, so it never shows stale cached values.
  useEffect(() => {
    if (!dirty) setForm(fromUser());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, user.fullName, user.phone, user.gender, user.bio, user.idNumber, user.dob]);

  const set = (key) => (e) => {
    setDirty(true);
    const { value } = e.target;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((x) => (x[key] ? { ...x, [key]: undefined } : x));
  };

  // Normally the ID check fills these and they're locked. An ID verified by the
  // Ardena team can leave them empty; then (and only then) they're typed once.
  const canTypeIdNumber = idVerified(kyc) && !user.idNumber;
  const canTypeDob = idVerified(kyc) && !user.dob;

  const changed =
    (canTypeIdNumber && form.idNumber.trim() !== '') ||
    (canTypeDob && form.dob !== '') ||
    form.fullName.trim() !== (user.fullName || '') ||
    form.phone.trim() !== (user.phone || '') ||
    form.gender !== (user.gender || '').toLowerCase() ||
    form.bio.trim() !== (user.bio || '');

  // What the booking still needs from this page (the ID check happens in the booking).
  const checklist = bookingChecklist(user, kyc);
  const profileGaps = checklist.filter((i) => !i.done && i.fix === 'profile');
  const gapKeys = new Set(profileGaps.map((i) => i.key));
  if (gapKeys.has('iddetails')) {
    if (!user.idNumber) gapKeys.add('idNumber');
    if (!user.dob) gapKeys.add('dob');
  }
  const idStillNeeded = checklist.some((i) => !i.done && i.fix === 'id');

  const validate = () => {
    const e = {};
    // Empty is only an error when a booking is waiting on it.
    if ((returnTo || form.fullName.trim()) && form.fullName.trim().length < 2)
      e.fullName = 'Enter your full name, as on your ID.';
    const digits = form.phone.replace(/\D/g, '');
    if (!digits) {
      if (returnTo) e.phone = 'Add a mobile number hosts can reach you on.';
    } else if (digits.length < 9 || digits.length > 15) e.phone = 'That doesn’t look like a phone number.';
    if (returnTo && !form.gender) e.gender = 'Choose one.';
    if (canTypeIdNumber) {
      const id = form.idNumber.trim();
      if (id && !/^[A-Za-z0-9]{5,20}$/.test(id)) e.idNumber = 'Enter the number exactly as on your ID.';
      else if (!id && returnTo) e.idNumber = 'Add the number on your ID.';
    }
    if (canTypeDob) {
      if (form.dob && (form.dob >= new Date().toISOString().slice(0, 10) || form.dob < '1900-01-01'))
        e.dob = 'Enter your date of birth as on your ID.';
      else if (!form.dob && returnTo) e.dob = 'Add your date of birth.';
    }
    return e;
  };

  const backToBooking = () => navigate(returnTo, { state: { resume: true } });

  const save = async () => {
    if (saving) return;
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (!changed) {
      if (returnTo) backToBooking();
      return;
    }
    setSaving(true);
    try {
      // Partial update (PATCH): only send what changed.
      const fields = {};
      if (form.fullName.trim() !== (user.fullName || '')) fields.full_name = form.fullName.trim();
      if (form.phone.trim() !== (user.phone || '')) fields.mobile_number = form.phone.trim();
      if (form.gender !== (user.gender || '').toLowerCase()) fields.gender = form.gender;
      if (form.bio.trim() !== (user.bio || '')) fields.bio = form.bio.trim();
      if (canTypeIdNumber && form.idNumber.trim()) fields.id_number = form.idNumber.trim();
      if (canTypeDob && form.dob) fields.date_of_birth = form.dob;
      const updated = await updateProfile(fields);
      setDirty(false);
      const stillMissing = bookingChecklist(updated, kyc).some((i) => !i.done && i.fix === 'profile');
      if (returnTo && !stillMissing) {
        toast.success('Saved. Back to your booking');
        backToBooking();
        return;
      }
      toast.success('Profile updated');
    } catch (e) {
      toast.error(e.message || 'Could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // `key` is the checklist item, `errKey` the form field when they differ (name).
  const fieldClass = (key, errKey = key) =>
    `control${errors[errKey] ? ' err' : returnTo && gapKeys.has(key) ? ' needed' : ''}`;

  return (
    <div className="page">
      <div className="container profile-wrap">
        <ProfileSettings />
        {returnTo && (
          <div className="return-banner">
            <div>
              <b>
                {profileGaps.length
                  ? 'Finish your profile to book'
                  : 'Your profile is ready'}
              </b>
              <span>
                {profileGaps.length
                  ? `Still needed: ${profileGaps.map((g) => (g.label.startsWith('ID') ? g.label : g.label.toLowerCase())).join(', ')}.`
                  : idStillNeeded
                    ? 'Next, a quick ID check inside your booking.'
                    : 'Head back to finish your booking.'}{' '}
                Your trip is saved.
              </span>
            </div>
            <button className="btn-secondary btn-sm" onClick={backToBooking}>
              Back to booking
            </button>
          </div>
        )}

        <div className="profile-grid">
          <div className="form-card">
            <div className="profile-head">
              <Avatar user={user} size={64} fontSize={22} />
              <div>
                <b>{user.fullName || 'Add your name'}</b>
                <div className="car-meta">
                  Ardena member{user.memberSince ? ` since ${user.memberSince}` : ''}
                </div>
              </div>
            </div>
            <div className="two-col">
              <div className="field">
                <label htmlFor="pf-name">Full name</label>
                <div className={fieldClass('name', 'fullName')}>
                  <input
                    id="pf-name"
                    value={form.fullName}
                    onChange={set('fullName')}
                    autoComplete="name"
                    placeholder="As on your ID"
                  />
                </div>
                {errors.fullName && <span className="field-error">{errors.fullName}</span>}
              </div>
              <div className="field">
                <label htmlFor="pf-phone">Mobile number</label>
                <div className={fieldClass('phone')}>
                  <input
                    id="pf-phone"
                    value={form.phone}
                    onChange={set('phone')}
                    placeholder="+254 7XX XXX XXX"
                    autoComplete="tel"
                    inputMode="tel"
                  />
                </div>
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>
              <div className="field">
                <label htmlFor="pf-gender">Gender</label>
                <div className={fieldClass('gender')}>
                  <select id="pf-gender" value={form.gender} onChange={set('gender')}>
                    <option value="">Select…</option>
                    {GENDERS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
                {errors.gender && <span className="field-error">{errors.gender}</span>}
              </div>
              <ReadonlyRow label="Email" value={user.email} empty="Not added" />
              {canTypeDob ? (
                <div className="field">
                  <label htmlFor="pf-dob">Date of birth</label>
                  <div className={fieldClass('dob')}>
                    <input
                      id="pf-dob"
                      type="date"
                      value={form.dob}
                      max={new Date().toISOString().slice(0, 10)}
                      onChange={set('dob')}
                    />
                  </div>
                  {errors.dob && <span className="field-error">{errors.dob}</span>}
                </div>
              ) : (
                <ReadonlyRow
                  label="Date of birth"
                  value={user.dob ? fmtDate(user.dob) : ''}
                  empty="Added by your ID check"
                />
              )}
              {canTypeIdNumber ? (
                <div className="field">
                  <label htmlFor="pf-id">ID number</label>
                  <div className={fieldClass('idNumber')}>
                    <input
                      id="pf-id"
                      value={form.idNumber}
                      onChange={set('idNumber')}
                      placeholder="As printed on your ID"
                      autoComplete="off"
                    />
                  </div>
                  {errors.idNumber && <span className="field-error">{errors.idNumber}</span>}
                </div>
              ) : (
                <ReadonlyRow label="ID number" value={user.idNumber} empty="Added by your ID check" />
              )}
            </div>
            <p className="profile-note">
              {canTypeIdNumber || canTypeDob
                ? 'Your ID is verified. Add these exactly as on your ID: you can’t change them later without contacting support.'
                : 'ID number and date of birth come from your ID check and can’t be edited. Contact support if one needs correcting.'}
            </p>
          </div>

          <div className="profile-side">
            <div className="form-card">
              <h2 className="profile-h2">About</h2>
              <div className="field">
                <label htmlFor="pf-bio">Bio</label>
                <div className="control" style={{ height: 'auto' }}>
                  <textarea
                    id="pf-bio"
                    rows={4}
                    value={form.bio}
                    onChange={set('bio')}
                    placeholder="Tell hosts a little about yourself"
                  />
                </div>
              </div>
              <button
                className="btn-primary btn-block"
                style={{ marginTop: 'var(--sp-4)' }}
                disabled={saving || (!changed && !returnTo)}
                onClick={save}
              >
                {saving ? 'Saving…' : returnTo ? (
                  <>
                    Save and continue booking <ChevronRightIcon size={16} />
                  </>
                ) : (
                  'Save changes'
                )}
              </button>
              <p className="profile-note">
                Web and the Ardena app share one account, so changes here show up in the app too.
              </p>
            </div>
            <VerificationCard />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The settings button (top right) and the sheet it opens: what used to sit in
 * the top bar's account menu. */
function ProfileSettings() {
  const { signOut } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const links = [
    { to: '/payments', label: 'Payments', Icon: CreditCardIcon },
    { to: '/drive', label: 'Drive with Ardena', Icon: SteeringIcon },
  ];
  return (
    <>
      <button type="button" className="glass-btn profile-settings-btn" aria-label="Settings" onClick={() => setOpen(true)}>
        <CogIcon size={20} />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Settings">
        <div className="account-links">
          {links.map(({ to, label, Icon }) => (
            <button key={to} type="button" className="account-link" onClick={() => navigate(to)}>
              <Icon size={18} />
              <span>{label}</span>
              <ChevronRightIcon size={16} />
            </button>
          ))}
          <button
            type="button"
            className="account-link danger"
            onClick={() => {
              signOut();
              navigate('/');
            }}
          >
            <LogOutIcon size={18} />
            <span>Log out</span>
          </button>
        </div>
      </Dialog>
    </>
  );
}
