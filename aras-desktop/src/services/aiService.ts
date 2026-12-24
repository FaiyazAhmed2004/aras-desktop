import type { OxygenLevel } from '../three/fishBehaviour.ts';
import type { FilterCondition } from '../three/waterPipes.ts';
import type { DataSourceMode } from './notificationService.ts';
import type { InspectableComponentId } from './componentTutorial.ts';

export type AiMode = 'auto' | 'cloud' | 'local' | 'offline';
export type CloudProvider =
  | 'cloudflare-worker'
  | 'groq'
  | 'gemini'
  | 'openrouter'
  | 'openai-compatible';
export type BackupCloudProvider = CloudProvider | 'none';
export type ResolvedAiProvider = 'cloud' | 'local' | 'offline';

export interface CloudProviderPreset {
  id: CloudProvider;
  label: string;
  shortLabel: string;
  defaultEndpoint: string;
  defaultModel: string;
  suggestedModels: readonly string[];
  requiresApiKey: boolean;
  requiresCustomEndpoint: boolean;
  keyPlaceholder: string;
  endpointPlaceholder: string;
  helperText: string;
}

export const CLOUD_PROVIDER_PRESETS: Record<CloudProvider, CloudProviderPreset> = {
  'cloudflare-worker': {
    id: 'cloudflare-worker',
    label: 'ARAS School Proxy (Cloudflare Worker · Recommended)',
    shortLabel: 'School Proxy',
    defaultEndpoint: '',
    defaultModel: 'auto',
    suggestedModels: ['auto'],
    requiresApiKey: false,
    requiresCustomEndpoint: true,
    keyPlaceholder: 'Optional shared access token (leave blank if open)',
    endpointPlaceholder: 'https://aras-ai-proxy.your-subdomain.workers.dev/chat',
    helperText:
      'Best for schools: zero API keys on student devices. The free Worker automatically rotates Groq → Gemini → OpenRouter.',
  },
  groq: {
    id: 'groq',
    label: 'Groq Free Tier (Fast · High daily token limit)',
    shortLabel: 'Groq',
    defaultEndpoint: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'openai/gpt-oss-20b',
    suggestedModels: [
      'openai/gpt-oss-20b',
      'llama-3.3-70b-versatile',
      'meta-llama/llama-4-scout-17b-16e-instruct',
    ],
    requiresApiKey: true,
    requiresCustomEndpoint: false,
    keyPlaceholder: 'gsk_... (free key from console.groq.com)',
    endpointPlaceholder: 'https://api.groq.com/openai/v1/chat/completions',
    helperText:
      'Permanent zero-card free tier. Ultra-fast inference with generous daily token limits.',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini Free Tier (3.5 Flash-Lite / Flash)',
    shortLabel: 'Gemini',
    defaultEndpoint: '',
    defaultModel: 'gemini-3.5-flash-lite',
    suggestedModels: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
    requiresApiKey: true,
    requiresCustomEndpoint: false,
    keyPlaceholder: 'AIza... (free key from aistudio.google.com)',
    endpointPlaceholder: 'Optional custom Gemini proxy URL',
    helperText:
      'Permanent zero-card free tier. gemini-3.5-flash-lite gives high daily limits and fast answers.',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter :free Models (DeepSeek / Llama / Qwen)',
    shortLabel: 'OpenRouter',
    defaultEndpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openrouter/free',
    suggestedModels: [
      'openrouter/free',
      'deepseek/deepseek-r1-0528:free',
      'meta-llama/llama-3.3-70b-instruct:free',
      'qwen/qwen3-8b:free',
    ],
    requiresApiKey: true,
    requiresCustomEndpoint: false,
    keyPlaceholder: 'sk-or-v1-... (free key from openrouter.ai)',
    endpointPlaceholder: 'https://openrouter.ai/api/v1/chat/completions',
    helperText:
      'Permanent zero-card free tier. openrouter/free automatically picks an available free model (DeepSeek, Llama, Qwen).',
  },
  'openai-compatible': {
    id: 'openai-compatible',
    label: 'Custom OpenAI-Compatible Endpoint',
    shortLabel: 'Custom API',
    defaultEndpoint: '',
    defaultModel: 'llama-3.1-8b-instant',
    suggestedModels: ['llama-3.1-8b-instant', 'gpt-4o-mini'],
    requiresApiKey: false,
    requiresCustomEndpoint: true,
    keyPlaceholder: 'Optional Bearer API key',
    endpointPlaceholder: 'https://your-server.example/v1/chat/completions',
    helperText: 'Use any self-hosted or school-managed OpenAI-compatible chat endpoint.',
  },
};

