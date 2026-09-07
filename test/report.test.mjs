import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnose, summarise, isRestrictedUrl } from '../src/report.js';

for (const [url, restricted] of [
  ['chrome://extensions', true], ['chrome-extension://abc/popup.html', true], ['edge://settings', true],
  ['about:blank', true], ['https://chromewebstore.google.com/detail/x', true], ['https://chrome.google.com/webstore/x', true],
  ['https://boards.greenhouse.io/acme/jobs/1', false], ['http://localhost:3000/apply', false]
]) test(`isRestrictedUrl(${url}) is ${restricted}`, () => assert.equal(isRestrictedUrl(url), restricted));

test('diagnose explains an empty record first', () => {
  assert.match(diagnose({ profileKeys: 0, scanned: 5, visible: 5 }), /record is empty/i);
});
test('diagnose explains a page with no fields', () => {
  assert.match(diagnose({ profileKeys: 3, scanned: 0, frames: 2 }), /no form fields/i);
});
test('diagnose names the missing record entries', () => {
  assert.match(diagnose({ profileKeys: 3, scanned: 4, visible: 4, matchedButEmpty: 2, emptyKeys: ['noticePeriod', 'expectedCtc'] }), /notice period, expected ctc/i);
});
test('summarise splits fields into filled, model and left, keeping ids for focusing', () => {
  const s = summarise({
    filled: 2, llmFilled: 1,
    filledFields: [{ id: 1, key: 'email', label: 'Email' }, { id: 2, key: 'phone', label: 'Phone' }],
    open: [{ id: 3, label: 'Cover letter', kind: 'textarea' }, { id: 4, label: 'Why us?', kind: 'textarea' }],
    answeredIds: [3], left: 1
  });
  assert.deepEqual(s.filled.map(f => f.id), [1, 2]);
  assert.deepEqual(s.model.map(f => f.id), [3]);
  assert.deepEqual(s.left.map(f => f.id), [4]);
});
test('summarise treats a missing answeredIds as nothing answered', () => {
  const s = summarise({ filled: 0, filledFields: [], open: [{ id: 9, label: 'X', kind: 'text' }] });
  assert.deepEqual(s.left.map(f => f.id), [9]);
  assert.deepEqual(s.model, []);
});
