// Reads screenshots with free vision APIs. Providers and models are tried in order until one answers.
// Keys and optional model lists come from .env.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
require('./config'); // loads .env

const list = (value, fallback) => (value ? value.split(',').map((s) => s.trim()).filter(Boolean) : fallback);
const TIMEOUT = 45000;

async function post(url, headers, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const openAiStyle = (url, key) => async (model, prompt, base64) => {
  const data = await post(url, { Authorization: `Bearer ${key}` }, {
    model,
    temperature: 0,
    messages: [{
      role: 'user',
      content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } }]
    }]
  });
  return data.choices?.[0]?.message?.content || '';
};

function providers() {
  const env = process.env;
  const found = [];
  if (env.GEMINI_API_KEY) {
    found.push({
      name: 'Gemini',
      models: list(env.GEMINI_MODELS, ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']),
      async call(model, prompt, base64) {
        const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          { 'x-goog-api-key': env.GEMINI_API_KEY },
          {
            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: base64 } }] }],
            generationConfig: { temperature: 0, responseMimeType: 'application/json' }
          });
        return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      }
    });
  }
  if (env.GROQ_API_KEY) {
    found.push({
      name: 'Groq',
      models: list(env.GROQ_MODELS, ['qwen/qwen3.8-27b', 'qwen/qwen3.6-27b']),
      call: openAiStyle('https://api.groq.com/openai/v1/chat/completions', env.GROQ_API_KEY)
    });
  }
  if (env.OPENROUTER_API_KEY) {
    found.push({
      name: 'OpenRouter',
      models: list(env.OPENROUTER_MODELS, ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free', 'openrouter/free']),
      call: openAiStyle('https://openrouter.ai/api/v1/chat/completions', env.OPENROUTER_API_KEY)
    });
  }
  return found;
}

// Small crops are enlarged and huge screenshots shrunk, then sent as JPEG.
async function prepare(buffer) {
  const image = await loadImage(buffer);
  const longest = Math.max(image.width, image.height);
  const scale = longest > 1920 ? 1920 / longest : longest < 700 ? 2 : 1;
  const canvas = createCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toBuffer('image/jpeg', 92).toString('base64');
}

function parseJson(text) {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start === -1 || end < start) throw new Error('No JSON in reply');
  return JSON.parse(clean.slice(start, end + 1));
}

const configured = () => providers().length > 0;

// Rate limits, server errors and timeouts usually pass after a short wait.
const temporary = (error) => error.name === 'TimeoutError' || /^HTTP (429|5\d\d)/.test(error.message);
const RETRY_WAIT = 20000;
const DEADLINE = 90000;

// Returns the parsed answer, or null when no provider could read the image.
// "useful" rejects an empty answer so one more model is asked.
async function readImage(buffer, prompt, useful = () => true, skip = []) {
  const available = providers();
  if (!available.length) return null;
  let base64;
  try {
    base64 = await prepare(buffer);
  } catch (error) {
    console.warn(`Unreadable image: ${error.message}`);
    return null;
  }
  const started = Date.now();
  let empty = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let retry = false;
    for (const provider of available) {
      for (const model of provider.models) {
        const id = `${provider.name} ${model}`;
        if (skip.includes(id)) continue;
        if (Date.now() - started > DEADLINE) return empty;
        try {
          const answer = { ...parseJson(await provider.call(model, prompt, base64)), model: id };
          console.log(`Image read by ${id}`);
          if (useful(answer) || empty) return answer;
          empty = answer;
        } catch (error) {
          retry ||= temporary(error);
          console.warn(`${provider.name} ${model} failed: ${error.message}`);
        }
      }
    }
    if (empty || !retry || attempt) break;
    await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT));
  }
  return empty;
}

module.exports = { configured, readImage };
