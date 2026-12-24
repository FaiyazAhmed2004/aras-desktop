<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTank } from '../three/tank';
import { createFishBehaviour, type OxygenLevel } from '../three/fishBehaviour';
import { createAzollaBeds } from '../three/azollaBeds';
import { createFilters } from '../three/filters';
import { createWaterPipes, type FilterCondition } from '../three/waterPipes';
import { createAirSystem } from '../three/airSystem';
import {
  createDelayedToggle,
  DEFAULT_TEST_TRIGGER_DELAY_MS,
  type DelayedToggleSnapshot,
} from '../services/delayedCondition';
import {
  createNotificationService,
  type AlertConditionId,
  type SystemAlertRecord,
} from '../services/notificationService';
import {
  COMPONENT_TUTORIALS,
  createTutorialPlayer,
  type InspectableComponentId,
  type SceneAssemblyId,
  type TutorialPlayerSnapshot,
} from '../services/componentTutorial';
import { createSpeechService } from '../services/speechService';
import AssistantPanel from './AssistantPanel.vue';

const host = ref<HTMLDivElement>();
const gridVisible = ref(true);
const swimming = ref(true);
const oxygenLevel = ref<OxygenLevel>('normal');
const filterCondition = ref<FilterCondition>('normal');
const oxygenTest = ref<DelayedToggleSnapshot>({ phase: 'off', remainingSeconds: 0 });
const filterTest = ref<DelayedToggleSnapshot>({ phase: 'off', remainingSeconds: 0 });
const activeAlerts = ref<Partial<Record<AlertConditionId, SystemAlertRecord>>>({});
const inspectedComponent = ref<InspectableComponentId | null>(null);
const hoveringInspectable = ref(false);
const voiceSpeaking = ref(false);
const speechService = createSpeechService({
  onSpeakingChange: active => {
    voiceSpeaking.value = active;
  },
});
const voiceSupported = speechService.isSupported();
const voiceEnabled = ref(speechService.isEnabled());
const tutorialSnapshot = ref<TutorialPlayerSnapshot>({
  componentId: 'tank',
  phase: 'idle',
  stepIndex: -1,
  totalSteps: COMPONENT_TUTORIALS.tank.steps.length,
  currentStep: null,
  visualState: COMPONENT_TUTORIALS.tank.defaultVisualState,
});
const error = ref('');

// Notifications observe system condition state directly, not the placeholder test switches.
const notificationService = createNotificationService({
  onChange: () => {
    activeAlerts.value = {
      'low-dissolved-oxygen': notificationService.getActiveAlert('low-dissolved-oxygen'),
      'filters-need-cleaning': notificationService.getActiveAlert('filters-need-cleaning'),
    };
  },
});

watch([oxygenLevel, filterCondition], ([nextOxygen, nextFilter]) => {
  notificationService.evaluateConditions({
    oxygenLevel: nextOxygen,
    filterCondition: nextFilter,
    source: 'simulation',
  });
});

function formatDeliveryNote(alert?: SystemAlertRecord): string {
  if (!alert) return '';
  if (alert.deliveryStatus === 'delivered') return ' · System notification sent';
  if (alert.deliveryStatus === 'pending') return ' · Sending system notification…';
  if (alert.deliveryStatus === 'unavailable') return ' · Desktop notifications require Tauri app';
  return ` · System notification failed${alert.deliveryError ? ` (${alert.deliveryError})` : ''}`;
}

const oxygenToggle = createDelayedToggle({
  delayMs: DEFAULT_TEST_TRIGGER_DELAY_MS,
  onChange: snapshot => {
    oxygenTest.value = snapshot;
    oxygenLevel.value = snapshot.phase === 'active' ? 'low' : 'normal';
  },
});

const filterToggle = createDelayedToggle({
  delayMs: DEFAULT_TEST_TRIGGER_DELAY_MS,
  onChange: snapshot => {
    filterTest.value = snapshot;
    filterCondition.value = snapshot.phase === 'active' ? 'needs-cleaning' : 'normal';
  },
});

function toggleLowOxygen() {
  oxygenToggle.toggle();
}

function toggleFilterCleaning() {
  filterToggle.toggle();
}

function formatTestSwitchState(snapshot: DelayedToggleSnapshot): string {
  if (snapshot.phase === 'pending') return `In ${snapshot.remainingSeconds}s…`;
  return snapshot.phase === 'active' ? 'On' : 'Off';
}
let dispose = () => {};
let reset = () => {};
let toggleGrid = () => {};
let focusBeds = () => {};
let focusFilters = () => {};
let exitInspect = () => {};
let frameTutorialView = (
  _componentId: InspectableComponentId,
  _cameraOffset: [number, number, number],
  _targetOffset: [number, number, number],
  _worldSpace = false,
) => {};

const tankTutorial = createTutorialPlayer({
  definition: COMPONENT_TUTORIALS.tank,
  narrator: speechService,
  onChange: snapshot => {
    if (inspectedComponent.value === 'tank') {
      tutorialSnapshot.value = snapshot;
      frameTutorialView(
        'tank',
        snapshot.visualState.cameraOffset,
        snapshot.visualState.targetOffset,
        Boolean(snapshot.visualState.revealAssemblies?.length),
      );
    }
  },
});

