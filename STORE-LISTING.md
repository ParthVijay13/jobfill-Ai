# Chrome Web Store submission pack

Copy-paste material for the Developer Dashboard. Everything here reflects what the code
actually does — do not soften it, because the Privacy tab answers are a binding certification.

---

## What's new in 1.1

This update teaches the extension to handle far more of the controls real application forms
actually use — dropdowns built from a button instead of a real `<select>` (the pattern Workday,
and several popular UI frameworks, all rely on), ARIA-style radio buttons and yes/no button pairs,
rich-text cover-letter boxes, and forms split across separate month/day/year date fields. It also
now fills more of the yes/no and multi-pick questions a form asks — willing to relocate, currently
employed, worked here before, open to remote — while still never touching a consent, terms or
"send me updates" checkbox; those stay yours to tick. The record page now saves automatically as
you type, with a completeness meter showing what's still missing, and the popup gained at-a-glance
status chips and a clickable list of filled and left-over fields that jump you straight to them on
the page.

---

## Store Listing tab

**Item name** — comes from `manifest.json` `"name"`, max 75 characters. To change it, edit the manifest and rebuild.

The category is crowded with JobFillr, JobWizard (10k+ users), JobFill, JobFill AI and Autofill Smartly. Plain "Job Autofill" is generic, ranks poorly, and sits one letter from the existing "JobFill". Lead with what none of them offer — it does not fabricate and does not submit:

```
Job Autofill — fills forms, never fabricates
```

Alternates:
```
Job Autofill — private, local, never submits
Job Autofill — your words, not an AI's
```

**Summary** (132 characters max)
```
Fill job application forms from a profile you write once. One keystroke, every form. It never submits anything for you.
```

**Category:** Workflow & Planning
**Language:** English

**Detailed description**
```
Job Autofill fills job application forms from a profile you enter once — name, contact details, links, education, work history, salary expectations, and the voluntary EEO questions almost every application asks.

Open an application, press the shortcut (Cmd+Shift+F on a Mac, Alt+Shift+F elsewhere), read what it wrote, and submit it yourself.

IT NEVER SUBMITS ANYTHING. Every field it touches is outlined so you can see exactly what changed, and one click undoes the lot. Consent checkboxes are deliberately left alone — those are always yours to tick.

HOW IT WORKS

A matcher reads each field's label, aria-label, legend, placeholder, name, id and the surrounding text, then maps it to your saved profile. That means it works on the label-less markup used by Greenhouse, Lever, Ashby, Workable and SmartRecruiters, and it reaches forms embedded in iframes. Dropdowns and radio buttons are matched by scoring the option text, so "Yes, happy to relocate" still resolves to Yes.

WHAT IT FILLS

• Name, email, phone, preferred name
• LinkedIn, GitHub, portfolio, X
• Address, city, state, postal code, country
• Employer, job title, years of experience, notice period, current and expected compensation, start date
• Relocation, work authorisation and sponsorship answers
• College, degree, field of study, graduation year, grades
• Summary and cover-letter fields
• Voluntary disclosures — gender, pronouns, race, veteran and disability status
• Your resume, attached to file upload fields automatically

YOUR OWN ANSWERS

Add your own question-to-answer rules for anything the built-in matcher will never guess. Type a phrase that appears in the question and what you want typed in response. {{company}} and {{role}} are substituted from the page automatically.

OPTIONAL AI FOR THE QUESTIONS RULES CANNOT PREDICT

Off by default. With it off, the extension makes no network requests whatsoever.

Turn it on with your own API key — Groq, OpenRouter, Google Gemini, Cerebras and Anthropic are preconfigured, several with free tiers — and the essay questions get attempted too. The request goes straight from your browser to the provider you chose.

Crucially, it will not invent things about you. It is instructed never to describe a project, incident or metric that is not written in your profile. Ask it to describe your hardest bug with nothing to draw on and it returns the field blank rather than handing you a story you would have to defend in an interview. Fill in your real experience and it draws on that instead — your material, your words.

PRIVACY

Your profile, resume and API key are stored in your browser and nowhere else. The developer runs no server and cannot see any of it. Nothing is transmitted unless you enable the AI feature yourself, and your resume file is never transmitted at all.

WHAT IT WILL NOT DO

Submit forms. Fill passwords or payment fields. Tick checkboxes. Track your browsing. Workday's custom widgets often still need manual work — it is the one applicant tracking system that reliably fights back.
```

---

## Graphic assets you still need to produce

