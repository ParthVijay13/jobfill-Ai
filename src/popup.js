const $ = id => document.getElementById(id);
const statusEl = $('status');
const missEl = $('miss');

(async () => {
  const { profile = {} } = await chrome.storage.local.get('profile');
  const ready = profile.email || profile.firstName || profile.fullName;
  $('dot').style.background = ready ? 'var(--ok)' : 'var(--warn)';
  if (!ready) statusEl.innerHTML = 'No profile saved yet. Open <b>Edit profile</b>, check the details, and hit Save.';
})();

function diagnose(r) {
  if (r.profileKeys === 0) {
    return 'Your profile is empty. Open <b>Edit profile</b> and press <b>Save profile</b> — the form fields on that page are not saved until you do.';
  }
  if (r.scanned === 0) {
    return `No form fields on this page (${r.frames} frame${r.frames === 1 ? '' : 's'} checked). If the application opens behind an <b>Apply</b> button, click that first, then fill.`;
  }
  if (r.visible === 0) {
    return `Found ${r.scanned} fields but none are visible yet — the form may still be loading, or it is on a later step.`;
  }
  if (r.matchedButEmpty) {
    const names = (r.emptyKeys || []).map(k => k.replace(/([A-Z])/g, ' $1').toLowerCase()).join(', ');
    return `Recognised ${r.matchedButEmpty} field${r.matchedButEmpty === 1 ? '' : 's'} but your profile has nothing saved for ${names || 'them'}. Add those on the options page.`;
  }
  if (r.alreadyFilled) {
    return `All ${r.alreadyFilled} fields already had values. Turn on <b>Overwrite</b> in options to replace them.`;
  }
  return `Saw ${r.visible} fields but matched none. Copy a question into <b>Your own answers</b>, or switch the model step to <b>every field</b>.`;
}

$('fill').addEventListener('click', async () => {
  statusEl.textContent = 'Scanning…';
  missEl.innerHTML = '';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  let r;
  try {
    r = await chrome.runtime.sendMessage({ type: 'FILL_TAB', tabId: tab.id });
  } catch {
    statusEl.textContent = 'Cannot run here. Chrome blocks extensions on its own pages and the Web Store.';
    return;
  }
  if (!r || r.error) {
    statusEl.textContent = r?.error || 'Nothing happened — try reloading the page.';
    return;
  }

  const total = (r.filled || 0) + (r.llmFilled || 0);
  if (total === 0) {
    statusEl.innerHTML = diagnose(r);
  } else {
    const bits = [`<b>${total}</b> field${total === 1 ? '' : 's'} filled`];
    if (r.llmFilled) bits.push(`${r.llmFilled} by the model (amber)`);
    if (r.company) bits.push(`on ${r.company}`);
    statusEl.innerHTML = bits.join(' · ') + '<br>Check it over — nothing is submitted.';
    if (r.emptyKeys?.length) {
      const names = r.emptyKeys.map(k => k.replace(/([A-Z])/g, ' $1').toLowerCase()).join(', ');
      statusEl.innerHTML += `<br><span style="color:var(--warn)">Nothing saved for: ${names}</span>`;
    }
  }

  if (r.llmError) statusEl.innerHTML += `<br><span style="color:var(--warn)">Model step failed: ${r.llmError}</span>`;

  const left = r.unmatched || [];
  if (left.length) {
    missEl.innerHTML = '<li style="border:0;color:var(--muted);padding-bottom:3px">Left for you:</li>' +
      left.slice(0, 6).map(l => `<li>${l.replace(/</g, '&lt;')}</li>`).join('');
  }
  missEl.innerHTML += `<li style="border-top:1px solid var(--line);color:var(--faint);margin-top:5px;padding-top:4px">${r.scanned} fields · ${r.frames} frame${r.frames === 1 ? '' : 's'} · ${r.profileKeys} profile entries</li>`;
});

$('undo').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const r = await chrome.runtime.sendMessage({ type: 'UNDO_TAB', tabId: tab.id }).catch(() => null);
  statusEl.textContent = r?.restored ? `Restored ${r.restored} field${r.restored === 1 ? '' : 's'}.` : 'Nothing to undo.';
  missEl.innerHTML = '';
});

$('opts').addEventListener('click', () => chrome.runtime.openOptionsPage());
