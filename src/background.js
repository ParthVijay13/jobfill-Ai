import { SEED } from './seed.js';
import { FIELD_LABELS } from './profile-schema.js';
import { GROQ_API_KEY } from './secrets.js';
import { answerUnmatched, extractResumeFields } from './llm.js';

const DEFAULT_SETTINGS = {
  overwrite: false, useLlm: false, llmScope: 'leftovers',
  apiKey: '', provider: 'groq', model: '', baseUrl: ''
};

async function getAll() {
  const { profile = {}, settings = {} } = await chrome.storage.local.get(['profile', 'settings']);
  return { profile, settings: { ...DEFAULT_SETTINGS, ...settings } };
}

// Application forms are very often inside an iframe (SmartRecruiters, Greenhouse and
// Workday all embed), so every frame gets the filler and reports back separately.
async function inject(tabId) {
  return chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ['src/filler.js']
  }).catch(() => chrome.scripting.executeScript({ target: { tabId }, files: ['src/filler.js'] }));
}

async function fill(tabId) {
  let { profile, settings } = await getAll();
  if (!Object.keys(profile).length) {
    profile = { ...SEED };
    await chrome.storage.local.set({ profile });
  }
  const profileKeys = Object.keys(profile).filter(k => k !== 'customRules' && profile[k]).length;

  await inject(tabId);

  const frames = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    args: [profile, settings],
    func: (p, s) => {
      if (!window.__jobAutofillRun) return null;
      const base = Math.floor(Math.random() * 1e6) * 100;
      return window.__jobAutofillRun(p, s, base);
    }
  });

  const runs = frames.map(f => f.result).filter(Boolean);
  const agg = {
    filled: 0, scanned: 0, visible: 0, matchedButEmpty: 0, alreadyFilled: 0,
    keys: [], unmatched: [], open: [], emptyKeys: [], filledFields: [], frames: runs.length, profileKeys,
    company: '', role: ''
  };
  for (const r of runs) {
    agg.filled += r.filled || 0;
    agg.scanned += r.scanned || 0;
    agg.visible += r.visible || 0;
    agg.matchedButEmpty += r.matchedButEmpty || 0;
    agg.alreadyFilled += r.alreadyFilled || 0;
    agg.keys.push(...(r.keys || []));
    agg.emptyKeys.push(...(r.emptyKeys || []));
    agg.unmatched.push(...(r.unmatched || []));
    agg.open.push(...(r.open || []));
    agg.filledFields.push(...(r.filledFields || []));
    if (!agg.company && r.company) agg.company = r.company;
    if (!agg.role && r.role) agg.role = r.role;
  }
  agg.unmatched = [...new Set(agg.unmatched)].slice(0, 12);
  agg.emptyKeys = [...new Set(agg.emptyKeys)];

  let answers = [];
  if (settings.useLlm && settings.apiKey && agg.open.some(f => !f.askOnly)) {
    try {
      // askOnly fields are ones only the candidate can answer — salary, notice,
      // a start date. They get a marker, never a guess.
      const forModel = agg.open.filter(f => !f.askOnly);
      answers = forModel.length ? await answerUnmatched(forModel.slice(0, 30), profile, agg, settings) : [];
      if (answers?.length) {
        const applied = await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          args: [answers],
          func: async a => (window.__jobAutofillApply ? (await window.__jobAutofillApply(a)).filled : 0)
        });
        agg.llmFilled = applied.reduce((n, f) => n + (f.result || 0), 0);
        // Drafts like a cover letter come back with [bracketed] gaps to swap per company.
        agg.hasPlaceholders = answers.some(a => /\[[^\]]{3,}\]/.test(a.value));
      }
    } catch (e) {
      agg.llmError = e.message;
      answers = [];
    }
  }

  const answeredIds = new Set(answers.map(a => a.id));
  agg.answeredIds = answers.map(a => a.id);
  // "Left for you" means exactly one thing everywhere: a field nothing could answer.
  const unanswered = agg.open.filter(f => !f.current && !answeredIds.has(f.id));
  agg.left = unanswered.length;
  agg.leftLabels = [...new Set(unanswered.map(f => f.label).filter(Boolean))].slice(0, 6);
  // badgeable is decided in the page: only fields sitting in a form we actually
  // filled, and never the site's own search or newsletter boxes.
  const unresolved = unanswered.filter(f => f.badgeable).map(f => ({
    id: f.id,
    wants: f.wants || '',
    wantsLabel: f.wants ? (FIELD_LABELS[f.wants] || f.wants) : ''
  }));
  const confirmable = answers
    .filter(a => a.sourceKey)
    .map(a => ({ id: a.id, profileKey: a.sourceKey, label: FIELD_LABELS[a.sourceKey] || a.sourceKey }));

  if (unresolved.length || confirmable.length) {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      args: [profile, unresolved, confirmable],
      func: (p, u, c) => (window.__jobAutofillAnnotate ? window.__jobAutofillAnnotate(p, u, c) : null)
    }).catch(() => {});
  }

  // Remembered only for the life of the browser session, and only the shape of the
  // run (never the profile or resumeData) — so the popup can redraw its last result
  // when it is reopened without re-running the fill.
  let url = '';
  try {
    url = (await chrome.tabs.get(tabId))?.url || '';
  } catch { /* tab may already be gone */ }
  chrome.storage.session?.set({ ['lastFill:' + tabId]: { at: Date.now(), url, ...agg } }).catch(() => {});

  return agg;
}

