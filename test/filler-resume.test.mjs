import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = { firstName: 'Ada', email: 'ada@example.com', resumeName: 'ada-lovelace.pdf' };
const FORM = `<form>
  <label for="e">Email</label><input id="e" name="e">
  <label for="r">Upload your resume</label><input type="file" id="r" name="resume">
</form>`;

const withFile = (w, id, name) => {
  const el = w.document.getElementById(id);
  Object.defineProperty(el, 'files', { value: { length: 1, 0: { name } }, configurable: true });
  return el;
};

test('leaves a resume that is already attached alone', async () => {
  const w = makePage(FORM);
  withFile(w, 'r', 'ada-lovelace.pdf');
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(r.alreadyFilled, 1, 'the attached file counts as already answered');
  assert.ok(!r.keys.includes('resume'), 'it does not attach a second copy');
});

test('still attaches when the upload field is empty', async () => {
  const w = makePage(FORM);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(r.alreadyFilled, 0);
  // jsdom has no DataTransfer, so the attach itself cannot succeed here — what
  // matters is that it was attempted rather than skipped.
  assert.ok([...r.unmatched].some(u => /resume/i.test(u)));
});

test('replaces an attached resume when overwrite is on', async () => {
  const w = makePage(FORM);
  withFile(w, 'r', 'old.pdf');
  const r = await w.__jobAutofillRun(PROFILE, { overwrite: true });
  assert.equal(r.alreadyFilled, 0);
});
