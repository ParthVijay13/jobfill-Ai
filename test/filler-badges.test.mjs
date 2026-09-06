import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, closeAll } from './dom-harness.mjs';

after(closeAll);

const PROFILE = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' };
// jsdom arrays come from another realm, so copy into host arrays before comparing.
const badgeable = r => [...r.open].filter(o => o.badgeable);

test('offers no teach badges on a careers page with no application form', async () => {
  const w = makePage(`
    <header><input type="text" name="q" placeholder="Search jobs"></header>
    <main>
      <select id="dept"><option value="">All departments</option><option>Engineering</option></select>
      <select id="loc"><option value="">All locations</option><option>Remote</option></select>
      <input type="text" name="newsletter" placeholder="Subscribe for job alerts">
    </main>`, { url: 'https://acme.com/careers' });
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(r.filled, 0);
  assert.deepEqual(badgeable(r), [], 'nothing was filled, so nothing is offered to teach');
});

test('badges unknown fields that sit in the form it just filled', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label for="x">Which of our products have you used?</label><input id="x" name="x">
  </form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(r.filled, 1);
  assert.deepEqual(badgeable(r).map(o => o.label), ['Which of our products have you used?']);
});

test('ignores site search and newsletter fields even on a form page', async () => {
  const w = makePage(`
    <header><input type="text" name="site_search" placeholder="Search"></header>
    <form>
      <label for="e">Email</label><input id="e" name="e">
      <label for="x">Which team did you speak to at the careers fair?</label><textarea id="x" name="x"></textarea>
    </form>
    <footer><input type="text" name="newsletter_email" placeholder="Subscribe to our newsletter"></footer>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  const labels = badgeable(r).map(o => o.label);
  assert.deepEqual(labels, ['Which team did you speak to at the careers fair?']);
});

test('badges are anchored to live elements and cleaned up when those go away', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label for="x">Which of our products have you used?</label><input id="x" name="x">
  </form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  w.__jobAutofillAnnotate(PROFILE, badgeable(r).map(o => o.id), []);
  const host = () => w.document.getElementById('__job-autofill-badges');
  assert.equal(host().shadowRoot.querySelectorAll('.marker').length, 1);

  w.document.getElementById('x').closest('form').remove();
  w.__jobAutofillSyncBadges();
  assert.equal(host(), null, 'the badge layer removes itself once its fields are gone');
});

test('badges follow their field when the page scrolls', async () => {
  let top = 300;
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label for="x">Which of our products have you used?</label><input id="x" name="x">
  </form>`, { rectFor: () => ({ width: 160, height: 32, top, left: 40 }) });
  const r = await w.__jobAutofillRun(PROFILE, {});
  w.__jobAutofillAnnotate(PROFILE, badgeable(r).map(o => o.id), []);
  const badge = () => w.document.getElementById('__job-autofill-badges').shadowRoot.querySelector('.marker');
  const before = badge().style.top;
  top = 120;
  w.__jobAutofillSyncBadges();
  assert.notEqual(badge().style.top, before, 'the badge repositions with its field');
});

test('a badge hides itself when its field scrolls out of view', async () => {
  let top = 300;
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label for="x">Which of our products have you used?</label><input id="x" name="x">
  </form>`, { rectFor: () => ({ width: 160, height: 32, top, left: 40 }) });
  const r = await w.__jobAutofillRun(PROFILE, {});
  w.__jobAutofillAnnotate(PROFILE, badgeable(r).map(o => o.id), []);
  const badge = () => w.document.getElementById('__job-autofill-badges').shadowRoot.querySelector('.marker');
  assert.equal(badge().hidden, false);
  top = -900;
  w.__jobAutofillSyncBadges();
  assert.equal(badge().hidden, true);
});

test('escape clears every badge', async () => {
  const w = makePage(`<form>
    <label for="e">Email</label><input id="e" name="e">
    <label for="x">Which of our products have you used?</label><input id="x" name="x">
  </form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  w.__jobAutofillAnnotate(PROFILE, badgeable(r).map(o => o.id), []);
  assert.ok(w.document.getElementById('__job-autofill-badges'));
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(w.document.getElementById('__job-autofill-badges'), null);
});

test('treats a header inside the application form as part of the form', async () => {
  const w = makePage(`<form>
    <header><h2>Your details</h2><label for="e">Email</label><input id="e" name="e"></header>
    <label for="x">Which conference did we meet at?</label><input id="x" name="x">
  </form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(w.document.getElementById('e').value, 'ada@example.com');
  assert.deepEqual(badgeable(r).map(o => o.label), ['Which conference did we meet at?']);
});

test('caps how many markers one page can put on screen', async () => {
  const rows = Array.from({ length: 40 }, (_, i) =>
    `<label for="q${i}">Unrecognised question number ${i} about llamas</label><input id="q${i}" name="q${i}">`).join('');
  const w = makePage(`<form><label for="e">Email</label><input id="e" name="e">${rows}</form>`);
  const r = await w.__jobAutofillRun(PROFILE, {});
  assert.equal(badgeable(r).length, 24);
});
