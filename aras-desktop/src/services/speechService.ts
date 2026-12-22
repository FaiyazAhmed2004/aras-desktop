export interface SpeechUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  voice: SpeechSynthesisVoice | null;
  onstart: ((ev?: unknown) => void) | null;
  onend: ((ev?: unknown) => void) | null;
  onerror: ((ev?: { error?: string }) => void) | null;
}

export interface SpeechEngineLike {
  speak: (utterance: SpeechUtteranceLike) => void;
  cancel: () => void;
  getVoices?: () => SpeechSynthesisVoice[];
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface AudioElementLike {
  src: string;
  volume: number;
  currentTime: number;
  play: () => Promise<void> | void;
  pause: () => void;
  onplay: ((ev?: unknown) => void) | null;
  onended: ((ev?: unknown) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
}

export interface SpeechServiceOptions {
  engine?: SpeechEngineLike | null;
  createUtterance?: (text: string) => SpeechUtteranceLike;
  createAudio?: ((src: string) => AudioElementLike) | null;
  random?: () => number;
  rate?: number;
  pitch?: number;
  lang?: string;
  onSpeakingChange?: (speaking: boolean) => void;
}

export interface SpeakCallbacks {
  clipKey?: string;
  audioClips?: readonly string[];
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

export const DEFAULT_SPEECH_RATE = 0.94;
export const DEFAULT_SPEECH_PITCH = 1.02;

function pickPreferredEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const englishVoices = voices.filter(v => /^en\b/i.test(v.lang));
  if (!englishVoices.length) return voices[0] ?? null;

  const preferred = englishVoices.find(v =>
    /(natural|emma|ava|aria|jenny|zira|samantha|google us english)/i.test(v.name),
  );
  if (preferred) return preferred;
  return englishVoices.find(v => v.default) ?? englishVoices[0] ?? null;
}

/**
 * Offline desktop speech narrator.
 * Prefers pre-generated multi-variation neural audio clips (zero CPU/RAM load on
 * low-end PCs and tablets, rotating variations cleanly), with automatic fallback
 * to the browser/WebView2 Web Speech API whenever clips are unavailable.
 */
export function createSpeechService(options: SpeechServiceOptions = {}) {
  const hasNativeSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  const hasNativeAudio = typeof window !== 'undefined' && typeof window.Audio !== 'undefined';

  const engine: SpeechEngineLike | null =
    options.engine !== undefined
      ? options.engine
      : hasNativeSpeech
        ? (window.speechSynthesis as unknown as SpeechEngineLike)
        : null;

  const createAudio: ((src: string) => AudioElementLike) | null =
    options.createAudio !== undefined
      ? options.createAudio
      : hasNativeAudio
        ? (src: string) => new window.Audio(src) as unknown as AudioElementLike
        : null;

  const createUtterance =
    options.createUtterance ??
    ((text: string) => new window.SpeechSynthesisUtterance(text) as unknown as SpeechUtteranceLike);

  const random = options.random ?? Math.random;
  const rate = options.rate ?? DEFAULT_SPEECH_RATE;
  const pitch = options.pitch ?? DEFAULT_SPEECH_PITCH;
  const lang = options.lang ?? 'en-US';

  const supported = createAudio !== null || engine !== null;
  let enabled = supported;
  let speaking = false;
  let activeToken = 0;
  let activeAudio: AudioElementLike | null = null;
  let selectedVoice: SpeechSynthesisVoice | null = null;
  const lastClipIndexByKey = new Map<string, number>();

  function refreshVoice() {
    if (!engine?.getVoices) return;
    try {
      selectedVoice = pickPreferredEnglishVoice(engine.getVoices());
    } catch {
      selectedVoice = null;
    }
  }

  refreshVoice();
  const onVoicesChanged = () => refreshVoice();
  engine?.addEventListener?.('voiceschanged', onVoicesChanged);

  function setSpeaking(next: boolean) {
    if (speaking === next) return;
    speaking = next;
    options.onSpeakingChange?.(speaking);
  }

  function isSupported(): boolean {
    return supported;
  }

  function isEnabled(): boolean {
    return enabled && supported;
  }

  function isSpeaking(): boolean {
    return speaking;
  }

  function stopActiveAudio() {
    if (!activeAudio) return;
    const audio = activeAudio;
    activeAudio = null;
    audio.onplay = null;
    audio.onended = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore pause/seek errors when media hasn't loaded yet.
    }
  }

  function stop() {
    activeToken++;
    stopActiveAudio();
    if (engine) {
      try {
        engine.cancel();
      } catch {
        // Ignore platform cancel errors when idle.
      }
    }
    setSpeaking(false);
  }

  function setEnabled(next: boolean) {
    enabled = next && supported;
    if (!enabled) {
      stop();
    }
  }

  function pickClip(clipKey: string, clips: readonly string[]): string {
    if (clips.length === 1) return clips[0]!;
    const lastIdx = lastClipIndexByKey.get(clipKey);
    const candidates: number[] = [];
    for (let i = 0; i < clips.length; i++) {
      if (i !== lastIdx) candidates.push(i);
    }
    const chosen = candidates[Math.floor(random() * candidates.length) % candidates.length] ?? 0;
    lastClipIndexByKey.set(clipKey, chosen);
    return clips[chosen]!;
  }

  function speakWithWebSpeech(text: string, token: number, callbacks: SpeakCallbacks): boolean {
    if (!engine || !text) {
      setSpeaking(false);
      return false;
    }
    refreshVoice();
    try {
      const utterance = createUtterance(text);
      utterance.lang = selectedVoice?.lang || lang;
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = 1;
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }

      utterance.onstart = () => {
        if (token !== activeToken) return;
        setSpeaking(true);
        callbacks.onStart?.();
      };

      utterance.onend = () => {
        if (token !== activeToken) return;
        setSpeaking(false);
        callbacks.onEnd?.();
      };

      utterance.onerror = event => {
        if (token !== activeToken) return;
        setSpeaking(false);
        const reason = event?.error ?? 'speech-error';
        if (reason !== 'canceled' && reason !== 'interrupted') {
          callbacks.onError?.(reason);
        }
      };

      setSpeaking(true);
      engine.speak(utterance);
      return true;
    } catch (cause) {
      setSpeaking(false);
      callbacks.onError?.(cause instanceof Error ? cause.message : String(cause));
      return false;
    }
  }

