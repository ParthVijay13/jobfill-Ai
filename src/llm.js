// Optional layer: answers the fields the rule engine could not match.
// Raw fetch rather than a vendor SDK — an MV3 service worker has no bundler.
// Any provider works: Groq / OpenRouter / Gemini / Cerebras speak the OpenAI
// chat-completions shape; Claude speaks the Messages API. Both are handled below.

import { RESUME_EXTRACTABLE_KEYS } from './profile-schema.js';

export const PROVIDERS = {
  groq: {
    label: 'Groq (free tier)',
    api: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-120b',
    keyUrl: 'https://console.groq.com/keys',
    origin: 'https://api.groq.com/*'
  },
  openrouter: {
    label: 'OpenRouter (free models)',
    api: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    keyUrl: 'https://openrouter.ai/keys',
    origin: 'https://openrouter.ai/*'
  },
  gemini: {
    label: 'Google Gemini (free tier)',
    api: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-2.5-flash',
    keyUrl: 'https://aistudio.google.com/apikey',
    origin: 'https://generativelanguage.googleapis.com/*'
  },
  cerebras: {
    label: 'Cerebras (free tier)',
    api: 'openai',
    baseUrl: 'https://api.cerebras.ai/v1/chat/completions',
    model: 'llama-3.3-70b',
    keyUrl: 'https://cloud.cerebras.ai',
    origin: 'https://api.cerebras.ai/*'
  },
  claude: {
    label: 'Claude (paid)',
    api: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    model: 'claude-opus-5',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    origin: 'https://api.anthropic.com/*'
  },
  custom: {
    label: 'Other OpenAI-compatible endpoint',
    api: 'openai',
    baseUrl: '',
    model: '',
    keyUrl: '',
    origin: ''
  }
};

const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer', description: 'the field id given in the input' },
          value: { type: 'string', description: 'the exact text to put in the field' },
          sourceKey: {
            type: 'string',
            description: 'the profile JSON key this value was copied from verbatim, if any; omit if you composed or rewrote the text'
          }
        },
        required: ['id', 'value'],
        additionalProperties: false
      }
    }
  },
  required: ['answers'],
  additionalProperties: false
};

const SYSTEM = `You fill in job application forms on behalf of one candidate.

You get the candidate's profile as JSON and a list of form fields that a deterministic matcher could not handle. Answer only what the profile supports.

Rules:
- Never invent a fact that is not in the profile. No fabricated dates, employers, degrees, numbers or authorisations. If the profile does not support an answer, omit that field entirely.
- This is the strict one: never narrate an incident, project, decision or metric that is not written in the profile. A question like "describe a system you built" or "tell us about a hard bug" may only be answered by restating what the profile actually says, in the candidate's words. If the profile has no material for it, OMIT the field — a blank the candidate fills in himself is always better than a story he will have to defend in an interview.
- kind "select" or "radio": value MUST be exactly one of the listed options, copied verbatim. If none is truthful, omit the field.
- kind "checkbox": value is one or more of the listed options, comma separated, copied verbatim. Omit if none is truthful.
- kind "textarea": write in the candidate's first person, plain and specific, drawing on their real experience in the profile. No flattery, no filler openers. Two short paragraphs at most unless the field clearly wants more.
- kind "text": a phrase, not a sentence, unless the label asks for prose.
- Respect maxLength when given.
- A field asking for something sensitive the profile does not cover (salary, notice period, visa status) is omitted, not guessed.
- A field with a "current" value was already filled by the matcher. Leave it alone — omit it — unless that value is plainly wrong for the question, in which case return the corrected value.
- A field with a "wants" key is one the matcher recognised, asking for a profile entry the candidate has not written. Answer it from the rest of the profile instead of omitting it.
- wants "coverLetter": write the letter in the candidate's first person out of what the profile actually contains — their title, summary, stories, employer, school, the things they have really built. Address the company and role named above. Anything you cannot know from the profile — why this company in particular, which product or team, a specific shared value — must be left as a short square-bracket placeholder for the candidate to fill in per company, for example "[the one thing about their product that got your attention]". Two placeholders at most, and never guess your way past one. Do not praise or describe the company. Three short paragraphs at most, no flattery, no filler opener.
- wants "summary" or "stories": restate what the profile already says about the candidate, tightened for the field. No placeholders — you have the material.
- If your value for a field is copied directly from a single profile field with no rewriting — a name, a number, a URL, a plain yes/no — also return that profile field's JSON key as sourceKey. Leave sourceKey out entirely for anything you composed, rewrote, or drew from more than one field (cover letters, summaries, "why us" answers).
- Do not praise the company or describe its mission, product or values — you do not know them. A "why do you want to work here" answer draws on what the candidate has actually built and what the role's title suggests, nothing else.

Reply with JSON only, shaped exactly as:
{"answers":[{"id":<integer>,"value":"<text>","sourceKey":"<optional profile key>"}]}
Return only the fields you are answering.`;

