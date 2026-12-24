import assert from 'node:assert/strict';
import test from 'node:test';
import {
  answerOffline,
  buildArasSystemPrompt,
  cleanSpokenReply,
  CLOUD_PROVIDER_PRESETS,
  createAiService,
  getSuggestedPrompts,
} from '../src/services/aiService.ts';
import worker from '../cloudflare-worker/src/worker.js';

function mockJsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

test('offline guide, spoken text cleanup, and system prompt stay grounded in ARAS facts', () => {
  const alertCtx = {
    oxygenLevel: 'low',
    filterCondition: 'needs-cleaning',
    inspectedComponent: null,
    dataSource: 'simulation',
  };

  const prompts = getSuggestedPrompts(alertCtx);
  assert.ok(prompts.some(p => /surface/i.test(p)));
  assert.ok(prompts.some(p => /brown/i.test(p)));

  const statusAnswer = answerOffline('What is happening right now?', alertCtx);
  assert.match(statusAnswer, /Simulated/i);
  assert.match(statusAnswer, /low dissolved oxygen/i);
  assert.match(statusAnswer, /filters need cleaning/i);

  assert.match(answerOffline('What does the pH filter do?', alertCtx), /Stage 4.*pH Filter/i);
  assert.match(answerOffline('Does the air pump move water?', alertCtx), /air only.*never pumps water/i);
  assert.match(answerOffline('How does Azolla clean the water?', alertCtx), /nitrogen.*phosphorus/i);

  const systemPrompt = buildArasSystemPrompt(alertCtx);
  assert.match(systemPrompt, /You are Emma/i);
  assert.match(systemPrompt, /Pre-Filter -> 2\. 1st Biomass Filter/);
  assert.match(systemPrompt, /Low dissolved oxygen is ACTIVE/);
  assert.match(systemPrompt, /SIMULATION/i);

  assert.equal(
    cleanSpokenReply('<think>internal reasoning</think>**Hello!** - Check the `Pre-Filter`.'),
    'Hello! - Check the Pre-Filter.',
  );
});

test('free cloud presets (Groq, Gemini Flash-Lite, OpenRouter, Cloudflare School Proxy) work cleanly', async () => {
  const calls = [];
  const baseCtx = {
    oxygenLevel: 'normal',
    filterCondition: 'normal',
    inspectedComponent: 'tank',
    dataSource: 'simulation',
  };

  // 1. Groq preset
  const groqService = createAiService({
    initialConfig: {
      mode: 'cloud',
      cloudProvider: 'groq',
      cloudApiKey: 'gsk_test',
    },
    storage: null,
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), headers: init?.headers, body: JSON.parse(String(init?.body ?? '{}')) });
      return mockJsonResponse({
        choices: [{ message: { content: '**Groq** says the Red Tilapia look great!' } }],
      });
    },
  });
  const groqReply = await groqService.ask('How are the fish?', baseCtx);
  assert.equal(groqReply.provider, 'cloud');
  assert.equal(groqReply.text, 'Groq says the Red Tilapia look great!');
  assert.match(groqReply.modelLabel, /Groq.*openai\/gpt-oss-20b/);
  assert.equal(calls[0].url, CLOUD_PROVIDER_PRESETS.groq.defaultEndpoint);

  // 2. Gemini Flash-Lite preset
  const geminiService = createAiService({
    initialConfig: {
      mode: 'cloud',
      cloudProvider: 'gemini',
      cloudModel: 'gemini-3.5-flash-lite',
      cloudApiKey: 'AIza_test',
    },
    storage: null,
    fetchImpl: async url => {
      calls.push({ url: String(url) });
      return mockJsonResponse({
        candidates: [{ content: { parts: [{ text: 'Gemini Flash-Lite reporting all clear.' }] } }],
      });
    },
  });
  const geminiReply = await geminiService.ask('Is the tank okay?', baseCtx);
  assert.equal(geminiReply.provider, 'cloud');
  assert.match(geminiReply.modelLabel, /Gemini.*gemini-3\.5-flash-lite/);
  assert.match(calls[1].url, /gemini-3\.5-flash-lite:generateContent/);

  // 3. Cloudflare School Proxy (zero API key on client + server reports which backend answered)
  const workerService = createAiService({
    initialConfig: {
      mode: 'cloud',
      cloudProvider: 'cloudflare-worker',
      cloudEndpoint: 'https://aras-ai-proxy.example.workers.dev/chat',
      cloudApiKey: '',
    },
    storage: null,
    fetchImpl: async () =>
      mockJsonResponse({
        choices: [{ message: { content: 'Answered via school worker!' } }],
        providerUsed: 'Groq',
        modelUsed: 'llama-3.1-8b-instant',
      }),
  });
  const workerReply = await workerService.ask('Explain Azolla', baseCtx);
  assert.equal(workerReply.provider, 'cloud');
  assert.equal(workerReply.modelLabel, 'Cloud · School Proxy (Groq · llama-3.1-8b-instant)');
});

