import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, chosen, checkedRadio, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = {
  firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '5551234567',
  gender: 'Male', race: 'Choose not to disclose', country: 'India',
  workAuthorization: 'Yes', sponsorship: 'No', degree: 'Bachelor of Technology'
};

test('fills a select whose placeholder option carries a non-empty value', async () => {
  const w = makePage(`<form><label for="c">Country</label>
    <select id="c" name="country">
      <option value="0">-- Please choose --</option>
      <option value="IN">India</option>
      <option value="US">United States</option>
    </select></form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(chosen(w, 'c'), 'India');
  assert.equal(r.alreadyFilled, 0, 'a placeholder selection is not a value');
});

test('leaves a select alone when no option honestly matches', async () => {
  const w = makePage(`<form><label for="g">Gender</label>
    <select id="g" name="gender">
      <option value="">Select...</option>
      <option value="f">Female</option>
      <option value="d">Decline to self identify</option>
    </select></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(chosen(w, 'g'), 'Select...', '"Female" must not satisfy a want of "Male"');
});

test('can pick an option whose text begins with a placeholder word', async () => {
  const w = makePage(`<form><label for="r">Race / ethnicity</label>
    <select id="r" name="race">
      <option value="">Select one</option>
      <option value="a">Asian</option>
      <option value="c">Choose not to disclose</option>
    </select></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(chosen(w, 'r'), 'Choose not to disclose');
});

test('never crosses yes/no polarity on a long-form sponsorship question', async () => {
  const w = makePage(`<form><label for="s">Will you now or in the future require sponsorship?</label>
    <select id="s" name="sponsorship">
      <option value="">Select...</option>
      <option value="y">Yes, now or in the future I will require sponsorship</option>
      <option value="n">I do not require sponsorship for employment</option>
    </select></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(chosen(w, 's'), 'I do not require sponsorship for employment');
});

test('picks the affirmative option for an authorisation question', async () => {
  const w = makePage(`<form><label for="a">Are you legally authorized to work in the United States?</label>
    <select id="a" name="auth">
      <option value="">Select...</option>
      <option value="n">No, I am not authorized to work</option>
      <option value="y">Yes, I am authorized to work</option>
    </select></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(chosen(w, 'a'), 'Yes, I am authorized to work');
});

test('scores a radio against its own label, not the whole group blob', async () => {
  const w = makePage(`<form><fieldset>
    <legend>Are you eligible to work here? Answer yes or no.</legend>
    <label for="a1">No</label><input type="radio" id="a1" name="auth" value="1">
    <label for="a2">Yes</label><input type="radio" id="a2" name="auth" value="2">
  </fieldset></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(checkedRadio(w, 'auth')?.value, '2');
});

test('reports each radio option separately so the model can tell them apart', async () => {
  const w = makePage(`<form><fieldset>
    <legend>Which pizza topping best describes your engineering style?</legend>
    <label><input type="radio" name="z" value="1"> Pineapple</label>
    <label><input type="radio" name="z" value="2"> Anchovy</label>
  </fieldset>
  <label for="k">First name</label><input id="k" name="first_name"></form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const field = r.open.find(o => o.kind === 'radio');
  assert.ok(field, 'the unmatched radio group is offered to the model');
  assert.deepEqual([...field.options], ['Pineapple', 'Anchovy']);
});

test('does not inherit label text from a neighbouring element', async () => {
  const w = makePage(`<div>Please enter your phone number below</div>
    <form><input id="z" name="z"></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('z').value, '', 'an unlabelled input is not the phone field');
});

test('still reads a label from a normal wrapper div', async () => {
  const w = makePage(`<form><div class="field"><div class="lbl">Email address</div>
    <input id="e" name="e"></div></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('e').value, 'ada@example.com');
});

test('undo restores a select and a radio group', async () => {
  const w = makePage(`<form>
    <label for="c">Country</label>
    <select id="c" name="country"><option value="0">Choose</option><option value="IN">India</option></select>
    <fieldset><legend>Are you authorized to work?</legend>
      <label><input type="radio" name="auth" value="n"> No</label>
      <label><input type="radio" name="auth" value="y"> Yes</label></fieldset>
  </form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(chosen(w, 'c'), 'India');
  assert.equal(checkedRadio(w, 'auth')?.value, 'y');
  w.__jobAutofillUndo();
  assert.equal(chosen(w, 'c'), 'Choose');
  assert.equal(checkedRadio(w, 'auth'), null);
});

test('fills an ARIA combobox by opening it and clicking the option', async () => {
  const w = makePage(`<form>
    <label for="cb">Country</label>
    <input id="cb" role="combobox" aria-controls="lb" aria-expanded="false" autocomplete="off">
    <ul id="lb" role="listbox" hidden>
      <li role="option" data-value="US">United States</li>
      <li role="option" data-value="IN">India</li>
    </ul></form>`);
  const doc = w.document;
  const box = doc.getElementById('cb'), list = doc.getElementById('lb');
  // A react-select style widget: it only commits a value when one of its own
  // options is clicked, and it wipes anything typed straight into the input.
  box.addEventListener('mousedown', () => { list.hidden = false; box.setAttribute('aria-expanded', 'true'); });
  box.addEventListener('blur', () => { if (!list.dataset.picked) box.value = ''; });
  list.addEventListener('click', e => {
    const o = e.target.closest('[role=option]');
    if (!o) return;
    list.dataset.picked = o.dataset.value;
    box.value = o.textContent.trim();
    list.hidden = true;
    box.setAttribute('aria-expanded', 'false');
  });
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(list.dataset.picked, 'IN', 'the widget\'s own option must be clicked');
  assert.equal(box.value, 'India');
});

test('backs a combobox out cleanly when nothing matches', async () => {
  const w = makePage(`<form>
    <label for="cb">Country</label>
    <input id="cb" role="combobox" aria-controls="lb" aria-expanded="false">
    <ul id="lb" role="listbox" hidden><li role="option">Antarctica</li></ul></form>`);
  const doc = w.document;
  const box = doc.getElementById('cb'), list = doc.getElementById('lb');
  box.addEventListener('mousedown', () => { list.hidden = false; });
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(box.value, '', 'no half-typed text is left behind');
});

test('undo also puts back a dropdown the model filled', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label for="t">Which pizza topping best describes you?</label>
    <select id="t" name="t"><option value="">Select...</option><option value="p">Pineapple</option></select>
  </form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const field = [...r.open].find(o => o.kind === 'select');
  assert.ok(field, 'the unmatched dropdown is offered to the model');

  await w.__jobAutofillApply([{ id: field.id, value: 'Pineapple' }]);
  assert.equal(chosen(w, 't'), 'Pineapple');

  w.__jobAutofillUndo();
  assert.equal(chosen(w, 't'), 'Select...');
});
