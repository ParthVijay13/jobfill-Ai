// Safety regressions: the filler must never click a widget it did not open, undo
// must not reopen a dropdown it has nothing to put back, and a word that merely
// appears inside an unrelated phrase is not a question.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll, chosen } from './dom-harness.mjs';

after(closeAll);

const val = (w, id) => w.document.getElementById(id).value;

// ---- 1. findOpenList must not adopt a list that was already open ------------

test('a dead combobox does not click an unrelated open nav menu', async () => {
  const w = makePage(`<nav><ul id="navmenu" role="menu">
      <li>Careers</li><li id="navyes">Yes</li><li>About us</li>
    </ul></nav>
    <form>
      <label for="e">Email</label><input id="e" name="e">
      <div class="field"><span id="lab">Are you willing to relocate?</span>
        <div role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="lab" tabindex="0" id="cb">Select</div>
      </div>
    </form>`);
  let navClicks = 0;
  w.document.getElementById('navyes').addEventListener('click', () => { navClicks++; });
  const r = await w.__jobAutofillRun({ email: 'ada@example.com', relocate: 'Yes' }, {});
  assert.equal(navClicks, 0, 'the nav menu is left alone');
  assert.ok(!r.keys.includes('relocate'), 'nothing is reported filled for the dead widget');
  assert.equal(w.document.getElementById('cb').textContent, 'Select');
  assert.ok(r.open.some(f => /relocate/i.test(f.label || '')), 'the field is offered to the model instead');
});

test('a dead dropdown does not adopt a listbox that was already on screen', async () => {
  const w = makePage(`<div id="other"><ul id="lb" role="listbox">
      <li role="option" data-value="y">Yes</li><li role="option" data-value="n">No</li>
    </ul></div>
    <form>
      <label for="e">Email</label><input id="e" name="e">
      <label id="lab">Are you willing to relocate?</label>
      <button type="button" id="cb" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="lab">Select One</button>
    </form>`);
  let picked = 0;
  w.document.getElementById('lb').addEventListener('click', () => { picked++; });
  const r = await w.__jobAutofillRun({ email: 'ada@example.com', relocate: 'Yes' }, {});
  assert.equal(picked, 0, 'the pre-open listbox is never clicked');
  assert.ok(!r.keys.includes('relocate'));
  assert.ok(r.open.some(f => /relocate/i.test(f.label || '')));
});

test('still fills a list that appears on click with no aria-controls link', async () => {
  const w = makePage(`<form>
      <label for="e">Email</label><input id="e" name="e">
      <label id="lab">Are you willing to relocate?</label>
      <button type="button" id="cb" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="lab">Select One</button>
    </form>
    <ul id="lb" role="listbox" hidden>
      <li role="option" data-value="n">No</li><li role="option" data-value="y">Yes</li>
    </ul>`);
  const d = w.document, btn = d.getElementById('cb'), list = d.getElementById('lb');
  btn.addEventListener('click', () => { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); });
  list.addEventListener('click', e => {
    const o = e.target.closest('[role=option]');
    if (!o) return;
    btn.textContent = o.textContent.trim();
    btn.dataset.picked = o.dataset.value;
    list.hidden = true;
  });
  const r = await w.__jobAutofillRun({ email: 'ada@example.com', relocate: 'Yes' }, {});
  assert.equal(btn.dataset.picked, 'y');
  assert.ok(r.keys.includes('relocate'));
});

// ---- 2. undo on a dropdown that started on its placeholder ------------------