export const CLOUD_PROVIDER_LIST: readonly CloudProviderPreset[] = [
  CLOUD_PROVIDER_PRESETS['cloudflare-worker'],
  CLOUD_PROVIDER_PRESETS.groq,
  CLOUD_PROVIDER_PRESETS.gemini,
  CLOUD_PROVIDER_PRESETS.openrouter,
  CLOUD_PROVIDER_PRESETS['openai-compatible'],
];

export interface AiConfig {
  mode: AiMode;
  cloudProvider: CloudProvider;
  /** Endpoint URL (required for cloudflare-worker & openai-compatible; optional override for preset providers). */
  cloudEndpoint: string;
  cloudModel: string;
  cloudApiKey: string;
  /** Optional secondary free cloud provider used automatically if the primary hits rate limits (HTTP 429) or fails. */
  backupCloudProvider: BackupCloudProvider;
  backupCloudEndpoint: string;
  backupCloudModel: string;
  backupCloudApiKey: string;
  localBaseUrl: string;
  localModel: string;
}

export interface ArasAssistantContext {
  oxygenLevel: OxygenLevel;
  filterCondition: FilterCondition;
  inspectedComponent: InspectableComponentId | null;
  dataSource: DataSourceMode;
}

export interface AiChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiReply {
  text: string;
  provider: ResolvedAiProvider;
  modelLabel: string;
  cached?: boolean;
  fallbackReason?: string;
  timestamp: string;
}

export interface LocalProbeResult {
  reachable: boolean;
  models: string[];
  error?: string;
}

export interface CloudProbeResult {
  ok: boolean;
  label: string;
  latencyMs: number;
  detail: string;
}

export interface AiServiceOptions {
  initialConfig?: Partial<AiConfig>;
  fetchImpl?: typeof fetch;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: () => Date;
  cloudTimeoutMs?: number;
  localTimeoutMs?: number;
  cacheTtlMs?: number;
}

export const RECOMMENDED_LOCAL_MODELS = [
  { id: 'qwen2.5:1.5b', label: 'Qwen 2.5 1.5B (~1.0 GB RAM · Balanced)' },
  { id: 'llama3.2:1b', label: 'Llama 3.2 1B (~0.9 GB RAM · Fast)' },
  { id: 'gemma3:1b', label: 'Gemma 3 1B (~0.9 GB RAM · Clear)' },
  { id: 'qwen2.5:0.5b', label: 'Qwen 2.5 0.5B (~0.4 GB RAM · Ultra-light)' },
] as const;

function readBuildTimeProxyUrl(): string {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    return (meta.env?.VITE_ARAS_AI_PROXY_URL ?? '').trim();
  } catch {
    return '';
  }
}

const BUILD_TIME_PROXY_URL = readBuildTimeProxyUrl();

export const DEFAULT_AI_CONFIG: AiConfig = BUILD_TIME_PROXY_URL
  ? {
      mode: 'auto',
      cloudProvider: 'cloudflare-worker',
      cloudEndpoint: BUILD_TIME_PROXY_URL,
      cloudModel: 'auto',
      cloudApiKey: '',
      backupCloudProvider: 'none',
      backupCloudEndpoint: '',
      backupCloudModel: '',
      backupCloudApiKey: '',
      localBaseUrl: 'http://localhost:11434',
      localModel: 'qwen2.5:1.5b',
    }
  : {
      mode: 'auto',
      cloudProvider: 'groq',
      cloudEndpoint: '',
      cloudModel: CLOUD_PROVIDER_PRESETS.groq.defaultModel,
      cloudApiKey: '',
      backupCloudProvider: 'none',
      backupCloudEndpoint: '',
      backupCloudModel: CLOUD_PROVIDER_PRESETS.gemini.defaultModel,
      backupCloudApiKey: '',
      localBaseUrl: 'http://localhost:11434',
      localModel: 'qwen2.5:1.5b',
    };

