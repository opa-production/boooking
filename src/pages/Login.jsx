import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import {
  GOOGLE_WEB_CLIENT_ID,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  requestPhoneOtp,
} from '../api.js';
import { EyeIcon, EyeOffIcon, PhoneIcon, MailIcon } from '../icons.jsx';
import { validateLogin, validateSignup } from '../validate.js';

// Real auth against api.ardena.xyz — same accounts as the client0 app.

const GSI_SRC = 'https://accounts.google.com/gsi/client';
let gsiPromise = null;

function loadGsi() {
  if (window.google && window.google.accounts && window.google.accounts.id) {
    return Promise.resolve();
  }
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${GSI_SRC}"]`);
      const s = existing || document.createElement('script');
      s.addEventListener('load', resolve, { once: true });
      s.addEventListener('error', () => reject(new Error('Google script failed to load')), {
        once: true,
      });
      if (!existing) {
        s.src = GSI_SRC;
        s.async = true;
        document.head.appendChild(s);
      }
    });
  }
  return gsiPromise;
}

/** "Continue with Google" via Google Identity Services. The backend takes the
 * ID token at POST /client/auth/google, so we render the official GIS button
 * (the ID-token flow requires it — custom buttons only get OAuth access tokens). */
export function GoogleButton({ onSignedIn, onError }) {
  const { signInWithGoogle } = useApp();
  const slotRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadGsi()
      .then(() => {
        if (cancelled || !slotRef.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_WEB_CLIENT_ID,
          callback: async ({ credential }) => {
            try {
              await signInWithGoogle(credential);
              onSignedIn();
            } catch (e) {
              onError(e.message || 'Google sign-in failed. Please try again.');
            }
          },
        });
        const width = Math.min(400, slotRef.current.clientWidth || 400);
        window.google.accounts.id.renderButton(slotRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'center',
          width,
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) {
    return <p className="gsi-unavailable">Google sign-in is unavailable right now.</p>;
  }
  return <div className="gsi-slot" ref={slotRef} />;
}

function FormError({ children }) {
  if (!children) return null;
  return (
    <div style={{ color: 'var(--error)', fontSize: 'var(--fs-sm)', fontWeight: 700, marginTop: 10 }}>
      {children}
    </div>
  );
}

/** Per-field validation message shown directly under its input. */
export function FieldError({ children }) {
  if (!children) return null;
  return <span className="field-error">{children}</span>;
}

export function PasswordInput({ value, onChange, placeholder = '••••••••', error }) {
  const [show, setShow] = useState(false);
  return (
    <div className={`control${error ? ' err' : ''}`}>
      <input
        type={show ? 'text' : 'password'}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        required
      />
      <button
        type="button"
        className="eye-btn"
        aria-label={show ? 'Hide password' : 'Show password'}
        onClick={() => setShow((s) => !s)}
      >
        {show ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
      </button>
    </div>
  );
}

// ---------- phone: sign in and sign up in one flow (same as the app) ----------

// Countries Ardena renters most often come from. Kenya first; `len` is the
// national number length without the leading 0, used to light up "Send code".
const COUNTRIES = [
  { iso: 'KE', name: 'Kenya', dial: '254', len: [9] },
  { iso: 'UG', name: 'Uganda', dial: '256', len: [9] },
  { iso: 'TZ', name: 'Tanzania', dial: '255', len: [9] },
  { iso: 'RW', name: 'Rwanda', dial: '250', len: [9] },
  { iso: 'ET', name: 'Ethiopia', dial: '251', len: [9] },
  { iso: 'NG', name: 'Nigeria', dial: '234', len: [10] },
  { iso: 'ZA', name: 'South Africa', dial: '27', len: [9] },
  { iso: 'AE', name: 'United Arab Emirates', dial: '971', len: [9] },
  { iso: 'GB', name: 'United Kingdom', dial: '44', len: [10] },
  { iso: 'US', name: 'United States', dial: '1', len: [10] },
  { iso: 'IN', name: 'India', dial: '91', len: [10] },
];

/** National digits only: drops spaces, a typed +dial code and the trunk 0. */
function nationalDigits(input, country) {
  let d = String(input || '').replace(/\D/g, '');
  if (String(input || '').trim().startsWith('+') && d.startsWith(country.dial)) {
    d = d.slice(country.dial.length);
  } else if (d.length > Math.max(...country.len) && d.startsWith(country.dial)) {
    d = d.slice(country.dial.length);
  }
  return d.replace(/^0+/, '');
}

const RESEND_SECONDS = 60;

function PhoneAuth({ onDone }) {
  const { signInWithPhone, updateProfile } = useApp();
  const [step, setStep] = useState('number'); // number | code | name
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [number, setNumber] = useState('');
  const [hint, setHint] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0); // seconds until "Resend" unlocks
  const codeRef = useRef(null);
  const nameRef = useRef(null);

  const digits = nationalDigits(number, country);
  const e164 = `+${country.dial}${digits}`;
  const numberOk = country.len.includes(digits.length);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus();
    if (step === 'name') nameRef.current?.focus();
  }, [step]);

  const sendCode = async (e) => {
    e?.preventDefault();
    if (busy) return;
    if (!numberOk) {
      setError(
        digits
          ? `A ${country.name} mobile number has ${country.len[0]} digits after +${country.dial}.`
          : 'Enter your mobile number.'
      );
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await requestPhoneOtp(e164);
      setHint(res?.phone_hint || e164);
      setCode('');
      setWait(RESEND_SECONDS);
      if (step === 'code') setNotice('New code sent.');
      setStep('code');
    } catch (err) {
      setError(err.message || 'Couldn’t send the code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value = code) => {
    if (busy) return;
    if (value.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { isNewAccount } = await signInWithPhone(e164, value);
      if (isNewAccount) {
        setStep('name');
        setBusy(false);
        return;
      }
      onDone();
    } catch (err) {
      setBusy(false);
      setCode('');
      // 429: this code is out of attempts; only a new one helps.
      if (err.status === 429) setWait(0);
      setError(err.message || 'That code is incorrect or has expired.');
      codeRef.current?.focus();
    }
  };

  const saveName = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) {
      setError('Enter your full name, as on your ID.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await updateProfile({ full_name: name.trim() });
      onDone();
    } catch (err) {
      setBusy(false);
      setError(err.message || 'We couldn’t save that. Try again, or skip for now.');
    }
  };

  if (step === 'name') {
    return (
      <form onSubmit={saveName} noValidate>
        <p className="auth-step-lead">
          <b>You&apos;re in.</b> What&apos;s your name? Use the one on your ID so hosts and your
          licence check match.
        </p>
        <div className="field">
          <label htmlFor="ph-name">Full name</label>
          <div className="control">
            <input
              id="ph-name"
              ref={nameRef}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Jane Wanjiku"
              autoComplete="name"
            />
          </div>
        </div>
        <FormError>{error}</FormError>
        <button type="submit" className="btn-primary btn-block" style={{ marginTop: 'var(--sp-1)' }} disabled={busy}>
          {busy ? 'Saving…' : 'Continue'}
        </button>
        <button type="button" className="link auth-skip" onClick={onDone} disabled={busy}>
          Skip for now
        </button>
      </form>
    );
  }

  if (step === 'code') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          verify();
        }}
        noValidate
      >
        <p className="auth-step-lead">
          Enter the 6-digit code we texted to <b>{hint}</b>. It expires in 5 minutes.
        </p>
        <div className="field">
          <label htmlFor="ph-code">Code</label>
          <div className={`control${error ? ' err' : ''}`}>
            <input
              id="ph-code"
              ref={codeRef}
              className="otp-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              disabled={busy}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                setCode(v);
                setError('');
                // Submit as soon as the last digit is in.
                if (v.length === 6) verify(v);
              }}
            />
          </div>
        </div>
        <FormError>{error}</FormError>
        {notice && <p className="auth-notice">{notice}</p>}
        <button type="submit" className="btn-primary btn-block" style={{ marginTop: 'var(--sp-1)' }} disabled={busy || code.length !== 6}>
          {busy ? 'Checking…' : 'Continue'}
        </button>
        <div className="auth-code-links">
          <button type="button" className="link" onClick={() => { setStep('number'); setError(''); setNotice(''); }} disabled={busy}>
            Change number
          </button>
          {wait > 0 ? (
            <span>Resend in {wait}s</span>
          ) : (
            <button type="button" className="link" onClick={sendCode} disabled={busy}>
              Resend code
            </button>
          )}
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={sendCode} noValidate>
      <div className="field">
        <label htmlFor="ph-number">Mobile number</label>
        <div className={`phone-row${error ? ' err' : ''}`}>
          <div className="control phone-country">
            <select
              aria-label="Country code"
              value={country.iso}
              onChange={(e) => {
                setCountry(COUNTRIES.find((c) => c.iso === e.target.value) || COUNTRIES[0]);
                setError('');
              }}
            >
              {COUNTRIES.map((c) => (
                <option key={c.iso} value={c.iso}>
                  {c.iso} +{c.dial}
                </option>
              ))}
            </select>
          </div>
          <div className={`control phone-number${error ? ' err' : ''}`}>
            <input
              id="ph-number"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder={country.iso === 'KE' ? '712 345 678' : 'Mobile number'}
              value={number}
              onChange={(e) => {
                setNumber(e.target.value);
                setError('');
              }}
            />
          </div>
        </div>
      </div>
      <FormError>{error}</FormError>
      <button type="submit" className="btn-primary btn-block" style={{ marginTop: 'var(--sp-1)' }} disabled={busy || !digits}>
        {busy ? 'Sending code…' : 'Send code'}
      </button>
      <p className="auth-fine">
        We&apos;ll text you a code. New to Ardena? This creates your account, no password needed.
      </p>
    </form>
  );
}