test('undo leaves a placeholder dropdown alone instead of reopening it', async () => {
  const w = makePage(`<form>
      <label for="e">Email</label><input id="e" name="e">
      <label id="lab">Country</label>
      <button type="button" id="cb" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="lab">Select One</button>
    </form>
    <ul id="lb" role="listbox" hidden>
      <li role="option" data-value="US">United States</li><li role="option" data-value="IN">India</li>
    </ul>`);
  const d = w.document, btn = d.getElementById('cb'), list = d.getElementById('lb');
  let opens = 0;
  btn.addEventListener('click', () => { opens++; list.hidden = false; btn.setAttribute('aria-expanded', 'true'); });
  list.addEventListener('click', e => {
    const o = e.target.closest('[role=option]');
    if (!o) return;
    btn.textContent = o.textContent.trim();
    btn.dataset.picked = o.dataset.value;
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  });
  await w.__jobAutofillRun({ email: 'ada@example.com', country: 'India' }, {});
  assert.equal(btn.dataset.picked, 'IN');
  const opensAfterFill = opens;
  const r = await w.__jobAutofillUndo();
  assert.equal(opens, opensAfterFill, 'the widget is not reopened by undo');
  assert.equal(list.hidden, true, 'the list is never shown again');
  assert.equal(r.restored, 1, 'only the email field counts as restored');
});

// ---- 3. willingToTravel must not swallow every mention of "travel" ----------

test('answers a real willing-to-travel question', async () => {
  const w = makePage(`<form>
    <label for="t">Are you willing to travel up to 25%?</label>
    <select id="t"><option value="">Select</option><option>Yes</option><option>No</option></select></form>`);
  await w.__jobAutofillRun({ willingToTravel: 'Yes' }, {});
  assert.equal(chosen(w, 't'), 'Yes');
});

test('a travel reimbursement account number is not a travel question', async () => {
  const w = makePage(`<form>
    <label for="t">Travel reimbursement account number</label><input id="t"></form>`);
  await w.__jobAutofillRun({ willingToTravel: 'Yes' }, {});
  assert.equal(val(w, 't'), '');
});

test('a question about travelling for leisure is not a travel question', async () => {
  const w = makePage(`<form>
    <label for="t">How much do you like to travel for leisure?</label><textarea id="t"></textarea></form>`);
  await w.__jobAutofillRun({ willingToTravel: 'Yes' }, {});
  assert.equal(val(w, 't'), '');
});

// ---- 4. date parts must be whole names, not words inside a phrase -----------

test('a day rate field next to a start month is not the day of the month', async () => {
  const w = makePage(`<form><div class="avail"><span>Availability</span>
    <input id="rate" name="dayRate" placeholder="Day rate">
    <input id="m" name="startMonth" placeholder="MM"></div></form>`);
  await w.__jobAutofillRun({ startDate: '2026-03-15' }, {});
  assert.notEqual(val(w, 'rate'), '15', 'a day rate is not the day of the month');
  assert.equal(val(w, 'm'), '03', 'the box that really is a month still gets one');
});

test('fills Workday-style dateSection month / day / year boxes', async () => {
  const w = makePage(`<form><div class="dob"><span>Date of Birth</span>
    <input id="m" data-automation-id="dateSectionMonth-input">
    <input id="d" data-automation-id="dateSectionDay-input">
    <input id="y" data-automation-id="dateSectionYear-input"></div></form>`);
  await w.__jobAutofillRun({ dob: '1998-03-15' }, {});
  assert.equal(val(w, 'm'), '03');
  assert.equal(val(w, 'd'), '15');
  assert.equal(val(w, 'y'), '1998');
});

// ---- 5. findById through nested shadow roots -------------------------------

test('fills and focuses a field nested two shadow roots deep', async () => {
  const w = makePage(`<div id="outer"></div>`);
  const d = w.document;
  const outer = d.getElementById('outer').attachShadow({ mode: 'open' });
  const mid = d.createElement('div');
  outer.appendChild(mid);
  const inner = mid.attachShadow({ mode: 'open' });
  inner.innerHTML = `<form><label for="e">Email</label><input id="e" name="email"></form>`;
  const r = await w.__jobAutofillRun({ email: 'ada@example.com' }, {});
  assert.equal(inner.getElementById('e').value, 'ada@example.com');
  assert.ok(r.filledFields.length >= 1);
  assert.equal(w.__jobAutofillFocus(r.filledFields[0].id), true, 'the deep field can be pointed at');
});
