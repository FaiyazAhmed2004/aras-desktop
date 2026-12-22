import type { OxygenLevel } from '../three/fishBehaviour.ts';
import type { FilterCondition } from '../three/waterPipes.ts';

export type InspectableComponentId = 'tank' | 'azolla-beds' | 'air-pump' | 'filters';

export type SceneAssemblyId =
  | InspectableComponentId
  | 'air-hoses'
  | 'water-pipes';

export type TutorialStepSeverity = 'info' | 'warning' | 'critical' | 'success';

export type TutorialPlaybackPhase = 'idle' | 'playing' | 'completed';

export interface TutorialVisualState {
  oxygenLevel: OxygenLevel;
  filterCondition: FilterCondition;
  /** Vertical lift (world units) for the removable protective grid above the tank rim. */
  gridLift: number;
  /** Intensity (0..1) of Nitrogen & Phosphorus ion-uptake animation inside the Azolla trays. */
  ionUptake?: number;
  /** Intensity (0..1) of healthy green vitality highlight on the Azolla floating mats. */
  azollaVitality?: number;
  /** Intensity (0..1) of intake/outlet airflow streams on the isolated air pump. */
  airPumpFlow?: number;
  /** Intensity (0..1) of warning fault state on the air pump status indicator. */
  airPumpFault?: number;
  /** Optional index (0..4) of the filter housing to spotlight and gently lift during description. */
  focusedFilterIndex?: number | null;
  /** Optional list of assemblies to reveal in home context (e.g., to show downstream effects). */
  revealAssemblies?: readonly SceneAssemblyId[];
  /** Camera position offset relative to pulled-out origin (or world origin when revealAssemblies is set). */
  cameraOffset: [number, number, number];
  /** Orbit target offset relative to pulled-out origin (or world origin when revealAssemblies is set). */
  targetOffset: [number, number, number];
}

export interface TutorialStep {
  id: string;
  badge: string;
  icon: string;
  severity: TutorialStepSeverity;
  title: string;
  description: string;
  /** Optional custom spoken script; defaults to `${title}. ${description}`. */
  spokenText?: string;
  /** Optional pre-generated audio clip variations (served from public/audio/tutorials/). */
  audioClips?: readonly string[];
  durationMs: number;
  visualState: TutorialVisualState;
}

export interface ComponentTutorialDefinition {
  componentId: InspectableComponentId;
  componentName: string;
  summary: string;
  defaultVisualState: TutorialVisualState;
  steps: readonly TutorialStep[];
}

export interface TutorialPlayerSnapshot {
  componentId: InspectableComponentId;
  phase: TutorialPlaybackPhase;
  stepIndex: number;
  totalSteps: number;
  currentStep: TutorialStep | null;
  visualState: TutorialVisualState;
}

export interface TutorialClock {
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
}

export interface TutorialNarrator {
  isEnabled: () => boolean;
  speak: (
    text: string,
    callbacks?: {
      clipKey?: string;
      audioClips?: readonly string[];
      onEnd?: () => void;
      onError?: (reason: string) => void;
    },
  ) => boolean;
  stop: () => void;
}

export interface TutorialPlayerOptions {
  definition: ComponentTutorialDefinition;
  narrator?: TutorialNarrator;
  onChange?: (snapshot: TutorialPlayerSnapshot) => void;
  clock?: TutorialClock;
}

export const POST_SPEECH_PAUSE_MS = 1200;
export const MIN_NARRATED_STEP_MS = 4200;

export function getStepNarrationText(step: TutorialStep): string {
  return step.spokenText?.trim() || `${step.title}. ${step.description}`;
}

export function getStepAudioClips(step: TutorialStep): readonly string[] {
  if (step.audioClips && step.audioClips.length > 0) return step.audioClips;
  return [1, 2, 3].map(v => `/audio/tutorials/${step.id}_v${v}.mp3`);
}

const defaultClock: TutorialClock = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: id => globalThis.clearTimeout(id),
};

