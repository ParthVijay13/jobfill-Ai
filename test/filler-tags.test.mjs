import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = { firstName: 'Ada', skills: 'React, TypeScript, CSS' };
const chips = w => [...w.document.querySelectorAll('#chips .chip')].map(c => c.textContent);

// A widget that only commits when you click one of its own options.
function listboxWidget(w, catalogue) {
  const d = w.document, box = d.getElementById('s'), list = d.getElementById('lb'), bin = d.getElementById('chips');
  const render = () => {
    const q = box.value.trim().toLowerCase();
    list.innerHTML = '';
    if (!q) { list.hidden = true; return; }
    for (const item of catalogue.filter(c => c.toLowerCase().startsWith(q))) {
      const li = d.createElement('li');
      li.setAttribute('role', 'option');
      li.textContent = item;
      list.appendChild(li);
    }
    list.hidden = !list.children.length;
  };
  box.addEventListener('input', render);
  list.addEventListener('click', e => {
    const o = e.target.closest('[role=option]');
    if (!o) return;
    const chip = d.createElement('span');
    chip.className = 'chip';
    chip.textContent = o.textContent;
    bin.appendChild(chip);
    box.value = '';
    list.hidden = true;
  });
}

// A widget that commits on Enter.
function enterWidget(w) {
  const d = w.document, box = d.getElementById('s'), bin = d.getElementById('chips');
  box.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !box.value.trim()) return;
    e.preventDefault();
    const chip = d.createElement('span');
    chip.className = 'chip';
    chip.textContent = box.value.trim();
    bin.appendChild(chip);
    box.value = '';
  });
}

test('adds each skill through a listbox-style tag picker', async () => {
  const w = makePage(`<form>
    <label for="s">Type to Add Skills</label>
    <input id="s" role="combobox" aria-controls="lb" aria-expanded="false">
    <ul id="lb" role="listbox" hidden></ul><div id="chips"></div></form>`);
  listboxWidget(w, ['React', 'React Native', 'TypeScript', 'CSS', 'Rust']);
  await w.__jobAutofillRun(PROFILE, {});
  assert.deepEqual(chips(w), ['React', 'TypeScript', 'CSS']);
});

test('adds each skill through an Enter-to-commit tag input', async () => {
  const w = makePage(`<form>
    <label for="s">Type to Add Skills</label>
    <input id="s"><div id="chips"></div></form>`);
  enterWidget(w);
  await w.__jobAutofillRun(PROFILE, {});
  assert.deepEqual(chips(w), ['React', 'TypeScript', 'CSS']);
});

test('never lets a tag field submit the form on Enter', async () => {
  const w = makePage(`<form>
    <label for="s">Type to Add Skills</label>
    <input id="s"><div id="chips"></div></form>`);
  let submitted = false;
  w.document.querySelector('form').addEventListener('submit', () => { submitted = true; });
  // A widget that does nothing, so every Enter reaches the form itself.
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(submitted, false, 'the form is never submitted for you');
});

test('falls back to plain text when the field is not a tag widget after all', async () => {
  const w = makePage(`<form>
    <label for="s">Type to Add Skills</label><input id="s"></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('s').value, 'React, TypeScript, CSS');
});

test('writes a plain skills box as one comma-separated list', async () => {
  const w = makePage(`<form>
    <label for="s">Key skills</label><input id="s"></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('s').value, 'React, TypeScript, CSS');
});

test('selects every match in a multiple-choice select', async () => {
  const w = makePage(`<form><label for="s">Skills</label>
    <select id="s" multiple>
      <option value="r">React</option><option value="t">TypeScript</option>
      <option value="c">CSS</option><option value="g">Go</option>
    </select></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  const picked = [...w.document.getElementById('s').selectedOptions].map(o => o.text);
  assert.deepEqual(picked, ['React', 'TypeScript', 'CSS']);
});
