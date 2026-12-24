<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import type { OxygenLevel } from '../three/fishBehaviour';
import type { FilterCondition } from '../three/waterPipes';
import type { DataSourceMode } from '../services/notificationService';
import type { InspectableComponentId } from '../services/componentTutorial';
import {
  CLOUD_PROVIDER_LIST,
  CLOUD_PROVIDER_PRESETS,
  createAiService,
  getSuggestedPrompts,
  RECOMMENDED_LOCAL_MODELS,
  type AiChatTurn,
  type AiConfig,
  type AiMode,
  type ArasAssistantContext,
  type BackupCloudProvider,
  type CloudProbeResult,
  type CloudProvider,
  type LocalProbeResult,
  type ResolvedAiProvider,
} from '../services/aiService';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  provider?: ResolvedAiProvider;
  modelLabel?: string;
  fallbackReason?: string;
}

const props = defineProps<{
  oxygenLevel: OxygenLevel;
  filterCondition: FilterCondition;
  inspectedComponent: InspectableComponentId | null;
  dataSource: DataSourceMode;
  isSpeaking?: boolean;
  onSpeakText?: (text: string) => void;
  onStopSpeaking?: () => void;
}>();

const aiService = createAiService();
const open = ref(false);
const settingsOpen = ref(false);
const draft = ref('');
const thinking = ref(false);
const speakingMessageId = ref<string | null>(null);
const config = ref<AiConfig>(aiService.getConfig());
const cloudProbeBusy = ref(false);
const cloudProbeResult = ref<CloudProbeResult | null>(null);
const probeBusy = ref(false);
const probeResult = ref<LocalProbeResult | null>(null);
const threadHost = ref<HTMLDivElement>();

const messages = ref<ChatMessage[]>([
  {
    id: 'welcome',
    role: 'assistant',
    text: 'Hi! I’m Emma, your ARAS guide. Ask me what is happening in the tank right now, how the 5 filters or Azolla beds work, or tap a quick question below.',
    provider: 'offline',
    modelLabel: 'Offline ARAS Guide',
  },
]);

const liveContext = computed<ArasAssistantContext>(() => ({
  oxygenLevel: props.oxygenLevel,
  filterCondition: props.filterCondition,
  inspectedComponent: props.inspectedComponent,
  dataSource: props.dataSource,
}));

const suggestedPrompts = computed(() => getSuggestedPrompts(liveContext.value));

const primaryPreset = computed(() => CLOUD_PROVIDER_PRESETS[config.value.cloudProvider]);

const backupPreset = computed(() =>
  config.value.backupCloudProvider !== 'none'
    ? CLOUD_PROVIDER_PRESETS[config.value.backupCloudProvider]
    : null,
);

const modeBadgeLabel = computed(() => {
  switch (config.value.mode) {
    case 'cloud':
      return primaryPreset.value.shortLabel;
    case 'local':
      return 'Local AI';
    case 'offline':
      return 'Offline Guide';
    default:
      return 'Auto';
  }
});

const statusStripText = computed(() => {
  const parts: string[] = [props.dataSource === 'simulation' ? 'Simulated mode' : 'Live sensors'];
  if (props.oxygenLevel === 'low') parts.push('⚠ Low oxygen active');
  if (props.filterCondition === 'needs-cleaning') parts.push('⚠ Filters need cleaning');
  if (props.oxygenLevel === 'normal' && props.filterCondition === 'normal') {
    parts.push('System normal');
  }
  return parts.join(' · ');
});

function saveSettings() {
  config.value = aiService.updateConfig({ ...config.value });
}

function setMode(mode: AiMode) {
  config.value = aiService.updateConfig({ mode });
}

function onPrimaryProviderChange(provider: CloudProvider) {
  const preset = CLOUD_PROVIDER_PRESETS[provider];
  cloudProbeResult.value = null;
  config.value = aiService.updateConfig({
    cloudProvider: provider,
    cloudModel: preset.defaultModel,
    cloudEndpoint: preset.requiresCustomEndpoint ? config.value.cloudEndpoint : '',
  });
}

