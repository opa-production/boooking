// Copied from ardena-app src/packages/data/countries.js; keep the two in step.
/**
 * Country dial codes for phone sign-up.
 *
 * Tuples rather than objects: [iso2, name, dialCode, nsnLength].
 *
 * `nsnLength` is the national significant number length — the digits *after* the
 * dial code and after any trunk "0" is stripped. A number means exactly that many
 * digits; an array means any of them; `null` means we don't have a reliable figure
 * and validation falls back to E.164's 4–15 range. It is deliberately advisory —
 * the OTP is what actually proves the number, so a length check that is too strict
 * would block real users (ported numbers, new ranges) for no benefit.
 *
 * Flags are not stored. They are derived from the ISO code — a flag emoji is just
 * the two letters as regional-indicator code points — which keeps 200 lines of
 * data from carrying 200 emoji that could drift out of sync with the codes.
 */

const COUNTRY_TUPLES = [
  ['AF', 'Afghanistan', '93', 9],
  ['AL', 'Albania', '355', 9],
  ['DZ', 'Algeria', '213', 9],
  ['AD', 'Andorra', '376', 6],
  ['AO', 'Angola', '244', 9],
  ['AG', 'Antigua and Barbuda', '1268', 7],
  ['AR', 'Argentina', '54', 10],
  ['AM', 'Armenia', '374', 8],
  ['AU', 'Australia', '61', 9],
  ['AT', 'Austria', '43', null],
  ['AZ', 'Azerbaijan', '994', 9],
  ['BS', 'Bahamas', '1242', 7],
  ['BH', 'Bahrain', '973', 8],
  ['BD', 'Bangladesh', '880', 10],
  ['BB', 'Barbados', '1246', 7],
  ['BY', 'Belarus', '375', 9],
  ['BE', 'Belgium', '32', 9],
  ['BZ', 'Belize', '501', 7],
  ['BJ', 'Benin', '229', 8],
  ['BT', 'Bhutan', '975', 8],
  ['BO', 'Bolivia', '591', 8],
  ['BA', 'Bosnia and Herzegovina', '387', 8],
  ['BW', 'Botswana', '267', 8],
  ['BR', 'Brazil', '55', [10, 11]],
  ['BN', 'Brunei', '673', 7],
  ['BG', 'Bulgaria', '359', null],
  ['BF', 'Burkina Faso', '226', 8],
  ['BI', 'Burundi', '257', 8],
  ['KH', 'Cambodia', '855', [8, 9]],
  ['CM', 'Cameroon', '237', 9],
  ['CA', 'Canada', '1', 10],
  ['CV', 'Cape Verde', '238', 7],
  ['CF', 'Central African Republic', '236', 8],
  ['TD', 'Chad', '235', 8],
  ['CL', 'Chile', '56', 9],
  ['CN', 'China', '86', 11],
  ['CO', 'Colombia', '57', 10],
  ['KM', 'Comoros', '269', 7],
  ['CG', 'Congo - Brazzaville', '242', 9],
  ['CD', 'Congo - Kinshasa', '243', 9],
  ['CR', 'Costa Rica', '506', 8],
  ['CI', 'Côte d’Ivoire', '225', 10],
  ['HR', 'Croatia', '385', 9],
  ['CU', 'Cuba', '53', 8],
  ['CY', 'Cyprus', '357', 8],
  ['CZ', 'Czechia', '420', 9],
  ['DK', 'Denmark', '45', 8],
  ['DJ', 'Djibouti', '253', 8],
  ['DM', 'Dominica', '1767', 7],
  ['DO', 'Dominican Republic', '1809', 7],
  ['EC', 'Ecuador', '593', 9],
  ['EG', 'Egypt', '20', 10],
  ['SV', 'El Salvador', '503', 8],
  ['GQ', 'Equatorial Guinea', '240', 9],
  ['ER', 'Eritrea', '291', 7],
  ['EE', 'Estonia', '372', null],
  ['SZ', 'Eswatini', '268', 8],
  ['ET', 'Ethiopia', '251', 9],
  ['FJ', 'Fiji', '679', 7],
  ['FI', 'Finland', '358', null],
  ['FR', 'France', '33', 9],
  ['GA', 'Gabon', '241', 8],
  ['GM', 'Gambia', '220', 7],
  ['GE', 'Georgia', '995', 9],
  ['DE', 'Germany', '49', null],
  ['GH', 'Ghana', '233', 9],
  ['GR', 'Greece', '30', 10],
  ['GD', 'Grenada', '1473', 7],
  ['GT', 'Guatemala', '502', 8],
  ['GN', 'Guinea', '224', 9],
  ['GW', 'Guinea-Bissau', '245', 7],
  ['GY', 'Guyana', '592', 7],
  ['HT', 'Haiti', '509', 8],
  ['HN', 'Honduras', '504', 8],
  ['HK', 'Hong Kong SAR China', '852', 8],
  ['HU', 'Hungary', '36', 9],
  ['IS', 'Iceland', '354', 7],
  ['IN', 'India', '91', 10],
  ['ID', 'Indonesia', '62', null],
  ['IR', 'Iran', '98', 10],
  ['IQ', 'Iraq', '964', 10],
  ['IE', 'Ireland', '353', 9],
  ['IL', 'Israel', '972', 9],
  ['IT', 'Italy', '39', null],
  ['JM', 'Jamaica', '1876', 7],
  ['JP', 'Japan', '81', null],
  ['JO', 'Jordan', '962', 9],
  ['KZ', 'Kazakhstan', '7', 10],
  ['KE', 'Kenya', '254', 9],
  ['KI', 'Kiribati', '686', 5],
  ['KW', 'Kuwait', '965', 8],
  ['KG', 'Kyrgyzstan', '996', 9],
  ['LA', 'Laos', '856', null],
  ['LV', 'Latvia', '371', 8],
  ['LB', 'Lebanon', '961', 8],
  ['LS', 'Lesotho', '266', 8],
  ['LR', 'Liberia', '231', null],
  ['LY', 'Libya', '218', 9],
  ['LI', 'Liechtenstein', '423', 7],
  ['LT', 'Lithuania', '370', 8],
  ['LU', 'Luxembourg', '352', 9],
  ['MO', 'Macao SAR China', '853', 8],
  ['MG', 'Madagascar', '261', 9],
  ['MW', 'Malawi', '265', 9],
  ['MY', 'Malaysia', '60', null],
  ['MV', 'Maldives', '960', 7],
  ['ML', 'Mali', '223', 8],
  ['MT', 'Malta', '356', 8],
  ['MR', 'Mauritania', '222', 8],
  ['MU', 'Mauritius', '230', 8],
  ['MX', 'Mexico', '52', 10],
  ['MD', 'Moldova', '373', 8],
  ['MC', 'Monaco', '377', null],
  ['MN', 'Mongolia', '976', 8],
  ['ME', 'Montenegro', '382', 8],
  ['MA', 'Morocco', '212', 9],
  ['MZ', 'Mozambique', '258', 9],
  ['MM', 'Myanmar (Burma)', '95', null],
  ['NA', 'Namibia', '264', 9],
  ['NP', 'Nepal', '977', 10],
  ['NL', 'Netherlands', '31', 9],
  ['NZ', 'New Zealand', '64', null],
  ['NI', 'Nicaragua', '505', 8],
  ['NE', 'Niger', '227', 8],
  ['NG', 'Nigeria', '234', 10],
  ['KP', 'North Korea', '850', null],
  ['MK', 'North Macedonia', '389', 8],
  ['NO', 'Norway', '47', 8],
  ['OM', 'Oman', '968', 8],
  ['PK', 'Pakistan', '92', 10],
  ['PS', 'Palestinian Territories', '970', 9],
  ['PA', 'Panama', '507', 8],
  ['PG', 'Papua New Guinea', '675', 8],
  ['PY', 'Paraguay', '595', 9],
  ['PE', 'Peru', '51', 9],
  ['PH', 'Philippines', '63', 10],
  ['PL', 'Poland', '48', 9],
  ['PT', 'Portugal', '351', 9],
  ['PR', 'Puerto Rico', '1787', 7],
  ['QA', 'Qatar', '974', 8],
  ['RO', 'Romania', '40', 9],
  ['RU', 'Russia', '7', 10],
  ['RW', 'Rwanda', '250', 9],
  ['WS', 'Samoa', '685', null],
  ['SM', 'San Marino', '378', null],
  ['SA', 'Saudi Arabia', '966', 9],
  ['SN', 'Senegal', '221', 9],
  ['RS', 'Serbia', '381', null],
  ['SC', 'Seychelles', '248', 7],
  ['SL', 'Sierra Leone', '232', 8],
  ['SG', 'Singapore', '65', 8],
  ['SK', 'Slovakia', '421', 9],
  ['SI', 'Slovenia', '386', 8],
  ['SB', 'Solomon Islands', '677', null],
  ['SO', 'Somalia', '252', null],
  ['ZA', 'South Africa', '27', 9],
  ['KR', 'South Korea', '82', null],
  ['SS', 'South Sudan', '211', 9],
  ['ES', 'Spain', '34', 9],
  ['LK', 'Sri Lanka', '94', 9],
  ['SD', 'Sudan', '249', 9],
  ['SR', 'Suriname', '597', null],
  ['SE', 'Sweden', '46', null],
  ['CH', 'Switzerland', '41', 9],
  ['SY', 'Syria', '963', 9],
  ['TW', 'Taiwan', '886', 9],
  ['TJ', 'Tajikistan', '992', 9],
  ['TZ', 'Tanzania', '255', 9],
  ['TH', 'Thailand', '66', 9],
  ['TL', 'Timor-Leste', '670', null],
  ['TG', 'Togo', '228', 8],
  ['TO', 'Tonga', '676', null],
  ['TT', 'Trinidad and Tobago', '1868', 7],
  ['TN', 'Tunisia', '216', 8],
  ['TR', 'Türkiye', '90', 10],
  ['TM', 'Turkmenistan', '993', 8],
  ['UG', 'Uganda', '256', 9],
  ['UA', 'Ukraine', '380', 9],
  ['AE', 'United Arab Emirates', '971', 9],
  ['GB', 'United Kingdom', '44', 10],
  ['US', 'United States', '1', 10],
  ['UY', 'Uruguay', '598', 8],
  ['UZ', 'Uzbekistan', '998', 9],
  ['VU', 'Vanuatu', '678', null],
  ['VE', 'Venezuela', '58', 10],
  ['VN', 'Vietnam', '84', 9],
  ['YE', 'Yemen', '967', 9],
  ['ZM', 'Zambia', '260', 9],
  ['ZW', 'Zimbabwe', '263', 9],
];

