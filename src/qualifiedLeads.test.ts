import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getLeadConversions, getQualifiedLeads, getSecondRequesters, leadIpAddress, leadPhone, withTorontoOffset, type LeadRequest } from './qualifiedLeads.js';

const now = new Date('2026-12-16T12:00:00-05:00');

const request = (created: string, overrides: Partial<LeadRequest> = {}): LeadRequest => ({
  leadId: created,
  email: 'a@example.com',
  phone: null,
  countryCode: 'CA',
  gclid: null,
  gbraid: null,
  wbraid: null,
  ipAddress: null,
  userAgent: null,
  sessionAttributes: null,
  created,
  ...overrides,
});

test('a single request does not qualify', () => {
  assert.deepEqual(getQualifiedLeads([ request('2026-12-01T10:00:00') ], now), []);
});

test('the second request is the conversion, even when there is a third', () => {
  const result = getQualifiedLeads([
    request('2026-10-01T10:00:00', { gclid: 'one', phone: '+16135551234' }),
    request('2026-12-01T10:00:00', { email: 'A@Example.com ' }),
    request('2026-12-05T10:00:00', { gclid: 'three', phone: '+16135559999' }),
  ], now);
  assert.equal(result.length, 1);
  assert.equal(result[0]?.leadId, '2026-12-01T10:00:00');
  assert.equal(result[0]?.qualifiedAt, '2026-12-01T10:00:00-05:00');
  assert.equal(result[0]?.gclid, 'one');
  assert.equal(result[0]?.phone, '+16135551234');
});

test('only the second request has to be within 90 days', () => {
  const count = (...dates: string[]) => getQualifiedLeads(dates.map(d => request(d)), now).length;
  assert.equal(count('2020-01-01T10:00:00', '2026-09-18T14:00:00'), 1);
  assert.equal(count('2020-01-01T10:00:00', '2026-09-17T10:00:00'), 0);
  // a recent third request doesn't bring back an old second one
  assert.equal(count('2020-01-01T10:00:00', '2020-02-01T10:00:00', '2026-12-01T10:00:00'), 0);
});

test('the repeat request is the earliest one at least 24 hours after the first', () => {
  const ids = (...dates: string[]) => getQualifiedLeads(dates.map(d => request(d)), now).map(l => l.leadId);
  assert.deepEqual(ids('2026-12-01T10:00:00', '2026-12-02T09:59:59'), []);
  assert.deepEqual(ids('2026-12-01T10:00:00', '2026-12-02T10:00:00'), [ '2026-12-02T10:00:00' ]);
  assert.deepEqual(
    ids('2026-12-01T10:00:00', '2026-12-01T10:02:00', '2026-12-05T10:00:00', '2026-12-09T10:00:00'),
    [ '2026-12-05T10:00:00' ],
  );
});

test('a gclid from an ignored quick repeat is still used', () => {
  const result = getQualifiedLeads([
    request('2026-12-01T10:00:00', { gclid: 'one' }),
    request('2026-12-01T10:02:00', { gclid: 'two' }),
    request('2026-12-05T10:00:00'),
  ], now);
  assert.equal(result[0]?.gclid, 'two');
});

test('the gclid comes from the second request, falling back to the first', () => {
  const gclid = (first: string | null, second: string | null) => getQualifiedLeads([
    request('2026-01-01T10:00:00', { gclid: first }),
    request('2026-12-01T10:00:00', { gclid: second }),
  ], now)[0]?.gclid;
  assert.equal(gclid('one', 'two'), 'two');
  assert.equal(gclid('one', null), 'one');
  assert.equal(gclid(null, null), null);
});

test('click IDs are never mixed between requests', () => {
  const [ lead ] = getQualifiedLeads([
    request('2026-12-01T10:00:00', { gclid: 'old' }),
    request('2026-12-05T10:00:00', { wbraid: 'new' }),
  ], now);
  assert.equal(lead?.gclid, null);
  assert.equal(lead?.wbraid, 'new');
});

test('IP addresses come from the repeat request and are withheld where Google asks', () => {
  const [ lead ] = getQualifiedLeads([
    request('2026-12-01T10:00:00', { ipAddress: '192.0.2.1' }),
    request('2026-12-05T10:00:00', { ipAddress: '192.0.2.2' }),
  ], now);
  assert.equal(lead?.ipAddress, '192.0.2.2');
  assert.equal(leadIpAddress('2001:db8::1', 'US'), '2001:db8::1');
  assert.equal(leadIpAddress('192.0.2.1', 'GB'), null);
  assert.equal(leadIpAddress('192.0.2.1', 'DE'), null);
  assert.equal(leadIpAddress('192.0.2.1', null), null);
  assert.equal(leadIpAddress('127.0.0.1', 'US'), null);
});