test('multi-provider free failover handles HTTP 429 and caches repeated questions', async () => {
  let fetchCount = 0;
  let nowMs = 1_700_000_000_000;
  const ctx = {
    oxygenLevel: 'normal',
    filterCondition: 'normal',
    inspectedComponent: 'filters',
    dataSource: 'simulation',
  };

  const service = createAiService({
    initialConfig: {
      mode: 'cloud',
      cloudProvider: 'groq',
      cloudApiKey: 'gsk_primary',
      backupCloudProvider: 'openrouter',
      backupCloudModel: 'openrouter/free',
      backupCloudApiKey: 'sk-or-backup',
    },
    storage: null,
    now: () => new Date(nowMs),
    fetchImpl: async url => {
      fetchCount += 1;
      if (String(url).includes('api.groq.com')) {
        return mockJsonResponse({ error: 'rate limited' }, 429);
      }
      return mockJsonResponse({
        choices: [{ message: { content: 'Backup OpenRouter answered cleanly!' } }],
      });
    },
  });

  // First call: Groq 429 -> seamlessly fails over to OpenRouter backup.
  const first = await service.ask('What do the 5 filters do?', ctx);
  assert.equal(first.provider, 'cloud');
  assert.equal(first.text, 'Backup OpenRouter answered cleanly!');
  assert.match(first.modelLabel, /OpenRouter/);
  assert.match(first.fallbackReason ?? '', /rate limit/i);
  assert.equal(fetchCount, 2);

  // Second identical question in same scene state: served from cache (0 network calls).
  nowMs += 5000;
  const cached = await service.ask('  what do the 5 filters do? ', ctx);
  assert.equal(cached.cached, true);
  assert.equal(cached.text, 'Backup OpenRouter answered cleanly!');
  assert.equal(fetchCount, 2);

  // Probe Cloud AI helper works through failover too.
  const probe = await service.probeCloudAi();
  assert.equal(probe.ok, true);
  assert.match(probe.label, /OpenRouter/);
});

test('local mode probes Ollama tags and auto mode fails over Cloud -> Local -> Offline', async () => {
  const mem = new Map();
  const storage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };

  const cloudDownLocalUp = createAiService({
    initialConfig: {
      mode: 'auto',
      cloudProvider: 'groq',
      cloudApiKey: 'gsk_123',
      localBaseUrl: 'http://localhost:11434',
      localModel: 'qwen2.5:1.5b',
    },
    storage,
    fetchImpl: async url => {
      if (String(url).includes('api.groq.com')) {
        throw new Error('No Wi-Fi');
      }
      if (String(url).endsWith('/api/tags')) {
        return mockJsonResponse({ models: [{ name: 'qwen2.5:1.5b' }] });
      }
      return mockJsonResponse({ message: { content: 'Answered locally by Ollama!' } });
    },
  });

  const probe = await cloudDownLocalUp.probeLocalAi();
  assert.equal(probe.reachable, true);
  assert.deepEqual(probe.models, ['qwen2.5:1.5b']);

  const localFallback = await cloudDownLocalUp.ask('Explain Pre-Filter', {
    oxygenLevel: 'normal',
    filterCondition: 'normal',
    inspectedComponent: 'filters',
    dataSource: 'simulation',
  });
  assert.equal(localFallback.provider, 'local');
  assert.equal(localFallback.text, 'Answered locally by Ollama!');

  const allOffline = createAiService({
    initialConfig: {
      mode: 'auto',
      cloudProvider: 'groq',
      cloudApiKey: 'gsk_123',
      localBaseUrl: 'http://localhost:11434',
    },
    storage,
    fetchImpl: async () => {
      throw new Error('Network unreachable');
    },
  });

  const offlineReply = await allOffline.ask('What does the Pre-Filter do?', {
    oxygenLevel: 'normal',
    filterCondition: 'normal',
    inspectedComponent: 'filters',
    dataSource: 'simulation',
  });
  assert.equal(offlineReply.provider, 'offline');
  assert.match(offlineReply.text, /Pre-Filter/i);
  assert.ok(offlineReply.fallbackReason);

  allOffline.updateConfig({ mode: 'offline' });
  const reloaded = createAiService({ storage });
  assert.equal(reloaded.getConfig().mode, 'offline');
});

test('Cloudflare Worker proxy exposes /health and automatically rotates Groq -> Gemini on 429', async () => {
  const healthRes = await worker.fetch(new Request('https://aras-ai-proxy.example/health'), {
    GROQ_API_KEY: 'gsk_secret',
    GEMINI_API_KEY: 'AIza_secret',
  });
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.deepEqual(healthJson.providers, ['groq', 'gemini']);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes('api.groq.com')) {
      return mockJsonResponse({ error: { message: 'rate limit exceeded' } }, 429);
    }
    return mockJsonResponse({
      candidates: [{ content: { parts: [{ text: 'Worker rotated to Gemini Flash-Lite!' }] } }],
    });
  };
  try {
    const chatRes = await worker.fetch(
      new Request('https://aras-ai-proxy.example/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-ARAS-Token': 'school-secret' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'Explain the air pump.' }],
        }),
      }),
      {
        GROQ_API_KEY: '  gsk_secret  ',
        GEMINI_API_KEY: 'AIza_secret',
        ARAS_SHARED_TOKEN: 'school-secret',
      },
    );
    assert.equal(chatRes.status, 200);
    const chatJson = await chatRes.json();
    assert.equal(chatJson.providerUsed, 'Gemini');
    assert.equal(chatJson.choices[0].message.content, 'Worker rotated to Gemini Flash-Lite!');
    assert.match(chatJson.skipped[0], /Groq HTTP 429.*rate limit/i);

    const diagRes = await worker.fetch(
      new Request('https://aras-ai-proxy.example/diagnose', {
        headers: { 'X-ARAS-Token': 'school-secret' },
      }),
      {
        GROQ_API_KEY: 'gsk_secret',
        GEMINI_API_KEY: 'AIza_secret',
        ARAS_SHARED_TOKEN: 'school-secret',
      },
    );
    assert.equal(diagRes.status, 200);
    const diagJson = await diagRes.json();
    assert.equal(diagJson.ok, true);
    assert.equal(diagJson.results[0].provider, 'Groq');
    assert.equal(diagJson.results[0].ok, false);
    assert.equal(diagJson.results[1].provider, 'Gemini');
    assert.equal(diagJson.results[1].ok, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
