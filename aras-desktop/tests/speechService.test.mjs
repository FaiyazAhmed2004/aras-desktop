import assert from 'node:assert/strict';
import test from 'node:test';
import { createSpeechService, DEFAULT_SPEECH_RATE } from '../src/services/speechService.ts';
import {
  COMPONENT_TUTORIALS,
  createTutorialPlayer,
  MIN_NARRATED_STEP_MS,
  POST_SPEECH_PAUSE_MS,
} from '../src/services/componentTutorial.ts';

function createFakeSpeechEngine() {
  const spoken = [];
  let cancelCount = 0;

  const createUtterance = text => ({
    text,
    lang: 'en-US',
    rate: 1,
    pitch: 1,
    volume: 1,
    voice: null,
    onstart: null,
    onend: null,
    onerror: null,
  });

  const engine = {
    speak(utterance) {
      spoken.push(utterance);
      utterance.onstart?.();
    },
    cancel() {
      cancelCount++;
    },
    getVoices() {
      return [
        { name: 'Microsoft David Desktop', lang: 'en-US', default: true },
        { name: 'Microsoft Aria Online (Natural)', lang: 'en-US', default: false },
      ];
    },
  };

  return { engine, createUtterance, spoken, getCancelCount: () => cancelCount };
}

function createFakeClock() {
  let nextId = 1;
  let nowMs = 0;
  const timers = new Map();

  const clock = {
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { fn, at: nowMs + ms });
      return id;
    },
    clearTimeout: id => {
      timers.delete(id);
    },
  };

  function advanceBy(ms) {
    const target = nowMs + ms;
    while (nowMs < target) {
      let nextAt = target;
      for (const t of timers.values()) nextAt = Math.min(nextAt, t.at);
      nowMs = nextAt;
      for (const [id, t] of [...timers.entries()]) {
        if (t.at <= nowMs) {
          timers.delete(id);
          t.fn();
        }
      }
    }
  }

  return { clock, advanceBy, pendingCount: () => timers.size };
}

test('speech service falls back safely when Web Speech API is unavailable', () => {
  const service = createSpeechService();
  assert.equal(service.isSupported(), false);
  assert.equal(service.isEnabled(), false);
  assert.equal(service.speak('Hello'), false);
  assert.doesNotThrow(() => service.stop());
  assert.doesNotThrow(() => service.dispose());
});

test('speech service selects a clear English voice, tracks speaking state, and cancels cleanly', () => {
  const { engine, createUtterance, spoken, getCancelCount } = createFakeSpeechEngine();
  const states = [];

  const service = createSpeechService({
    engine,
    createUtterance,
    onSpeakingChange: s => states.push(s),
  });

  assert.equal(service.isSupported(), true);
  assert.equal(service.isEnabled(), true);

  let ended = 0;
  assert.equal(service.speak('Pre-Filter removes large dirt.', { onEnd: () => ended++ }), true);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].rate, DEFAULT_SPEECH_RATE);
  assert.match(spoken[0].voice.name, /Aria/i);
  assert.equal(service.isSpeaking(), true);

  // Finishing utterance invokes onEnd and clears speaking state.
  spoken[0].onend();
  assert.equal(ended, 1);
  assert.equal(service.isSpeaking(), false);

  // Stopping cancels speech and ignores stale onend callbacks from cancelled utterances.
  let staleEnded = 0;
  service.speak('Second line', { onEnd: () => staleEnded++ });
  const cancelsBefore = getCancelCount();
  service.stop();
  assert.ok(getCancelCount() > cancelsBefore);
  assert.equal(service.isSpeaking(), false);
  spoken[1].onend();
  assert.equal(staleEnded, 0);

  // Disabling mutes future speak calls cleanly.
  service.setEnabled(false);
  assert.equal(service.speak('Muted line'), false);
  assert.ok(states.includes(true) && states.includes(false));
  service.dispose();
});