function onBackupProviderChange(provider: BackupCloudProvider) {
  cloudProbeResult.value = null;
  if (provider === 'none') {
    config.value = aiService.updateConfig({ backupCloudProvider: 'none' });
    return;
  }
  const preset = CLOUD_PROVIDER_PRESETS[provider];
  config.value = aiService.updateConfig({
    backupCloudProvider: provider,
    backupCloudModel: preset.defaultModel,
    backupCloudEndpoint: preset.requiresCustomEndpoint ? config.value.backupCloudEndpoint : '',
  });
}

async function runCloudProbe() {
  cloudProbeBusy.value = true;
  cloudProbeResult.value = null;
  try {
    saveSettings();
    cloudProbeResult.value = await aiService.probeCloudAi();
  } finally {
    cloudProbeBusy.value = false;
  }
}

async function runLocalProbe() {
  probeBusy.value = true;
  probeResult.value = null;
  try {
    saveSettings();
    probeResult.value = await aiService.probeLocalAi(config.value.localBaseUrl);
  } finally {
    probeBusy.value = false;
  }
}

function selectDetectedModel(modelName: string) {
  config.value = aiService.updateConfig({ localModel: modelName });
}

function scrollToBottom() {
  nextTick(() => {
    if (threadHost.value) {
      threadHost.value.scrollTop = threadHost.value.scrollHeight;
    }
  });
}

async function sendQuestion(rawText?: string) {
  const text = (rawText ?? draft.value).trim();
  if (!text || thinking.value) return;
  draft.value = '';
  settingsOpen.value = false;

  const history: AiChatTurn[] = messages.value
    .filter(m => m.id !== 'welcome')
    .map(m => ({ role: m.role, text: m.text }));

  messages.value.push({
    id: `u-${Date.now()}`,
    role: 'user',
    text,
  });
  scrollToBottom();

  thinking.value = true;
  try {
    const reply = await aiService.ask(text, liveContext.value, history);
    messages.value.push({
      id: `a-${Date.now()}`,
      role: 'assistant',
      text: reply.text,
      provider: reply.provider,
      modelLabel: reply.modelLabel,
      fallbackReason: reply.fallbackReason,
    });
  } finally {
    thinking.value = false;
    scrollToBottom();
  }
}

function toggleSpeakMessage(msg: ChatMessage) {
  if (!props.onSpeakText) return;
  if (props.isSpeaking && speakingMessageId.value === msg.id) {
    props.onStopSpeaking?.();
    speakingMessageId.value = null;
  } else {
    speakingMessageId.value = msg.id;
    props.onSpeakText(msg.text);
  }
}

function providerTagIcon(provider?: ResolvedAiProvider): string {
  if (provider === 'cloud') return '☁';
  if (provider === 'local') return '💻';
  return '📘';
}
</script>

