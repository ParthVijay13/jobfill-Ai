(() => {
  if (window.__jobAutofillLoaded) return;
  window.__jobAutofillLoaded = true;

  const AUTOCOMPLETE_MAP = {
    'given name': 'firstName',
    'additional name': 'middleName',
    'family name': 'lastName',
    'name': 'fullName',
    'nickname': 'preferredName',
    'email': 'email',
    'tel': 'phone',
    'tel national': 'phone',
    'tel country code': 'phoneCountryCode',
    'street address': 'addressLine1',
    'address line1': 'addressLine1',
    'address line2': 'addressLine2',
    'address level2': 'city',
    'address level1': 'state',
    'postal code': 'postalCode',
    'country name': 'country',
    'url': 'portfolio',
    'organization': 'currentCompany',
    'organization title': 'currentTitle',
    'bday': 'dob'
  };

  // First rule that matches wins, so order is meaningful: specific before generic.
  const RULES = [
    { k: 'phoneCountryCode', re: /\b(country code|dial(ing)? code|calling code|phone code)\b/ },
    { k: 'firstName', re: /\b(first name|given name|forename|fname)\b/ },
    { k: 'middleName', re: /\b(middle name|middle initial)\b/ },
    { k: 'lastName', re: /\b(last name|family name|surname|lname)\b/ },
    { k: 'preferredName', re: /\b(preferred name|nickname|goes by|what should we call you)\b/ },
    { k: 'firstName', re: /^(first|given)$/ },
    { k: 'lastName', re: /^(last|family|surname)$/ },
    { k: 'fullName', re: /^(name|full legal name|complete name)$/ },
    { k: 'fullName', re: /\b(full name|your name|candidate name|applicant name|legal name|signature|e signature|electronic signature|sign your name|type your name)\b/ },
    { k: 'email', re: /\b(e ?mail|email address)\b/, avoid: /\b(referr|friend|manager|recruiter|alternate)\b/ },
    { k: 'phone', re: /\b(phone|mobile|telephone|cell|contact number|whats ?app)\b/, avoid: /\b(country code|extension|alternate)\b/ },
    { k: 'linkedin', re: /\b(linkedin|linked in)\b/ },
    { k: 'github', re: /\b(github|git hub|gitlab)\b/ },
    { k: 'twitter', re: /\b(twitter|x handle)\b/ },
    { k: 'portfolio', re: /\b(portfolio|personal (site|website)|blog|website|other url|web ?site)\b/, avoid: /\b(company|employer)\b/ },
    { k: 'addressLine2', re: /\b(address line 2|apartment|apt|suite|unit|floor)\b/ },
    { k: 'addressLine1', re: /\b(address|street|address line 1)\b/, avoid: /\b(email|ip|city|state|zip|postal|country|line 2)\b/ },
    { k: 'city', re: /\b(city|town)\b/, avoid: /\b(state|country)\b/ },
    { k: 'state', re: /\b(state|province|region)\b/, avoid: /\b(united states)\b/ },
    { k: 'postalCode', re: /\b(zip|postal|postcode|pin ?code)\b/ },
    { k: 'citizenship', re: /\b(citizenship|nationality|citizen of)\b/ },
    { k: 'country', re: /\b(country)\b/, avoid: /\b(code)\b|\b(authoriz|authoris|sponsor|visa|work permit|eligible to work|right to work)/ },
    { k: 'city', re: /\b(current location|where are you (based|located)|location)\b/ },
    { k: 'over18', re: /\b(18 (years )?(or older|years of age|\+)|at least 18|over (the age of )?18|legal age|minimum age)\b/ },
    { k: 'previouslyWorkedHere', re: /\b(previously (worked|employed|been employed)|former(ly)? (employee|employed)|worked (for|at|with) (us|this company|the company) (before|previously)|ever (worked|been employed)|prior employment with|previously worked)\b/ },
    { k: 'relativesHere', re: /\b(relatives?|family members?|immediate family)\b/, avoid: /\b(emergency)\b/ },
    { k: 'currentlyEmployed', re: /\b(currently|presently) (employed|working)\b/ },
    { k: 'currentCompany', re: /\b(current (company|employer)|present (company|employer)|company name|employer|organisation|organization|org)\b/, avoid: /\b(why|about us|know about|target)\b/ },
    { k: 'currentTitle', re: /\b(current (title|role|designation|position)|job title|designation|your title)\b/, avoid: /\b(desired|applying|interested in)\b/ },
    { k: 'skills', re: /\b(skills?|tech(nical)? stack|technologies|competenc|proficien|programming languages)\b/ },
    { k: 'languages', re: /\b(languages? (spoken|known|you speak)|spoken languages?|language proficiency)\b/, avoid: /programming/ },
    { k: 'totalExperience', re: /\b(years? of (relevant )?experience|total experience|overall experience|experience \(years\)|yoe)\b/, avoid: /\b(experience|years?)\b.*\b(with|using)\b/ },
    { k: 'noticePeriod', re: /\b(notice period|last working day|how soon can you join|joining time|serving notice)\b/ },
    { k: 'currentCtc', re: /\b(current|present|existing) (ctc|salary|compensation|package|pay|base|remuneration)\b|\bpresent salary\b/ },
    { k: 'expectedCtc', re: /\b(expected|desired|target|preferred) (ctc|salary|compensation|package|pay|base|remuneration|annual)\b|\bsalary (expectation|requirement)s?\b|\b(compensation|pay) expectation/ },
    { k: 'remoteOk', re: /\b(open to remote|remote work|work remotely)\b/ },
    { k: 'willingToTravel', re: /\b(willing to travel|able to travel|open to travel|travel (requirement|percentage|up to)|% travel|travel \d+%?)\b/, avoid: /\b(reimburse|expense|account|allowance|insurance|leisure)\b/ },
    { k: 'startDate', re: /\b(start date|available|availability|when can you start|earliest start|notice)\b/ },
    { k: 'school', re: /\b(school|college|university|institute|institution|alma mater)\b/, avoid: /high school|secondary/ },
    { k: 'degree', re: /\b(degree|qualification|education level|highest (level of )?education|level of education)\b/ },
    { k: 'fieldOfStudy', re: /\b(field of study|major|discipline|specialization|specialisation|branch|stream)\b/ },
    { k: 'gradYear', re: /\b(graduation|grad year|year of passing|passing year|completion year|class of)\b/ },
    { k: 'gpa', re: /\b(gpa|cgpa|percentage|aggregate|marks)\b/ },
    { k: 'workAuthorization', re: /\b(authoriz|authoris|legally (allowed|entitled|eligible)|right to work|work permit|eligible to work)/ },
    { k: 'sponsorship', re: /\b(sponsor|visa\b)/ },
    { k: 'relocate', re: /\b(relocat|willing to move|open to moving)/ },
    { k: 'todayDate', re: /\b(today s date|date signed|signature date|date of (application|signing|submission)|current date)\b/ },
    { k: 'dob', re: /\b(date of birth|dob|birth ?date)\b/ },
    { k: 'gender', re: /\b(gender|sex)\b/ },
    { k: 'pronouns', re: /\b(pronoun)\b/ },
    { k: 'hispanic', re: /\b(hispanic|latino|latinx)\b/ },
    { k: 'race', re: /\b(race|ethnic)\b/ },
    { k: 'veteran', re: /\b(veteran|military)/ },
    { k: 'disability', re: /\b(disabilit)/ },
    { k: 'referralSource', re: /\b(how did you (hear|find)|referral source|source|where did you find)\b/, avoid: /open source/ },
    { k: 'coverLetter', re: /\b(cover letter|why (do you )?(want|are you|this)|tell us (about|why)|anything else|additional information|message|motivation|note to (the )?(team|hiring))\b/ },
    { k: 'summary', re: /\b(summary|about (you|yourself)|introduce yourself|bio|profile)\b/ },
    { k: 'resume', re: /\b(resume|cv|curriculum vitae|upload)\b/ }
  ];

  // Fields that belong to the page furniture rather than to an application.
  const NOISE_LABEL = /\b(search|filter|sort by|newsletter|subscribe|unsubscribe|sign ?in|log ?in|username|password|coupon|promo code|captcha)\b/;
  const NOISE_CONTAINER = 'header,nav,footer,[role="search"],[role="navigation"],[role="banner"],[role="contentinfo"]';

  // A box the page needs you to have read, not a question about you. Ticking one of
  // these on your behalf is the one thing this extension must never do.
  // The truncated stems (certif, acknowledg, declar, notif) are prefixes on purpose:
  // "certify", "certification" and "certifying" are all the same promise.
  const CONSENT = /\b(agree|terms|privacy|consent|certif|acknowledg|accept|polic(y|ies)|subscribe|newsletter|notif|signature|declar|attest|understand|opt in|receive|updates|alerts|marketing|confirm|true and (complete|correct)|accurate|read (and|the)|permission|background check)/;
  const CONSENT_QUESTION = /\b(agree|terms|consent|certif|acknowledg)/;

  const norm = s => (s || '').toString().toLowerCase().replace(/[_\-\/]+/g, ' ').replace(/[^a-z0-9+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Attribute names are written for machines: "phoneNumber" is two words, and only
  // an attribute may be split that way — a human label like "iPhone" must not be.
  const normAttr = s => norm((s || '').toString().replace(/([a-z0-9])([A-Z])/g, '$1 $2'));
  const tidy = s => (s || '').toString().replace(/\s+/g, ' ').trim();

  const rootOf = el => {
    const r = el.getRootNode ? el.getRootNode() : null;
    return r && (r.getElementById || r.querySelector) ? r : document;
  };
  const byId = (el, id) => {
    if (!id) return null;
    const root = rootOf(el);
    return root.getElementById ? root.getElementById(id) : root.querySelector(`[id="${CSS.escape(id)}"]`);
  };

  const attr = (el, name) => el.getAttribute?.(name) || '';
  const role = el => (attr(el, 'role') || '').toLowerCase();

  const isCombobox = el => role(el) === 'combobox' ||
    (attr(el, 'aria-autocomplete') === 'list' && el.hasAttribute('aria-expanded'));

  // ---- collector -------------------------------------------------------------

  const CONTROL_SEL = 'input:not([type=hidden]),select,textarea,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"],[role="textbox"],[role="combobox"],[aria-haspopup="listbox"],[role="radio"],[role="checkbox"],[role="switch"],button[aria-pressed]';

  const SKIP_TYPES = new Set(['password', 'submit', 'button', 'reset', 'image', 'search']);

  // Walks the light DOM and every open shadow root, in document order. Our own
  // surfaces are shadow hosts too, so they are stepped over by id.
  // Every shadow root the last walk went through, so looking a field back up by
  // handle does not have to sweep the whole document again.
  let shadowRoots = [];

  function collectFields(root = document) {
    const out = [];
    const seen = new Set();
    const walk = node => {
      for (const el of node.querySelectorAll('*')) {
        if (el.id && el.id.startsWith('__job-autofill')) continue;
        if (el.matches(CONTROL_SEL) && !seen.has(el)) { seen.add(el); out.push(el); }
        if (el.shadowRoot) { shadowRoots.push(el.shadowRoot); walk(el.shadowRoot); }
      }
    };
    walk(root);
    return out;
  }

  function kindOf(el) {
    const tag = el.tagName;
    const type = (el.type || '').toLowerCase();
    if (tag === 'INPUT') {
      if (type === 'file') return 'file';
      if (type === 'radio') return 'radio';
      if (type === 'checkbox') return 'checkbox';
      if (isCombobox(el)) return 'combobox-input';
      return 'text';
    }
    if (tag === 'SELECT') return 'select';
    if (tag === 'TEXTAREA') return 'textarea';
    const r = role(el);
    if (r === 'radio' && !el.querySelector('input[type=radio]')) return 'aria-radio';
    if ((r === 'checkbox' || r === 'switch') && !el.querySelector('input[type=checkbox]')) return 'aria-checkbox';
    if (tag === 'BUTTON' && el.hasAttribute('aria-pressed')) return 'pressed';
    if (r === 'combobox' || attr(el, 'aria-haspopup') === 'listbox') return 'dropdown';
    if (el.hasAttribute('contenteditable') || r === 'textbox') return 'editable';
    return 'text';
  }

  // ---- visibility ------------------------------------------------------------

  const shown = el => {
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none';
  };

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 && r.height < 2) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && st.opacity !== '0';
  }

  // A styled checkbox hides its real input under a drawn box: the input is a 1px
  // sliver at opacity 0, and what you actually click is the label around it.
  function isUsable(el) {
    if (el.type === 'hidden' || el.disabled) return false;
    if (el.readOnly && !isCombobox(el)) return false;
    const type = (el.type || '').toLowerCase();
    if (type === 'radio' || type === 'checkbox') {
      if (isVisible(el)) return true;
      const proxy = el.closest('label') || el.parentElement;
      return !!proxy && isVisible(proxy);
    }
    return isVisible(el);
  }

  // ---- labels ----------------------------------------------------------------

  // Text a node contributes on its own behalf: everything except the form controls
  // inside it (and the widgets whose *current value* is their own text, which is an
  // answer rather than a question).
  const OWN_TEXT_STRIP = 'input,select,textarea,button,script,style,svg,option,[role="combobox"],[aria-haspopup],[role="radio"],[role="checkbox"],[role="switch"],[role="listbox"],[role="textbox"],[contenteditable]';

  function ownText(node) {
    if (!node) return '';
    if (!node.querySelector(OWN_TEXT_STRIP)) return tidy(node.innerText ?? node.textContent);
    const clone = node.cloneNode(true);
    clone.querySelectorAll(OWN_TEXT_STRIP).forEach(n => n.remove());
    return tidy(clone.textContent);
  }

  // The text immediately before a control labels that control and nothing else.
  // Common in hand-rolled forms that never bothered with <label for>.
  function precedingLabelText(el) {
    // A sibling control has no text of its own, but it is not skipped over: text
    // on the far side of it names that control, not this one.
    let node = el.previousElementSibling;
    while (node && !tidy(node.textContent) && !node.matches(CONTROL_SEL)) node = node.previousElementSibling;
    if (!node || node.matches(CONTROL_SEL) || node.querySelector(CONTROL_SEL)) return '';
    const t = ownText(node);
    return t && t.length <= 120 ? t : '';
  }

  const BLOCKS = /^(DIV|P|SECTION|FIELDSET|UL|OL|LI|TABLE|TR|TD|FORM|H1|H2|H3|H4|H5|H6|LABEL)$/;

  // "<input> Yes<br><input> No" — the option's name is the text sitting after it,
  // stopping the moment another control or a line break takes over.
  function followingText(el) {
    let out = '';
    for (let n = el.nextSibling; n; n = n.nextSibling) {
      if (n.nodeType === 3) { out += n.textContent; continue; }
      if (n.nodeType !== 1) continue;
      if (n.tagName === 'BR' || BLOCKS.test(n.tagName)) break;
      if (n.matches(CONTROL_SEL) || n.querySelector(CONTROL_SEL)) break;
      out += n.textContent;
      if (out.trim().length > 80) break;
    }
    return tidy(out).slice(0, 80);
  }

  const labelFor = el => (el.id ? byId(el, el.id) && rootOf(el).querySelector(`label[for="${CSS.escape(el.id)}"]`) : null);

  const ariaLabelledText = el => {
    const ids = attr(el, 'aria-labelledby');
    if (!ids) return '';
    return tidy(ids.split(/\s+/).map(id => ownText(byId(el, id))).filter(Boolean).join(' '));
  };

  // The single best human-readable label for one option. Radio and checkbox
  // options live or die by this: it must be "Yes", never the whole question.
  function optionLabelText(el) {
    const kind = kindOf(el);
    const tries = [
      () => ownText(el.closest('label')),
      () => ownText(labelFor(el)),
      () => tidy(attr(el, 'aria-label')),
      () => ariaLabelledText(el),
      () => (kind.startsWith('aria-') || kind === 'pressed' ? tidy(el.innerText ?? el.textContent) : ''),
      () => followingText(el),
      () => precedingLabelText(el),
      () => tidy(el.value)
    ];
    for (const t of tries) {
      const v = t();
      if (v) return v.slice(0, 200);
    }
    return '';
  }

  // Every text that could be this field's own name, best first. The caller tries
  // each against the rules in turn, so a placeholder of "First" can beat a
  // neighbouring "Name" while a real <label> still beats a placeholder.
  function labelCandidates(el) {
    const out = [];
    const push = t => { if (t) out.push(tidy(t).slice(0, 200)); };
    push(ownText(el.closest('label')));
    push(ownText(labelFor(el)));
    push(attr(el, 'aria-label'));
    push(ariaLabelledText(el));
    push(el.placeholder);
    // An ARIA widget or a toggle button carries its own name as its inner text,
    // and that name outranks anything sitting near it on the page.
    const kind = kindOf(el);
    if (kind.startsWith('aria-') || kind === 'pressed') push(tidy(el.innerText ?? el.textContent));
    push(precedingLabelText(el));
    push(attr(el, 'title'));
    push(attr(el, 'data-qa'));
    push(attr(el, 'data-automation-id'));
    push(el.name);
    push(el.id);
    return out.filter((v, i, a) => a.indexOf(v) === i);
  }

  const ownLabelText = el => labelCandidates(el)[0] || '';

  // Only the sources that are unambiguously about this one field count as its own
  // name: placeholders, titles and attribute names are too often generic to be
  // trusted to veto the question written on the wrapper.
  const MARKER_ONLY = /^(\W*|required|optional|answer|response|your answer|value|text|input)$/i;
  function ownName(el) {
    const t = [ownText(el.closest('label')), ownText(labelFor(el)), attr(el, 'aria-label'), ariaLabelledText(el)]
      .map(tidy).find(Boolean) || '';
    return MARKER_ONLY.test(t) ? '' : t;
  }

  // Descriptive text from the field's own wrapper. Stops at any ancestor that holds
  // a second control — that text describes a group, not this field — which is what
  // keeps an unlabelled input from adopting a neighbour's label.
  function wrapperText(el) {
    let node = el.parentElement;
    for (let i = 0; i < 4 && node; i++, node = node.parentElement) {
      if (/^(FORM|BODY|MAIN|HTML)$/.test(node.tagName)) break;
      if (node.querySelectorAll(CONTROL_SEL).length > 1) break;
      const t = ownText(node);
      if (t && t.length < 200) return t;
    }
    return '';
  }

  // ---- groups ----------------------------------------------------------------

  const sameKind = (el, kind) => kindOf(el) === kind;

  function nativeGroupByName(el, kind) {
    if (!el.name) return null;
    const found = [...rootOf(el).querySelectorAll(`input[name="${CSS.escape(el.name)}"]`)]
      .filter(x => sameKind(x, kind));
    return found.length >= 2 ? found : null;
  }

  // No shared name: fall back to the smallest ancestor that holds nothing but boxes
  // of this kind. That is how a hand-rolled "pick your skills" block is written.
  function groupByAncestor(el, kind, match) {
    let node = el.parentElement;
    for (let i = 0; i < 4 && node; i++, node = node.parentElement) {
      if (/^(BODY|MAIN|HTML)$/.test(node.tagName)) break;
      const controls = [...node.querySelectorAll(CONTROL_SEL)];
      if (controls.length >= 2 && controls.every(match)) return controls;
    }
    return null;
  }

  function groupOf(el, kind) {
    if (kind === 'radio') {
      const g = el.name
        ? [...rootOf(el).querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)]
        : [el];
      return g.length ? g : [el];
    }
    if (kind === 'checkbox' || kind === 'aria-checkbox') {
      const byName = kind === 'checkbox' ? nativeGroupByName(el, kind) : null;
      if (byName) return byName;
      const named = kind === 'aria-checkbox' && el.getAttribute?.('name');
      if (named) {
        const g = [...rootOf(el).querySelectorAll(`[name="${CSS.escape(named)}"]`)].filter(x => sameKind(x, kind));
        if (g.length >= 2) return g;
      }
      return groupByAncestor(el, kind, c => sameKind(c, kind)) || [el];
    }
    if (kind === 'aria-radio') {
      const rg = el.closest('[role=radiogroup]');
      if (rg) return [...rg.querySelectorAll('[role=radio]')];
      const sibs = el.parentElement ? [...el.parentElement.querySelectorAll('[role=radio]')] : [];
      return sibs.length ? sibs : [el];
    }
    if (kind === 'pressed') {
      const sibs = el.parentElement ? [...el.parentElement.querySelectorAll('button[aria-pressed]')] : [];
      return sibs.length >= 2 ? sibs : [el];
    }
    return [el];
  }

  const GROUPED = new Set(['radio', 'checkbox', 'aria-radio', 'aria-checkbox', 'pressed']);

  // Every field the engine works on is a target: one control, or one group of
  // options treated as a single question. `anchor` is what everything else keys on.
  function targetFor(el) {
    const kind = kindOf(el);
    if (!GROUPED.has(kind)) return { el, kind, anchor: el };
    const nodes = groupOf(el, kind);
    const items = nodes.map(n => ({ el: n, text: optionLabelText(n) }));
    return { el, kind, items, anchor: items[0]?.el || el };
  }

  // The question a group of options is answering, read from the smallest ancestor
  // that contains the whole group and nothing but it.
  function groupQuestion(target) {
    const items = target.items || [];
    if (!items.length) return '';
    const set = new Set(items.map(i => i.el));
    const parts = [];
    let node = items[0].el.parentElement;
    for (let i = 0; i < 8 && node; i++, node = node.parentElement) {
      if (/^(BODY|MAIN|HTML)$/.test(node.tagName)) break;
      if (!items.every(it => node.contains(it.el))) continue;
      const controls = [...node.querySelectorAll(CONTROL_SEL)];
      if (!controls.length || !controls.every(c => set.has(c))) continue;
      const t = ownText(node);
      if (t && t.length < 300) { parts.push(t); break; }
    }
    const holder = items[0].el.closest('[role=radiogroup],fieldset');
    if (holder) {
      const lb = ariaLabelledText(holder);
      if (lb) parts.push(lb);
      const al = tidy(attr(holder, 'aria-label'));
      if (al) parts.push(al);
      const legend = holder.querySelector('legend');
      if (legend) parts.push(ownText(legend));
    }
    return tidy([...new Set(parts.filter(Boolean))].join(' ')).slice(0, 300);
  }

  // The label a person would read as this target's name.
  function displayLabel(target) {
    if (target.items) return groupQuestion(target) || target.items[0]?.text || '';
    return ownLabelText(target.el) || tidy(wrapperText(target.el)).slice(0, 160);
  }

  // Everything that could possibly be about this field, as one normalised blob.
  // Used only as the last resort, and for the teach-badge's site rule.
  function contextFor(el) {
    const target = targetFor(el);
    const parts = [];
    const push = t => { if (t) parts.push(tidy(t).slice(0, 200)); };
    labelCandidates(el).forEach(push);
    if (target.items) push(groupQuestion(target));
    push(el.closest('fieldset')?.querySelector('legend')?.innerText);
    push(attr(el, 'data-qa'));
    push(attr(el, 'data-automation-id'));
    push(wrapperText(el));
    // Machine-written names get camelCase split; the human text above must not.
    const machine = ['name', 'id', 'data-qa', 'data-automation-id']
      .map(a => (a === 'name' ? el.name : a === 'id' ? el.id : attr(el, a)))
      .filter(Boolean).map(normAttr);
    return norm(parts.join(' ')) + (machine.length ? ' ' + machine.join(' ') : '');
  }

  // ---- dates -----------------------------------------------------------------

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  const DATE_INPUTS = { date: 'YYYY-MM-DD', month: 'YYYY-MM', week: 'YYYY-Www', time: 'HH:MM', 'datetime-local': 'YYYY-MM-DDTHH:MM' };

  const pad = n => String(n).padStart(2, '0');
  const plausible = (y, m, d) => y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31;

  const todayParts = () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }; };
  const todayISO = () => { const t = todayParts(); return `${t.y}-${pad(t.m)}-${pad(t.d)}`; };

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

  // ---- country dial codes ----------------------------------------------------

  const DIAL_CODES = {
    'india': '+91', 'united states': '+1', 'canada': '+1', 'united kingdom': '+44',
    'australia': '+61', 'germany': '+49', 'france': '+33', 'singapore': '+65',
    'united arab emirates': '+971', 'netherlands': '+31', 'ireland': '+353',
    'spain': '+34', 'italy': '+39', 'brazil': '+55', 'japan': '+81', 'china': '+86',
    'pakistan': '+92', 'bangladesh': '+880', 'sri lanka': '+94', 'nepal': '+977',
    'philippines': '+63', 'mexico': '+52', 'sweden': '+46', 'switzerland': '+41',
    'poland': '+48', 'new zealand': '+64', 'south africa': '+27', 'israel': '+972',
    'nigeria': '+234', 'kenya': '+254'
  };

  const yearsSince = iso => {
    const t = parseDate(iso);
    if (!t) return null;
    const now = new Date();
    let age = now.getFullYear() - t.y;
    const before = now.getMonth() + 1 < t.m || (now.getMonth() + 1 === t.m && now.getDate() < t.d);
    return before ? age - 1 : age;
  };

  function resolve(key, profile, vars) {
    let v = profile[key];
    const blank = x => x === undefined || x === null || x === '';

    if (blank(v) && key === 'fullName') {
      v = [profile.firstName, profile.lastName].filter(Boolean).join(' ');
    }
    if (blank(v) && key === 'firstName' && profile.fullName) {
      v = profile.fullName.split(' ')[0];
    }
    if (blank(v) && key === 'lastName' && profile.fullName) {
      const p = profile.fullName.split(' ');
      v = p.length > 1 ? p[p.length - 1] : '';
    }
    if (blank(v) && key === 'todayDate') v = todayISO();
    if (blank(v) && key === 'phoneCountryCode') {
      const lead = String(profile.phone || '').match(/^\s*\+(\d{1,3})/);
      v = lead ? '+' + lead[1] : DIAL_CODES[norm(profile.country)] || '';
    }
    if (blank(v) && key === 'over18' && profile.dob) {
      const age = yearsSince(profile.dob);
      if (age !== null) v = age >= 18 ? 'Yes' : 'No';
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

  const DATE_KEYS = new Set(['dob', 'startDate', 'todayDate']);
  // "MM/DD/YYYY" and nothing else: a placeholder made only of date letters is an
  // instruction about format, not an example answer.
  const DATE_FORMAT_HINT = /^[mdy\s\/.\-]+$/i;

  const renderDate = (t, fmt) => fmt
    .replace(/YYYY/g, String(t.y))
    .replace(/YY/g, String(t.y).slice(-2))
    .replace(/MM/g, pad(t.m)).replace(/M/g, String(t.m))
    .replace(/DD/g, pad(t.d)).replace(/D/g, String(t.d));

  function valueFor(el, want, key) {
    const type = (el.type || '').toLowerCase();
    if (type in DATE_INPUTS) return writeableDate(want, type);
    if (type === 'number') {
      const m = String(want).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
      return m ? m[0] : '';
    }
    let out = String(want);
    if (key && DATE_KEYS.has(key) && el.tagName === 'INPUT') {
      const hint = tidy(el.placeholder);
      if (hint && DATE_FORMAT_HINT.test(hint) && /[md]/i.test(hint)) {
        const t = parseDate(out);
        if (t) out = renderDate(t, hint.toUpperCase());
      }
    }
    if (el.maxLength > 0 && out.length > el.maxLength) out = out.slice(0, el.maxLength);
    return out;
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

  const POINTER = new Set(['pointerdown', 'pointerup']);

  function mouseSequence(el) {
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'click']) {
      const init = { bubbles: true, cancelable: true, view: window, button: 0 };
      try {
        if (POINTER.has(type) && typeof PointerEvent === 'function') {
          el.dispatchEvent(new PointerEvent(type, { ...init, pointerType: 'mouse', isPrimary: true }));
        } else {
          el.dispatchEvent(new MouseEvent(type, init));
        }
      } catch {
        try { el.dispatchEvent(new MouseEvent(type, init)); }
        catch { el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true })); }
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
  // "Prefer not to say" is neither a yes nor a no; read as a "no" it would answer
  // a disability question with a refusal to answer it.
  const DECLINE = /\b(prefer not|decline|do not wish|don t wish|rather not|not to (say|answer|disclose|self identify)|choose not|wish not|no answer)\b/;

  // Yes/No answers are the ones a wrong guess hurts most, so polarity is a veto,
  // never a score: an option that means the opposite can never win.
  function polarity(text) {
    const t = norm(text);
    if (!t) return 0;
    if (DECLINE.test(t)) return 0;
    if (NEGATIVE.test(t)) return -1;
    if (AFFIRMATIVE.test(t)) return 1;
    return 0;
  }

  // ---- synonyms --------------------------------------------------------------

  const SYNONYM_GROUPS = [
    ['united states', 'usa', 'us', 'u s a', 'united states of america', 'america'],
    ['united kingdom', 'uk', 'great britain', 'britain', 'england'],
    ['united arab emirates', 'uae'],
    ['south korea', 'korea republic of', 'republic of korea', 'korea'],
    ['netherlands', 'the netherlands', 'holland'],
    ['czech republic', 'czechia'],
    ['russia', 'russian federation'],
    ['vietnam', 'viet nam'],
    ['male', 'man'],
    ['female', 'woman'],
    ['non binary', 'nonbinary']
  ];

  const US_STATES = {
    alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
    colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA',
    hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
    kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD',
    massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO',
    montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
    'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH',
    oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
    'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
    virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
    'district of columbia': 'DC'
  };

  const CA_PROVINCES = {
    alberta: 'AB', 'british columbia': 'BC', manitoba: 'MB', 'new brunswick': 'NB',
    'newfoundland and labrador': 'NL', 'nova scotia': 'NS', ontario: 'ON',
    'prince edward island': 'PE', quebec: 'QC', saskatchewan: 'SK',
    'northwest territories': 'NT', nunavut: 'NU', yukon: 'YT'
  };

  const DEGREE_FAMILIES = [
    { re: /\b(ph ?d|doctor|doctorate)\b/, forms: ['doctorate', 'phd', 'ph d', 'doctoral degree', 'doctor of philosophy'] },
    { re: /\b(m ?tech|m ?e|m ?sc|m ?s|m ?a|mba|mca|m ?com|master|pgdm)\b/, forms: ["master s degree", 'masters degree', "master s", 'masters', 'master', 'post graduate', 'graduate degree'] },
    { re: /\b(b ?tech|b ?e|b ?sc|b ?s|b ?a|bba|bca|b ?com|bachelor)\b/, forms: ["bachelor s degree", 'bachelors degree', "bachelor s", 'bachelors', 'bachelor', 'undergraduate'] },
    { re: /\b(associate|a ?a|a ?s)\b/, forms: ["associate s degree", 'associates degree', 'associate degree', 'associate'] },
    { re: /\b(high school|hsc|12th|secondary|intermediate)\b/, forms: ['high school', 'high school diploma', 'secondary school', 'hsc'] },
    { re: /\bdiploma\b/, forms: ['diploma', 'certificate'] }
  ];

  const CODE_TO_COUNTRY = Object.entries(DIAL_CODES).reduce((m, [c, code]) => {
    (m[code] = m[code] || []).push(c);
    return m;
  }, {});

  // Every other way of saying the same thing, so an option list written in one
  // vocabulary can still be matched by a record written in another.
  function alternatives(want) {
    const w = norm(want);
    if (!w) return [];
    const out = new Set([String(want)]);
    const add = x => { if (x) out.add(x); };

    for (const group of SYNONYM_GROUPS) {
      if (group.includes(w)) group.forEach(add);
    }
    if (US_STATES[w]) add(US_STATES[w]);
    if (CA_PROVINCES[w]) add(CA_PROVINCES[w]);
    for (const [name, abbr] of [...Object.entries(US_STATES), ...Object.entries(CA_PROVINCES)]) {
      if (w === norm(abbr)) add(name);
    }
    for (const fam of DEGREE_FAMILIES) {
      if (fam.re.test(w)) { fam.forms.forEach(add); break; }
    }
    const code = String(want).trim().match(/^\+?(\d{1,3})$/);
    const plus = code ? '+' + code[1] : (String(want).match(/\+\d{1,3}/) || [])[0];
    if (plus && CODE_TO_COUNTRY[plus]) { add(plus); CODE_TO_COUNTRY[plus].forEach(add); }
    if (DIAL_CODES[w]) add(DIAL_CODES[w]);

    return [...out];
  }

  function scoreOption(text, want) {
    const t = norm(text), w = norm(want);
    if (!t || !w) return 0;
    if (t === w) return 100;

    const tw = words(t), ww = words(w);
    const tset = new Set(tw);
    const wanted = ww.filter(x => !STOP.has(x));
    const offered = tw.filter(x => !STOP.has(x));

    // "Yes" inside "Yes, I am authorized to work" — whole words only, so "Male"
    // can no longer be read out of "Female".
    if (ww.every(x => hasWord(tset, x))) {
      if (ww.length === tw.length) return 96;
      // The more of the option is about what we asked for, the better the fit.
      return 78 + 14 * (wanted.length / Math.max(offered.length, 1));
    }
    const wset = new Set(ww);
    if (tw.every(x => hasWord(wset, x))) return 84 + 10 * (offered.length / Math.max(wanted.length, 1));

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
    // With no direction to match, every option with no direction of its own — a
    // "Decline to answer" among them — would come back equal. Nothing is safer.
    if (!wantPolarity) return null;
    const w = norm(want);
    const same = candidates.filter(c => polarity(c.text) === wantPolarity);
    if (!same.length) return null;
    return same.find(c => norm(c.text) === w)
      || same.find(c => new RegExp(`^(yes|no)\\b`).test(norm(c.text)))
      || same.slice().sort((a, b) => norm(a.text).length - norm(b.text).length)[0];
  }

  // ---- numeric ranges --------------------------------------------------------

  const UNIT_DAYS = { year: 365, yr: 365, years: 365, yrs: 365, month: 30, months: 30, mo: 30, mos: 30, week: 7, weeks: 7, wk: 7, wks: 7, day: 1, days: 1 };
  const UNIT_RE = /\b(years?|yrs?|months?|mos?|weeks?|wks?|days?)\b/;

  const unitDays = u => UNIT_DAYS[u] || (u ? UNIT_DAYS[u.replace(/s$/, '')] : 0) || 0;

  function parseQuantity(text) {
    const t = norm(text);
    if (!t) return null;
    if (/\b(immediate|immediately|none|nil|now)\b/.test(t)) return { n: 0, unit: '' };
    const m = t.match(/(\d+(?:\.\d+)?)/);
    if (!m) return null;
    const u = (t.match(UNIT_RE) || [])[1] || '';
    return { n: parseFloat(m[1]), unit: u };
  }

  // Reads an option as an interval on the number line: "2-4 years", "8+", "Less
  // than 1 year", "Immediate". Everything is converted to days when any side of
  // the comparison names a unit, so "30 days" can meet "1 month".
  function parseRange(text) {
    // norm() flattens "2-4" to "2 4", so the range shape is read off the raw text
    // and only the words are normalised.
    const raw = tidy(text).toLowerCase();
    const t = norm(text);
    if (!t) return null;
    const unit = (t.match(UNIT_RE) || [])[1] || '';
    if (/\b(immediate|immediately|none|nil)\b/.test(t)) return { lo: 0, hi: 0, unit };
    const nums = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (!nums.length) return null;
    const span = raw.match(/(\d+(?:\.\d+)?)\s*(?:-|–|—|to|and)\s*(\d+(?:\.\d+)?)/);
    if (span) return { lo: Number(span[1]), hi: Number(span[2]), unit };
    if (/\+/.test(raw) || /\b(more than|over|above|greater than|at least|minimum)\b/.test(t)) {
      return { lo: nums[0], hi: Infinity, unit };
    }
    if (/\b(less than|under|up to|below|fewer than|at most|maximum|within)\b/.test(t)) {
      return { lo: 0, hi: nums[0], unit };
    }
    return { lo: nums[0], hi: nums[0], unit };
  }

  // When no option's words match, the numbers still can: "3" belongs in "2-4 years".
  function pickByQuantity(candidates, want) {
    const q = parseQuantity(want);
    if (!q) return null;
    const ranges = candidates
      .map(c => ({ c, r: parseRange(c.text) }))
      .filter(x => x.r);
    if (!ranges.length) return null;

    // Only convert to days when somebody actually said which unit they meant.
    const anyUnit = q.unit || ranges.some(x => x.r.unit);
    const scale = u => (anyUnit ? unitDays(u || q.unit || 'year') || 1 : 1);
    const value = q.n * scale(q.unit);

    let best = null, bestGap = Infinity;
    for (const { c, r } of ranges) {
      const k = scale(r.unit);
      const lo = r.lo * k, hi = r.hi === Infinity ? Infinity : r.hi * k;
      if (value >= lo && value <= hi) {
        // A tie inside two overlapping ranges goes to the wider, later option.
        if (bestGap > 0 || !best) { best = c; bestGap = 0; }
        continue;
      }
      if (bestGap === 0) continue;
      const gap = value < lo ? lo - value : value - hi;
      const tolerance = Math.max(Math.abs(value) * 0.25, 0.25);
      if (gap <= tolerance && (gap < bestGap || (gap === bestGap && best && lo > 0))) { best = c; bestGap = gap; }
    }
    return best;
  }

  // Picks from a list of {text, value} candidates. Returns null unless one is both
  // over the bar and clearly ahead of the runner-up.
  function pickBest(candidates, want) {
    const wants = Array.isArray(want) ? want : [want];
    const forms = [...new Set(wants.flatMap(w => alternatives(w)))];
    const primary = String(wants[0] ?? '');
    const wantPolarity = polarity(primary);
    if (wantPolarity && BARE_YESNO.test(norm(primary))) return pickByPolarity(candidates, primary);

    let best = null, bestScore = 0, runnerUp = 0;
    for (const c of candidates) {
      if (wantPolarity && polarity(c.text) === -wantPolarity) continue;
      let s = 0;
      for (const f of forms) {
        s = Math.max(s, scoreOption(c.text, f), c.value ? scoreOption(c.value, f) : 0);
      }
      if (s > bestScore) { runnerUp = bestScore; bestScore = s; best = c; }
      else if (s > runnerUp) { runnerUp = s; }
    }
    if (best && bestScore >= OPTION_FLOOR && !(bestScore < 84 && bestScore - runnerUp < OPTION_MARGIN)) return best;

    const usable = wantPolarity
      ? candidates.filter(c => polarity(c.text) !== -wantPolarity)
      : candidates;
    return pickByQuantity(usable, primary);
  }

  // ---- undo ------------------------------------------------------------------

  // One entry per anchor, and the first registration wins: whatever the page looked
  // like before we touched it is the state undo has to put back, however many
  // retries happened after.
  const history = [];
  const undoKeys = new Set();

  function pushUndo(anchor, fn) {
    if (undoKeys.has(anchor)) return;
    undoKeys.add(anchor);
    history.push({ anchor, fn });
  }

  function resetUndo() {
    history.length = 0;
    undoKeys.clear();
  }

  // ---- writers ---------------------------------------------------------------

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

  function fillRadioGroup(target, want) {
    const items = target.items || [];
    const best = pickBest(items.map(i => ({ text: i.text, value: i.el.value, node: i.el })), want);
    if (!best) return false;
    best.node.click();
    if (!best.node.checked) { best.node.checked = true; fire(best.node); }
    return true;
  }

  const isConsent = (label, ctx) => CONSENT.test(norm(label)) || CONSENT.test(ctx || '');

  // A whole block of boxes headed "I agree to the following" is the same promise
  // spread over several lines, and is left alone for the same reason.
  const isConsentGroup = target => target.items && target.items.length > 1 &&
    CONSENT_QUESTION.test(norm(groupQuestion(target)));

  // A lone checkbox is a yes/no question written as a box. Ticking it says "yes" —
  // unless its own label is phrased as a denial, in which case ticking says "no".
  function fillCheckboxSingle(target, want, toggle) {
    const p = polarity(want);
    if (!p) return false;
    const label = optionLabelText(target.el);
    const negated = polarity(label) === -1;
    const desired = (p === 1) !== negated;
    const now = toggle.read(target.el);
    if (now === desired) return true;
    toggle.set(target.el, desired);
    // A widget that ignored the click has not answered the question.
    return toggle.read(target.el) === desired;
  }

  function fillCheckboxGroup(target, want, toggle) {
    let n = 0;
    for (const item of splitItems(want)) {
      const hit = pickBest(target.items.map(i => ({ text: i.text, value: i.el.value, node: i.el })), item);
      if (hit && !toggle.read(hit.node)) { toggle.set(hit.node, true); n++; }
    }
    return n > 0;
  }

  const nativeToggle = {
    read: el => !!el.checked,
    set: (el, on) => { el.click(); if (!!el.checked !== on) { el.checked = on; fire(el); } }
  };

  // mouseSequence already ends in a click event, so activating twice would toggle a
  // switch straight back to where it started.
  const ariaToggle = {
    read: el => attr(el, 'aria-checked') === 'true' || attr(el, 'aria-pressed') === 'true',
    set: el => { mouseSequence(el); }
  };

  // An ARIA option only becomes the answer when the page's own handler says so, so
  // the click has to be verified rather than assumed.
  function clickAriaOption(target, want) {
    const best = pickBest(target.items.map(i => ({ text: i.text, value: attr(i.el, 'data-value'), node: i.el })), want);
    if (!best) return false;
    mouseSequence(best.node);
    return ariaToggle.read(best.node);
  }

  // ---- dropdowns -------------------------------------------------------------

  const LIST_SEL = '[role="listbox"],[role="menu"]';
  const ITEM_SEL = '[role="option"],[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"]';

  const listShown = list => !!list && !list.hidden && shown(list);

  const listItems = list => {
    const found = [...list.querySelectorAll(ITEM_SEL)];
    return (found.length ? found : [...list.querySelectorAll('li')])
      .filter(o => attr(o, 'aria-disabled') !== 'true');
  };

  const readItems = list => listItems(list).map(o => ({
    text: tidy(o.innerText ?? o.textContent), value: attr(o, 'data-value'), node: o
  }));

  // A list sitting in the page's own furniture belongs to the site, not to the
  // field — unless the field's form is inside that furniture, which is how a few
  // one-question pages are actually built.
  const isPageFurniture = (list, el) => {
    const box = list.closest?.(NOISE_CONTAINER);
    if (!box) return false;
    const form = el.form || el.closest?.('form');
    return !(form && box.contains(form));
  };

  // The list this control drives, if it is on screen. A widget that says which list
  // is its own is believed; anything else has to have appeared because we clicked —
  // a list that was already open is somebody else's, and clicking into it would be
  // answering a question nobody asked.
  function findOpenList(el, before) {
    const named = byId(el, attr(el, 'aria-controls') || attr(el, 'aria-owns'));
    if (named && listShown(named) && listItems(named).length) return named;

    const roots = [rootOf(el), document];
    const lists = [];
    for (const r of roots) {
      for (const l of r.querySelectorAll(LIST_SEL)) if (!lists.includes(l)) lists.push(l);
    }
    const usable = lists.filter(l => listShown(l) && listItems(l).length && !isPageFurniture(l, el));
    return usable.find(l => !before?.has(l)) || null;
  }

  const snapshotList = list => list && ({
    list, hidden: list.hidden, display: list.style.display
  });

  function restoreList(el, snap, expanded) {
    el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape', code: 'Escape' }));
    if (snap?.list) {
      snap.list.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape', code: 'Escape' }));
      if (listShown(snap.list)) {
        snap.list.hidden = snap.hidden;
        snap.list.style.display = snap.display;
      }
    }
    if (expanded === null) el.removeAttribute('aria-expanded');
    else if (expanded !== undefined) el.setAttribute('aria-expanded', expanded);
  }

  // Opens a button/div dropdown the way a person would, and always leaves it the
  // way it was found when nothing in it was honest enough to click.
  async function openDropdown(el) {
    const beforeOpen = new Set();
    // Every list on the page is snapshotted shut before the click, because the one
    // the widget is about to open is exactly the one that is not open yet.
    const snaps = new Map();
    for (const r of [rootOf(el), document]) {
      for (const l of r.querySelectorAll(LIST_SEL)) {
        if (!snaps.has(l)) snaps.set(l, snapshotList(l));
        if (listShown(l)) beforeOpen.add(l);
      }
    }
    const expanded = el.hasAttribute('aria-expanded') ? attr(el, 'aria-expanded') : null;

    el.focus?.();
    mouseSequence(el);
    const list = await waitFor(() => findOpenList(el, beforeOpen), 700);
    return { list, close: () => restoreList(el, list && (snaps.get(list) || snapshotList(list)), expanded) };
  }

  async function fillDropdown(target, want) {
    const el = target.el;
    const { list, close } = await openDropdown(el);
    if (!list) { close(); return false; }
    const best = pickBest(readItems(list), want);
    if (!best) { close(); return false; }
    mouseSequence(best.node);
    return true;
  }

  // Reading a dropdown's options costs the same as filling it: open, read, close.
  async function peekDropdownOptions(target) {
    try {
      const { list, close } = await openDropdown(target.el);
      const options = list ? readItems(list).map(o => o.text).filter(Boolean).slice(0, 40) : [];
      close();
      return options;
    } catch { return []; }
  }

  // A dropdown resting on "Select one" has not been answered.
  const DROPDOWN_PLACEHOLDER = /^(select|choose|pick|please (select|choose)|none|n ?a)\b/i;

  function dropdownCurrent(el) {
    const t = tidy(el.innerText ?? el.textContent).replace(/[​‌‍﻿]/g, '').trim();
    if (!t) return '';
    if (/^[\s\-–—.…·]*$/.test(t)) return '';
    if (DROPDOWN_PLACEHOLDER.test(t)) return '';
    return t;
  }

  // ---- comboboxes ------------------------------------------------------------

  function listboxFor(el) {
    const named = byId(el, attr(el, 'aria-controls') || attr(el, 'aria-owns'));
    const list = named || el.closest('[role="combobox"]')?.parentElement?.querySelector('[role="listbox"]')
      || rootOf(el).querySelector('[role="listbox"]') || document.querySelector('[role="listbox"]');
    if (!list || list.hidden) return null;
    return list.querySelector('[role="option"]') ? list : null;
  }

  function listOptions(list) {
    return [...list.querySelectorAll('[role="option"]')]
      .filter(o => attr(o, 'aria-disabled') !== 'true')
      .map(o => ({ text: tidy(o.innerText ?? o.textContent), value: attr(o, 'data-value'), node: o }));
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

    let best = pickBest(listOptions(list), want);
    if (!best) {
      // Long lists are usually virtualised; typing is what loads the right slice.
      setter(el, String(want).slice(0, 60));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: String(want)[0] || 'a' }));
      list = (await waitFor(() => listboxFor(el), 700)) || list;
      best = pickBest(listOptions(list), want);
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
    attr(el, 'aria-multiselectable') === 'true' ||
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

  // ---- contenteditable -------------------------------------------------------

  function fireInput(el, text) {
    let ev;
    try {
      ev = new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text });
    } catch { ev = new Event('input', { bubbles: true }); }
    el.dispatchEvent(ev);
  }

  // Rich editors listen for the browser's own editing commands and ignore a
  // textContent assignment; plain ones do the opposite. Try the first, check, and
  // fall back to the second.
  function fillEditable(el, text) {
    el.focus?.();
    if (typeof document.execCommand === 'function') {
      try {
        document.execCommand('selectAll', false, null);
        document.execCommand('insertText', false, text);
      } catch { /* unsupported here; the fallback below covers it */ }
    }
    if (tidy(el.textContent) !== tidy(text)) {
      el.textContent = text;
      fireInput(el, text);
    }
    return tidy(el.textContent) === tidy(text);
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
  function currentValue(target) {
    const el = target.el;
    switch (target.kind) {
      case 'select': {
        const i = el.selectedIndex;
        const opt = i >= 0 ? el.options[i] : null;
        return !opt || isPlaceholderOption(opt, i) ? '' : el.value;
      }
      // A radio group with a choice made is answered. A checkbox group is a list you
      // add to: one box already ticked leaves the rest of the answer still to give.
      case 'radio':
        return (target.items || []).some(i => i.el.checked) ? 'checked' : '';
      case 'checkbox':
        return (target.items || []).length > 1 ? ''
          : (target.items || []).some(i => i.el.checked) ? 'checked' : '';
      case 'aria-radio': case 'pressed':
        return (target.items || []).some(i => ariaToggle.read(i.el)) ? 'checked' : '';
      case 'aria-checkbox':
        return (target.items || []).length > 1 ? ''
          : (target.items || []).some(i => ariaToggle.read(i.el)) ? 'checked' : '';
      case 'dropdown': return dropdownCurrent(el);
      case 'editable': return tidy(el.textContent);
      case 'file': return el.files?.length ? 'file' : '';
      default: return el.value;
    }
  }

  // ---- the dispatcher --------------------------------------------------------

  // Writes `want` into one target, whatever shape that target is, and records how
  // to put it back. Every writer in the engine goes through here.
  async function writeValue(target, want, opts = {}) {
    const { el, kind, anchor } = target;
    const ctx = opts.ctx ?? '';
    const key = opts.key ?? null;

    const restoreValue = node => {
      const before = node.value;
      return () => { setter(node, before); fire(node); };
    };
    const restoreChecked = items => {
      const before = items.map(i => ({ el: i.el, on: nativeToggle.read(i.el) }));
      return () => {
        let touched = null;
        for (const b of before) {
          if (!b.el.isConnected) continue;
          if (b.el.checked !== b.on) { b.el.checked = b.on; touched = b.el; }
        }
        if (touched) fire(touched);
      };
    };
    const restoreAria = items => {
      const before = items.map(i => ({ el: i.el, on: ariaToggle.read(i.el) }));
      return () => {
        for (const b of before) {
          if (b.el.isConnected && ariaToggle.read(b.el) !== b.on) ariaToggle.set(b.el);
        }
      };
    };

    switch (kind) {
      case 'select': {
        const undo = restoreValue(el);
        const before = el.multiple ? [...el.selectedOptions] : null;
        const ok = fillSelect(el, want);
        if (ok) pushUndo(anchor, el.multiple
          ? () => { [...el.options].forEach(o => { o.selected = before.includes(o); }); fire(el); }
          : undo);
        return ok;
      }
      case 'radio': {
        const undo = restoreChecked(target.items);
        const ok = fillRadioGroup(target, want);
        if (ok) pushUndo(anchor, undo);
        return ok;
      }
      case 'checkbox': {
        const single = (target.items || []).length < 2;
        if (single ? isConsent(optionLabelText(el), ctx) : isConsentGroup(target)) return false;
        const undo = restoreChecked(target.items);
        const ok = single
          ? fillCheckboxSingle(target, want, nativeToggle)
          : fillCheckboxGroup(target, want, nativeToggle);
        if (ok) pushUndo(anchor, undo);
        return ok;
      }
      case 'aria-checkbox': {
        const single = (target.items || []).length < 2;
        if (single ? isConsent(optionLabelText(el), ctx) : isConsentGroup(target)) return false;
        const undo = restoreAria(target.items);
        const ok = single
          ? fillCheckboxSingle(target, want, ariaToggle)
          : fillCheckboxGroup(target, want, ariaToggle);
        if (ok) pushUndo(anchor, undo);
        return ok;
      }
      case 'aria-radio': case 'pressed': {
        const undo = restoreAria(target.items);
        const ok = clickAriaOption(target, want);
        if (ok) pushUndo(anchor, undo);
        return ok;
      }
      case 'dropdown': {
        const before = dropdownCurrent(el);
        const ok = await fillDropdown(target, want);
        // Undoing a dropdown means reselecting what it used to say. From a
        // placeholder there is nothing to reselect, and reopening the widget just
        // to shut it again is a worse trespass than the answer left in place — so
        // that one reports itself unrestored rather than pretending.
        if (ok) pushUndo(anchor, () => {
          if (!before) return false;
          if (!el.isConnected || dropdownCurrent(el) === before) return;
          (async () => {
            const { list, close } = await openDropdown(el);
            const back = list && pickBest(readItems(list), before);
            if (back) mouseSequence(back.node); else close();
          })();
        });
        return ok;
      }
      case 'combobox-input': {
        // A skills picker is a combobox you use several times over, so the tag
        // writer — one item, commit, repeat — comes first when this is one.
        if (opts.tags) break;
        const undo = restoreValue(el);
        const ok = await fillCombobox(el, want);
        if (ok) pushUndo(anchor, undo);
        return ok;
      }
      case 'editable': {
        const before = el.innerHTML;
        const ok = fillEditable(el, String(want));
        if (ok) pushUndo(anchor, () => { el.innerHTML = before; fireInput(el, ''); });
        return ok;
      }
      case 'file': {
        return await fillFile(el, opts.profile || {}).catch(() => false);
      }
      default: break;
    }

    // Everything that writes text into a box ends up here: plain inputs, textareas,
    // and the tag widgets that only look like one box.
    if (opts.tags) {
      const undo = restoreValue(el);
      let ok = await withSubmitGuard(el, () => fillTags(el, want));
      if (!ok) {
        // Not a tag widget after all — a plain box wanting one comma-separated list.
        const v = valueFor(el, want, key);
        if (v !== null) { setter(el, v); fire(el); ok = el.value !== ''; }
      }
      if (ok) pushUndo(anchor, undo);
      return ok;
    }
    const undo = restoreValue(el);
    const v = valueFor(el, want, key);
    if (v === null) return false;
    setter(el, v);
    fire(el);
    const ok = el.value !== '' || v === '';
    if (ok) pushUndo(anchor, undo);
    return ok;
  }

  // ---- split date parts ------------------------------------------------------

  // A box is one third of a date only when that is the whole of what it is called:
  // "Month", "dateSectionDay", "dob year". "Day rate" merely contains the word, and
  // writing 15 into somebody's daily rate is worse than leaving it blank.
  // A bare "m", "d" or "y" is only ever trusted as a placeholder format hint; as a
  // name or id it is far more often a hand-rolled form's shorthand for anything.
  const DATE_PART_RE = { m: /^(mm|month)$|\smonth$/, d: /^(dd|day)$|\sday$/, y: /^(yyyy|yy|year)$|\syear$/ };
  const FORMAT_HINT = { mm: /^m{1,2}$/i, dd: /^d{1,2}$/i, yyyy: /^y{2,4}$/i };

  // "MM / DD / YYYY" as three boxes. None of them has a label of its own worth
  // matching, so the question lives on the block that holds all three.
  function datePartOf(el) {
    // Workday hangs "-input" off every automation id; it says nothing about which
    // third of the date this is, so it comes off before the name is read.
    const names = [attr(el, 'aria-label'), el.name, el.id, attr(el, 'data-automation-id')]
      .filter(Boolean).map(a => normAttr(a).replace(/ (input|field)$/, ''));
    // A placeholder that is nothing but a format hint says the part outright.
    const hint = tidy(attr(el, 'placeholder'));
    for (const [canon, re] of Object.entries(FORMAT_HINT)) if (re.test(hint)) names.push(canon);
    for (const part of ['m', 'd', 'y']) {
      if (names.some(n => DATE_PART_RE[part].test(n))) return part;
    }
    return null;
  }

  const DATE_PART_KEYS = new Set(['dob', 'startDate', 'todayDate']);

  function splitDateKey(el) {
    const part = datePartOf(el);
    if (!part) return null;
    let node = el.parentElement;
    for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
      if (/^(BODY|MAIN|HTML)$/.test(node.tagName)) break;
      // The block is the smallest ancestor with a heading of its own that holds the
      // date parts. A stray extra box in it (a reference number, say) is tolerated:
      // it simply takes no share of the date.
      const controls = [...node.querySelectorAll(CONTROL_SEL)];
      const parts = new Set(controls.map(datePartOf).filter(Boolean));
      if (!parts.size || controls.length > parts.size + 2) continue;
      const text = ownText(node);
      if (!text) continue;
      // A whole page section mentions dates for all sorts of reasons; only a short
      // heading is read as naming these boxes.
      if (text.length > 300) break;
      const key = matchRules(norm(text));
      if (key && (DATE_PART_KEYS.has(key) || (part === 'y' && key === 'gradYear'))) return { key, part };
      break;
    }
    return null;
  }

  const MONTH_ALTERNATIVES = t => [pad(t.m), String(t.m), MONTH_NAMES[t.m - 1], MONTH_NAMES[t.m - 1].slice(0, 3)];

  function fillDatePart(target, part, value) {
    const t = parseDate(value);
    if (!t) return false;
    if (target.kind === 'select') {
      const want = part === 'm' ? MONTH_ALTERNATIVES(t) : part === 'd' ? [pad(t.d), String(t.d)] : [String(t.y)];
      const opts = [...target.el.options].filter((o, i) => !isPlaceholderOption(o, i));
      const best = pickBest(opts.map(o => ({ text: o.text, value: o.value, node: o })), want);
      if (!best) return false;
      const undo = (before => () => { setter(target.el, before); fire(target.el); })(target.el.value);
      selectValue(target.el, best.node);
      pushUndo(target.anchor, undo);
      return true;
    }
    const text = part === 'm' ? pad(t.m) : part === 'd' ? pad(t.d) : String(t.y);
    const undo = (before => () => { setter(target.el, before); fire(target.el); })(target.el.value);
    setter(target.el, text);
    fire(target.el);
    if (target.el.value === '') return false;
    pushUndo(target.anchor, undo);
    return true;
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

  // Each candidate label is tried whole, best first, so the winner is the first
  // text that is genuinely about this field — not the first rule that matches
  // anything anywhere near it.
  function keyFromCandidates(el, target) {
    const cands = target.items ? [groupQuestion(target), ...labelCandidates(el)] : labelCandidates(el);
    for (const c of cands) {
      const k = matchRules(norm(c));
      if (k) return k;
    }
    for (const raw of [el.name, el.id, attr(el, 'data-qa'), attr(el, 'data-automation-id')]) {
      if (!raw) continue;
      const k = matchRules(normAttr(raw));
      if (k) return k;
    }
    return null;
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

  let handleSeq = 0;
  const tag = el => {
    const existing = el.getAttribute('data-jaf-id');
    if (existing) return Number(existing);
    const id = ++handleSeq;
    el.setAttribute('data-jaf-id', String(id));
    return id;
  };

  async function run(profile, settings, idBase = 0) {
    const vars = { company: detectCompany(), role: detectRole() };
    const overwrite = !!settings?.overwrite;
    shadowRoots = [];
    const elements = collectFields();
    const diag = { scanned: elements.length, visible: 0, matchedButEmpty: 0, alreadyFilled: 0, emptyKeys: [] };
    const seenAnchors = new Set();
    const filledForms = new Set();
    const filled = [];
    const filledFields = [];
    const unmatched = [];
    const open = [];
    handleSeq = idBase;
    resetUndo();
    let peeks = 0;

    const formOf = el => el.form || el.closest('form') || document.body;
    const recognised = new Map();
    const push = (target, extra) => {
      const d = describe(target, tag(target.anchor));
      open.push({ ...d, ...extra });
      return d;
    };

    for (const el of elements) {
      const type = (el.type || '').toLowerCase();
      if (el.tagName === 'INPUT' && SKIP_TYPES.has(type)) continue;
      if (type === 'file' ? el.disabled : !isUsable(el)) continue;
      diag.visible++;

      const target = targetFor(el);
      if (seenAnchors.has(target.anchor)) continue;
      seenAnchors.add(target.anchor);

      if (target.kind !== 'file' && currentValue(target) && !overwrite) {
        diag.alreadyFilled++;
        continue;
      }

      const ctx = contextFor(el);

      if (target.kind === 'file') {
        // A resume the page already holds is an answer; a second copy is not better.
        if (el.files?.length && !overwrite) { diag.alreadyFilled++; continue; }
        const attached = await writeValue(target, '', { profile, ctx });
        if (attached) {
          filled.push({ key: 'resume' });
          filledFields.push({ id: tag(target.anchor), key: 'resume', label: displayLabel(target) });
          filledForms.add(formOf(el));
          mark(el, 'ok');
        } else {
          unmatched.push(displayLabel(target) || 'Resume upload');
        }
        continue;
      }

      if (isNoiseField(el, ctx)) continue;

      let key = null;

      const ac = normAttr(attr(el, 'autocomplete')).split(' ').slice(-2).join(' ');
      const acLast = normAttr(attr(el, 'autocomplete')).split(' ').pop();
      if (AUTOCOMPLETE_MAP[ac]) key = AUTOCOMPLETE_MAP[ac];
      else if (acLast && AUTOCOMPLETE_MAP[acLast]) key = AUTOCOMPLETE_MAP[acLast];

      if (!key) {
        for (const rule of (profile.customRules || [])) {
          if (rule.match && ctx.includes(norm(rule.match))) { key = '__custom:' + rule.match; break; }
        }
      }
      // The field's own label is the only text guaranteed to be about this field.
      // Widening to the surrounding context is a fallback, not the first move —
      // otherwise a neighbour's "Contact number" beats this field's own "URL".
      if (!key) key = keyFromCandidates(el, target);

      // Three boxes making one date: each is only ever a month, a day or a year, so
      // it takes its share of the date rather than the whole of it — the question
      // itself is written above all three, and every one of them can see it.
      if (!key || DATE_PART_KEYS.has(key) || key === 'gradYear') {
        const split = splitDateKey(el);
        if (split) {
          const want = resolve(split.key, profile, vars);
          if (want && fillDatePart(target, split.part, want)) {
            filled.push({ key: split.key });
            filledFields.push({ id: tag(target.anchor), key: split.key, label: displayLabel(target) });
            filledForms.add(formOf(el));
            mark(el, 'ok');
            continue;
          }
        }
      }

      // A field with a real label of its own has already said what it is. That the
      // label matches no rule means we do not handle this question — not that the
      // question next to it is ours to answer here. Groups are exempt: their per-item
      // labels are options, and the question is read from the group as a whole.
      if (!key && (target.items || !ownName(el))) key = matchRules(ctx);

      if (!key) {
        if (target.kind === 'checkbox' && (target.items || []).length < 2) continue;
        unmatched.push(displayLabel(target));
        const extra = {};
        if (target.kind === 'dropdown' && peeks < 8) {
          peeks++;
          const options = await peekDropdownOptions(target);
          if (options.length) extra.options = options;
        }
        push(target, extra);
        continue;
      }

      // A resume goes in an upload field and nowhere else; a text box that merely
      // mentions the word is not a question we can answer.
      if (key === 'resume' && target.kind !== 'file') continue;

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
          if (target.kind === 'textarea' || target.kind === 'editable' || WRITING_KEYS.has(key)) {
            push(target, { wants: key });
            continue;
          }
          diag.matchedButEmpty++;
          diag.emptyKeys.push(key);
          push(target, { wants: key, askOnly: true });
        }
        continue;
      }

      if (target.kind === 'text' || target.kind === 'textarea') {
        if (!fitsField(el, want)) {
          mark(el, 'miss');
          unmatched.push(displayLabel(target));
          push(target, {});
          continue;
        }
      }

      // A consent box is never ticked for you, and never nagged about either.
      if (target.kind === 'checkbox' || target.kind === 'aria-checkbox') {
        const single = (target.items || []).length < 2;
        if (single ? isConsent(optionLabelText(el), ctx) : isConsentGroup(target)) continue;
      }

      let ok = false;
      try {
        ok = await writeValue(target, want, { ctx, key, profile, tags: isTagField(el, ctx, key) });
      } catch { ok = false; }

      if (ok) {
        filled.push({ key });
        filledFields.push({ id: tag(target.anchor), key, label: displayLabel(target) });
        filledForms.add(formOf(el));
        mark(el, 'ok');
        if (settings?.llmScope === 'everything') {
          push(target, { current: currentValue(target) });
        }
      } else {
        mark(el, 'miss');
        unmatched.push(displayLabel(target));
        push(target, {});
      }
    }

    // A teach marker belongs beside a form we actually worked on. Either we filled
    // something in it, or it asked us for enough different things to be an
    // application rather than a listing page's row of filters.
    const verdicts = new Map();
    const worthMarking = form => {
      if (verdicts.has(form)) return verdicts.get(form);
      const controls = (form === document.body ? document : form).querySelectorAll(CONTROL_SEL).length;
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
      filledFields,
      unmatched: [...new Set(unmatched.filter(Boolean))].slice(0, 12),
      open: open.slice(0, 25),
      company: vars.company,
      role: vars.role
    };
  }

  const DESCRIBE_KIND = {
    select: 'select', dropdown: 'select', 'combobox-input': 'select',
    textarea: 'textarea', editable: 'textarea',
    radio: 'radio', 'aria-radio': 'radio', pressed: 'radio',
    checkbox: 'checkbox', 'aria-checkbox': 'checkbox'
  };

  function describe(target, id) {
    const el = target.el;
    const kind = DESCRIBE_KIND[target.kind] || (el.type || 'text').toLowerCase();
    const d = { id, label: displayLabel(target), kind, form: el.form || el.closest('form') || document.body };

    if (target.kind === 'select') {
      d.options = [...el.options].filter((o, i) => !isPlaceholderOption(o, i)).map(o => tidy(o.text)).slice(0, 40);
    } else if (target.kind === 'combobox-input') {
      const list = listboxFor(el);
      if (list) d.options = listOptions(list).map(o => o.text).slice(0, 40);
    } else if (target.items) {
      // A single checkbox has no option list; it is a yes/no on its own label.
      if (target.items.length > 1 || target.kind !== 'checkbox') {
        d.options = target.items.map(i => i.text.slice(0, 60));
      }
    }
    if (el.maxLength > 0) d.maxLength = el.maxLength;
    if (kind in DATE_INPUTS) d.format = DATE_INPUTS[kind];
    return d;
  }

  // The handles were handed out during a run, so the roots that run walked are
  // where they still live. Only when that comes up empty is it worth sweeping the
  // page again — and then all the way down, however deep the components nest.
  function allShadowRoots(root = document, out = []) {
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) { out.push(el.shadowRoot); allShadowRoots(el.shadowRoot, out); }
    }
    return out;
  }

  const findById = id => {
    const sel = `[data-jaf-id="${CSS.escape(String(id))}"]`;
    const hit = document.querySelector(sel);
    if (hit) return hit;
    for (const r of shadowRoots) {
      const inner = r.querySelector(sel);
      if (inner) return inner;
    }
    for (const r of allShadowRoots()) {
      const inner = r.querySelector(sel);
      if (inner) { shadowRoots = shadowRoots.concat(r); return inner; }
    }
    return null;
  };

  async function applyAnswers(answers) {
    let n = 0;
    for (const a of answers || []) {
      const el = findById(a.id);
      if (!el || !a.value) continue;
      let ok = false;
      try {
        const target = targetFor(el);
        ok = await writeValue(target, a.value, { key: null, ctx: contextFor(el) });
      } catch { ok = false; }
      if (ok) { n++; mark(el, 'model'); }
    }
    // Anything the model answered is no longer left for you.
    if (n) showSlip({ model: (slipState?.model || 0) + n, left: Math.max(0, (slipState?.left || 0) - n) });
    return { filled: n };
  }

  function undo() {
    let n = 0;
    for (const entry of history) {
      // An entry that hands back false put nothing back and must not be counted.
      try { if (entry.fn() !== false) n++; } catch { /* the page moved on; the rest still go back */ }
    }
    resetUndo();
    clearBadges();
    return { restored: n };
  }

  // The popup's "show me this one" link: whatever the field is, put it on screen,
  // give it the caret and say so.
  function focusField(id) {
    const el = findById(id);
    if (!el) return false;
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { el.scrollIntoView?.(); }
    try { el.focus({ preventScroll: true }); } catch { el.focus?.(); }
    mark(el, 'ok');
    return true;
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
      if (!b.el.isConnected || !isUsable(b.el)) {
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
      const write = async v => {
        const ok = await writeValue(targetFor(badge.el), v, { ctx: badge.match }).catch(() => false);
        if (ok) mark(badge.el, 'ok');
      };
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
    const live = id => findById(id);
    // Entries may be bare ids or {id, wants, wantsLabel}, depending on whether the
    // matcher knew which record entry the field was after.
    const wanted = [
      ...unresolved.map(u => (typeof u === 'object' ? { el: live(u.id), kind: 'teach', ...u } : { el: live(u), kind: 'teach' })),
      ...confirmable.map(c => ({ el: live(c.id), kind: 'confirm', ...c }))
    ].filter(x => x.el && isUsable(x.el));
    if (!wanted.length) return { markers: 0 };

    const sh = badgeLayer();
    for (const w of wanted) {
      const label = displayLabel(targetFor(w.el));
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
  window.__jobAutofillFocus = id => focusField(id);
})();
