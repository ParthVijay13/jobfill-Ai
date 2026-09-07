# Fill Everything Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use sp:subagent-driven-development (recommended) or sp:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the filler answer every kind of control a job application uses (checkboxes, ARIA radios, button dropdowns, contenteditable editors, split date parts, shadow DOM), make option matching precise, and give the popup and options page a clearer, more useful UI.

**Architecture:** `src/filler.js` stays a single IIFE content script (it cannot use modules) but its engine is rebuilt around three units: a *collector* (finds every control, piercing open shadow roots), a *classifier* (`kindOf` + group discovery for radios/checkboxes/ARIA widgets), and one async *write dispatcher* (`writeValue(target, want)`) that every entry point (run, applyAnswers, teach popover) shares and that registers its own undo closure. Option matching becomes a scorer with synonym expansion and numeric-range matching. The popup reads a per-tab summary stored in `chrome.storage.session` by the background worker so it survives being closed, and can focus any reported field on the page.

**Tech Stack:** Chrome MV3 extension, plain ES modules (except the content script), jsdom tests via `node --test`.

**Tests are the spec.** The four new test files already exist in the tree and currently fail:
`test/filler-checkboxes.test.mjs`, `test/filler-widgets.test.mjs`, `test/filler-matching.test.mjs`, `test/filler-report.test.mjs`. All 81 pre-existing tests must keep passing. Run everything with `npm test`.

---

## Result contract (shared by Task 1 and Task 2)

`window.__jobAutofillRun(profile, settings, idBase)` resolves to:

```js
{
  scanned, visible, matchedButEmpty, alreadyFilled, emptyKeys: string[],
  filled: number,                 // count, unchanged
  keys: string[],                 // unchanged
  filledFields: [{ id, key, label }],   // NEW — every field written this run; id is the data-jaf-id handle
  unmatched: string[],            // unchanged
  open: [{ id, label, kind, options?, maxLength?, format?, wants?, askOnly?, current?, badgeable }],  // unchanged shape
  company, role
}
```

New page entry point: `window.__jobAutofillFocus(id) -> boolean` — finds `[data-jaf-id="<id>"]` (searching open shadow roots too), calls `scrollIntoView({ block: 'center', behavior: 'smooth' })`, focuses it (`focus({ preventScroll: true })`), flashes the 'ok' outline, returns `true`; returns `false` when no such element.

Background message: `{ type: 'FOCUS_FIELD', tabId, id }` → runs `__jobAutofillFocus(id)` in all frames, responds `{ found: boolean }`.

Background stores after every fill (button or shortcut): `chrome.storage.session.set({ ['lastFill:' + tabId]: { at: Date.now(), url, ...agg } })`. Popup reads it on open.

---

### Task 1: Engine rebuild — `src/filler.js`, `src/profile-schema.js`, `src/llm.js`

**Files:**
- Modify: `src/filler.js` (rewrite the engine half; keep the slip and badge surfaces, adapting them to the new dispatcher)
- Modify: `src/profile-schema.js` (new keys)
- Modify: `src/llm.js` (prompt: add kind "checkbox")
- Tests (already written, must pass): `test/filler-checkboxes.test.mjs`, `test/filler-widgets.test.mjs`, `test/filler-matching.test.mjs`, `test/filler-report.test.mjs`, plus every existing `test/*.test.mjs`

- [ ] **Step 1: Run the four new test files and read every failure** — `node --test test/filler-checkboxes.test.mjs test/filler-widgets.test.mjs test/filler-matching.test.mjs test/filler-report.test.mjs`. Expected: 38 failures. Read `test/dom-harness.mjs` to learn what jsdom does and does not provide (no `innerText` natively — stubbed; no layout — `getBoundingClientRect` stubbed; no `DataTransfer`; no `execCommand`; `isContentEditable` is undefined, use the attribute).

- [ ] **Step 2: Add the new profile keys** to `src/profile-schema.js` SECTIONS (labels are UI copy; keys are what rules resolve):
  - Basics: `['middleName', 'Middle name']` after lastName.
  - Location: `['addressLine2', 'Address line 2 (apt / suite)']` after addressLine1; `['citizenship', 'Citizenship / nationality']` at the end.
  - Work: append `['currentlyEmployed', 'Currently employed', 'yesno']`, `['over18', '18 or older', 'yesno']`, `['previouslyWorkedHere', 'Worked at this company before', 'yesno']`, `['relativesHere', 'Relatives at this company', 'yesno']`, `['remoteOk', 'Open to remote work', 'yesno']`, `['willingToTravel', 'Willing to travel']`, `['languages', 'Languages spoken']`.
  - Keep `test/profile-schema.test.mjs` green (one label per key, resume exclusions unchanged).

