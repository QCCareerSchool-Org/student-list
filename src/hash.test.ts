import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { hashEmail, hashName, hashPhone, normalizeEmail, normalizeName, normalizePhone, normalizeZip } from './hash.js';

const sha256 = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');

test('emails are lowercased with all whitespace removed', () => {
  assert.equal(normalizeEmail(' Jane.Doe @Example.COM\t'), 'jane.doe@example.com');
});

test('periods before the domain are removed for gmail.com and googlemail.com', () => {
  assert.equal(normalizeEmail('Jane.Doe@Gmail.com'), 'janedoe@gmail.com');
  assert.equal(normalizeEmail('j.a.n.e@googlemail.com'), 'jane@googlemail.com');
});

test('periods are kept for other domains, including in the domain itself', () => {
  assert.equal(normalizeEmail('jane.doe@yahoo.com'), 'jane.doe@yahoo.com');
  assert.equal(normalizeEmail('jane.doe@mail.gmail.com'), 'jane.doe@mail.gmail.com');
});

test('a plus suffix is removed for gmail.com and googlemail.com only', () => {
  assert.equal(normalizeEmail('jane.doe+ads@gmail.com'), 'janedoe@gmail.com');
  assert.equal(normalizeEmail('jane+ads@googlemail.com'), 'jane@googlemail.com');
  assert.equal(normalizeEmail('jane+ads@example.com'), 'jane+ads@example.com');
});

test('emails without a usable local part or @ are treated as missing', () => {
  assert.equal(normalizeEmail(null), null);
  assert.equal(normalizeEmail(''), null);
  assert.equal(normalizeEmail('   '), null);
  assert.equal(normalizeEmail('jane.example.com'), null);
  assert.equal(normalizeEmail('@example.com'), null);
  assert.equal(normalizeEmail('+ads@gmail.com'), null);
});

test('phones become E.164 with a leading +', () => {
  assert.equal(normalizePhone('+1 (613) 555-1234'), '+16135551234');
  assert.equal(normalizePhone('44 20 7946 0958'), '+442079460958');
});

test('phones that cannot be E.164 are treated as missing', () => {
  assert.equal(normalizePhone(null), null);
  assert.equal(normalizePhone('ext.'), null);
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone('+0 613 555 1234'), null);
  assert.equal(normalizePhone('1234567890123456'), null);
});

test('a leading 00, the international dialing prefix, is read as +', () => {
  assert.equal(normalizePhone('0033 6 12 34 56 78'), '+33612345678');
  assert.equal(normalizePhone('00 44 20 7946 0958'), '+442079460958');
  assert.equal(normalizePhone('0016135551234'), '+16135551234');
});

test('phones that are not valid for their country are treated as missing', () => {
  assert.equal(normalizePhone('+1308'), null);
  assert.equal(normalizePhone('+1308555'), null);
  assert.equal(normalizePhone('+1 308 555 12'), null);
  assert.equal(normalizePhone('+1 123 456 7890'), null);
  assert.equal(normalizePhone('+1 555 555 1234'), null);
  assert.equal(normalizePhone('+44 20 7946 095'), null);
  assert.equal(normalizePhone('+1 308 234 5678'), '+13082345678');
  assert.equal(normalizePhone('+61 412 345 678'), '+61412345678');
});

test('names are trimmed and lowercased', () => {
  assert.equal(normalizeName('  Mary Ann '), 'mary ann');
  assert.equal(normalizeName('   '), null);
  assert.equal(normalizeName(null), null);
});

test('zips are trimmed and kept only if they are letters, digits and spaces', () => {
  assert.equal(normalizeZip(' K1A 0B1 ', 'CA'), 'K1A 0B1');
  assert.equal(normalizeZip('90210', 'US'), '90210');
  assert.equal(normalizeZip('sw1a 1aa', 'GB'), 'sw1a 1aa');
  assert.equal(normalizeZip('K1A-0B1', 'CA'), null);
  assert.equal(normalizeZip('1000-001', 'PT'), null);
  assert.equal(normalizeZip('N/A', 'US'), null);
  assert.equal(normalizeZip('   ', 'US'), null);
  assert.equal(normalizeZip(null, 'US'), null);
});

test('US ZIP+4 codes are cut to five digits', () => {
  assert.equal(normalizeZip('90210-1234', 'US'), '90210');
  assert.equal(normalizeZip(' 90210- ', 'US'), '90210');
  assert.equal(normalizeZip('90210-1234', 'PR'), null);
  assert.equal(normalizeZip('9021-1234', 'US'), null);
});

test('hashes are lowercase hex SHA-256 of the normalized value', () => {
  assert.equal(hashEmail(' Jane.Doe@Gmail.com'), sha256('janedoe@gmail.com'));
  assert.equal(hashPhone('+1 (613) 555-1234'), sha256('+16135551234'));
  assert.equal(hashName(' Jane '), sha256('jane'));
  assert.match(hashEmail('a@example.com')!, /^[0-9a-f]{64}$/u);
});

test('missing values are left empty rather than hashing an empty string', () => {
  assert.equal(hashEmail('not an email'), null);
  assert.equal(hashPhone(''), null);
  assert.equal(hashName(' '), null);
});