<template>
  <div class="assistant-root">
    <button
      v-if="!open"
      type="button"
      class="launcher-btn"
      aria-label="Open Ask ARAS AI assistant"
      @click="open = true"
    >
      <span aria-hidden="true">✨</span>
      <span>Ask ARAS</span>
      <span class="launcher-mode">{{ modeBadgeLabel }}</span>
    </button>

    <aside
      v-else
      class="assistant-panel"
      role="region"
      aria-label="Ask ARAS dual-mode AI assistant"
    >
      <header class="panel-header">
        <div class="header-title">
          <strong>✨ Ask ARAS</strong>
          <span class="mode-pill">{{ modeBadgeLabel }}</span>
        </div>
        <div class="header-actions">
          <button
            type="button"
            class="icon-btn"
            :aria-pressed="settingsOpen"
            title="AI mode and connection settings"
            @click="settingsOpen = !settingsOpen"
          >
            ⚙
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Close Ask ARAS assistant"
            @click="open = false"
          >
            ✕
          </button>
        </div>
      </header>

      <div class="status-strip" :class="{ 'has-alert': oxygenLevel === 'low' || filterCondition === 'needs-cleaning' }">
        {{ statusStripText }}
      </div>

      <section v-if="settingsOpen" class="settings-body" aria-label="AI Mode Settings">
        <div class="field-group">
          <label class="field-label" for="ai-mode-select">AI Mode</label>
          <select
            id="ai-mode-select"
            :value="config.mode"
            class="field-input"
            @change="setMode(($event.target as HTMLSelectElement).value as AiMode)"
          >
            <option value="auto">Auto (Cloud Wi-Fi → Local → Offline)</option>
            <option value="cloud">Cloud AI (Wi-Fi · Best for low-end PCs & tablets)</option>
            <option value="local">Local AI (Ollama · Capable 8 GB+ PCs)</option>
            <option value="offline">Offline Built-in Guide (0% CPU · No Wi-Fi)</option>
          </select>
        </div>

        <div v-if="config.mode === 'auto' || config.mode === 'cloud'" class="settings-card">
          <h3>☁ Cloud AI (Wi-Fi · Free Tiers)</h3>
          <div class="field-group">
            <label class="field-label" for="cloud-provider">Primary Provider</label>
            <select
              id="cloud-provider"
              :value="config.cloudProvider"
              class="field-input"
              @change="onPrimaryProviderChange(($event.target as HTMLSelectElement).value as CloudProvider)"
            >
              <option v-for="preset in CLOUD_PROVIDER_LIST" :key="preset.id" :value="preset.id">
                {{ preset.label }}
              </option>
            </select>
            <span class="field-hint">{{ primaryPreset.helperText }}</span>
          </div>

          <div v-if="config.cloudProvider !== 'cloudflare-worker'" class="field-group">
            <label class="field-label" for="cloud-model">Model</label>
            <input
              id="cloud-model"
              v-model="config.cloudModel"
              list="primary-cloud-models"
              type="text"
              class="field-input"
              :placeholder="primaryPreset.defaultModel"
              @change="saveSettings()"
            />
            <datalist id="primary-cloud-models">
              <option v-for="m in primaryPreset.suggestedModels" :key="m" :value="m" />
            </datalist>
          </div>

          <div class="field-group">
            <label class="field-label" for="cloud-key">
              {{ config.cloudProvider === 'cloudflare-worker' ? 'Shared App Token (optional)' : 'API Key (stored locally on this device)' }}
            </label>
            <input
              id="cloud-key"
              v-model="config.cloudApiKey"
              type="password"
              class="field-input"
              :placeholder="primaryPreset.keyPlaceholder"
              @change="saveSettings()"
            />
          </div>

          <div
            v-if="primaryPreset.requiresCustomEndpoint || config.cloudProvider === 'gemini'"
            class="field-group"
          >
            <label class="field-label" for="cloud-endpoint">
              {{ primaryPreset.requiresCustomEndpoint ? 'Worker / Endpoint URL' : 'Proxy URL (optional)' }}
            </label>
            <input
              id="cloud-endpoint"
              v-model="config.cloudEndpoint"
              type="url"
              class="field-input"
              :placeholder="primaryPreset.endpointPlaceholder"
              @change="saveSettings()"
            />
          </div>

          <div class="sub-divider">
            <div class="field-group">
              <label class="field-label" for="backup-cloud-provider">
                Backup Free Provider (Auto-failover on rate limit)
              </label>
              <select
                id="backup-cloud-provider"
                :value="config.backupCloudProvider"
                class="field-input"
                @change="onBackupProviderChange(($event.target as HTMLSelectElement).value as BackupCloudProvider)"
              >
                <option value="none">None (use primary only)</option>
                <option v-for="preset in CLOUD_PROVIDER_LIST" :key="preset.id" :value="preset.id">
                  {{ preset.label }}
                </option>
              </select>
            </div>

            <template v-if="backupPreset">
              <div v-if="config.backupCloudProvider !== 'cloudflare-worker'" class="field-group">
                <label class="field-label" for="backup-cloud-model">Backup Model</label>
                <input
                  id="backup-cloud-model"
                  v-model="config.backupCloudModel"
                  list="backup-cloud-models"
                  type="text"
                  class="field-input"
                  :placeholder="backupPreset.defaultModel"
                  @change="saveSettings()"
                />
                <datalist id="backup-cloud-models">
                  <option v-for="m in backupPreset.suggestedModels" :key="m" :value="m" />
                </datalist>
              </div>
              <div class="field-group">
                <label class="field-label" for="backup-cloud-key">Backup API Key / Token</label>
                <input
                  id="backup-cloud-key"
                  v-model="config.backupCloudApiKey"
                  type="password"
                  class="field-input"
                  :placeholder="backupPreset.keyPlaceholder"
                  @change="saveSettings()"
                />
              </div>
              <div
                v-if="backupPreset.requiresCustomEndpoint || config.backupCloudProvider === 'gemini'"
                class="field-group"
              >
                <label class="field-label" for="backup-cloud-endpoint">Backup Endpoint URL</label>
                <input
                  id="backup-cloud-endpoint"
                  v-model="config.backupCloudEndpoint"
                  type="url"
                  class="field-input"
                  :placeholder="backupPreset.endpointPlaceholder"
                  @change="saveSettings()"
                />
              </div>
            </template>
          </div>

          <div class="probe-row">
            <button type="button" class="small-btn" :disabled="cloudProbeBusy" @click="runCloudProbe()">
              {{ cloudProbeBusy ? 'Testing…' : 'Test Cloud AI' }}
            </button>
            <span
              v-if="cloudProbeResult"
              class="probe-status"
              :class="{ 'is-ok': cloudProbeResult.ok }"
            >
              {{
                cloudProbeResult.ok
                  ? `Connected · ${cloudProbeResult.label} (${cloudProbeResult.latencyMs} ms)`
                  : `Failed (${cloudProbeResult.detail})`
              }}
            </span>
          </div>
        </div>

        <div v-if="config.mode === 'auto' || config.mode === 'local'" class="settings-card">
          <h3>💻 Local AI (Ollama)</h3>
          <div class="field-group">
            <label class="field-label" for="local-url">Ollama Base URL</label>
            <input
              id="local-url"
              v-model="config.localBaseUrl"
              type="url"
              class="field-input"
              placeholder="http://localhost:11434"
              @change="saveSettings()"
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="local-model">Lightweight Model</label>
            <input
              id="local-model"
              v-model="config.localModel"
              list="recommended-local-models"
              type="text"
              class="field-input"
              placeholder="qwen2.5:1.5b"
              @change="saveSettings()"
            />
            <datalist id="recommended-local-models">
              <option v-for="m in RECOMMENDED_LOCAL_MODELS" :key="m.id" :value="m.id">
                {{ m.label }}
              </option>
            </datalist>
          </div>
          <div class="probe-row">
            <button type="button" class="small-btn" :disabled="probeBusy" @click="runLocalProbe()">
              {{ probeBusy ? 'Checking…' : 'Check local AI' }}
            </button>
            <span v-if="probeResult" class="probe-status" :class="{ 'is-ok': probeResult.reachable }">
              {{
                probeResult.reachable
                  ? `Connected (${probeResult.models.length} model${probeResult.models.length === 1 ? '' : 's'})`
                  : `Offline (${probeResult.error || 'not reachable'})`
              }}
            </span>
          </div>
          <div v-if="probeResult?.reachable && probeResult.models.length > 0" class="detected-models">
            <button
              v-for="m in probeResult.models.slice(0, 6)"
              :key="m"
              type="button"
              class="chip-btn"
              @click="selectDetectedModel(m)"
            >
              {{ m }}
            </button>
          </div>
        </div>

        <p class="settings-note">
          Identical questions in the same scene state are cached automatically to save free tokens. If Cloud and Local AI are unavailable, Ask ARAS falls back to the built-in Offline ARAS Guide.
        </p>
        <button type="button" class="done-btn" @click="settingsOpen = false">Back to chat</button>
      </section>

      <template v-else>
        <div ref="threadHost" class="message-thread">
          <div
            v-for="msg in messages"
            :key="msg.id"
            class="bubble"
            :class="`is-${msg.role}`"
          >
            <p class="bubble-text">{{ msg.text }}</p>
            <div v-if="msg.role === 'assistant'" class="bubble-meta">
              <span class="source-tag">
                {{ providerTagIcon(msg.provider) }} {{ msg.modelLabel }}
              </span>
              <button
                v-if="onSpeakText"
                type="button"
                class="speak-btn"
                @click="toggleSpeakMessage(msg)"
              >
                {{ isSpeaking && speakingMessageId === msg.id ? '⏹ Stop' : '🔊 Read' }}
              </button>
            </div>
            <p v-if="msg.fallbackReason" class="fallback-note">{{ msg.fallbackReason }}</p>
          </div>
          <div v-if="thinking" class="bubble is-assistant is-thinking">
            <p class="bubble-text">Thinking…</p>
          </div>
        </div>

        <div class="quick-prompts" aria-label="Suggested questions">
          <button
            v-for="prompt in suggestedPrompts"
            :key="prompt"
            type="button"
            class="chip-btn"
            :disabled="thinking"
            @click="sendQuestion(prompt)"
          >
            {{ prompt }}
          </button>
        </div>

        <form class="composer" @submit.prevent="sendQuestion()">
          <input
            v-model="draft"
            type="text"
            class="composer-input"
            placeholder="Ask Emma about the tank, filters, Azolla…"
            aria-label="Ask ARAS a question"
            :disabled="thinking"
          />
          <button type="submit" class="send-btn" :disabled="thinking || !draft.trim()">
            Send
          </button>
        </form>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.assistant-root { position: absolute; top: 20px; right: 28px; z-index: 12; pointer-events: none; }