  /**
   * Speaks using a pre-generated neural audio clip (when provided and supported),
   * falling back automatically to Web Speech synthesis if the clip fails to play.
   */
  function speak(text: string, callbacks: SpeakCallbacks = {}): boolean {
    const trimmed = text.trim();
    const clips = callbacks.audioClips;
    if (!enabled || (!trimmed && (!clips || clips.length === 0))) {
      stop();
      return false;
    }

    stop();
    const token = activeToken;

    if (createAudio && clips && clips.length > 0) {
      const clipSrc = pickClip(callbacks.clipKey ?? trimmed, clips);
      try {
        const audio = createAudio(clipSrc);
        audio.volume = 1;
        activeAudio = audio;

        const handleAudioFailure = (reason: string) => {
          if (token !== activeToken) return;
          stopActiveAudio();
          // Seamlessly fall back to Web Speech API if an audio asset fails to load/play.
          if (engine && trimmed && speakWithWebSpeech(trimmed, token, callbacks)) {
            return;
          }
          setSpeaking(false);
          callbacks.onError?.(reason);
        };

        audio.onplay = () => {
          if (token !== activeToken) return;
          setSpeaking(true);
          callbacks.onStart?.();
        };

        audio.onended = () => {
          if (token !== activeToken) return;
          stopActiveAudio();
          setSpeaking(false);
          callbacks.onEnd?.();
        };

        audio.onerror = () => {
          handleAudioFailure('audio-load-error');
        };

        setSpeaking(true);
        const playResult = audio.play();
        if (playResult && typeof playResult.catch === 'function') {
          playResult.catch(cause => {
            handleAudioFailure(cause instanceof Error ? cause.message : String(cause));
          });
        }
        return true;
      } catch (cause) {
        stopActiveAudio();
        if (engine && trimmed && speakWithWebSpeech(trimmed, token, callbacks)) {
          return true;
        }
        setSpeaking(false);
        callbacks.onError?.(cause instanceof Error ? cause.message : String(cause));
        return false;
      }
    }

    return speakWithWebSpeech(trimmed, token, callbacks);
  }

  function dispose() {
    stop();
    engine?.removeEventListener?.('voiceschanged', onVoicesChanged);
  }

  return {
    isSupported,
    isEnabled,
    isSpeaking,
    setEnabled,
    speak,
    stop,
    dispose,
  };
}