- [ ] **Step 3: Rebuild the engine in `src/filler.js`** — implementation delegated; the design below is binding.

  **Normalisation.** Keep `norm` for human text. Add `normAttr(s)` = split camelCase (`([a-z0-9])([A-Z])` → `$1 $2`) then `norm`; use it for `name`, `id`, `data-qa`, `data-automation-id`, `autocomplete` (take the last token of autocomplete).

  **Collector.** `CONTROL_SEL = 'input:not([type=hidden]),select,textarea,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"],[role="textbox"],[role="combobox"],[aria-haspopup="listbox"],[role="radio"],[role="checkbox"],[role="switch"],button[aria-pressed]'`. `collectFields()` walks `document` and every open `shadowRoot` (skip hosts whose id starts with `__job-autofill`), returning unique elements in document order. Every `querySelector` that looks things up by id (`label[for]`, `aria-controls`, `data-jaf-id`, radio groups by name) must use `el.getRootNode()` (falling back to `document`) so shadow content resolves.

  **Kinds** (`kindOf(el)`): `file`, `radio`, `checkbox`, `select`, `textarea`, `text` (any other input, including date/number/tel/url/email), `combobox-input` (an `<input>` that `isCombobox`), `editable` (contenteditable attr or role=textbox on a non-input), `aria-radio` (`role=radio` not containing a native radio), `aria-checkbox` (`role=checkbox|switch` not containing a native checkbox), `pressed` (`button[aria-pressed]`), `dropdown` (`role=combobox` or `aria-haspopup=listbox` on a non-input, non-textarea). Skip input types password/submit/button/reset/image/search.

  **Visibility.** `isUsable(el)`: hidden/disabled → false. For radio/checkbox (native) accept a visually-hidden input whose `closest('label')` or parent is visible (styled-checkbox pattern: opacity 0 / 1px). Otherwise as today's `isVisible`.

  **Groups.** Native radio: by `name` within the element's root. Native checkbox and `aria-checkbox`: same `name` (≥2) else the smallest ancestor (≤4 levels) whose controls are all checkboxes of that kind and ≥2; else single. `aria-radio`: `closest('[role=radiogroup]')` else parent's `[role=radio]` children. `pressed`: siblings `button[aria-pressed]` in the same parent (≥2), else single toggle. A target is `{ el, kind, items?: [{ el, text }], anchor }` where `anchor = items?.[0].el ?? el`; groups are visited once (by anchor).

  **Labels.** Extend `ownText`'s removal selector with `[role=combobox],[aria-haspopup],[role=radio],[role=checkbox],[role=switch],[role=listbox],[role=textbox],[contenteditable]` so a widget's current value never leaks into a question. Add `followingText(el)` (text nodes / inline elements after the input until a control, `<br>` or block; ≤80 chars) for option-likes. Option label order: wrapping label → `label[for]` → aria-label → aria-labelledby → own inner text (ARIA items and buttons) → following text → preceding sibling text → value. Field label order: wrapping label → `label[for]` → aria-label → aria-labelledby → placeholder → preceding sibling text → title → data-qa/automation → name/id. **Key resolution walks candidates individually** (first candidate that matches a rule wins), then falls back to `matchRules(ctx)`; this is what lets `placeholder="First"` beat a preceding "Name" span while a real `<label>` still beats a placeholder. Group question text: smallest ancestor containing every item whose controls are all the group's items (≤8 levels, stop at BODY/MAIN/HTML), plus the radiogroup/fieldset's aria-labelledby, aria-label and legend. Group display label = that question, not an option.

  **Rules.** Keep the ordered list; add (respecting order — specific before generic): `phoneCountryCode` `/\b(country code|dial(ing)? code|calling code|phone code)\b/` before phone and country; `addressLine2` `/\b(address line 2|apartment|apt|suite|unit|floor)\b/` before addressLine1; anchored `/^(first|given)$/` → firstName, `/^(last|family|surname)$/` → lastName, `/^(name|full legal name|complete name)$/` → fullName; `over18` `/\b(18 (years )?(or older|years of age|\+)|at least 18|over (the age of )?18|legal age|minimum age)\b/`; `previouslyWorkedHere` `/\b(previously (worked|employed|been employed)|former(ly)? (employee|employed)|worked (for|at|with) (us|this company|the company) (before|previously)|ever (worked|been employed)|prior employment with|previously worked)\b/`; `relativesHere` `/\b(relatives?|family members?|immediate family)\b/` with avoid `/\b(emergency)\b/`; `currentlyEmployed` `/\b(currently|presently) (employed|working)\b/`; `remoteOk` `/\b(open to remote|remote work|work remotely)\b/`; `willingToTravel` `/\btravel\b/`; `citizenship` `/\b(citizenship|nationality|citizen of)\b/`; `languages` `/\b(languages? (spoken|known|you speak)|spoken languages?|language proficiency)\b/` avoid `/programming/`; `todayDate` `/\b(today s date|date signed|signature date|date of (application|signing|submission)|current date)\b/`; `fullName` gains `signature|e signature|electronic signature|sign your name|type your name`; `currentCompany` gains `\borg\b`; `totalExperience` gains avoid `/\b(experience|years?)\b.*\b(with|using)\b/`; `currentCtc` re `/\b(current|present|existing) (ctc|salary|compensation|package|pay|base|remuneration)\b|\bpresent salary\b/`; `expectedCtc` re `/\b(expected|desired|target|preferred) (ctc|salary|compensation|package|pay|base|remuneration|annual)\b|\bsalary (expectation|requirement)s?\b|\b(compensation|pay) expectation/`; `degree` gains `highest (level of )?education|level of education`; `school` avoid `high school|secondary`; `referralSource` avoid `open source`; phone rule accepts `whats ?app`.

  **Resolve.** Keep existing derivations; add: `todayDate` → local `YYYY-MM-DD`; `phoneCountryCode` → `profile.phoneCountryCode` || leading `+NN` of `profile.phone` || a small country→code map (India +91, United States +1, Canada +1, United Kingdom +44, Australia +61, Germany +49, France +33, Singapore +65, UAE +971, Netherlands +31, Ireland +353, Spain +34, Italy +39, Brazil +55, Japan +81, China +86, Pakistan +92, Bangladesh +880, Sri Lanka +94, Nepal +977, Philippines +63, Mexico +52, Sweden +46, Switzerland +41, Poland +48, New Zealand +64, South Africa +27, Israel +972, Nigeria +234, Kenya +254); `over18` → when empty and `dob` parses, `'Yes'` if age ≥ 18 else `'No'`.

  **Values.** `valueFor(el, want, key)`: date inputs as today; `number` → strip `,` then first `-?\d+(\.\d+)?`; if `key` ∈ {dob, startDate, todayDate} and the input is text-like with a placeholder that is purely a date format (`/^[mdy\s\/.\-]+$/i`, e.g. `MM/DD/YYYY`, `DD-MM-YYYY`), parse the date and render it in that format (token replace: YYYY, YY, MM, M, DD, D); otherwise keep the text as written; finally truncate to `el.maxLength` when > 0.

  **Split date parts.** When no key matched from the field's own candidates and the field's own attrs (name/id/placeholder/aria-label/data-automation-id, via `normAttr`) contain `\b(mm|month)\b` / `\b(dd|day)\b` / `\b(yyyy|yy|year)\b`, climb ≤5 ancestors to the smallest one whose controls are all such date-part fields; its `ownText` is the question; `matchRules` on it must yield a key in {dob, startDate, todayDate} (or gradYear for the year part). Write the zero-padded month/day or the 4-digit year; for a `<select>` part use `pickBest` with alternatives (month: `['03','3','March','Mar']`).

  **Scorer.** `scoreOption(text, want)`: exact → 100; every wanted word in option → 96 when same word count, else `78 + 14 * (wantedNonStop / max(offeredNonStop,1))`; every option word in want → `84 + 10 * (offeredNonStop / max(wantedNonStop,1))`; else the existing partial formula. `pickBest(candidates, want)` accepts a string or array; expands via `alternatives(want)` and takes the max. `alternatives`: synonym groups (countries: united states/usa/us/u s a/united states of america/america; united kingdom/uk/great britain/britain/england; united arab emirates/uae; south korea/korea republic of/republic of korea/korea; netherlands/the netherlands/holland; czech republic/czechia; russia/russian federation; vietnam/viet nam), US states name↔abbr (all 50 + DC), Canadian provinces, gender (male/man, female/woman, non binary/nonbinary/non-binary), degree families detected from the want (bachelor: `b ?tech|b ?e|b ?sc|b ?s|b ?a|bba|bca|b ?com|bachelor` → `bachelor s degree, bachelors degree, bachelor s, bachelors, bachelor, undergraduate`; master: `m ?tech|m ?e|m ?sc|m ?s|m ?a|mba|mca|m ?com|master|pgdm` → master forms; doctorate: `ph ?d|doctor|doctorate`; associate; high school: `high school|hsc|12th|secondary|intermediate`; diploma), and phone codes (`+91` ↔ `india`, etc. from the same map). **Polarity**: add `DECLINE = /\b(prefer not|decline|do not wish|don t wish|rather not|not to (say|answer|disclose|self identify)|choose not|wish not|no answer)\b/` returning 0 before NEGATIVE is tested. `pickByPolarity`: among same-polarity options prefer exact bare word, then one that *starts* with `^(yes|no)\b`, then shortest. **Numeric ranges**: `pickByQuantity(candidates, want)` when text scoring finds nothing: parse want as `number [unit]` (immediate/immediately/none → 0); parse options as ranges (`a-b`, `a to b`, `between a and b`, `a+`, `more than/over/above/greater than a`, `less than/under/up to/below/fewer than b`, single value, with units years/yrs/months/mos/weeks/wks/days → days when any unit is present; a unit-less option inherits the want's unit); choose the range containing the value, else the nearest bound when within 25% of the value, preferring the larger option on ties.

  **Dispatcher.** `async writeValue(target, want)` → boolean. On success it registers an undo closure keyed by anchor (`pushUndo(anchor, fn)`; first registration for an anchor wins so the earliest "before" state is kept — this replaces `remember`/`history.pop`). Handlers: native select (single/multiple, as today), radio group (as today; label per option via the option-label order), checkbox single (only when `polarity(want)` ≠ 0; desired = `(polarity(want) === 1) !== labelNegated`, where `labelNegated = polarity(optionLabel) === -1`; click only when the state must change; never touch a box whose label or ctx matches `CONSENT = /\b(agree|terms|privacy|consent|certif|acknowledg|accept|polic(y|ies)|subscribe|newsletter|notif|signature|declar|attest|understand|opt in|receive|updates|alerts|marketing|confirm|true and (complete|correct)|accurate|read (and|the)|permission|background check)\b/`), checkbox group (each `splitItems(want)` item → `pickBest`; tick unticked matches; a group whose question matches `/\b(agree|terms|consent|certif|acknowledg)\b/` is skipped), aria-radio/pressed group (pickBest on item text, `mouseSequence` + `click()` the winner, verify `aria-checked`/`aria-pressed` became `true` else return false), aria-checkbox (like checkbox single/group, toggling via click), dropdown (below), combobox-input (as today), tags (as today), editable (focus; try `document.execCommand('selectAll')` + `execCommand('insertText', false, text)` when `execCommand` exists; if the text did not land, set `textContent` and dispatch `InputEvent('input', { bubbles: true, inputType: 'insertText', data: text })` (fallback `Event`); undo restores previous `innerHTML` and fires input), file (as today), plain input/textarea (setter + fire, as today).

  **Dropdown handler.** Snapshot `beforeText`, the set of currently shown list elements, and the `hidden`/inline `display` of any list found; `focus`, `mouseSequence` (use `PointerEvent` with `{ pointerType: 'mouse', button: 0, isPrimary: true }` for pointer events when available, else `MouseEvent`, else `Event`); `waitFor(findOpenList, 700)` where `findOpenList` checks `aria-controls`/`aria-owns` first, then any shown `[role=listbox],[role=menu]` (prefer one not shown before) whose items are `[role=option],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox]` (fallback `li`). `pickBest` on item text/`data-value`; on a hit `mouseSequence` the item and return true. On no list or no hit: dispatch `keydown Escape` on the element and on the list, and if the list is still shown restore its snapshotted `hidden`/`display` and the element's prior `aria-expanded`; return false. `peekDropdownOptions(target)` reuses the same open/read/close for unmatched dropdowns so `describe` can list options (cap 40) — call it in `run` before pushing to `open`, at most 8 per run. Placeholder text for dropdown "current value": empty, dashes/ellipsis only, or `/^(select|choose|pick|please (select|choose)|none|n ?a)\b/i`.

  **Run loop.** Same reporting semantics as today (`diag`, `unmatched`, `open`, `askOnly`, `WRITING_KEYS`, `worthMarking`, badge budget, slip). Additions: `filledFields` (assign a `data-jaf-id` to every written anchor via `describe`-style handle allocation), key resolution as above, consent skip, group visit-once, `llmScope === 'everything'` unchanged. A `resume` key on a non-file element is skipped silently (no badge, no count). `describe(target, id)`: kinds map to `select` (select/dropdown/combobox-input), `textarea` (textarea/editable), `radio` (radio/aria-radio/pressed groups), `checkbox` (checkbox groups), else the input type; options for select/dropdown/radio/checkbox groups; `label` for groups is the question.

  **applyAnswers / teach popover / annotate / badges.** All go through `targetFor(el)` (recompute group from the anchor) and `writeValue`. `annotate` and `syncBadges` use `isUsable`. `undo()` stays synchronous in effect for everything except dropdown restores (fire-and-forget async; still counted) and returns `{ restored }`.

  **Exports.** Keep `__jobAutofillRun`, `__jobAutofillApply`, `__jobAutofillUndo`, `__jobAutofillAnnotate`, `__jobAutofillSyncBadges`; add `__jobAutofillFocus`.

- [ ] **Step 4: Update the LLM prompt** in `src/llm.js` SYSTEM: after the select/radio rule add `- kind "checkbox": value is one or more of the listed options, comma separated, copied verbatim. Omit if none is truthful.`

- [ ] **Step 5: Run `npm test`.** Expected: all tests pass (81 old + 43 new = 124), no warnings. Fix the code, not the tests — except where a test encodes an impossible jsdom expectation, which you report as a concern rather than editing.

---

### Task 2: Popup rebuild — `src/popup.html`, `src/popup.js`, `src/background.js`

**Files:**
- Modify: `src/popup.html`, `src/popup.js`, `src/background.js`
- Create: `src/report.js` (pure helpers: `diagnose(r)`, `summarise(r)`, `isRestrictedUrl(url)`)
- Test: `test/report.test.mjs`

Depends on the result contract above; do not wait for Task 1 — code to the contract.

- [ ] **Step 1: Write `test/report.test.mjs`** (falsifiable, table-driven):

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnose, summarise, isRestrictedUrl } from '../src/report.js';

