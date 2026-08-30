# Field Learning + Resume Extraction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Job Autofill improve with use — teach it an answer for any field it can't recognize, let it confirm when the model's guess was really just one of your existing profile fields worded differently, and let it read your resume into your profile instead of you retyping it.

**Architecture:** Three additive pieces sharing one storage extension (`customRules` entries can now point at a live profile field instead of only holding a frozen literal). Piece A adds inline "teach me" badges to unmatched fields in the content script. Piece B extends the existing Leftovers-mode LLM call with an optional `sourceKey` so a drafted answer can self-identify as "this is just your `expectedCtc`," surfaced as a one-click confirm badge. Piece C vendors pdf.js to extract resume text locally, then sends that text (never the file) to the same LLM provider to propose profile fields, reviewed before anything saves.

**Tech Stack:** Vanilla JS, Chrome MV3 (service worker + content script + options page), no bundler. Vendored `pdfjs-dist@6.3.289` for local PDF text extraction. Node's built-in test runner (`node --test`) for the pure logic that has no DOM/`chrome.*` dependency; everything else is verified manually in a loaded browser, matching how this project is already validated (no existing test suite).

**Spec:** [docs/superpowers/specs/2026-08-30-field-learning-resume-extraction-design.md](../specs/2026-08-30-field-learning-resume-extraction-design.md)

## Global Constraints

- `profile.customRules` entries are always either `{match, value, ...}` or `{match, profileKey, ...}` — never both `value` and `profileKey` on the same rule.
- Learned rules match globally by substring, exactly like hand-typed rules today. `site` on a learned rule is display metadata only — it is never used to restrict matching.
- Resume extraction must never populate `Voluntary disclosures` fields (gender, pronouns, race, hispanic, veteran, disability, dob) or `coverLetter`. This is enforced at the schema level (an allow-list, not a denylist instruction) — see `RESUME_EXTRACTABLE_KEYS` in Task 1.
- Two different persistence rules, both intentional: **LEARN_RULE writes to `chrome.storage.local` immediately** when the user clicks "Fill + remember" or confirms a "Always use this" badge on a live application page — there is no options page open at that moment to gate it through. **Resume extraction is the opposite** — it only ever populates the options page's in-memory form fields; nothing is written to storage until the user presses the existing **Save profile** button.
- No new manifest permissions. `LEARN_RULE`/`EXTRACT_RESUME` are `chrome.runtime` messages plus `chrome.storage.local` writes, both already covered by the existing `storage` permission. pdf.js loads via same-origin dynamic `import()` from the options page (`chrome-extension://<id>/...` loading its own bundled file), which needs no `host_permissions` or `web_accessible_resources` entry — Task 2 includes the fallback if that assumption turns out wrong in practice.
- Vendored dependency is pinned: `pdfjs-dist@6.3.289`. Only `build/pdf.min.mjs`, `build/pdf.worker.min.mjs`, and `LICENSE` are vendored — not `cmaps/` (~1.6MB, only matters for embedded CJK fonts, which resumes essentially never use) and not `standard_fonts/` (rendering-only, irrelevant to text extraction).
- Testing approach: this repo has no existing test framework. Pure functions with zero DOM/`chrome.*` dependency get real automated tests via Node's built-in test runner. Everything touching the DOM, `chrome.scripting`, or `chrome.storage` is verified manually in a loaded browser — do not introduce a mocking framework or headless-browser runner; that is new infrastructure this plan does not need.
- `filler.js` remains a classic (non-module) content script — it is injected via `chrome.scripting.executeScript({ files: [...] })` and wrapped in an IIFE. It must never use `import`. Anything it needs from outside is passed in as plain arguments to its exposed `window.__jobAutofill*` functions.

---

### Task 1: Shared profile schema module + Node test harness

**Files:**
- Create: `package.json`
- Create: `src/profile-schema.js`
- Create: `test/profile-schema.test.mjs`
- Modify: `src/options.js:1-40`