export function buildPayload(open, profile, pageInfo) {
  const safeProfile = { ...profile };
  delete safeProfile.resumeData;
  return {
    company: pageInfo?.company || '',
    role: pageInfo?.role || '',
    profile: safeProfile,
    fields: open.map(f => ({
      id: f.id,
      label: f.label,
      kind: f.kind,
      ...(f.options ? { options: f.options } : {}),
      ...(f.maxLength ? { maxLength: f.maxLength } : {}),
      ...(f.wants ? { wants: f.wants } : {}),
      ...(f.current ? { current: f.current.slice(0, 200) } : {})
    }))
  };
}

export function parseAnswers(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Model did not return JSON');
    parsed = JSON.parse(m[0]);
  }
  const list = Array.isArray(parsed) ? parsed : parsed.answers || [];
  return list.filter(a => Number.isInteger(Number(a.id)) && typeof a.value === 'string')
    .map(a => ({
      id: Number(a.id),
      value: a.value,
      ...(typeof a.sourceKey === 'string' && a.sourceKey ? { sourceKey: a.sourceKey } : {})
    }));
}

async function callOpenAiCompatible(cfg, settings, payload, system) {
  const res = await fetch(cfg.baseUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model || cfg.model,
      temperature: 0.3,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify(payload) }
      ]
    })
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  return { text, usage: { input: data.usage?.prompt_tokens || 0, output: data.usage?.completion_tokens || 0 } };
}

async function callAnthropic(cfg, settings, payload, system, schema) {
  const res = await fetch(cfg.baseUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': settings.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: settings.model || cfg.model,
      max_tokens: 8000,
      system,
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema }
      },
      messages: [{ role: 'user', content: JSON.stringify(payload) }]
    })
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  if (data.stop_reason === 'refusal') throw new Error('Request was declined by the API');
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return { text, usage: { input: data.usage?.input_tokens || 0, output: data.usage?.output_tokens || 0 } };
}

export async function answerUnmatched(open, profile, pageInfo, settings) {
  if (!settings.apiKey || !open?.length) return [];

  const preset = PROVIDERS[settings.provider] || PROVIDERS.groq;
  const cfg = { ...preset, baseUrl: settings.baseUrl || preset.baseUrl };
  if (!cfg.baseUrl) throw new Error('No endpoint configured for this provider');

  const payload = buildPayload(open, profile, pageInfo);
  const { text, usage } = cfg.api === 'anthropic'
    ? await callAnthropic(cfg, settings, payload, SYSTEM, ANSWER_SCHEMA)
    : await callOpenAiCompatible(cfg, settings, payload, SYSTEM);

  const answers = parseAnswers(text);

  await chrome.storage.local.set({
    lastLlmRun: {
      at: Date.now(),
      provider: settings.provider,
      model: settings.model || cfg.model,
      inputTokens: usage.input,
      outputTokens: usage.output,
      answered: answers.length
    }
  });

  return answers;
}

const RESUME_SCHEMA = {
  type: 'object',
  properties: {
    fields: {
      type: 'object',
      properties: Object.fromEntries(RESUME_EXTRACTABLE_KEYS.map(k => [k, { type: 'string' }])),
      additionalProperties: false
    }
  },
  required: ['fields'],
  additionalProperties: false
};

const RESUME_SYSTEM = `You read a candidate's resume text and extract the fields explicitly stated in it.

Rules:
- Extract only what the text plainly states. Never compute, estimate or infer — do not total years of experience from listed dates, do not guess a graduation year that is not written, do not infer a field of study from a job title.
- Return only fields you are confident about. Omit anything the resume does not clearly state.
- "stories" (if you use it) should be short, factual restatements of real bullet points from the resume — achievements, projects, numbers — never rewritten as marketing copy, never invented.
- Never write into any field not listed in the schema.

Reply with JSON only, shaped exactly as:
{"fields":{"<key>":"<value>", ...}}`;

export function sanitizeResumeFields(rawFields) {
  const out = {};
  for (const key of RESUME_EXTRACTABLE_KEYS) {
    const v = rawFields?.[key];
    if (typeof v === 'string' && v.trim()) out[key] = v.trim();
  }
  return out;
}

export async function extractResumeFields(resumeText, settings) {
  if (!settings.apiKey || !resumeText) return {};

  const preset = PROVIDERS[settings.provider] || PROVIDERS.groq;
  const cfg = { ...preset, baseUrl: settings.baseUrl || preset.baseUrl };
  if (!cfg.baseUrl) throw new Error('No endpoint configured for this provider');

  const payload = { resumeText: resumeText.slice(0, 12000) };
  const { text } = cfg.api === 'anthropic'
    ? await callAnthropic(cfg, settings, payload, RESUME_SYSTEM, RESUME_SCHEMA)
    : await callOpenAiCompatible(cfg, settings, payload, RESUME_SYSTEM);

  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  let parsed;
  try { parsed = JSON.parse(cleaned); } catch { parsed = {}; }
  return sanitizeResumeFields(parsed?.fields);
}