test('tutorial player waits for speech completion before advancing and falls back cleanly when muted', () => {
  const { engine, createUtterance, spoken } = createFakeSpeechEngine();
  const { clock, advanceBy, pendingCount } = createFakeClock();
  const speech = createSpeechService({ engine, createUtterance });

  const player = createTutorialPlayer({
    definition: COMPONENT_TUTORIALS['air-pump'],
    narrator: speech,
    clock,
  });

  player.play();
  assert.equal(player.getSnapshot().stepIndex, 0);
  assert.equal(spoken.length, 1);
  assert.match(spoken[0].text, /How the Air Pump Works/);

  // Even after the normal 8s visual duration passes, slide 0 stays open while narrator is still talking!
  advanceBy(10_000);
  assert.equal(player.getSnapshot().stepIndex, 0, 'never cuts off narrator mid-sentence');

  // Once narrator finishes speaking, it pauses POST_SPEECH_PAUSE_MS then advances to step 1.
  spoken[0].onend();
  advanceBy(POST_SPEECH_PAUSE_MS - 100);
  assert.equal(player.getSnapshot().stepIndex, 0);
  advanceBy(100);
  assert.equal(player.getSnapshot().stepIndex, 1);
  assert.equal(spoken.length, 2);

  // If narrator finishes quickly (before MIN_NARRATED_STEP_MS), it still respects minimum visual hold.
  advanceBy(1000);
  spoken[1].onend();
  advanceBy(MIN_NARRATED_STEP_MS - 1100);
  assert.equal(player.getSnapshot().stepIndex, 1);
  advanceBy(100 + POST_SPEECH_PAUSE_MS);
  assert.equal(player.getSnapshot().stepIndex, 2);

  // Muting mid-slide cancels speech and falls back to normal visual timer.
  speech.setEnabled(false);
  player.syncNarration();
  assert.equal(speech.isSpeaking(), false);
  advanceBy(COMPONENT_TUTORIALS['air-pump'].steps[2].durationMs);
  assert.equal(player.getSnapshot().phase, 'completed');
  assert.equal(pendingCount(), 0);
  player.dispose();
  speech.dispose();
});

test('speech service plays pre-generated audio clips with non-repeating rotation and falls back to Web Speech on error', () => {
  const createdAudios = [];
  const createAudio = src => {
    const audio = {
      src,
      volume: 1,
      currentTime: 0,
      paused: false,
      play() {
        this.onplay?.();
      },
      pause() {
        this.paused = true;
      },
      onplay: null,
      onended: null,
      onerror: null,
    };
    createdAudios.push(audio);
    return audio;
  };

  const { engine, createUtterance, spoken } = createFakeSpeechEngine();
  const speech = createSpeechService({
    engine,
    createUtterance,
    createAudio,
    random: () => 0,
  });

  const clips = ['/audio/tutorials/tank-overview_v1.mp3', '/audio/tutorials/tank-overview_v2.mp3', '/audio/tutorials/tank-overview_v3.mp3'];
  let ended = 0;

  assert.equal(speech.speak('Fallback text', { clipKey: 'tank-overview', audioClips: clips, onEnd: () => ended++ }), true);
  assert.equal(createdAudios.length, 1);
  assert.equal(spoken.length, 0, 'uses audio clip instead of Web Speech when available');
  assert.equal(speech.isSpeaking(), true);
  createdAudios[0].onended();
  assert.equal(ended, 1);
  assert.equal(speech.isSpeaking(), false);

  // Playing the same step again rotates away from the last clip index.
  speech.speak('Fallback text', { clipKey: 'tank-overview', audioClips: clips });
  assert.equal(createdAudios.length, 2);
  assert.notEqual(createdAudios[1].src, createdAudios[0].src, 'never repeats the same variation back-to-back');

  // Stopping pauses active audio and ignores stale onended.
  speech.stop();
  assert.equal(createdAudios[1].paused, true);
  assert.equal(speech.isSpeaking(), false);

  // If an audio clip errors, seamlessly falls back to Web Speech API.
  speech.speak('Fallback narration line', { clipKey: 'tank-overview', audioClips: clips });
  createdAudios[2].onerror();
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'Fallback narration line');
  speech.dispose();
});
