import { createHash } from 'node:crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

// Normalization follows Google's Customer Match / Data Manager formatting rules.
// Badly normalized values still upload fine but silently fail to match.

const sha256 = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');

/** Hash a normalized value, leaving missing values empty rather than hashing ''. */
const hashOrNull = (value: string | null): string | null => (value ? sha256(value) : null);

export const normalizeEmail = (email: string | null): string | null => {
  if (!email) {
    return null;
  }
  const cleaned = email.replace(/\s/gu, '').toLowerCase();
  const at = cleaned.lastIndexOf('@');
  if (at <= 0) {
    return null;
  }
  let local = cleaned.slice(0, at);
  const domain = cleaned.slice(at + 1);
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replace(/\+.*$/u, '').replace(/\./gu, '');
  }
  return local ? `${local}@${domain}` : null;
};

/**
 * E.164 with the leading +, which is required when hashing.
 * Numbers that aren't valid for their country, such as truncated ones, are treated as missing.
 * A leading 00, the international dialing prefix in most countries, is read as +.
 */
export const normalizePhone = (phone: string | null): string | null => {
  if (!phone) {
    return null;
  }
  const digits = phone.replace(/\D/gu, '').replace(/^00/u, '');
  const parsed = parsePhoneNumberFromString(`+${digits}`);
  return parsed?.isValid() ? parsed.number : null;
};

export const normalizeName = (name: string | null): string | null => {
  const cleaned = name?.trim().toLowerCase();
  return cleaned || null;
};

/**
 * Zips are sent unhashed. US ZIP+4 codes are cut to their first five digits.
 * Otherwise, anything but letters, digits and spaces is likely junk, so it's left out.
 */
export const normalizeZip = (zip: string | null, countryCode: string | null): string | null => {
  let trimmed = zip?.trim();
  if (countryCode === 'US' && trimmed) {
    trimmed = /^(\d{5})-\d{0,4}$/u.exec(trimmed)?.[1] ?? trimmed;
  }
  return trimmed && /^[a-z0-9 ]+$/iu.test(trimmed) ? trimmed : null;
};

export const hashEmail = (email: string | null): string | null => hashOrNull(normalizeEmail(email));
export const hashPhone = (phone: string | null): string | null => hashOrNull(normalizePhone(phone));
export const hashName = (name: string | null): string | null => hashOrNull(normalizeName(name));
