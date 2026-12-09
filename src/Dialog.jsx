import React, { useEffect, useRef } from 'react';
import { useScrollLock } from './useScrollLock.js';
import { XIcon } from './icons.jsx';

/**
 * A centred modal: scrim, card, close button, Escape to close. On phones it
 * becomes a bottom sheet. `wide` fits the verification steps.
 */
export default function Dialog({ open, onClose, title, children, wide = false, labelledBy }) {
  const cardRef = useRef(null);
  useScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    document.addEventListener('keydown', onKey);
    // Focus the dialog so keyboard and screen-reader users land inside it.
    cardRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="dialog-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className={`dialog-card${wide ? ' wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy || 'dialog-title'}
        tabIndex={-1}
        ref={cardRef}
      >
        {onClose && (
          <button className="dialog-close" aria-label="Close" onClick={onClose}>
            <XIcon size={18} />
          </button>
        )}
        {title && (
          <h2 className="dialog-title" id="dialog-title">
            {title}
          </h2>
        )}
        {children}
      </div>
    </div>
  );
}
