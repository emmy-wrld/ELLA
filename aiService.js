// ─────────────────────────────────────────────────────────────────────────────
// src/aiService.js
// Unified AI service — supports both Google Gemini and Anthropic Claude.
// Switch providers at runtime by calling setProvider('gemini') or setProvider('claude').
// ─────────────────────────────────────────────────────────────────────────────

// ── Keys — paste yours here, or set them at runtime via setKeys() ─────────────
let GEMINI_KEY  = 'AIzaSyDMUo6DdDfe9IAs1k6lF7BBYNehd0cDx9g'; // ← your Google Gemini API key
let CLAUDE_KEY  = ''; // ← your Anthropic Claude API key

// ── Active provider: 'gemini' | 'claude' ─────────────────────────────────────
let PROVIDER = 'gemini';

// ── Runtime setters (called from App.js settings screen) ─────────────────────
export const setKeys     = (gemini, claude) => { GEMINI_KEY = gemini; CLAUDE_KEY = claude; };
export const setProvider = (p)              => { PROVIDER   = p; };
export const getProvider = ()               => PROVIDER;

// ── Model identifiers ─────────────────────────────────────────────────────────
const GEMINI_MODEL = 'gemini-2.5-flash-preview-09-2025';
const CLAUDE_MODEL = 'claude-sonnet-4-20250514';

// ── Helpers ───────────────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─────────────────────────────────────────────────────────────────────────────
// TEXT CHAT — auto-routes to active provider
// ─────────────────────────────────────────────────────────────────────────────
export const callAI = async (messages, systemPrompt, maxRetries = 4) => {
  return PROVIDER === 'claude'
    ? callClaude(messages, systemPrompt, maxRetries)
    : callGemini(messages, systemPrompt, maxRetries);
};

// ─────────────────────────────────────────────────────────────────────────────
// GEMINI — text
// ─────────────────────────────────────────────────────────────────────────────
const callGemini = async (messages, systemPrompt, maxRetries) => {
  const url     = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`;
  const payload = {
    contents: messages.map((m) => ({
      role:  m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig:  { maxOutputTokens: 1024 },
  };

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const res  = await fetch(url, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } catch (err) {
      if (attempt === maxRetries - 1) throw err;
      await sleep(Math.pow(2, attempt) * 800);
    }
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// CLAUDE — text
// ─────────────────────────────────────────────────────────────────────────────
const callClaude = async (messages, systemPrompt, maxRetries) => {
  const url     = 'https://api.anthropic.com/v1/messages';
  const payload = {
    model:      CLAUDE_MODEL,
    max_tokens: 1024,
    system:     systemPrompt,
    messages:   messages.map((m) => ({
      role:    m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
  };

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const res  = await fetch(url, {
        method:  'POST',
        headers: {
          'Content-Type':      'application/json',
          'x-api-key':         CLAUDE_KEY,
          'anthropic-version': '2023-06-01',
          // Required for React Native (no browser CORS preflight)
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message || data.error);
      return data.content?.[0]?.text ?? '';
    } catch (err) {
      if (attempt === maxRetries - 1) throw err;
      await sleep(Math.pow(2, attempt) * 800);
    }
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// VOICE — Gemini handles audio natively; Claude falls back to Whisper-style
// transcription prompt (Claude doesn't support raw audio input yet).
// ─────────────────────────────────────────────────────────────────────────────
export const callAIVoice = async (base64Audio, messages, systemPrompt) => {
  return PROVIDER === 'claude'
    ? callClaudeVoice(base64Audio, messages, systemPrompt)
    : callGeminiVoice(base64Audio, messages, systemPrompt);
};

// ── Gemini voice (native audio understanding) ─────────────────────────────────
const callGeminiVoice = async (base64Audio, messages, systemPrompt) => {
  const url     = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`;
  const history = messages.slice(-6).map((m) => ({
    role:  m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const payload = {
    contents: [
      ...history,
      {
        role: 'user',
        parts: [
          { inline_data: { mime_type: 'audio/mp4', data: base64Audio } },
          {
            text:
              'Transcribe this voice command exactly, then respond as ELLA. ' +
              'Reply strictly as:\nTRANSCRIPT: [words spoken]\nRESPONSE: [ELLA reply with any ACTION tags]',
          },
        ],
      },
    ],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig:  { maxOutputTokens: 1024 },
  };

  const res  = await fetch(url, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);

  const raw              = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const transcriptMatch  = raw.match(/TRANSCRIPT:\s*(.*?)(?=\nRESPONSE:|\n\n|$)/s);
  const responseMatch    = raw.match(/RESPONSE:\s*([\s\S]*)/);

  return {
    transcript: transcriptMatch?.[1]?.trim() ?? '',
    response:   responseMatch?.[1]?.trim()   ?? raw,
  };
};

// ── Claude voice — uses expo-speech-to-text via device STT, then sends text ───
// Claude doesn't accept raw audio, so we rely on the device's own speech
// recognition (already wired in App.js) for transcription, then send the
// transcript as a normal text message.  This function therefore just wraps
// a text call and returns the expected { transcript, response } shape.
export const callClaudeVoiceText = async (transcript, messages, systemPrompt) => {
  const withUserMsg = [...messages, { role: 'user', content: transcript }];
  const response    = await callClaude(withUserMsg, systemPrompt, 4);
  return { transcript, response };
};