/**
 * ISO 3166-1 alpha-2 → flag emoji.
 *
 * 'KE' → 🇰🇪. Each letter maps to its regional indicator symbol (U+1F1E6 is 'A'),
 * and a pair of those is what every platform renders as a flag.
 */
export const flagEmoji = (iso2) => {
  if (!iso2 || iso2.length !== 2) return '';
  const upper = iso2.toUpperCase();
  const first = upper.codePointAt(0);
  const second = upper.codePointAt(1);
  if (first < 65 || first > 90 || second < 65 || second > 90) return '';
  return String.fromCodePoint(0x1f1e6 + first - 65, 0x1f1e6 + second - 65);
};

export const COUNTRIES = COUNTRY_TUPLES.map(([iso2, name, dial, len]) => ({
  iso2,
  name,
  dial,
  len,
  flag: flagEmoji(iso2),
})).sort((a, b) => a.name.localeCompare(b.name));

const BY_ISO = COUNTRIES.reduce((acc, c) => {
  acc[c.iso2] = c;
  return acc;
}, {});

/** Shown when we cannot work out where the user is. Ardena's home market. */
export const DEFAULT_COUNTRY = BY_ISO.KE;

export const findCountry = (iso2) => (iso2 ? BY_ISO[String(iso2).toUpperCase()] : undefined) || null;