async function undo(tabId) {
  const res = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => (window.__jobAutofillUndo ? window.__jobAutofillUndo().restored : 0)
  }).catch(() => []);
  return { restored: res.reduce((n, f) => n + (f.result || 0), 0) };
}

async function learnRule({ match, value, profileKey, site }) {
  if (!match || (!value && !profileKey)) return { error: 'Nothing to learn' };
  const { profile } = await getAll();
  const rules = [...(profile.customRules || [])];
  const rule = { match, learned: true, site: site || '' };
  if (profileKey) rule.profileKey = profileKey; else rule.value = value;
  rules.push(rule);
  await chrome.storage.local.set({ profile: { ...profile, customRules: rules } });
  return { customRules: rules };
}

// A marker answered on a page writes straight into the record, so the next form
// gets it for free. Only keys the record actually has are writable.
async function saveProfileField(key, value) {
  if (!key || !value) return { error: 'Nothing to save' };
  if (!Object.prototype.hasOwnProperty.call(FIELD_LABELS, key)) return { error: 'Unknown field' };
  const { profile } = await getAll();
  await chrome.storage.local.set({ profile: { ...profile, [key]: value } });
  return { saved: key };
}

async function extractResume(text, overrideSettings) {
  const { settings } = await getAll();
  const s = { ...settings, ...(overrideSettings || {}) };
  if (!s.apiKey) return { error: 'Add an API key in options before extracting from a resume.' };
  const fields = await extractResumeFields(text, s);
  return { fields };
}

// A profile that was never saved is the most common reason nothing fills, so plant
// the starting profile (and any local API key) the moment the extension is installed.
chrome.runtime.onInstalled.addListener(async () => {
  const { profile, settings } = await chrome.storage.local.get(['profile', 'settings']);
  const next = {};

  if (!profile || !Object.keys(profile).length) next.profile = { ...SEED };

  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  if (!s.apiKey) {
    if (GROQ_API_KEY) { s.apiKey = GROQ_API_KEY; s.provider = 'groq'; s.useLlm = true; }
  }
  next.settings = s;

  await chrome.storage.local.set(next);
});

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== 'fill-form') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) fill(tab.id).catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg?.type === 'FILL_TAB') {
    fill(msg.tabId).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (msg?.type === 'UNDO_TAB') {
    undo(msg.tabId).then(sendResponse).catch(() => sendResponse({ restored: 0 }));
    return true;
  }
  if (msg?.type === 'SAVE_PROFILE_FIELD') {
    saveProfileField(msg.key, msg.value).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (msg?.type === 'LEARN_RULE') {
    learnRule(msg).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (msg?.type === 'EXTRACT_RESUME') {
    extractResume(msg.text, msg.settings).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
  if (msg?.type === 'FOCUS_FIELD') {
    chrome.scripting.executeScript({
      target: { tabId: msg.tabId, allFrames: true },
      args: [msg.id],
      func: id => !!(window.__jobAutofillFocus && window.__jobAutofillFocus(id))
    }).then(results => sendResponse({ found: results.some(r => r.result) }))
      .catch(() => sendResponse({ found: false }));
    return true;
  }
  if (msg?.type === 'SET_OVERWRITE') {
    (async () => {
      const { settings = {} } = await chrome.storage.local.get('settings');
      const next = { ...DEFAULT_SETTINGS, ...settings, overwrite: !!msg.overwrite };
      await chrome.storage.local.set({ settings: next });
      sendResponse({ ok: true });
    })();
    return true;
  }
});