const azollaTutorial = createTutorialPlayer({
  definition: COMPONENT_TUTORIALS['azolla-beds'],
  narrator: speechService,
  onChange: snapshot => {
    if (inspectedComponent.value === 'azolla-beds') {
      tutorialSnapshot.value = snapshot;
      frameTutorialView(
        'azolla-beds',
        snapshot.visualState.cameraOffset,
        snapshot.visualState.targetOffset,
        Boolean(snapshot.visualState.revealAssemblies?.length),
      );
    }
  },
});

const airPumpTutorial = createTutorialPlayer({
  definition: COMPONENT_TUTORIALS['air-pump'],
  narrator: speechService,
  onChange: snapshot => {
    if (inspectedComponent.value === 'air-pump') {
      tutorialSnapshot.value = snapshot;
      frameTutorialView(
        'air-pump',
        snapshot.visualState.cameraOffset,
        snapshot.visualState.targetOffset,
        Boolean(snapshot.visualState.revealAssemblies?.length),
      );
    }
  },
});

const filtersTutorial = createTutorialPlayer({
  definition: COMPONENT_TUTORIALS.filters,
  narrator: speechService,
  onChange: snapshot => {
    if (inspectedComponent.value === 'filters') {
      tutorialSnapshot.value = snapshot;
      frameTutorialView(
        'filters',
        snapshot.visualState.cameraOffset,
        snapshot.visualState.targetOffset,
        Boolean(snapshot.visualState.revealAssemblies?.length),
      );
    }
  },
});

const tutorialPlayers = {
  tank: tankTutorial,
  'azolla-beds': azollaTutorial,
  'air-pump': airPumpTutorial,
  filters: filtersTutorial,
} as const;

function getActiveTutorialPlayer() {
  return inspectedComponent.value ? tutorialPlayers[inspectedComponent.value] : null;
}

function getInspectedComponentName(): string {
  return inspectedComponent.value ? COMPONENT_TUTORIALS[inspectedComponent.value].componentName : '';
}

function toggleDescriptionPlayback() {
  const player = getActiveTutorialPlayer();
  if (!player) return;
  if (tutorialSnapshot.value.phase === 'playing') {
    player.stop();
  } else {
    swimming.value = true;
    player.play();
  }
}

function nextDescriptionStep() {
  getActiveTutorialPlayer()?.nextStep();
}

function prevDescriptionStep() {
  getActiveTutorialPlayer()?.prevStep();
}

function speakAssistantText(text: string) {
  speechService.setEnabled(true);
  voiceEnabled.value = speechService.isEnabled();
  speechService.speak(text);
}

function stopAssistantSpeech() {
  speechService.stop();
}

function toggleVoiceNarration() {
  if (!voiceSupported) return;
  const next = !voiceEnabled.value;
  voiceEnabled.value = next;
  speechService.setEnabled(next);
  getActiveTutorialPlayer()?.syncNarration();
}

function descriptionButtonLabel(): string {
  if (tutorialSnapshot.value.phase === 'playing') return 'Stop description';
  if (tutorialSnapshot.value.phase === 'completed') return 'Replay description';
  return 'Play description';
}

