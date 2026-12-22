import * as THREE from 'three';

type Point = [number, number, number];

export type FilterCondition = 'normal' | 'needs-cleaning';

export type WaterQualityStage =
  | 'raw-waste'
  | 'filter-1'
  | 'filter-2'
  | 'filter-3'
  | 'filtered-nutrients'
  | 'clean-return';

type ParticleKind = 'solid' | 'nitrogen' | 'phosphorus' | 'microbubble';

interface WaterPalette {
  deep: [number, number, number];
  mid: [number, number, number];
  crest: [number, number, number];
}

interface StageConfig {
  palette: WaterPalette;
  uniformClear?: boolean;
  backOpacity: number;
  frontOpacity: number;
  streamBackOpacity: number;
  streamFrontOpacity: number;
  solidsPerUnit: number;
  nutrientsPerUnit: number;
  bubblesPerUnit: number;
  solidScale: number;
}

const STAGE_CONFIGS: Record<WaterQualityStage, StageConfig> = {
  'raw-waste': {
    palette: {
      deep: [56, 32, 10],
      mid: [104, 65, 25],
      crest: [164, 118, 66],
    },
    backOpacity: 0.84,
    frontOpacity: 0.42,
    streamBackOpacity: 0.85,
    streamFrontOpacity: 0.48,
    solidsPerUnit: 2.0,
    nutrientsPerUnit: 1.1,
    bubblesPerUnit: 0,
    solidScale: 1.0,
  },
  'filter-1': {
    palette: {
      deep: [74, 52, 24],
      mid: [122, 92, 50],
      crest: [184, 154, 108],
    },
    backOpacity: 0.8,
    frontOpacity: 0.38,
    streamBackOpacity: 0.82,
    streamFrontOpacity: 0.45,
    solidsPerUnit: 2.0,
    nutrientsPerUnit: 2.0,
    bubblesPerUnit: 0,
    solidScale: 0.84,
  },
  'filter-2': {
    palette: {
      deep: [34, 88, 92],
      mid: [64, 132, 134],
      crest: [145, 212, 210],
    },
    backOpacity: 0.76,
    frontOpacity: 0.36,
    streamBackOpacity: 0.8,
    streamFrontOpacity: 0.44,
    solidsPerUnit: 0.9,
    nutrientsPerUnit: 2.0,
    bubblesPerUnit: 0,
    solidScale: 0.62,
  },
  'filter-3': {
    palette: {
      deep: [10, 92, 130],
      mid: [24, 146, 188],
      crest: [88, 206, 238],
    },
    backOpacity: 0.74,
    frontOpacity: 0.34,
    streamBackOpacity: 0.8,
    streamFrontOpacity: 0.44,
    solidsPerUnit: 0,
    nutrientsPerUnit: 2.0,
    bubblesPerUnit: 0,
    solidScale: 0,
  },
  'filtered-nutrients': {
    palette: {
      deep: [10, 102, 146],
      mid: [24, 148, 196],
      crest: [86, 204, 236],
    },
    backOpacity: 0.74,
    frontOpacity: 0.34,
    streamBackOpacity: 0.82,
    streamFrontOpacity: 0.44,
    solidsPerUnit: 0,
    nutrientsPerUnit: 1.35,
    bubblesPerUnit: 0,
    solidScale: 0,
  },
  'clean-return': {
    palette: {
      deep: [22, 168, 218],
      mid: [22, 168, 218],
      crest: [22, 168, 218],
    },
    uniformClear: true,
    backOpacity: 0.72,
    frontOpacity: 0.34,
    streamBackOpacity: 0.82,
    streamFrontOpacity: 0.46,
    solidsPerUnit: 0,
    nutrientsPerUnit: 0,
    bubblesPerUnit: 1.65,
    solidScale: 0,
  },
};

