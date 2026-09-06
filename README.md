# Job Autofill

A Chrome extension that fills job application forms from a profile you write once.
Two layers: deterministic rules first, then an optional model for the questions no rule can predict.
It never submits anything.

## Setup (5 minutes, one time)

1. Unzip this folder somewhere permanent — Chrome loads it from disk, so deleting the folder uninstalls it.
2. `chrome://extensions` -> turn on **Developer mode** (top right) -> **Load unpacked** -> pick this folder.
3. Click the extension -> **Edit profile** -> fill in your details -> **Save profile**.
   Nothing is filled until you save at least once.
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

If a form asks for a cover letter and you have not written one into your record, the model step
drafts it from what your record actually holds and leaves `[square-bracket placeholders]` for the
company-specific lines, so you swap those per application instead of rewriting the letter.

It also handles the fields that are not plain text boxes:

- **Dates** — write your date of birth however you like (`15/03/1998`, `15 March 1998`, `1998-03-15`)
  and it is converted to whatever a `date`, `month` or `datetime-local` input demands. A date it
  cannot parse is left alone rather than silently blanked.
- **Skills and tag inputs** — "Type to Add Skills" style widgets get each skill added one at a time,
  through the widget's own dropdown or its Enter key. Multi-select lists get every match ticked.
  While it types, the form is held shut, so a stray Enter can never submit your application.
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

- **Profile is empty** — the options page does not save until you press *Save profile*.
- **The form is in an iframe** — normal for SmartRecruiters, Greenhouse and Workday embeds. The filler
  is injected into every frame, so this is handled; the company name you see may come from the wrapper page.
- **The form is behind an Apply button** — open it first, then fill.

The bottom line of the popup always shows `fields seen · frames checked · profile entries`.

## What it will not do

Passwords, payments, submitting forms, and Chrome's own pages (`chrome://`, the Web Store) are off limits.
Workday's custom widgets often still need manual work — it is the one ATS that fights back.

## Files

```
manifest.json      MV3 manifest, permissions
src/filler.js      injected into the page: matching rules + fill engine + undo
src/background.js  service worker: injects the filler, runs the model step
src/llm.js         provider presets and the two API shapes
src/options.js     profile editor
src/popup.js       toolbar popup
```
