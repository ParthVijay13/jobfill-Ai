# How to use Job Autofill

A Chrome extension that fills job application forms from a profile you write once.
You open the application, press one key, read what it wrote, and submit yourself.

**It never clicks Submit.** Every fill is yours to check first.

---

## 1. What it actually does

| | |
|---|---|
| Fills | Text fields, dropdowns (native, and button/`role=combobox` widgets), radio buttons (native and ARIA), yes/no button pairs, checkbox groups, contenteditable rich-text boxes, textareas, split date fields, and resume file uploads |
| Skips on purpose | Passwords, payment fields, **consent / "I agree" boxes** (terms, certification, privacy, "send me updates or alerts" — always yours to tick), and Chrome's own pages |
| Leaves alone | Any field that already has a value, unless you turn on *Overwrite* |
| Never does | Submit, click Next, or create accounts |

**On checkboxes specifically:** a checkbox that is a question about you — "I am willing to relocate",
"I do not require sponsorship", a skills or pronouns checkbox group — is filled from your record like
any other yes/no answer or multi-pick group. A checkbox that asks you to agree to something — terms,
privacy, certification, a "send me updates" opt-in — is always left for you to tick by hand, and the
extension never clicks one of those on your behalf.

It works in two layers:

1. **Rules** — a matcher reads each field's label, `aria-label`, legend, placeholder, `name`, `id` and the nearest text around it, then maps it to a profile entry. This is deterministic and free, and it is what handles Greenhouse / Lever / Ashby markup that has no real `<label>` tags. It also finds fields inside open shadow-DOM roots, ARIA radio groups and yes/no button pairs (the Ashby-style controls with no native `<input type=radio>`), button-driven dropdowns built as `role="combobox"` (Workday, MUI, Headless UI, Radix), and rich-text `contenteditable` editors.
2. **The model (optional)** — anything the rules could not match gets handed to an LLM with your profile. Off by default. Turn it on only if you want the essay questions attempted.

---

## 2. One-time setup (about 5 minutes)

### Step 1 — put the folder somewhere permanent

Chrome loads an unpacked extension **from disk every time it starts**. If you delete or move this folder, the extension breaks. Put it somewhere you won't clean up — `~/Documents/job-autofill`, not `~/Downloads`.

### Step 2 — create `src/secrets.js`

**Do this before loading the extension, or nothing will work at all.** `src/background.js` imports this file statically, and a missing import kills the whole service worker — silently.

```bash
cp src/secrets.example.js src/secrets.js
```

Leave it empty. It's just a place to pre-plant an API key if you want one later.

### Step 3 — load it into Chrome

1. Go to `chrome://extensions`
2. Turn on **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select this folder (the one containing `manifest.json`)

Pin it to the toolbar so it's one click away — puzzle-piece icon → pin.

If you see an error under the extension card, it is almost always the missing `secrets.js` from Step 2.

### Step 4 — fill in your profile

Click the extension → **Edit profile**. Or right-click the icon → Options.

Fill in what applies. Every box you leave blank is a field the extension will skip on real forms and report back to you as "nothing saved for…".

| Section | What goes in it |
|---|---|
| **Basics** | First / middle / last / full / preferred name, email, phone |
| **Links** | LinkedIn, GitHub, portfolio, X |
| **Location** | Address, address line 2 (apt / suite), city, state, PIN/ZIP, country, citizenship / nationality |
| **Work** | Current company & title, skills, years of experience, notice period, current & expected CTC, earliest start date, languages spoken, willing to travel, and Yes/No answers: willing to relocate, authorised to work, needs sponsorship, currently employed, 18 or older, worked here before, relatives at this company, open to remote work |
| **Education** | College, degree, branch, graduation year, CGPA |
| **Writing** | Short summary, cover letter, **detailed experience**, how you heard about us |
| **Voluntary disclosures** | Gender, pronouns, race, Hispanic/Latino, veteran, disability, date of birth — the EEO block most US forms ask for. Leave blank to answer those by hand. |

A few of these are worked out for you rather than typed twice:

- **18 or older** — leave it blank and it is worked out from your date of birth the moment a form asks.
- **Signature boxes** ("type your name to sign", "electronic signature") — filled with your full name.
- **"Today's date" boxes** (date signed, date of submission) — filled with today's date, in whatever format the field wants.
- **Phone country-code dropdowns** — answered from the `+` prefix on your phone number, so write it as `+91 98765 43210` and both the phone field and a separate country-code picker are covered.

> **The one that matters most:** *Full name*, *email* and *phone*. If your record has none of a name,
> email or phone, the popup's status dot turns amber and says "no record yet", and most forms will
> fill almost nothing.

### Step 5 — let it save (or press **Save profile**)