// ---------- email ----------

function EmailLogin({ onDone }) {
  const { signInWithPassword } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const clearErr = (k) => setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const errs = validateLogin({ email, password });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setError('');
    setBusy(true);
    try {
      await signInWithPassword(email.trim(), password);
      onDone();
    } catch (err) {
      setError(err.message || 'Unable to log in. Please try again.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="em-email">Email</label>
        <div className={`control${errors.email ? ' err' : ''}`}>
          <input
            id="em-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearErr('email');
            }}
            autoComplete="email"
          />
        </div>
        <FieldError>{errors.email}</FieldError>
      </div>
      <div className="field">
        <label>Password</label>
        <PasswordInput
          value={password}
          error={errors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearErr('password');
          }}
        />
        <FieldError>{errors.password}</FieldError>
      </div>
      <FormError>{error}</FormError>
      <button type="submit" className="btn-primary btn-block" style={{ marginTop: 'var(--sp-1)' }} disabled={busy}>
        {busy ? 'Logging in…' : 'Log in'}
      </button>
      <div className="auth-links stack" style={{ marginTop: 14 }}>
        <Link to="/forgot" className="link">
          Forgot password?
        </Link>
      </div>
    </form>
  );
}

function EmailSignup({ onDone }) {
  const { signUp } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const clearErr = (k) => setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const errs = validateSignup({ name, email, password, confirm });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setError('');
    setBusy(true);
    try {
      await signUp({ fullName: name.trim(), email: email.trim(), password, passwordConfirmation: confirm });
      onDone();
    } catch (err) {
      setError(err.message || 'Unable to create your account. Please try again.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="su-name">Full name</label>
        <div className={`control${errors.name ? ' err' : ''}`}>
          <input
            id="su-name"
            type="text"
            placeholder="Jane Wanjiku"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearErr('name');
            }}
            autoComplete="name"
          />
        </div>
        <FieldError>{errors.name}</FieldError>
      </div>
      <div className="field">
        <label htmlFor="su-email">Email</label>
        <div className={`control${errors.email ? ' err' : ''}`}>
          <input
            id="su-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearErr('email');
            }}
            autoComplete="email"
          />
        </div>
        <FieldError>{errors.email}</FieldError>
      </div>
      <div className="field">
        <label>Password</label>
        <PasswordInput
          placeholder="At least 8 characters"
          value={password}
          error={errors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearErr('password');
          }}
        />
        <FieldError>{errors.password}</FieldError>
      </div>
      <div className="field">
        <label>Confirm password</label>
        <PasswordInput
          placeholder="Repeat your password"
          value={confirm}
          error={errors.confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            clearErr('confirm');
          }}
        />
        <FieldError>{errors.confirm}</FieldError>
      </div>
      <FormError>{error}</FormError>
      <button type="submit" className="btn-primary btn-block" style={{ marginTop: 'var(--sp-1)' }} disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  );
}

