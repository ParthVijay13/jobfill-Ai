import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' };
const marks = r => [...r.open].filter(o => o.badgeable);

const APPLICATION = `<form>
  <label for="a">First name</label><input id="a" name="a">
  <label for="b">Email</label><input id="b" name="b">
  <label for="c">Notice period</label><input id="c" name="c">
  <label for="d">Expected CTC</label><input id="d" name="d">
</form>`;

test('marks a field it recognised but has nothing saved for', async () => {
  const w = makePage(APPLICATION);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const labels = marks(r).map(m => m.label);
  assert.deepEqual(labels, ['Notice period', 'Expected CTC']);
});

test('tells the marker which record entry the field was asking for', async () => {
  const w = makePage(APPLICATION);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.deepEqual(marks(r).map(m => m.wants), ['noticePeriod', 'expectedCtc']);
});

test('keeps those fields away from the model rather than letting it invent one', async () => {
  const w = makePage(APPLICATION);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.ok(marks(r).every(m => m.askOnly), 'a salary is asked for, never guessed');
});

test('answering a marker saves it into your record for every form after', async () => {
  const w = makePage(APPLICATION);
  const r = await w.__jobAutofillRun(PROFILE, {});
  w.__jobAutofillAnnotate(PROFILE, marks(r).map(m => ({ id: m.id, wants: m.wants, wantsLabel: 'Notice period' })), []);

  const sh = w.document.getElementById('__job-autofill-badges').shadowRoot;
  sh.querySelector('.marker').click();
  const pop = sh.querySelector('.pop');
  pop.querySelector('input').value = '30 days';
  pop.querySelector('.remember').click();

  assert.equal(w.document.getElementById('c').value, '30 days');
  const sent = w.__sent.at(-1);  // a jsdom-realm object, so compare field by field
  assert.equal(sent.type, 'SAVE_PROFILE_FIELD');
  assert.equal(sent.key, 'noticePeriod');
  assert.equal(sent.value, '30 days');
});

test('an unrecognised question is still remembered as a site answer', async () => {
  const w = makePage(`<form>
    <label for="a">First name</label><input id="a" name="a">
    <label for="z">Which conference did we meet at?</label><input id="z" name="z"></form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  w.__jobAutofillAnnotate(PROFILE, marks(r).map(m => ({ id: m.id, wants: m.wants || '' })), []);

  const sh = w.document.getElementById('__job-autofill-badges').shadowRoot;
  sh.querySelector('.marker').click();
  const pop = sh.querySelector('.pop');
  pop.querySelector('input').value = 'PyData London';
  pop.querySelector('.remember').click();

  assert.equal(w.__sent.at(-1).type, 'LEARN_RULE');
  assert.equal(w.__sent.at(-1).value, 'PyData London');
});

test('marks an application form even when the record filled nothing on it', async () => {
  const w = makePage(APPLICATION);
  const r = await w.__jobAutofillRun({}, {});
  assert.equal(r.filled, 0);
  assert.equal(marks(r).length, 4, 'every recognised field is offered for teaching');
});

test('still marks nothing on a job listing', async () => {
  const w = makePage(`
    <header><input type="text" name="q" placeholder="Search jobs"></header>
    <main>
      <select id="loc"><option value="">All locations</option><option>Remote</option></select>
      <select id="dept"><option value="">All departments</option><option>Engineering</option></select>
    </main>`, { url: 'https://acme.com/careers' });
  const r = await w.__jobAutofillRun({}, {});
  assert.deepEqual(marks(r), []);
});
