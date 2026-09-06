// Chrome hands back the shortcut a user actually has bound, which may not be the
// one the manifest suggested — and it spells it differently per platform.
const MAC_SYMBOL = {
  command: '⌘', cmd: '⌘', meta: '⌘',
  shift: '⇧',
  alt: '⌥', option: '⌥', opt: '⌥',
  ctrl: '⌃', control: '⌃', macctrl: '⌃'
};

export function shortcutKeys(shortcut, isMac = false) {
  const s = (shortcut || '').trim();
  if (!s) return [];
  // "Alt+Shift+F" on Windows and Linux; already "⌘⇧F" on some macOS builds.
  const parts = s.includes('+')
    ? s.split('+').map(p => p.trim()).filter(Boolean)
    : [...s];
  if (!isMac) return parts;
  return parts.map(p => MAC_SYMBOL[p.toLowerCase()] || p.toUpperCase());
}