**Interfaces:**
- Produces: `SECTIONS` (array, same shape as today's `options.js`-local constant), `FIELD_LABELS` (`{ [profileKey]: humanLabel }`), `RESUME_EXTRACTABLE_KEYS` (`string[]`) — all imported by later tasks in `options.js`, `background.js`, and `llm.js`.

- [ ] **Step 1: Create the test-runner manifest**

```json
{
  "name": "job-autofill",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test test/"
  }
}
```

- [ ] **Step 2: Write the failing test**

`test/profile-schema.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, FIELD_LABELS, RESUME_EXTRACTABLE_KEYS } from '../src/profile-schema.js';

test('FIELD_LABELS has one label per key across all sections', () => {
  const totalKeys = SECTIONS.reduce((n, [, fields]) => n + fields.length, 0);
  assert.equal(Object.keys(FIELD_LABELS).length, totalKeys);
  assert.equal(FIELD_LABELS.expectedCtc, 'Expected CTC');
});

test('RESUME_EXTRACTABLE_KEYS excludes Voluntary disclosures entirely', () => {
  const voluntaryKeys = SECTIONS.find(([title]) => title === 'Voluntary disclosures')[1].map(([key]) => key);
  for (const key of voluntaryKeys) {
    assert.ok(!RESUME_EXTRACTABLE_KEYS.includes(key), `${key} must not be resume-extractable`);
  }
});

test('RESUME_EXTRACTABLE_KEYS excludes coverLetter but keeps stories', () => {
  assert.ok(!RESUME_EXTRACTABLE_KEYS.includes('coverLetter'));
  assert.ok(RESUME_EXTRACTABLE_KEYS.includes('stories'));
});

test('RESUME_EXTRACTABLE_KEYS keeps ordinary fields like email and school', () => {
  assert.ok(RESUME_EXTRACTABLE_KEYS.includes('email'));
  assert.ok(RESUME_EXTRACTABLE_KEYS.includes('school'));
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npm test`
Expected: FAIL — `src/profile-schema.js` does not exist yet.

- [ ] **Step 4: Create `src/profile-schema.js`**

This moves `SECTIONS` verbatim out of `options.js` (see Step 6) and derives the two new exports from it, so there is exactly one place that knows the set of profile keys.

```js
// Single source of truth for profile field keys, labels and grouping.
// options.js builds its form from SECTIONS; background.js and llm.js use
// FIELD_LABELS and RESUME_EXTRACTABLE_KEYS derived from the same list, so
// the three can never drift out of sync.

export const SECTIONS = [
  ['Basics', [
    ['firstName', 'First name'], ['lastName', 'Last name'],
    ['fullName', 'Full name'], ['preferredName', 'Preferred name'],
    ['email', 'Email', 'email'], ['phone', 'Phone', 'tel']
  ]],
  ['Links', [
    ['linkedin', 'LinkedIn', 'url'], ['github', 'GitHub', 'url'],
    ['portfolio', 'Portfolio / website', 'url'], ['twitter', 'X / Twitter', 'url']
  ]],
  ['Location', [
    ['addressLine1', 'Address'], ['city', 'City'],
    ['state', 'State'], ['postalCode', 'PIN / ZIP'], ['country', 'Country']
  ]],
  ['Work', [
    ['currentCompany', 'Current company'], ['currentTitle', 'Current title'],
    ['totalExperience', 'Years of experience'], ['noticePeriod', 'Notice period'],
    ['currentCtc', 'Current CTC'], ['expectedCtc', 'Expected CTC'],
    ['startDate', 'Earliest start date'], ['relocate', 'Willing to relocate', 'yesno'],
    ['workAuthorization', 'Authorised to work', 'yesno'], ['sponsorship', 'Needs visa sponsorship', 'yesno']
  ]],
  ['Education', [
    ['school', 'College / university'], ['degree', 'Degree'],
    ['fieldOfStudy', 'Branch / field of study'], ['gradYear', 'Graduation year'], ['gpa', 'CGPA / percentage']
  ]],
  ['Writing', [
    ['summary', 'Short summary of you', 'textarea'],
    ['coverLetter', 'Cover letter / "why us"', 'textarea'],
    ['stories', 'Detailed experience the model may quote from', 'textarea'],
    ['referralSource', 'How did you hear about us']
  ]],
  ['Voluntary disclosures', [
    ['gender', 'Gender'], ['pronouns', 'Pronouns'], ['race', 'Race / ethnicity'],
    ['hispanic', 'Hispanic or Latino', 'yesno'], ['veteran', 'Veteran status'],
    ['disability', 'Disability status'], ['dob', 'Date of birth']
  ]]
];

export const FIELD_LABELS = Object.fromEntries(
  SECTIONS.flatMap(([, fields]) => fields.map(([key, label]) => [key, label]))
);

const RESUME_EXCLUDED_SECTIONS = new Set(['Voluntary disclosures']);
const RESUME_EXCLUDED_KEYS = new Set(['coverLetter']);

export const RESUME_EXTRACTABLE_KEYS = SECTIONS
  .filter(([title]) => !RESUME_EXCLUDED_SECTIONS.has(title))
  .flatMap(([, fields]) => fields.map(([key]) => key))
  .filter(key => !RESUME_EXCLUDED_KEYS.has(key));
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npm test`
Expected: PASS — 4 tests.

- [ ] **Step 6: Point `options.js` at the shared module**

`src/options.js` currently opens with (lines 1-42):

```js
import { PROVIDERS } from './llm.js';
import { SEED } from './seed.js';

const SECTIONS = [
  ['Basics', [
    ...
  ]]
];


```

Replace lines 1-42 (the two existing imports through the blank lines after the `SECTIONS` array) with:

```js
import { PROVIDERS } from './llm.js';
import { SEED } from './seed.js';
import { SECTIONS } from './profile-schema.js';

```

- [ ] **Step 7: Manually verify options.js still works**

Load the unpacked extension (`chrome://extensions` → Developer mode → Load unpacked), open the options page, confirm every section (Basics through Voluntary disclosures) still renders exactly as before, and that saving/reloading a value still round-trips.

- [ ] **Step 8: Commit**

```bash
git add package.json src/profile-schema.js test/profile-schema.test.mjs src/options.js
git commit -m "feat: extract shared profile schema module"
```

---

### Task 2: Vendor pdf.js and add local PDF text extraction

**Files:**
- Create: `src/vendor/pdfjs/pdf.min.mjs`
- Create: `src/vendor/pdfjs/pdf.worker.min.mjs`
- Create: `src/vendor/pdfjs/LICENSE`
- Create: `src/pdf-extract.js`

**Interfaces:**
- Produces: `extractPdfText(dataUrl, maxPages = 6, maxChars = 12000): Promise<string>` — throws if the PDF has no extractable text layer. Consumed by `options.js` in Task 10.

- [ ] **Step 1: Vendor the exact pinned build**

```bash
TMP=$(mktemp -d)
npm pack pdfjs-dist@6.3.289 --silent --pack-destination "$TMP"
tar -xzf "$TMP/pdfjs-dist-6.3.289.tgz" -C "$TMP"
mkdir -p src/vendor/pdfjs
cp "$TMP/package/build/pdf.min.mjs" src/vendor/pdfjs/pdf.min.mjs
cp "$TMP/package/build/pdf.worker.min.mjs" src/vendor/pdfjs/pdf.worker.min.mjs
cp "$TMP/package/LICENSE" src/vendor/pdfjs/LICENSE
rm -rf "$TMP"
```

- [ ] **Step 2: Verify the exact bytes**

```bash
shasum -a 256 src/vendor/pdfjs/pdf.min.mjs src/vendor/pdfjs/pdf.worker.min.mjs
```

Expected:

```
f80490490320511e5df18c580b9edd6b5db8058dceebaf6f161992e0a964b9e2  src/vendor/pdfjs/pdf.min.mjs
8ab0e5e30031b4a06ecfddd5ae9562f0227f830ee7ec9ed1a968b134243d2386  src/vendor/pdfjs/pdf.worker.min.mjs
```

If either hash differs, stop — the pin no longer matches what was verified for this plan.

- [ ] **Step 3: Create the extraction module**

`src/pdf-extract.js`:

```js
// Extracts plain text from a PDF entirely inside the browser — the file itself
// never leaves the machine. Runs only from options.js (a normal extension page).
// Never from background.js: that's a module service worker where pdf.js's
// worker-spawning APIs are not available. Never from filler.js, which is a
// classic (non-module) content script and cannot use dynamic import().
//
// cmaps are not vendored: resumes are overwhelmingly simple Latin-script text,
// and the ~1.6MB cmaps directory exists to correctly decode embedded CJK
// (Chinese/Japanese/Korean) fonts. A resume using such a font may extract with
// a handful of incorrect characters — an accepted v1 limitation, not a crash.

const PDFJS_URL = chrome.runtime.getURL('src/vendor/pdfjs/pdf.min.mjs');
const WORKER_URL = chrome.runtime.getURL('src/vendor/pdfjs/pdf.worker.min.mjs');

let pdfjsLib = null;
async function loadPdfjs() {
  if (!pdfjsLib) {
    pdfjsLib = await import(PDFJS_URL);
    pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER_URL;
  }
  return pdfjsLib;
}

export async function extractPdfText(dataUrl, maxPages = 6, maxChars = 12000) {
  const lib = await loadPdfjs();
  const bytes = new Uint8Array(await (await fetch(dataUrl)).arrayBuffer());
  const pdf = await lib.getDocument({ data: bytes }).promise;

  const pageCount = Math.min(pdf.numPages, maxPages);
  let text = '';
  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map(item => item.str || '').join(' ') + '\n';
    if (text.length >= maxChars) break;
  }

  text = text.trim();
  if (!text) {
    throw new Error('No text found in this PDF — it may be a scanned image with no text layer.');
  }
  return text.slice(0, maxChars);
}
```

- [ ] **Step 4: Manually verify extraction against a real PDF**

This can't be automated without a browser and a real resume PDF, so verify by hand:

1. Load the unpacked extension and open the options page.
2. Attach any real PDF resume via the Resume file section (this stores it as `window.__resume.data`, unchanged existing behavior).
3. Open the options page's DevTools console and run:
   ```js
   const { extractPdfText } = await import('./pdf-extract.js');
   console.log(await extractPdfText(window.__resume.data));
   ```
4. Confirm the printed text visibly matches the resume's real content (name, past employer, etc).
5. If you have a scanned/image-only PDF available, repeat with it and confirm the call rejects with the "No text found" error instead of returning empty text.

- [ ] **Step 5: If the worker fails to load, apply this fallback**

Chrome should load `pdf.worker.min.mjs` from the options page with no manifest change, since both files share the `chrome-extension://<id>/` origin. If Step 4 throws a worker-loading error instead of the expected result, add this to `manifest.json` (after `"host_permissions"`, before the closing brace) and retry:

```json
"web_accessible_resources": [
  {
    "resources": ["src/vendor/pdfjs/pdf.worker.min.mjs"],
    "matches": ["<all_urls>"]
  }
]
```

Note: `manifest.json` already has a `web_accessible_resources` block for `resume.pdf`. If you need this fallback, merge the two `resources` arrays into the existing block rather than adding a second one.

- [ ] **Step 6: Commit**

```bash
git add src/vendor/pdfjs/pdf.min.mjs src/vendor/pdfjs/pdf.worker.min.mjs src/vendor/pdfjs/LICENSE src/pdf-extract.js
git commit -m "feat: vendor pdf.js and add local resume text extraction"
```

---

### Task 3: LLM answers can self-identify their source profile field

**Files:**
- Modify: `src/llm.js:57-206`

**Interfaces:**
- Consumes: nothing new.
- Produces: `answerUnmatched(...)` return items now optionally carry `sourceKey: string`. `parseAnswers` and `callOpenAiCompatible`/`callAnthropic` are exported (or, for the latter two, have new parameters) for reuse by Task 4.

- [ ] **Step 1: Write the failing tests**

`test/llm.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAnswers } from '../src/llm.js';

test('parseAnswers keeps sourceKey when the model includes it', () => {
  const text = '{"answers":[{"id":1,"value":"Acme Corp","sourceKey":"currentCompany"}]}';
  assert.deepEqual(parseAnswers(text), [{ id: 1, value: 'Acme Corp', sourceKey: 'currentCompany' }]);
});

test('parseAnswers omits sourceKey when the model leaves it out', () => {
  const text = '{"answers":[{"id":2,"value":"A short cover letter."}]}';
  assert.deepEqual(parseAnswers(text), [{ id: 2, value: 'A short cover letter.' }]);
});

test('parseAnswers ignores a non-string sourceKey rather than passing it through', () => {
  const text = '{"answers":[{"id":3,"value":"x","sourceKey":42}]}';
  assert.deepEqual(parseAnswers(text), [{ id: 3, value: 'x' }]);
});

test('parseAnswers still recovers JSON wrapped in prose/code fences', () => {
  const text = 'Here you go:\n```json\n{"answers":[{"id":4,"value":"y"}]}\n```';
  assert.deepEqual(parseAnswers(text), [{ id: 4, value: 'y' }]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test`
Expected: FAIL — `parseAnswers` is not exported from `src/llm.js` yet.

- [ ] **Step 3: Extend the answer schema**

`src/llm.js` lines 57-75 currently read:

```js
const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer', description: 'the field id given in the input' },
          value: { type: 'string', description: 'the exact text to put in the field' }
        },
        required: ['id', 'value'],
        additionalProperties: false
      }
    }
  },
  required: ['answers'],
  additionalProperties: false
};
```

Replace with:

```js
const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer', description: 'the field id given in the input' },
          value: { type: 'string', description: 'the exact text to put in the field' },
          sourceKey: {
            type: 'string',
            description: 'the profile JSON key this value was copied from verbatim, if any; omit if you composed or rewrote the text'
          }
        },
        required: ['id', 'value'],
        additionalProperties: false
      }
    }
  },
  required: ['answers'],
  additionalProperties: false
};
```

- [ ] **Step 4: Extend the system prompt**

In the `SYSTEM` constant (lines 77-94), insert a new bullet directly after the `"current"` value bullet and before the "Do not praise the company" bullet:

```
- If your value for a field is copied directly from a single profile field with no rewriting — a name, a number, a URL, a plain yes/no — also return that profile field's JSON key as sourceKey. Leave sourceKey out entirely for anything you composed, rewrote, or drew from more than one field (cover letters, summaries, "why us" answers).
```

And update the closing example at the end of `SYSTEM` from:

```
Reply with JSON only, shaped exactly as:
{"answers":[{"id":<integer>,"value":"<text>"}]}
Return only the fields you are answering.
```

to:

```
Reply with JSON only, shaped exactly as:
{"answers":[{"id":<integer>,"value":"<text>","sourceKey":"<optional profile key>"}]}
Return only the fields you are answering.
```

- [ ] **Step 5: Make `parseAnswers` pass sourceKey through, and export it**

Lines 114-127 currently read:

```js
function parseAnswers(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Model did not return JSON');
    parsed = JSON.parse(m[0]);
  }
  const list = Array.isArray(parsed) ? parsed : parsed.answers || [];
  return list.filter(a => Number.isInteger(Number(a.id)) && typeof a.value === 'string')
    .map(a => ({ id: Number(a.id), value: a.value }));
}
```

Replace with:

```js
export function parseAnswers(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Model did not return JSON');
    parsed = JSON.parse(m[0]);
  }
  const list = Array.isArray(parsed) ? parsed : parsed.answers || [];
  return list.filter(a => Number.isInteger(Number(a.id)) && typeof a.value === 'string')
    .map(a => ({
      id: Number(a.id),
      value: a.value,
      ...(typeof a.sourceKey === 'string' && a.sourceKey ? { sourceKey: a.sourceKey } : {})
    }));
}
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npm test`
Expected: PASS — 4 new tests, plus Task 1's 4 still passing.

- [ ] **Step 7: Make the two call functions reusable for a second prompt/schema (needed by Task 4)**

`callOpenAiCompatible` (lines 129-151) currently hardcodes `SYSTEM`. Replace the whole function with a version that takes the system prompt as a parameter:

```js
async function callOpenAiCompatible(cfg, settings, payload, system) {
  const res = await fetch(cfg.baseUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model || cfg.model,
      temperature: 0.3,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify(payload) }
      ]
    })
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  return { text, usage: { input: data.usage?.prompt_tokens || 0, output: data.usage?.completion_tokens || 0 } };
}
```

`callAnthropic` (lines 153-178) currently hardcodes `SYSTEM` and `ANSWER_SCHEMA`. Replace the whole function with a version that takes both as parameters:

```js
async function callAnthropic(cfg, settings, payload, system, schema) {
  const res = await fetch(cfg.baseUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': settings.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: settings.model || cfg.model,
      max_tokens: 8000,
      system,
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema }
      },
      messages: [{ role: 'user', content: JSON.stringify(payload) }]
    })
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  if (data.stop_reason === 'refusal') throw new Error('Request was declined by the API');
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return { text, usage: { input: data.usage?.input_tokens || 0, output: data.usage?.output_tokens || 0 } };
}
```

- [ ] **Step 8: Update `answerUnmatched` to pass the prompt/schema explicitly**

Lines 180-190 currently read:

```js
export async function answerUnmatched(open, profile, pageInfo, settings) {
  if (!settings.apiKey || !open?.length) return [];

  const preset = PROVIDERS[settings.provider] || PROVIDERS.groq;
  const cfg = { ...preset, baseUrl: settings.baseUrl || preset.baseUrl };
  if (!cfg.baseUrl) throw new Error('No endpoint configured for this provider');

  const payload = buildPayload(open, profile, pageInfo);
  const { text, usage } = cfg.api === 'anthropic'
    ? await callAnthropic(cfg, settings, payload)
    : await callOpenAiCompatible(cfg, settings, payload);
```

Replace the last two lines with:

```js
  const payload = buildPayload(open, profile, pageInfo);
  const { text, usage } = cfg.api === 'anthropic'
    ? await callAnthropic(cfg, settings, payload, SYSTEM, ANSWER_SCHEMA)
    : await callOpenAiCompatible(cfg, settings, payload, SYSTEM);
```

- [ ] **Step 9: Run the full test suite again**

Run: `npm test`
Expected: PASS — same 8 tests as Step 6 (this step only touched the two call functions and their one caller, no test-visible behavior changed).

- [ ] **Step 10: Manually verify end-to-end**

With Leftovers mode and a real API key configured, fill a form with a field the rule engine can't match but that maps directly to a plain profile value (e.g. a "Total years in industry" field with no matching rule, when `totalExperience` is set). Open the background service worker's console (`chrome://extensions` → Job Autofill → "service worker" link) and confirm the resolved `answers` array logged/returned includes a `sourceKey` for that field. A field that requires composed prose (e.g. "why do you want to work here") should NOT carry a `sourceKey`.

- [ ] **Step 11: Commit**

```bash
git add src/llm.js test/llm.test.mjs
git commit -m "feat: let LLM answers self-identify their source profile field"
```

---

### Task 4: Resume text → structured profile fields

**Files:**
- Modify: `src/llm.js` (add resume extraction, after `answerUnmatched`)
- Modify: `test/llm.test.mjs` (append)

**Interfaces:**
- Consumes: `RESUME_EXTRACTABLE_KEYS` (Task 1), `callOpenAiCompatible`/`callAnthropic` (Task 3).
- Produces: `extractResumeFields(resumeText: string, settings): Promise<{[key: string]: string}>` and `sanitizeResumeFields(rawFields): {[key: string]: string}`, both exported. Consumed by `background.js` in Task 7.

- [ ] **Step 1: Write the failing tests**

Append to `test/llm.test.mjs`:

```js
import { sanitizeResumeFields } from '../src/llm.js';

test('sanitizeResumeFields drops keys outside the allowed resume schema', () => {
  const out = sanitizeResumeFields({ email: 'a@b.com', gender: 'should never appear', coverLetter: 'nope', madeUpKey: 'x' });
  assert.deepEqual(out, { email: 'a@b.com' });
});

test('sanitizeResumeFields drops empty and non-string values', () => {
  const out = sanitizeResumeFields({ email: '  ', school: 42, city: 'Austin' });
  assert.deepEqual(out, { city: 'Austin' });
});

test('sanitizeResumeFields trims whitespace', () => {
  const out = sanitizeResumeFields({ firstName: '  Ada  ' });
  assert.deepEqual(out, { firstName: 'Ada' });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test`
Expected: FAIL — `sanitizeResumeFields` is not exported from `src/llm.js` yet.

- [ ] **Step 3: Import the allow-list**

At the top of `src/llm.js`, after the existing file-header comment (before `export const PROVIDERS`), add:

```js
import { RESUME_EXTRACTABLE_KEYS } from './profile-schema.js';
```

- [ ] **Step 4: Add the resume schema, prompt, and extraction function**

Append to the end of `src/llm.js` (after `answerUnmatched`'s closing brace):

```js
const RESUME_SCHEMA = {
  type: 'object',
  properties: {
    fields: {
      type: 'object',
      properties: Object.fromEntries(RESUME_EXTRACTABLE_KEYS.map(k => [k, { type: 'string' }])),
      additionalProperties: false
    }
  },
  required: ['fields'],
  additionalProperties: false
};

const RESUME_SYSTEM = `You read a candidate's resume text and extract the fields explicitly stated in it.

Rules:
- Extract only what the text plainly states. Never compute, estimate or infer — do not total years of experience from listed dates, do not guess a graduation year that is not written, do not infer a field of study from a job title.
- Return only fields you are confident about. Omit anything the resume does not clearly state.
- "stories" (if you use it) should be short, factual restatements of real bullet points from the resume — achievements, projects, numbers — never rewritten as marketing copy, never invented.
- Never write into any field not listed in the schema.

Reply with JSON only, shaped exactly as:
{"fields":{"<key>":"<value>", ...}}`;

export function sanitizeResumeFields(rawFields) {
  const out = {};
  for (const key of RESUME_EXTRACTABLE_KEYS) {
    const v = rawFields?.[key];
    if (typeof v === 'string' && v.trim()) out[key] = v.trim();
  }
  return out;
}

export async function extractResumeFields(resumeText, settings) {
  if (!settings.apiKey || !resumeText) return {};

  const preset = PROVIDERS[settings.provider] || PROVIDERS.groq;
  const cfg = { ...preset, baseUrl: settings.baseUrl || preset.baseUrl };
  if (!cfg.baseUrl) throw new Error('No endpoint configured for this provider');

  const payload = { resumeText: resumeText.slice(0, 12000) };
  const { text } = cfg.api === 'anthropic'
    ? await callAnthropic(cfg, settings, payload, RESUME_SYSTEM, RESUME_SCHEMA)
    : await callOpenAiCompatible(cfg, settings, payload, RESUME_SYSTEM);

  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  let parsed;
  try { parsed = JSON.parse(cleaned); } catch { parsed = {}; }
  return sanitizeResumeFields(parsed?.fields);
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test`
Expected: PASS — 3 new tests, plus all 8 from before.

- [ ] **Step 6: Manually verify against a real resume**

This step depends on Task 2's `extractPdfText` and Task 7's message handler, which don't exist yet — defer live end-to-end verification to Task 10's manual check. For now, verify `extractResumeFields` directly: in the background service worker's console, run (with a real API key already saved in settings):

```js
const { extractResumeFields } = await import('./llm.js');
const { settings } = await chrome.storage.local.get('settings');
console.log(await extractResumeFields('Ada Lovelace. Email: ada@example.com. B.S. Mathematics, University of London, 2010. Software Engineer at Analytical Engines Inc, 2015-present.', settings));
```

Confirm the result includes plausible values for `firstName`/`lastName` or `fullName`, `email`, `school`, `degree`, `currentCompany`, and confirm it never includes any `Voluntary disclosures` key even if you deliberately mention gender or age in the test text.

- [ ] **Step 7: Commit**

```bash
git add src/llm.js test/llm.test.mjs
git commit -m "feat: extract structured profile fields from resume text"
```

---

### Task 5: Custom rules can resolve to a live profile field

**Files:**
- Modify: `src/filler.js:142-156` (add helper), `src/filler.js:306-313` (use it)

**Interfaces:**
- Produces: `resolveCustomRule(rule, profile, vars): string` (internal to `filler.js`, not exported — classic script).

- [ ] **Step 1: Add the resolver**

After the existing `resolve()` function (`src/filler.js` lines 142-156), add:

```js
  function resolveCustomRule(rule, profile, vars) {
    if (rule.profileKey) return resolve(rule.profileKey, profile, vars);
    return (rule.value || '').replace(/\{\{\s*company\s*\}\}/gi, vars.company).replace(/\{\{\s*role\s*\}\}/gi, vars.role);
  }
```

- [ ] **Step 2: Use it in the fill loop**

`src/filler.js` lines 306-313 currently read:

```js
      let want;
      if (key.startsWith('__custom:')) {
        const m = key.slice(9);
        want = (profile.customRules || []).find(r => r.match === m)?.value;
        want = (want || '').replace(/\{\{\s*company\s*\}\}/gi, vars.company).replace(/\{\{\s*role\s*\}\}/gi, vars.role);
      } else {
        want = resolve(key, profile, vars);
      }
```

Replace with:

```js
      let want;
      if (key.startsWith('__custom:')) {
        const m = key.slice(9);
        const rule = (profile.customRules || []).find(r => r.match === m);
        want = rule ? resolveCustomRule(rule, profile, vars) : '';
      } else {
        want = resolve(key, profile, vars);
      }
```

- [ ] **Step 3: Manually verify literal rules still work exactly as before**

Load the extension, add a hand-typed rule on the options page (e.g. match: "referral", value: "A friend told me"), save, fill a fixture form with a matching field, confirm the literal value fills — unchanged from current behavior.

- [ ] **Step 4: Manually verify a linked rule resolves live**

In the options page DevTools console:

```js
const { profile } = await chrome.storage.local.get('profile');
profile.customRules = [...(profile.customRules || []), { match: 'total comp', profileKey: 'expectedCtc' }];
await chrome.storage.local.set({ profile });
```

Build or use a fixture page with an input labeled "Total Comp" (something the built-in `RULES` list in `filler.js` won't match). Fill it and confirm the field receives the current `profile.expectedCtc` value. Then change `expectedCtc` on the options page, save, reload the fixture, fill again, and confirm the field now shows the *new* value — proving the link is live, not a frozen copy.

- [ ] **Step 5: Commit**

```bash
git add src/filler.js
git commit -m "feat: custom rules can resolve to a live profile field"
```

---

### Task 6: Inline badges — teach an unmatched field, confirm a model match

**Files:**
- Modify: `src/filler.js` (add near the end, before the final `window.__jobAutofill*` exports at lines 437-440)

**Interfaces:**
- Consumes: `setter`, `fire`, `mark`, `contextFor`, `norm` (existing `filler.js` internals).
- Produces: `window.__jobAutofillAnnotate(profile, unresolvedIds: number[], confirmable: Array<{id, profileKey, label}>): void`. Sends `chrome.runtime.sendMessage({ type: 'LEARN_RULE', match, value?, profileKey?, site })`. Consumed by `background.js` in Task 8 (calls it) and Task 7 (receives its messages).

- [ ] **Step 1: Add the badge overlay, popovers, and annotate function**

Insert this block into `src/filler.js` directly before the closing `window.__jobAutofillRun = ...` lines (currently lines 437-440):

```js
  let badgeHost = null;

  function clearBadges() {
    document.getElementById('__job-autofill-badges')?.remove();
    badgeHost = null;
  }

  function badgeShadow() {
    if (badgeHost) return badgeHost;
    const host = document.createElement('div');
    host.id = '__job-autofill-badges';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;';
    const sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `
      <style>
        .badge{position:absolute;pointer-events:auto;width:20px;height:20px;border-radius:50%;
          border:1.5px solid #10201f;cursor:pointer;font:12px/18px system-ui,sans-serif;text-align:center;
          box-shadow:0 2px 6px rgba(0,0,0,.25)}
        .badge.unknown{background:#f2c14e;color:#3a2a05}
        .badge.confirm{background:#0e9f8f;color:#e6f0ef}
        .pop{position:absolute;pointer-events:auto;font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
          background:#10201f;color:#e6f0ef;border:1px solid #1f3a38;border-radius:10px;padding:11px 13px;
          box-shadow:0 8px 28px rgba(0,0,0,.28);width:250px}
        .pop .lbl{font-size:12px;color:#8fa8a5;margin-bottom:7px}
        .pop input{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:6px;border:1px solid #2b514e;
          background:#0d1a19;color:#e6f0ef;font:inherit;margin-bottom:8px}
        .pop .row{display:flex;gap:7px}
        .pop button{font:inherit;font-size:12px;background:#1d3634;color:#bfe6e1;border:1px solid #2b514e;
          border-radius:6px;padding:6px 9px;cursor:pointer;flex:1}
        .pop button.pri{background:#0e9f8f;color:#06201e;border-color:#0e9f8f;font-weight:600}
        .pop button:hover{filter:brightness(1.12)}
      </style>`;
    document.documentElement.appendChild(host);
    badgeHost = host;
    return host;
  }

  function placeBadgeButton(sh, el, kind) {
    const r = el.getBoundingClientRect();
    const btn = document.createElement('button');
    btn.className = 'badge ' + kind;
    btn.textContent = kind === 'confirm' ? '✓' : '+';
    btn.style.left = (r.right + 4) + 'px';
    btn.style.top = (r.top - 2) + 'px';
    sh.appendChild(btn);
    return btn;
  }

  // Known v1 limitation: badges are positioned once, at annotate time, and do
  // not reposition on scroll/resize — same "good enough, temporary" precedent
  // as the existing outline/toast UI.

  function findProfileKeyForValue(text, profile) {
    const t = norm(text);
    if (!t) return null;
    for (const [key, v] of Object.entries(profile)) {
      if (key === 'customRules' || key === 'resumeData' || typeof v !== 'string' || !v) continue;
      if (norm(v) === t) return key;
    }
    return null;
  }

  function sendLearn(rule) {
    return chrome.runtime.sendMessage({ type: 'LEARN_RULE', ...rule, site: location.hostname }).catch(() => {});
  }

  function openTeachPopover(sh, btn, el, ctx, profile) {
    document.getElementById('__jaf-pop')?.remove();
    const pop = document.createElement('div');
    pop.id = '__jaf-pop';
    pop.className = 'pop';
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(8, r.left - 220) + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
    pop.innerHTML = `
      <div class="lbl">${ctx.slice(0, 90).replace(/</g, '&lt;')}</div>
      <input type="text" placeholder="answer with…">
      <div class="row">
        <button class="once">Just this once</button>
        <button class="pri remember">Fill + remember</button>
      </div>`;
    sh.appendChild(pop);
    const input = pop.querySelector('input');
    input.focus();

    const write = value => { setter(el, value); fire(el); mark(el, true); };

    pop.querySelector('.once').onclick = () => {
      const v = input.value.trim();
      if (v) write(v);
      pop.remove();
    };
    pop.querySelector('.remember').onclick = () => {
      const v = input.value.trim();
      if (!v) return;
      write(v);
      const linkedKey = findProfileKeyForValue(v, profile);
      sendLearn(linkedKey ? { match: ctx.slice(0, 160), profileKey: linkedKey } : { match: ctx.slice(0, 160), value: v });
      btn.remove();
      pop.remove();
    };
  }

  function openConfirmPopover(sh, btn, label, ctx, profileKey) {
    document.getElementById('__jaf-pop')?.remove();
    const pop = document.createElement('div');
    pop.id = '__jaf-pop';
    pop.className = 'pop';
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(8, r.left - 220) + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
    pop.innerHTML = `
      <div class="lbl">Always fill this with your ${label}?</div>
      <div class="row">
        <button class="no">No</button>
        <button class="pri yes">Yes</button>
      </div>`;
    sh.appendChild(pop);
    pop.querySelector('.no').onclick = () => pop.remove();
    pop.querySelector('.yes').onclick = () => {
      sendLearn({ match: ctx.slice(0, 160), profileKey });
      btn.remove();
      pop.remove();
    };
  }

  function annotate(profile, unresolved, confirmable) {
    clearBadges();
    if (!unresolved.length && !confirmable.length) return;
    const host = badgeShadow();
    const sh = host.shadowRoot;

    for (const id of unresolved) {
      const el = document.querySelector(`[data-jaf-id="${CSS.escape(String(id))}"]`);
      if (!el) continue;
      const ctx = contextFor(el);
      const btn = placeBadgeButton(sh, el, 'unknown');
      btn.title = 'Teach this field';
      btn.onclick = () => openTeachPopover(sh, btn, el, ctx, profile);
    }

    for (const c of confirmable) {
      const el = document.querySelector(`[data-jaf-id="${CSS.escape(String(c.id))}"]`);
      if (!el) continue;
      const ctx = contextFor(el);
      const btn = placeBadgeButton(sh, el, 'confirm');
      btn.title = `Always use ${c.label}?`;
      btn.onclick = () => openConfirmPopover(sh, btn, c.label, ctx, c.profileKey);
    }
  }

```

- [ ] **Step 2: Expose the annotate entry point**

The existing exports at the end of the file (lines 437-440) read:

```js
  window.__jobAutofillRun = (profile, settings, idBase) => run(profile || {}, settings || {}, idBase || 0);
  window.__jobAutofillApply = answers => applyAnswers(answers);
  window.__jobAutofillUndo = () => undo();
})();
```

Add one more line before the closing `})();`:

```js
  window.__jobAutofillRun = (profile, settings, idBase) => run(profile || {}, settings || {}, idBase || 0);
  window.__jobAutofillApply = answers => applyAnswers(answers);
  window.__jobAutofillUndo = () => undo();
  window.__jobAutofillAnnotate = (profile, unresolved, confirmable) =>
    annotate(profile || {}, unresolved || [], confirmable || []);
})();
```

- [ ] **Step 3: Manually verify the "teach me" flow end-to-end**

This can be driven directly without Task 8's background wiring by calling the exposed function straight from the page console, since `data-jaf-id` is set by `describe()` during any `run()`:

1. Load the extension, open any fixture page with 1-2 fields the built-in rules can't match, and fill it (`Alt+Shift+F`) so those fields get `data-jaf-id` attributes and are pushed to `open`.
2. In the page's own DevTools console (not the background worker's):
   ```js
   const { profile } = await chrome.storage.local.get('profile');
   window.__jobAutofillAnnotate(profile, [<the field's data-jaf-id value>], []);
   ```
3. Confirm a small amber "+" badge appears next to the field.
4. Click it, type an answer, click **Fill + remember**. Confirm the field fills and the badge disappears.
5. Reload the fixture page, fill again, and confirm the field now fills automatically with no LLM/badge involved — proving the rule was saved and the rule engine now matches it directly. (This requires Task 7's `LEARN_RULE` handler to exist — if testing Task 6 before Task 7 is implemented, `sendLearn` will silently fail via its `.catch`; verify the badge/popover UI mechanics now and re-run this specific check after Task 7.)
6. Repeat but click **Just this once** instead — confirm the field fills but a reload+refill leaves it unmatched again (no rule was saved).

- [ ] **Step 4: Manually verify the confirm-badge flow**

```js
window.__jobAutofillAnnotate(profile, [], [{ id: <a data-jaf-id value>, profileKey: 'expectedCtc', label: 'Expected CTC' }]);
```

Confirm a teal "✓" badge appears; clicking it shows "Always fill this with your Expected CTC?"; clicking **Yes** sends the `LEARN_RULE` message (verify via the background worker's console logging or, after Task 7 exists, by checking `chrome.storage.local.get('profile')` for the new `profileKey`-linked rule).

- [ ] **Step 5: Commit**

```bash
git add src/filler.js
git commit -m "feat: inline badges to teach unmatched fields and confirm model matches"
```

---

### Task 7: Background message handlers for learning and resume extraction

**Files:**
- Modify: `src/background.js:1-3` (imports), `src/background.js:115-124` (message listener)

**Interfaces:**
- Consumes: `extractResumeFields` (Task 4), `getAll()` (existing).
- Produces: handles `{ type: 'LEARN_RULE', match, value?, profileKey?, site }` and `{ type: 'EXTRACT_RESUME', text, settings? }` runtime messages. Consumed by `filler.js` (Task 6) and `options.js` (Task 10) respectively.

- [ ] **Step 1: Import the new LLM function**

`src/background.js` line 3 currently reads:

```js
import { answerUnmatched } from './llm.js';
```

Replace with:

```js
import { answerUnmatched, extractResumeFields } from './llm.js';
```

- [ ] **Step 2: Add the two handler functions**

Add these two functions after `undo()` (currently ending at line 90), before the `chrome.runtime.onInstalled` block:

```js
async function learnRule({ match, value, profileKey, site }) {
  if (!match || (!value && !profileKey)) return { error: 'Nothing to learn' };
  const { profile } = await getAll();
  const rules = [...(profile.customRules || [])];
  const rule = { match, learned: true, site: site || '' };
  if (profileKey) rule.profileKey = profileKey; else rule.value = value;
  rules.push(rule);
  await chrome.storage.local.set({ profile: { ...profile, customRules: rules } });
  return { customRules: rules };
}

async function extractResume(text, overrideSettings) {
  const { settings } = await getAll();
  const s = { ...settings, ...(overrideSettings || {}) };
  if (!s.apiKey) return { error: 'Add an API key in options before extracting from a resume.' };
  const fields = await extractResumeFields(text, s);
  return { fields };
}
```

- [ ] **Step 3: Wire them into the message listener**

`src/background.js` lines 115-124 currently read:

```js
chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg?.type === 'FILL_TAB') {
    fill(msg.tabId).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (msg?.type === 'UNDO_TAB') {
    undo(msg.tabId).then(sendResponse).catch(() => sendResponse({ restored: 0 }));
    return true;
  }
});
```

Replace with:

```js
chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg?.type === 'FILL_TAB') {
    fill(msg.tabId).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (msg?.type === 'UNDO_TAB') {
    undo(msg.tabId).then(sendResponse).catch(() => sendResponse({ restored: 0 }));
    return true;
  }
  if (msg?.type === 'LEARN_RULE') {
    learnRule(msg).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (msg?.type === 'EXTRACT_RESUME') {
    extractResume(msg.text, msg.settings).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
});
```

- [ ] **Step 4: Manually verify both handlers**

From any extension page's console (e.g. options.html), run:

```js
await chrome.runtime.sendMessage({ type: 'LEARN_RULE', match: 'test phrase', value: 'test value', site: 'example.com' });
```

Confirm the response echoes `customRules` including the new entry with `learned: true`, and confirm `chrome.storage.local.get('profile')` shows it persisted.

With a real API key saved in settings, run:

```js
await chrome.runtime.sendMessage({ type: 'EXTRACT_RESUME', text: 'Ada Lovelace, ada@example.com, B.S. Mathematics from University of London, 2010.' });
```

Confirm a `{ fields: {...} }` response with plausible values and no error.

- [ ] **Step 5: Re-run Task 6 Step 3's deferred check**

Now that `LEARN_RULE` is live, redo Task 6 Step 3's badge flow end-to-end on a real fixture page and confirm the taught rule actually persists and is reused on the next fill.

- [ ] **Step 6: Commit**

```bash
git add src/background.js
git commit -m "feat: add LEARN_RULE and EXTRACT_RESUME message handlers"
```

---

### Task 8: Wire badge annotation into the fill orchestration

**Files:**
- Modify: `src/background.js:1-3` (imports), `src/background.js:24-82` (`fill()`)

**Interfaces:**
- Consumes: `FIELD_LABELS` (Task 1), `window.__jobAutofillAnnotate` (Task 6), the `sourceKey`-carrying `answers` from `answerUnmatched` (Task 3).
- Produces: `fill()`'s return shape is unchanged — this task only adds a side effect (badge injection), so `popup.js` needs no changes.

- [ ] **Step 1: Import `FIELD_LABELS`**

`src/background.js` line 1 currently reads:

```js
import { SEED } from './seed.js';
```

Replace with:

```js
import { SEED } from './seed.js';
import { FIELD_LABELS } from './profile-schema.js';
```

(This is a separate line from the Task 7 edit to line 3 — both edits land in the same import block, at different lines.)

- [ ] **Step 2: Extend `fill()` to compute and broadcast the annotate step**

`src/background.js`'s `fill()` function (lines 24-82) currently ends with:

```js
  if (settings.useLlm && settings.apiKey && agg.open.length) {
    try {
      const answers = await answerUnmatched(agg.open.slice(0, 30), profile, agg, settings);
      if (answers?.length) {
        const applied = await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          args: [answers],
          func: a => (window.__jobAutofillApply ? window.__jobAutofillApply(a).filled : 0)
        });
        agg.llmFilled = applied.reduce((n, f) => n + (f.result || 0), 0);
      }
    } catch (e) {
      agg.llmError = e.message;
    }
  }
  return agg;
}
```

Replace this whole block with:

```js
  let answers = [];
  if (settings.useLlm && settings.apiKey && agg.open.length) {
    try {
      answers = await answerUnmatched(agg.open.slice(0, 30), profile, agg, settings);
      if (answers?.length) {
        const applied = await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          args: [answers],
          func: a => (window.__jobAutofillApply ? window.__jobAutofillApply(a).filled : 0)
        });
        agg.llmFilled = applied.reduce((n, f) => n + (f.result || 0), 0);
      }
    } catch (e) {
      agg.llmError = e.message;
      answers = [];
    }
  }

  const answeredIds = new Set(answers.map(a => a.id));
  const unresolvedIds = agg.open.filter(f => !f.current && !answeredIds.has(f.id)).map(f => f.id);
  const confirmable = answers
    .filter(a => a.sourceKey)
    .map(a => ({ id: a.id, profileKey: a.sourceKey, label: FIELD_LABELS[a.sourceKey] || a.sourceKey }));

  if (unresolvedIds.length || confirmable.length) {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      args: [profile, unresolvedIds, confirmable],
      func: (p, u, c) => (window.__jobAutofillAnnotate ? window.__jobAutofillAnnotate(p, u, c) : null)
    }).catch(() => {});
  }

  return agg;
}
```

Note what `f.current` means here: `filler.js` only sets `current` on an `open` entry when that field was already rule-filled and is being re-checked because `llmScope === 'everything'` (see `filler.js` line 343). A field with `current` set already has a value — it must never get an "unknown" teach badge even if the LLM didn't touch it.

- [ ] **Step 3: Manually verify no regression to existing fill behavior**

Load a real ATS form (or a rich fixture) with Model fallback set to **Never**. Fill it and confirm the toast, popup summary, and undo behavior are all identical to before this task — this mode has no `answers`, so `unresolvedIds` should just be every genuinely-unmatched field's id and badges should appear on all of them, nothing else changes.

- [ ] **Step 4: Manually verify with Leftovers mode on**

Fill the same form with Leftovers mode and a real key configured. Confirm: fields the LLM successfully answered with a `sourceKey` get a confirm badge; fields the LLM left blank (no material in the profile) get a teach badge; fields the LLM answered with composed prose (no `sourceKey`) get no badge at all.

- [ ] **Step 5: Commit**

```bash
git add src/background.js
git commit -m "feat: broadcast field-annotation badges after a fill"
```

---

### Task 9: Options page — "Learned automatically" rule group

**Files:**
- Modify: `src/options.html:18-27` (CSS), `src/options.html:46-51` (markup)
- Modify: `src/options.js:1-3` (imports), `src/options.js:104-136` (`load()`), `src/options.js:138-165` (`save()`), `src/options.js:199-216` (import handler)

**Interfaces:**
- Consumes: `FIELD_LABELS` (Task 1), rules with `learned: true` created by Task 7's `learnRule`.

- [ ] **Step 1: Add CSS for the learned-rule rows**

`src/options.html` — after the existing `.toggle label { margin: 0; font-size: 13px; color: var(--ink); }` line (line 27) and before the closing `</style>` tag, add:

```css
  .learned-row {
    display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center;
    padding: 8px 10px; border: 1px solid var(--line); border-radius: 7px; margin-bottom: 6px; font-size: 13px;
  }
  .learned-row .q { color: var(--muted); }
  .learned-row .pill {
    font-size: 11.5px; background: var(--card); border: 1px solid var(--accent); color: var(--accent);
    border-radius: 20px; padding: 2px 9px; white-space: nowrap;
  }
  .learned-row .site { font-size: 11px; color: var(--faint); white-space: nowrap; }
```

- [ ] **Step 2: Add the markup**

`src/options.html` lines 46-51 currently read:

```html
<section>
  <h2>Your own answers</h2>
  <p class="hint" style="margin-bottom:10px">Left side: words that appear in the question. Right side: what to type. Use <code>{{company}}</code> and <code>{{role}}</code> and they get swapped in per page.</p>
  <div id="rules"></div>
  <button id="addRule">Add answer</button>
</section>
```

Replace with:

```html
<section>
  <h2>Your own answers</h2>
  <p class="hint" style="margin-bottom:10px">Left side: words that appear in the question. Right side: what to type. Use <code>{{company}}</code> and <code>{{role}}</code> and they get swapped in per page.</p>
  <div id="rules"></div>
  <button id="addRule">Add answer</button>

  <h2 style="margin-top:22px">Learned automatically</h2>
  <p class="hint" style="margin-bottom:10px">Captured while filling real forms — from the "+" badge on an unrecognised field, or a one-click "always use this" confirmation. Delete any you don't want.</p>
  <div id="learnedRules"></div>
  <p class="hint" id="learnedEmpty">None yet.</p>
</section>
```

- [ ] **Step 3: Import `FIELD_LABELS`**

`src/options.js` line 3 (added in Task 1) currently reads:

```js
import { SECTIONS } from './profile-schema.js';
```

Replace with:

```js
import { SECTIONS, FIELD_LABELS } from './profile-schema.js';
```

- [ ] **Step 4: Add the learned-rules render function and state**

Add this near the top of `src/options.js`, after the `const els = {};` line (line 45):

```js
let learnedRules = [];

function renderLearnedRules() {
  const host = $('learnedRules');
  host.innerHTML = '';
  $('learnedEmpty').style.display = learnedRules.some(Boolean) ? 'none' : '';
  learnedRules.forEach((r, i) => {
    if (!r) return;
    const row = document.createElement('div');
    row.className = 'learned-row';
    const valueBit = r.profileKey
      ? `<span class="pill">linked to ${FIELD_LABELS[r.profileKey] || r.profileKey}</span>`
      : `<span class="pill" style="border-color:var(--line);color:var(--muted)">${(r.value || '').slice(0, 40)}</span>`;
    row.innerHTML = `
      <span class="q">${(r.match || '').slice(0, 70)}</span>
      ${valueBit}
      <span class="site">${r.site || ''} <button class="del" title="remove">✕</button></span>`;
    row.querySelector('.del').onclick = () => {
      learnedRules[i] = null;
      row.remove();
      if (!learnedRules.some(Boolean)) $('learnedEmpty').style.display = '';
    };
    host.appendChild(row);
  });
}
```

- [ ] **Step 5: Split hand-typed rules from learned rules on load**

`src/options.js` line 116-117 (inside `load()`) currently reads:

```js
  const rules = seeded.customRules?.length ? seeded.customRules : [{ match: '', value: '' }];
  rules.forEach(r => $('rules').appendChild(ruleRow(r)));
```

Replace with:

```js
  const handRules = (seeded.customRules || []).filter(r => !r.learned);
  const rules = handRules.length ? handRules : [{ match: '', value: '' }];
  rules.forEach(r => $('rules').appendChild(ruleRow(r)));

  learnedRules = (seeded.customRules || []).filter(r => r.learned);
  renderLearnedRules();
```

- [ ] **Step 6: Include surviving learned rules when saving**

`src/options.js` lines 144-146 (inside `save()`) currently read:

```js
  profile.customRules = [...document.querySelectorAll('.rule')]
    .map(r => ({ match: r.querySelector('.m').value.trim(), value: r.querySelector('.v').value.trim() }))
    .filter(r => r.match && r.value);
```

Replace with:

```js
  const handTyped = [...document.querySelectorAll('.rule')]
    .map(r => ({ match: r.querySelector('.m').value.trim(), value: r.querySelector('.v').value.trim() }))
    .filter(r => r.match && r.value);
  profile.customRules = [...handTyped, ...learnedRules.filter(Boolean)];
```

- [ ] **Step 7: Fix the JSON import handler to split rules the same way**

`src/options.js` lines 206-209 (inside the `$('importFile')` change handler) currently read:

```js
      $('rules').innerHTML = '';
      (data.customRules || []).forEach(r => $('rules').appendChild(ruleRow(r)));
      save();
```

Replace with:

```js
      $('rules').innerHTML = '';
      const handRules = (data.customRules || []).filter(r => !r.learned);
      (handRules.length ? handRules : [{ match: '', value: '' }]).forEach(r => $('rules').appendChild(ruleRow(r)));
      learnedRules = (data.customRules || []).filter(r => r.learned);
      renderLearnedRules();
      save();
```

- [ ] **Step 8: Manually verify**

In the options page DevTools console, seed a mix of rule types:

```js
const { profile } = await chrome.storage.local.get('profile');
profile.customRules = [
  { match: 'ctc', profileKey: 'expectedCtc', learned: true, site: 'test.com' },
  { match: 'referral', value: 'A friend', learned: false }
];
await chrome.storage.local.set({ profile });
```

Reload the options page. Confirm:
- "Your own answers" shows only the `referral` rule, editable as before.
- "Learned automatically" shows the `ctc` rule as a read-only row with a "linked to Expected CTC" pill and "test.com" site hint.
- Deleting the learned row, then pressing **Save profile**, then reloading — confirms it's gone and the hand-typed rule is untouched.
- **Export JSON** then **Import JSON** on the exported file reconstructs both groups correctly.

- [ ] **Step 9: Commit**

```bash
git add src/options.html src/options.js
git commit -m "feat: show learned rules separately from hand-typed ones in options"
```

---

### Task 10: Options page — "Extract from resume" panel

**Files:**
- Modify: `src/options.html:18-27` (CSS), `src/options.html:37-44` (markup, after Resume file section)
- Modify: `src/options.js:1-3` (imports), `src/options.js:104-136` (`load()`), `src/options.js:167-181` (resume file change handler)

**Interfaces:**
- Consumes: `extractPdfText` (Task 2), `EXTRACT_RESUME` message (Task 7), `FIELD_LABELS` (Task 1), `PROVIDERS` (existing import).

- [ ] **Step 1: Add CSS for the review checklist**

`src/options.html` — append, in the same `<style>` block as Task 9's Step 1 CSS:

```css
  .extract-row {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 7px 10px; border: 1px solid var(--line); border-radius: 7px; margin-bottom: 6px; font-size: 13px;
  }
  .extract-row .k { color: var(--muted); font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; }
  .extract-row .v { flex: 1; margin: 0 10px; }
```

- [ ] **Step 2: Add the panel markup**

`src/options.html` lines 37-44 currently read:

```html
<section>
  <h2>Resume file</h2>
  <div class="file">
    <input type="file" id="resume" accept=".pdf,.doc,.docx" style="font-size:13px">
    <span class="badge" id="resumeName">none saved</span>
  </div>
  <p class="hint">Stored in the browser and attached to file upload inputs automatically. Some sites (Workday especially) still want you to pick it by hand.</p>
</section>
```

Add a new section directly after it (before the "Your own answers" section):

```html
<section>
  <h2>Extract from resume</h2>
  <p class="hint" id="extractHint" style="margin-bottom:10px"></p>
  <button id="extractBtn">Extract details with AI</button>
  <div id="extractStatus" class="hint" style="margin-top:8px"></div>
  <div id="extractReview" style="margin-top:10px"></div>
</section>
```

- [ ] **Step 3: Import `extractPdfText`**

`src/options.js` line 3 (as left by Task 9) currently reads:

```js
import { SECTIONS, FIELD_LABELS } from './profile-schema.js';
```

Add a line after it:

```js
import { SECTIONS, FIELD_LABELS } from './profile-schema.js';
import { extractPdfText } from './pdf-extract.js';
```

- [ ] **Step 4: Add the gate-hint and click handler**

Add this near the bottom of `src/options.js`, directly before the final `buildForm(); load();` lines:

```js
function extractGateHint() {
  if (!window.__resume?.data) return 'Attach a resume above first.';
  if (!/\.pdf$/i.test(window.__resume.name || '')) return 'Extraction only reads PDF resumes — this one is not a PDF.';
  if (!$('apiKey').value.trim()) return 'Add an API key below first.';
  return `Sends your resume's text (not the file) to ${PROVIDERS[$('provider').value]?.label || 'your provider'} to read into the fields below.`;
}

function syncExtractGate() {
  const hint = extractGateHint();
  $('extractHint').textContent = hint;
  $('extractBtn').disabled = hint.startsWith('Attach') || hint.startsWith('Extraction') || hint.startsWith('Add an API key');
}

$('extractBtn').addEventListener('click', async () => {
  $('extractBtn').disabled = true;
  $('extractStatus').textContent = 'Reading your resume…';
  $('extractReview').innerHTML = '';
  let proposed = [];
  try {
    const text = await extractPdfText(window.__resume.data);
    $('extractStatus').textContent = 'Asking the model to read it…';
    const settings = {
      provider: $('provider').value,
      model: $('model').value.trim(),
      baseUrl: $('baseUrl').value.trim(),
      apiKey: $('apiKey').value.trim()
    };
    const res = await chrome.runtime.sendMessage({ type: 'EXTRACT_RESUME', text, settings });
    if (res?.error) throw new Error(res.error);
    proposed = Object.entries(res.fields || {}).filter(([key]) => !els[key]?.().value.trim());
    if (!proposed.length) {
      $('extractStatus').textContent = 'Nothing new to fill — every field it found is already filled in.';
      return;
    }
    $('extractStatus').textContent = `Found ${proposed.length} field${proposed.length === 1 ? '' : 's'}. Review before applying:`;
    const host = $('extractReview');
    proposed.forEach(([key, value]) => {
      const row = document.createElement('div');
      row.className = 'extract-row';
      row.innerHTML = `
        <input type="checkbox" checked data-key="${key}">
        <span class="k">${FIELD_LABELS[key] || key}</span>
        <span class="v">${value.slice(0, 140).replace(/</g, '&lt;')}</span>`;
      host.appendChild(row);
    });
    const applyBar = document.createElement('div');
    applyBar.style.cssText = 'display:flex;gap:8px;margin-top:8px';
    applyBar.innerHTML = `<button class="primary" id="applyExtract">Apply checked fields</button><button id="cancelExtract">Cancel</button>`;
    host.appendChild(applyBar);
    $('applyExtract').onclick = () => {
      host.querySelectorAll('input[type=checkbox]:checked').forEach(cb => {
        const key = cb.dataset.key;
        const value = proposed.find(([k]) => k === key)?.[1];
        if (els[key] && value !== undefined) els[key]().value = value;
      });
      $('extractStatus').textContent = 'Applied — press Save profile to keep it.';
      host.innerHTML = '';
    };
    $('cancelExtract').onclick = () => { host.innerHTML = ''; $('extractStatus').textContent = ''; };
  } catch (e) {
    $('extractStatus').textContent = 'Could not extract: ' + e.message;
  } finally {
    syncExtractGate();
  }
});

$('provider').addEventListener('change', syncExtractGate);
$('apiKey').addEventListener('input', syncExtractGate);
```

- [ ] **Step 5: Keep the gate in sync when a resume is attached and when the page loads**

`src/options.js` lines 167-181 (the `$('resume')` change handler) currently read:

```js
$('resume').addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    alert('That file is over 4 MB. Chrome storage will reject it — please attach a smaller PDF.');
    e.target.value = '';
    return;
  }
  const fr = new FileReader();
  fr.onload = () => {
    window.__resume = { name: file.name, data: fr.result };
    $('resumeName').textContent = file.name;
  };
  fr.readAsDataURL(file);
});
```

Replace the `fr.onload` body with:

```js
  fr.onload = () => {
    window.__resume = { name: file.name, data: fr.result };
    $('resumeName').textContent = file.name;
    syncExtractGate();
  };
```

And at the very end of `load()` (`src/options.js`, right after the existing `syncProviderHints();` call that closes the function), add one more line:

```js
  syncProviderHints();
  syncExtractGate();
}
```

- [ ] **Step 6: Manually verify the full flow**

1. With no resume attached and no API key set, confirm the hint reads "Attach a resume above first." and the button is disabled.
2. Attach a `.docx` file (allowed by the existing file input's `accept`), confirm the hint switches to the PDF-only message and stays disabled.
3. Attach a real PDF resume with known content (name, email, phone, a past employer, a school) and set a real API key. Confirm the hint becomes the "Sends your resume's text…" disclosure and the button enables.
4. Click **Extract details with AI**. Confirm the status text progresses ("Reading your resume…" → "Asking the model to read it…" → the found-count message).
5. Confirm the review checklist shows only fields that are **currently empty** in the form — pre-fill one of the extracted fields by hand before extracting, and confirm that field is excluded from the proposal.
6. Uncheck one proposed field, click **Apply checked fields**, confirm only the checked ones land in the form inputs.
7. Reload the options page **without** pressing Save profile — confirm the applied values are gone (proving nothing was written to storage). Repeat and this time press **Save profile** before reloading — confirm they persisted.

- [ ] **Step 7: Commit**

```bash
git add src/options.html src/options.js
git commit -m "feat: extract profile fields from an uploaded resume"
```

---

### Task 11: Privacy policy amendment and store-package script update

**Files:**
- Modify: `PRIVACY.md`
- Modify: `package.sh`

**Interfaces:** none (documentation and packaging only).

- [ ] **Step 1: Amend the network-transmission section**

In `PRIVACY.md`, under the heading `## What the extension sends over the network`, find the paragraph that begins "Your data is then subject to the privacy policy of whichever provider you chose." and the sentence after it ("You can turn the feature off at any time..."). Insert a new paragraph directly after that section (before the next `##` heading, `## What the extension reads from web pages`):

```markdown
If you use the separate **Extract from resume** button on the options page, the text extracted from your resume — not the PDF file itself — is sent to your selected provider for that one request. This is a distinct, explicit action. It does not happen automatically, and it is not part of filling out a form.
```

- [ ] **Step 2: Amend the stored-data list**

In `PRIVACY.md`, under `## What the extension stores`, find the bullet list item "Any custom question-and-answer pairs you create". Add a new bullet directly after it:

```markdown
- Custom question-and-answer pairs you create, including ones captured automatically while filling a form (via the inline "teach me" badge, or a one-click "always use this" confirmation) — these may record the website where they were learned, shown only to you on the options page
```

- [ ] **Step 3: Update `package.sh` to include the new files**

`package.sh` currently has:

```bash
rm -rf dist/pkg "$OUT"
mkdir -p dist/pkg/src dist/pkg/icons

cp manifest.json dist/pkg/
cp icons/16.png icons/48.png icons/128.png dist/pkg/icons/
cp src/background.js src/filler.js src/llm.js src/options.js src/popup.js \
   src/seed.js src/secrets.js src/options.html src/popup.html src/ui.css dist/pkg/src/
```

Replace with:

```bash
rm -rf dist/pkg "$OUT"
mkdir -p dist/pkg/src/vendor/pdfjs dist/pkg/icons

cp manifest.json dist/pkg/
cp icons/16.png icons/48.png icons/128.png dist/pkg/icons/
cp src/background.js src/filler.js src/llm.js src/options.js src/popup.js \
   src/seed.js src/secrets.js src/options.html src/popup.html src/ui.css \
   src/profile-schema.js src/pdf-extract.js dist/pkg/src/
cp src/vendor/pdfjs/pdf.min.mjs src/vendor/pdfjs/pdf.worker.min.mjs src/vendor/pdfjs/LICENSE dist/pkg/src/vendor/pdfjs/
```

- [ ] **Step 4: Verify the package still builds cleanly**

Run: `./package.sh`
Expected: succeeds, and the final `unzip -l` listing includes `src/profile-schema.js`, `src/pdf-extract.js`, `src/vendor/pdfjs/pdf.min.mjs`, `src/vendor/pdfjs/pdf.worker.min.mjs`, and `src/vendor/pdfjs/LICENSE` alongside the existing files.

- [ ] **Step 5: Commit**

```bash
git add PRIVACY.md package.sh
git commit -m "docs: disclose resume-text extraction and update store package script"
```

---

## After this plan lands

Two things outside this plan's scope, worth doing before the next store submission:
- `dist/job-autofill-1.0.0.zip` was built before these features existed — rebuild it with `./package.sh`.
- `STORE-LISTING.md`'s description doesn't mention resume extraction or field learning yet; consider whether the listing copy should be refreshed to describe them.
