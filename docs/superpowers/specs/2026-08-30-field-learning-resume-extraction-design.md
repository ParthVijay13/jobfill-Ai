# Field learning + resume extraction — design

**Date:** 2026-08-30
**Status:** approved for planning

## Goal

Job Autofill today has two ways of knowing what to type: a fixed regex rule
list, and an optional LLM call on whatever the rules miss. Neither one gets
better after you use it. This spec adds three connected pieces so the
extension improves with use:

- **A — inline teaching.** A field nothing recognizes gets a small badge you
  click to answer it, once, right there. The answer is remembered.
- **B — self-confirming matches.** When the LLM leftover pass drafts an
  answer straight from one profile field, you get a single click to make
  that match permanent — so the next visit needs no LLM call at all.
- **C — resume extraction.** Upload a resume, extract its text locally,
  send the text (never the file) to your configured LLM provider, and
  review a proposed set of profile fields before anything is saved.

## Non-goals (explicitly out of scope for this spec)

- No embedding-based or cross-site generalized matching. Learned rules stay
  pure substring, exactly like today's "Your own answers" — same mental
  model, same predictability.
- No OCR for scanned/image-only resumes. Extraction requires a text layer;
  a clear error is shown otherwise.
- No editing of an auto-captured rule's captured phrase after the fact —
  delete/unlink only. Re-teaching a field creates a fresh rule.
- No repositioning of inline badges on scroll/resize in v1 — documented
  known limitation, same "good enough, temporary" precedent as the
  existing outline/toast UI.
- Resume extraction never touches **Voluntary disclosures** (gender, race,
  Hispanic/Latino, veteran, disability, date of birth) or `coverLetter`.
  Resumes don't carry protected-class data, and a per-application cover
  letter shouldn't be templated from a generic document.
- No new test framework. This repo has no existing test suite; a
  browser-extension DOM feature like this is validated by manual QA
  against real ATS pages, matching how the project is validated today.

## Data model

One additive change to the existing `profile.customRules` array. Current
shape:

```js
{ match: string, value: string }
```

New shape — `value` and `profileKey` are mutually exclusive, one of the two
is always present:

```js
{
  match: string,        // substring to find in a field's normalized context
  value?: string,        // literal answer (hand-authored or freely typed rules)
  profileKey?: string,   // if set, resolve profile[profileKey] live instead
  learned?: boolean,     // true if captured via a badge (A) or a confirm click (B)
  site?: string          // hostname where it was learned; display metadata only,
                          // never used for matching — matching stays global,
                          // exactly like every rule today
}
```

A `profileKey`-linked rule always reflects the current profile value. If you
update your expected salary in options, every site that learned "CTC" means
`expectedCtc` picks up the new number on the next fill, with no re-teaching.

No new storage bucket. Learned rules live in the same array as hand-typed
ones, so there is exactly one array to load, save, export and import — the
existing Export/Import JSON buttons cover learned rules for free.

## Piece A — inline teaching

**Where it appears.** `filler.js` already outlines an unmatched field with a
dashed amber border. After the full fill sequence finishes (rules, then the
optional LLM pass — see the ordering note under Piece B), any field still
empty gets a small badge anchored to it.

**Rendering.** One shared overlay, not one shadow root per field: a single
`#__job-autofill-badges` host is appended to `documentElement` with one
internal shadow root, and each badge is an absolutely-positioned button
inside it, placed from the field's `getBoundingClientRect()` at the moment
annotation runs. This mirrors the existing toast's shadow-DOM isolation
technique, just as one shared layer instead of many.

**Interaction.** Click → a small popover (same shadow layer) shows the
field's captured label text, a text input, and two actions:

- **Fill + remember** — writes the value into the field via the existing
  `setter`/`fire` helpers, then sends `LEARN_RULE` (see Piece A/B messaging
  below) with `value` set.
- **Just this once** — writes the value, no rule saved.

**The free "should this be linked instead?" check.** Before saving a
literal rule, compare the typed text against the user's current profile
values (plain string equality/near-match — no LLM call, since this is
comparing the user's own new input against their own existing data, not a
semantic guess). A close match offers "This looks like your Expected CTC —
link it instead of storing a copy?" as a one-click alternative to saving a
literal. No match, or the field is empty in the profile: save as a literal
rule as today.

## Piece B — self-confirming LLM matches

