import { PROVIDERS } from './llm.js';
import { SEED } from './seed.js';
import { SECTIONS, FIELD_LABELS } from './profile-schema.js';
import { extractPdfText } from './pdf-extract.js';



const $ = id => document.getElementById(id);
const els = {};

let learnedRules = [];

function renderLearnedRules() {
  const host = $('learnedRules');
  host.innerHTML = '';
  $('learnedEmpty').style.display = learnedRules.some(Boolean) ? 'none' : '';
  learnedRules.forEach((r, i) => {
    if (!r) return;
    const row = document.createElement('div');
    row.className = 'learned-row';
    const valueBit = r.profileKey
      ? `<span class="pill">linked to ${FIELD_LABELS[r.profileKey] || r.profileKey}</span>`
      : `<span class="pill" style="border-color:var(--line);color:var(--muted)">${(r.value || '').slice(0, 40)}</span>`;
    row.innerHTML = `
      <span class="q">${(r.match || '').slice(0, 70)}</span>
      ${valueBit}
      <span class="site">${r.site || ''} <button class="del" title="remove">✕</button></span>`;
    row.querySelector('.del').onclick = () => {
      learnedRules[i] = null;
      row.remove();
      if (!learnedRules.some(Boolean)) $('learnedEmpty').style.display = '';
    };
    host.appendChild(row);
  });
}

function buildForm() {
  const host = $('form');
  for (const [title, fields] of SECTIONS) {
    const sec = document.createElement('section');
    sec.innerHTML = `<h2>${title}</h2>`;
    const grid = document.createElement('div');
    grid.className = 'row';
    for (const [key, label, kind] of fields) {
      const wrap = document.createElement('div');
      wrap.className = 'field';
      if (kind === 'textarea') wrap.style.gridColumn = '1 / -1';
      const id = 'f_' + key;
      let control;
      if (kind === 'textarea') {
        control = `<textarea id="${id}" rows="5"></textarea>`;
      } else if (kind === 'yesno') {
        control = `<select id="${id}"><option value=""></option><option>Yes</option><option>No</option></select>`;
      } else {
        control = `<input type="${kind || 'text'}" id="${id}">`;
      }
      wrap.innerHTML = `<label for="${id}">${label}</label>${control}`;
      grid.appendChild(wrap);
      els[key] = () => $(id);
    }
    sec.appendChild(grid);
    host.appendChild(sec);
  }
}

function ruleRow(rule = { match: '', value: '' }) {
  const div = document.createElement('div');
  div.className = 'rule';
  div.innerHTML = `
    <input type="text" class="m" placeholder="when the question says…">
    <textarea class="v" rows="2" placeholder="answer with…"></textarea>
    <button class="del" title="remove">✕</button>`;
  div.querySelector('.m').value = rule.match || '';
  div.querySelector('.v').value = rule.value || '';
  div.querySelector('.del').onclick = () => div.remove();
  return div;
}

function providerOptions() {
  const sel = $('provider');
  sel.innerHTML = Object.entries(PROVIDERS)
    .map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
}

function syncProviderHints() {
  const p = PROVIDERS[$('provider').value] || {};
  $('model').placeholder = p.model || 'model name';
  $('baseUrlWrap').hidden = $('provider').value !== 'custom';
  $('keyHint').innerHTML = p.keyUrl
    ? `Get a key at <a href="${p.keyUrl}" target="_blank" rel="noreferrer">${new URL(p.keyUrl).hostname}</a>. Stored in this browser only.`
    : 'Stored in this browser only.';
}

async function load() {
  const { profile = {}, settings = {} } = await chrome.storage.local.get(['profile', 'settings']);
  const seeded = Object.keys(profile).length ? profile : { ...SEED };

  for (const key of Object.keys(els)) {
    const el = els[key]();
    if (el && seeded[key] !== undefined) el.value = seeded[key];
  }

  $('resumeName').textContent = seeded.resumeName || 'none saved';
  window.__resume = { name: seeded.resumeName || '', data: seeded.resumeData || '' };

  const handRules = (seeded.customRules || []).filter(r => !r.learned);
  const rules = handRules.length ? handRules : [{ match: '', value: '' }];
  rules.forEach(r => $('rules').appendChild(ruleRow(r)));

  learnedRules = (seeded.customRules || []).filter(r => r.learned);
  renderLearnedRules();

  providerOptions();
  $('provider').value = settings.provider || 'groq';
  $('model').value = settings.model || '';
  $('baseUrl').value = settings.baseUrl || '';
  $('llmScope').value = settings.llmScope || (settings.useLlm ? 'leftovers' : 'off');
  $('overwrite').checked = !!settings.overwrite;

  let key = settings.apiKey || '';
  if (!key) {
    try {
      const s = await import('./secrets.js');
      key = s.GROQ_API_KEY || '';
      if (key && !settings.provider) $('provider').value = 'groq';
    } catch { /* no local secrets file — fine */ }
  }
  $('apiKey').value = key;
  syncProviderHints();
  syncExtractGate();
}

