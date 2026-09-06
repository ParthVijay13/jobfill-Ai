import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const RESUME_ONLY = {
  fullName: 'Parth Vijayvargiya', email: 'parth@example.com',
  currentTitle: 'Frontend Engineer', summary: 'I build React interfaces and design systems.'
};

const COVER_FORM = `<form>
  <label for="n">Full Name</label><input id="n" name="n">
  <label for="cl">Cover Letter</label>
  <textarea id="cl" name="cover_letter" placeholder="Tell us why you're interested in this position..."></textarea>
</form>`;

test('hands an empty cover letter to the model instead of skipping it', async () => {
  const w = makePage(COVER_FORM);
  const r = await w.__jobAutofillRun(RESUME_ONLY, {});
  const field = [...r.open].find(f => f.wants === 'coverLetter');
  assert.ok(field, 'the cover letter is offered to the model');
  assert.equal(field.kind, 'textarea');
  assert.equal(r.matchedButEmpty, 0, 'it is no longer written off as a gap in the record');
});

test('uses the cover letter you wrote yourself when you have one', async () => {
  const w = makePage(COVER_FORM);
  const mine = 'I have written this myself and it should be used verbatim.';
  const r = await w.__jobAutofillRun({ ...RESUME_ONLY, coverLetter: mine }, {});
  assert.equal(w.document.getElementById('cl').value, mine);
  assert.equal([...r.open].find(f => f.wants === 'coverLetter'), undefined);
});

test('offers a marker on an empty cover letter so it is never silently blank', async () => {
  const w = makePage(COVER_FORM);
  const r = await w.__jobAutofillRun(RESUME_ONLY, {});
  const field = [...r.open].find(f => f.wants === 'coverLetter');
  assert.equal(field.badgeable, true);
});

test('asks you for a short empty field rather than letting the model invent it', async () => {
  const w = makePage(`<form>
    <label for="n">Full Name</label><input id="n" name="n">
    <label for="np">Notice period</label><input id="np" name="np">
  </form>`);
  const r = await w.__jobAutofillRun(RESUME_ONLY, {});
  const field = [...r.open].find(f => f.wants === 'noticePeriod');
  assert.equal(field.askOnly, true, 'it is offered to you, never to the model');
  assert.equal(r.matchedButEmpty, 1, 'a plain gap in the record is still reported as one');
});

test('the model is told which profile entry an empty field was asking for', async () => {
  const { buildPayload } = await import('../src/llm.js');
  const w = makePage(COVER_FORM);
  const r = await w.__jobAutofillRun(RESUME_ONLY, {});
  const payload = buildPayload([...r.open], RESUME_ONLY, { company: 'Northwind', role: 'Frontend Engineer' });
  const field = payload.fields.find(f => f.wants === 'coverLetter');
  assert.ok(field, 'the cover letter reaches the model tagged with what it wants');
  assert.equal(payload.company, 'Northwind');
});

test('a field the model answered stops counting as left for you', async () => {
  const w = makePage(COVER_FORM);
  const r = await w.__jobAutofillRun(RESUME_ONLY, {});
  const slip = () => w.document.getElementById('__job-autofill-slip').shadowRoot.textContent;
  assert.match(slip(), /1\s*left for you/);

  const cl = [...r.open].find(f => f.wants === 'coverLetter');
  await w.__jobAutofillApply([{ id: cl.id, value: 'A drafted letter with [a placeholder].' }]);
  assert.doesNotMatch(slip(), /left for you/);
  assert.match(slip(), /1\s*written by the model/);
});
