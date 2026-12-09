import React, { useEffect, useRef, useState } from 'react';
import Dialog from './Dialog.jsx';
import { useApp } from './store.jsx';
import * as api from './api.js';
import { CheckIcon, IdCardIcon, PhoneIcon, ShieldIcon } from './icons.jsx';

// Verification happens only inside a booking, never from the profile (people
// were starting checks they didn't need, and every check costs Ardena money).
// Same order as the app:
//   1. ID check, when a booking needs the ID number and date of birth it fills in
//   2. NTSA licence check, just before paying for a self-drive trip; NTSA is only
//      asked once the ID is verified (the server answers 428 before that)

const KYC_POLL_MS = 8000;

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
}

function InfoRow({ label, value }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="control readonly">{value || '—'}</div>
    </div>
  );
}

// ---------- ID check: Dojah widget, or photos when it can't run ----------

const PHOTO_DOC_TYPES = [
  { value: 'NATIONAL_ID', label: 'National ID', back: true },
  { value: 'PASSPORT', label: 'Passport', back: false },
  { value: 'ALIEN_ID', label: 'Alien ID', back: true },
];

/** Shrink a photo to a JPEG the backend accepts (8 KB – 6 MB), as bare base64. */
function photoToBase64(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85).split(',')[1]);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file isn’t a photo we can read. Use a JPG or PNG.'));
    };
    img.src = url;
  });
}

