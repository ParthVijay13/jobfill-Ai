import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = {
  firstName: 'Ada', email: 'ada@example.com',
  relocate: 'Yes', sponsorship: 'No', workAuthorization: 'Yes',
  skills: 'React, TypeScript, CSS', gender: 'Female', pronouns: 'she/her'
};
const box = (w, id) => w.document.getElementById(id);

test('ticks a single yes/no checkbox when the record says yes', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label><input type="checkbox" id="r" name="relocate"> I am willing to relocate</label>
  </form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(box(w, 'r').checked, true);
  assert.ok([...r.keys].includes('relocate'));
});

test('leaves a yes/no checkbox alone when the record says no', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label><input type="checkbox" id="s" name="sponsorship"> I will require visa sponsorship</label>
  </form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(box(w, 's').checked, false);
});

test('ticks a negated checkbox when that is what the record means', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label><input type="checkbox" id="s" name="sponsorship"> I do not require visa sponsorship</label>
  </form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(box(w, 's').checked, true);
});

test('never ticks a consent or certification checkbox, whatever the words match', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label><input type="checkbox" id="c1"> I certify that I am authorized to work in the United States</label>
    <label><input type="checkbox" id="c2"> I agree to the privacy policy and terms</label>
    <label><input type="checkbox" id="c3"> I would like to receive job alerts and updates</label>
  </form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(box(w, 'c1').checked, false);
  assert.equal(box(w, 'c2').checked, false);
  assert.equal(box(w, 'c3').checked, false);
});

test('ticks every matching box in a checkbox group', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <fieldset><legend>Which skills do you have?</legend>
      <label><input type="checkbox" name="sk" value="r" id="k1"> React</label>
      <label><input type="checkbox" name="sk" value="g" id="k2"> Go</label>
      <label><input type="checkbox" name="sk" value="t" id="k3"> TypeScript</label>
      <label><input type="checkbox" name="sk" value="c" id="k4"> CSS</label>
    </fieldset></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.deepEqual(['k1', 'k2', 'k3', 'k4'].map(id => box(w, id).checked), [true, false, true, true]);
});

test('picks one box in a single-answer checkbox group', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <div class="q"><p>Gender</p>
      <div><input type="checkbox" id="g1" name="gender"> Male</div>
      <div><input type="checkbox" id="g2" name="gender"> Female</div>
      <div><input type="checkbox" id="g3" name="gender"> Prefer not to say</div>
    </div></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.deepEqual(['g1', 'g2', 'g3'].map(id => box(w, id).checked), [false, true, false]);
});

test('undo unticks what it ticked', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label><input type="checkbox" id="r" name="relocate"> Willing to relocate</label>
    <fieldset><legend>Skills</legend>
      <label><input type="checkbox" name="sk" id="k1"> React</label>
      <label><input type="checkbox" name="sk" id="k2" checked> Go</label>
    </fieldset></form>`);
  await w.__jobAutofillRun(PROFILE, {});
  assert.equal(box(w, 'r').checked, true);
  assert.equal(box(w, 'k1').checked, true);
  w.__jobAutofillUndo();
  assert.equal(box(w, 'r').checked, false);
  assert.equal(box(w, 'k1').checked, false);
  assert.equal(box(w, 'k2').checked, true, 'a box that was ticked before the fill stays ticked');
});

test('offers an unmatched checkbox group to the model with its options', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <fieldset><legend>Which of our products have you used?</legend>
      <label><input type="checkbox" name="p" value="a"> Anvil</label>
      <label><input type="checkbox" name="p" value="b"> Bellows</label>
    </fieldset></form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const field = [...r.open].find(o => o.kind === 'checkbox');
  assert.ok(field, 'the group is offered as one field');
  assert.deepEqual([...field.options], ['Anvil', 'Bellows']);
  await w.__jobAutofillApply([{ id: field.id, value: 'Anvil, Bellows' }]);
  assert.equal(w.document.querySelector('[value="a"]').checked, true);
  assert.equal(w.document.querySelector('[value="b"]').checked, true);
});