const STORAGE_KEY = 'aras-desktop.ai-config.v2';
const LEGACY_STORAGE_KEY = 'aras-desktop.ai-config.v1';
const MAX_CACHE_ENTRIES = 60;

interface CloudTarget {
  slot: 'primary' | 'backup';
  provider: CloudProvider;
  endpoint: string;
  model: string;
  apiKey: string;
}

interface CacheEntry {
  text: string;
  modelLabel: string;
  expiresAt: number;
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/**
 * Strips markdown symbols and stray formatting so replies read cleanly both on screen
 * and when spoken aloud by Emma (preparing for full speech-bot mode).
 */
export function cleanSpokenReply(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\n{2,}/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildArasSystemPrompt(context: ArasAssistantContext): string {
  const sourceNote =
    context.dataSource === 'simulation'
      ? 'Current mode is SIMULATION / TEST mode (not live physical hardware sensors). Always mention when an alert is simulated.'
      : 'Current mode is LIVE SENSOR mode.';

  const oxygenNote =
    context.oxygenLevel === 'low'
      ? 'Low dissolved oxygen is ACTIVE (fish are rising to the water surface and gasping with ripples).'
      : 'Dissolved oxygen is normal (fish are swimming calmly across mid-water).';

  const filterNote =
    context.filterCondition === 'needs-cleaning'
      ? 'Filter maintenance / cleaning alert is ACTIVE (water across the pipes, Azolla beds, and tank is murky brown).'
      : 'Filter array is operating normally (murky waste clears across the 5 filters before reaching the Azolla beds).';

  const inspectNote = context.inspectedComponent
    ? `The user is currently inspecting the "${context.inspectedComponent}" component up close.`
    : 'The user is viewing the full 3D ARAS system overview.';

  return [
    'You are Emma, the friendly, lively, and encouraging ARAS Desktop educational guide for teachers and PPKI students.',
    'Write in natural spoken plain language using 2 to 4 short sentences unless the user asks for more detail.',
    'Do not use markdown formatting, asterisks, bullet lists, or code blocks—your reply may be spoken aloud directly.',
    'Verified ARAS physical system facts (never contradict these):',
    'Components: 1 circular fish tank with Red Tilapia and a removable protective top grid; 3 vertically stacked Azolla growing trays; 5 sequential cylindrical filters in exact order (1. Pre-Filter -> 2. 1st Biomass Filter -> 3. 2nd Biomass Filter -> 4. pH Filter -> 5. Return Filter); 1 independent aeration air pump underneath the beds.',
    'Water circulation order: Fish Tank -> 5-Stage Filter Array -> 3 Parallel Azolla Beds -> Gravity Return to Fish Tank.',
    'Treatment roles: Filters remove suspended solid waste (brown clumps) and balance water; Azolla water ferns absorb dissolved nitrogen (green diamonds) and phosphorus (violet spheres) ions so clean water returns to the fish.',
    'Air supply is completely separate from water circulation: the air pump supplies air only (never pumps water) through 4 independent amber hoses (1 to the tank air stone, 3 to the Azolla bed air stones).',
    'Safety boundaries: ARAS Desktop is a monitoring and educational app only—it never controls physical pumps, valves, or feeders. Never invent unconfirmed numeric sensor thresholds or veterinary diagnoses.',
    `Live scene state: ${sourceNote} ${oxygenNote} ${filterNote} ${inspectNote}`,
  ].join('\n');
}

export function getSuggestedPrompts(context: ArasAssistantContext): string[] {
  const prompts: string[] = [];

  if (context.oxygenLevel === 'low') {
    prompts.push('Why are the fish at the surface right now?');
  }
  if (context.filterCondition === 'needs-cleaning') {
    prompts.push('Why is the water brown right now?');
  }

  switch (context.inspectedComponent) {
    case 'tank':
      prompts.push('What is the protective grid for?', 'What happens when oxygen is low?');
      break;
    case 'azolla-beds':
      prompts.push('How does Azolla clean the water?', 'What are the green and violet ions?');
      break;
    case 'air-pump':
      prompts.push('Does the air pump move water?', 'What happens if the air pump stops?');
      break;
    case 'filters':
      prompts.push('What do the 5 filters do in order?', 'When do the filters need cleaning?');
      break;
    default:
      prompts.push(
        'How does water flow through ARAS?',
        'What do the 5 filters do?',
        'How does Azolla help the fish?',
      );
      break;
  }

  return [...new Set(prompts)].slice(0, 4);
}

/**
 * Deterministic, zero-CPU offline ARAS guide.
 * Grounded in the live 3D system state so low-end PCs and offline tablets always get helpful answers.
 */
export function answerOffline(question: string, context: ArasAssistantContext): string {
  const q = question.toLowerCase();
  const simPrefix = context.dataSource === 'simulation' ? '(Simulated test mode) ' : '';

  if (/(right now|currently|happening|status|everything okay|what'?s wrong)/i.test(q)) {
    const issues: string[] = [];
    if (context.oxygenLevel === 'low') {
      issues.push(
        'low dissolved oxygen is active, so the Red Tilapia have moved up to the surface to gasp for air',
      );
    }
    if (context.filterCondition === 'needs-cleaning') {
      issues.push(
        'the filters need cleaning, so murky brown water is circulating through the pipes, beds, and tank',
      );
    }
    if (issues.length > 0) {
      return `${simPrefix}Right now, ${issues.join(' and ')}. Check the highlighted warning card and inspect the affected component to see how it responds.`;
    }
    return `${simPrefix}Everything in the ARAS scene is running normally: water is clearing across the five filters, Azolla is taking up dissolved nutrients, and the Red Tilapia are cruising calmly through mid-water.`;
  }

  if (/(oxygen|gasp|surface|ripple|breath|suffocat|air stone)/i.test(q)) {
    const liveNote =
      context.oxygenLevel === 'low'
        ? `${simPrefix}Low dissolved oxygen is currently active in the scene! `
        : '';
    return `${liveNote}When dissolved oxygen drops too low, the Red Tilapia slow down, rise near the top of the tank, tilt nose-up, and gulp air—creating ripples on the surface as a visual warning to check the aeration air pump and air stones.`;
  }

  if (/(brown|murky|dirty|clog|clean.*filter|filter.*clean|maintenance)/i.test(q)) {
    const liveNote =
      context.filterCondition === 'needs-cleaning'
        ? `${simPrefix}The filter-cleaning warning is currently active! `
        : '';
    return `${liveNote}When the filter array needs cleaning, solid fish waste is no longer trapped cleanly across the five stages—turning water murky brown in the pipes, Azolla trays, and fish tank to signal that filter maintenance is due.`;
  }

  if (/(pre-?filter|biomass|ph filter|return filter|5 filter|five filter|filter array|filters do)/i.test(q)) {
    if (/pre-?filter/i.test(q)) {
      return 'Stage 1 is the Pre-Filter (warm bronze band, sieve symbol). Water from the fish tank enters here first so large dirt, coarse solid waste, and unwanted particles are trapped before reaching the biological stages.';
    }
    if (/1st biomass|first biomass/i.test(q)) {
      return 'Stage 2 is the 1st Biomass Filter (green band, single-leaf "1" symbol). It acts as the main biomass stage—capturing remaining suspended fish solids while starting biological breakdown.';
    }
    if (/2nd biomass|second biomass/i.test(q)) {
      return 'Stage 3 is the 2nd Biomass Filter (teal band, twin-leaf "2" symbol). It provides extra biological filtration by supporting beneficial bacteria that convert waste into plant-friendly nutrients.';
    }
    if (/ph/i.test(q)) {
      return 'Stage 4 is the pH Filter (blue band, pH balance scale symbol). It helps stabilize and keep water pH balanced so conditions stay comfortable for both the Red Tilapia and the Azolla plants.';
    }
    if (/return filter/i.test(q)) {
      return 'Stage 5 is the Return Filter (aqua band, sparkling droplet symbol). It performs final polishing filtration to remove any remaining fine impurities before clear, nutrient-rich water flows to the Azolla beds.';
    }
    return 'Water passes through five sequential filters in order: 1) Pre-Filter (removes large debris), 2) 1st Biomass Filter (traps suspended fish solids), 3) 2nd Biomass Filter (extra beneficial bacteria), 4) pH Filter (balances water pH), and 5) Return Filter (final polishing before the Azolla beds).';
  }

  if (/(azolla|fern|plant|bed|tray|ion|nitrogen|ammonia|phosphorus|green|violet|purple)/i.test(q)) {
    return 'Azolla is a fast-growing floating water fern grown across three stacked trays. After the filters remove solid waste, Azolla roots absorb dissolved nitrogen (green diamonds) and phosphorus (violet spheres) as plant food—returning clean water to the tank and growing harvestable fish feed.';
  }

  if (/(air ?pump|amber|hose|bubble|aerat)/i.test(q)) {
    return 'The air pump sits underneath the Azolla beds and supplies air only—it never pumps water. Four separate amber hoses carry air to one air stone in the fish tank and one in each of the three Azolla trays to keep dissolved oxygen healthy.';
  }

  if (/(grid|cover|mesh|lid|net)/i.test(q)) {
    return 'The removable protective grid sits on top of the circular fish tank to keep the Red Tilapia safely inside and block leaves or debris from falling in. You can toggle it with "Hide grid" or watch it lift during the Tank description.';
  }

  if (/(fish|tilapia|swim|feed)/i.test(q)) {
    return 'The circular tank houses Red Tilapia. In healthy, well-aerated water they weave calmly across mid-water; their natural waste supplies nutrients that travel through the five filters to feed the Azolla beds.';
  }

  if (/(flow|pipe|water|loop|cycle|system|aras|work)/i.test(q)) {
    return 'ARAS circulates water in a clean loop: Fish Tank (murky waste + N & P ions) to the 5-Stage Filter Array (removes brown solids), then to the 3 Parallel Azolla Beds (absorbs dissolved N & P ions), and back by gravity as clean blue water with bubbles. Air runs separately via the amber hoses.';
  }

  return 'I can explain how the Fish Tank, 5-Stage Filter Array, Azolla Beds, Air Pump, or water circulation work—and what happens during low oxygen or dirty-filter alerts. Try asking about any component or double-click a part in the 3D scene to inspect it!';
}

function isTargetConfigured(target: CloudTarget): boolean {
  const preset = CLOUD_PROVIDER_PRESETS[target.provider];
  if (preset.requiresCustomEndpoint && !target.endpoint.trim()) {
    return false;
  }
  if (preset.requiresApiKey && !target.apiKey.trim()) {
    // Allow Gemini custom proxy URL without an API key.
    if (target.provider === 'gemini' && target.endpoint.trim()) {
      return true;
    }
    return false;
  }
  return true;
}

function getConfiguredCloudTargets(config: AiConfig): CloudTarget[] {
  const targets: CloudTarget[] = [];

  const primary: CloudTarget = {
    slot: 'primary',
    provider: config.cloudProvider,
    endpoint: config.cloudEndpoint,
    model: config.cloudModel,
    apiKey: config.cloudApiKey,
  };
  if (isTargetConfigured(primary)) {
    targets.push(primary);
  }

  if (config.backupCloudProvider && config.backupCloudProvider !== 'none') {
    const backup: CloudTarget = {
      slot: 'backup',
      provider: config.backupCloudProvider,
      endpoint: config.backupCloudEndpoint,
      model: config.backupCloudModel,
      apiKey: config.backupCloudApiKey,
    };
    if (isTargetConfigured(backup)) {
      targets.push(backup);
    }
  }

  return targets;
}

function formatCloudLabel(target: CloudTarget, serverProvider?: string, serverModel?: string): string {
  const preset = CLOUD_PROVIDER_PRESETS[target.provider];
  if (target.provider === 'cloudflare-worker' && (serverProvider || serverModel)) {
    const inner = [serverProvider, serverModel].filter(Boolean).join(' · ');
    return `Cloud · School Proxy (${inner})`;
  }
  const model = serverModel || target.model.trim() || preset.defaultModel;
  return `Cloud · ${preset.shortLabel} (${model})`;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function callCloudTarget(
  fetchImpl: typeof fetch,
  target: CloudTarget,
  systemPrompt: string,
  question: string,
  history: readonly AiChatTurn[],
  timeoutMs: number,
): Promise<{ text: string; modelLabel: string; skipped?: string[] }> {
  const preset = CLOUD_PROVIDER_PRESETS[target.provider];
  const model = target.model.trim() || preset.defaultModel;

  if (target.provider === 'gemini') {
    const apiKey = target.apiKey.trim();
    const customEndpoint = target.endpoint.trim();
    if (!apiKey && !customEndpoint) {
      throw new Error('Gemini API key or proxy endpoint is not configured');
    }

    const url = customEndpoint
      ? customEndpoint
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const contents = [
      ...history.slice(-6).map(turn => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.text }],
      })),
      { role: 'user', parts: [{ text: question }] },
    ];

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (customEndpoint && apiKey) {
      headers['x-goog-api-key'] = apiKey;
    }

    const res = await fetchWithTimeout(
      fetchImpl,
      url,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.6, maxOutputTokens: 240 },
        }),
      },
      timeoutMs,
    );
    if (!res.ok) {
      const hint = res.status === 429 ? 'rate limit reached' : `HTTP ${res.status}`;
      throw new Error(`Gemini ${hint}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = cleanSpokenReply(
      json.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('') ?? '',
    );
    if (!text) throw new Error('Gemini returned an empty response');
    return { text, modelLabel: formatCloudLabel(target) };
  }

  // OpenAI-compatible path: Groq, OpenRouter, Cloudflare School Worker, or Custom Endpoint.
  const endpoint = target.endpoint.trim() || preset.defaultEndpoint;
  if (!endpoint) throw new Error(`${preset.shortLabel} endpoint URL is not configured`);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = target.apiKey.trim();
  if (apiKey) {
    if (target.provider === 'cloudflare-worker') {
      headers['X-ARAS-Token'] = apiKey;
      headers.Authorization = `Bearer ${apiKey}`;
    } else {
      headers.Authorization = `Bearer ${apiKey}`;
    }
  }
  if (target.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://aras-desktop.local';
    headers['X-Title'] = 'ARAS Desktop';
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map(turn => ({ role: turn.role, content: turn.text })),
    { role: 'user', content: question },
  ];

  const res = await fetchWithTimeout(
    fetchImpl,
    endpoint,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        max_tokens: 240,
      }),
    },
    timeoutMs,
  );
  if (!res.ok) {
    const hint = res.status === 429 ? 'rate limit reached' : `HTTP ${res.status}`;
    throw new Error(`${preset.shortLabel} ${hint}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    reply?: string;
    text?: string;
    providerUsed?: string;
    modelUsed?: string;
    skipped?: string[];
  };
  const rawContent = json.choices?.[0]?.message?.content ?? json.reply ?? json.text ?? '';
  const text = cleanSpokenReply(rawContent);
  if (!text) throw new Error(`${preset.shortLabel} returned an empty response`);
  return {
    text,
    modelLabel: formatCloudLabel(target, json.providerUsed, json.modelUsed),
    skipped: Array.isArray(json.skipped) ? json.skipped : undefined,
  };
}