function PhotoPick({ label, hint, capture, file, onPick }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="control">
        <input
          type="file"
          accept="image/*"
          capture={capture}
          onChange={(e) => onPick(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
        />
      </div>
      <span className="choose-hint">{file ? `Added: ${file.name}` : hint}</span>
    </div>
  );
}

/** Same checks as the app: document photo(s) + selfie, sent to /identity/verify. */
function PhotoVerification({ onDone, onCancel }) {
  const [docType, setDocType] = useState('NATIONAL_ID');
  const [idNumber, setIdNumber] = useState('');
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [selfie, setSelfie] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const needsBack = PHOTO_DOC_TYPES.find((t) => t.value === docType)?.back;
  const ready = front && selfie && (!needsBack || back) && idNumber.trim();

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const body = {
        document_type: docType,
        id_number: idNumber.trim(),
        document_front: await photoToBase64(front),
        selfie: await photoToBase64(selfie),
      };
      if (needsBack) body.document_back = await photoToBase64(back);
      onDone(await api.verifyIdentityPhotos(body));
    } catch (e) {
      setError(e.message || 'We couldn’t send your photos. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="kyc-photo-form">
      <p className="verify-lead">
        Take clear photos of your original document (not a copy or a screen) and a selfie facing
        the light. You can use your phone camera.
      </p>
      <div className="two-col">
        <div className="field">
          <label>Document</label>
          <div className="control">
            <select value={docType} onChange={(e) => setDocType(e.target.value)}>
              {PHOTO_DOC_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label>{docType === 'PASSPORT' ? 'Passport number' : 'ID number'}</label>
          <div className="control">
            <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} placeholder="As printed" />
          </div>
        </div>
      </div>
      <PhotoPick
        label={docType === 'PASSPORT' ? 'Photo page' : 'Front of the ID'}
        hint="All four corners in the frame"
        capture="environment"
        file={front}
        onPick={setFront}
      />
      {needsBack && (
        <PhotoPick label="Back of the ID" hint="All four corners in the frame" capture="environment" file={back} onPick={setBack} />
      )}
      <PhotoPick label="Selfie" hint="Face the camera, no hat or glasses" capture="user" file={selfie} onPick={setSelfie} />
      {error && <p className="verify-error">{error}</p>}
      <div className="verify-actions">
        <button className="btn-primary" disabled={!ready || busy} onClick={submit}>
          {busy ? 'Checking your photos…' : 'Send for verification'}
        </button>
        <button className="btn-secondary" disabled={busy} onClick={onCancel}>
          Back
        </button>
      </div>
    </div>
  );
}

function IdStep({ kyc, setKyc, onApproved }) {
  const [session, setSession] = useState(null); // { url } once the Dojah widget is open
  const [starting, setStarting] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [photoResult, setPhotoResult] = useState(null);
  const status = kyc?.status || 'not_started';
  const waitingOnTeam = status === 'pending' && kyc?.awaiting_review;
  const approvedRef = useRef(false);

  // Poll while the widget is open or a decision is pending.
  useEffect(() => {
    if (!session && status !== 'pending') return undefined;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      api
        .getKycStatus()
        .then((k) => setKyc(k))
        .catch(() => {});
    }, KYC_POLL_MS);
    return () => clearInterval(t);
  }, [session, status, setKyc]);

  useEffect(() => {
    if (status === 'approved' && !approvedRef.current) {
      approvedRef.current = true;
      onApproved();
    }
    if (status === 'declined') setSession(null);
  }, [status, onApproved]);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const creds = await api.initializeKyc();
      setSession({ url: api.buildDojahUrl(creds) });
      setQrFailed(false);
    } catch {
      // The widget can't start (our provider is down): the photo route still works,
      // and an Ardena admin checks those photos if Dojah can't decide.
      setPhotoMode(true);
    } finally {
      setStarting(false);
    }
  };

  const photosSent = (result) => {
    setPhotoMode(false);
    setPhotoResult(result);
    api
      .getKycStatus()
      .then((k) => setKyc(k))
      .catch(() => {});
  };

  if (waitingOnTeam) {
    return (
      <div className="verify-state">
        <span className="verify-mark wait">
          <ShieldIcon size={26} />
        </span>
        <b>We&apos;re checking your ID</b>
        <p>
          Our team is looking at the photos you sent. We&apos;ll text and email you as soon as
          you&apos;re verified, usually within a few hours, and you can finish this booking then.
        </p>
      </div>
    );
  }

  if (photoMode) {
    return <PhotoVerification onDone={photosSent} onCancel={() => setPhotoMode(false)} />;
  }

  if (session) {
    return (
      <div className="kyc-verify">
        <div className="kyc-qr">
          {!qrFailed ? (
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=440x440&data=${encodeURIComponent(session.url)}`}
              alt="Scan to verify on your phone"
              onError={() => setQrFailed(true)}
            />
          ) : (
            <IdCardIcon size={44} style={{ color: 'var(--hint)' }} />
          )}
        </div>
        <div className="kyc-steps">
          <b className="desk-only">Scan with your phone camera</b>
          <b className="phone-only">Verify on this phone</b>
          <p>You&apos;ll photograph your ID and take a quick selfie video to confirm it&apos;s you.</p>
          <a href={session.url} target="_blank" rel="noopener noreferrer" className="btn-secondary verify-inline-btn">
            <PhoneIcon size={15} />
            <span className="desk-only">On this phone? Verify now</span>
            <span className="phone-only">Start the scan</span>
          </a>
          <p className="kyc-waiting">
            <ShieldIcon size={13} /> Waiting for your check. This updates by itself.
          </p>
        </div>
        <div className="kyc-fallback">
          <b>Scan not loading or stuck?</b>
          <span>Upload photos of your ID and a selfie instead. Our team checks them.</span>
          <button
            className="btn-secondary btn-sm"
            onClick={() => {
              setSession(null);
              setPhotoMode(true);
            }}
          >
            Upload ID photos instead
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="verify-lead">
        Hosts hand their cars only to verified renters. Photograph your national ID or passport
        and take a selfie. It takes about 2 minutes, and you only do it once.
      </p>
      {(status === 'declined' || photoResult?.status === 'declined') && (
        <div className="notice error-notice" style={{ marginTop: 0, marginBottom: 16 }}>
          {photoResult?.decision_reason || kyc?.decision_reason || 'We couldn’t verify that attempt.'}{' '}
          Please try again.
        </div>
      )}
      {status === 'pending' && (
        <div className="notice" style={{ marginTop: 0, marginBottom: 16 }}>
          Your last check is still being reviewed. This updates by itself, or you can start again.
        </div>
      )}
      <div className="verify-actions column">
        <button className="btn-primary btn-block" disabled={starting} onClick={start}>
          {starting ? 'Preparing your check…' : status === 'pending' ? 'Start again' : 'Scan my ID and face'}
        </button>
        <button className="btn-secondary btn-block" onClick={() => setPhotoMode(true)}>
          Upload ID photos instead
        </button>
      </div>
      <p className="verify-hint">
        If the scan doesn&apos;t load or keeps failing, upload photos instead. You can switch at any
        time.
      </p>
    </div>
  );
}

// ---------- NTSA licence check ----------

const LICENCE_OUTCOMES = {
  expired: {
    title: 'Your licence has expired',
    body: (l) =>
      `NTSA has it expiring on ${fmtDate(l?.expiry_date)}. Renew it on eCitizen, then book again.`,
  },
  mismatch: {
    title: 'That licence isn’t in your name',
    body: () =>
      'The licence on this ID number belongs to someone else. Check the number, or make sure the name on your Ardena account matches your ID.',
    retry: true,
  },
  not_found: {
    title: 'No licence on this ID',
    body: () => 'NTSA has no driving licence on that ID number. Check the number and try again.',
    retry: true,
  },
  wrong_id: {
    title: 'Use the ID number on your profile',
    body: (_, msg) => msg || 'Use the ID number on your profile. To change it, contact support.',
    retry: true,
  },
  limit: {
    title: 'Too many checks for now',
    body: () => 'You’ve checked several times in the last hour. Please try again later, or contact support.',
  },
  unavailable: {
    title: 'NTSA isn’t answering right now',
    body: () =>
      'We couldn’t reach the licence records. Nothing was charged. Enter your licence details instead and our team will check them.',
    retry: true,
    manual: true,
  },
};
// limit: NTSA itself may be fine, but don't leave the renter stuck for an hour.
LICENCE_OUTCOMES.limit.manual = true;

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Typed-in licence, for when NTSA can't be reached (Peleza down or unpaid).
 * Saved with source "manual" (not verified); payment only needs a licence on
 * file, and the team can verify it from the admin site.
 */
function ManualLicenceForm({ onSaved, onBack }) {
  const [existing, setExisting] = useState(undefined);
  const [form, setForm] = useState({ license_number: '', category: '', issue_date: '', expiry_date: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let on = true;
    api
      .getDrivingLicense()
      .then(api.unwrapLicence)
      .catch(() => null)
      .then((lic) => {
        if (!on) return;
        setExisting(lic);
        if (lic) {
          setForm({
            license_number: lic.license_number || '',
            category: lic.category || '',
            issue_date: (lic.issue_date || '').slice(0, 10),
            expiry_date: (lic.expiry_date || '').slice(0, 10),
          });
        }
      });
    return () => {
      on = false;
    };
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const number = form.license_number.trim();
  const problem = !/\d/.test(number) || number.length < 3
    ? 'Enter your licence number.'
    : !form.category.trim()
      ? 'Enter your licence class, e.g. B.'
      : !form.issue_date || !form.expiry_date
        ? 'Enter the issue and expiry dates.'
        : form.expiry_date <= form.issue_date
          ? 'The expiry date must be after the issue date.'
          : form.expiry_date < today()
            ? 'This licence has expired. Renew it on eCitizen, then book again.'
            : '';

  const save = async () => {
    if (saving) return;
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    try {
      await api.saveDrivingLicense(
        {
          license_number: number.toUpperCase().replace(/\s/g, ''),
          category: form.category.trim().toUpperCase(),
          issue_date: form.issue_date,
          expiry_date: form.expiry_date,
        },
        Boolean(existing),
      );
      onSaved();
    } catch (e) {
      setSaving(false);
      setError(e.message || 'Couldn’t save your licence. Please try again.');
    }
  };

  if (existing === undefined) {
    return (
      <div className="verify-state">
        <span className="verify-spinner" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div>
      <p className="verify-lead">
        Type the details from your driving licence. Our team checks them before your trip.
      </p>
      <div className="field">
        <label htmlFor="dl-number">Licence number</label>
        <div className="control">
          <input id="dl-number" maxLength={50} placeholder="e.g. 12345678 or B123456" value={form.license_number} onChange={set('license_number')} />
        </div>
        <span className="field-hint">On a smart DL this is usually your national ID number.</span>
      </div>
      <div className="field">
        <label htmlFor="dl-class">Class</label>
        <div className="control">
          <input id="dl-class" maxLength={20} placeholder="e.g. B" value={form.category} onChange={set('category')} />
        </div>
      </div>
      <div className="two-col">
        <div className="field">
          <label htmlFor="dl-issued">Issue date</label>
          <div className="control">
            <input id="dl-issued" type="date" max={today()} value={form.issue_date} onChange={set('issue_date')} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="dl-expires">Expiry date</label>
          <div className="control">
            <input id="dl-expires" type="date" min={today()} value={form.expiry_date} onChange={set('expiry_date')} />
          </div>
        </div>
      </div>
      {error && <p className="verify-error">{error}</p>}
      <div className="verify-actions">
        <button className="btn-primary" disabled={saving} onClick={save}>
          {saving ? 'Saving…' : existing ? 'Use these details' : 'Save and continue'}
        </button>
        {onBack && (
          <button className="btn-secondary" disabled={saving} onClick={onBack}>
            Back
          </button>
        )}
      </div>
    </div>
  );
}

function LicenceStep({ user, onVerified, onIdFirst }) {
  const [idNumber, setIdNumber] = useState(user?.idNumber || '');
  const [consent, setConsent] = useState(false);
  // NTSA off (Peleza not paid for): straight to the typed-in licence.
  const [state, setState] = useState(api.NTSA_LICENCE_CHECK ? 'form' : 'manual'); // form | manual | checking | found | <outcome>
  const [licence, setLicence] = useState(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const number = idNumber.replace(/\D/g, '');
  const valid = /^\d{6,10}$/.test(number);

  const lookup = async () => {
    if (!valid || !consent) return;
    setState('checking');
    setError('');
    try {
      const data = await api.verifyLicenceWithNtsa(number);
      setLicence(data?.licence ? { ...data.licence, verification_id: data.verification_id } : null);
      setState(data?.result === 'found' && data.licence ? 'found' : data?.result || 'not_found');
    } catch (e) {
      if (e.status === 428) return onIdFirst();
      if (e.status === 409) return onVerified(); // already verified
      setMessage(e.message || '');
      setState(e.status === 403 ? 'wrong_id' : e.status === 429 ? 'limit' : 'unavailable');
    }
  };

  const confirm = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await api.confirmNtsaLicence(licence.verification_id);
      onVerified();
    } catch (e) {
      setSaving(false);
      setError(e.message || 'Couldn’t save your licence. Please try again.');
    }
  };

  if (state === 'checking') {
    return (
      <div className="verify-state">
        <span className="verify-spinner" aria-hidden="true" />
        <b>Checking NTSA records</b>
        <p>One moment while we find your licence.</p>
      </div>
    );
  }

  if (state === 'found') {
    return (
      <div>
        <div className="verify-state compact">
          <span className="verify-mark ok">
            <CheckIcon size={24} />
          </span>
          <b>We found your licence</b>
          <p>Check these details are yours.</p>
        </div>
        <div className="two-col">
          <InfoRow label="Name" value={licence?.full_name} />
          <InfoRow label="Licence number" value={licence?.license_number || licence?.licence_number} />
          <InfoRow label="Class" value={licence?.category || licence?.classes} />
          <InfoRow label="Expires" value={fmtDate(licence?.expiry_date)} />
        </div>
        {error && <p className="verify-error">{error}</p>}
        <div className="verify-actions">
          <button className="btn-primary" disabled={saving} onClick={confirm}>
            {saving ? 'Saving…' : 'This is my licence'}
          </button>
          <button className="btn-secondary" disabled={saving} onClick={() => setState('form')}>
            It isn&apos;t mine
          </button>
        </div>
      </div>
    );
  }

  if (state === 'manual') {
    return (
      <ManualLicenceForm
        onSaved={onVerified}
        onBack={api.NTSA_LICENCE_CHECK ? () => setState('form') : null}
      />
    );
  }

  const outcome = LICENCE_OUTCOMES[state];
  if (outcome) {
    return (
      <div className="verify-state">
        <span className="verify-mark warn">
          <IdCardIcon size={24} />
        </span>
        <b>{outcome.title}</b>
        <p>{outcome.body(licence, message)}</p>
        {outcome.manual && (
          <button className="btn-primary" onClick={() => setState('manual')}>
            Enter my licence details
          </button>
        )}
        {outcome.retry && (
          <button className="btn-secondary" onClick={() => setState('form')}>
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <p className="verify-lead">
        You&apos;re driving yourself, so we check your licence with NTSA. You don&apos;t type it in:
        your national ID number is all we need, and you only do this once.
      </p>
      <div className="field">
        <label htmlFor="ntsa-id">National ID number</label>
        <div className={`control${idNumber && !valid ? ' err' : ''}${user?.idNumber ? ' readonly' : ''}`}>
          <input
            id="ntsa-id"
            inputMode="numeric"
            maxLength={10}
            placeholder="12345678"
            value={idNumber}
            readOnly={Boolean(user?.idNumber)}
            onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <span className="field-hint">
          {user?.idNumber
            ? 'From your ID check.'
            : 'The number on the front of your ID, not the 9-digit serial number.'}
        </span>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>I agree to Ardena checking my driving licence with NTSA.</span>
      </label>
      <button className="btn-primary btn-block" style={{ marginTop: 18 }} disabled={!valid || !consent} onClick={lookup}>
        Find my licence
      </button>
    </div>
  );
}

// ---------- the dialog ----------

/**
 * Opened from the booking flow only.
 *   need="id"      → ID check, then onDone()
 *   need="licence" → ID check first if it isn't done, then the NTSA licence, then onDone()
 * onDone runs once everything needed is verified; the caller carries on
 * (continues to payment, or pays).
 */
export default function VerifyDialog({ open, need, onClose, onDone }) {
  const { user, refreshProfile, kyc, setKyc, refreshKyc } = useApp();
  const [step, setStep] = useState(null); // null = loading, 'id', 'licence'
  const [loadError, setLoadError] = useState('');
  const doneRef = useRef(false);
  // Always call the latest onDone: the caller's handler reads its current state.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDoneRef.current();
  };

  useEffect(() => {
    if (!open) return undefined;
    doneRef.current = false;
    setStep(null);
    setLoadError('');
    let on = true;
    (async () => {
      try {
        const k = await refreshKyc();
        if (!on) return;
        // Approved counts however it happened, including by the Ardena team.
        const idDone = k?.status === 'approved';
        if (need === 'id') {
          if (idDone) return finish();
          setStep('id');
          return;
        }
        const lic = await api
          .getDrivingLicense()
          .then(api.unwrapLicence)
          .catch(() => null);
        if (!on) return;
        if (api.isLicenceVerified(lic)) return finish();
        // NTSA off: a typed-in licence on file is enough, don't ask every booking.
        if (!api.NTSA_LICENCE_CHECK && lic && idDone) return finish();
        setStep(idDone ? 'licence' : 'id');
      } catch (e) {
        if (on) setLoadError(e.message || 'Couldn’t load your verification status.');
      }
    })();
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, need]);

  const idApproved = async () => {
    await Promise.all([refreshProfile().catch(() => {}), refreshKyc()]);
    if (need === 'id') finish();
    else setStep('licence');
  };

  const total = need === 'licence' ? 2 : 1;
  const index = step === 'licence' ? 2 : 1;
  const title =
    step === 'licence' ? 'Verify your driving licence' : step === 'id' ? 'Verify your ID' : 'One moment';

  return (
    <Dialog open={open} onClose={onClose} title={title} wide>
      {step && total > 1 && (
        <p className="verify-stepper">
          Step {index} of {total} · {step === 'id' ? 'ID check' : 'Licence check'}
        </p>
      )}
      {loadError ? (
        <p className="verify-error">{loadError}</p>
      ) : !step ? (
        <div className="verify-state">
          <span className="verify-spinner" aria-hidden="true" />
        </div>
      ) : step === 'id' ? (
        <IdStep kyc={kyc} setKyc={setKyc} onApproved={idApproved} />
      ) : (
        <LicenceStep user={user} onVerified={finish} onIdFirst={() => setStep('id')} />
      )}
      <p className="verify-foot">
        <ShieldIcon size={13} /> Checked once, saved to your Ardena account on web and in the app.
      </p>
    </Dialog>
  );
}
