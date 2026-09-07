import { shortcutKeys } from './shortcut.js';
import { FIELD_LABELS } from './profile-schema.js';
import { PROVIDERS } from './llm.js';
import { diagnose, summarise, isRestrictedUrl } from './report.js';

const $ = id => document.getElementById(id);
const esc = s => (s || '').toString().replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));

const isMac = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || '');

const DEFAULT_SETTINGS = {
  overwrite: false, useLlm: false, llmScope: 'leftovers',
  apiKey: '', provider: 'groq', model: '', baseUrl: ''
};

// Same URL, ignoring the hash: a single-page application's step-by-step form often
// only changes the fragment, and the last result is still the right one to show.
function sameUrl(a, b) {
  if (!a || !b) return false;
  try {
    const ua = new URL(a), ub = new URL(b);
    return ua.origin === ub.origin && ua.pathname === ub.pathname && ua.search === ub.search;
  } catch {
    return a === b;
  }
}

function agoText(at) {
  const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (mins < 1) return 'filled just now';
  return `filled ${mins} min${mins === 1 ? '' : 's'} ago`;
}

function clearResult() {
  $('tally').hidden = true;
  $('lists').hidden = true;
  $('status').innerHTML = '';
  $('stale').textContent = '';
  $('meta').textContent = '';
}

function renderTally(r) {
  const rows = [
    ['record', r.filled || 0, 'from your record'],
    ['model', r.llmFilled || 0, 'written by the model — read these'],
    ['left', r.left ?? (r.unmatched || []).length, 'left for you']
  ].filter(([, n]) => n > 0);

  const host = $('tally');
  host.hidden = !rows.length;
  host.innerHTML = rows.map(([cls, n, text]) =>
    `<div class="r ${cls}"><span class="n">${n}</span><span class="t">${text}</span></div>`).join('');
}

// One clickable row per field: clicking it asks the page to scroll to and focus
// that field. If the field is gone (page navigated, step changed), say so in place
// instead of silently doing nothing.
function rowButton(tabId, id, label) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'row';
  btn.title = label;
  btn.textContent = label;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'FOCUS_FIELD', tabId, id });
    } catch {
      res = null;
    }
    if (res?.found) {
      window.close();
      return;
    }
    btn.disabled = false;
    if (!btn.querySelector('.miss')) {
      const miss = document.createElement('span');
      miss.className = 'miss';
      miss.textContent = 'not on screen any more';
      btn.appendChild(miss);
    }
  });
  return btn;
}

function plainRow(label) {
  const div = document.createElement('div');
  div.className = 'row';
  div.title = label;
  div.textContent = label;
  div.style.cursor = 'default';
  return div;
}

function fillRows(host, items, tabId, labelFor) {
  host.innerHTML = '';
  for (const item of items) {
    const label = labelFor(item);
    host.appendChild(
      Number.isInteger(item.id) ? rowButton(tabId, item.id, label) : plainRow(label)
    );
  }
}

// Renders both a fresh result and a remembered one from chrome.storage.session —
// same shape, same code path.
function renderResult(tabId, r) {
  renderTally(r);

  const total = (r.filled || 0) + (r.llmFilled || 0);
  const notes = [];
  if (total === 0) notes.push(diagnose(r));
  else notes.push(`Nothing was submitted${r.company ? ` on ${esc(r.company)}` : ''}. Read it over before you send it.`);
  if (r.emptyKeys?.length && total > 0) {
    const names = r.emptyKeys.map(k => k.replace(/([A-Z])/g, ' $1').toLowerCase()).join(', ');
    notes.push(`<span class="warn">Nothing saved for: ${esc(names)}</span>`);
  }
  if (r.hasPlaceholders) {
    notes.push('<span class="warn">Some answers have [placeholders] in square brackets. Swap those for this company before you send it.</span>');
  }
  if (r.llmError) notes.push(`<span class="warn">The model step failed: ${esc(r.llmError)}</span>`);
  $('status').innerHTML = notes.join('<br>');

  const hasStructured = Array.isArray(r.open) || Array.isArray(r.filledFields);
  const lists = $('lists');

  if (hasStructured) {
    const s = summarise(r);

    const label = (item) => item.label || (item.key ? (FIELD_LABELS[item.key] || item.key) : '');

    lists.hidden = !(s.filled.length || s.model.length || s.left.length);

    $('d-filled').hidden = !s.filled.length;
    $('c-filled').textContent = s.filled.length ? `(${s.filled.length})` : '';
    $('d-filled').open = s.filled.length > 0 && s.filled.length <= 8;
    fillRows($('r-filled'), s.filled, tabId, f => `${label(f)} — ${FIELD_LABELS[f.key] || f.key}`);

    $('d-model').hidden = !s.model.length;
    $('c-model').textContent = s.model.length ? `(${s.model.length})` : '';
    $('d-model').open = s.model.length > 0;
    fillRows($('r-model'), s.model, tabId, f => f.label || '');

    $('d-left').hidden = !s.left.length;
    $('c-left').textContent = s.left.length ? `(${s.left.length})` : '';
    $('d-left').open = true;
    fillRows($('r-left'), s.left, tabId, f => f.label || '');
  } else {
    // Older result shape: no per-field ids to focus on, just label strings.
    $('d-filled').hidden = true;
    $('d-model').hidden = true;

    const left = r.leftLabels?.length ? r.leftLabels : (r.unmatched || []);
    $('d-left').hidden = !left.length;
    $('c-left').textContent = left.length ? `(${left.length})` : '';
    $('d-left').open = true;
    $('r-left').innerHTML = '';
    for (const l of left.slice(0, 12)) $('r-left').appendChild(plainRow(l));

    lists.hidden = !left.length;
  }

  $('meta').textContent = `Scanned ${r.scanned} fields across ${r.frames} frame${r.frames === 1 ? '' : 's'}. Your record holds ${r.profileKeys} entries.`;
}

