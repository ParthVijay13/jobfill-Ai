import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePage, chosen, closeAll } from './dom-harness.mjs';

after(closeAll);

const val = (w, id) => w.document.getElementById(id).value;
const select = (id, label, options) =>
  `<label for="${id}">${label}</label><select id="${id}" name="${id}"><option value="">Select...</option>${
    options.map(o => `<option>${o}</option>`).join('')}</select>`;

test('splits camelCase name attributes so "phoneNumber" is a phone field', async () => {
  const w = makePage(`<form><input id="p" name="phoneNumber"><input id="f" name="firstName"></form>`);
  await w.__jobAutofillRun({ phone: '5551234567', firstName: 'Ada' }, {});
  assert.equal(val(w, 'p'), '5551234567');
  assert.equal(val(w, 'f'), 'Ada');
});

test('reads bare "First" and "Last" placeholders as name halves', async () => {
  const w = makePage(`<form><div><span>Name</span>
    <input id="a" placeholder="First"><input id="b" placeholder="Last"></div></form>`);
  await w.__jobAutofillRun({ firstName: 'Ada', lastName: 'Lovelace' }, {});
  assert.equal(val(w, 'a'), 'Ada');
  assert.equal(val(w, 'b'), 'Lovelace');
});

test('a field labelled just "Name" gets the full name', async () => {
  const w = makePage(`<form><label for="n">Name</label><input id="n" name="name"></form>`);
  await w.__jobAutofillRun({ firstName: 'Ada', lastName: 'Lovelace' }, {});
  assert.equal(val(w, 'n'), 'Ada Lovelace');
});

test('"United States" picks the real country over a lookalike', async () => {
  const w = makePage(`<form>${select('c', 'Country', [
    'United Arab Emirates', 'United Kingdom', 'United States Minor Outlying Islands', 'United States of America'])}</form>`);
  await w.__jobAutofillRun({ country: 'United States' }, {});
  assert.equal(chosen(w, 'c'), 'United States of America');
});

test('"USA" in the record still finds "United States"', async () => {
  const w = makePage(`<form>${select('c', 'Country', ['Uganda', 'United Kingdom', 'United States', 'Uruguay'])}</form>`);
  await w.__jobAutofillRun({ country: 'USA' }, {});
  assert.equal(chosen(w, 'c'), 'United States');
});

test('a state written in full matches its two-letter option', async () => {
  const w = makePage(`<form>${select('s', 'State', ['AL', 'CA', 'CO', 'NY'])}</form>`);
  await w.__jobAutofillRun({ state: 'California' }, {});
  assert.equal(chosen(w, 's'), 'CA');
});

test('a plain number of years lands in the right experience bracket', async () => {
  const w = makePage(`<form>${select('y', 'Years of experience', ['0-1 years', '2-4 years', '5-7 years', '8+ years'])}</form>`);
  await w.__jobAutofillRun({ totalExperience: '3' }, {});
  assert.equal(chosen(w, 'y'), '2-4 years');
});

test('an open-ended bracket catches a large number', async () => {
  const w = makePage(`<form>${select('y', 'Total experience', ['Less than 1 year', '1-3 years', '3-5 years', 'More than 5 years'])}</form>`);
  await w.__jobAutofillRun({ totalExperience: '9 years' }, {});
  assert.equal(chosen(w, 'y'), 'More than 5 years');
});

test('a notice period in days matches the option written in months', async () => {
  const w = makePage(`<form>${select('n', 'Notice period', ['Immediate', '15 days', '1 month', '2 months', '3 months'])}</form>`);
  await w.__jobAutofillRun({ noticePeriod: '30 days' }, {});
  assert.equal(chosen(w, 'n'), '1 month');
});

test('a degree abbreviation matches its family in a dropdown', async () => {
  const w = makePage(`<form>${select('d', 'Highest level of education', [
    'High School', "Associate's Degree", "Bachelor's Degree", "Master's Degree", 'Doctorate'])}</form>`);
  await w.__jobAutofillRun({ degree: 'B.Tech' }, {});
  assert.equal(chosen(w, 'd'), "Bachelor's Degree");
});

test('"No" on a disability question picks the plain no, not the decline-to-answer', async () => {
  const w = makePage(`<form>${select('d', 'Disability status', [
    'Yes, I have a disability', "I don't wish to answer", 'No, I do not have a disability'])}</form>`);
  await w.__jobAutofillRun({ disability: 'No' }, {});
  assert.equal(chosen(w, 'd'), 'No, I do not have a disability');
});

test('a phone country code dropdown is answered from the phone number', async () => {
  const w = makePage(`<form>
    ${select('cc', 'Country code', ['United States (+1)', 'United Kingdom (+44)', 'India (+91)'])}
    <label for="p">Phone</label><input id="p" name="p"></form>`);
  await w.__jobAutofillRun({ phone: '+91 8182802000' }, {});
  assert.equal(chosen(w, 'cc'), 'India (+91)');
  assert.equal(val(w, 'p'), '+91 8182802000');
});

