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

  const YES = /^(yes|true|y|1)$/i;
  const NO = /^(no|false|n|0)$/i;

  const norm = s => (s || '').toString().toLowerCase().replace(/[_\-\/]+/g, ' ').replace(/[^a-z0-9+ ]+/g, ' ').replace(/\s+/g, ' ').trim();

  const isVisible = el => {
    if (el.type === 'hidden' || el.disabled || el.readOnly) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 && r.height < 2) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && st.opacity !== '0';
  };

  function contextFor(el) {
    const parts = [];
    const push = t => { if (t) parts.push(t.toString().slice(0, 200)); };

    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) push(l.innerText);
    }
    const wrap = el.closest('label');
    if (wrap) push(wrap.innerText);

    push(el.getAttribute('aria-label'));
    const lb = el.getAttribute('aria-labelledby');
    if (lb) lb.split(/\s+/).forEach(id => push(document.getElementById(id)?.innerText));

    const fs = el.closest('fieldset');
    if (fs) push(fs.querySelector('legend')?.innerText);

    push(el.placeholder);
    push(el.name);
    push(el.id);
    push(el.getAttribute('data-qa'));
    push(el.getAttribute('data-automation-id'));
    push(el.getAttribute('title'));

    // Nearest ancestor that also holds descriptive text (ATS markup rarely uses <label>).
    let node = el.parentElement;
    for (let i = 0; i < 4 && node; i++, node = node.parentElement) {
      const own = [...node.childNodes]
        .filter(n => n.nodeType === 3 || (n.nodeType === 1 && !n.matches('input,select,textarea,button')))
        .map(n => (n.textContent || '').trim())
        .join(' ')
        .trim();
      if (own && own.length < 180) { push(own); break; }
    }
    return norm(parts.join(' | '));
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
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function scoreOption(text, want) {
    const t = norm(text), w = norm(want);
    if (!t || !w) return 0;
    if (t === w) return 100;
    if (t.startsWith(w) || w.startsWith(t)) return 80;
    if (t.includes(w) || w.includes(t)) return 60;
    const wt = w.split(' ').filter(x => x.length > 2);
    const hit = wt.filter(x => t.includes(x)).length;
    return wt.length ? (hit / wt.length) * 40 : 0;
  }

  function fillSelect(el, want) {
    const opts = [...el.options].filter(o => o.value !== '' && !/^(select|choose|please|--)/.test(norm(o.text)));
    if (!opts.length) return false;
    let best = null, bestScore = 0;
    for (const o of opts) {
      const s = Math.max(scoreOption(o.text, want), scoreOption(o.value, want));
      if (s > bestScore) { bestScore = s; best = o; }
    }
    if (!best || bestScore < 55) return false;
    setter(el, best.value);
    fire(el);
    return true;
  }

  function fillRadioGroup(el, want) {
    const name = el.name;
    if (!name) return false;
    const group = [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)];
    let best = null, bestScore = 0;
    for (const r of group) {
      const label = norm(contextFor(r).split(' | ')[0] || r.value);
      const s = Math.max(scoreOption(label, want), scoreOption(r.value, want));
      if (s > bestScore) { bestScore = s; best = r; }
    }
    if (!best || bestScore < 55) return false;
    best.click();
    return true;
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

  const history = [];

  function mark(el, ok) {
    const prev = el.style.outline;
    el.style.outline = ok === 'llm' ? '2px solid #b07d1a'
      : ok ? '2px solid #0e9f8f' : '2px dashed #d08b1f';
    el.style.outlineOffset = '1px';
    setTimeout(() => { el.style.outline = prev; }, 2600);
  }

  async function run(profile, settings, idBase = 0) {
    const vars = { company: detectCompany(), role: detectRole() };
    const overwrite = !!settings?.overwrite;
    const fields = [...document.querySelectorAll('input, select, textarea')];
    const diag = { scanned: fields.length, visible: 0, matchedButEmpty: 0, alreadyFilled: 0, emptyKeys: [] };
    const seenRadioGroups = new Set();
    const filled = [];
    const unmatched = [];
    const open = [];
    let handle = idBase;
    history.length = 0;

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
        const group = el.name ? [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)] : [el];
        if (group.some(r => r.checked) && !overwrite) continue;
      } else if (type !== 'file' && el.value && !overwrite) { diag.alreadyFilled++; continue; }

      const ctx = contextFor(el);

      if (type === 'file') {
        const attached = await fillFile(el, profile).catch(() => false);
        if (attached) {
          filled.push({ key: 'resume', label: ctx.slice(0, 60) });
          mark(el, true);
        } else {
          unmatched.push(ctx.slice(0, 90) || 'file upload');
        }
        continue;
      }

      let key = null;

      const ac = norm(el.getAttribute('autocomplete'));
      if (ac && AUTOCOMPLETE_MAP[ac]) key = AUTOCOMPLETE_MAP[ac];

      if (!key) {
        for (const rule of (profile.customRules || [])) {
          if (rule.match && ctx.includes(norm(rule.match))) { key = '__custom:' + rule.match; break; }
        }
      }
      if (!key) {
        for (const rule of RULES) {
          if (rule.types && !rule.types.includes(type)) continue;
          if (rule.avoid && rule.avoid.test(ctx)) continue;
          if (rule.re.test(ctx)) { key = rule.k; break; }
        }
      }
      if (!key) {
        if (ctx) { unmatched.push(ctx.slice(0, 90)); open.push(describe(el, ctx, ++handle)); }
        continue;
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
        diag.matchedButEmpty++;
        if (!key.startsWith('__custom:')) diag.emptyKeys.push(key);
        continue;
      }

      const before = type === 'file' ? '' : el.value;
      let ok = false;

      try {
        if (el.tagName === 'SELECT') {
          ok = fillSelect(el, want);
        } else if (type === 'radio') {
          ok = fillRadioGroup(el, want);
        } else {
          let v = want;
          if (type === 'number') v = (String(want).match(/[\d.]+/) || [''])[0];
          if (type === 'tel') v = String(want);
          setter(el, String(v));
          fire(el);
          ok = el.value !== '' || String(v) === '';
        }
      } catch (e) { ok = false; }

      if (ok) {
        if (type !== 'file' && type !== 'radio') history.push({ el, before });
        filled.push({ key, label: ctx.slice(0, 60) });
        mark(el, true);
        if (settings?.llmScope === 'everything' && type !== 'file') {
          open.push({ ...describe(el, ctx, ++handle), current: el.value });
        }
      } else {
        mark(el, false);
        unmatched.push(ctx.slice(0, 90));
        open.push(describe(el, ctx, ++handle));
      }
    }

    if (filled.length || open.length) toast(filled.length, unmatched.length, vars.company);
    return {
      ...diag,
      filled: filled.length,
      keys: filled.map(f => f.key),
      unmatched: [...new Set(unmatched)].slice(0, 12),
      open: open.slice(0, 25),
      company: vars.company,
      role: vars.role
    };
  }

  function describe(el, ctx, id) {
    el.setAttribute('data-jaf-id', String(id));
    const kind = el.tagName === 'SELECT' ? 'select'
      : el.tagName === 'TEXTAREA' ? 'textarea'
      : (el.type || 'text').toLowerCase();
    const d = { id, label: ctx.slice(0, 160), kind };
    if (kind === 'select') d.options = [...el.options].map(o => o.text.trim()).filter(Boolean).slice(0, 40);
    if (kind === 'radio' && el.name) {
      d.options = [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)]
        .map(r => (contextFor(r).split(' | ')[0] || r.value).slice(0, 60));
    }
    if (el.maxLength > 0) d.maxLength = el.maxLength;
    return d;
  }

  function applyAnswers(answers) {
    let n = 0;
    for (const a of answers || []) {
      const el = document.querySelector(`[data-jaf-id="${CSS.escape(String(a.id))}"]`);
      if (!el || !a.value) continue;
      let ok = false;
      try {
        if (el.tagName === 'SELECT') ok = fillSelect(el, a.value);
        else if ((el.type || '').toLowerCase() === 'radio') ok = fillRadioGroup(el, a.value);
        else { history.push({ el, before: el.value }); setter(el, String(a.value)); fire(el); ok = true; }
      } catch (e) { ok = false; }
      if (ok) { n++; mark(el, 'llm'); }
    }
    if (n) toast(n, 0, 'model answers — amber, check them');
    return { filled: n };
  }

  function undo() {
    let n = 0;
    for (const { el, before } of history) {
      if (!el.isConnected) continue;
      setter(el, before);
      fire(el);
      n++;
    }
    history.length = 0;
    return { restored: n };
  }

  function toast(count, missed, company) {
    document.getElementById('__job-autofill-toast')?.remove();
    const host = document.createElement('div');
    host.id = '__job-autofill-toast';
    host.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;';
    const sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `
      <style>
        .box{font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#10201f;color:#e6f0ef;
             border:1px solid #1f3a38;border-radius:10px;padding:11px 13px;box-shadow:0 8px 28px rgba(0,0,0,.28);
             display:flex;gap:12px;align-items:center;max-width:340px}
        b{color:#5fd3c8;font-weight:600}
        .sub{color:#8fa8a5;font-size:12px}
        button{font:inherit;background:#1d3634;color:#bfe6e1;border:1px solid #2b514e;border-radius:6px;
               padding:4px 9px;cursor:pointer}
        button:hover{background:#264542}
      </style>
      <div class="box">
        <div>
          <div><b>${count}</b> field${count === 1 ? '' : 's'} filled${company ? ' · ' + company : ''}</div>
          <div class="sub">${missed ? missed + ' left for you · nothing was submitted' : 'Nothing was submitted'}</div>
        </div>
        <button id="u">Undo</button>
      </div>`;
    sh.getElementById('u').onclick = () => { undo(); host.remove(); };
    document.documentElement.appendChild(host);
    setTimeout(() => host.remove(), 7000);
  }

  let badgeHost = null;

  function clearBadges() {
    document.getElementById('__job-autofill-badges')?.remove();
    badgeHost = null;
  }

  function badgeShadow() {
    if (badgeHost) return badgeHost;
    const host = document.createElement('div');
    host.id = '__job-autofill-badges';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;';
    const sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `
      <style>
        .badge{position:absolute;pointer-events:auto;width:20px;height:20px;border-radius:50%;
          border:1.5px solid #10201f;cursor:pointer;font:12px/18px system-ui,sans-serif;text-align:center;
          box-shadow:0 2px 6px rgba(0,0,0,.25)}
        .badge.unknown{background:#f2c14e;color:#3a2a05}
        .badge.confirm{background:#0e9f8f;color:#e6f0ef}
        .pop{position:absolute;pointer-events:auto;font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
          background:#10201f;color:#e6f0ef;border:1px solid #1f3a38;border-radius:10px;padding:11px 13px;
          box-shadow:0 8px 28px rgba(0,0,0,.28);width:250px}
        .pop .lbl{font-size:12px;color:#8fa8a5;margin-bottom:7px}
        .pop input{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:6px;border:1px solid #2b514e;
          background:#0d1a19;color:#e6f0ef;font:inherit;margin-bottom:8px}
        .pop .row{display:flex;gap:7px}
        .pop button{font:inherit;font-size:12px;background:#1d3634;color:#bfe6e1;border:1px solid #2b514e;
          border-radius:6px;padding:6px 9px;cursor:pointer;flex:1}
        .pop button.pri{background:#0e9f8f;color:#06201e;border-color:#0e9f8f;font-weight:600}
        .pop button:hover{filter:brightness(1.12)}
      </style>`;
    document.documentElement.appendChild(host);
    badgeHost = host;
    return host;
  }

  function placeBadgeButton(sh, el, kind) {
    const r = el.getBoundingClientRect();
    const btn = document.createElement('button');
    btn.className = 'badge ' + kind;
    btn.textContent = kind === 'confirm' ? '✓' : '+';
    btn.style.left = (r.right + 4) + 'px';
    btn.style.top = (r.top - 2) + 'px';
    sh.appendChild(btn);
    return btn;
  }

  // Known v1 limitation: badges are positioned once, at annotate time, and do
  // not reposition on scroll/resize — same "good enough, temporary" precedent
  // as the existing outline/toast UI.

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

  function openTeachPopover(sh, btn, el, ctx, profile) {
    sh.getElementById('__jaf-pop')?.remove();
    const pop = document.createElement('div');
    pop.id = '__jaf-pop';
    pop.className = 'pop';
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(8, r.left - 220) + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
    pop.innerHTML = `
      <div class="lbl">${ctx.slice(0, 90).replace(/</g, '&lt;')}</div>
      <input type="text" placeholder="answer with…">
      <div class="row">
        <button class="once">Just this once</button>
        <button class="pri remember">Fill + remember</button>
      </div>`;
    sh.appendChild(pop);
    const input = pop.querySelector('input');
    input.focus();

    const write = value => { setter(el, value); fire(el); mark(el, true); };

    pop.querySelector('.once').onclick = () => {
      const v = input.value.trim();
      if (v) write(v);
      pop.remove();
    };
    pop.querySelector('.remember').onclick = () => {
      const v = input.value.trim();
      if (!v) return;
      write(v);
      const linkedKey = findProfileKeyForValue(v, profile);
      sendLearn(linkedKey ? { match: ctx.slice(0, 160), profileKey: linkedKey } : { match: ctx.slice(0, 160), value: v });
      btn.remove();
      pop.remove();
    };
  }

  function openConfirmPopover(sh, btn, label, ctx, profileKey) {
    sh.getElementById('__jaf-pop')?.remove();
    const pop = document.createElement('div');
    pop.id = '__jaf-pop';
    pop.className = 'pop';
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(8, r.left - 220) + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
    pop.innerHTML = `
      <div class="lbl">Always fill this with your ${label}?</div>
      <div class="row">
        <button class="no">No</button>
        <button class="pri yes">Yes</button>
      </div>`;
    sh.appendChild(pop);
    pop.querySelector('.no').onclick = () => pop.remove();
    pop.querySelector('.yes').onclick = () => {
      sendLearn({ match: ctx.slice(0, 160), profileKey });
      btn.remove();
      pop.remove();
    };
  }

  function annotate(profile, unresolved, confirmable) {
    clearBadges();
    if (!unresolved.length && !confirmable.length) return;
    const host = badgeShadow();
    const sh = host.shadowRoot;

    for (const id of unresolved) {
      const el = document.querySelector(`[data-jaf-id="${CSS.escape(String(id))}"]`);
      if (!el) continue;
      const ctx = contextFor(el);
      const btn = placeBadgeButton(sh, el, 'unknown');
      btn.title = 'Teach this field';
      btn.onclick = () => openTeachPopover(sh, btn, el, ctx, profile);
    }

    for (const c of confirmable) {
      const el = document.querySelector(`[data-jaf-id="${CSS.escape(String(c.id))}"]`);
      if (!el) continue;
      const ctx = contextFor(el);
      const btn = placeBadgeButton(sh, el, 'confirm');
      btn.title = `Always use ${c.label}?`;
      btn.onclick = () => openConfirmPopover(sh, btn, c.label, ctx, c.profileKey);
    }
  }

  window.__jobAutofillRun = (profile, settings, idBase) => run(profile || {}, settings || {}, idBase || 0);
  window.__jobAutofillApply = answers => applyAnswers(answers);
  window.__jobAutofillUndo = () => undo();
  window.__jobAutofillAnnotate = (profile, unresolved, confirmable) =>
    annotate(profile || {}, unresolved || [], confirmable || []);
})();