onMounted(() => {
  if (!host.value) return;
  const container = host.value;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    error.value = 'The 3D view could not start. Please check that hardware acceleration is available and reopen the app.';
    return;
  }
  let stage = 'initializing the renderer';
  const reportError = (cause: unknown) => {
    console.error(`ARAS scene failed while ${stage}`, cause);
    error.value = `The 3D scene stopped while ${stage}: ${cause instanceof Error ? cause.message : String(cause)}. Reload the view after correcting the error.`;
  };
  try {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  container.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D fish tank, stacked Azolla beds and five filter housings');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 8;
  controls.maxDistance = 32;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  let camTween: {
    elapsed: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null = null;
  let savedOverviewCamera: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  reset = () => {
    camTween = null;
    // Bottom blue reference: tank left/front, beds receding diagonally,
    // filter row parallel to the beds on their far side.
    camera.position.set(-11, 13, 25);
    controls.target.set(0.2, 3.8, -0.5);
    controls.update();
  };
  focusBeds = () => {
    camTween = null;
    camera.position.set(-4.5, 10, 13);
    controls.target.set(1.5, 4, -0.7);
    controls.update();
  };
  focusFilters = () => {
    camTween = null;
    camera.position.set(10, 7, 9);
    controls.target.set(4.4, 1.9, -0.7);
    controls.update();
  };
  reset();
  scene.add(new THREE.HemisphereLight('#e7f7ff', '#778b65', 2.6));
  const sun = new THREE.DirectionalLight('#fff0d5', 3.2);
  sun.position.set(-4, 12, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  sun.shadow.bias = -0.001;
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshStandardMaterial({ color: '#d5dfbc', roughness: 1 }));
  floor.scale.set(11, 8, 1);
  floor.position.z = 0;
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const { tank, grid, setWaterMurkiness: setTankWaterMurkiness } = createTank();
  const tankAssembly = new THREE.Group();
  tankAssembly.name = 'Fish tank assembly';
  const tankHomePos = new THREE.Vector3(-3.7, 0, -0.7);
  const tankPulledPos = new THREE.Vector3(-5.6, 0, 2.0);
  tankAssembly.position.copy(tankHomePos);
  tankAssembly.add(tank);
  scene.add(tankAssembly);
  const { rack, beds, setWaterMurkiness: setBedWaterMurkiness, updateTutorialVisuals: updateAzollaTutorialVisuals } = createAzollaBeds();
  // Keep the short ends forward and the long axis running into the scene.
  rack.rotation.y = Math.PI / 2;
  const rackHomePos = new THREE.Vector3(1.5, 0, -0.7);
  const rackPulledPos = new THREE.Vector3(0, 0, 1.5);
  rack.position.copy(rackHomePos);
  scene.add(rack);
  const {
    array: filters,
    housings,
    setMaintenanceHighlight,
    setTutorialFocus: setFilterTutorialFocus,
  } = createFilters();
  filters.rotation.y = Math.PI / 2;
  const filtersHomePos = new THREE.Vector3(4.4, 0, -0.7);
  const filtersPulledPos = new THREE.Vector3(0.4, 0, 1.4);
  filters.position.copy(filtersHomePos);
  scene.add(filters);
  stage = 'building the water pipes';
  const waterPipes = createWaterPipes(tankAssembly, rack, beds, filters, housings);
  scene.add(waterPipes.group);
  stage = 'building the air supply';
  const airSystem = createAirSystem(tankAssembly, rack, beds);
  const pumpHomePos = airSystem.pump.position.clone();
  const pumpPulledPos = new THREE.Vector3(0, 0, 2.2);
  scene.add(airSystem.group);

  interface AssemblyEntry {
    id: SceneAssemblyId;
    object: THREE.Object3D;
    home: THREE.Vector3;
  }
  const allAssemblies: AssemblyEntry[] = [
    { id: 'tank', object: tankAssembly, home: tankHomePos.clone() },
    { id: 'azolla-beds', object: rack, home: rackHomePos.clone() },
    { id: 'air-pump', object: airSystem.pump, home: pumpHomePos.clone() },
    { id: 'filters', object: filters, home: filtersHomePos.clone() },
    { id: 'water-pipes', object: waterPipes.group, home: new THREE.Vector3(0, 0, 0) },
    { id: 'air-hoses', object: airSystem.hosesGroup, home: new THREE.Vector3(0, 0, 0) },
  ];

  const inspectableConfigs: Record<
    InspectableComponentId,
    {
      object: THREE.Object3D;
      homePos: THREE.Vector3;
      pulledPos: THREE.Vector3;
      floorScale: THREE.Vector3;
      minDistance: number;
    }
  > = {
    tank: {
      object: tankAssembly,
      homePos: tankHomePos.clone(),
      pulledPos: tankPulledPos.clone(),
      floorScale: new THREE.Vector3(4.6, 4.6, 1),
      minDistance: 5.2,
    },
    'azolla-beds': {
      object: rack,
      homePos: rackHomePos.clone(),
      pulledPos: rackPulledPos.clone(),
      floorScale: new THREE.Vector3(4.8, 4.8, 1),
      minDistance: 6.0,
    },
    'air-pump': {
      object: airSystem.pump,
      homePos: pumpHomePos.clone(),
      pulledPos: pumpPulledPos.clone(),
      floorScale: new THREE.Vector3(1.85, 1.85, 1),
      minDistance: 2.0,
    },
    filters: {
      object: filters,
      homePos: filtersHomePos.clone(),
      pulledPos: filtersPulledPos.clone(),
      floorScale: new THREE.Vector3(5.2, 5.2, 1),
      minDistance: 5.0,
    },
  };

  const floorHomePos = new THREE.Vector3(0, 0, 0);
  const floorHomeScale = new THREE.Vector3(11, 8, 1);
  toggleGrid = () => { gridVisible.value = !gridVisible.value; grid.visible = gridVisible.value; };
  stage = 'building the fish school';
  const fishBehaviour = createFishBehaviour(tankAssembly);

  function startCameraTween(toPos: THREE.Vector3, toTarget: THREE.Vector3, duration = 0.9) {
    camTween = {
      elapsed: 0,
      duration,
      fromPos: camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: controls.target.clone(),
      toTarget: toTarget.clone(),
    };
  }

  frameTutorialView = (componentId, cameraOffset, targetOffset, worldSpace = false) => {
    const origin = worldSpace ? new THREE.Vector3(0, 0, 0) : inspectableConfigs[componentId].pulledPos;
    const toPos = origin.clone().add(new THREE.Vector3(...cameraOffset));
    const toTarget = origin.clone().add(new THREE.Vector3(...targetOffset));
    startCameraTween(toPos, toTarget, 1.05);
  };

  let transitionComponentId: InspectableComponentId | null = null;
  let inspectRaw = 0;
  let contextRaw = 0;
  let activeRevealSet = new Set<SceneAssemblyId>();

  function resetAllAssembliesToHome() {
    for (const entry of allAssemblies) {
      entry.object.visible = true;
      entry.object.position.copy(entry.home);
      entry.object.scale.setScalar(1);
    }
    floor.position.copy(floorHomePos);
    floor.scale.copy(floorHomeScale);
  }

  function enterComponentInspect(componentId: InspectableComponentId) {
    if (inspectedComponent.value === componentId) return;
    if (transitionComponentId !== null && transitionComponentId !== componentId) {
      resetAllAssembliesToHome();
      inspectRaw = 0;
    }
    savedOverviewCamera = {
      pos: camera.position.clone(),
      target: controls.target.clone(),
    };
    transitionComponentId = componentId;
    inspectedComponent.value = componentId;
    hoveringInspectable.value = false;
    const player = tutorialPlayers[componentId];
    player.stop();
    tutorialSnapshot.value = player.getSnapshot();
    const cfg = inspectableConfigs[componentId];
    controls.minDistance = cfg.minDistance;
    const { cameraOffset, targetOffset } = COMPONENT_TUTORIALS[componentId].defaultVisualState;
    frameTutorialView(componentId, cameraOffset, targetOffset);
  }

  exitInspect = () => {
    if (inspectedComponent.value === null) return;
    tutorialPlayers[inspectedComponent.value].stop();
    inspectedComponent.value = null;
    controls.minDistance = 8;
    grid.visible = gridVisible.value;
    if (savedOverviewCamera) {
      startCameraTween(savedOverviewCamera.pos, savedOverviewCamera.target, 0.9);
      savedOverviewCamera = null;
    } else {
      startCameraTween(new THREE.Vector3(-11, 13, 25), new THREE.Vector3(0.2, 3.8, -0.5), 0.9);
    }
  };

  // Yield camera tween immediately whenever the user drags or scrolls manually.
  const onControlStart = () => { camTween = null; };
  controls.addEventListener('start', onControlStart);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const inspectableIds: InspectableComponentId[] = ['tank', 'azolla-beds', 'air-pump', 'filters'];
  function pickInspectableComponent(event: MouseEvent): InspectableComponentId | null {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    let closestId: InspectableComponentId | null = null;
    let closestDistance = Infinity;
    for (const id of inspectableIds) {
      const targetObj = inspectableConfigs[id].object;
      if (!targetObj.visible) continue;
      const hits = raycaster.intersectObject(targetObj, true);
      if (hits.length > 0 && hits[0]!.distance < closestDistance) {
        closestDistance = hits[0]!.distance;
        closestId = id;
      }
    }
    return closestId;
  }

  const onDoubleClick = (event: MouseEvent) => {
    if (inspectedComponent.value !== null) return;
    const picked = pickInspectableComponent(event);
    if (picked) enterComponentInspect(picked);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (inspectedComponent.value !== null) {
      hoveringInspectable.value = false;
      return;
    }
    hoveringInspectable.value = pickInspectableComponent(event) !== null;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && inspectedComponent.value !== null) {
      exitInspect();
    }
  };
  renderer.domElement.addEventListener('dblclick', onDoubleClick);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  window.addEventListener('keydown', onKeyDown);

  const resize = new ResizeObserver(() => {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    // Keep the complete tank visible in narrow windows as well.
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) / Math.min(1, camera.aspect)));
    camera.updateProjectionMatrix();
  });
  resize.observe(container);
  let frame = 0;
  let last = performance.now();
  let elapsed = 0;
  let tutorialMurkRaw = 0;
  let currentGridLift = 0;
  let currentIonUptake = 0;
  let currentAzollaVitality = 0;
  let currentAirPumpFlow = 0;
  let currentAirPumpFault = 0;
  function animate(now: number) {
    try {
    stage = 'animating the water flow';
    // The first RAF timestamp can precede performance.now() at registration.
    // Never rewind simulation time on startup or after a visibility change.
    const delta = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (swimming.value) elapsed += delta;

    // Smoothly pull out the inspected component and tuck away all other assemblies.
    // When a tutorial step sets `revealAssemblies`, smoothly reconnect the dependent
    // assemblies in home context (e.g., showing pump + hoses + tank + beds together).
    const activeInspect = inspectedComponent.value;
    const isInspectingTank = activeInspect === 'tank';
    const isInspectingAzolla = activeInspect === 'azolla-beds';
    const isInspectingAirPump = activeInspect === 'air-pump';
    const isInspectingFilters = activeInspect === 'filters';
    const tutorialVisual = activeInspect !== null ? tutorialSnapshot.value.visualState : null;
    const stepReveal = tutorialVisual?.revealAssemblies;
    const hasStepReveal = Boolean(stepReveal && stepReveal.length > 0);
    if (hasStepReveal && stepReveal) {
      activeRevealSet = new Set(stepReveal);
    }

    const inspectDir = activeInspect !== null ? 1 : -1;
    inspectRaw = THREE.MathUtils.clamp(inspectRaw + (inspectDir * delta) / 0.9, 0, 1);
    const inspectEase = inspectRaw * inspectRaw * (3 - 2 * inspectRaw);

    const contextDir = hasStepReveal ? 1 : -1;
    contextRaw = THREE.MathUtils.clamp(contextRaw + (contextDir * delta) / 0.85, 0, 1);
    const contextEase = contextRaw * contextRaw * (3 - 2 * contextRaw);
    if (!hasStepReveal && contextRaw === 0) {
      activeRevealSet.clear();
    }

    if (transitionComponentId !== null) {
      const cfg = inspectableConfigs[transitionComponentId];
      const effectivePull = inspectEase * (1 - contextEase);
      cfg.object.visible = true;
      cfg.object.scale.setScalar(1);
      cfg.object.position.lerpVectors(cfg.homePos, cfg.pulledPos, effectivePull);
      floor.position.lerpVectors(floorHomePos, cfg.pulledPos, effectivePull);
      floor.scale.lerpVectors(floorHomeScale, cfg.floorScale, effectivePull);

      for (const entry of allAssemblies) {
        if (entry.id === transitionComponentId) continue;
        const tuckSource = activeRevealSet.has(entry.id) ? effectivePull : inspectEase;
        const othersFade = THREE.MathUtils.clamp(tuckSource / 0.65, 0, 1);
        if (othersFade >= 1) {
          entry.object.visible = false;
        } else {
          entry.object.visible = true;
          entry.object.position.set(
            entry.home.x + 2.4 * othersFade,
            entry.home.y - 0.35 * othersFade,
            entry.home.z - 2.8 * othersFade,
          );
          const s = Math.max(0.001, 1 - 0.85 * othersFade);
          entry.object.scale.setScalar(s);
        }
      }

      if (activeInspect === null && inspectRaw === 0) {
        resetAllAssembliesToHome();
        transitionComponentId = null;
        contextRaw = 0;
        activeRevealSet.clear();
      }
    }

    if (camTween) {
      camTween.elapsed += delta;
      const t = THREE.MathUtils.clamp(camTween.elapsed / camTween.duration, 0, 1);
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(camTween.fromPos, camTween.toPos, ease);
      controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, ease);
      if (t >= 1) camTween = null;
    }

    const tankShownInTutorial = isInspectingTank || activeRevealSet.has('tank');
    const bedsShownInTutorial = isInspectingAzolla || activeRevealSet.has('azolla-beds');
    const pipesShownInTutorial = activeRevealSet.has('water-pipes');

    const targetGridLift = tankShownInTutorial && tutorialVisual ? tutorialVisual.gridLift : 0;
    currentGridLift += (targetGridLift - currentGridLift) * (1 - Math.exp(-delta * 5.5));
    if (Math.abs(targetGridLift - currentGridLift) < 0.002) currentGridLift = targetGridLift;
    grid.position.y = currentGridLift;
    grid.visible = tankShownInTutorial ? true : gridVisible.value;

    const targetIonUptake = isInspectingAzolla && tutorialVisual ? (tutorialVisual.ionUptake ?? 0) : 0;
    const targetVitality = isInspectingAzolla && tutorialVisual ? (tutorialVisual.azollaVitality ?? 0) : 0;
    const targetAirFlow = isInspectingAirPump && tutorialVisual ? (tutorialVisual.airPumpFlow ?? 0) : 0;
    const targetAirFault = isInspectingAirPump && tutorialVisual ? (tutorialVisual.airPumpFault ?? 0) : 0;
    const smoothRate = 1 - Math.exp(-delta * 4.5);
    currentIonUptake += (targetIonUptake - currentIonUptake) * smoothRate;
    currentAzollaVitality += (targetVitality - currentAzollaVitality) * smoothRate;
    currentAirPumpFlow += (targetAirFlow - currentAirPumpFlow) * smoothRate;
    currentAirPumpFault += (targetAirFault - currentAirPumpFault) * smoothRate;
    if (Math.abs(targetIonUptake - currentIonUptake) < 0.002) currentIonUptake = targetIonUptake;
    if (Math.abs(targetVitality - currentAzollaVitality) < 0.002) currentAzollaVitality = targetVitality;
    if (Math.abs(targetAirFlow - currentAirPumpFlow) < 0.002) currentAirPumpFlow = targetAirFlow;
    if (Math.abs(targetAirFault - currentAirPumpFault) < 0.002) currentAirPumpFault = targetAirFault;
    updateAzollaTutorialVisuals({
      elapsed,
      ionUptake: currentIonUptake,
      vitality: currentAzollaVitality,
    });
    airSystem.updateTutorialVisuals({
      elapsed,
      airFlow: currentAirPumpFlow,
      faultWarning: currentAirPumpFault,
    });

    const effectivePipeFilterCondition =
      pipesShownInTutorial && tutorialVisual ? tutorialVisual.filterCondition : filterCondition.value;
    waterPipes.update(elapsed, effectivePipeFilterCondition);
    const pipeMurk = waterPipes.getMurkinessBlend();

    if (activeInspect !== null) {
      const tutMurkDir = tutorialVisual?.filterCondition === 'needs-cleaning' ? 1 : -1;
      tutorialMurkRaw = THREE.MathUtils.clamp(tutorialMurkRaw + (tutMurkDir * delta) / 1.4, 0, 1);
      const tutMurk = tutorialMurkRaw * tutorialMurkRaw * (3 - 2 * tutorialMurkRaw);
      setTankWaterMurkiness(tankShownInTutorial ? tutMurk : pipeMurk);
      setBedWaterMurkiness(bedsShownInTutorial ? tutMurk : pipeMurk);
      setFilterTutorialFocus(
        isInspectingFilters ? (tutorialVisual?.focusedFilterIndex ?? null) : null,
        elapsed,
        delta,
      );
      setMaintenanceHighlight(isInspectingFilters ? tutMurk : pipeMurk, elapsed, delta);
    } else {
      tutorialMurkRaw = 0;
      setTankWaterMurkiness(pipeMurk);
      setBedWaterMurkiness(pipeMurk);
      setFilterTutorialFocus(null, elapsed, delta);
      setMaintenanceHighlight(pipeMurk, elapsed, delta);
    }

    const effectiveAeration = isInspectingAirPump ? 1 - currentAirPumpFault : 1;
    airSystem.update(elapsed, effectiveAeration);
    stage = 'animating the fish behaviour';
    const effectiveOxygen = tankShownInTutorial && tutorialVisual ? tutorialVisual.oxygenLevel : oxygenLevel.value;
    fishBehaviour.update(elapsed, effectiveOxygen);
    controls.update();
    stage = 'rendering the scene';
    renderer.render(scene, camera);
    frame = requestAnimationFrame(animate);
    } catch (cause) {
      reportError(cause);
    }
  }
  function visibility() {
    cancelAnimationFrame(frame);
    if (document.hidden) {
      speechService.stop();
    } else {
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }
  document.addEventListener('visibilitychange', visibility);
  frame = requestAnimationFrame(animate);
  dispose = () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', visibility);
    renderer.domElement.removeEventListener('dblclick', onDoubleClick);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('keydown', onKeyDown);
    controls.removeEventListener('start', onControlStart);
    resize.disconnect();
    controls.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Sprite) {
        if (object instanceof THREE.Mesh) geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => {
          materials.add(m);
          if ('map' in m && m.map instanceof THREE.Texture) textures.add(m.map);
        });
      }
    });
    textures.forEach(t => t.dispose());
    geometries.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  };
  } catch (cause) {
    reportError(cause);
    renderer.dispose();
    renderer.domElement.remove();
  }
});
onUnmounted(() => {
  oxygenToggle.dispose();
  filterToggle.dispose();
  tankTutorial.dispose();
  azollaTutorial.dispose();
  airPumpTutorial.dispose();
  filtersTutorial.dispose();
  speechService.dispose();
  dispose();
});
</script>

