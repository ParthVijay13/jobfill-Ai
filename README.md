# Job Autofill

A Chrome extension that fills job application forms from a profile you write once.
Two layers: deterministic rules first, then an optional model for the questions no rule can predict.
It never submits anything.

## Setup (5 minutes, one time)

1. Unzip this folder somewhere permanent — Chrome loads it from disk, so deleting the folder uninstalls it.
2. `chrome://extensions` -> turn on **Developer mode** (top right) -> **Load unpacked** -> pick this folder.
3. Click the extension -> **Edit profile** -> fill in your details. The page autosaves as you type
   (700ms after you stop) — the bar at the bottom shows *unsaved* / *saving…* / *saved*. The
   **Save profile** button is still there if you want to save immediately, and <kbd>⌘</kbd>/<kbd>Ctrl</kbd><kbd>S</kbd> does the same.
4. Optional: attach your resume PDF on that same page, so file-upload fields get it automatically.
   (You can also drop a `resume.pdf` in this folder as the default.)
5. Optional: for the model layer, get a free API key — Groq's is the quickest
   (<https://console.groq.com/keys>) — and paste it into the options page.

## Use

On any application form: click the extension → **Fill this form**, or press the keyboard shortcut —
<kbd>⌘</kbd><kbd>⇧</kbd><kbd>F</kbd> on macOS, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> on Windows and Linux.
The popup always shows the shortcut Chrome actually has bound, and links you to `chrome://extensions/shortcuts`
if another extension got there first.

- Violet outline — filled from your record by a rule
- Amber outline — written by the model, **read it before submitting**
- Dashed grey — recognised the question but could not answer it; left for you
- Violet **+** marker — a field it could not answer. Click it to answer once, or to keep the answer:
  a field the rules already understand (notice period, expected CTC, LinkedIn) is saved straight into
  your record for every future form; a question only this site asks is saved as an answer for this
  site. <kbd>Esc</kbd> clears every marker.
- **Undo the fill** in the popup or the slip restores everything it touched

**Checkboxes:** consent, terms, certification, privacy and "send me updates / alerts" boxes are
always left for you to tick — the extension never touches them. A yes/no checkbox that is actually a
question (*"I am willing to relocate"*, *"I do not require sponsorship"*) is filled from your record
like any other yes/no answer, and a multi-pick checkbox group (skills, pronouns, languages) gets every
box that matches ticked.

After a fill, the popup lists what happened: **Filled**, **Left for you**, and — when the model ran —
**Written by the model**. Click any row in those lists and the page scrolls to and focuses that field.
The popup also remembers the last fill's summary per tab, so reopening it on the same page (without
navigating away) shows the same result rather than starting blank.

If a form asks for a cover letter and you have not written one into your record, the model step
drafts it from what your record actually holds and leaves `[square-bracket placeholders]` for the
company-specific lines, so you swap those per application instead of rewriting the letter.

It also handles the fields that are not plain text boxes:

- **Dates** — write your date of birth however you like (`15/03/1998`, `15 March 1998`, `1998-03-15`)
  and it is converted to whatever a `date`, `month` or `datetime-local` input demands, or to a text
  field whose placeholder is itself a date format (`MM/DD/YYYY`, `DD-MM-YYYY`). Split date-of-birth or
  start-date fields — separate month/day/year boxes or selects — are found and filled part by part.
  A date it cannot parse is left alone rather than silently blanked.
- **Skills and tag inputs** — "Type to Add Skills" style widgets get each skill added one at a time,
  through the widget's own dropdown or its Enter key. Multi-select lists get every match ticked.
  While it types, the form is held shut, so a stray Enter can never submit your application.
- **ARIA radio groups and yes/no button pairs** — the Ashby-style widgets built from `role="radio"`
  or a pair of `aria-pressed` buttons instead of real `<input type="radio">` are matched and clicked
  the same as a native radio group.
- **Button and `role="combobox"` dropdowns** — Workday, MUI, Headless UI and Radix all build a
  "select" out of a button that opens a floating listbox rather than a native `<select>`. It opens
  the widget, reads the options that appear, picks the best match, clicks it, and closes anything it
  opened without a match rather than leaving it stuck open.
- **Rich-text / contenteditable editors** — cover letter and "why us" boxes built as a
  `contenteditable` div (instead of a `<textarea>`) get the same text a plain box would.