async function callLocalOllama(
  fetchImpl: typeof fetch,
  config: AiConfig,
  systemPrompt: string,
  question: string,
  history: readonly AiChatTurn[],
  timeoutMs: number,
): Promise<string> {
  const baseUrl = normalizeBaseUrl(config.localBaseUrl || DEFAULT_AI_CONFIG.localBaseUrl);
  const model = config.localModel.trim() || DEFAULT_AI_CONFIG.localModel;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map(turn => ({ role: turn.role, content: turn.text })),
    { role: 'user', content: question },
  ];

  const res = await fetchWithTimeout(
    fetchImpl,
    `${baseUrl}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        options: { temperature: 0.6, num_predict: 220 },
      }),
    },
    timeoutMs,
  );
  if (!res.ok) throw new Error(`Local AI HTTP ${res.status}`);
  const json = (await res.json()) as { message?: { content?: string }; response?: string };
  const text = cleanSpokenReply(json.message?.content ?? json.response ?? '');
  if (!text) throw new Error('Local AI returned an empty response');
  return text;
}

function buildCacheKey(question: string, context: ArasAssistantContext, config: AiConfig): string {
  const normalizedQ = question.toLowerCase().replace(/\s+/g, ' ').trim();
  return [
    config.cloudProvider,
    config.cloudModel,
    config.backupCloudProvider,
    context.dataSource,
    context.oxygenLevel,
    context.filterCondition,
    context.inspectedComponent ?? 'overview',
    normalizedQ,
  ].join('|');
}

/**
 * Dual-mode ARAS AI Assistant service supporting:
 * - Cloud AI over Wi-Fi with free provider presets (Cloudflare School Proxy, Groq, Gemini Flash-Lite, OpenRouter :free)
 *   plus automatic multi-provider failover and token-saving response caching
 * - Ultra-light Local AI via Ollama (for capable 8 GB+ PCs)
 * - Automatic failover to a context-aware built-in Offline ARAS Guide
 */
export function createAiService(options: AiServiceOptions = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const now = options.now ?? (() => new Date());
  const cloudTimeoutMs = options.cloudTimeoutMs ?? 12_000;
  const localTimeoutMs = options.localTimeoutMs ?? 25_000;
  const cacheTtlMs = options.cacheTtlMs ?? 10 * 60 * 1000;
  const storage =
    options.storage !== undefined
      ? options.storage
      : typeof window !== 'undefined' && 'localStorage' in window
        ? window.localStorage
        : null;

  const responseCache = new Map<string, CacheEntry>();

  function loadStoredConfig(): AiConfig {
    let parsed: Partial<AiConfig> = {};
    if (storage) {
      try {
        const raw = storage.getItem(STORAGE_KEY) ?? storage.getItem(LEGACY_STORAGE_KEY);
        if (raw) parsed = JSON.parse(raw) as Partial<AiConfig>;
      } catch {
        parsed = {};
      }
    }
    return {
      ...DEFAULT_AI_CONFIG,
      ...parsed,
      ...options.initialConfig,
    };
  }

  let config: AiConfig = loadStoredConfig();

  function getConfig(): AiConfig {
    return { ...config };
  }

  function clearCache(): void {
    responseCache.clear();
  }

  function updateConfig(patch: Partial<AiConfig>): AiConfig {
    config = { ...config, ...patch };
    responseCache.clear();
    if (storage) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(config));
      } catch {
        // Ignore storage quota or privacy-mode errors.
      }
    }
    return getConfig();
  }

  async function probeLocalAi(baseUrlOverride?: string): Promise<LocalProbeResult> {
    if (!fetchImpl) {
      return { reachable: false, models: [], error: 'Fetch API unavailable' };
    }
    const baseUrl = normalizeBaseUrl(baseUrlOverride ?? config.localBaseUrl);
    if (!baseUrl) {
      return { reachable: false, models: [], error: 'Local AI URL is empty' };
    }
    try {
      const res = await fetchWithTimeout(fetchImpl, `${baseUrl}/api/tags`, { method: 'GET' }, 3500);
      if (!res.ok) {
        return { reachable: false, models: [], error: `HTTP ${res.status}` };
      }
      const json = (await res.json()) as { models?: Array<{ name?: string }> };
      const models = (json.models ?? []).map(m => m.name ?? '').filter(Boolean);
      return { reachable: true, models };
    } catch (cause) {
      return {
        reachable: false,
        models: [],
        error: cause instanceof Error ? cause.message : String(cause),
      };
    }
  }

  async function probeCloudAi(): Promise<CloudProbeResult> {
    const started = now().getTime();
    if (!fetchImpl) {
      return { ok: false, label: 'Cloud AI', latencyMs: 0, detail: 'Fetch API unavailable' };
    }
    const targets = getConfiguredCloudTargets(config);
    if (targets.length === 0) {
      return {
        ok: false,
        label: 'Cloud AI',
        latencyMs: 0,
        detail: 'Add a free API key (Groq, Gemini, OpenRouter) or a Cloudflare Worker URL first.',
      };
    }

    const sampleContext: ArasAssistantContext = {
      oxygenLevel: 'normal',
      filterCondition: 'normal',
      inspectedComponent: null,
      dataSource: 'simulation',
    };
    const errors: string[] = [];

    for (const target of targets) {
      try {
        const res = await callCloudTarget(
          fetchImpl,
          target,
          buildArasSystemPrompt(sampleContext),
          'Say hello in one short sentence as Emma the ARAS guide.',
          [],
          cloudTimeoutMs,
        );
        const skippedNote =
          res.skipped && res.skipped.length > 0 ? ` · Skipped: ${res.skipped.join(' | ')}` : '';
        return {
          ok: true,
          label: `${res.modelLabel}${skippedNote}`,
          latencyMs: Math.max(1, now().getTime() - started),
          detail: res.text,
        };
      } catch (cause) {
        const msg = cause instanceof Error ? cause.message : String(cause);
        errors.push(`${target.slot}: ${msg}`);
      }
    }

    return {
      ok: false,
      label: 'Cloud AI',
      latencyMs: Math.max(1, now().getTime() - started),
      detail: errors.join(' · '),
    };
  }

  async function ask(
    question: string,
    context: ArasAssistantContext,
    history: readonly AiChatTurn[] = [],
  ): Promise<AiReply> {
    const trimmed = question.trim();
    const timestamp = now().toISOString();
    if (!trimmed) {
      return {
        text: 'Ask me anything about the Fish Tank, Azolla Beds, 5-Stage Filter Array, or Air Pump!',
        provider: 'offline',
        modelLabel: 'Offline ARAS Guide',
        timestamp,
      };
    }

    const systemPrompt = buildArasSystemPrompt(context);
    const failures: string[] = [];
    const canUseCache = history.length === 0 && cacheTtlMs > 0;
    const cacheKey = canUseCache ? buildCacheKey(trimmed, context, config) : '';

    const tryCloud = async (): Promise<AiReply | null> => {
      if (!fetchImpl) return null;
      const targets = getConfiguredCloudTargets(config);
      if (targets.length === 0) return null;

      if (canUseCache) {
        const hit = responseCache.get(cacheKey);
        if (hit && hit.expiresAt > now().getTime()) {
          return {
            text: hit.text,
            provider: 'cloud',
            modelLabel: `${hit.modelLabel} · cached`,
            cached: true,
            timestamp: now().toISOString(),
          };
        }
        if (hit) responseCache.delete(cacheKey);
      }

      for (const target of targets) {
        try {
          const result = await callCloudTarget(
            fetchImpl,
            target,
            systemPrompt,
            trimmed,
            history,
            cloudTimeoutMs,
          );
          if (canUseCache) {
            if (responseCache.size >= MAX_CACHE_ENTRIES) {
              const oldestKey = responseCache.keys().next().value;
              if (oldestKey !== undefined) responseCache.delete(oldestKey);
            }
            responseCache.set(cacheKey, {
              text: result.text,
              modelLabel: result.modelLabel,
              expiresAt: now().getTime() + cacheTtlMs,
            });
          }
          return {
            text: result.text,
            provider: 'cloud',
            modelLabel: result.modelLabel,
            fallbackReason:
              target.slot === 'backup' && failures.length > 0
                ? `Switched to backup after ${failures.join('; ')}`
                : undefined,
            timestamp: now().toISOString(),
          };
        } catch (cause) {
          const msg = cause instanceof Error ? cause.message : String(cause);
          failures.push(`${CLOUD_PROVIDER_PRESETS[target.provider].shortLabel} unavailable (${msg})`);
        }
      }
      return null;
    };

    const tryLocal = async (): Promise<AiReply | null> => {
      if (!fetchImpl || !config.localBaseUrl.trim()) return null;
      try {
        const text = await callLocalOllama(
          fetchImpl,
          config,
          systemPrompt,
          trimmed,
          history,
          localTimeoutMs,
        );
        return {
          text,
          provider: 'local',
          modelLabel: `Local AI (${config.localModel || DEFAULT_AI_CONFIG.localModel})`,
          timestamp: now().toISOString(),
        };
      } catch (cause) {
        failures.push(
          `Local AI unavailable (${cause instanceof Error ? cause.message : String(cause)})`,
        );
        return null;
      }
    };

    if (config.mode === 'cloud') {
      const cloudReply = await tryCloud();
      if (cloudReply) return cloudReply;
      if (getConfiguredCloudTargets(config).length === 0) {
        failures.push('Cloud AI not configured yet (add a free API key or School Proxy URL in Settings)');
      }
    } else if (config.mode === 'local') {
      const localReply = await tryLocal();
      if (localReply) return localReply;
    } else if (config.mode === 'auto') {
      const cloudReply = await tryCloud();
      if (cloudReply) return cloudReply;

      const localReply = await tryLocal();
      if (localReply) return localReply;
    }

    return {
      text: answerOffline(trimmed, context),
      provider: 'offline',
      modelLabel: 'Offline ARAS Guide',
      fallbackReason: failures.length > 0 ? failures.join(' · ') : undefined,
      timestamp: now().toISOString(),
    };
  }

  return {
    getConfig,
    updateConfig,
    clearCache,
    probeCloudAi,
    probeLocalAi,
    ask,
  };
}