for (const [url, restricted] of [
  ['chrome://extensions', true], ['chrome-extension://abc/popup.html', true], ['edge://settings', true],
  ['about:blank', true], ['https://chromewebstore.google.com/detail/x', true], ['https://chrome.google.com/webstore/x', true],
  ['https://boards.greenhouse.io/acme/jobs/1', false], ['http://localhost:3000/apply', false]
]) test(`isRestrictedUrl(${url}) is ${restricted}`, () => assert.equal(isRestrictedUrl(url), restricted));

test('diagnose explains an empty record first', () => {
  assert.match(diagnose({ profileKeys: 0, scanned: 5, visible: 5 }), /record is empty/i);
});
test('diagnose explains a page with no fields', () => {
  assert.match(diagnose({ profileKeys: 3, scanned: 0, frames: 2 }), /no form fields/i);
});
test('diagnose names the missing record entries', () => {
  assert.match(diagnose({ profileKeys: 3, scanned: 4, visible: 4, matchedButEmpty: 2, emptyKeys: ['noticePeriod', 'expectedCtc'] }), /notice period, expected ctc/i);
});
test('summarise splits fields into filled, model and left, keeping ids for focusing', () => {
  const s = summarise({
    filled: 2, llmFilled: 1,
    filledFields: [{ id: 1, key: 'email', label: 'Email' }, { id: 2, key: 'phone', label: 'Phone' }],
    open: [{ id: 3, label: 'Cover letter', kind: 'textarea' }, { id: 4, label: 'Why us?', kind: 'textarea' }],
    answeredIds: [3], left: 1
  });
  assert.deepEqual(s.filled.map(f => f.id), [1, 2]);
  assert.deepEqual(s.model.map(f => f.id), [3]);
  assert.deepEqual(s.left.map(f => f.id), [4]);
});
test('summarise treats a missing answeredIds as nothing answered', () => {
  const s = summarise({ filled: 0, filledFields: [], open: [{ id: 9, label: 'X', kind: 'text' }] });
  assert.deepEqual(s.left.map(f => f.id), [9]);
  assert.deepEqual(s.model, []);
});
```

- [ ] **Step 2: Run it** — `node --test test/report.test.mjs`. Expected: fails with "Cannot find module '../src/report.js'".

- [ ] **Step 3: Create `src/report.js`** — move `diagnose` out of `popup.js` verbatim (it must return the same strings), add `summarise(r)` returning `{ filled: [{id,key,label}], model: [{id,label}], left: [{id,label}] }` (model = open entries whose id is in `r.answeredIds`; left = open entries not answered and without `current`), and `isRestrictedUrl(url)` (`/^(chrome|chrome-extension|edge|about|brave|opera|vivaldi|view-source|devtools):/` or host `chromewebstore.google.com`, or `chrome.google.com` with path starting `/webstore`).

- [ ] **Step 4: Run it** — expected PASS.

- [ ] **Step 5: `src/background.js`** — implementation delegated: (a) `agg.filledFields` concatenated from every frame's `filledFields`; (b) `agg.answeredIds = answers.map(a => a.id)`; (c) after computing `agg`, `await chrome.storage.session.set({ ['lastFill:' + tabId]: { at: Date.now(), url: tab url if available, ...agg } }).catch(() => {})` — wrap: `chrome.storage.session` may be absent in old Chrome; (d) handle `FOCUS_FIELD` → `executeScript` all frames with `func: id => !!(window.__jobAutofillFocus && window.__jobAutofillFocus(id))`, respond `{ found: results.some(r => r.result) }`; (e) handle `SET_OVERWRITE` `{ overwrite: boolean }` → merge into stored settings, respond `{ ok: true }`; (f) the shortcut path (`chrome.commands.onCommand`) uses the same `fill` so session storage is written there too. Keep everything else intact (strip `resumeData` from what goes into session storage: it can be megabytes).

- [ ] **Step 6: `src/popup.html` + `src/popup.js`** — implementation delegated; the design is binding. Keep `ui.css` and the carbon/violet look. Structure top to bottom:
  1. **Head**: wordmark `job autofill`; right side a status line with a dot: `record · <first name or email>` (violet dot) or `no record yet` (amber dot). Clicking the status opens the options page.
  2. **Record health** (compact row of three chips): `resume` (attached / none), `model` (on: provider label / off), `shortcut` (bound keys via `shortcutKeys`, or "not set" linking to `chrome://extensions/shortcuts`). Chips use `var(--carbon-soft)` when good, plain `var(--rule)` border when not.
  3. **Primary action**: `Fill this form` button (full width). While running: disabled, text `Filling…`. On a restricted URL (`isRestrictedUrl(tab.url)`): disabled, and the status says Chrome blocks extensions here. Beneath it a small toggle `Replace answers already on the page` bound to `settings.overwrite` (writes via `SET_OVERWRITE` immediately).
  4. **Result** (hidden until there is one): the tally rows (from your record / written by the model / left for you) exactly as today's `renderTally`; then two collapsible lists rendered with `<details>`: **Filled** (open by default only when ≤ 8 entries) listing `label — <field label from FIELD_LABELS[key] || key>`; **Left for you** (open by default) listing labels. Every list row is a `<button class="row">` that sends `FOCUS_FIELD` for that id and then `window.close()`s the popup so the user lands on the field. A row for a field that cannot be found (response `found: false`) shows "not on screen any more" inline instead of closing.
  5. **Status notes** — the same notes as today (`diagnose` when nothing filled; "Nothing was submitted…", placeholders warning, llmError, emptyKeys warning).
  6. **Foot**: `Undo the fill`, `Edit your record`.
  On open: read `lastFill:<tabId>` from `chrome.storage.session`; if present and its `url` matches the tab's current URL (ignore hash), render it with a faint line `filled <n> min ago` (or "just now"); otherwise show the idle state. Escape all page-derived text with the existing `esc`. Keep the popup width 322px; every list row truncates with ellipsis and carries the full label in `title`.

