import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAnswers } from '../src/llm.js';
import { sanitizeResumeFields } from '../src/llm.js';

test('parseAnswers keeps sourceKey when the model includes it', () => {
  const text = '{"answers":[{"id":1,"value":"Acme Corp","sourceKey":"currentCompany"}]}';
  assert.deepEqual(parseAnswers(text), [{ id: 1, value: 'Acme Corp', sourceKey: 'currentCompany' }]);
});

test('parseAnswers omits sourceKey when the model leaves it out', () => {
  const text = '{"answers":[{"id":2,"value":"A short cover letter."}]}';
  assert.deepEqual(parseAnswers(text), [{ id: 2, value: 'A short cover letter.' }]);
});

test('parseAnswers ignores a non-string sourceKey rather than passing it through', () => {
  const text = '{"answers":[{"id":3,"value":"x","sourceKey":42}]}';
  assert.deepEqual(parseAnswers(text), [{ id: 3, value: 'x' }]);
});

test('parseAnswers still recovers JSON wrapped in prose/code fences', () => {
  const text = 'Here you go:\n```json\n{"answers":[{"id":4,"value":"y"}]}\n```';
  assert.deepEqual(parseAnswers(text), [{ id: 4, value: 'y' }]);
});

test('sanitizeResumeFields drops keys outside the allowed resume schema', () => {
  const out = sanitizeResumeFields({ email: 'a@b.com', gender: 'should never appear', coverLetter: 'nope', madeUpKey: 'x' });
  assert.deepEqual(out, { email: 'a@b.com' });
});

test('sanitizeResumeFields drops empty and non-string values', () => {
  const out = sanitizeResumeFields({ email: '  ', school: 42, city: 'Austin' });
  assert.deepEqual(out, { city: 'Austin' });
});

test('sanitizeResumeFields trims whitespace', () => {
  const out = sanitizeResumeFields({ firstName: '  Ada  ' });
  assert.deepEqual(out, { firstName: 'Ada' });
});