/**
 * Countries pinned to the top of the picker before the A–Z list.
 *
 * Ardena operates in East Africa, so these are one tap away rather than a scroll
 * through 190 entries. They stay in the main list too — a user who scrolls to "K"
 * looking for Kenya should find it there.
 */
export const PRIORITY_ISO = ['KE', 'UG', 'TZ', 'RW', 'ET', 'NG', 'ZA', 'GB', 'US'];

/** True when `digits` could be a complete national number for `country`. */
const isPlausibleLength = (country, digits) => {
  if (typeof country?.len === 'number') return digits.length === country.len;
  if (Array.isArray(country?.len)) return country.len.includes(digits.length);
  return digits.length >= 4;
};

/**
 * Reduce whatever the user typed to the national significant number.
 *
 * Three things get stripped, because all three are things people really type:
 *   - anything that isn't a digit — spaces, dashes, brackets, a leading '+'
 *   - the country's own dial code, when they typed the number in full
 *     international form ("+254712345678" or "254712345678")
 *   - a leading trunk zero ("0712 345 678"), which is domestic-only and would
 *     otherwise survive into E.164 as +254 0712…, which goes nowhere
 *
 * The dial code is only stripped when what remains is itself a plausible complete
 * number. Without that guard, a national number that merely opens with the same
 * digits would lose its first digits — and half-typed input would be mangled on
 * the way to being finished.
 *
 * @param {string} input
 * @param {Object} [country] omit to skip dial-code stripping
 */
