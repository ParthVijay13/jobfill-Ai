// Pure helpers shared by the popup: no DOM, no chrome.* — easy to unit test.

// Every one of these says what to do next, not just what went wrong.
export function diagnose(r) {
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

// Splits the open fields into what the model answered and what is still left,
// while keeping every entry's id so the popup can wire up a focus button.
export function summarise(r) {
  const filledFields = r.filledFields || [];
  const open = r.open || [];
  const answeredIds = new Set(r.answeredIds || []);

  const filled = filledFields.map(f => ({ id: f.id, key: f.key, label: f.label }));
  const model = open.filter(f => answeredIds.has(f.id)).map(f => ({ id: f.id, label: f.label }));
  const left = open
    .filter(f => !answeredIds.has(f.id) && !f.current)
    .map(f => ({ id: f.id, label: f.label }));

  return { filled, model, left };
}

const RESTRICTED_SCHEMES = new Set([
  'chrome', 'chrome-extension', 'edge', 'about', 'brave', 'opera', 'vivaldi', 'view-source', 'devtools'
]);

export function isRestrictedUrl(url) {
  if (!url) return true;
  let u;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  const scheme = u.protocol.replace(/:$/, '');
  if (RESTRICTED_SCHEMES.has(scheme)) return true;
  if (u.hostname === 'chromewebstore.google.com') return true;
  if (u.hostname === 'chrome.google.com' && u.pathname.startsWith('/webstore')) return true;
  return false;
}