const FLOW_SPEED = 1.25; // world units per second
const STREAK_WAVELENGTH = 0.95; // world units per texture repeat
const MURK_TRANSITION_SECONDS = 1.6;
// Enlarged +50% from 0.185 / 0.152 / 0.088 while preserving exact particle geometry sizes.
export const PIPE_OUTER_RADIUS = 0.278;
export const PIPE_WATER_RADIUS = 0.228;
export const STREAM_WATER_RADIUS = 0.132;

const TEXTURE_WIDTH = 128;
const TEXTURE_HEIGHT = 32;

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/**
 * Pure-JS RGBA pixel buffer (Node-safe, zero DOM dependency) painting smooth,
 * staggered longitudinal liquid currents without circumferential white ring bands.
 */
function createWaterFlowPixels(palette: WaterPalette, uniformClear = false): Uint8Array {
  const data = new Uint8Array(TEXTURE_WIDTH * TEXTURE_HEIGHT * 4);

  if (uniformClear) {
    const [r, g, b] = palette.mid;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 220;
    }
    return data;
  }

  for (let y = 0; y < TEXTURE_HEIGHT; y++) {
    const v = y / TEXTURE_HEIGHT;
    const vTau = v * Math.PI * 2;
    for (let x = 0; x < TEXTURE_WIDTH; x++) {
      const u = x / TEXTURE_WIDTH;
      const uTau = u * Math.PI * 2;

      const streamA = 0.5 + 0.5 * Math.sin(uTau * 2 + vTau * 2 + Math.sin(vTau * 3) * 0.7);
      const streamB = 0.5 + 0.5 * Math.sin(uTau * 3 - vTau * 3 + Math.cos(uTau * 2) * 0.6);
      const shimmer = Math.pow(streamA * streamB, 1.35);

      const level = THREE.MathUtils.clamp(0.22 + 0.42 * streamA + 0.36 * shimmer, 0, 1);
      const [r, g, b] =
        level < 0.55
          ? lerpRgb(palette.deep, palette.mid, level / 0.55)
          : lerpRgb(palette.mid, palette.crest, (level - 0.55) / 0.45);

      const alpha = Math.round(188 + 62 * level);
      const idx = (y * TEXTURE_WIDTH + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = alpha;
    }
  }

  return data;
}

function createFlowTextureFromBuffer(buffer: Uint8Array): THREE.DataTexture {
  const texture = new THREE.DataTexture(buffer, TEXTURE_WIDTH, TEXTURE_HEIGHT, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Pure-JS 64x64 RGBA DataTexture for glossy hollow air bubbles: transparent center,
 * crisp Fresnel cyan-white rim, top-left specular glint, and subtle bottom-right caustic.
 */
function createBubbleTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5) / half - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / half - 1;
      const r = Math.hypot(nx, ny);
      const idx = (y * size + x) * 4;

      if (r >= 0.98) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }

      const edgeFade = THREE.MathUtils.clamp((0.98 - r) / 0.08, 0, 1);
      const rim = Math.pow(THREE.MathUtils.clamp(r / 0.9, 0, 1), 3.1);
      const outerRing = Math.exp(-Math.pow((r - 0.88) / 0.085, 2));

      const dMain = Math.hypot((nx + 0.34) * 1.15, (ny - 0.36) * 1.35);
      const glintMain = Math.pow(THREE.MathUtils.clamp(1 - dMain / 0.27, 0, 1), 1.7);
      const dSub = Math.hypot(nx + 0.12, ny - 0.54);
      const glintSub = THREE.MathUtils.clamp(1 - dSub / 0.11, 0, 1) * 0.85;
      const glint = Math.min(1, glintMain + glintSub);

      const dBounce = Math.hypot(nx - 0.28, ny + 0.3);
      const bounce = Math.pow(THREE.MathUtils.clamp(1 - dBounce / 0.38, 0, 1), 2) * 0.45;

      const alphaFloat = Math.min(
        1,
        (0.12 + rim * 0.58 + outerRing * 0.32 + bounce * 0.35 + glint * 0.95) * edgeFade,
      );

      // Bright cyan-white glossy bubble rim shifting to pure white on specular highlights.
      const whiteMix = Math.min(1, glint * 0.95 + outerRing * 0.35);
      const cr = Math.round(135 + 120 * whiteMix);
      const cg = Math.round(234 + 21 * whiteMix);
      const cb = Math.round(252 + 3 * whiteMix);

      data[idx] = cr;
      data[idx + 1] = cg;
      data[idx + 2] = cb;
      data[idx + 3] = Math.round(alphaFloat * 255);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