<template>
  <section class="tank-view" aria-label="Aquaponics model preview">
    <div ref="host" class="viewport" :class="{ 'is-inspectable-hover': hoveringInspectable }" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-else>
      <div
        v-if="inspectedComponent === null && (oxygenTest.phase !== 'off' || filterTest.phase !== 'off')"
        class="warning-stack"
        role="status"
        aria-live="polite"
      >
        <div v-if="oxygenTest.phase === 'pending'" class="condition-warning is-pending">
          <span class="warning-icon" aria-hidden="true">⏱</span>
          <div class="warning-copy">
            <strong>Simulated test armed: Low dissolved oxygen in {{ oxygenTest.remainingSeconds }}s</strong>
            <span>Runs even if hidden to tray · Click switch again to cancel</span>
          </div>
        </div>
        <div v-else-if="oxygenLevel === 'low'" class="condition-warning">
          <span class="warning-icon" aria-hidden="true">⚠</span>
          <div class="warning-copy">
            <strong>Simulated warning: Low dissolved oxygen</strong>
            <span>Animation test · Fish rising to surface and gasping{{ formatDeliveryNote(activeAlerts['low-dissolved-oxygen']) }}</span>
          </div>
        </div>
        <div v-if="filterTest.phase === 'pending'" class="condition-warning is-pending">
          <span class="warning-icon" aria-hidden="true">⏱</span>
          <div class="warning-copy">
            <strong>Simulated test armed: Filters need cleaning in {{ filterTest.remainingSeconds }}s</strong>
            <span>Runs even if hidden to tray · Click switch again to cancel</span>
          </div>
        </div>
        <div v-else-if="filterCondition === 'needs-cleaning'" class="condition-warning is-filter">
          <span class="warning-icon" aria-hidden="true">⚠</span>
          <div class="warning-copy">
            <strong>Simulated warning: Filters need cleaning</strong>
            <span>Animation test · Murky brown water circulating through tank, beds, and pipes{{ formatDeliveryNote(activeAlerts['filters-need-cleaning']) }}</span>
          </div>
        </div>
      </div>
      <div
        v-if="inspectedComponent !== null && tutorialSnapshot.currentStep"
        class="tutorial-card"
        :class="`is-${tutorialSnapshot.currentStep.severity}`"
        role="region"
        aria-live="polite"
        aria-label="Component animated description"
      >
        <div class="tutorial-header">
          <span class="tutorial-icon" aria-hidden="true">{{ tutorialSnapshot.currentStep.icon }}</span>
          <div class="tutorial-meta">
            <span class="tutorial-badge">{{ tutorialSnapshot.currentStep.badge }}</span>
            <span v-if="voiceSpeaking" class="speaking-pill">🔊 Speaking</span>
            <span class="tutorial-counter">Step {{ tutorialSnapshot.stepIndex + 1 }} of {{ tutorialSnapshot.totalSteps }}</span>
          </div>
        </div>
        <h2 class="tutorial-title">{{ tutorialSnapshot.currentStep.title }}</h2>
        <p class="tutorial-body">{{ tutorialSnapshot.currentStep.description }}</p>
        <div class="tutorial-footer">
          <div class="tutorial-dots" aria-hidden="true">
            <span
              v-for="n in tutorialSnapshot.totalSteps"
              :key="n"
              class="tutorial-dot"
              :class="{ 'is-current': n - 1 === tutorialSnapshot.stepIndex, 'is-done': n - 1 < tutorialSnapshot.stepIndex }"
            />
          </div>
          <div class="tutorial-step-actions">
            <button type="button" class="step-btn" :disabled="tutorialSnapshot.stepIndex <= 0" @click="prevDescriptionStep()">Prev</button>
            <button type="button" class="step-btn" @click="nextDescriptionStep()">
              {{ tutorialSnapshot.stepIndex + 1 >= tutorialSnapshot.totalSteps ? 'Finish' : 'Next' }}
            </button>
          </div>
        </div>
      </div>
      <div
        v-else-if="inspectedComponent !== null && tutorialSnapshot.phase === 'completed'"
        class="tutorial-card is-success"
        role="status"
        aria-live="polite"
      >
        <div class="tutorial-header">
          <span class="tutorial-icon" aria-hidden="true">✅</span>
          <div class="tutorial-meta">
            <span class="tutorial-badge">Description Complete</span>
          </div>
        </div>
        <h2 class="tutorial-title">{{ getInspectedComponentName() }} tour finished</h2>
        <p class="tutorial-body">Select <strong>Replay description</strong> to watch the animated walkthrough again, or <strong>Back</strong> to return to the full ARAS system.</p>
      </div>
      <AssistantPanel
        :oxygen-level="oxygenLevel"
        :filter-condition="filterCondition"
        :inspected-component="inspectedComponent"
        data-source="simulation"
        :is-speaking="voiceSpeaking"
        :on-speak-text="voiceSupported ? speakAssistantText : undefined"
        :on-stop-speaking="stopAssistantSpeech"
      />
      <div class="toolbar">
        <template v-if="inspectedComponent !== null">
          <div class="caption">
            <strong>{{ getInspectedComponentName() }}</strong>
            <span>Inspect mode · Drag to orbit · Scroll to zoom</span>
          </div>
          <div class="actions">
            <button
              type="button"
              class="primary-btn"
              :aria-pressed="tutorialSnapshot.phase === 'playing'"
              @click="toggleDescriptionPlayback()"
            >
              {{ descriptionButtonLabel() }}
            </button>
            <button
              type="button"
              :disabled="!voiceSupported"
              :aria-pressed="voiceEnabled"
              :title="voiceSupported ? 'Toggle spoken narration during descriptions' : 'Speech synthesis unavailable in this environment'"
              @click="toggleVoiceNarration()"
            >
              {{ !voiceSupported ? '🔇 Voice unavailable' : voiceEnabled ? '🔊 Voice: On' : '🔇 Voice: Off' }}
            </button>
            <button type="button" @click="exitInspect()">Back</button>
          </div>
        </template>
        <template v-else>
          <div class="caption">
            <strong>ARAS system</strong>
            <span>Drag to orbit · Scroll to zoom · Double-click any component to inspect</span>
          </div>
          <div class="actions">
            <button
              type="button"
              role="switch"
              class="switch-btn"
              :class="{
                'is-pending': oxygenTest.phase === 'pending',
                'is-active': oxygenTest.phase === 'active',
              }"
              :aria-checked="oxygenTest.phase === 'active'"
              @click="toggleLowOxygen()"
            >
              <span class="switch-track" aria-hidden="true"><span class="switch-thumb" /></span>
              <span>Low oxygen (test): {{ formatTestSwitchState(oxygenTest) }}</span>
            </button>
            <button
              type="button"
              role="switch"
              class="switch-btn"
              :class="{
                'is-pending': filterTest.phase === 'pending',
                'is-active': filterTest.phase === 'active',
              }"
              :aria-checked="filterTest.phase === 'active'"
              @click="toggleFilterCleaning()"
            >
              <span class="switch-track" aria-hidden="true"><span class="switch-thumb" /></span>
              <span>Filter cleaning (test): {{ formatTestSwitchState(filterTest) }}</span>
            </button>
            <button type="button" @click="focusBeds()">View beds</button>
            <button type="button" @click="focusFilters()">View filters</button>
            <button type="button" :aria-pressed="gridVisible" @click="toggleGrid()">{{ gridVisible ? 'Hide grid' : 'Show grid' }}</button>
            <button type="button" :aria-pressed="!swimming" @click="swimming = !swimming">{{ swimming ? 'Pause' : 'Resume' }}</button>
            <button type="button" @click="reset()">Reset view</button>
          </div>
        </template>
      </div>
    </template>
  </section>
