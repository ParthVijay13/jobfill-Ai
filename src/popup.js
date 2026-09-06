import { shortcutKeys } from './shortcut.js';

const $ = id => document.getElementById(id);
const esc = s => (s || '').toString().replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));

const clear = () => {
  $('tally').hidden = true;
  $('left').hidden = true;
  $('status').innerHTML = '';
  $('meta').textContent = '';
};

const isMac = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || '');

// Show the shortcut Chrome actually has bound, not the one the manifest asked for:
// they differ whenever it clashed with another extension, or the user rebound it.
(async () => {
  let bound = '';
  try {
    bound = (await chrome.commands.getAll()).find(c => c.name === 'fill-form')?.shortcut || '';
  } catch { /* older Chrome without commands.getAll */ }

  const keys = shortcutKeys(bound, isMac);
  if (keys.length) {
    $('keys').innerHTML = 'or press ' + keys.map(k => `<kbd>${esc(k)}</kbd>`).join('');
    return;
  }
  $('keys').innerHTML = 'No shortcut is set. <a href="#" id="setkeys">Pick one</a>';
  $('setkeys').addEventListener('click', e => {
    e.preventDefault();
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });
})();

(async () => {
  const { profile = {} } = await chrome.storage.local.get('profile');
  const ready = profile.email || profile.firstName || profile.fullName;
  if (!ready) {
    $('dot').style.background = 'var(--check)';
    $('ready').textContent = 'no record yet';
    $('status').innerHTML = 'Nothing is saved yet. Open <b>Edit your record</b>, fill in your details, and press <b>Save record</b>.';
  }
})();

// Every one of these says what to do next, not just what went wrong.
function diagnose(r) {
  if (r.profileKeys === 0) {
    return 'Your record is empty. Open <b>Edit your record</b> and press <b>Save record</b> — what you type on that page is not kept until you do.';
  }
  if (r.scanned === 0) {
    return `No form fields on this page (${r.frames} frame${r.frames === 1 ? '' : 's'} checked). If the application opens behind an <b>Apply</b> button, click that first, then fill.`;
  }
  if (r.visible === 0) {
    return `Found ${r.scanned} fields but none are on screen yet. The form may still be loading, or it may be on a later step.`;
  }
  if (r.matchedButEmpty) {
    const names = (r.emptyKeys || []).map(k => k.replace(/([A-Z])/g, ' $1').toLowerCase()).join(', ');
    return `Recognised ${r.matchedButEmpty} field${r.matchedButEmpty === 1 ? '' : 's'}, but your record has nothing saved for ${names || 'them'}. Add those on the record page.`;
  }
  if (r.alreadyFilled) {
    return `All ${r.alreadyFilled} fields already had answers. Turn on <b>Overwrite</b> on the record page to replace them.`;
  }
  return 'Nothing here matched your record. Add the question to <b>Your own answers</b>, or set the model step to <b>every field</b>.';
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

$('fill').addEventListener('click', async () => {
  clear();
  $('status').textContent = 'Scanning this page…';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  let r;
  try {
    r = await chrome.runtime.sendMessage({ type: 'FILL_TAB', tabId: tab.id });
  } catch {
    $('status').textContent = 'Cannot run here. Chrome blocks extensions on its own pages and on the Web Store.';
    return;
  }
  if (!r || r.error) {
    $('status').textContent = r?.error || 'Nothing happened. Reload the page and try again.';
    return;
  }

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

  const left = r.leftLabels?.length ? r.leftLabels : (r.unmatched || []);
  $('left').hidden = !left.length;
  if (left.length) {
    $('left').innerHTML = '<h3>left for you</h3><ul>' +
      left.slice(0, 6).map(l => `<li title="${esc(l)}">${esc(l)}</li>`).join('') + '</ul>';
  }

  $('meta').textContent = `Scanned ${r.scanned} fields across ${r.frames} frame${r.frames === 1 ? '' : 's'}. Your record holds ${r.profileKeys} entries.`;
});

$('undo').addEventListener('click', async () => {
  clear();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const r = await chrome.runtime.sendMessage({ type: 'UNDO_TAB', tabId: tab.id }).catch(() => null);
  $('status').textContent = r?.restored
    ? `Put back ${r.restored} field${r.restored === 1 ? '' : 's'}.`
    : 'Nothing to put back.';
});

$('opts').addEventListener('click', () => chrome.runtime.openOptionsPage());