interface FlowParticle {
  object: THREE.Mesh | THREE.Sprite;
  kind: ParticleKind;
  phaseOffset: number;
  radialDistance: number;
  radialAngle: number;
  swirlRate: number;
  tumbleSpeed: number;
  buoyancyBias: number;
  baseScale: [number, number, number];
}

interface FlowSegment {
  name: string;
  stage: WaterQualityStage;
  enclosed: boolean;
  curve: THREE.CurvePath<THREE.Vector3>;
  length: number;
  speedMultiplier: number;
  texture: THREE.DataTexture;
  backWaterMaterial: THREE.MeshBasicMaterial;
  frontWaterMaterial: THREE.MeshPhysicalMaterial;
  particles: FlowParticle[];
  bypassParticles: FlowParticle[];
}

/**
 * Visual circulation routes with transparent clear-acrylic pipes, rich flowing liquid
 * water cores, stage-by-stage water-quality contents, and a smooth filter-cleaning
 * warning state that turns all pipe/stream waters murky brown with passing waste solids.
 * Supply pressure/lift is not a hydraulic simulation.
 */
export function createWaterPipes(
  tank: THREE.Group,
  rack: THREE.Group,
  beds: { bed: THREE.Group }[],
  filters: THREE.Group,
  housings: THREE.Group[],
) {
  const group = new THREE.Group();
  group.name = 'Water circulation — separate from air supply';

  const allStages = Object.keys(STAGE_CONFIGS) as WaterQualityStage[];
  const cleanBuffers = Object.fromEntries(
    allStages.map(stage => [
      stage,
      createWaterFlowPixels(STAGE_CONFIGS[stage].palette, STAGE_CONFIGS[stage].uniformClear),
    ]),
  ) as Record<WaterQualityStage, Uint8Array>;
  const liveBuffers = Object.fromEntries(
    allStages.map(stage => [stage, new Uint8Array(cleanBuffers[stage])]),
  ) as Record<WaterQualityStage, Uint8Array>;
  const stageTextures = Object.fromEntries(
    allStages.map(stage => [stage, createFlowTextureFromBuffer(liveBuffers[stage])]),
  ) as Record<WaterQualityStage, THREE.DataTexture>;

  const bubbleTexture = createBubbleTexture();

  const clearPipeMaterial = new THREE.MeshPhysicalMaterial({
    color: '#7cc9de',
    transparent: true,
    opacity: 0.16,
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    side: THREE.FrontSide,
    depthWrite: false,
  });

  const couplingMaterial = new THREE.MeshPhysicalMaterial({
    color: '#88c5d6',
    transparent: true,
    opacity: 0.24,
    roughness: 0.15,
    metalness: 0.08,
    clearcoat: 0.85,
    depthWrite: false,
  });

  const flangeRingMaterial = new THREE.MeshStandardMaterial({
    color: '#6da9bc',
    transparent: true,
    opacity: 0.5,
    roughness: 0.25,
    metalness: 0.1,
    depthWrite: false,
  });

  const solidWasteMaterial = new THREE.MeshStandardMaterial({
    color: '#3a1f09',
    roughness: 0.94,
  });
  const nitrogenIonMaterial = new THREE.MeshStandardMaterial({
    color: '#19cf3e',
    emissive: '#0c7c22',
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });
  const phosphorusIonMaterial = new THREE.MeshStandardMaterial({
    color: '#bf26db',
    emissive: '#75108a',
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });
  const bubbleSpriteMaterial = new THREE.SpriteMaterial({
    map: bubbleTexture,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });

  // Particle sizes intentionally kept identical while pipes enlarge by 50%.
  const solidGeometry = new THREE.IcosahedronGeometry(0.078, 0);
  const nitrogenGeometry = new THREE.OctahedronGeometry(0.074, 0);
  const phosphorusGeometry = new THREE.SphereGeometry(0.064, 12, 10);

  const cleanRippleColor = new THREE.Color('#20a8cf');
  const murkyRippleColor = new THREE.Color('#785026');
  const rippleMaterial = new THREE.MeshBasicMaterial({
    color: cleanRippleColor.clone(),
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const segments: FlowSegment[] = [];
  const ripples: THREE.Mesh[] = [];

  let filterCondition: FilterCondition = 'normal';
  let rawMurk = 0;
  let lastTime = 0;
  let appliedMurk = 0;

  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3(1, 0, 0);
  const tmpPoint = new THREE.Vector3();
  const tmpTangent = new THREE.Vector3();
  const tmpNormalA = new THREE.Vector3();
  const tmpNormalB = new THREE.Vector3();

  tank.updateWorldMatrix(true, true);
  rack.updateWorldMatrix(true, true);
  filters.updateWorldMatrix(true, true);
  const world = (object: THREE.Object3D, p: Point) => object.localToWorld(new THREE.Vector3(...p));

// sourcery skip: avoid-function-declarations-in-blocks
  function spawnParticles(
    stage: WaterQualityStage,
    length: number,
    waterRadius: number,
    enclosed: boolean,
  ): { particles: FlowParticle[]; bypassParticles: FlowParticle[] } {
    const cfg = STAGE_CONFIGS[stage];
    const particles: FlowParticle[] = [];
    const bypassParticles: FlowParticle[] = [];
    const sizeFactor = enclosed ? 1 : 0.72;
    const maxRadial = waterRadius * (enclosed ? 0.42 : 0.22);
    let seed = segments.length * 41 + 17;

    function nextRand(): number {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed & 0xffff) / 0xffff;
    }

    function addMeshKind(
      target: FlowParticle[],
      kind: Exclude<ParticleKind, 'microbubble'>,
      count: number,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      baseScale: number,
      hiddenByDefault = false,
    ) {
      for (let i = 0; i < count; i++) {
        const jitter = (nextRand() - 0.5) * (0.45 / Math.max(1, count));
        const phaseOffset = THREE.MathUtils.euclideanModulo((i + 0.5) / count + jitter, 1);
        const radialFrac = 0.25 + nextRand() * 0.75;

        const particle = new THREE.Mesh(geometry, material);
        particle.name = hiddenByDefault
          ? `Filter bypass waste (${kind})`
          : `Water particle (${kind})`;
        particle.castShadow = false;
        particle.receiveShadow = false;
        particle.renderOrder = 2;
        particle.visible = !hiddenByDefault;

        const s = baseScale * sizeFactor;
        const scaleTuple: [number, number, number] =
          kind === 'solid' ? [s * 1.18, s * 0.84, s * 0.96] : [s, s, s];
        particle.scale.set(...scaleTuple);
        group.add(particle);

        target.push({
          object: particle,
          kind,
          phaseOffset,
          radialDistance: maxRadial * radialFrac,
          radialAngle: i * 2.39996 + segments.length * 1.1 + (hiddenByDefault ? 0.5 : 0),
          swirlRate: (kind === 'solid' ? 0.8 : 1.45) * (i % 2 === 0 ? 1 : -1),
          tumbleSpeed: kind === 'solid' ? 1.8 + (i % 3) * 0.5 : 1.3,
          buoyancyBias: 0,
          baseScale: scaleTuple,
        });
      }
    }

    function addBubbles(count: number) {
      for (let i = 0; i < count; i++) {
        const jitter = (nextRand() - 0.5) * (0.5 / Math.max(1, count));
        const phaseOffset = THREE.MathUtils.euclideanModulo((i + 0.5) / count + jitter, 1);
        const radialFrac = 0.2 + nextRand() * 0.8;
        const bubbleDiameter = (0.085 + nextRand() * 0.072) * sizeFactor;

        const bubble = new THREE.Sprite(bubbleSpriteMaterial);
        bubble.name = 'Water particle (microbubble)';
        bubble.scale.set(bubbleDiameter, bubbleDiameter, 1);
        bubble.renderOrder = 2;
        group.add(bubble);

        particles.push({
          object: bubble,
          kind: 'microbubble',
          phaseOffset,
          radialDistance: maxRadial * radialFrac,
          radialAngle: i * 2.39996 + segments.length * 0.7,
          swirlRate: 1.15 * (i % 2 === 0 ? 1 : -1),
          tumbleSpeed: 0,
          buoyancyBias: enclosed ? waterRadius * 0.2 : 0,
          baseScale: [bubbleDiameter, bubbleDiameter, 1],
        });
      }
    }

    const solidCount =
      cfg.solidsPerUnit > 0
        ? Math.max(stage === 'filter-2' ? 1 : 2, Math.round(length * cfg.solidsPerUnit))
        : 0;
    const nutrientCount =
      cfg.nutrientsPerUnit > 0
        ? Math.max(enclosed ? 2 : 1, Math.round(length * cfg.nutrientsPerUnit))
        : 0;
    const bubbleCount =
      cfg.bubblesPerUnit > 0
        ? Math.max(enclosed ? 3 : 2, Math.round(length * cfg.bubblesPerUnit))
        : 0;

    if (solidCount > 0) {
      addMeshKind(particles, 'solid', solidCount, solidGeometry, solidWasteMaterial, cfg.solidScale);
    }
    if (nutrientCount > 0) {
      addMeshKind(particles, 'nitrogen', nutrientCount, nitrogenGeometry, nitrogenIonMaterial, 1);
      addMeshKind(particles, 'phosphorus', nutrientCount, phosphorusGeometry, phosphorusIonMaterial, 1);
    }
    if (bubbleCount > 0) {
      addBubbles(bubbleCount);
    }

    // Extra waste solids that pass through downstream pipes only when filters need cleaning.
    if (stage !== 'raw-waste' && stage !== 'filter-1') {
      const bypassCount = Math.max(enclosed ? 2 : 1, Math.round(length * 1.15));
      addMeshKind(bypassParticles, 'solid', bypassCount, solidGeometry, solidWasteMaterial, 0.92, true);
    }

    return { particles, bypassParticles };
  }

  function route(
    name: string,
    points: THREE.Vector3[],
    stage: WaterQualityStage,
    options: { enclosed?: boolean; outerRadius?: number; waterRadius?: number } = {},
  ) {
    const enclosed = options.enclosed ?? true;
    const outerRadius = options.outerRadius ?? PIPE_OUTER_RADIUS;
    const waterRadius = options.waterRadius ?? (enclosed ? PIPE_WATER_RADIUS : STREAM_WATER_RADIUS);

    const curve = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) {
      curve.add(new THREE.LineCurve3(points[i - 1]!, points[i]!));
    }
    const length = curve.getLength();
    const tubularSegments = Math.max(48, points.length * 20);
    const cfg = STAGE_CONFIGS[stage];

    const flowTexture = stageTextures[stage].clone();
    flowTexture.wrapS = THREE.RepeatWrapping;
    flowTexture.wrapT = THREE.RepeatWrapping;
    flowTexture.repeat.set(Math.max(1, length / STREAK_WAVELENGTH), 1);
    flowTexture.needsUpdate = true;

    const waterGeometry = new THREE.TubeGeometry(curve, tubularSegments, waterRadius, 14, false);

    const backWaterMaterial = new THREE.MeshBasicMaterial({
      map: flowTexture,
      transparent: true,
      opacity: enclosed ? cfg.backOpacity : cfg.streamBackOpacity,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const backWater = new THREE.Mesh(waterGeometry, backWaterMaterial);
    backWater.name = enclosed ? `${name} (water body)` : `${name} (stream body)`;
    backWater.renderOrder = 1;
    group.add(backWater);

    const frontWaterMaterial = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: flowTexture,
      transparent: true,
      opacity: enclosed ? cfg.frontOpacity : cfg.streamFrontOpacity,
      roughness: 0.12,
      metalness: 0.02,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    const frontWater = new THREE.Mesh(waterGeometry, frontWaterMaterial);
    frontWater.name = enclosed ? `${name} (water surface)` : name;
    frontWater.renderOrder = 3;
    group.add(frontWater);

    if (enclosed) {
      const clearShell = new THREE.Mesh(
        new THREE.TubeGeometry(curve, tubularSegments, outerRadius, 16, false),
        clearPipeMaterial,
      );
      clearShell.name = name;
      clearShell.castShadow = false;
      clearShell.receiveShadow = false;
      clearShell.renderOrder = 4;
      group.add(clearShell);

      points.slice(1, -1).forEach(point => {
        const elbow = new THREE.Mesh(
          new THREE.SphereGeometry(outerRadius * 1.04, 12, 10),
          couplingMaterial,
        );
        elbow.name = 'Clear pipe elbow coupling';
        elbow.position.copy(point);
        elbow.castShadow = false;
        elbow.renderOrder = 4;
        group.add(elbow);
      });
    }

    const { particles, bypassParticles } = spawnParticles(stage, length, waterRadius, enclosed);
    segments.push({
      name,
      stage,
      enclosed,
      curve,
      length,
      speedMultiplier: enclosed ? 1 : 1.45,
      texture: flowTexture,
      backWaterMaterial,
      frontWaterMaterial,
      particles,
      bypassParticles,
    });
  }

  function drop(name: string, outlet: THREE.Vector3, surfaceY: number, stage: WaterQualityStage) {
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(PIPE_OUTER_RADIUS * 0.96, 0.034, 8, 20),
      flangeRingMaterial,
    );
    lip.name = 'Clear pipe outlet collar';
    lip.rotation.x = Math.PI / 2;
    lip.position.copy(outlet);
    lip.renderOrder = 4;
    group.add(lip);

    const landing = new THREE.Vector3(outlet.x, surfaceY + 0.025, outlet.z);
    route(name, [outlet, landing], stage, { enclosed: false, waterRadius: STREAM_WATER_RADIUS });

    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.185, 24), rippleMaterial);
    ripple.name = 'Stream landing ripple';
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.copy(landing);
    ripple.renderOrder = 5;
    group.add(ripple);
    ripples.push(ripple);
  }

  const inlet = housings[0]!.getObjectByName('Water inlet')!.getWorldPosition(new THREE.Vector3());
  const pickup = world(tank, [2.95, 0.65, 0]);
  // Floor elevation raised slightly from 0.25 to 0.31 so enlarged 0.278 radius clears the floor.
  route(
    'Tank water with fish waste → filter array',
    [
      pickup,
      new THREE.Vector3(pickup.x + 0.35, 0.65, pickup.z),
      new THREE.Vector3(pickup.x + 0.35, 0.31, pickup.z),
      new THREE.Vector3(pickup.x + 0.35, 0.31, 3.2),
      new THREE.Vector3(inlet.x, 0.31, 3.2),
      new THREE.Vector3(inlet.x, inlet.y, 3.2),
      inlet,
    ],
    'raw-waste',
  );

  // 5-stage sequential filter connectors:
  // 1->2 (after Pre-Filter), 2->3 (after 1st Biomass), 3->4 (after 2nd Biomass), 4->5 (after pH Filter).
  const filterConnectorStages: WaterQualityStage[] = ['filter-1', 'filter-2', 'filter-3', 'filter-3'];
  for (let i = 1; i < housings.length; i++) {
    const previous = housings[i - 1]!.getObjectByName('Water outlet')!.getWorldPosition(new THREE.Vector3());
    const next = housings[i]!.getObjectByName('Water inlet')!.getWorldPosition(new THREE.Vector3());
    const connectorStage = filterConnectorStages[Math.min(i - 1, filterConnectorStages.length - 1)]!;
    route(`Filter ${i} → filter ${i + 1}`, [previous, next], connectorStage);
  }

  const output = housings[housings.length - 1]!.getObjectByName('Water outlet')!.getWorldPosition(new THREE.Vector3());
  const outputClearZ = output.z - 0.34;
  const header = world(rack, [2.65, 7.6, 1.6]);
  route(
    'Filtered nutrient-bearing water → bed supply header',
    [
      output,
      new THREE.Vector3(output.x, output.y, outputClearZ),
      new THREE.Vector3(output.x, 7.6, outputClearZ),
      header,
    ],
    'filtered-nutrients',
  );

  const tankWaterY = world(tank, [0, 3, 0]).y;
  beds.forEach(({ bed }, i) => {
    const along = (i - 1) * 1.1;
    const nozzle = world(bed, [along, 0.65, 0.8]);
    const branch = world(bed, [along, 0.85, 1.6]);
    const headerBranch = new THREE.Vector3(branch.x, header.y, branch.z);
    route(
      `Bed ${i + 1} overhead feed`,
      [header, headerBranch, branch, new THREE.Vector3(nozzle.x, branch.y, nozzle.z), nozzle],
      'filtered-nutrients',
    );
    drop(`Water falling into bed ${i + 1}`, nozzle, world(bed, [0, 0.22, 0]).y, 'filtered-nutrients');

    const drain = world(bed, [along, 0.19, -1.125]);
    const outside = world(bed, [along, 0.08, -1.65]);
    // Keeps gravity descent below Bed 1's drain (3.88) while clearing tank grid (3.45) with 0.278 radius.
    const outlet = new THREE.Vector3(tank.position.x + 2.05, tankWaterY + 0.76, drain.z);
    if (drain.y <= outlet.y || outside.y <= outlet.y) {
      throw new Error('Bed return must descend to an outlet above the tank');
    }
    route(
      `Bed ${i + 1} gravity return → tank`,
      [
        drain,
        outside,
        new THREE.Vector3(outside.x, tankWaterY + 0.82, outside.z),
        new THREE.Vector3(outlet.x, tankWaterY + 0.78, outlet.z),
        outlet,
      ],
      'clean-return',
    );
    drop(`Water falling back into tank from bed ${i + 1}`, outlet, tankWaterY, 'clean-return');
  });

  // Dispose template stage textures since each route owns its repeat-configured clone sharing liveBuffers.
  Object.values(stageTextures).forEach(texture => texture.dispose());

  function setFilterCondition(condition: FilterCondition) {
    filterCondition = condition;
  }

  function getFilterCondition(): FilterCondition {
    return filterCondition;
  }

  function getMurkinessBlend(): number {
    return rawMurk * rawMurk * (3 - 2 * rawMurk);
  }

  function applyWaterMurkiness(murk: number) {
    const dirtySource = cleanBuffers['raw-waste'];
    const dirtyCfg = STAGE_CONFIGS['raw-waste'];

    for (const stage of allStages) {
      if (stage === 'raw-waste') continue;
      const clean = cleanBuffers[stage];
      const live = liveBuffers[stage];
      for (let i = 0; i < live.length; i++) {
        live[i] = Math.round(clean[i]! + (dirtySource[i]! - clean[i]!) * murk);
      }
    }

    for (const segment of segments) {
      if (segment.stage !== 'raw-waste') {
        segment.texture.needsUpdate = true;
        const cfg = STAGE_CONFIGS[segment.stage];
        const cleanBack = segment.enclosed ? cfg.backOpacity : cfg.streamBackOpacity;
        const cleanFront = segment.enclosed ? cfg.frontOpacity : cfg.streamFrontOpacity;
        const dirtyBack = segment.enclosed ? dirtyCfg.backOpacity : dirtyCfg.streamBackOpacity;
        const dirtyFront = segment.enclosed ? dirtyCfg.frontOpacity : dirtyCfg.streamFrontOpacity;
        segment.backWaterMaterial.opacity = THREE.MathUtils.lerp(cleanBack, dirtyBack, murk);
        segment.frontWaterMaterial.opacity = THREE.MathUtils.lerp(cleanFront, dirtyFront, murk);
      }

      for (const p of segment.bypassParticles) {
        const show = murk > 0.08;
        p.object.visible = show;
        if (show) {
          p.object.scale.set(
            p.baseScale[0] * murk,
            p.baseScale[1] * murk,
            p.baseScale[2] * murk,
          );
        }
      }
    }

    rippleMaterial.color.copy(cleanRippleColor).lerp(murkyRippleColor, murk);
    appliedMurk = murk;
  }

  function positionParticle(
    p: FlowParticle,
    curve: THREE.CurvePath<THREE.Vector3>,
    length: number,
    flowSpeed: number,
    time: number,
  ) {
    const t = THREE.MathUtils.euclideanModulo((time * flowSpeed) / length + p.phaseOffset, 1);
    curve.getPointAt(t, tmpPoint);
    curve.getTangentAt(t, tmpTangent).normalize();

    const ref = Math.abs(tmpTangent.y) < 0.9 ? up : right;
    tmpNormalA.crossVectors(tmpTangent, ref).normalize();
    tmpNormalB.crossVectors(tmpTangent, tmpNormalA);

    const angle = p.radialAngle + t * p.swirlRate * Math.PI * 2;
    tmpPoint.addScaledVector(tmpNormalA, Math.cos(angle) * p.radialDistance);
    tmpPoint.addScaledVector(tmpNormalB, Math.sin(angle) * p.radialDistance);

    if (p.buoyancyBias > 0 && Math.abs(tmpTangent.y) < 0.5) {
      tmpPoint.y += p.buoyancyBias;
    }

    p.object.position.copy(tmpPoint);

    if (p.object instanceof THREE.Mesh && (p.kind === 'solid' || p.kind === 'nitrogen')) {
      p.object.rotation.set(
        time * p.tumbleSpeed + p.radialAngle,
        time * p.tumbleSpeed * 0.8,
        p.radialAngle,
      );
    }
  }

  function update(time: number, overrideCondition?: FilterCondition) {
    if (overrideCondition !== undefined) {
      filterCondition = overrideCondition;
    }

    const dt = THREE.MathUtils.clamp(time - lastTime, 0, 0.1);
    if (time > lastTime) {
      lastTime = time;
    }

    const direction = filterCondition === 'needs-cleaning' ? 1 : -1;
    rawMurk = THREE.MathUtils.clamp(rawMurk + (direction * dt) / MURK_TRANSITION_SECONDS, 0, 1);
    const murk = getMurkinessBlend();

    if (Math.abs(murk - appliedMurk) > 1e-4) {
      applyWaterMurkiness(murk);
    }

    for (const segment of segments) {
      const flowSpeed = FLOW_SPEED * segment.speedMultiplier;
      segment.texture.offset.x = -THREE.MathUtils.euclideanModulo(
        (time * flowSpeed) / STREAK_WAVELENGTH,
        1,
      );

      const { curve, length, particles, bypassParticles } = segment;
      for (const p of particles) {
        positionParticle(p, curve, length, flowSpeed, time);
      }
      if (murk > 0.08) {
        for (const p of bypassParticles) {
          positionParticle(p, curve, length, flowSpeed, time);
        }
      }
    }

    ripples.forEach((ripple, i) => {
      const wave = THREE.MathUtils.euclideanModulo(time * 0.8 + i * 0.17, 1);
      ripple.scale.setScalar(1 + wave * 2.1);
    });
  }

  update(0);
  return {
    group,
    segments,
    setFilterCondition,
    getFilterCondition,
    getMurkinessBlend,
    update,
  };
}