const TANK_DEFAULT_VISUAL: TutorialVisualState = {
  oxygenLevel: 'normal',
  filterCondition: 'normal',
  gridLift: 0,
  ionUptake: 0,
  azollaVitality: 0,
  cameraOffset: [-4.2, 4.6, 8.8],
  targetOffset: [0, 1.9, 0],
};

const AZOLLA_DEFAULT_VISUAL: TutorialVisualState = {
  oxygenLevel: 'normal',
  filterCondition: 'normal',
  gridLift: 0,
  ionUptake: 0,
  azollaVitality: 0,
  cameraOffset: [-8.6, 6.8, 8.4],
  targetOffset: [0, 4.3, 0],
};

const AIR_PUMP_DEFAULT_VISUAL: TutorialVisualState = {
  oxygenLevel: 'normal',
  filterCondition: 'normal',
  gridLift: 0,
  airPumpFlow: 0,
  airPumpFault: 0,
  cameraOffset: [2.1, 1.45, 2.35],
  targetOffset: [0, 0.38, -0.1],
};

const FILTERS_DEFAULT_VISUAL: TutorialVisualState = {
  oxygenLevel: 'normal',
  filterCondition: 'normal',
  gridLift: 0,
  focusedFilterIndex: null,
  // Viewing from +X orders Filter 1 (Pre-Filter, +Z) on the left to Filter 5 (Return Filter, -Z) on the right.
  cameraOffset: [9.4, 4.4, 0.8],
  targetOffset: [0, 1.9, 0],
};