async function save() {
  const profile = {};
  for (const key of Object.keys(els)) {
    const v = els[key]().value.trim();
    if (v) profile[key] = v;
  }
  const handTyped = [...document.querySelectorAll('.rule')]
    .map(r => ({ match: r.querySelector('.m').value.trim(), value: r.querySelector('.v').value.trim() }))
    .filter(r => r.match && r.value);
  profile.customRules = [...handTyped, ...learnedRules.filter(Boolean)];
  if (window.__resume?.data) {
    profile.resumeName = window.__resume.name;
    profile.resumeData = window.__resume.data;
  }

  const settings = {
    provider: $('provider').value,
    model: $('model').value.trim(),
    baseUrl: $('baseUrl').value.trim(),
    apiKey: $('apiKey').value.trim(),
    llmScope: $('llmScope').value,
    useLlm: $('llmScope').value !== 'off',
    overwrite: $('overwrite').checked
  };

  await chrome.storage.local.set({ profile, settings });
  $('saved').classList.add('on');
  setTimeout(() => $('saved').classList.remove('on'), 1600);
}

$('resume').addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    alert('That file is over 4 MB. Chrome storage will reject it — please attach a smaller PDF.');
    e.target.value = '';
    return;
  }
  const fr = new FileReader();
  fr.onload = () => {
    window.__resume = { name: file.name, data: fr.result };
    $('resumeName').textContent = file.name;
    syncExtractGate();
    if (!$('extractBtn').disabled) runExtraction();
  };
  fr.readAsDataURL(file);
});

$('addRule').addEventListener('click', () => $('rules').appendChild(ruleRow()));
$('provider').addEventListener('change', syncProviderHints);
$('save').addEventListener('click', save);

$('export').addEventListener('click', async () => {
  const { profile = {} } = await chrome.storage.local.get('profile');
  const copy = { ...profile };
  delete copy.resumeData;
  const url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'job-autofill-profile.json';
  a.click();
  URL.revokeObjectURL(url);
});

$('import').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (!file) return;
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const data = JSON.parse(fr.result);
      for (const key of Object.keys(els)) if (data[key] !== undefined) els[key]().value = data[key];
      $('rules').innerHTML = '';
      const handRules = (data.customRules || []).filter(r => !r.learned);
      (handRules.length ? handRules : [{ match: '', value: '' }]).forEach(r => $('rules').appendChild(ruleRow(r)));
      learnedRules = (data.customRules || []).filter(r => r.learned);
      renderLearnedRules();
      save();
    } catch {
      alert('That file is not valid profile JSON.');
    }
  };
  fr.readAsText(file);
});

function extractGateHint() {
  if (!window.__resume?.data) return 'Attach a resume above first.';
  if (!/\.pdf$/i.test(window.__resume.name || '')) return 'Extraction only reads PDF resumes — this one is not a PDF.';
  if (!$('apiKey').value.trim()) return 'Add an API key below first.';
  return `Sends your resume's text (not the file) to ${PROVIDERS[$('provider').value]?.label || 'your provider'} to read into the fields below.`;
}

function syncExtractGate() {
  const hint = extractGateHint();
  $('extractHint').textContent = hint;
  $('extractBtn').disabled = hint.startsWith('Attach') || hint.startsWith('Extraction') || hint.startsWith('Add an API key');
}

async function runExtraction() {
  $('extractBtn').disabled = true;
  $('extractStatus').textContent = 'Reading your resume…';
  $('extractReview').innerHTML = '';
  let proposed = [];
  try {
    const text = await extractPdfText(window.__resume.data);
    $('extractStatus').textContent = 'Asking the model to read it…';
    const settings = {
      provider: $('provider').value,
      model: $('model').value.trim(),
      baseUrl: $('baseUrl').value.trim(),
      apiKey: $('apiKey').value.trim()
    };
    const res = await chrome.runtime.sendMessage({ type: 'EXTRACT_RESUME', text, settings });
    if (res?.error) throw new Error(res.error);
    proposed = Object.entries(res.fields || {}).filter(([key]) => !els[key]?.().value.trim());
    if (!proposed.length) {
      $('extractStatus').textContent = 'Nothing new to fill — every field it found is already filled in.';
      return;
    }
    $('extractStatus').textContent = `Found ${proposed.length} field${proposed.length === 1 ? '' : 's'}. Review before applying:`;
    const host = $('extractReview');
    proposed.forEach(([key, value]) => {
      const row = document.createElement('div');
      row.className = 'extract-row';
      row.innerHTML = `
        <input type="checkbox" checked data-key="${key}">
        <span class="k">${FIELD_LABELS[key] || key}</span>
        <span class="v">${value.slice(0, 140).replace(/</g, '&lt;')}</span>`;
      host.appendChild(row);
    });
    const applyBar = document.createElement('div');
    applyBar.style.cssText = 'display:flex;gap:8px;margin-top:8px';
    applyBar.innerHTML = `<button class="primary" id="applyExtract">Apply checked fields</button><button id="cancelExtract">Cancel</button>`;
    host.appendChild(applyBar);
    $('applyExtract').onclick = () => {
      host.querySelectorAll('input[type=checkbox]:checked').forEach(cb => {
        const key = cb.dataset.key;
        const value = proposed.find(([k]) => k === key)?.[1];
        if (els[key] && value !== undefined) els[key]().value = value;
      });
      $('extractStatus').textContent = 'Applied — press Save profile to keep it.';
      host.innerHTML = '';
    };
    $('cancelExtract').onclick = () => { host.innerHTML = ''; $('extractStatus').textContent = ''; };
  } catch (e) {
    $('extractStatus').textContent = 'Could not extract: ' + e.message;
  } finally {
    syncExtractGate();
  }
}

$('extractBtn').addEventListener('click', runExtraction);
$('provider').addEventListener('change', syncExtractGate);
$('apiKey').addEventListener('input', syncExtractGate);

buildForm();
load();