- [ ] **Step 7: Verify** — `npm test` passes; open `src/popup.html` in a browser is not possible in tests, so manually re-read the file for unbalanced tags and confirm every `$()` id used in `popup.js` exists in `popup.html` (`grep -o "\$('[a-zA-Z]*')" src/popup.js | sort -u` vs `grep -o 'id="[^"]*"' src/popup.html`).

---

### Task 3: Options page — `src/options.html`, `src/options.js`, `src/ui.css`

**Files:**
- Modify: `src/options.html`, `src/options.js`, `src/ui.css`

Do not touch `src/profile-schema.js` (Task 1 owns it; the form is built from `SECTIONS` so new keys appear automatically).

- [ ] **Step 1: Autosave** — implementation delegated. Debounced (700 ms) `save()` on any `input`/`change` inside `#form`, `#rules`, and the settings controls; the bar shows `saving…` → `saved` (fade after 1.6 s) → and `unsaved` while a save is pending. Keep the explicit **Save record** button and bind Cmd/Ctrl+S to it. Add `beforeunload` guard only while a save is pending. `save()` must remain idempotent and never write an empty profile over a full one because of a transient render (guard: do not autosave before `load()` has finished).

- [ ] **Step 2: Field polish** — implementation delegated. URL fields (`kind === 'url'`) normalise on blur: trim, and prefix `https://` when the value has no scheme but looks like a host (`/^[a-z0-9-]+(\.[a-z0-9-]+)+/i`). Email field: show a soft inline warning under the box when non-empty and not `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`. Phone: hint "Include the country code, e.g. +91 98765 43210 — it also answers country-code dropdowns." Date of birth: hint "Any format — 15/03/1998, 15 March 1998 — it is converted per form." Skills: hint "Comma separated. Each one is added separately to tag-style pickers." Yes/no selects stay as they are.

