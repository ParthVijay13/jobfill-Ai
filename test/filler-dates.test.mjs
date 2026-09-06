import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const page = (type, id = 'd') =>
  `<form><label for="${id}">Date of birth</label><input type="${type}" id="${id}" name="${id}"></form>`;
const val = (w, id = 'd') => w.document.getElementById(id).value;

const fill = async (dob, type) => {
  const w = makePage(page(type));
  const r = await w.__jobAutofillRun({ firstName: 'Ada', dob }, {});
  return { w, r, value: val(w) };
};

for (const [written, expected] of [
  ['1998-03-15', '1998-03-15'],
  ['15/03/1998', '1998-03-15'],
  ['03/15/1998', '1998-03-15'],
  ['15-03-1998', '1998-03-15'],
  ['15 March 1998', '1998-03-15'],
  ['March 15, 1998', '1998-03-15'],
  ['15 Mar 1998', '1998-03-15']
]) {
  test(`writes "${written}" into a date input as ${expected}`, async () => {
    assert.equal((await fill(written, 'date')).value, expected);
  });
}

test('fills a month input from a full date', async () => {
  assert.equal((await fill('15 March 1998', 'month')).value, '1998-03');
});

test('fills a datetime-local input from a date', async () => {
  assert.equal((await fill('1998-03-15', 'datetime-local')).value, '1998-03-15T00:00');
});

test('leaves a date input alone rather than writing something it cannot parse', async () => {
  const { value, r } = await fill('sometime in the spring', 'date');
  assert.equal(value, '');
  assert.equal(r.filled, 0, 'nothing was written rather than something wrong');
  assert.ok([...r.open].some(f => f.kind === 'date'), 'the date field is offered to the model instead');
});

test('a year on its own is not enough for a date input', async () => {
  assert.equal((await fill('1998', 'date')).value, '');
});

test('still writes a date straight through to a plain text input', async () => {
  const w = makePage(page('text'));
  await w.__jobAutofillRun({ dob: '15/03/1998' }, {});
  assert.equal(val(w), '15/03/1998', 'a text field keeps the way you wrote it');
});

test('tells the model which format a date field needs', async () => {
  const { r } = await fill('sometime in the spring', 'date');
  const field = [...r.open].find(f => f.kind === 'date');
  assert.equal(field.format, 'YYYY-MM-DD');
});

test('normalises a date the model supplies', async () => {
  const w = makePage(`<form>
    <label for="n">Full name</label><input id="n" name="n">
    <label for="s">When did you last ship something you were proud of?</label>
    <input type="date" id="s" name="s"></form>`);
  const r = await w.__jobAutofillRun({ fullName: 'Ada Lovelace' }, {});
  const field = [...r.open].find(f => f.kind === 'date');
  assert.ok(field, 'an unrecognised date field goes to the model');
  assert.equal(field.format, 'YYYY-MM-DD');

  await w.__jobAutofillApply([{ id: field.id, value: '01/09/2026' }]);
  assert.equal(val(w, 's'), '2026-09-01', 'day-first when either half could be the month');
});

test('a date field with nothing saved for it is a gap in your record, not a question for the model', async () => {
  const w = makePage(`<form>
    <label for="n">Full name</label><input id="n" name="n">
    <label for="s">Earliest start date</label><input type="date" id="s" name="s"></form>`);
  const r = await w.__jobAutofillRun({ fullName: 'Ada Lovelace' }, {});
  const field = [...r.open].find(f => f.wants === 'startDate');
  assert.equal(field.askOnly, true, 'the model is never asked to invent a start date');
  assert.deepEqual([...r.emptyKeys], ['startDate']);
});
