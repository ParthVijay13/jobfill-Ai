import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = { firstName: 'Ada', email: 'ada@example.com' };
const FORM = `<form>
  <label for="e">Email</label><input id="e" name="e">
  <label for="x">Which conference did we meet at?</label><input id="x" name="x">
</form>`;

test('reports every filled field with its label, key and a handle the popup can use', async () => {
  const w = makePage(FORM);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const filled = [...r.filledFields].map(f => ({ label: f.label, key: f.key, hasId: Number.isInteger(f.id) }));
  assert.deepEqual(filled, [{ label: 'Email', key: 'email', hasId: true }]);
});

test('the popup can scroll to and focus a field by its handle', async () => {
  const w = makePage(FORM);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const left = [...r.open].find(o => o.label.startsWith('Which conference'));
  let scrolled = false;
  w.Element.prototype.scrollIntoView = function () { scrolled = true; };
  assert.equal(w.__jobAutofillFocus(left.id), true);
  assert.equal(scrolled, true);
  assert.equal(w.document.activeElement, w.document.getElementById('x'));
  assert.equal(w.__jobAutofillFocus(999999), false);
});
