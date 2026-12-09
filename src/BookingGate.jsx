import React from 'react';
import Dialog from './Dialog.jsx';
import { useApp } from './store.jsx';
import { bookingChecklist } from './readiness.js';
import { CheckIcon, ChevronRightIcon } from './icons.jsx';

/**
 * Shown when "Continue to payment" is pressed and the account is missing what a
 * booking needs. Lists every item with a tick for what's done, and one clear
 * next step: the profile page for typed details, the ID check for the rest.
 */
export default function BookingGate({ open, user, onClose, onGoProfile, onVerifyId }) {
  const { kyc } = useApp();
  const items = bookingChecklist(user, kyc);
  const needsProfile = items.some((i) => !i.done && i.fix === 'profile');
  const needsId = items.some((i) => !i.done && i.fix === 'id');

  return (
    <Dialog open={open} onClose={onClose} title="A few details before you book">
      <p className="gate-lead">
        Hosts need to know who&apos;s renting their car. Finish these and you&apos;ll come straight
        back to this booking, just as you left it.
      </p>
      <ul className="gate-list">
        {items.map((item) => (
          <li key={item.key} className={item.done ? 'done' : ''}>
            <span className="gate-tick" aria-hidden="true">
              {item.done && <CheckIcon size={13} />}
            </span>
            <span className="gate-label">{item.label}</span>
            <span className="gate-where">
              {item.done ? 'Done' : item.fix === 'id' ? 'ID check' : 'Profile'}
            </span>
          </li>
        ))}
      </ul>
      <div className="gate-actions">
        {needsProfile ? (
          <button className="btn-primary btn-block" onClick={onGoProfile}>
            Finish my profile <ChevronRightIcon size={16} />
          </button>
        ) : needsId ? (
          <button className="btn-primary btn-block" onClick={onVerifyId}>
            Verify my ID <ChevronRightIcon size={16} />
          </button>
        ) : null}
        <button className="btn-secondary btn-block" onClick={onClose}>
          Not now
        </button>
      </div>
      {needsProfile && needsId && (
        <p className="gate-note">The ID check comes right after, here in your booking.</p>
      )}
    </Dialog>
  );
}