- **Shadow DOM** — forms rendered inside an open shadow root are found and filled like any other
  field.
- **Phone country-code dropdowns** — answered from the `+` prefix on the phone number in your
  record, e.g. `+91 98765 43210` answers a country-code picker with India / +91 without you adding
  a separate field for it.
- **Experience and notice-period brackets** — a dropdown offering "2-4 years" or "1 month" is solved
  from the number in your record even when none of its words match the option text.
- **Degree families** — `B.Tech` in your record matches an option that only says "Bachelor's Degree",
  and the same goes for Master's, Doctorate, Associate, high school and diploma-level options.
- **Country and state aliases** — `USA` matches "United States", `California` matches an option that
  only offers `CA`, and the same for Canadian provinces.
- **"Decline to answer" options** — a "Prefer not to say" / "Decline to self-identify" style option
  is recognised as neither Yes nor No, so it is never mistaken for a "No".
- **Resumes** — a file field that already holds a resume is left as it is; it never attaches a second copy.

## How matching works

`src/filler.js` reads each field's `<label>`, `aria-label`, `<legend>`, placeholder, `name`, `id`,
and the nearest text in its container, normalises all of it, and runs an ordered rule list —
so it works on Greenhouse/Lever-style markup that has no real labels. It writes values through the
native property setter and fires `input`/`change`, which is what React and Vue forms need to notice.
Selects and radio groups are matched by scoring option text, so "Yes, happy to relocate" still wins for `Yes`.

Anything unmatched is handed to the model with its label, kind and options.

## The model layer (optional)

Options page → **When should the model step in?**

| Mode | What happens |
|---|---|
| Never | Rules only. The extension makes no network calls, ever. |
| Leftovers | Only unmatched fields go to the model. One request per fill. *(default)* |
| Everything | Rule-filled fields go too, with their values, so the model can correct a bad match. |

Providers with a free tier are preconfigured — Groq, OpenRouter, Gemini, Cerebras — plus Claude and any
OpenAI-compatible endpoint. Put the key in the options page, or drop it in `src/secrets.js` and the
extension plants it on install. **`src/secrets.js` must exist** — it is a static import, and the file is
gitignored, so after cloning run `cp src/secrets.example.js src/secrets.js` before loading the extension.

Note for anyone editing `background.js`: it is a module service worker, where dynamic `import()` throws.
Add imports statically at the top.

**On honesty:** the model is instructed never to narrate a project, incident or metric that is not in
your profile. Ask it "describe your hardest bug" with nothing to draw on and it returns the field blank
rather than inventing one. Fill in **Detailed experience the model may quote from** and it will use
that instead — your real material, in your words.

## Your own answers

The **Your own answers** section beats every built-in rule. Left box: words that appear in the question.
Right box: what to type. `{{company}}` and `{{role}}` are substituted from the page.

## When it fills nothing

The popup now says why rather than just reporting zero. The three real causes:

- **Record is empty** — open the options page and add at least your name, email and phone.
- **The form is in an iframe** — normal for SmartRecruiters, Greenhouse and Workday embeds. The filler
  is injected into every frame, so this is handled; the company name you see may come from the wrapper page.
- **The form is behind an Apply button** — open it first, then fill.

The bottom line of the popup always shows `fields seen · frames checked · profile entries`. The popup
itself also shows, at a glance: whether a record is saved, whether a resume is attached, whether the
model layer is on, and whether the keyboard shortcut is bound — plus the **Overwrite** toggle, which
now lives in the popup rather than only in options.

## What it will not do

Passwords, payments, submitting forms, and Chrome's own pages (`chrome://`, the Web Store) are off limits.
Consent, terms, certification and marketing-opt-in checkboxes are always left for you to tick.
Workday's custom widgets often still need manual work — it is the one ATS that fights back.

## Files

```
manifest.json          MV3 manifest, permissions
src/filler.js          injected into the page: matching rules + fill engine + undo
src/background.js      service worker: injects the filler, runs the model step
src/llm.js             provider presets and the two API shapes
src/options.js         profile editor
src/popup.js           toolbar popup
src/report.js          pure helpers shared by the popup: diagnosing an empty result, summarising a fill
src/profile-schema.js  the single source of truth for profile field keys, labels and grouping
src/pdf-extract.js     reads text out of an attached PDF resume for the model to parse into fields
src/shortcut.js        formats the keyboard shortcut Chrome actually has bound, for the popup to show
```