The record page autosaves: 700ms after you stop typing, it writes to the browser on its own. The bar
at the bottom of the page shows *unsaved* while a save is pending, *saving…* while it's in flight, and
*saved* once it lands. <kbd>⌘</kbd>/<kbd>Ctrl</kbd><kbd>S</kbd> saves immediately, and the **Save
profile** button is still there if you'd rather trigger it yourself.

There's also a completeness meter above the form: "n of m entries filled" with a thin progress bar,
and a line telling you what's still missing among the essentials — e.g. "Still missing: phone, resume".

### Step 6 — attach your resume

Same options page, **Resume file** section. Pick your PDF (or .doc/.docx).

- Must be **under 4 MB** — Chrome's storage rejects anything bigger and you'll get an alert.
- It's stored inside the browser and attached to file-upload inputs automatically.
- Alternative: drop a file literally named `resume.pdf` into this folder. That becomes the fallback for any install.
- It's saved automatically once attached, same as everything else on the page.

---

## 3. Filling an actual application

1. Open the job's application form. If it's behind an **Apply** button, click that first and wait for the form to appear.
2. Press <kbd>⌘</kbd><kbd>⇧</kbd><kbd>F</kbd> (macOS) or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>
   (Windows, Linux), or click the extension → **Fill this form**. The popup prints whichever shortcut
   Chrome actually gave it — if another extension had already claimed it, the popup says so and links
   you to `chrome://extensions/shortcuts` to pick your own.
3. Read what it wrote.
4. Tick the consent checkboxes yourself (it never touches those), fix anything wrong, and submit.

### Reading the colours

For a couple of seconds after a fill, every field it touched is outlined:

| Outline | Meaning | What to do |
|---|---|---|
| **Solid violet** | Filled by a rule, straight from your record | Spot-check |
| *(no outline)* | Left untouched — a value it could not honestly supply | Look for a violet **+** |
| **Solid amber** | Written by the model | **Read every one of these before submitting** |
| **Dashed grey** | Recognised the question but couldn't answer it — usually a dropdown with no honest option | Fill by hand |

A slip appears bottom-right with the tally and an **Undo the fill** button. It clears itself after
about nine seconds, unless there are markers on the page — then it stays as their legend until you
press **Hide markers** or <kbd>Esc</kbd>.

### Cover letters

Write one into your record and it is used verbatim, every time. Leave it blank and — if the model
step is on — the model drafts one from what your record does hold: your title, summary, stories,
employer and school, addressed to the company and role it read off the page.

It never invents a reason for wanting *this* job. Anything it cannot know becomes a short
placeholder in square brackets, at most two per letter:

> What draws me here specifically is [the one thing about their product that got your attention].

The popup says so when a draft contains placeholders. Swap them before you submit; the rest of the
letter is reusable. If the model step is off, the field gets a violet marker instead so it is never
silently left blank.

### The violet + markers

Any field it could not answer gets a small violet **+** beside it. That covers both cases:

- **A field the rules understand but your record is empty for** — notice period, expected CTC, your
  LinkedIn. The popover offers **Save to your record**, and from then on every form gets it.
- **A question only this site asks** — "Which conference did we meet at?". The popover offers
  **Fill and remember**, saved as an answer for this site and listed under *Learned* on the record page.

Either way **Just this once** fills the field and saves nothing.

Markers only appear on a form it actually worked on — one it filled something in, or one that asked
for enough different things to be an application rather than a page of job filters. They never appear
on a site search box, a newsletter signup, or anything in the page header or footer. They follow their
field as you scroll and vanish when it does. At most 24 at a time.

### Dates

Write dates in your record however you naturally would — `15/03/1998`, `15 March 1998`, `March 15, 1998`
or `1998-03-15`. When a form uses a real date picker, the value is converted to the format that picker
demands (`date`, `month` and `datetime-local` are all handled). A plain text field whose placeholder is
itself a date format — `MM/DD/YYYY`, `DD-MM-YYYY` — is also filled correctly, in that exact format. A
form that splits the date into separate month / day / year boxes (or selects) is filled part by part.
Where the day and month are both plausible, day-first is assumed. Anything it cannot parse is left
alone rather than written and silently blanked by the browser.

**Two boxes fill themselves from other things you've already written:** a *signature* box ("type your
name to sign", "electronic signature") gets your full name, and a *today's date* box (date signed, date
of submission) gets today's date. And if you leave **18 or older** blank in your record, it's worked
out for you from your date of birth the moment a form asks.

### Dropdowns, brackets and aliases

Beyond a plain `<select>`, this now handles the dropdowns built out of a button that opens a floating
list — the pattern Workday, MUI, Headless UI and Radix all use instead of a native `<select>`. It
opens the widget, reads whatever options appear, picks the closest match, clicks it, and closes
anything it opened without a match rather than leaving it stuck open.

Matching options is smarter than an exact-text match:

- **Experience and notice-period brackets** — "2-4 years" or "1 month" is solved from the plain number
  in your record even when none of the option's words match.
- **Degree families** — write `B.Tech` in your record and it still matches an option that only says
  "Bachelor's Degree"; the same works for Master's, Doctorate, Associate, high school and diploma.
- **Country and state aliases** — `USA` matches "United States", `California` matches an option that
  only offers `CA`, and the same goes for Canadian provinces.
- **Phone country-code dropdowns** — answered from the `+` prefix on your phone number, so
  `+91 98765 43210` in your record answers a country-code picker with India / +91 on its own.
- **"Decline to answer" options** — a "Prefer not to say" style option is recognised as neither Yes
  nor No, so a Yes/No question is never accidentally answered "No" when you'd rather not say.

### ARIA radios, yes/no buttons and rich-text boxes

Some sites (Ashby in particular) build a "radio group" or a yes/no pair out of `role="radio"` or a pair
of buttons with `aria-pressed`, with no real `<input type="radio">` underneath. Those are found and
clicked the same as a native radio group. Likewise, a cover-letter or "why us" box built as a
rich-text/`contenteditable` editor instead of a plain `<textarea>` gets the same text a plain box would.
Forms rendered inside an open shadow-DOM root are found and filled too.

### Skills and other tag fields

Put your skills in the record as one comma-separated list. On a "Type to Add Skills" widget each one is
added separately — picked from the widget's own dropdown where there is one, committed with Enter where
there is not — and a multi-select list gets every match ticked. A plain text box just gets the whole list.

Committing a tag means pressing Enter, and Enter inside a form normally submits it, so the form is held
shut for as long as the extension is typing. It still never submits anything for you.

### Resumes

If the upload field already holds a file, it is left alone — no second copy is attached. Turn on
**Replace answers that are already filled in** — the toggle now lives right in the popup, under the
**Fill this form** button — if you want it swapped for the one in your record.

### Reading the popup

Before you even press fill, the popup's header shows three status chips: **record** (whether one is
saved, and whose), **resume** (attached or not), **model** (on with which provider, or off), and
**shortcut** (the keys Chrome actually has bound, or "not set" with a link to fix it). The **Overwrite**
toggle lives here too, right under the **Fill this form** button.

After a fill, the popup tells you:

- A tally: how many came **from your record**, how many were **written by the model**, how many are
  **left for you**. The three counts are coloured to match the outlines on the page.
- Two expandable lists — **Filled** and **Left for you** (and **Written by the model** when it ran) —
  and every row in them is clickable: click one and the page scrolls to and focuses that exact field,
  so you don't have to hunt for it. A row for a field that's no longer on the page (a later wizard step
  moved past it) says so instead of doing nothing.
- `Nothing saved for: notice period, expected ctc` — gaps this form exposed in your record. Go add
  them; the next form gets them free.
- A closing line: how many fields it scanned, across how many frames, and how many entries your
  record holds

The popup also remembers the last fill's result for each tab. Reopen it on the same page — without
navigating away — and you'll see that same summary again, marked with how long ago it ran, rather than
a blank popup.

### Undo

**Undo the fill**, in the popup or on the slip. Be aware of what it can and cannot restore:

- ✅ Restores text fields, textareas, dropdowns (including button/`role=combobox` widgets), radio
  buttons (native and ARIA), yes/no and multi-pick checkboxes, and contenteditable boxes — whether a
  rule or the model filled them
- ❌ Does **not** detach an uploaded resume, or remove tags already added to a skills field
- ❌ Never touches consent or agreement checkboxes, so there is nothing to undo there — those were
  never filled in the first place, and stay yours

If you need a truly clean slate, reload the page.

---

## 4. Teaching it your own answers

Options page → **Your own answers**. This is where you win back the questions the built-in rules will never guess.

- **Left box:** a distinctive phrase that appears in the question. Lowercase plain words — punctuation is ignored during matching. It's a substring test, so keep it short and specific.
- **Right box:** exactly what to type.

Your answers are checked **before** all built-in rules, so you can override a bad default.

`{{company}}` and `{{role}}` are substituted from the page — company from the URL or page title, role from the job heading.

**Examples worth adding on day one:**

| When the question says… | Answer with… |
|---|---|
| `why do you want to work` | Your real reason, with `{{company}}` in it |
| `notice period` | `60 days, negotiable to 30` |
| `how did you hear` | `LinkedIn` |
| `github` | Your profile URL, if the built-in rule keeps missing |
| `sponsorship` | `No` |
| `pronouns` | Yours |

Each application you do will show you one or two more questions to add here. After a week the list covers most of what you meet.

---

## 5. The model layer (optional)

Options page → **Model fallback**. Three settings:

| Mode | Behaviour |
|---|---|
| **Never** | Rules only. The extension makes **zero network calls**. This is the default. |
| **On fields the rules could not match** | Only unmatched fields are sent. One request per fill. Recommended if you want it at all. |
| **On every field** | Rule-filled fields go too, with their current values, so the model can correct a bad match. Slower, more tokens. |

To enable it: pick a provider, paste an API key — it autosaves, or press **Save profile** if you want it saved immediately.

| Provider | Free tier | Get a key |
|---|---|---|
| Groq | Yes | console.groq.com/keys |
| OpenRouter | Yes (`:free` models) | openrouter.ai/keys |
| Google Gemini | Yes | aistudio.google.com/apikey |
| Cerebras | Yes | cloud.cerebras.ai |
| Claude | Paid | console.anthropic.com |
| Any OpenAI-compatible endpoint | — | enter the URL yourself |

**What gets sent:** your profile as JSON (minus the resume file) plus the labels and options of the questions it's answering, to the provider you picked. Nothing else, and nothing at all if the mode is *Never*. The key is stored in this browser only.

**It will not make things up.** The model is instructed never to narrate a project, incident, decision or metric that isn't written in your profile. Ask it "describe your hardest bug" with nothing to draw on and it returns the field **blank** rather than inventing a story you'd have to defend in an interview.

To make it useful on those questions, fill in **Writing → "Detailed experience the model may quote from"**. Put your real material there — projects, numbers, what broke and how you fixed it, in your own words and at length. That box is the only thing standing between a blank essay field and a good one.

It also won't praise the company or describe its mission — it doesn't know them, so it doesn't pretend to.

---

## 6. When it fills nothing

The popup tells you which of these it is. In order of likelihood:

| Popup says | Cause | Fix |
|---|---|---|
| "Your record is empty" | You haven't filled in the record page yet | Open **Edit your record** and add at least your name, email and phone — it autosaves as you go |
| "No form fields on this page" | The application is behind an **Apply** button, or on a later step | Click through to the real form first |
| "Found N fields but none are visible" | Page still loading, or the fields are on a later step of the wizard | Wait a second and retry |
| "Recognised N fields but your record has nothing saved for…" | Real record gaps | Add those entries |
| "All N fields already had values" | The site pre-filled them (often from a resume parse) | Turn on **Overwrite** — the toggle is in the popup itself, under **Fill this form** |
| "Saw N fields but matched none" | Unusual markup | Add a **Your own answer** rule, or set the model to *every field* |
| "Cannot run here" | A `chrome://` page or the Web Store | Nothing to do — Chrome blocks all extensions there |

**Forms inside iframes** (SmartRecruiters, Greenhouse and Workday embeds) are handled — the filler is injected into every frame, and the popup's `frames` count shows how many it reached. The only side effect is that the company name shown may come from the wrapper page.

**If nothing at all happens** — no slip, no popup response — check `chrome://extensions` for an error on the card, and confirm `src/secrets.js` exists. Then hit the reload arrow on the extension card.

---

## 7. Site-by-site notes

| ATS | How it goes |
|---|---|
| **Greenhouse, Lever, Ashby, Workable, Recruitee, Breezy** | Best case. Contact fields, links, resume upload and the EEO block usually fill in one press. |
| **SmartRecruiters** | Works — form is in an iframe, which is handled. |
| **Workday** | Better than before — its `role="combobox"` dropdowns (not real `<select>` elements) are now opened, read and clicked like any other dropdown, and its phone country-code picker is answered from your phone number. Still the one that fights back the hardest overall: expect to finish some dropdowns and often the resume by hand. Names, email and phone land reliably. |
| **Company career pages** | Varies. Whatever it misses, add to *Your own answers* once and it's solved forever. |

---

## 8. Moving your profile between machines

Options page bottom bar:

- **Export JSON** — downloads `job-autofill-profile.json` with every field and all your custom answers. The **resume file is not included** (too large) — re-attach it on the new machine.
- **Import JSON** — loads a file and saves immediately.

Worth exporting once you've built up a good set of custom answers.

---

## 9. Before you hit Submit — a checklist

1. Read every **amber** field, word for word.
2. Tick the consent / terms / certification / "send me updates" checkboxes yourself — the extension never touches those.
3. Check the resume actually attached (some sites, Workday especially, show a filename only after processing).
4. Check salary, notice period and visa answers — these are the ones a wrong autofill costs you most.
5. Check the company name in any "why us" answer is the right company.

Then submit. That part is always yours.

---

## 10. Privacy

- Your profile, resume and API key live in `chrome.storage.local` — this browser, this machine. Nothing is uploaded anywhere.
- With the model layer set to **Never** (the default), the extension makes no network requests of any kind.
- With it enabled, exactly one request per fill goes to the provider you chose, containing your profile text and the form's question labels. Never the resume file.
- The extension requests broad host permissions because application forms live on thousands of domains; it only ever reads the page you press the shortcut on.