/**
 * Log in and sign up share one page: phone first (it signs in or creates the
 * account, like the app), email as the alternative, Google below both.
 */
function AuthPage({ mode }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [method, setMethod] = useState('phone');
  const [error, setError] = useState('');
  const next = state?.next || '/';
  const goNext = () => navigate(next, { replace: true });
  const signup = mode === 'signup';

  return (
    <div className="page auth-page">
      <div className="container" style={{ maxWidth: 480 }}>
        <h1 className="page-title auth-title">{signup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-sub">
          {signup
            ? 'Book cars across Kenya. One account for web and the Ardena app.'
            : 'Log in to book, pay and manage your trips.'}
        </p>
        <div className="form-card auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Sign-in method">
            <button
              role="tab"
              aria-selected={method === 'phone'}
              className={method === 'phone' ? 'active' : ''}
              onClick={() => setMethod('phone')}
            >
              <PhoneIcon size={16} /> Phone
            </button>
            <button
              role="tab"
              aria-selected={method === 'email'}
              className={method === 'email' ? 'active' : ''}
              onClick={() => setMethod('email')}
            >
              <MailIcon size={16} /> Email
            </button>
          </div>

          {method === 'phone' ? (
            <PhoneAuth onDone={goNext} />
          ) : signup ? (
            <EmailSignup onDone={goNext} />
          ) : (
            <EmailLogin onDone={goNext} />
          )}

          <div className="auth-divider">or</div>
          <GoogleButton onSignedIn={goNext} onError={setError} />
          <FormError>{error}</FormError>
          <div className="auth-links stack">
            {signup ? (
              <span>
                Already have an account?{' '}
                <Link to="/login" state={state} className="link">
                  Log in
                </Link>
              </span>
            ) : (
              <span>
                New to Ardena?{' '}
                <Link to="/signup" state={state} className="link">
                  Create an account
                </Link>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  return <AuthPage mode="login" />;
}

export function Signup() {
  return <AuthPage mode="signup" />;
}

export function Forgot() {
  // Real 3-step flow (API.md): forgot-password sends a 6-digit OTP,
  // verify-reset-otp checks it, reset-password sets the new one.
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (step === 2 && otp.trim().length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    if (step === 3) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirm) {
        setError('Passwords don’t match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (step === 1) {
        await forgotPassword(email.trim());
        setStep(2);
      } else if (step === 2) {
        await verifyResetOtp(email.trim(), otp.trim());
        setStep(3);
      } else if (step === 3) {
        await resetPassword(email.trim(), otp.trim(), password);
        setStep(4);
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page" style={{ padding: '20px 0 40px' }}>
      <div className="container" style={{ maxWidth: 500 }}>
        <h1 className="page-title" style={{ textAlign: 'center', marginBottom: 20 }}>
          Reset password
        </h1>
        {step === 4 ? (
          <div className="form-card auth-card" style={{ textAlign: 'center' }}>
            <p style={{ color: 'var(--text-2)' }}>
              Your password has been reset. Log in with your new password.
            </p>
            <Link to="/login" className="btn-primary btn-block" style={{ marginTop: 22 }}>
              Back to log in
            </Link>
          </div>
        ) : (
          <form className="form-card auth-card" onSubmit={submit}>
            {step === 1 && (
              <>
                <div className="field">
                  <label>Email</label>
                  <div className="control">
                    <input
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <FormError>{error}</FormError>
                <button
                  type="submit"
                  className="btn-primary btn-block"
                  style={{ marginTop: 'var(--sp-1)' }}
                  disabled={busy}
                >
                  {busy ? 'Sending…' : 'Send code'}
                </button>
              </>
            )}

            {step === 2 && (
              <>
                <p style={{ color: 'var(--text-2)', fontSize: 'var(--fs-sm)', marginBottom: 18 }}>
                  We sent a 6-digit code to <b>{email}</b>. It expires in 5 minutes.
                </p>
                <div className="field">
                  <label>Verification code</label>
                  <div className="control">
                    <input
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="123456"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      required
                      style={{ letterSpacing: 6, fontWeight: 700 }}
                    />
                  </div>
                </div>
                <FormError>{error}</FormError>
                <button
                  type="submit"
                  className="btn-primary btn-block"
                  style={{ marginTop: 'var(--sp-1)' }}
                  disabled={busy}
                >
                  {busy ? 'Verifying…' : 'Verify code'}
                </button>
              </>
            )}

            {step === 3 && (
              <>
                <div className="field">
                  <label>New password</label>
                  <PasswordInput
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Confirm new password</label>
                  <PasswordInput
                    placeholder="Repeat your password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </div>
                <FormError>{error}</FormError>
                <button
                  type="submit"
                  className="btn-primary btn-block"
                  style={{ marginTop: 'var(--sp-1)' }}
                  disabled={busy}
                >
                  {busy ? 'Resetting…' : 'Reset password'}
                </button>
              </>
            )}

            <div className="auth-links stack">
              <Link to="/login" className="link">
                Back to log in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