| Asset | Size | Status |
|---|---|---|
| Store icon | 128×128 | ✅ already in `icons/128.png` |
| Screenshots | 1280×800, 1–5 of them | ❌ **must capture** |
| Small promo tile | 440×280 | ✅ `store-assets/promo-440x280.png` |
| Marquee promo tile | 1400×560 | optional — skip for v1 |

**Four screenshots worth capturing**, at 1280×800:

1. The options page, profile filled in with realistic-but-fake details — *never your real ones, these are public forever*
2. A real application form mid-fill, with the violet and amber outlines visible
3. The popup showing a successful result (`12 fields filled · on Acme`)
4. The "Your own answers" section with two or three example rules

---

## Privacy tab — the part that gets extensions rejected

**Single purpose** (paste verbatim)
```
Job Autofill has one purpose: to fill in job application forms on behalf of the user, using profile information that the user has entered into the extension themselves. It performs no other function.
```

**Permission justifications** — each must tie the permission to that single purpose.

`storage`
```
Stores the user's own application profile — contact details, work history, education and their custom answers — locally in the browser so it can be reused across applications. Nothing stored is transmitted to the developer, who operates no server.
```

`activeTab`
```
Grants access to the tab the user is currently viewing at the moment they explicitly invoke the extension, by clicking the toolbar button or pressing the keyboard shortcut. This is what identifies the application form to be filled.
```

`scripting`
```
Required to inject the form-filling script into the application page. The script reads form field labels to decide which saved profile value belongs in which field, then writes those values. It is injected only in response to a deliberate user action, never in the background.
```

`host_permissions` — `<all_urls>` **(this is the one that draws scrutiny — be specific)**
```
Job application forms are hosted across thousands of unrelated domains: individual company career pages plus applicant tracking systems including Greenhouse, Lever, Ashby, Workable, Recruitee, Breezy, SmartRecruiters and Workday. There is no finite list of hosts that could be requested instead, because any employer may host an application anywhere.

These forms are also very frequently embedded in cross-origin iframes, which requires host access to the embedded origin rather than only the top-level page.

The permission is used for exactly one operation: injecting the form-filling content script into the page the user is actively viewing at the moment they invoke the extension. The extension registers no content scripts that run automatically, has no background page monitoring, collects no browsing history, and makes no network request to any developer-controlled server — the developer operates none.
```

**Remote code:** answer **No**. The extension executes no remotely-hosted code. All logic ships in the package. The optional AI feature exchanges JSON data with an API; it never fetches or evaluates code.

**Data usage — categories to declare.** Based on what the code actually handles:

| Category | Declare? | Why |
|---|---|---|
| Personally identifiable information | **Yes** | Name, email, phone, postal address, date of birth |
| Authentication information | **Yes** | The user's own API key is stored |
| Website content | **Yes** | Form field labels are read from the page, and sent to the AI provider when that feature is enabled |
| Health information | **Judgment call — lean yes** | Disability status is an optional field. Over-disclosing is safe; under-disclosing is a rejection risk |
| Financial and non-payment information | **Judgment call — lean yes** | Current and expected salary are optional fields |
| Personal communications | No | Not collected |
| Location | No | The user types a postal address (covered under PII); no geolocation is accessed |
| Web history | No | Never collected |
| User activity | No | No analytics, clicks or keystrokes recorded |

**The three certifications** — all three are true for this extension, so tick all three:
- ✅ Data is not sold to third parties
- ✅ Data is not used or transferred for purposes unrelated to the single purpose
- ✅ Data is not used or transferred to determine creditworthiness or for lending

**Privacy policy URL:** required. Host `PRIVACY.md` publicly and paste the URL.

---

## Expect a reviewer question

Two things in this extension reliably prompt follow-up:

1. **`<all_urls>` on a new developer account.** The justification above is the answer. Do not shorten it.
2. **The "custom OpenAI-compatible endpoint" option**, which lets a user point the extension at an arbitrary URL. If asked: that field is user-configured, defaults to empty, is only ever used when the user has both chosen it and supplied their own key, and transmits JSON data — it never retrieves or executes code.

---

## Distribution tab — public listing

- **Visibility:** Public
- **Regions:** all, unless you have a reason to restrict
- **Pricing:** free

New publishers are capped at **two published extensions** until they request an increase.

## After you submit

Review for a new developer requesting `<all_urls>` on a public listing runs from a few days to a few
weeks. Do not resubmit while it is pending — that resets the queue position. If it passes three weeks
with no response, contact Chrome Web Store developer support.

If it is rejected, the notice names the specific policy clause. The two likely ones here are an
insufficient `<all_urls>` justification (paste the long version above verbatim — do not trim it) and
incomplete data disclosure (which is why the table above leans toward over-disclosing).
