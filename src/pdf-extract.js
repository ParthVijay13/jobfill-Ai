// Extracts plain text from a PDF entirely inside the browser — the file itself
// never leaves the machine. Runs only from options.js (a normal extension page).
// Never from background.js: that's a module service worker where pdf.js's
// worker-spawning APIs are not available. Never from filler.js, which is a
// classic (non-module) content script and cannot use dynamic import().
//
// cmaps are not vendored: resumes are overwhelmingly simple Latin-script text,
// and the ~1.6MB cmaps directory exists to correctly decode embedded CJK
// (Chinese/Japanese/Korean) fonts. A resume using such a font may extract with
// a handful of incorrect characters — an accepted v1 limitation, not a crash.

const PDFJS_URL = chrome.runtime.getURL('src/vendor/pdfjs/pdf.min.mjs');
const WORKER_URL = chrome.runtime.getURL('src/vendor/pdfjs/pdf.worker.min.mjs');

let pdfjsLib = null;
async function loadPdfjs() {
  if (!pdfjsLib) {
    pdfjsLib = await import(PDFJS_URL);
    pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER_URL;
  }
  return pdfjsLib;
}

export async function extractPdfText(dataUrl, maxPages = 6, maxChars = 12000) {
  const lib = await loadPdfjs();
  const bytes = new Uint8Array(await (await fetch(dataUrl)).arrayBuffer());
  const pdf = await lib.getDocument({ data: bytes }).promise;

  const pageCount = Math.min(pdf.numPages, maxPages);
  let text = '';
  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map(item => item.str || '').join(' ') + '\n';
    if (text.length >= maxChars) break;
  }

  text = text.trim();
  if (!text) {
    throw new Error('No text found in this PDF — it may be a scanned image with no text layer.');
  }
  return text.slice(0, maxChars);
}
