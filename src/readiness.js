// What a renter needs on their account before a booking can be created, the
// same rule the backend applies (POST /client/bookings answers 403 without a
// mobile number, ID number, date of birth and gender) and the app checks.
//
// Two kinds of fix:
//   'profile' — typed on the profile page (name, mobile number, gender)
//   'id'      — filled in by the ID check (ID number, date of birth). Like the
//               app, these are never typed by hand; verifying is only offered
//               here, inside a booking, never from the profile.

/** An approved ID check, automatic or done by the Ardena team. */
export const idVerified = (kyc) => kyc?.status === 'approved';

export function bookingChecklist(user, kyc) {
  if (!user) return [];
  const hasIdDetails = Boolean(user.idNumber && user.dob);
  const items = [
    { key: 'name', label: 'Your full name', fix: 'profile', done: Boolean(user.fullName) },
    { key: 'phone', label: 'Mobile number', fix: 'profile', done: Boolean(user.phone) },
    { key: 'gender', label: 'Gender', fix: 'profile', done: Boolean(user.gender) },
    {
      key: 'id',
      label: 'ID check',
      fix: 'id',
      done: idVerified(kyc) || hasIdDetails,
    },
  ];
  // Verified by hand (Ardena team) without the ID details landing on the
  // profile: the booking still needs them, so they're typed in once.
  if (idVerified(kyc) && !hasIdDetails) {
    items.push({ key: 'iddetails', label: 'ID number and date of birth', fix: 'profile', done: false });
  }
  return items;
}

export function missingForBooking(user, kyc) {
  return bookingChecklist(user, kyc).filter((item) => !item.done);
}

/** Whole years old on today's date, or null without a date of birth. */
export function ageFromDob(dob) {
  if (!dob) return null;
  const birth = new Date(`${String(dob).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

// The booking form is saved while the renter steps away to finish their
// profile, so they come back to the same dates and choices.
const DRAFT_KEY = (carId) => `ardena.web.bookingDraft.${carId}`;

export function saveBookingDraft(carId, draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY(carId), JSON.stringify(draft));
  } catch {
    /* private mode: the form just starts fresh */
  }
}

export function takeBookingDraft(carId) {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY(carId));
    if (!raw) return null;
    sessionStorage.removeItem(DRAFT_KEY(carId));
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
