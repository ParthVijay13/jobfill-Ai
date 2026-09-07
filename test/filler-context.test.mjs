import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = { email: 'ada@example.com', phone: '+91 98765 43210', startDate: '2026-10-01', dob: '1998-03-15' };
const val = (w, id) => w.document.getElementById(id).value;

// A field that carries a real label of its own has already said what it is. That
// the label matches no rule means the question is not ours — not that the
// neighbouring question is.
for (const [heading, label] of [
  ['Start date / availability', 'Day rate'],
  ['What is your email address?', 'Other'],
  ['Phone number', 'Details']
]) {
  test(`a field labelled "${label}" is not filled from the heading "${heading}"`, async () => {
    const w = makePage(`<form><div class="q"><p>${heading}</p>
      <label for="x">${label}</label><input id="x"></div></form>`);
    const r = await w.__jobAutofillRun(PROFILE, {});
    assert.equal(val(w, 'x'), '');
    assert.ok([...r.open].some(o => o.label === label), 'it is offered as an open question instead');
  });
}

test('an unlabelled field still takes the question from its wrapper', async () => {
  const w = makePage(`<form><div class="q"><p>Phone number</p><input id="x"></div></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'x'), '+91 98765 43210');
});

test('a label that is only a marker like "*" does not block the wrapper question', async () => {
  const w = makePage(`<form><div class="q"><p>Phone number</p><label for="x">*</label><input id="x"></div></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'x'), '+91 98765 43210');
});

test('one-letter ids are not read as date parts', async () => {
  const w = makePage(`<form><div class="dob"><span>Date of birth</span>
    <input id="m" name="dob_month" placeholder="MM">
    <input id="d" name="reference" placeholder="Reference">
    <input id="y" name="dob_year" placeholder="YYYY"></div></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(val(w, 'm'), '03');
  assert.equal(val(w, 'y'), '1998');
  assert.equal(val(w, 'd'), '', 'a stray id="d" is not the day box');
});
