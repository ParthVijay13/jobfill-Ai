(() => {
  if (window.__jobAutofillLoaded) return;
  window.__jobAutofillLoaded = true;

  const AUTOCOMPLETE_MAP = {
    'given-name': 'firstName',
    'additional-name': 'middleName',
    'family-name': 'lastName',
    'name': 'fullName',
    'nickname': 'preferredName',
    'email': 'email',
    'tel': 'phone',
    'tel-national': 'phone',
    'street-address': 'addressLine1',
    'address-line1': 'addressLine1',
    'address-level2': 'city',
    'address-level1': 'state',
    'postal-code': 'postalCode',
    'country-name': 'country',
    'url': 'portfolio',
    'organization': 'currentCompany',
    'organization-title': 'currentTitle',
    'bday': 'dob'
  };

  // First rule that matches wins, so order is meaningful: specific before generic.
  const RULES = [
    { k: 'firstName', re: /\b(first name|given name|forename|fname)\b/ },
    { k: 'middleName', re: /\b(middle name|middle initial)\b/ },
    { k: 'lastName', re: /\b(last name|family name|surname|lname)\b/ },
    { k: 'preferredName', re: /\b(preferred name|nickname|goes by|what should we call you)\b/ },
    { k: 'fullName', re: /\b(full name|your name|candidate name|applicant name|legal name)\b/ },
    { k: 'email', re: /\b(e ?mail|email address)\b/, avoid: /\b(referr|friend|manager|recruiter|alternate)\b/ },
    { k: 'phone', re: /\b(phone|mobile|telephone|cell|contact number|whatsapp)\b/, avoid: /\b(country code|extension|alternate)\b/ },
    { k: 'linkedin', re: /\b(linkedin|linked in)\b/ },
    { k: 'github', re: /\b(github|git hub|gitlab)\b/ },
    { k: 'twitter', re: /\b(twitter|x handle)\b/ },
    { k: 'portfolio', re: /\b(portfolio|personal (site|website)|blog|website|other url|web ?site)\b/, avoid: /\b(company|employer)\b/ },
    { k: 'addressLine1', re: /\b(address|street|address line 1)\b/, avoid: /\b(email|ip|city|state|zip|postal|country|line 2)\b/ },
    { k: 'city', re: /\b(city|town)\b/, avoid: /\b(state|country)\b/ },
    { k: 'state', re: /\b(state|province|region)\b/, avoid: /\b(united states)\b/ },
    { k: 'postalCode', re: /\b(zip|postal|postcode|pin ?code)\b/ },
    { k: 'country', re: /\b(country)\b/, avoid: /\b(code)\b/ },
    { k: 'city', re: /\b(current location|where are you (based|located)|location)\b/ },
    { k: 'currentCompany', re: /\b(current (company|employer)|present (company|employer)|company name|employer|organisation|organization)\b/, avoid: /\b(why|about us|know about|target)\b/ },
    { k: 'currentTitle', re: /\b(current (title|role|designation|position)|job title|designation|your title)\b/, avoid: /\b(desired|applying|interested in)\b/ },
    { k: 'skills', re: /\b(skills?|tech(nical)? stack|technologies|competenc|proficien|programming languages)\b/ },
    { k: 'totalExperience', re: /\b(years? of (relevant )?experience|total experience|overall experience|experience \(years\)|yoe)\b/ },
    { k: 'noticePeriod', re: /\b(notice period|last working day|how soon can you join|joining time|serving notice)\b/ },
    { k: 'currentCtc', re: /\b(current (ctc|salary|compensation|package)|present salary)\b/ },
    { k: 'expectedCtc', re: /\b(expected (ctc|salary|compensation|package)|salary expectation|desired salary|compensation expectation)\b/ },
    { k: 'startDate', re: /\b(start date|available|availability|when can you start|earliest start|notice)\b/ },
    { k: 'school', re: /\b(school|college|university|institute|institution|alma mater)\b/ },
    { k: 'degree', re: /\b(degree|qualification|education level)\b/ },
    { k: 'fieldOfStudy', re: /\b(field of study|major|discipline|specialization|specialisation|branch|stream)\b/ },
    { k: 'gradYear', re: /\b(graduation|grad year|year of passing|passing year|completion year|class of)\b/ },
    { k: 'gpa', re: /\b(gpa|cgpa|percentage|aggregate|marks)\b/ },
    { k: 'workAuthorization', re: /\b(authoriz|authoris|legally (allowed|entitled|eligible)|right to work|work permit|eligible to work)/ },
    { k: 'sponsorship', re: /\b(sponsor|visa\b)/ },
    { k: 'relocate', re: /\b(relocat|willing to move|open to moving)/ },
    { k: 'dob', re: /\b(date of birth|dob|birth ?date)\b/ },
    { k: 'gender', re: /\b(gender|sex)\b/ },
    { k: 'pronouns', re: /\b(pronoun)\b/ },
    { k: 'hispanic', re: /\b(hispanic|latino|latinx)\b/ },
    { k: 'race', re: /\b(race|ethnic)\b/ },
    { k: 'veteran', re: /\b(veteran|military)/ },
    { k: 'disability', re: /\b(disabilit)/ },
    { k: 'referralSource', re: /\b(how did you (hear|find)|referral source|source|where did you find)\b/ },
    { k: 'coverLetter', re: /\b(cover letter|why (do you )?(want|are you|this)|tell us (about|why)|anything else|additional information|message|motivation|note to (the )?(team|hiring))\b/ },
    { k: 'summary', re: /\b(summary|about (you|yourself)|introduce yourself|bio|profile)\b/ },
    { k: 'resume', re: /\b(resume|cv|curriculum vitae|upload)\b/ }
  ];

  // Fields that belong to the page furniture rather than to an application.
  const NOISE_LABEL = /\b(search|filter|sort by|newsletter|subscribe|unsubscribe|sign ?in|log ?in|username|password|coupon|promo code|captcha)\b/;
  const NOISE_CONTAINER = 'header,nav,footer,[role="search"],[role="navigation"],[role="banner"],[role="contentinfo"]';

  const norm = s => (s || '').toString().toLowerCase().replace(/[_\-\/]+/g, ' ').replace(/[^a-z0-9+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const tidy = s => (s || '').toString().replace(/\s+/g, ' ').trim();

  const isCombobox = el => el.getAttribute('role') === 'combobox' ||
    (el.getAttribute('aria-autocomplete') === 'list' && el.hasAttribute('aria-expanded'));

  const isVisible = el => {
    if (el.type === 'hidden' || el.disabled) return false;
    if (el.readOnly && !isCombobox(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 && r.height < 2) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && st.opacity !== '0';
  };

  const CONTROLS = 'input:not([type="hidden"]),select,textarea';

  // Text a node contributes on its own behalf: everything except the form controls
  // inside it (and the labels wrapping them, which belong to those controls).
  function ownText(node) {
    if (!node) return '';
    if (!node.querySelector(CONTROLS)) return tidy(node.innerText ?? node.textContent);
    const clone = node.cloneNode(true);
    clone.querySelectorAll('input,select,textarea,button,script,style,svg,option').forEach(n => n.remove());
    return tidy(clone.textContent);
  }

  // The text immediately before a control labels that control and nothing else.
  // Common in hand-rolled forms that never bothered with <label for>.
  function precedingLabelText(el) {
    let node = el.previousElementSibling;
    while (node && !tidy(node.textContent)) node = node.previousElementSibling;
    if (!node || node.matches(CONTROLS) || node.querySelector(CONTROLS)) return '';
    const t = ownText(node);
    return t && t.length <= 120 ? t : '';
  }

  // The single best human-readable label for one control. Radio and checkbox
  // options live or die by this: it must be "Yes", never the whole question.
  function ownLabelText(el) {
    const wrap = el.closest('label');
    if (wrap) {
      const t = ownText(wrap);
      if (t) return t.slice(0, 200);
    }
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      const t = ownText(l);
      if (t) return t.slice(0, 200);
    }
    const aria = tidy(el.getAttribute('aria-label'));
    if (aria) return aria.slice(0, 200);

    const before = precedingLabelText(el);
    if (before) return before.slice(0, 200);

    for (const attr of ['title', 'placeholder', 'data-qa', 'data-automation-id']) {
      const t = tidy(el.getAttribute(attr));
      if (t) return t.slice(0, 200);
    }
    const type = (el.type || '').toLowerCase();
    if ((type === 'radio' || type === 'checkbox') && el.value) return tidy(el.value).slice(0, 200);
    return tidy(el.name || el.id).slice(0, 200);
  }

  // Descriptive text from the field's own wrapper. Stops at any ancestor that holds
  // a second control — that text describes a group, not this field — which is what
  // keeps an unlabelled input from adopting a neighbour's label.
  function wrapperText(el) {
    let node = el.parentElement;
    for (let i = 0; i < 4 && node; i++, node = node.parentElement) {
      if (/^(FORM|BODY|MAIN|HTML)$/.test(node.tagName)) break;
      if (node.querySelectorAll(CONTROLS).length > 1) break;
      const t = ownText(node);
      if (t && t.length < 200) return t;
    }
    return '';
  }

  // The question a radio/checkbox group is answering, read from the smallest
  // ancestor that contains the whole group and nothing else.
  function groupText(el) {
    const type = (el.type || '').toLowerCase();
    if (type !== 'radio' && type !== 'checkbox' || !el.name) return '';
    let node = el.parentElement;
    for (let i = 0; i < 6 && node; i++, node = node.parentElement) {
      if (/^(BODY|MAIN|HTML)$/.test(node.tagName)) break;
      const controls = [...node.querySelectorAll(CONTROLS)];
      if (controls.length < 2) continue;
      if (!controls.every(c => c.name === el.name)) break;
      const t = ownText(node);
      if (t && t.length < 300) return t;
    }
    return '';
  }

  function contextFor(el) {
    const parts = [ownLabelText(el)];
    const push = t => { if (t) parts.push(tidy(t).slice(0, 200)); };

    push(el.getAttribute('aria-label'));
    const lb = el.getAttribute('aria-labelledby');
    if (lb) lb.split(/\s+/).forEach(id => push(ownText(document.getElementById(id))));
    push(el.closest('fieldset')?.querySelector('legend')?.innerText);
    push(el.placeholder);
    push(el.name);
    push(el.id);
    push(el.getAttribute('data-qa'));
    push(el.getAttribute('data-automation-id'));
    push(el.getAttribute('title'));
    push(groupText(el));
    push(wrapperText(el));

    return norm(parts.join(' '));
  }

  // ---- dates -----------------------------------------------------------------

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const DATE_INPUTS = { date: 'YYYY-MM-DD', month: 'YYYY-MM', week: 'YYYY-Www', time: 'HH:MM', 'datetime-local': 'YYYY-MM-DDTHH:MM' };

  const pad = n => String(n).padStart(2, '0');
  const plausible = (y, m, d) => y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31;

  // Returns {y, m, d} or null. Deliberately narrow: a date input rejects anything
  // it does not understand outright, so a wrong guess reads as "nothing happened".
  function parseDate(value) {
    const v = String(value).trim();

    let m = v.match(/^(\d{4})[-\/.](\d{1,2})(?:[-\/.](\d{1,2}))?$/);
    if (m) {
      const [y, mo, d] = [+m[1], +m[2], m[3] ? +m[3] : 1];
      return plausible(y, mo, d) ? { y, m: mo, d } : null;
    }

    // "15 March 1998" / "March 15, 1998" / "Mar 1998"
    m = v.match(/^(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?([a-z]{3,})\.?,?\s+(?:(\d{1,2}),?\s+)?(\d{4})$/i);
    if (m) {
      const mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
      const d = m[1] ? +m[1] : (m[3] ? +m[3] : 1);
      const y = +m[4];
      return mo && plausible(y, mo, d) ? { y, m: mo, d } : null;
    }

    m = v.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
    if (m) {
      const [a, b, y] = [+m[1], +m[2], +m[3]];
      // 15/03 can only be day-first; 03/15 can only be month-first. When either
      // could be the month, take day-first — the convention outside the US.
      const [d, mo] = a > 12 ? [a, b] : b > 12 ? [b, a] : [a, b];
      return plausible(y, mo, d) ? { y, m: mo, d } : null;
    }
    return null;
  }

  const URLISH = /^(https?:\/\/|www\.|[a-z0-9-]+\.[a-z]{2,}([\/?#]|$))/i;

  // A last line of defence against a confident mismatch: whatever the label said,
  // a phone number is not a URL and never belongs in one.
  function fitsField(el, value) {
    const v = String(value).trim();
    if (!v) return true;
    const type = (el.type || '').toLowerCase();
    if (type in DATE_INPUTS) return writeableDate(v, type) !== null;
    switch (type) {
      case 'url': return URLISH.test(v);
      case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      case 'tel': return /\d/.test(v);
      default: return true;
    }
  }

  function isNoiseField(el, ctx) {
    if (NOISE_LABEL.test(ctx)) return true;
    const furniture = el.closest(NOISE_CONTAINER);
    // A <header> of its own inside the application form is still the form.
    return !!furniture && !furniture.closest('form');
  }

  function detectCompany() {
    const host = location.hostname;
    const seg = location.pathname.split('/').filter(Boolean);
    if (/greenhouse|lever|ashbyhq|smartrecruiters|workable|recruitee|breezy/.test(host) && seg[0]) {
      return seg[0].replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    }
    const og = document.querySelector('meta[property="og:site_name"]')?.content;
    if (og) return og.trim();
    const t = (document.title || '').split(/[|–—\-·]/).map(s => s.trim()).filter(Boolean);
    if (t.length > 1) return t[t.length - 1];
    return host.replace(/^(www|jobs|careers|boards|apply)\./, '').split('.')[0].replace(/\b\w/g, c => c.toUpperCase());
  }

  function detectRole() {
    const h = document.querySelector('h1, [class*="posting-headline"] h2, [data-ui="job-title"]');
    return h ? h.innerText.trim().slice(0, 120) : '';
  }

  function resolve(key, profile, vars) {
    let v = profile[key];
    if ((v === undefined || v === '') && key === 'fullName') {
      v = [profile.firstName, profile.lastName].filter(Boolean).join(' ');
    }
    if ((v === undefined || v === '') && key === 'firstName' && profile.fullName) {
      v = profile.fullName.split(' ')[0];
    }
    if ((v === undefined || v === '') && key === 'lastName' && profile.fullName) {
      const p = profile.fullName.split(' ');
      v = p.length > 1 ? p[p.length - 1] : '';
    }
    if (typeof v !== 'string') return v;
    return v.replace(/\{\{\s*company\s*\}\}/gi, vars.company).replace(/\{\{\s*role\s*\}\}/gi, vars.role);
  }

  function resolveCustomRule(rule, profile, vars) {
    if (rule.profileKey) return resolve(rule.profileKey, profile, vars);
    return (rule.value || '').replace(/\{\{\s*company\s*\}\}/gi, vars.company).replace(/\{\{\s*role\s*\}\}/gi, vars.role);
  }

  // The value this particular control will actually keep, or null if it would
  // reject it. A date input silently blanks anything that is not its own format.
  function writeableDate(value, type) {
    const v = String(value).trim();
    if (type === 'time') return /^\d{1,2}:\d{2}$/.test(v) ? v : null;
    if (type === 'week') return /^\d{4}-W\d{2}$/i.test(v) ? v.toUpperCase() : null;
    if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    if (type === 'month' && /^\d{4}-\d{2}$/.test(v)) return v;
    if (type === 'datetime-local' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return v;
    const t = parseDate(v);
    if (!t) return null;
    const day = `${t.y}-${pad(t.m)}-${pad(t.d)}`;
    if (type === 'date') return day;
    if (type === 'month') return `${t.y}-${pad(t.m)}`;
    if (type === 'datetime-local') return `${day}T00:00`;
    return null;
  }

  function valueFor(el, want) {
    const type = (el.type || '').toLowerCase();
    if (type in DATE_INPUTS) return writeableDate(want, type);
    if (type === 'number') return (String(want).match(/[\d.]+/) || [''])[0];
    return String(want);
  }

  const setter = (el, value) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
  };

  function fire(el) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    // React maps onBlur to focusout; a synthetic non-bubbling blur reaches nobody.
    el.dispatchEvent(new Event('focusout', { bubbles: true }));
  }

  function mouseSequence(el) {
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'click']) {
      try {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      } catch {
        el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
      }
    }
  }

  // ---- option matching -------------------------------------------------------

  const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'in', 'for', 'and', 'or', 'my', 'is', 'are',
    'be', 'on', 'at', 'with', 'that', 'this', 'it', 'you', 'your', 'please', 'am', 'as', 'by']);

  const words = s => norm(s).split(' ').filter(Boolean);
  const sameWord = (a, b) => a === b || (a.length >= 6 && b.length >= 6 && (a.startsWith(b) || b.startsWith(a)));
  const hasWord = (set, w) => [...set].some(x => sameWord(x, w));

  const AFFIRMATIVE = /^(yes|y|true|1)\b|\b(i am authoriz|i am authoris|i do have|i will require|i am legally|authorized to work|authorised to work)\b/;
  const NEGATIVE = /^(no|n|false|0|not?)\b|\b(do not|does not|will not|am not|don t|doesn t|won t|no i)\b/;

  // Yes/No answers are the ones a wrong guess hurts most, so polarity is a veto,
  // never a score: an option that means the opposite can never win.
  function polarity(text) {
    const t = norm(text);
    if (!t) return 0;
    if (NEGATIVE.test(t)) return -1;
    if (AFFIRMATIVE.test(t)) return 1;
    return 0;
  }

  function scoreOption(text, want) {
    const t = norm(text), w = norm(want);
    if (!t || !w) return 0;
    if (t === w) return 100;

    const tw = words(t), ww = words(w);
    const tset = new Set(tw);
    // "Yes" inside "Yes, I am authorized to work" — whole words only, so "Male"
    // can no longer be read out of "Female".
    if (ww.every(x => hasWord(tset, x))) return ww.length === tw.length ? 96 : 84;
    const wset = new Set(ww);
    if (tw.every(x => hasWord(wset, x))) return 80;

    const wanted = ww.filter(x => !STOP.has(x));
    const offered = tw.filter(x => !STOP.has(x));
    if (!wanted.length || !offered.length) return 0;
    const hits = wanted.filter(x => hasWord(tset, x)).length;
    if (!hits) return 0;
    // Both halves matter: how much of what we want the option covers, and how much
    // of the option is actually about us. "India" vs "British Indian Ocean Territory"
    // scores high on the first and low on the second, and so falls short.
    return (hits / wanted.length) * 50 + (hits / offered.length) * 35;
  }

  const OPTION_FLOOR = 62;
  const OPTION_MARGIN = 8;

  const PLACEHOLDER_TEXT = /^(select|choose|pick|select one|select an option|choose one|choose an option|please select|please choose|none|n a|na|any|all|other)$/;

  function isPlaceholderOption(opt, index) {
    if (opt.disabled) return true;
    const t = norm(opt.text);
    if (!t) return true;
    if (opt.value === '') return true;
    // Only the leading option gets the benefit of the doubt, so a real answer
    // like "Choose not to disclose" further down the list stays selectable.
    return index === 0 && PLACEHOLDER_TEXT.test(t);
  }

  const BARE_YESNO = /^(yes|y|no|n|true|false)$/;

  // A bare "Yes" has no words to match against "I do not require sponsorship for
  // employment" — only a direction. So when that is all the profile says, answer on
  // direction alone and take the most direct phrasing of it.
  function pickByPolarity(candidates, want) {
    const wantPolarity = polarity(want);
    const w = norm(want);
    const same = candidates.filter(c => polarity(c.text) === wantPolarity);
    if (!same.length) return null;
    return same.find(c => norm(c.text) === w)
      || same.slice().sort((a, b) => norm(a.text).length - norm(b.text).length)[0];
  }

  // Picks from a list of {text, value} candidates. Returns null unless one is both
  // over the bar and clearly ahead of the runner-up.
  function pickBest(candidates, want) {
    const wantPolarity = polarity(want);
    if (wantPolarity && BARE_YESNO.test(norm(want))) return pickByPolarity(candidates, want);
    let best = null, bestScore = 0, runnerUp = 0;
    for (const c of candidates) {
      if (wantPolarity && polarity(c.text) === -wantPolarity) continue;
      const s = Math.max(scoreOption(c.text, want), c.value ? scoreOption(c.value, want) : 0);
      if (s > bestScore) { runnerUp = bestScore; bestScore = s; best = c; }
      else if (s > runnerUp) { runnerUp = s; }
    }
    if (!best || bestScore < OPTION_FLOOR) return null;
    if (bestScore < 84 && bestScore - runnerUp < OPTION_MARGIN) return null;
    return best;
  }

  function selectValue(el, option) {
    const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, option.value); else el.value = option.value;
    if (el.value !== option.value) el.selectedIndex = option.index;
    fire(el);
  }

  function fillSelect(el, want) {
    const opts = [...el.options].filter((o, i) => !isPlaceholderOption(o, i));
    if (!opts.length) return false;
    const candidates = opts.map(o => ({ text: o.text, value: o.value, node: o }));

    if (el.multiple) {
      let n = 0;
      for (const item of splitItems(want)) {
        const hit = pickBest(candidates, item);
        if (hit && !hit.node.selected) { hit.node.selected = true; n++; }
      }
      if (n) fire(el);
      return n > 0;
    }

    const best = pickBest(candidates, want);
    if (!best) return false;
    selectValue(el, best.node);
    return true;
  }

  function radioGroup(el) {
    if (!el.name) return [el];
    return [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)];
  }

  function fillRadioGroup(el, want) {
    const group = radioGroup(el);
    const best = pickBest(group.map(r => ({ text: ownLabelText(r), value: r.value, node: r })), want);
    if (!best) return false;
    best.node.click();
    if (!best.node.checked) { best.node.checked = true; fire(best.node); }
    return true;
  }

  // ---- comboboxes ------------------------------------------------------------

  const wait = ms => new Promise(r => setTimeout(r, ms));

  async function waitFor(fn, ms) {
    const deadline = Date.now() + ms;
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() >= deadline) return null;
      await wait(40);
    }
  }

  function listboxFor(el) {
    const id = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
    const byId = id && document.getElementById(id);
    const list = byId || el.closest('[role="combobox"]')?.parentElement?.querySelector('[role="listbox"]')
      || document.querySelector('[role="listbox"]');
    if (!list || list.hidden) return null;
    return list.querySelector('[role="option"]') ? list : null;
  }

  // react-select, Ashby, Headless UI and friends: the value only sticks when one of
  // the widget's own options is clicked, so open it, read the list, and click.
  async function fillCombobox(el, want) {
    const before = el.value;
    const give_up = () => {
      if (el.value !== before) { setter(el, before); fire(el); }
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
      return false;
    };

    el.focus?.();
    mouseSequence(el);
    let list = await waitFor(() => listboxFor(el), 700);
    if (!list) return give_up();

    const read = () => [...list.querySelectorAll('[role="option"]')]
      .filter(o => o.getAttribute('aria-disabled') !== 'true')
      .map(o => ({ text: tidy(o.innerText ?? o.textContent), value: o.getAttribute('data-value') || '', node: o }));

    let best = pickBest(read(), want);
    if (!best) {
      // Long lists are usually virtualised; typing is what loads the right slice.
      setter(el, String(want).slice(0, 60));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: String(want)[0] || 'a' }));
      list = (await waitFor(() => listboxFor(el), 700)) || list;
      best = pickBest(read(), want);
    }
    if (!best) return give_up();

    mouseSequence(best.node);
    el.blur?.();
    return true;
  }

  // ---- tag / multi-value fields ---------------------------------------------

  const TAGGISH = /\b(type to add|add (a |your |more )?(skills?|tags?)|press enter|comma separated|separate(d)? (them )?(with|by)|multi ?select)\b/;

  const isTagField = (el, ctx, key) =>
    !!el.multiple ||
    el.getAttribute('aria-multiselectable') === 'true' ||
    (isCombobox(el) && key === 'skills') ||
    TAGGISH.test(ctx);

  const splitItems = v => String(v).split(/[,;\n]/).map(x => x.trim()).filter(Boolean).slice(0, 12);

  function pressKey(el, key) {
    const legacy = key === 'Enter' ? 13 : 0;
    for (const type of ['keydown', 'keypress', 'keyup']) {
      const ev = new KeyboardEvent(type, { bubbles: true, cancelable: true, key, code: key });
      // Plenty of tag widgets still read the deprecated numeric properties.
      try {
        Object.defineProperty(ev, 'keyCode', { get: () => legacy });
        Object.defineProperty(ev, 'which', { get: () => legacy });
      } catch { /* some engines lock these down; key alone is usually enough */ }
      el.dispatchEvent(ev);
    }
  }

  // Committing a tag means pressing Enter, and Enter in a form means submit. This
  // extension's one hard promise is that it never submits anything, so the form is
  // held shut for as long as we are typing into it.
  async function withSubmitGuard(el, fn) {
    const form = el.form || el.closest('form');
    if (!form) return fn();
    const block = e => { e.preventDefault(); e.stopImmediatePropagation(); };
    form.addEventListener('submit', block, true);
    try {
      return await fn();
    } finally {
      setTimeout(() => form.removeEventListener('submit', block, true), 400);
    }
  }

  function listOptions(list) {
    return [...list.querySelectorAll('[role="option"]')]
      .filter(o => o.getAttribute('aria-disabled') !== 'true')
      .map(o => ({ text: tidy(o.innerText ?? o.textContent), value: o.getAttribute('data-value') || '', node: o }));
  }

  // Adds items one at a time, the way a person would. A widget that swallows the
  // typed text has accepted it; one that leaves it sitting there has not, and we
  // stop rather than hammering Enter at a field that is not a tag input at all.
  async function fillTags(el, want) {
    const items = splitItems(want);
    if (!items.length) return false;
    let added = 0;

    for (const item of items) {
      el.focus?.();
      setter(el, item);
      el.dispatchEvent(new Event('input', { bubbles: true }));

      const list = await waitFor(() => listboxFor(el), 350);
      const best = list && pickBest(listOptions(list), item);
      if (best) mouseSequence(best.node);
      else pressKey(el, 'Enter');

      await wait(50);
      if (el.value.trim() === item) {
        setter(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        break;
      }
      added++;
    }
    // Leave the widget shut and unfocused, the way you would have found it.
    el.blur?.();
    return added > 0;
  }

  async function fillFile(el, profile) {
    let name = profile.resumeName || 'resume.pdf';
    let blob = null;

    if (profile.resumeData) {
      blob = await fetch(profile.resumeData).then(r => r.blob()).catch(() => null);
    }
    if (!blob) {
      // falls back to the resume packaged with the extension
      blob = await fetch(chrome.runtime.getURL('resume.pdf')).then(r => (r.ok ? r.blob() : null)).catch(() => null);
    }
    if (!blob) return false;

    const file = new File([blob], name, { type: blob.type || 'application/pdf' });
    const dt = new DataTransfer();
    dt.items.add(file);
    el.files = dt.files;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  // A select resting on its placeholder is empty, whatever its value attribute says.
  function currentValue(el) {
    if (el.tagName === 'SELECT') {
      const i = el.selectedIndex;
      const opt = i >= 0 ? el.options[i] : null;
      return !opt || isPlaceholderOption(opt, i) ? '' : el.value;
    }
    return el.value;
  }

  // ---- fill run --------------------------------------------------------------

  // Long answers the model may compose from the record, rather than copy out of it.
  const WRITING_KEYS = new Set(['coverLetter', 'summary', 'stories']);

  function matchRules(text) {
    if (!text) return null;
    for (const rule of RULES) {
      if (rule.avoid && rule.avoid.test(text)) continue;
      if (rule.re.test(text)) return rule.k;
    }
    return null;
  }

  const history = [];

  function remember(el) {
    const type = (el.type || '').toLowerCase();
    if (type === 'radio') {
      const group = radioGroup(el);
      if (history.some(h => h.group && h.group[0] === group[0])) return;
      history.push({ group, before: group.find(r => r.checked) || null });
    } else {
      history.push({ el, before: el.value });
    }
  }

  function mark(el, state) {
    if (el.dataset.jafMarked) return;
    el.dataset.jafMarked = '1';
    const prev = { outline: el.style.outline, offset: el.style.outlineOffset };
    el.style.outline = state === 'model' ? '2px solid #C98A20'
      : state === 'ok' ? '2px solid #6C5CE0' : '2px dashed #8C90B4';
    el.style.outlineOffset = '2px';
    setTimeout(() => {
      el.style.outline = prev.outline;
      el.style.outlineOffset = prev.offset;
      delete el.dataset.jafMarked;
    }, 3000);
  }

  async function run(profile, settings, idBase = 0) {
    const vars = { company: detectCompany(), role: detectRole() };
    const overwrite = !!settings?.overwrite;
    const fields = [...document.querySelectorAll('input, select, textarea')];
    const diag = { scanned: fields.length, visible: 0, matchedButEmpty: 0, alreadyFilled: 0, emptyKeys: [] };
    const seenRadioGroups = new Set();
    const filledForms = new Set();
    const filled = [];
    const unmatched = [];
    const open = [];
    let handle = idBase;
    history.length = 0;

    const formOf = el => el.form || el.closest('form') || document.body;
    const recognised = new Map();

    for (const el of fields) {
      const type = (el.type || '').toLowerCase();
      if (['password', 'submit', 'button', 'reset', 'image', 'search'].includes(type)) continue;
      if (type === 'file' ? el.disabled : !isVisible(el)) continue;
      diag.visible++;
      if (type === 'radio') {
        if (seenRadioGroups.has(el.name)) continue;
        seenRadioGroups.add(el.name);
      }
      if (type === 'checkbox') continue;
      if (type === 'radio') {
        if (radioGroup(el).some(r => r.checked) && !overwrite) continue;
      } else if (type !== 'file' && currentValue(el) && !overwrite) { diag.alreadyFilled++; continue; }

      const ctx = contextFor(el);

      if (type === 'file') {
        // A resume the page already holds is an answer; a second copy is not better.
        if (el.files?.length && !overwrite) { diag.alreadyFilled++; continue; }
        const attached = await fillFile(el, profile).catch(() => false);
        if (attached) {
          filled.push({ key: 'resume' });
          filledForms.add(formOf(el));
          mark(el, 'ok');
        } else {
          unmatched.push(ownLabelText(el) || 'Resume upload');
        }
        continue;
      }

      if (isNoiseField(el, ctx)) continue;

      let key = null;

      const ac = norm(el.getAttribute('autocomplete'));
      if (ac && AUTOCOMPLETE_MAP[ac]) key = AUTOCOMPLETE_MAP[ac];

      if (!key) {
        for (const rule of (profile.customRules || [])) {
          if (rule.match && ctx.includes(norm(rule.match))) { key = '__custom:' + rule.match; break; }
        }
      }
      // The field's own label is the only text guaranteed to be about this field.
      // Widening to the surrounding context is a fallback, not the first move —
      // otherwise a neighbour's "Contact number" beats this field's own "URL".
      if (!key) key = matchRules(norm(ownLabelText(el))) || matchRules(ctx);
      if (!key) {
        unmatched.push(ownLabelText(el));
        open.push(describe(el, ++handle));
        continue;
      }

      if (!key.startsWith('__custom:')) {
        const owner = formOf(el);
        if (!recognised.has(owner)) recognised.set(owner, new Set());
        recognised.get(owner).add(key);
      }

      let want;
      if (key.startsWith('__custom:')) {
        const m = key.slice(9);
        const rule = (profile.customRules || []).find(r => r.match === m);
        want = rule ? resolveCustomRule(rule, profile, vars) : '';
      } else {
        want = resolve(key, profile, vars);
      }
      if (want === undefined || want === null || want === '') {
        if (!key.startsWith('__custom:')) {
          // A blank cover letter is a question the model can answer from the rest
          // of the record. A blank salary is one only you can answer — so ask.
          if (el.tagName === 'TEXTAREA' || WRITING_KEYS.has(key)) {
            open.push({ ...describe(el, ++handle), wants: key });
            continue;
          }
          diag.matchedButEmpty++;
          diag.emptyKeys.push(key);
          open.push({ ...describe(el, ++handle), wants: key, askOnly: true });
        }
        continue;
      }

      if (!fitsField(el, want)) {
        mark(el, 'miss');
        unmatched.push(ownLabelText(el));
        open.push(describe(el, ++handle));
        continue;
      }

      let ok = false;
      try {
        if (el.tagName === 'SELECT') {
          remember(el);
          ok = fillSelect(el, want);
        } else if (type === 'radio') {
          remember(el);
          ok = fillRadioGroup(el, want);
        } else if (isTagField(el, ctx, key)) {
          remember(el);
          ok = await withSubmitGuard(el, () => fillTags(el, want));
          if (!ok) {
            // Not a tag widget after all — a plain box wanting one comma-separated list.
            const v = valueFor(el, want);
            if (v !== null) { setter(el, v); fire(el); ok = el.value !== ''; }
          }
        } else if (isCombobox(el)) {
          remember(el);
          ok = await fillCombobox(el, want);
        } else {
          remember(el);
          const v = valueFor(el, want);
          if (v === null) ok = false;
          else { setter(el, v); fire(el); ok = el.value !== '' || v === ''; }
        }
      } catch { ok = false; }

      if (ok) {
        filled.push({ key });
        filledForms.add(formOf(el));
        mark(el, 'ok');
        if (settings?.llmScope === 'everything') {
          open.push({ ...describe(el, ++handle), current: currentValue(el) });
        }
      } else {
        history.pop();
        mark(el, 'miss');
        unmatched.push(ownLabelText(el));
        open.push(describe(el, ++handle));
      }
    }

    // A teach marker belongs beside a form we actually worked on. Either we filled
    // something in it, or it asked us for enough different things to be an
    // application rather than a listing page's row of filters.
    const verdicts = new Map();
    const worthMarking = form => {
      if (verdicts.has(form)) return verdicts.get(form);
      const controls = (form === document.body ? document : form).querySelectorAll(CONTROLS).length;
      const v = filledForms.has(form) || ((recognised.get(form)?.size || 0) >= 2 && controls >= 3);
      verdicts.set(form, v);
      return v;
    };

    let budget = 24;
    for (const f of open) {
      f.badgeable = !f.current && worthMarking(f.form) && budget > 0;
      if (f.badgeable) budget--;
      delete f.form;
    }

    const left = open.filter(f => !f.current).length;
    if (filled.length || left) {
      showSlip({ filled: filled.length, left, company: vars.company });
    }

    return {
      ...diag,
      filled: filled.length,
      keys: filled.map(f => f.key),
      unmatched: [...new Set(unmatched.filter(Boolean))].slice(0, 12),
      open: open.slice(0, 25),
      company: vars.company,
      role: vars.role
    };
  }

  function describe(el, id) {
    el.setAttribute('data-jaf-id', String(id));
    const kind = el.tagName === 'SELECT' ? 'select'
      : el.tagName === 'TEXTAREA' ? 'textarea'
      : isCombobox(el) ? 'select'
      : (el.type || 'text').toLowerCase();
    const d = { id, label: ownLabelText(el) || tidy(wrapperText(el)).slice(0, 160), kind, form: el.form || el.closest('form') || document.body };
    if (el.tagName === 'SELECT') {
      d.options = [...el.options].filter((o, i) => !isPlaceholderOption(o, i)).map(o => tidy(o.text)).slice(0, 40);
    } else if (isCombobox(el)) {
      const list = listboxFor(el);
      if (list) d.options = [...list.querySelectorAll('[role="option"]')].map(o => tidy(o.innerText ?? o.textContent)).slice(0, 40);
    } else if ((el.type || '').toLowerCase() === 'radio') {
      d.options = radioGroup(el).map(r => ownLabelText(r).slice(0, 60));
    }
    if (el.maxLength > 0) d.maxLength = el.maxLength;
    if (kind in DATE_INPUTS) d.format = DATE_INPUTS[kind];
    return d;
  }

  async function applyAnswers(answers) {
    let n = 0;
    for (const a of answers || []) {
      const el = document.querySelector(`[data-jaf-id="${CSS.escape(String(a.id))}"]`);
      if (!el || !a.value) continue;
      let ok = false;
      try {
        remember(el);
        if (el.tagName === 'SELECT') ok = fillSelect(el, a.value);
        else if ((el.type || '').toLowerCase() === 'radio') ok = fillRadioGroup(el, a.value);
        else if (isCombobox(el)) ok = await fillCombobox(el, a.value);
        else {
          const v = valueFor(el, a.value);
          if (v === null) ok = false;
          else { setter(el, v); fire(el); ok = el.value !== '' || v === ''; }
        }
      } catch { ok = false; }
      if (ok) { n++; mark(el, 'model'); } else history.pop();
    }
    // Anything the model answered is no longer left for you.
    if (n) showSlip({ model: (slipState?.model || 0) + n, left: Math.max(0, (slipState?.left || 0) - n) });
    return { filled: n };
  }

  function undo() {
    let n = 0;
    for (const entry of history) {
      if (entry.group) {
        const live = entry.group.filter(r => r.isConnected);
        if (!live.length) continue;
        live.forEach(r => { r.checked = false; });
        if (entry.before?.isConnected) entry.before.checked = true;
        fire(live[0]);
        n++;
      } else if (entry.el.isConnected) {
        setter(entry.el, entry.before);
        fire(entry.el);
        n++;
      }
    }
    history.length = 0;
    clearBadges();
    return { restored: n };
  }

  // ---- on-page surfaces ------------------------------------------------------
  //
  // Both surfaces live in closed-off shadow roots so the host page's CSS cannot
  // reach them, and both are painted on the same dark "carbon slip" — a fixed
  // palette, because they have to read the same over a black careers page and a
  // white one.

  const SURFACE = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .card {
      font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #14162A; color: #E7E8F2;
      border: 1px solid #2E3252; border-radius: 12px;
      box-shadow: 0 18px 44px rgba(8, 9, 22, .42);
    }
    .num { font: 500 15px/1 ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
    button {
      font: 12.5px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: transparent; border: 0; cursor: pointer;
    }
    button.act {
      background: #1E2138; color: #C9CCE8; border: 1px solid #343961;
      border-radius: 7px; padding: 7px 11px;
    }
    button.act:hover { background: #272B47; border-color: #4A5090; }
    button.pri { background: #5B4BD6; color: #fff; border-color: #5B4BD6; font-weight: 600; }
    button.pri:hover { background: #6B5BE6; }
    button:focus-visible { outline: 2px solid #8B7BF0; outline-offset: 2px; }
  `;

  let slipHost = null, slipState = null, slipTimer = null;

  const blankTally = () => ({ filled: 0, model: 0, left: 0, markers: 0, company: '' });

  function showSlip(patch) {
    if (patch.filled !== undefined) slipState = blankTally();
    slipState = { ...(slipState || blankTally()), ...patch };
    renderSlip();
  }

  function renderSlip() {
    if (!slipState) return;
    const s = slipState;
    if (!slipHost) {
      slipHost = document.createElement('div');
      slipHost.id = '__job-autofill-slip';
      slipHost.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483647;';
      slipHost.attachShadow({ mode: 'open' });
      document.documentElement.appendChild(slipHost);
    }
    const rows = [
      ['filled', s.filled, 'from your record', '#8B7BF0'],
      ['model', s.model, 'written by the model', '#E8B04B'],
      ['left', s.left, 'left for you', '#8C90B4']
    ].filter(([, n]) => n > 0);

    slipHost.shadowRoot.innerHTML = `
      <style>
        ${SURFACE}
        .card { width: 268px; padding: 0; overflow: hidden; animation: rise .22s ease-out; }
        @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
        @media (prefers-reduced-motion: reduce) { .card { animation: none; } }
        .top { display: flex; align-items: baseline; justify-content: space-between;
               padding: 11px 14px 9px; border-bottom: 1px solid #23263F; }
        .who { font: 500 11.5px/1 ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: .04em; color: #7E83AA; }
        .co { font-size: 12px; color: #C9CCE8; max-width: 130px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .tally { padding: 9px 14px 11px; }
        .r { display: grid; grid-template-columns: 30px 1fr; gap: 10px; align-items: baseline; padding: 2px 0; }
        .r .num { text-align: right; }
        .r span { font-size: 12.5px; color: #A7ABCB; }
        .note { padding: 0 14px 11px; font-size: 11.5px; color: #7E83AA; }
        .note kbd { font: 11px ui-monospace, Menlo, monospace; border: 1px solid #343961;
                    border-radius: 4px; padding: 0 4px; color: #A7ABCB; }
        .acts { display: flex; gap: 7px; padding: 0 14px 13px; }
        .acts button { flex: 1; }
      </style>
      <div class="card">
        <div class="top"><span class="who">job autofill</span><span class="co">${esc(s.company)}</span></div>
        <div class="tally">
          ${rows.map(([k, n, text, colour]) =>
            `<div class="r"><b class="num" style="color:${colour}">${n}</b><span>${text}</span></div>`).join('')
            || '<div class="r"><b class="num" style="color:#8C90B4">0</b><span>nothing matched here</span></div>'}
        </div>
        ${s.markers ? `<div class="note">${s.markers === 1 ? 'One marker on the page asks' : s.markers + ' markers on the page ask'} what to answer. <kbd>Esc</kbd> hides them.</div>` : ''}
        <div class="acts">
          <button class="act" id="undo">Undo the fill</button>
          ${s.markers ? '<button class="act" id="hide">Hide markers</button>' : ''}
        </div>
      </div>`;

    const sh = slipHost.shadowRoot;
    sh.getElementById('undo').onclick = () => { undo(); dismissSlip(); };
    sh.getElementById('hide')?.addEventListener('click', () => clearBadges());

    clearTimeout(slipTimer);
    // Markers need their legend to stay put; a plain tally does not.
    if (!s.markers) slipTimer = setTimeout(dismissSlip, 9000);
  }

  function dismissSlip() {
    clearTimeout(slipTimer);
    slipHost?.remove();
    slipHost = null;
    slipState = null;
  }

  const esc = s => (s || '').toString().replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  // ---- teach markers ---------------------------------------------------------

  let badgeHost = null;
  let badges = [];
  let badgeUrl = '';
  let badgeTimer = null;
  let syncQueued = false;

  function clearBadges() {
    badges = [];
    badgeHost?.remove();
    badgeHost = null;
    clearInterval(badgeTimer);
    badgeTimer = null;
    removeEventListener('scroll', queueSync, true);
    removeEventListener('resize', queueSync);
    document.removeEventListener('keydown', onBadgeKey, true);
    if (slipState) showSlip({ markers: 0 });
  }

  function onBadgeKey(e) {
    if (e.key === 'Escape' && badges.length) clearBadges();
  }

  function queueSync() {
    if (syncQueued) return;
    syncQueued = true;
    const go = () => { syncQueued = false; syncBadges(); };
    typeof requestAnimationFrame === 'function' ? requestAnimationFrame(go) : setTimeout(go, 16);
  }

  // Markers are absolutely placed against a moving page, so their one job between
  // renders is to keep up with it — and to disappear the moment their field does.
  function syncBadges() {
    if (!badgeHost) return;
    if (location.href !== badgeUrl) return clearBadges();

    for (const b of [...badges]) {
      if (!b.el.isConnected || !isVisible(b.el)) {
        b.node.remove();
        b.pop?.remove();
        badges = badges.filter(x => x !== b);
        continue;
      }
      const r = b.el.getBoundingClientRect();
      const off = r.bottom < 4 || r.top > innerHeight - 4 || r.right < 4 || r.left > innerWidth - 4;
      b.node.hidden = off;
      if (off) { b.pop?.remove(); b.pop = null; continue; }
      b.node.style.left = Math.min(innerWidth - 26, r.right + 6) + 'px';
      b.node.style.top = Math.max(2, r.top + (r.height - 20) / 2) + 'px';
      if (b.pop) placePopover(b.pop, b.node);
    }
    if (!badges.length) clearBadges();
  }

  function badgeLayer() {
    if (badgeHost) return badgeHost.shadowRoot;
    badgeHost = document.createElement('div');
    badgeHost.id = '__job-autofill-badges';
    badgeHost.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;';
    const sh = badgeHost.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>
      ${SURFACE}
      .marker {
        position: absolute; pointer-events: auto; width: 20px; height: 20px;
        border-radius: 6px; cursor: pointer; padding: 0;
        font: 600 13px/18px ui-monospace, Menlo, monospace;
        background: #191C30; color: #A99BF5; border: 1px solid #5B4BD6;
        box-shadow: 0 2px 8px rgba(8, 9, 22, .35);
      }
      .marker:hover { background: #5B4BD6; color: #fff; }
      .marker.solid { background: #5B4BD6; color: #fff; border-color: #6B5BE6; }
      .marker.solid:hover { background: #6B5BE6; }
      .marker[hidden] { display: none; }
      .pop { position: absolute; pointer-events: auto; width: 262px; padding: 12px 13px 13px; }
      .pop .q { font-size: 12px; color: #A7ABCB; margin: 0 0 9px; line-height: 1.4; }
      .pop .foot { font-size: 11.5px; color: #7E83AA; margin: 9px 0 0; line-height: 1.4; }
      .pop input {
        width: 100%; padding: 7px 9px; margin-bottom: 9px; border-radius: 7px;
        border: 1px solid #343961; background: #0F1122; color: #E7E8F2;
        font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .pop input:focus { outline: 2px solid #5B4BD6; outline-offset: -1px; border-color: transparent; }
      .pop .row { display: flex; gap: 7px; }
      .pop .row button { flex: 1; }
    </style>`;
    document.documentElement.appendChild(badgeHost);

    badgeUrl = location.href;
    addEventListener('scroll', queueSync, { capture: true, passive: true });
    addEventListener('resize', queueSync);
    document.addEventListener('keydown', onBadgeKey, true);
    // Catches the things no event announces: a modal closing, an SPA route change,
    // a step of the form collapsing behind an accordion.
    badgeTimer = setInterval(syncBadges, 400);
    return sh;
  }

  function placePopover(pop, marker) {
    const r = marker.getBoundingClientRect();
    const w = 262;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left - w + 20)) + 'px';
    const below = r.bottom + 8;
    pop.style.top = (below + 150 > innerHeight ? Math.max(8, r.top - 158) : below) + 'px';
  }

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

  function sendSaveField(key, value) {
    return chrome.runtime.sendMessage({ type: 'SAVE_PROFILE_FIELD', key, value }).catch(() => {});
  }

  function openPopover(sh, badge, html, wire) {
    sh.querySelectorAll('.pop').forEach(p => p.remove());
    badges.forEach(b => { b.pop = null; });
    const pop = document.createElement('div');
    pop.className = 'pop card';
    pop.innerHTML = html;
    sh.appendChild(pop);
    badge.pop = pop;
    placePopover(pop, badge.node);
    wire(pop, () => { pop.remove(); badge.pop = null; });
    return pop;
  }

  function teachPopover(sh, badge, profile) {
    // Two different promises. A field the rules already understand goes straight
    // into your record, so every form after this one knows it. A question only
    // this site asks is kept as an answer for this site.
    const toRecord = !!badge.wants;
    openPopover(sh, badge, `
      <p class="q">${esc(badge.label)}</p>
      <input type="text" placeholder="What should go here?" aria-label="Answer for this field">
      <div class="row">
        <button class="act once">Just this once</button>
        <button class="act pri remember">${toRecord ? 'Save to your record' : 'Fill and remember'}</button>
      </div>
      ${toRecord && badge.wantsLabel ? `<p class="foot">Kept as your ${esc(badge.wantsLabel)}, for every form after this.</p>` : ''}`,
    (pop, close) => {
      const input = pop.querySelector('input');
      input.focus();
      const write = v => { setter(badge.el, v); fire(badge.el); mark(badge.el, 'ok'); };
      const submit = keep => {
        const v = input.value.trim();
        if (!v) return input.focus();
        write(v);
        if (keep) {
          if (toRecord) {
            sendSaveField(badge.wants, v);
          } else {
            const linked = findProfileKeyForValue(v, profile);
            sendLearn(linked ? { match: badge.match, profileKey: linked } : { match: badge.match, value: v });
          }
          badge.node.remove();
          badges = badges.filter(b => b !== badge);
          if (slipState) showSlip({ markers: badges.length });
        }
        close();
        if (!badges.length) clearBadges();
      };
      input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(true); } };
      pop.querySelector('.once').onclick = () => submit(false);
      pop.querySelector('.remember').onclick = () => submit(true);
    });
  }

  function confirmPopover(sh, badge, label, profileKey) {
    openPopover(sh, badge, `
      <p class="q">Always answer “${esc(badge.label)}” with your ${esc(label)}?</p>
      <div class="row">
        <button class="act no">Not this one</button>
        <button class="act pri yes">Always use it</button>
      </div>`, (pop, close) => {
      pop.querySelector('.no').onclick = close;
      pop.querySelector('.yes').onclick = () => {
        sendLearn({ match: badge.match, profileKey });
        badge.node.remove();
        badges = badges.filter(b => b !== badge);
        close();
        badges.length ? showSlip({ markers: badges.length }) : clearBadges();
      };
    });
  }

  function addBadge(sh, el, kind, label, onOpen) {
    const node = document.createElement('button');
    node.className = 'marker' + (kind === 'confirm' ? ' solid' : '');
    node.textContent = kind === 'confirm' ? '✓' : '+';
    node.setAttribute('aria-label', (kind === 'confirm' ? 'Always use this answer for ' : 'Teach Job Autofill: ') + label);
    node.title = node.getAttribute('aria-label');
    sh.appendChild(node);
    const badge = { el, node, label, match: contextFor(el).slice(0, 160), pop: null };
    badges.push(badge);
    node.onclick = e => { e.stopPropagation(); badge.pop ? (badge.pop.remove(), badge.pop = null) : onOpen(badge); };
    return badge;
  }

  function annotate(profile, unresolved, confirmable) {
    clearBadges();
    const live = id => document.querySelector(`[data-jaf-id="${CSS.escape(String(id))}"]`);
    // Entries may be bare ids or {id, wants, wantsLabel}, depending on whether the
    // matcher knew which record entry the field was after.
    const wanted = [
      ...unresolved.map(u => (typeof u === 'object' ? { el: live(u.id), kind: 'teach', ...u } : { el: live(u), kind: 'teach' })),
      ...confirmable.map(c => ({ el: live(c.id), kind: 'confirm', ...c }))
    ].filter(x => x.el && isVisible(x.el));
    if (!wanted.length) return { markers: 0 };

    const sh = badgeLayer();
    for (const w of wanted) {
      const label = ownLabelText(w.el);
      if (w.kind === 'confirm') {
        addBadge(sh, w.el, 'confirm', label, b => confirmPopover(sh, b, w.label, w.profileKey));
      } else {
        const badge = addBadge(sh, w.el, 'teach', label, b => teachPopover(sh, b, profile));
        badge.wants = w.wants || '';
        badge.wantsLabel = w.wantsLabel || '';
      }
    }
    syncBadges();
    if (slipState) showSlip({ markers: badges.length });
    return { markers: badges.length };
  }

  window.__jobAutofillRun = (profile, settings, idBase) => run(profile || {}, settings || {}, idBase || 0);
  window.__jobAutofillApply = answers => applyAnswers(answers);
  window.__jobAutofillUndo = () => undo();
  window.__jobAutofillAnnotate = (profile, unresolved, confirmable) =>
    annotate(profile || {}, unresolved || [], confirmable || []);
  window.__jobAutofillSyncBadges = () => syncBadges();
})();