test('the user agent comes from the repeat request', () => {
  const userAgent = (second: string | null) => getQualifiedLeads([
    request('2026-12-01T10:00:00', { userAgent: 'first' }),
    request('2026-12-05T10:00:00', { userAgent: second }),
  ], now)[0]?.userAgent;
  assert.equal(userAgent('second'), 'second');
  assert.equal(userAgent(null), null);
});

test('session attributes come from the same request as the click ID', () => {
  const session = (first: Partial<LeadRequest>, second: Partial<LeadRequest>) => getQualifiedLeads([
    request('2026-12-01T10:00:00', first),
    request('2026-12-05T10:00:00', second),
  ], now)[0]?.sessionAttributes;
  assert.equal(session({ gclid: 'one', sessionAttributes: 's1' }, { gclid: 'two', sessionAttributes: 's2' }), 's2');
  assert.equal(session({ gclid: 'one', sessionAttributes: 's1' }, { sessionAttributes: 's2' }), 's1');
  assert.equal(session({ sessionAttributes: 's1' }, { gclid: 'two' }), null);
  // without any click ID, the latest are used
  assert.equal(session({ sessionAttributes: 's1' }, { sessionAttributes: 's2' }), 's2');
  assert.equal(session({ sessionAttributes: 's1' }, {}), 's1');
});

test('second requesters include repeats of any age, one per person', () => {
  const result = getSecondRequesters([
    request('2020-01-01T10:00:00', { email: 'old@example.com' }),
    request('2020-02-01T10:00:00', { email: 'old@example.com' }),
    request('2026-12-01T10:00:00'),
    request('2026-12-05T10:00:00', { email: ' A@Example.com' }),
    request('2026-12-09T10:00:00'),
    request('2026-12-01T10:00:00', { email: 'quick@example.com' }),
    request('2026-12-01T10:02:00', { email: 'quick@example.com' }),
  ]);
  assert.deepEqual(result.map(r => r.email), [ 'old@example.com', 'a@example.com' ]);
});

test('second requesters get their latest known phone, even from after the repeat', () => {
  const [ person ] = getSecondRequesters([
    request('2026-12-01T10:00:00', { phone: '+16135551234' }),
    request('2026-12-05T10:00:00', { phone: 'not a phone' }),
    request('2026-12-09T10:00:00', { phone: '(613) 555-9999' }),
  ]);
  assert.equal(person?.phone, '+16135559999');
});

test('every lead in the last 90 days is a conversion', () => {
  const ids = getLeadConversions([
    request('2026-09-17T10:00:00'),
    request('2026-09-18T14:00:00'),
    request('2026-12-01T10:00:00'),
    request('2026-12-01T10:02:00'),
  ], now).map(l => l.leadId);
  assert.deepEqual(ids, [ '2026-09-18T14:00:00', '2026-12-01T10:00:00', '2026-12-01T10:02:00' ]);
});

test('lead conversions use only their own request', () => {
  const [ lead ] = getLeadConversions([
    request('2026-12-01T10:00:00', {
      phone: '(613) 555-1234',
      gclid: ' g ',
      sessionAttributes: 's',
      ipAddress: '192.0.2.1',
      userAgent: 'ua',
    }),
  ], now);
  assert.deepEqual(lead, {
    leadId: '2026-12-01T10:00:00',
    email: 'a@example.com',
    phone: '+16135551234',
    gclid: 'g',
    gbraid: null,
    wbraid: null,
    ipAddress: '192.0.2.1',
    userAgent: 'ua',
    sessionAttributes: 's',
    createdAt: '2026-12-01T10:00:00-05:00',
  });
});

test('Toronto offsets follow daylight saving time', () => {
  assert.equal(withTorontoOffset('2026-07-01T10:00:00'), '2026-07-01T10:00:00-04:00');
  assert.equal(withTorontoOffset('2026-03-08T01:59:59'), '2026-03-08T01:59:59-05:00');
  assert.equal(withTorontoOffset('2026-03-08T03:00:00'), '2026-03-08T03:00:00-04:00');
  assert.equal(withTorontoOffset('2026-11-01T00:59:59'), '2026-11-01T00:59:59-04:00');
  assert.equal(withTorontoOffset('2026-11-01T02:00:00'), '2026-11-01T02:00:00-05:00');
});

test('phone numbers need a known country code', () => {
  assert.equal(leadPhone('+44 20 7946 0958', 'GB'), '+442079460958');
  assert.equal(leadPhone('(613) 555-1234', 'CA'), '+16135551234');
  assert.equal(leadPhone('1-613-555-1234', 'US'), '+16135551234');
  assert.equal(leadPhone('020 7946 0958', 'GB'), null);
  assert.equal(leadPhone(null, 'CA'), null);
});
