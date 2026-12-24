/**
 * ARAS Desktop — Free Multi-Provider Cloud AI Proxy (Cloudflare Worker)
 *
 * Keeps API keys off student PCs and tablets while automatically rotating
 * across permanent free tiers if any provider hits a rate limit (HTTP 429):
 *   1. Groq Free Tier       (GROQ_API_KEY)
 *   2. Google Gemini Free   (GEMINI_API_KEY)
 *   3. OpenRouter :free     (OPENROUTER_API_KEY)
 *   4. Cloudflare Workers AI (optional env.AI binding)
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-ARAS-Token',
};

const USER_AGENT = 'ARAS-Desktop-Proxy/1.0';

function cleanSecret(value) {
  return String(value || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function getConfiguredProviders(env) {
  const list = [];
  if (cleanSecret(env.GROQ_API_KEY)) list.push('groq');
  if (cleanSecret(env.GEMINI_API_KEY)) list.push('gemini');
  if (cleanSecret(env.OPENROUTER_API_KEY)) list.push('openrouter');
  if (env.AI) list.push('cloudflare-ai');
  return list;
}

function isAuthorized(request, env) {
  const expected = cleanSecret(env.ARAS_SHARED_TOKEN);
  if (!expected) return true;
  const headerToken = (request.headers.get('X-ARAS-Token') || '').trim();
  const bearer = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  return headerToken === expected || bearer === expected;
}

async function readErrorSnippet(res) {
  try {
    const text = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json());
    try {
      const parsed = JSON.parse(text);
      const msg =
        parsed?.error?.message ||
        parsed?.message ||
        (typeof parsed?.error === 'string' ? parsed.error : '');
      if (msg) return String(msg).replace(/\s+/g, ' ').slice(0, 140);
    } catch {
      // Plain text error body.
    }
    return String(text || '').replace(/\s+/g, ' ').slice(0, 140);
  } catch {
    return '';
  }
}

let cachedGroqModel = null;

function isGroqChatModel(id) {
  const lower = String(id || '').toLowerCase();
  if (!lower) return false;
  return !/(whisper|guard|tts|playai|orpheus|embed|rerank|moderation)/i.test(lower);
}

async function discoverGroqModel(apiKey) {
  const res = await fetch('https://api.groq.com/openai/v1/models', {
    method: 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      Authorization: `Bearer ${apiKey}`,
    },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const candidates = (data?.data || [])
    .filter(m => m && m.active !== false && isGroqChatModel(m.id))
    .map(m => m.id);
  if (candidates.length === 0) return null;

  const preferredOrder = [
    'llama-3.3-70b-versatile',
    'openai/gpt-oss-20b',
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'meta-llama/llama-4-maverick-17b-128e-instruct',
    'openai/gpt-oss-120b',
  ];
  for (const pref of preferredOrder) {
    if (candidates.includes(pref)) return pref;
  }
  return candidates[0];
}

async function requestGroqChat(apiKey, model, messages, temperature, maxTokens) {
  return fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens }),
  });
}

async function callGroq(env, messages, temperature, maxTokens) {
  const apiKey = cleanSecret(env.GROQ_API_KEY);
  let model = (cachedGroqModel || env.GROQ_MODEL || 'openai/gpt-oss-20b').trim();
  let res = await requestGroqChat(apiKey, model, messages, temperature, maxTokens);

  // If the configured model was deprecated or unavailable on this account, auto-discover an active chat model.
  if (res.status === 404 || res.status === 400) {
    const discovered = await discoverGroqModel(apiKey);
    if (discovered && discovered !== model) {
      model = discovered;
      res = await requestGroqChat(apiKey, model, messages, temperature, maxTokens);
      if (res.ok) cachedGroqModel = model;
    }
  }

  if (!res.ok) {
    const detail = await readErrorSnippet(res);
    throw new Error(`Groq HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('Groq returned empty reply');
  return { content, providerUsed: 'Groq', modelUsed: model };
}

async function callGemini(env, messages, temperature, maxTokens) {
  const apiKey = cleanSecret(env.GEMINI_API_KEY);
  const model = (env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const systemText = messages
    .filter(m => m.role === 'system')
    .map(m => m.content)
    .join('\n');
  const contents = messages
    .filter(m => m.role !== 'system')
    .map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }],
    }));

  const payload = {
    contents,
    generationConfig: { temperature, maxOutputTokens: maxTokens },
  };
  if (systemText) {
    payload.systemInstruction = { parts: [{ text: systemText }] };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const detail = await readErrorSnippet(res);
    throw new Error(`Gemini HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  const data = await res.json();
  const content = (data?.candidates?.[0]?.content?.parts || [])
    .map(p => p.text || '')
    .join('')
    .trim();
  if (!content) throw new Error('Gemini returned empty reply');
  return { content, providerUsed: 'Gemini', modelUsed: model };
}

async function callOpenRouter(env, messages, temperature, maxTokens) {
  const apiKey = cleanSecret(env.OPENROUTER_API_KEY);
  const model = (env.OPENROUTER_MODEL || 'openrouter/free').trim();
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://aras-desktop.local',
      'X-Title': 'ARAS Desktop',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      // Give OpenRouter :free models enough headroom in case the router picks a thinking model.
      max_tokens: Math.max(maxTokens, 512),
      reasoning: { effort: 'low', exclude: true },
    }),
  });
  if (!res.ok) {
    const detail = await readErrorSnippet(res);
    throw new Error(`OpenRouter HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  const data = await res.json();
  const msg = data?.choices?.[0]?.message;
  const content = (msg?.content || '').trim();
  if (!content) {
    const finishReason = data?.choices?.[0]?.finish_reason || 'unknown';
    throw new Error(`OpenRouter empty reply (${data?.model || model}, finish_reason=${finishReason})`);
  }
  return { content, providerUsed: 'OpenRouter', modelUsed: data?.model || model };
}

async function callCloudflareAi(env, messages, maxTokens) {
  const model = (env.CF_AI_MODEL || '@cf/meta/llama-3.1-8b-instruct-fast').trim();
  const result = await env.AI.run(model, {
    messages,
    max_tokens: maxTokens,
  });
  const content = String(result?.response || '').trim();
  if (!content) throw new Error('Workers AI returned empty reply');
  return { content, providerUsed: 'Workers AI', modelUsed: model };
}

function buildProviderEntries(env, messages, temperature, maxTokens) {
  const entries = [];
  if (cleanSecret(env.GROQ_API_KEY)) {
    entries.push({
      name: 'Groq',
      run: () => callGroq(env, messages, temperature, maxTokens),
    });
  }
  if (cleanSecret(env.GEMINI_API_KEY)) {
    entries.push({
      name: 'Gemini',
      run: () => callGemini(env, messages, temperature, maxTokens),
    });
  }
  if (cleanSecret(env.OPENROUTER_API_KEY)) {
    entries.push({
      name: 'OpenRouter',
      run: () => callOpenRouter(env, messages, temperature, maxTokens),
    });
  }
  if (env.AI) {
    entries.push({
      name: 'Workers AI',
      run: () => callCloudflareAi(env, messages, maxTokens),
    });
  }
  return entries;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) {
      return jsonResponse({
        ok: true,
        service: 'aras-ai-proxy',
        providers: getConfiguredProviders(env),
      });
    }

    if (request.method === 'GET' && url.pathname === '/diagnose') {
      if (!isAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const pingMessages = [{ role: 'user', content: 'Say hello in 3 short words.' }];
      const entries = buildProviderEntries(env, pingMessages, 0.2, 160);
      const results = [];
      for (const entry of entries) {
        const started = Date.now();
        try {
          const out = await entry.run();
          results.push({
            provider: out.providerUsed,
            model: out.modelUsed,
            ok: true,
            latencyMs: Date.now() - started,
          });
        } catch (err) {
          results.push({
            provider: entry.name,
            ok: false,
            latencyMs: Date.now() - started,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
      return jsonResponse({ ok: results.some(r => r.ok), results });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Use POST /chat, GET /health, or GET /diagnose' }, 405);
    }

    if (!isAuthorized(request, env)) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body' }, 400);
    }

    const messages = Array.isArray(body?.messages) ? body.messages.slice(-10) : [];
    if (messages.length === 0) {
      return jsonResponse({ error: 'messages array is required' }, 400);
    }

    const temperature = typeof body?.temperature === 'number' ? Math.min(1, Math.max(0, body.temperature)) : 0.6;
    const maxTokens = typeof body?.max_tokens === 'number' ? Math.min(400, Math.max(40, body.max_tokens)) : 240;

    const entries = buildProviderEntries(env, messages, temperature, maxTokens);
    if (entries.length === 0) {
      return jsonResponse(
        { error: 'No free AI provider secrets configured on this Worker yet.' },
        503,
      );
    }

    const attempts = [];
    for (const entry of entries) {
      try {
        const result = await entry.run();
        return jsonResponse({
          choices: [{ message: { role: 'assistant', content: result.content } }],
          providerUsed: result.providerUsed,
          modelUsed: result.modelUsed,
          skipped: attempts.length > 0 ? attempts : undefined,
        });
      } catch (err) {
        attempts.push(err instanceof Error ? err.message : String(err));
      }
    }

    return jsonResponse(
      { error: 'All configured free AI providers failed', attempts },
      502,
    );
  },
};
