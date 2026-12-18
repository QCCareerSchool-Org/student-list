import { normalizePhone } from './hash.js';

export interface LeadRequest {
  /** UUID */
  leadId: string;
  email: string;
  phone: string | null;
  countryCode: string | null;
  gclid: string | null;
  gbraid: string | null;
  wbraid: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  /** Encoded details of the visit that began with the ad click */
  sessionAttributes: string | null;
  /** America/Toronto local time, YYYY-MM-DDTHH:mm:ss */
  created: string;
}

export interface QualifiedLead {
  /** The repeat request's lead ID */
  leadId: string;
  email: string;
  /** E.164 */
  phone: string | null;
  gclid: string | null;
  gbraid: string | null;
  wbraid: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  sessionAttributes: string | null;
  /** Time of the repeat request, ISO 8601 with UTC offset */
  qualifiedAt: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far back conversions are exported */
export const WINDOW_DAYS = 90;
const WINDOW_MS = WINDOW_DAYS * DAY_MS;
/** Sooner repeats are likely resubmitted forms or the same visit, not renewed interest. */
const MIN_GAP_MS = DAY_MS;

/** EEA, UK, and Switzerland: Google doesn't support IP matching there and asks that IPs not be sent. */
const NO_IP_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT',
  'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH',
]);

const torontoOffset = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', timeZoneName: 'longOffset' });

/** Add the UTC offset to a Toronto local time. */
export const withTorontoOffset = (local: string): string => {
  // Reading the time as EST lands on the correct side of both DST changes
  const parts = torontoOffset.formatToParts(new Date(`${local}-05:00`));
  const offset = parts.find(p => p.type === 'timeZoneName')?.value.replace('GMT', '');
  return `${local}${offset}`;
};

/** Leads can hold free-form numbers, so only accept those whose country code is known. */
export const leadPhone = (phone: string | null, countryCode: string | null): string | null => {
  const trimmed = phone?.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('+')) {
    return normalizePhone(trimmed);
  }
  const digits = trimmed.replace(/\D/gu, '');
  if ((countryCode === 'US' || countryCode === 'CA') && /^1?[2-9]\d{9}$/u.test(digits)) {
    return `+1${digits.slice(-10)}`;
  }
  return null;
};

/** Null when the country is unknown or excluded. Facebook leads are stored with a placeholder of 127.0.0.1. */
export const leadIpAddress = (ipAddress: string | null, countryCode: string | null): string | null => {
  if (!ipAddress || ipAddress === '127.0.0.1' || !countryCode || NO_IP_COUNTRIES.has(countryCode)) {
    return null;
  }
  return ipAddress;
};

const clickIds = (request: LeadRequest): Pick<QualifiedLead, 'gclid' | 'gbraid' | 'wbraid' | 'sessionAttributes'> => ({
  gclid: request.gclid?.trim() || null,
  gbraid: request.gbraid?.trim() || null,
  wbraid: request.wbraid?.trim() || null,
  sessionAttributes: request.sessionAttributes?.trim() || null,
});

/** Requests grouped by trimmed, lowercased email, keeping their order */
const groupByEmail = (requests: LeadRequest[]): Map<string, LeadRequest[]> => {
  const byEmail = new Map<string, LeadRequest[]>();
  for (const request of requests) {
    const key = request.email.trim().toLowerCase();
    const group = byEmail.get(key);
    if (group) {
      group.push(request);
    } else {
      byEmail.set(key, [ request ]);
    }
  }
  return byEmail;
};

const requestTime = (request: LeadRequest): number => Date.parse(withTorontoOffset(request.created));

/** Index of the earliest request at least 24 hours after the first, or -1 */
const repeatIndex = (group: LeadRequest[]): number => {
  const first = requestTime(group[0]!);
  return group.findIndex(r => requestTime(r) - first >= MIN_GAP_MS);
};

export interface SecondRequester {
  /** Trimmed and lowercased */
  email: string;
  /** E.164 */
  phone: string | null;
}

/**
 * Everyone who has ever made a repeat request, as defined for getQualifiedLeads, for a Customer Match list.
 * Unlike conversions, the latest known phone is used, even from after the repeat.
 *
 * @param requests every request made by the people being considered, oldest first
 */
export const getSecondRequesters = (requests: LeadRequest[]): SecondRequester[] =>
  [ ...groupByEmail(requests) ]
    .filter(([ , group ]) => repeatIndex(group) !== -1)
    .map(([ email, group ]) => ({
      email,
      phone: [ ...group ].reverse().map(r => leadPhone(r.phone, r.countryCode)).find(Boolean) ?? null,
    }));

/**
 * One conversion for each person whose repeat request was made in the 90 days before `now`,
 * however long ago the first one was. The repeat request is the earliest one made at least
 * 24 hours after the first.
 *
 * Only data up to the repeat request is used, so a conversion stays identical each time
 * Google re-imports the file, even if the person makes more requests later.
 *
 * @param requests every request made by the people being considered, oldest first
 */
export const getQualifiedLeads = (requests: LeadRequest[], now: Date): QualifiedLead[] => {
  const qualified: QualifiedLead[] = [];
  for (const group of groupByEmail(requests).values()) {
    const index = repeatIndex(group);
    if (index === -1 || requestTime(group[index]!) < now.getTime() - WINDOW_MS) {
      continue;
    }
    const repeat = group[index]!;
    // newest first, so that the latest phone and click known at the time are used
    const known = group.slice(0, index + 1).reverse();
    // Take all click IDs from one request: Google prefers gclid, so an old one would override a newer wbraid
    const click = known.map(clickIds).find(c => c.gclid || c.gbraid || c.wbraid);
    // Session attributes supplement the click ID, so they must describe the same click
    const session = click ?? known.map(clickIds).find(c => c.sessionAttributes);
    qualified.push({
      leadId: repeat.leadId,
      email: repeat.email,
      phone: known.map(r => leadPhone(r.phone, r.countryCode)).find(Boolean) ?? null,
      gclid: click?.gclid ?? null,
      gbraid: click?.gbraid ?? null,
      wbraid: click?.wbraid ?? null,
      ipAddress: leadIpAddress(repeat.ipAddress, repeat.countryCode),
      userAgent: repeat.userAgent?.trim() || null,
      sessionAttributes: session?.sessionAttributes ?? null,
      qualifiedAt: withTorontoOffset(repeat.created),
    });
  }
  return qualified;
};

export interface LeadConversion extends Omit<QualifiedLead, 'qualifiedAt'> {
  /** Time of the request, ISO 8601 with UTC offset */
  createdAt: string;
}

/**
 * One conversion for every request made in the 90 days before `now`, using only that request's own data.
 *
 * @param requests the requests being considered, oldest first
 */
export const getLeadConversions = (requests: LeadRequest[], now: Date): LeadConversion[] =>
  requests
    .filter(r => requestTime(r) >= now.getTime() - WINDOW_MS)
    .map(r => {
      const ids = clickIds(r);
      return {
        leadId: r.leadId,
        email: r.email,
        phone: leadPhone(r.phone, r.countryCode),
        ...ids,
        ipAddress: leadIpAddress(r.ipAddress, r.countryCode),
        userAgent: r.userAgent?.trim() || null,
        createdAt: withTorontoOffset(r.created),
      };
    });
