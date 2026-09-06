// jsdom scaffolding for exercising src/filler.js, which is an IIFE that hangs its
// entry points off `window`. jsdom implements neither innerText nor layout, and the
// filler leans on both, so both are stubbed here.
import { JSDOM } from 'jsdom';
import fs from 'node:fs';

const FILLER = fs.readFileSync(new URL('../src/filler.js', import.meta.url), 'utf8');

const open = [];

// The badge layer keeps a live interval while markers are on screen, which holds
// jsdom's event loop open. Every test file closes its windows through this.
export const closeAll = () => { open.splice(0).forEach(w => w.close()); };

export function makePage(bodyHtml, { url = 'https://boards.greenhouse.io/acme/jobs/1', rectFor } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body>${bodyHtml}</body></html>`, {
    url, pretendToBeVisual: true, runScripts: 'outside-only'
  });
  const w = dom.window;

  Object.defineProperty(w.HTMLElement.prototype, 'innerText', {
    get() { return (this.textContent || '').replace(/\s+/g, ' ').trim(); },
    configurable: true
  });

  w.Element.prototype.getBoundingClientRect = function () {
    const r = (rectFor && rectFor(this)) || { width: 160, height: 32, top: 100, left: 40 };
    return { ...r, bottom: r.top + r.height, right: r.left + r.width, x: r.left, y: r.top };
  };

  w.chrome = {
    runtime: {
      sendMessage: async msg => { w.__sent = [...(w.__sent || []), msg]; return {}; },
      getURL: p => 'chrome-extension://test/' + p
    }
  };

  w.eval(FILLER);
  open.push(w);
  return w;
}

export const chosen = (w, id) => {
  const s = w.document.getElementById(id);
  return s.selectedIndex < 0 ? null : s.options[s.selectedIndex].text;
};

export const checkedRadio = (w, name) =>
  [...w.document.querySelectorAll(`input[type=radio][name="${name}"]`)].find(r => r.checked) || null;