async function loadShortcut() {
  let bound = '';
  try {
    bound = (await chrome.commands.getAll()).find(c => c.name === 'fill-form')?.shortcut || '';
  } catch { /* older Chrome without commands.getAll */ }
  return shortcutKeys(bound, isMac);
}

function renderChip(el, ok, text, onClick) {
  el.classList.toggle('ok', ok);
  el.textContent = text;
  el.title = text;
  if (onClick) {
    el.classList.add('clickable');
    el.addEventListener('click', onClick);
  }
}

(async () => {
  const [{ profile = {}, settings = {} }, keys, [tab]] = await Promise.all([
    chrome.storage.local.get(['profile', 'settings']),
    loadShortcut(),
    chrome.tabs.query({ active: true, currentWindow: true })
  ]);
  const s = { ...DEFAULT_SETTINGS, ...settings };

  // Head: status line.
  const name = profile.firstName || profile.email;
  const ready = !!(profile.email || profile.firstName || profile.fullName);
  $('dot').style.background = ready ? 'var(--carbon)' : 'var(--check)';
  $('ready').textContent = ready ? `record · ${name}` : 'no record yet';
  $('statusline').addEventListener('click', () => chrome.runtime.openOptionsPage());

  // Chips: resume / model / shortcut.
  renderChip($('chip-resume'), !!profile.resumeData, profile.resumeData ? 'resume: attached' : 'resume: none');

  const modelOn = !!(s.useLlm && s.apiKey);
  const providerLabel = PROVIDERS[s.provider]?.label || s.provider;
  renderChip($('chip-model'), modelOn, modelOn ? `model: ${providerLabel}` : 'model: off');

  if (keys.length) {
    renderChip($('chip-shortcut'), true, `shortcut: ${keys.join('')}`);
  } else {
    renderChip($('chip-shortcut'), false, 'shortcut: not set', () => {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });
  }

  // Overwrite toggle.
  $('overwrite').checked = !!s.overwrite;
  $('overwrite').addEventListener('change', () => {
    chrome.runtime.sendMessage({ type: 'SET_OVERWRITE', overwrite: $('overwrite').checked }).catch(() => {});
  });

  // Primary action: disabled on a restricted URL.
  const restricted = isRestrictedUrl(tab?.url);
  if (restricted) {
    $('fill').disabled = true;
    $('status').textContent = 'Chrome blocks extensions on its own pages and on the Web Store.';
  }

  // Show the last result for this tab, if there is one and it still matches the page.
  if (tab?.id && !restricted) {
    try {
      const key = 'lastFill:' + tab.id;
      const stored = (await chrome.storage.session?.get(key)) || {};
      const last = stored[key];
      if (last && sameUrl(last.url, tab.url)) {
        renderResult(tab.id, last);
        $('stale').textContent = agoText(last.at);
      }
    } catch { /* session storage unavailable */ }
  }

  $('fill').addEventListener('click', async () => {
    if (!tab?.id) return;
    clearResult();
    $('fill').disabled = true;
    $('fill').textContent = 'Filling…';
    $('status').textContent = 'Scanning this page…';

    let r;
    try {
      r = await chrome.runtime.sendMessage({ type: 'FILL_TAB', tabId: tab.id });
    } catch {
      $('status').textContent = 'Cannot run here. Chrome blocks extensions on its own pages and on the Web Store.';
      $('fill').disabled = false;
      $('fill').textContent = 'Fill this form';
      return;
    }
    $('fill').disabled = false;
    $('fill').textContent = 'Fill this form';

    if (!r || r.error) {
      $('status').textContent = r?.error || 'Nothing happened. Reload the page and try again.';
      return;
    }

    $('stale').textContent = '';
    renderResult(tab.id, r);
  });

  $('undo').addEventListener('click', async () => {
    if (!tab?.id) return;
    clearResult();
    const r = await chrome.runtime.sendMessage({ type: 'UNDO_TAB', tabId: tab.id }).catch(() => null);
    $('status').textContent = r?.restored
      ? `Put back ${r.restored} field${r.restored === 1 ? '' : 's'}.`
      : 'Nothing to put back.';
  });

  $('opts').addEventListener('click', () => chrome.runtime.openOptionsPage());
})();