</template>

<style scoped>
.tank-view { width: 100%; height: 100%; position: relative; background: radial-gradient(ellipse at 50% 42%, #f3faf4, #dcecf0 60%, #c3dee8); }
.viewport { width: 100%; height: 100%; touch-action: none; }
.viewport.is-inspectable-hover { cursor: pointer; }
.viewport :deep(canvas) { display: block; }
.toolbar { position: absolute; bottom: 24px; left: 28px; right: 28px; display: flex; align-items: end; justify-content: space-between; gap: 16px; pointer-events: none; }
.caption { display: grid; gap: 4px; color: #294b50; }
.caption strong { font-size: 1.2rem; }
.caption span { font-size: 0.8rem; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; pointer-events: auto; }
button { border: 1px solid #97b5bb; background: #f5fbf2e8; border-radius: 10px; padding: 9px 14px; color: #294b50; cursor: pointer; }
button:hover { background: white; }
button:focus-visible { outline: 3px solid #267e95; outline-offset: 3px; }
button:disabled { opacity: 0.45; cursor: not-allowed; }
.primary-btn { border-color: #267e95; background: #267e95; color: #ffffff; font-weight: 600; }
.primary-btn:hover { background: #1e6b80; }
.tutorial-card { position: absolute; top: 20px; left: 28px; width: min(390px, calc(100% - 56px)); display: grid; gap: 8px; padding: 14px 16px; border: 1.5px solid #6ba6b8; border-radius: 14px; background: #f8fcfdf5; color: #1b3d47; box-shadow: 0 10px 26px rgba(24, 62, 74, 0.14); pointer-events: auto; }
.tutorial-card.is-critical { border-color: #cf6b24; background: #fff7eef7; color: #542809; }
.tutorial-card.is-warning { border-color: #a66c31; background: #fbf4eaf7; color: #4d2d11; }
.tutorial-card.is-success { border-color: #3f9160; background: #f2fbf5f7; color: #1a472d; }
.tutorial-header { display: flex; align-items: center; gap: 10px; }
.tutorial-icon { font-size: 1.45rem; line-height: 1; }
.tutorial-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: 1; font-size: 0.76rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; opacity: 0.85; }
.speaking-pill { padding: 2px 8px; border-radius: 999px; background: #dff3f8; color: #16596e; font-size: 0.7rem; letter-spacing: 0.02em; text-transform: none; }
.tutorial-title { margin: 0; font-size: 1.05rem; line-height: 1.25; }
.tutorial-body { margin: 0; font-size: 0.86rem; line-height: 1.45; }
.tutorial-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 4px; }
.tutorial-dots { display: flex; align-items: center; gap: 6px; }
.tutorial-dot { width: 8px; height: 8px; border-radius: 999px; background: #b8cfd6; transition: width 0.2s ease, background 0.2s ease; }
.tutorial-dot.is-done { background: #5da0b3; }
.tutorial-dot.is-current { width: 20px; background: #267e95; }
.tutorial-card.is-critical .tutorial-dot.is-current { background: #cf6b24; }
.tutorial-card.is-warning .tutorial-dot.is-current { background: #a66c31; }
.tutorial-card.is-success .tutorial-dot.is-current { background: #3f9160; }
.tutorial-step-actions { display: flex; gap: 6px; }
.step-btn { padding: 5px 10px; font-size: 0.8rem; border-radius: 8px; }
.switch-btn { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
.switch-btn.is-pending { border-color: #2b7b94; background: #eaf7fcf2; color: #164959; }
.switch-btn.is-pending:hover { background: #f3fbff; }
.switch-btn.is-active { border-color: #c87628; background: #fff4e4f2; color: #5e330b; }
.switch-btn.is-active:hover { background: #fff9f0; }
.switch-track { width: 30px; height: 17px; border-radius: 999px; background: #9db7bc; padding: 2px; display: inline-flex; align-items: center; box-sizing: border-box; transition: background 0.2s ease; }
.switch-thumb { width: 13px; height: 13px; border-radius: 50%; background: #ffffff; transform: translateX(0); transition: transform 0.2s ease; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2); }
.switch-btn.is-pending .switch-track { background: #378ca6; }
.switch-btn.is-pending .switch-thumb { transform: translateX(6px); }
.switch-btn.is-active .switch-track { background: #d4741c; }
.switch-btn.is-active .switch-thumb { transform: translateX(13px); }
.warning-stack { position: absolute; top: 20px; left: 28px; display: grid; gap: 10px; pointer-events: none; max-width: calc(100% - 56px); }
.condition-warning { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1.5px solid #cf7d2c; border-radius: 12px; background: #fff7ebf2; color: #59300a; box-shadow: 0 6px 18px rgba(73, 45, 14, 0.12); }
.condition-warning.is-pending { border-color: #32859e; background: #edf8fcf5; color: #174654; }
.condition-warning.is-pending .warning-icon { color: #1f7691; }
.condition-warning.is-pending .warning-copy span { color: #2a5f70; }
.condition-warning.is-filter { border-color: #9e6530; background: #faf2e8f5; color: #4d2c10; }
.warning-icon { font-size: 1.25rem; line-height: 1; color: #c46812; }
.warning-copy { display: grid; gap: 2px; }
.warning-copy strong { font-size: 0.9rem; }
.warning-copy span { font-size: 0.76rem; color: #734519; }
.error { position: absolute; inset: 30%; color: #6e3434; }
@media (max-width: 600px) { .warning-stack, .tutorial-card { top: 14px; left: 16px; max-width: calc(100% - 32px); width: calc(100% - 32px); } .toolbar { left: 16px; right: 16px; bottom: 16px; flex-direction: column; align-items: start; } button { padding: 8px 12px; } }
</style>