test('respects a maxlength rather than overflowing it', async () => {
  const w = makePage(`<form><label for="s">Summary</label><input id="s" maxlength="10"></form>`);
  await w.__jobAutofillRun({ summary: 'I build React interfaces.' }, {});
  assert.equal(val(w, 's'), 'I build Re');
});

test('formats a date the way a text input\'s placeholder asks', async () => {
  const w = makePage(`<form><label for="d">Date of birth</label><input id="d" placeholder="MM/DD/YYYY"></form>`);
  await w.__jobAutofillRun({ dob: '15 March 1998' }, {});
  assert.equal(val(w, 'd'), '03/15/1998');
});

test('fills split month / day / year inputs from one date', async () => {
  const w = makePage(`<form><div class="dob"><span>Date of birth</span>
    <input id="m" aria-label="Month" placeholder="MM">
    <input id="d" aria-label="Day" placeholder="DD">
    <input id="y" aria-label="Year" placeholder="YYYY"></div></form>`);
  await w.__jobAutofillRun({ dob: '1998-03-15' }, {});
  assert.equal(val(w, 'm'), '03');
  assert.equal(val(w, 'd'), '15');
  assert.equal(val(w, 'y'), '1998');
});

test('answers the standard eligibility questions from the record', async () => {
  const w = makePage(`<form>
    ${select('a', 'Are you at least 18 years of age?', ['Yes', 'No'])}
    ${select('b', 'Have you previously worked for this company?', ['Yes', 'No'])}
    ${select('c', 'Do you have any relatives currently employed by us?', ['Yes', 'No'])}
    ${select('d', 'Are you currently employed?', ['Yes', 'No'])}</form>`);
  await w.__jobAutofillRun({ over18: 'Yes', previouslyWorkedHere: 'No', relativesHere: 'No', currentlyEmployed: 'Yes' }, {});
  assert.deepEqual(['a', 'b', 'c', 'd'].map(id => chosen(w, id)), ['Yes', 'No', 'No', 'Yes']);
});

test('works out "18 or older" from a date of birth when nothing is saved for it', async () => {
  const w = makePage(`<form>${select('a', 'Are you 18 years of age or older?', ['Yes', 'No'])}</form>`);
  await w.__jobAutofillRun({ dob: '1998-03-15' }, {});
  assert.equal(chosen(w, 'a'), 'Yes');
});

test('Lever\'s "org" field is the current company', async () => {
  const w = makePage(`<form><input id="o" name="org"></form>`);
  await w.__jobAutofillRun({ currentCompany: 'Acme' }, {});
  assert.equal(val(w, 'o'), 'Acme');
});

test('a number input gets the digits without thousands separators', async () => {
  const w = makePage(`<form><label for="c">Current CTC</label><input id="c" type="number"></form>`);
  await w.__jobAutofillRun({ currentCtc: '₹12,00,000' }, {});
  assert.equal(val(w, 'c'), '1200000');
});

test('does not answer "years of experience with React" with the total', async () => {
  const w = makePage(`<form><label for="x">How many years of experience do you have with React?</label><input id="x"></form>`);
  await w.__jobAutofillRun({ totalExperience: '6' }, {});
  assert.equal(val(w, 'x'), '');
});

test('a signature box gets the full name and a date-signed box gets today', async () => {
  const w = makePage(`<form>
    <label for="s">Signature (type your full name)</label><input id="s">
    <label for="d">Today's date</label><input id="d" type="date"></form>`);
  await w.__jobAutofillRun({ firstName: 'Ada', lastName: 'Lovelace' }, {});
  assert.equal(val(w, 's'), 'Ada Lovelace');
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  assert.equal(val(w, 'd'), today);
});

test('address line 2 does not swallow the street address', async () => {
  const w = makePage(`<form>
    <label for="a1">Address line 1</label><input id="a1">
    <label for="a2">Apartment, suite, unit</label><input id="a2"></form>`);
  await w.__jobAutofillRun({ addressLine1: '1 Main St', addressLine2: 'Apt 4' }, {});
  assert.equal(val(w, 'a1'), '1 Main St');
  assert.equal(val(w, 'a2'), 'Apt 4');
});

test('gender written as "Woman" still finds "Female"', async () => {
  const w = makePage(`<form>${select('g', 'Gender', ['Male', 'Female', 'Non-binary', 'Decline to self-identify'])}</form>`);
  await w.__jobAutofillRun({ gender: 'Woman' }, {});
  assert.equal(chosen(w, 'g'), 'Female');
});

test('a radio whose label is a bare text node after the input is still read', async () => {
  const w = makePage(`<form><div class="q">Are you willing to relocate?<br>
    <input type="radio" name="rel" value="1" id="r1"> Yes<br>
    <input type="radio" name="rel" value="2" id="r2"> No</div></form>`);
  await w.__jobAutofillRun({ relocate: 'Yes' }, {});
  assert.equal(w.document.getElementById('r1').checked, true);
});
