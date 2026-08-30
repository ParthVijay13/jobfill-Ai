import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, FIELD_LABELS, RESUME_EXTRACTABLE_KEYS } from '../src/profile-schema.js';

test('FIELD_LABELS has one label per key across all sections', () => {
  const totalKeys = SECTIONS.reduce((n, [, fields]) => n + fields.length, 0);
  assert.equal(Object.keys(FIELD_LABELS).length, totalKeys);
  assert.equal(FIELD_LABELS.expectedCtc, 'Expected CTC');
});

test('RESUME_EXTRACTABLE_KEYS excludes Voluntary disclosures entirely', () => {
  const voluntaryKeys = SECTIONS.find(([title]) => title === 'Voluntary disclosures')[1].map(([key]) => key);
  for (const key of voluntaryKeys) {
    assert.ok(!RESUME_EXTRACTABLE_KEYS.includes(key), `${key} must not be resume-extractable`);
  }
});

test('RESUME_EXTRACTABLE_KEYS excludes coverLetter but keeps stories', () => {
  assert.ok(!RESUME_EXTRACTABLE_KEYS.includes('coverLetter'));
  assert.ok(RESUME_EXTRACTABLE_KEYS.includes('stories'));
});

test('RESUME_EXTRACTABLE_KEYS keeps ordinary fields like email and school', () => {
  assert.ok(RESUME_EXTRACTABLE_KEYS.includes('email'));
  assert.ok(RESUME_EXTRACTABLE_KEYS.includes('school'));
});