**No new API call.** The existing Leftovers-mode request (`llm.js`,
`answerUnmatched`) already receives the full profile as context and is
instructed to draw only from it. It's extended, not duplicated:

- `ANSWER_SCHEMA` gains an optional `sourceKey` string per answer.
- The system prompt gains one instruction: when an answer is copied
  directly from a single profile field with no rewriting — a name, a
  number, a URL, a yes/no — return that field's profile key as
  `sourceKey`. Omit it for anything composed, rewritten, or drawn from
  multiple fields (cover letters, summaries, "why us" answers keep working
  exactly as they do today, with no `sourceKey`).

**Rejected alternative:** a dedicated "classify this field" call run
before the draft call. Rejected because it doubles latency and cost for
information the draft call already implicitly has.

**Rejected alternative:** client-side fuzzy string matching against the
profile's human-readable labels, no LLM. Rejected because it can't
recognize that "CTC" and "compensation" mean the same thing without a
synonym table, which underdelivers on the semantic matching this feature
exists to provide.

**Where it appears.** A field the LLM filled *with* a `sourceKey` gets a
second kind of badge — visually distinct from Piece A's dashed/unknown
badge (a checkmark, on the existing solid-amber outline) — that opens a
one-line confirm popover: *"Always fill [Field label] with your Expected
CTC?"* with Yes/No. Yes sends `LEARN_RULE` with `profileKey` set and
`match` taken from the same captured context excerpt already computed for
that field during the original scan.

**Ordering constraint this creates.** Annotation (badge placement) must run
*after* the LLM pass completes and its answers are applied, not immediately
after the rule-engine pass — otherwise Piece B has no `sourceKey` data yet
and a field that the LLM was about to fill would incorrectly get an "I have
no idea" badge instead of a "confirm this" badge. See Background
orchestration below.

## Piece C — resume extraction

**Text extraction, not file transmission.** Vendoring Mozilla's **pdf.js**
(`src/vendor/pdfjs/pdf.min.mjs` + `pdf.worker.min.mjs`) — a static drop-in,
no bundler needed, consistent with this project's existing no-bundler
constraint. A new module, `src/pdf-extract.js`, exposes:

```js
export async function extractPdfText(dataUrl, maxPages = 6)
```

