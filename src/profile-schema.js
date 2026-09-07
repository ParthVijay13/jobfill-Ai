// Single source of truth for profile field keys, labels and grouping.
// options.js builds its form from SECTIONS; background.js and llm.js use
// FIELD_LABELS and RESUME_EXTRACTABLE_KEYS derived from the same list, so
// the three can never drift out of sync.

export const SECTIONS = [
  ['Basics', [
    ['firstName', 'First name'], ['lastName', 'Last name'],
    ['middleName', 'Middle name'],
    ['fullName', 'Full name'], ['preferredName', 'Preferred name'],
    ['email', 'Email', 'email'], ['phone', 'Phone', 'tel']
  ]],
  ['Links', [
    ['linkedin', 'LinkedIn', 'url'], ['github', 'GitHub', 'url'],
    ['portfolio', 'Portfolio / website', 'url'], ['twitter', 'X / Twitter', 'url']
  ]],
  ['Location', [
    ['addressLine1', 'Address'], ['addressLine2', 'Address line 2 (apt / suite)'],
    ['city', 'City'], ['state', 'State'], ['postalCode', 'PIN / ZIP'], ['country', 'Country'],
    ['citizenship', 'Citizenship / nationality']
  ]],
  ['Work', [
    ['currentCompany', 'Current company'], ['currentTitle', 'Current title'],
    ['skills', 'Skills, comma separated'],
    ['totalExperience', 'Years of experience'], ['noticePeriod', 'Notice period'],
    ['currentCtc', 'Current CTC'], ['expectedCtc', 'Expected CTC'],
    ['startDate', 'Earliest start date'], ['relocate', 'Willing to relocate', 'yesno'],
    ['workAuthorization', 'Authorised to work', 'yesno'], ['sponsorship', 'Needs visa sponsorship', 'yesno'],
    ['currentlyEmployed', 'Currently employed', 'yesno'], ['over18', '18 or older', 'yesno'],
    ['previouslyWorkedHere', 'Worked at this company before', 'yesno'],
    ['relativesHere', 'Relatives at this company', 'yesno'],
    ['remoteOk', 'Open to remote work', 'yesno'],
    ['willingToTravel', 'Willing to travel'], ['languages', 'Languages spoken']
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