export const COMPONENT_TUTORIALS: Record<InspectableComponentId, ComponentTutorialDefinition> = {
  tank: {
    componentId: 'tank',
    componentName: 'Circular Fish Tank',
    summary: 'Inspect the Red Tilapia tank and preview how it responds to sensor-detected conditions.',
    defaultVisualState: TANK_DEFAULT_VISUAL,
    steps: [
      {
        id: 'tank-overview',
        badge: 'Component Overview',
        icon: '🐟',
        severity: 'info',
        title: 'Circular Fish Tank',
        description:
          'This circular tank houses the Red Tilapia. As the fish swim and feed, their waste enriches the water with nutrients that travel to the filters and Azolla beds.',
        durationMs: 5500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          cameraOffset: [-4.4, 4.8, 8.6],
          targetOffset: [0, 1.85, 0],
        },
      },
      {
        id: 'tank-grid',
        badge: 'Safety Feature',
        icon: '🛡️',
        severity: 'info',
        title: 'Removable Protective Grid',
        description:
          'The mesh cover rests on the top rim to keep fish safely inside and stop debris from falling in. It can be lifted for feeding, inspection, or cleaning.',
        durationMs: 5500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 1.25,
          cameraOffset: [-2.8, 6.2, 7.6],
          targetOffset: [0, 2.8, 0],
        },
      },
      {
        id: 'tank-healthy-fish',
        badge: 'Normal Operation',
        icon: '🐠',
        severity: 'success',
        title: 'Healthy Tilapia & Habitat',
        description:
          'In clean, well-aerated water, the tilapia cruise calmly through the middle of the tank above the sand, stones, and water plants with steady tail beats.',
        durationMs: 5500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 1.25,
          cameraOffset: [4.6, 2.8, 6.4],
          targetOffset: [0, 1.65, 0],
        },
      },
      {
        id: 'tank-low-oxygen',
        badge: 'Critical Sensor Case',
        icon: '🫧',
        severity: 'critical',
        title: 'Low Dissolved Oxygen Detected',
        description:
          'When dissolved oxygen drops too low, the fish rise near the top, tilt nose-up, slow down, and gasp at the surface—creating clear water ripples and triggering an alert.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'low',
          filterCondition: 'normal',
          gridLift: 1.35,
          cameraOffset: [-3.2, 5.1, 6.4],
          targetOffset: [0, 2.55, 0],
        },
      },
      {
        id: 'tank-dirty-filters',
        badge: 'Maintenance Alert Case',
        icon: '🧹',
        severity: 'warning',
        title: 'When Filters Need Cleaning',
        description:
          'If the filter array needs cleaning and waste is no longer removed effectively, the tank water turns murky brown—signalling that filter maintenance is due.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'needs-cleaning',
          gridLift: 0.45,
          cameraOffset: [-4.8, 4.2, 8.2],
          targetOffset: [0, 1.85, 0],
        },
      },
      {
        id: 'tank-restored',
        badge: 'Balanced System',
        icon: '✅',
        severity: 'success',
        title: 'Clean, Healthy Water Restored',
        description:
          'Once aeration and filtration are working properly again, the water clears back to bright aqua, the protective grid closes, and the fish return to calm swimming.',
        durationMs: 5500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          cameraOffset: [-4.2, 4.6, 8.8],
          targetOffset: [0, 1.9, 0],
        },
      },
    ],
  },
  'azolla-beds': {
    componentId: 'azolla-beds',
    componentName: 'Azolla Growing Beds',
    summary: 'Inspect the three stacked Azolla trays and see how the floating ferns purify nutrient-rich water.',
    defaultVisualState: AZOLLA_DEFAULT_VISUAL,
    steps: [
      {
        id: 'azolla-overview',
        badge: 'Component Overview',
        icon: '🌿',
        severity: 'info',
        title: 'Stacked Azolla Growing Beds',
        description:
          'These three shallow trays hold floating Azolla ferns. Stacking the beds vertically saves floor space while giving the system three parallel layers of natural plant filtration.',
        durationMs: 5500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          ionUptake: 0,
          azollaVitality: 0.25,
          cameraOffset: [-8.8, 6.9, 8.4],
          targetOffset: [0, 4.4, 0],
        },
      },
      {
        id: 'azolla-what-is-it',
        badge: 'Living Water Fern',
        icon: '🌱',
        severity: 'info',
        title: 'What Is Azolla?',
        description:
          'Azolla is a tiny, fast-growing floating water fern with fine roots hanging below the surface. It thrives in shallow sunlit water and doubles quickly while forming a lush green mat.',
        durationMs: 6000,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          ionUptake: 0,
          azollaVitality: 0.9,
          cameraOffset: [-5.6, 8.2, 5.2],
          targetOffset: [0, 6.2, 0],
        },
      },
      {
        id: 'azolla-ion-uptake',
        badge: 'Nutrient Uptake',
        icon: '✨',
        severity: 'success',
        title: 'Absorbing Dissolved Ions',
        description:
          'After filters remove solid fish waste, dissolved nitrogen (green) and phosphorus (violet) ions stay in the water. Azolla roots soak up these ions as plant food—removing excess nutrients naturally.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          ionUptake: 1,
          azollaVitality: 0.85,
          cameraOffset: [-5.8, 7.1, 5.4],
          targetOffset: [0, 5.1, 0],
        },
      },
      {
        id: 'azolla-system-benefits',
        badge: 'System Benefits',
        icon: '♻️',
        severity: 'success',
        title: 'How Azolla Benefits ARAS',
        description:
          'By taking up nitrogen and phosphorus, Azolla keeps water safe for the Red Tilapia and helps prevent algae blooms. Extra Azolla can also be harvested as protein-rich supplemental fish feed.',
        durationMs: 6500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          ionUptake: 0.45,
          azollaVitality: 1,
          cameraOffset: [7.8, 6.8, 7.6],
          targetOffset: [0, 4.8, 0],
        },
      },
      {
        id: 'azolla-dirty-filters',
        badge: 'Maintenance Alert Case',
        icon: '🧹',
        severity: 'warning',
        title: 'When Upstream Filters Need Cleaning',
        description:
          'If the filter array needs cleaning, murky brown water and solid waste reach the shallow trays instead of clear filtered water—warning us to clean the filters so Azolla roots stay healthy.',
        durationMs: 7000,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'needs-cleaning',
          gridLift: 0,
          ionUptake: 0,
          azollaVitality: 0,
          cameraOffset: [-7.4, 6.8, 6.8],
          targetOffset: [0, 4.9, 0],
        },
      },
      {
        id: 'azolla-restored',
        badge: 'Balanced System',
        icon: '✅',
        severity: 'success',
        title: 'Clean Water Returning to the Tank',
        description:
          'With clean filters and healthy Azolla mats, treated water stays clear and flows gently by gravity from all three raised trays back down into the fish tank.',
        durationMs: 5500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          ionUptake: 0,
          azollaVitality: 0.65,
          cameraOffset: [-8.6, 6.8, 8.4],
          targetOffset: [0, 4.3, 0],
        },
      },
    ],
  },
  'air-pump': {
    componentId: 'air-pump',
    componentName: 'Aeration Air Pump',
    summary: 'Inspect the air pump and see how steady aeration supports dissolved oxygen across the tank and beds.',
    defaultVisualState: AIR_PUMP_DEFAULT_VISUAL,
    steps: [
      {
        id: 'air-pump-how-it-works',
        badge: 'Component Overview',
        icon: '💨',
        severity: 'info',
        title: 'How the Air Pump Works',
        description:
          'This pump draws fresh air through its front vents and pushes steady airflow out through four independent rear outlets—one for the fish tank and three for the Azolla beds. It supplies air only, never water.',
        durationMs: 8000,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          airPumpFlow: 1,
          airPumpFault: 0,
          cameraOffset: [2.35, 1.55, 2.0],
          targetOffset: [0, 0.38, -0.15],
        },
      },
      {
        id: 'air-pump-healthy-effect',
        badge: 'Healthy Aeration',
        icon: '🫧',
        severity: 'success',
        title: 'Keeping Dissolved Oxygen Healthy',
        description:
          'When running properly, all four outlets feed continuous bubbles through the air stones—keeping dissolved oxygen high so the Red Tilapia breathe easily and Azolla roots stay healthy.',
        durationMs: 8000,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          airPumpFlow: 1,
          airPumpFault: 0,
          cameraOffset: [-2.15, 1.6, -2.5],
          targetOffset: [0, 0.38, -0.45],
        },
      },
      {
        id: 'air-pump-low-airflow',
        badge: 'Critical Case · System Impact',
        icon: '⚠️',
        severity: 'critical',
        title: 'If Airflow Drops or Stops',
        description:
          'When the pump stops, bubbles disappear across all four amber air lines to the fish tank and Azolla beds—causing dissolved oxygen to fall so the fish rise to the surface gasping until aeration is restored.',
        durationMs: 9000,
        visualState: {
          oxygenLevel: 'low',
          filterCondition: 'normal',
          gridLift: 1.15,
          airPumpFlow: 0,
          airPumpFault: 1,
          revealAssemblies: ['air-pump', 'air-hoses', 'tank', 'azolla-beds'],
          cameraOffset: [-8.6, 8.8, 16.2],
          targetOffset: [-1.1, 2.9, -0.7],
        },
      },
    ],
  },
  filters: {
    componentId: 'filters',
    componentName: 'Five-Stage Filter Array',
    summary: 'Inspect all five sequential filters—from Pre-Filter to Return Filter—and see what happens when cleaning is due.',
    defaultVisualState: FILTERS_DEFAULT_VISUAL,
    steps: [
      {
        id: 'filter-1-pre',
        badge: 'Stage 1 of 5',
        icon: '🪨',
        severity: 'info',
        title: 'Pre-Filter',
        description:
          'Water from the fish tank enters here first. The Pre-Filter removes large dirt, coarse solid waste, and unwanted particles before the water moves into the next filter.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          focusedFilterIndex: 0,
          cameraOffset: [7.0, 3.8, 3.0],
          targetOffset: [0, 2.0, 2.2],
        },
      },
      {
        id: 'filter-2-biomass-1',
        badge: 'Stage 2 of 5',
        icon: '🧫',
        severity: 'info',
        title: '1st Biomass Filter',
        description:
          'The main biomass filtration stage traps remaining suspended solids like fish waste while beginning biological breakdown of waste products in the water.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          focusedFilterIndex: 1,
          cameraOffset: [7.0, 3.8, 1.8],
          targetOffset: [0, 2.0, 1.15],
        },
      },
      {
        id: 'filter-3-biomass-2',
        badge: 'Stage 3 of 5',
        icon: '🦠',
        severity: 'info',
        title: '2nd Biomass Filter',
        description:
          'Provides additional biological filtration to further improve water quality by supporting beneficial bacteria that convert fish waste into plant-friendly nutrients.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          focusedFilterIndex: 2,
          cameraOffset: [7.0, 3.8, 0.6],
          targetOffset: [0, 2.0, 0],
        },
      },
      {
        id: 'filter-4-ph',
        badge: 'Stage 4 of 5',
        icon: '⚖️',
        severity: 'info',
        title: 'pH Filter',
        description:
          'Helps stabilize and balance the water pH so conditions stay comfortable and safe for both the Red Tilapia and the floating Azolla beds.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          focusedFilterIndex: 3,
          cameraOffset: [7.0, 3.8, -0.6],
          targetOffset: [0, 2.0, -1.15],
        },
      },
      {
        id: 'filter-5-return',
        badge: 'Stage 5 of 5',
        icon: '💧',
        severity: 'success',
        title: 'Return Filter',
        description:
          'Performs final polishing filtration to remove any remaining fine impurities so clear, nutrient-rich water flows out to the Azolla beds and back into the system.',
        durationMs: 7500,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'normal',
          gridLift: 0,
          focusedFilterIndex: 4,
          cameraOffset: [7.0, 3.8, -1.8],
          targetOffset: [0, 2.0, -2.2],
        },
      },
      {
        id: 'filter-maintenance-impact',
        badge: 'Maintenance Case · System Impact',
        icon: '🧹',
        severity: 'warning',
        title: 'When Filters Need Cleaning',
        description:
          'If the filter array needs cleaning, solid waste slips past the stages—turning the pipes, Azolla trays, and fish tank murky brown and signalling that filter maintenance is due.',
        durationMs: 9000,
        visualState: {
          oxygenLevel: 'normal',
          filterCondition: 'needs-cleaning',
          gridLift: 0,
          focusedFilterIndex: null,
          revealAssemblies: ['filters', 'water-pipes', 'tank', 'azolla-beds'],
          cameraOffset: [-10.5, 11.8, 22.5],
          targetOffset: [0.3, 3.6, -0.6],
        },
      },
    ],
  },
};