It decodes the resume's stored data URL, runs pdf.js against the first
`maxPages` pages, concatenates extracted text, and caps the result (roughly
12,000 characters) to keep the downstream prompt bounded. This runs in
`options.js` — a normal extension page context, not the service worker, so
dynamic `import()` is safe here (unlike `background.js`, which this
project's README already flags as unable to use it).

If pdf.js finds no text layer (a scanned, image-only PDF), extraction stops
with a clear message rather than sending empty text onward.

**Structuring the text.** A new function in `llm.js`,
`extractResumeFields(resumeText, settings)`, with its own system prompt and
schema — deliberately excluding Voluntary disclosures and `coverLetter` at
the schema level, not just by instruction, so the model has no field to put
a guess into even if it tried. The prompt carries the same honesty rule as
the rest of this codebase: extract only what's explicitly stated, never
compute or infer (no totaling years of experience, no guessing a
graduation year from context), omit anything not confident about.

`stories` (the free-text box the essay-writing feature draws on) is a
permitted target — resume bullet points are exactly the kind of real
material that box exists for. `coverLetter` is not, since it's inherently
per-application.

To keep all network calls centralized in `background.js` (matching how
`answerUnmatched` is already called only from there, never from
`options.js` or `filler.js` directly), extraction is invoked via a new
`EXTRACT_RESUME` runtime message: `options.js` sends the extracted text,
`background.js` calls `extractResumeFields`, and returns the structured
result.

**Review before anything saves.** The extraction panel diffs the result
against the *currently loaded, in-memory* profile form — proposing only
fields that are presently empty (per the approved default: never overwrite
something you've already typed). Each proposed field renders as a
pre-checked checkbox with its label and proposed value. **Apply** merges
checked values into the options page's own form inputs — not directly into
storage. This deliberately reuses the existing "nothing is saved until you
press Save profile" gate rather than inventing a second, parallel save
path.

**Required disclosure.** The extraction button's caption states plainly:
*"Sends your resume's text (not the file) to \<selected provider\> to read
into the fields below."* This is a distinct, explicit, user-initiated
action — never triggered automatically, never part of a form fill.

## Messaging summary (new/changed)

| Message | From → To | Payload | Purpose |
|---|---|---|---|
| `LEARN_RULE` | content script → background | `{ match, value? , profileKey?, site }` | Append a rule to `profile.customRules` with `learned: true`, save, respond with the updated list |
| `EXTRACT_RESUME` | options page → background | `{ text }` | Call `extractResumeFields`, return the structured result |

`fill()`'s existing orchestration in `background.js` gains one step at the
end: after the LLM pass is applied, compute which field ids are still
empty (→ Piece A badges) versus which were filled with a `sourceKey` (→
Piece B badges), and broadcast a new exposed content-script function,
`window.__jobAutofillAnnotate(unresolvedIds, confirmable)`, across all
frames — the same `{ allFrames: true }` broadcast pattern already used for
`__jobAutofillApply`, where a frame with no matching `data-jaf-id` elements
silently no-ops.

## Options page changes

- **"Your own answers"** gains a second, visually distinct group beneath
  the existing hand-authored rows: **"Learned automatically."** Sourced
  from the same `customRules` array, filtered on `learned === true`. Each
  row is read-only (no inline text editing — re-teach via the badge
  instead), shows a "linked to Expected CTC" pill for `profileKey` rules or
  a value preview for literal ones, a muted "learned on greenhouse.io"
  origin hint from `site`, and the existing `.del` delete control.
- **New "Extract from resume" panel**, near the existing Resume file
  section: button (disabled with a hint if no API key is configured or no
  resume is attached) → inline progress state → review checklist → Apply
  merges into the form / Cancel discards.

## Privacy policy amendment

`PRIVACY.md`'s "What the extension sends over the network" section gets a
new paragraph carving this out explicitly as separate from the fill-time
model feature:

> If you use the separate "Extract from resume" button on the options
> page, the text extracted from your resume — not the PDF file itself — is
> sent to your selected provider for that one request. This is a distinct,
> explicit action. It does not happen automatically, and it is not part of
> filling out a form.

"What the extension stores" gets one added line noting that learned custom
rules may carry the site where they were learned, for display purposes
only.

## Manifest / packaging note

Loading pdf.js's worker file from `options.html` (a `chrome-extension://`
origin page) should not require a `web_accessible_resources` entry, since
that declaration is for resources requested by content scripts running on
other origins, not resources an extension page loads from itself. This
needs confirming during implementation; if the worker fails to load,
add `src/vendor/pdfjs/pdf.worker.min.mjs` to `web_accessible_resources`
as a fallback.

## File-level change list

| File | Change |
|---|---|
| `src/filler.js` | Resolve `customRules` entries with `profileKey` by live profile lookup; add badge overlay + popover rendering; expose `window.__jobAutofillAnnotate` |
| `src/background.js` | Restructure `fill()` to compute and broadcast the annotate step after the LLM pass; add `LEARN_RULE` and `EXTRACT_RESUME` handlers |
| `src/llm.js` | Extend `ANSWER_SCHEMA` and `SYSTEM` with `sourceKey`; add `extractResumeFields`, `RESUME_SCHEMA`, `RESUME_SYSTEM` |
| `src/pdf-extract.js` | New — `extractPdfText(dataUrl, maxPages)` |
| `src/vendor/pdfjs/` | New — vendored pdf.js build |
| `src/options.js` / `options.html` | "Learned automatically" rule group; "Extract from resume" panel and review flow |
| `PRIVACY.md` | Amend network-transmission section; amend stored-data list |
| `manifest.json` | Possibly add `pdf.worker.min.mjs` to `web_accessible_resources` (see note above) |

## Testing approach

No existing automated test suite in this repo; this follows the project's
existing validation approach (manual QA against real forms). Test matrix
for the implementation plan to cover:

- A Greenhouse-style form with 2–3 genuinely unmatched fields, teaching one
  via badge, confirming it fires as a free rule-engine match on reload.
- A field where Leftovers-mode LLM drafts a straight profile-field answer,
  confirming the "Always use this" badge appears and creates a working
  `profileKey` rule.
- A field where the LLM composes prose (cover letter), confirming no
  confirm-badge appears (no `sourceKey`).
- Resume PDF with a normal text layer → full extraction → review screen →
  Apply → fields land in the form, not yet saved until "Save profile."
- Resume PDF with no text layer (scanned) → clear failure message, no
  silent empty-text request sent.
- Export/Import JSON round-trips learned rules correctly.
