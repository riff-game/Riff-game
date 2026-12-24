import assert from 'node:assert/strict';
import { evaluateLicense } from '../js/songs/licenses.js';
import {
  isApprovedTrack,
  listApprovedTracks
} from '../js/songs/approvedTracks.js';

const base = 'https://creativecommons.org/licenses/';

const cases = [
  ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'candidate'],
  ['CC BY', base + 'by/4.0/', 'candidate'],
  ['CC BY 3.0', base + 'by/3.0/', 'candidate'],
  ['CC BY-SA', base + 'by-sa/4.0/', 'review'],
  ['CC BY-NC', base + 'by-nc/4.0/', 'review'],
  ['CC BY-NC-SA', base + 'by-nc-sa/4.0/', 'review'],
  ['CC BY-ND', base + 'by-nd/4.0/', 'blocked'],
  ['CC BY-NC-ND', base + 'by-nc-nd/4.0/', 'blocked'],
  ['Unknown', 'All rights reserved', 'blocked'],
  ['Missing', null, 'blocked'],
  ['Fake domain', 'https://creativecommons.org.example.com/licenses/by/4.0/', 'blocked'],
  ['Invalid version', base + 'by/9.0/', 'blocked'],
  ['Invalid protocol', 'ftp://creativecommons.org/licenses/by/4.0/', 'blocked']
];

for (const [name, url, expected] of cases) {
  assert.equal(evaluateLicense(url).status, expected);
  console.log('PASS:', name);
}

assert.equal(isApprovedTrack(null), false);
console.log('PASS: Missing track');

assert.equal(isApprovedTrack({
  id: 'jamendo:test',
  provider: 'jamendo',
  licenseStatus: 'candidate',
  license: evaluateLicense(base + 'by/4.0/').license
}), false);
console.log('PASS: Unapproved candidate');

assert.equal(isApprovedTrack({
  licenseStatus: 'review'
}), false);
console.log('PASS: Review blocked');

assert.equal(listApprovedTracks().length, 0);
console.log('PASS: Empty approval registry');

console.log('17/17 PASS');
