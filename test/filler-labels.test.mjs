import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = {
  fullName: 'Parth Vijayvargiya', email: 'parth@example.com', phone: '8182802000',
  linkedin: 'https://linkedin.com/in/parthv', coverLetter: ''
};
const val = (w, id) => w.document.getElementById(id).value;

test('reads a label that sits as the preceding sibling, not a wrapper', async () => {
  const w = makePage(`<form><div class="row">
    <span>Contact Number *</span><input id="c" type="tel">
    <span>Portfolio/LinkedIn URL</span><input id="p" type="url">
  </div></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'c'), '8182802000');
  assert.equal(val(w, 'p'), 'https://linkedin.com/in/parthv');
});

test('a field labelled for a URL never takes the phone number', async () => {
  // The container text mentions the neighbouring phone field on purpose.
  const w = makePage(`<form><div>
    <p>Contact Number is required so we can call you</p>
    <label for="p">Portfolio/LinkedIn URL</label><input id="p" type="url">
  </div></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'p'), 'https://linkedin.com/in/parthv');
});

test('refuses to write a bare phone number into a url input', async () => {
  const w = makePage(`<form><label for="p">Contact number</label><input id="p" type="url"></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'p'), '', 'a phone number is not a URL, whatever the label says');
});

test('refuses to write a non-email into an email input', async () => {
  const w = makePage(`<form><label for="e">Contact number</label><input id="e" type="email"></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'e'), '');
});

test("the field's own label outranks text from its surroundings", async () => {
  const w = makePage(`<form><fieldset>
    <legend>Contact number and phone details</legend>
    <label for="p">LinkedIn profile</label><input id="p">
  </fieldset></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'p'), 'https://linkedin.com/in/parthv');
});