.launcher-btn { pointer-events: auto; display: inline-flex; align-items: center; gap: 8px; padding: 9px 14px; border: 1.5px solid #267e95; border-radius: 999px; background: #f5fcfdf2; color: #174957; font-weight: 600; cursor: pointer; box-shadow: 0 6px 18px rgba(24, 62, 74, 0.14); }
.launcher-btn:hover { background: #ffffff; }
.launcher-mode { font-size: 0.72rem; padding: 2px 7px; border-radius: 999px; background: #dceff5; color: #195668; }
.assistant-panel { pointer-events: auto; width: min(385px, calc(100vw - 32px)); max-height: calc(100vh - 115px); display: flex; flex-direction: column; border: 1.5px solid #7fb2c2; border-radius: 16px; background: #f8fcfdf7; color: #1a3b45; box-shadow: 0 14px 34px rgba(20, 56, 68, 0.18); overflow: hidden; }
.panel-header { display: flex; align-items: center; justify-content: space-between; padding: 11px 14px; background: #eaf6fa; border-bottom: 1px solid #cfe4eb; }
.header-title { display: flex; align-items: center; gap: 8px; }
.mode-pill { font-size: 0.72rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: #d4ecf4; color: #165163; }
.header-actions { display: flex; gap: 6px; }
.icon-btn { width: 30px; height: 30px; padding: 0; border: 1px solid #a6c4ce; border-radius: 8px; background: #ffffffcc; color: #204c59; cursor: pointer; font-size: 0.9rem; }
.icon-btn:hover { background: #ffffff; }
.status-strip { padding: 6px 14px; font-size: 0.75rem; font-weight: 600; background: #eef7f2; color: #225c42; border-bottom: 1px solid #d5e8df; }
.status-strip.has-alert { background: #fff4e5; color: #6e3b0c; border-bottom-color: #f0d3ad; }
.message-thread { flex: 1; min-height: 170px; max-height: 310px; overflow-y: auto; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.bubble { max-width: 90%; padding: 9px 12px; border-radius: 12px; font-size: 0.85rem; line-height: 1.42; }
.bubble.is-user { align-self: flex-end; background: #267e95; color: #ffffff; border-bottom-right-radius: 4px; }
.bubble.is-assistant { align-self: flex-start; background: #ffffff; border: 1px solid #d5e6ec; color: #1b3d47; border-bottom-left-radius: 4px; }
.bubble.is-thinking { opacity: 0.75; font-style: italic; }
.bubble-text { margin: 0; white-space: pre-wrap; }
.bubble-meta { margin-top: 6px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.7rem; color: #4d707b; }
.speak-btn { border: 1px solid #b8d2da; background: #f3fafc; color: #1d5768; border-radius: 999px; padding: 2px 8px; font-size: 0.7rem; cursor: pointer; }
.speak-btn:hover { background: #e3f4f9; }
.fallback-note { margin: 4px 0 0; font-size: 0.68rem; color: #8c5a20; }
.quick-prompts { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 14px; border-top: 1px solid #deedf2; background: #f2f9fb; }
.chip-btn { border: 1px solid #a8cad4; background: #ffffff; color: #1e5060; border-radius: 999px; padding: 4px 10px; font-size: 0.74rem; cursor: pointer; text-align: left; }
.chip-btn:hover { background: #e6f5fa; }
.composer { display: flex; gap: 8px; padding: 10px 14px; border-top: 1px solid #d4e6ec; background: #ffffff; }
.composer-input { flex: 1; border: 1px solid #a7c5ce; border-radius: 10px; padding: 8px 10px; font-size: 0.84rem; color: #1a3b45; }
.composer-input:focus { outline: 2px solid #267e95; border-color: #267e95; }
.send-btn { border: 1px solid #267e95; background: #267e95; color: #ffffff; border-radius: 10px; padding: 8px 13px; font-weight: 600; font-size: 0.84rem; cursor: pointer; }
.send-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.settings-body { padding: 12px 14px; overflow-y: auto; display: grid; gap: 10px; max-height: 450px; }
.settings-card { padding: 10px; border-radius: 10px; border: 1px solid #d4e6ec; background: #ffffff; display: grid; gap: 8px; }
.settings-card h3 { margin: 0; font-size: 0.84rem; color: #1b4f5e; }
.field-group { display: grid; gap: 4px; }
.field-label { font-size: 0.74rem; font-weight: 600; color: #365c67; }
.field-hint { font-size: 0.7rem; color: #4d707b; line-height: 1.35; }
.field-input { width: 100%; box-sizing: border-box; border: 1px solid #abc7d0; border-radius: 8px; padding: 6px 8px; font-size: 0.8rem; color: #1a3b45; background: #fbfefe; }
.sub-divider { padding-top: 8px; border-top: 1px dashed #d4e6ec; display: grid; gap: 8px; }
.probe-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.small-btn { border: 1px solid #96bac4; background: #eef8fb; color: #194d5c; border-radius: 8px; padding: 5px 10px; font-size: 0.76rem; font-weight: 600; cursor: pointer; }
.probe-status { font-size: 0.73rem; color: #8c481c; word-break: break-word; }
.probe-status.is-ok { color: #1d6b42; font-weight: 600; }
.detected-models { display: flex; flex-wrap: wrap; gap: 6px; }
.settings-note { margin: 0; font-size: 0.73rem; color: #4f6f79; line-height: 1.4; }
.done-btn { border: 1px solid #267e95; background: #267e95; color: #ffffff; border-radius: 10px; padding: 8px 12px; font-weight: 600; cursor: pointer; }
@media (max-width: 600px) { .assistant-root { top: 14px; right: 16px; } }
</style>
