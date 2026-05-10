// ─────────────────────────────────────────────────────────────────────────────
// src/geminiService.js
// Handles all Gemini API calls — text chat and voice (audio) input
// ─────────────────────────────────────────────────────────────────────────────

const API_KEY = 'AIzaSyDMUo6DdDfe9IAs1k6lF7BBYNehd0cDx9g'; // ← PASTE YOUR GEMINI API KEY HERE
const MODEL   = 'gemini-2.5-flash-preview-09-2025';
const BASE    = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}`;

// ── Exponential backoff helper ────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Text chat call ────────────────────────────────────────────────────────────
export const callGemini = async (messages, systemPrompt, maxRetries = 4) => {
  const payload = {
    contents: messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: { maxOutputTokens: 1024 },
  };

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const res  = await fetch(`${BASE}:generateContent?key=${API_KEY}`, {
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

// ── Voice call — sends base64 audio, gets transcript + ELLA response ──────────
export const callGeminiVoice = async (base64Audio, messages, systemPrompt) => {
  // Include recent chat history for context (last 6 turns)
  const history = messages.slice(-6).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const payload = {
    contents: [
      ...history,
      {
        role: 'user',
        parts: [
          {
            inline_data: {
              mime_type: 'audio/mp4', // expo-av records as AAC/m4a on both platforms
              data: base64Audio,
            },
          },
          {
            text:
              'Transcribe this voice command exactly, then respond as ELLA. ' +
              'Format your reply strictly as:\n' +
              'TRANSCRIPT: [exact words spoken]\n' +
              'RESPONSE: [your full ELLA response, including any ACTION tags]',
          },
        ],
      },
    ],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig:  { maxOutputTokens: 1024 },
  };

  const res  = await fetch(`${BASE}:generateContent?key=${API_KEY}`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);

  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

  const transcriptMatch = raw.match(/TRANSCRIPT:\s*(.*?)(?=\nRESPONSE:|\n\n|$)/s);
  const responseMatch   = raw.match(/RESPONSE:\s*([\s\S]*)/);

  return {
    transcript: transcriptMatch?.[1]?.trim() ?? '',
    response:   responseMatch?.[1]?.trim()   ?? raw,
  };
};
