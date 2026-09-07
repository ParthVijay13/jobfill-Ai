import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = {
  firstName: 'Ada', email: 'ada@example.com', country: 'India',
  workAuthorization: 'Yes', sponsorship: 'No', coverLetter: 'I would like to work here.'
};

// A radio group built from ARIA roles, the way MUI and hand-rolled React forms do it.
function ariaRadioGroup(w) {
  for (const r of w.document.querySelectorAll('[role=radio]')) {
    r.addEventListener('click', () => {
      r.closest('[role=radiogroup]').querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', 'false'));
      r.setAttribute('aria-checked', 'true');
    });
  }
}

test('clicks the right option in an ARIA radio group', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <div class="q"><span id="q1">Are you legally authorized to work in this country?</span>
      <div role="radiogroup" aria-labelledby="q1">
        <div role="radio" aria-checked="false" id="no"><span>No</span></div>
        <div role="radio" aria-checked="false" id="yes"><span>Yes</span></div>
      </div></div></form>`);
  ariaRadioGroup(w);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('yes').getAttribute('aria-checked'), 'true');
  assert.equal(w.document.getElementById('no').getAttribute('aria-checked'), 'false');
  assert.ok([...r.keys].includes('workAuthorization'));
});

test('clicks the right button in an aria-pressed yes/no pair', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <div class="q"><label>Will you now or in the future require sponsorship?</label>
      <div class="opts">
        <button type="button" aria-pressed="false" id="y">Yes</button>
        <button type="button" aria-pressed="false" id="n">No</button>
      </div></div></form>`);
  for (const b of w.document.querySelectorAll('button[aria-pressed]')) {
    b.addEventListener('click', () => {
      b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
    });
  }
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('n').getAttribute('aria-pressed'), 'true');
  assert.equal(w.document.getElementById('y').getAttribute('aria-pressed'), 'false');
});

// A Headless UI / Workday style dropdown: a button that opens a listbox somewhere else.
function buttonDropdown(w, buttonId, listId) {
  const d = w.document, btn = d.getElementById(buttonId), list = d.getElementById(listId);
  btn.addEventListener('click', () => { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); });
  list.addEventListener('click', e => {
    const o = e.target.closest('[role=option]');
    if (!o) return;
    btn.textContent = o.textContent.trim();
    btn.dataset.picked = o.dataset.value;
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  });
}

test('fills a button-triggered listbox dropdown', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <div class="field"><label id="cl">Country</label>
      <button type="button" id="cb" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="cl">Select One</button>
    </div></form>
    <ul id="lb" role="listbox" hidden>
      <li role="option" data-value="US">United States</li>
      <li role="option" data-value="IN">India</li>
    </ul>`);
  buttonDropdown(w, 'cb', 'lb');
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('cb').dataset.picked, 'IN');
  assert.ok([...r.keys].includes('country'));
});

test('backs out of a button dropdown that has no honest option', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label id="cl">Country</label>
    <button type="button" id="cb" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="cl">Select One</button></form>
    <ul id="lb" role="listbox" hidden><li role="option" data-value="AQ">Antarctica</li></ul>`);
  buttonDropdown(w, 'cb', 'lb');
  const btn = w.document.getElementById('cb');
  let escaped = false;
  btn.addEventListener('keydown', e => { if (e.key === 'Escape') { escaped = true; w.document.getElementById('lb').hidden = true; } });
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(btn.dataset.picked, undefined);
  assert.equal(escaped, true, 'the menu is closed again');
});

test('fills a div[role=combobox] that opens on mousedown', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <div class="field"><span id="lab">Country</span>
      <div role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="lab" tabindex="0" id="cb">​</div>
    </div></form>
    <ul id="menu" role="listbox" hidden><li role="option" data-value="IN">India</li><li role="option" data-value="US">United States</li></ul>`);
  const d = w.document, cb = d.getElementById('cb'), menu = d.getElementById('menu');
  cb.addEventListener('mousedown', () => { menu.hidden = false; });
  menu.addEventListener('click', e => {
    const o = e.target.closest('[role=option]');
    if (!o) return;
    cb.textContent = o.textContent;
    cb.dataset.picked = o.dataset.value;
    menu.hidden = true;
  });
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(cb.dataset.picked, 'IN');
});

test('writes into a contenteditable editor and fires input', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <div class="field"><label id="cll">Cover letter</label>
      <div id="ed" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="cll"></div>
    </div></form>`);
  const ed = w.document.getElementById('ed');
  let fired = 0;
  ed.addEventListener('input', () => { fired++; });
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(ed.textContent, 'I would like to work here.');
  assert.ok(fired > 0, 'the editor is told its content changed');
  assert.ok([...r.keys].includes('coverLetter'));
  w.__jobAutofillUndo();
  assert.equal(ed.textContent, '');
});

test('offers an unmatched custom dropdown to the model with the options it can read', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label id="tl">Which pizza topping best describes you?</label>
    <button type="button" id="tb" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="tl">Select…</button></form>
    <ul id="lb" role="listbox" hidden><li role="option" data-value="p">Pineapple</li><li role="option" data-value="a">Anchovy</li></ul>`);
  buttonDropdown(w, 'tb', 'lb');
  const r = await w.__jobAutofillRun(PROFILE, {});
  const field = [...r.open].find(o => o.kind === 'select');
  assert.ok(field, 'the dropdown is offered to the model');
  assert.deepEqual([...field.options], ['Pineapple', 'Anchovy']);
  assert.equal(w.document.getElementById('lb').hidden, true, 'the menu is closed again after reading it');
  await w.__jobAutofillApply([{ id: field.id, value: 'Anchovy' }]);
  assert.equal(w.document.getElementById('tb').dataset.picked, 'a');
});

test('fills fields that live inside an open shadow root', async () => {
  const w = makePage(`<form><div id="host"></div></form>`);
  const host = w.document.getElementById('host');
  const sh = host.attachShadow({ mode: 'open' });
  sh.innerHTML = `<label for="e">Email</label><input id="e" name="e">`;
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(sh.getElementById('e').value, 'ada@example.com');
});

test('a failed retry on a radio group does not throw away another field\'s undo entry', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <fieldset><legend>Are you authorized to work here?</legend>
      <label><input type="radio" name="auth" value="n" id="n"> No</label>
      <label><input type="radio" name="auth" value="y" id="y"> Yes</label></fieldset>
    <fieldset><legend>Pizza topping?</legend>
      <label><input type="radio" name="z" value="p"> Pineapple</label></fieldset>
  </form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const pizza = [...r.open].find(o => o.kind === 'radio');
  await w.__jobAutofillApply([{ id: pizza.id, value: 'Mushroom' }]);  // no such option: fails
  w.__jobAutofillUndo();
  assert.equal(w.document.getElementById('e').value, '', 'the email fill is still undone');
  assert.equal(w.document.getElementById('y').checked, false, 'the radio fill is still undone');
});