export const toNationalDigits = (input, country) => {
  const digits = String(input || '').replace(/\D/g, '');

  if (country?.dial && digits.length > country.dial.length && digits.startsWith(country.dial)) {
    const remainder = digits.slice(country.dial.length).replace(/^0+/, '');
    if (isPlausibleLength(country, remainder)) return remainder;
  }

  return digits.replace(/^0+/, '');
};

/** '+254712345678' from a country and whatever the user typed. */
export const toE164 = (country, input) => `+${country.dial}${toNationalDigits(input, country)}`;

/**
 * Most digits worth accepting for a country — what the input's maxLength is
 * derived from, so a 9-digit market cannot take a 14-digit entry in the first
 * place. Falls back to what E.164 leaves after the dial code.
 */
export const maxDigitsFor = (country) => {
  if (typeof country?.len === 'number') return country.len;
  if (Array.isArray(country?.len)) return Math.max(...country.len);
  return Math.max(4, 15 - String(country?.dial || '').length);
};

/**
 * Advisory length check. Returns null when the number looks sendable, or a short
 * message naming what is wrong.
 */
export const validatePhone = (country, input) => {
  const national = toNationalDigits(input, country);
  if (!national) return 'Enter your phone number.';

  const expected = country?.len;
  if (typeof expected === 'number') {
    if (national.length < expected) return `A ${country.name} number has ${expected} digits after ${country.dial}.`;
    if (national.length > expected) return `That's ${national.length - expected} digit${national.length - expected > 1 ? 's' : ''} too many.`;
    return null;
  }
  if (Array.isArray(expected)) {
    if (expected.includes(national.length)) return null;
    return `A ${country.name} number has ${expected.join(' or ')} digits after ${country.dial}.`;
  }

  // No length on file. The floor is not E.164's own 4-digit minimum but whatever
  // makes the '+<dial><national>' string reach 9 characters, because that is the
  // shortest the backend will accept. Letting a shorter number through here just
  // trades a clear message for a server 422 that arrives as "check the details".
  const minNational = Math.max(4, 9 - 1 - country.dial.length);
  if (national.length < minNational) return 'That number looks too short.';
  if (national.length + country.dial.length > 15) return 'That number looks too long.';
  return null;
};

/**
 * Group the national digits for readability as the user types.
 *
 * Deliberately generic — 3-3-3-3 suits most of the markets in the list and never
 * fights the user's own spacing, since the value stored is always the raw digits.
 */
export const formatNationalDigits = (input, country) => {
  const digits = toNationalDigits(input, country);
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
};

export default COUNTRIES;