/**
 * Step-by-step animated description player for an isolated ARAS component.
 * Drives visual preview states without mutating real sensor/alert pipelines,
 * and synchronizes slide advancement with verbal narration when enabled.
 */
export function createTutorialPlayer(options: TutorialPlayerOptions) {
  const { definition, narrator } = options;
  const clock = options.clock ?? defaultClock;

  let phase: TutorialPlaybackPhase = 'idle';
  let stepIndex = -1;
  let stepToken = 0;
  let stepTimer: ReturnType<typeof setTimeout> | null = null;
  let minHoldTimer: ReturnType<typeof setTimeout> | null = null;
  let postSpeechTimer: ReturnType<typeof setTimeout> | null = null;

  function clearAllTimers() {
    if (stepTimer !== null) {
      clock.clearTimeout(stepTimer);
      stepTimer = null;
    }
    if (minHoldTimer !== null) {
      clock.clearTimeout(minHoldTimer);
      minHoldTimer = null;
    }
    if (postSpeechTimer !== null) {
      clock.clearTimeout(postSpeechTimer);
      postSpeechTimer = null;
    }
  }

  function getSnapshot(): TutorialPlayerSnapshot {
    const currentStep =
      phase === 'playing' && stepIndex >= 0 && stepIndex < definition.steps.length
        ? definition.steps[stepIndex]!
        : null;

    return {
      componentId: definition.componentId,
      phase,
      stepIndex,
      totalSteps: definition.steps.length,
      currentStep,
      visualState: currentStep ? currentStep.visualState : definition.defaultVisualState,
    };
  }

  function emit() {
    options.onChange?.(getSnapshot());
  }

  function startStepTiming(index: number, step: TutorialStep) {
    clearAllTimers();
    const token = ++stepToken;

    if (narrator?.isEnabled()) {
      let speechDone = false;
      let minHoldDone = false;
      let advancing = false;

      const scheduleNextAfterPause = () => {
        if (token !== stepToken || advancing) return;
        advancing = true;
        postSpeechTimer = clock.setTimeout(() => {
          if (token !== stepToken) return;
          scheduleStep(index + 1);
        }, POST_SPEECH_PAUSE_MS);
      };

      const started = narrator.speak(getStepNarrationText(step), {
        clipKey: step.id,
        audioClips: getStepAudioClips(step),
        onEnd: () => {
          if (token !== stepToken) return;
          speechDone = true;
          if (minHoldDone) scheduleNextAfterPause();
        },
        onError: () => {
          if (token !== stepToken || advancing) return;
          clearAllTimers();
          stepTimer = clock.setTimeout(() => {
            if (token !== stepToken) return;
            scheduleStep(index + 1);
          }, step.durationMs);
        },
      });

      if (started) {
        const minHoldMs = Math.min(step.durationMs, MIN_NARRATED_STEP_MS);
        minHoldTimer = clock.setTimeout(() => {
          if (token !== stepToken) return;
          minHoldDone = true;
          if (speechDone) scheduleNextAfterPause();
        }, minHoldMs);

        // Hard safety ceiling so playback never stalls if an OS voice engine drops onend.
        stepTimer = clock.setTimeout(() => {
          if (token !== stepToken) return;
          scheduleStep(index + 1);
        }, step.durationMs + 14000);
        return;
      }
    }

    stepTimer = clock.setTimeout(() => {
      if (token !== stepToken) return;
      scheduleStep(index + 1);
    }, step.durationMs);
  }

  function scheduleStep(index: number) {
    clearAllTimers();
    stepToken++;
    if (index < 0 || index >= definition.steps.length) {
      narrator?.stop();
      phase = 'completed';
      stepIndex = definition.steps.length - 1;
      emit();
      return;
    }
    phase = 'playing';
    stepIndex = index;
    emit();

    const step = definition.steps[index]!;
    startStepTiming(index, step);
  }

  function syncNarration() {
    if (phase !== 'playing' || stepIndex < 0 || stepIndex >= definition.steps.length) return;
    const step = definition.steps[stepIndex]!;
    if (!narrator?.isEnabled()) {
      narrator?.stop();
    }
    startStepTiming(stepIndex, step);
  }

  function play() {
    if (definition.steps.length === 0) return;
    scheduleStep(0);
  }

  function stop() {
    clearAllTimers();
    stepToken++;
    narrator?.stop();
    if (phase === 'idle' && stepIndex === -1) return;
    phase = 'idle';
    stepIndex = -1;
    emit();
  }

  function nextStep() {
    if (phase !== 'playing') return;
    scheduleStep(stepIndex + 1);
  }

  function prevStep() {
    if (phase !== 'playing') return;
    scheduleStep(Math.max(0, stepIndex - 1));
  }

  function goToStep(index: number) {
    if (index < 0 || index >= definition.steps.length) return;
    scheduleStep(index);
  }

  function dispose() {
    clearAllTimers();
    stepToken++;
    narrator?.stop();
  }

  return {
    play,
    stop,
    nextStep,
    prevStep,
    goToStep,
    syncNarration,
    getSnapshot,
    dispose,
  };
}