- [ ] **Step 3: Record completeness meter** at the top of the record (under the header): "n of m entries filled" with a thin violet progress rule, plus a one-line list of the three essentials still missing among fullName/firstName+lastName, email, phone, resume ("Still missing: phone, resume"). Recomputed on every input.

- [ ] **Step 4: Learned answers and your own answers** — each rule row gets a "Test" affordance? **No — YAGNI.** Only: the hand-typed rule textarea auto-grows, and an empty trailing rule row is not saved (already true; keep).

- [ ] **Step 5: `ui.css`** — add `.chip`, `.meter`, `.warn-inline` styles used by the options page (and reusable by the popup: `.chip` with `.ok` modifier). Keep the palette; respect `prefers-reduced-motion`.

- [ ] **Step 6: Verify** — `npm test` still passes; grep that every `$('id')` referenced in `options.js` exists in `options.html`.

---

### Task 4: Docs, manifest, packaging

**Files:**
- Modify: `README.md`, `HOW-TO-USE.md`, `manifest.json`, `package.sh`, `STORE-LISTING.md`

- [ ] Bump `manifest.json` version to `1.1.0`.
- [ ] `package.sh`: add `src/report.js` to the `cp` list.
- [ ] `README.md` / `HOW-TO-USE.md`: replace the "checkboxes are always yours" wording with: consent, terms, certification and "send me updates" boxes are always yours; yes/no boxes (willing to relocate) and multi-pick groups (skills, pronouns) are filled from the record. Document: ARIA radio groups and yes/no button pairs, button/`role=combobox` dropdowns (Workday, MUI, Headless UI), rich-text editors, split month/day/year inputs and placeholder-formatted dates, phone country-code dropdowns, experience/notice-period brackets, degree families, country/state aliases, the new record entries, autosave on the record page, and the popup's clickable "left for you" list. Remove the "press Save record or nothing is kept" warnings (autosave) but keep the button mention.
- [ ] `STORE-LISTING.md`: one-paragraph "What's new in 1.1" at the top.

---

## Self-review notes
- Every new test in the four filler test files maps to a design bullet in Task 1 (checkboxes → Dispatcher; widgets → Kinds/Groups/Dropdown/editable/shadow; matching → Rules/Resolve/Values/Scorer/Split date parts; report → Run loop/Exports).
- `filledFields`, `answeredIds`, `FOCUS_FIELD`, `SET_OVERWRITE`, `lastFill:<tabId>` are named identically in Tasks 1 and 2.
- Task 3 touches no file Task 1 or Task 2 touches; Tasks 1–3 can run as one wave. Task 4 runs after.
