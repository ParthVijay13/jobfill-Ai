# Privacy Policy — Job Autofill

**Effective 23 August 2026**

Job Autofill is a Chrome extension that fills job application forms from a profile you enter yourself. This policy describes exactly what it does with your data. It is short because the extension does very little.

## Who operates this extension

Job Autofill is published by an individual developer. There is no company, no server, and no backend operated by the developer. Contact: **admin@stellatone.com**

## What the extension stores

Everything you enter is stored using Chrome's `storage.local` API — that is, **on your own computer, inside your own browser profile**. This includes:

- Your name, preferred name, email address and phone number
- Your links (LinkedIn, GitHub, portfolio, X)
- Your postal address, city, state, postal code and country
- Employment details: current employer, job title, years of experience, notice period, current and expected compensation, earliest start date, relocation willingness, work authorisation and sponsorship status
- Education: institution, degree, field of study, graduation year, grades
- Free-text you write: summary, cover letter, detailed experience, referral source
- Voluntary disclosures you choose to enter: gender, pronouns, race or ethnicity, Hispanic or Latino status, veteran status, disability status, date of birth
- Your resume file, if you attach one
- Custom question-and-answer pairs you create, including ones captured automatically while filling a form (via the inline "teach me" badge, or a one-click "always use this" confirmation) — these may record the website where they were learned, shown only to you on the options page
- Your API key, if you enable the optional model feature

**None of this is transmitted to the developer.** The developer operates no servers and cannot see, retrieve, or access any of it. Uninstalling the extension deletes it.

## What the extension sends over the network

**By default, nothing at all.** The optional model feature ships set to **Never**, and in that state the extension makes no network requests of any kind.

If — and only if — you enable the model feature and enter your own API key, then each time you press Fill, one request is sent **directly from your browser to the AI provider you selected** (Groq, OpenRouter, Google Gemini, Cerebras, Anthropic, or a custom endpoint you specify). That request contains:

- Your profile fields listed above, as text
- The question labels and answer options of the form fields the extension could not match on its own

That request contains:

- **Not** your resume file. The resume binary is explicitly stripped before any request is built.
- **Not** your API key beyond the provider's own authentication header.
- **Nothing** routed through the developer. The request goes from your browser straight to the provider.

Your data is then subject to the privacy policy of whichever provider you chose. You select that provider; the extension does not choose one for you. Review their terms before enabling this feature.

You can turn the feature off at any time in the extension's options, and the extension returns to making zero network requests.

If you use the separate **Extract from resume** button on the options page, the text extracted from your resume — not the PDF file itself — is sent to your selected provider for that one request. This is a distinct, explicit action. It does not happen automatically, and it is not part of filling out a form.

## What the extension reads from web pages

When you press the toolbar button or the keyboard shortcut, the extension reads the structure of the form on the page you are viewing: field labels, placeholders, `name` and `id` attributes, dropdown options, and nearby descriptive text. It uses that to decide which of your saved values belongs in which field.

It reads this **only on pages where you actively invoke it**. It does not run in the background, does not monitor pages you visit, and does not build any record of your browsing.

## What the extension never does

- It never submits a form, clicks Next, or creates an account on your behalf
- It never fills password or payment fields, and never ticks checkboxes
- It never collects analytics, telemetry, usage statistics or crash reports
- It never uses tracking pixels, cookies or advertising identifiers
- It never sells, rents or shares your data with anyone
- It never transmits your resume file anywhere

## Why the extension asks for access to all websites

Job application forms live on thousands of different domains — company career pages plus applicant tracking systems such as Greenhouse, Lever, Ashby, Workday and SmartRecruiters — and those forms are frequently embedded in cross-origin iframes. There is no fixed list of sites to request instead. The permission is used solely to inject the form-filling script into the page you are actively looking at when you invoke the extension.

## Children

This extension is intended for job seekers and is not directed at children under 13. The developer does not knowingly collect data from children.

## Your control over your data

- **View and edit**: everything is visible and editable on the extension's options page
- **Export**: the options page exports your profile as a JSON file you keep
- **Delete**: uninstalling the extension removes all stored data from your browser
- **Revoke network access**: set the model feature to *Never*, or delete your API key

## Changes to this policy

If this policy changes materially, the effective date above will be updated and the change will be noted in the extension's store listing. Because the developer holds no user data and has no contact list, notification is via the listing.

## Contact

Questions about this policy: **admin@stellatone.com**
