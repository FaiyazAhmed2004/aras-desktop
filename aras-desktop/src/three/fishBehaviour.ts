import * as THREE from 'three';
import { createFish } from './tank.ts';

export type OxygenLevel = 'normal' | 'low';

const WATER_SURFACE_Y = 3.0;
const TRANSITION_SECONDS = 1.6;
const DEFAULT_FISH_COLORS = ['#f48472', '#ed786c', '#ff9b83'];

interface RippleRing {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

interface FishState {
  model: ReturnType<typeof createFish>;
  scale: number;
  angle: number;
  tailPhase: number;
  pectoralPhase: number;
  gaspPhase: number;
  ripples: RippleRing[];
}

/**
 * State-driven fish school animation supporting normal mid-water swimming
 * and low-dissolved-oxygen surface-gasping ("piping") behaviour.
 * Designed to be driven by a test switch now and monitoring/sensor state later.
 */
export function createFishBehaviour(
  tankAssembly: THREE.Group,
  colors: string[] = DEFAULT_FISH_COLORS,
) {
  let oxygenLevel: OxygenLevel = 'normal';
  let rawStress = 0;
  let lastTime = 0;

  // 3D torus ring retains visible thickness at shallow oblique camera angles.
  const rippleGeometry = new THREE.TorusGeometry(0.13, 0.022, 8, 32);

  const states: FishState[] = colors.map((color, i) => {
    const model = createFish(color);
    const scale = 0.95 + i * 0.12;
    model.fish.scale.setScalar(scale);
    // Intrinsic Y (world yaw) -> Z (nose-up pitch) -> X (listless body roll)
    model.fish.rotation.order = 'YZX';
    tankAssembly.add(model.fish);

    // Two staggered concentric rings per fish so ripples remain continuously legible from afar.
    const ripples: RippleRing[] = [0, 0.5].map((phaseOffset, ringIndex) => {
      const material = new THREE.MeshBasicMaterial({
        color: ringIndex === 0 ? '#0d7e9e' : '#1b9ec2',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(rippleGeometry, material);
      mesh.name = `Surface gasping ripple ${i + 1}-${ringIndex + 1}`;
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 5;
      mesh.visible = false;
      tankAssembly.add(mesh);
      return { mesh, material, phaseOffset };
    });

    return {
      model,
      scale,
      angle: (i * Math.PI * 2) / Math.max(1, colors.length),
      tailPhase: i,
      pectoralPhase: i * 1.3,
      gaspPhase: i * 0.37,
      ripples,
    };
  });

  function setOxygenLevel(level: OxygenLevel) {
    oxygenLevel = level;
  }

  function getOxygenLevel(): OxygenLevel {
    return oxygenLevel;
  }

  function getStressBlend(): number {
    return rawStress * rawStress * (3 - 2 * rawStress);
  }

  function update(time: number, overrideLevel?: OxygenLevel) {
    if (overrideLevel !== undefined) {
      oxygenLevel = overrideLevel;
    }

    // Clamp delta so negative first-frame RAF timestamps never rewind or jump state.
    const dt = THREE.MathUtils.clamp(time - lastTime, 0, 0.1);
    if (time > lastTime) {
      lastTime = time;
    }
    const safeTime = Math.max(0, time);

    const direction = oxygenLevel === 'low' ? 1 : -1;
    rawStress = THREE.MathUtils.clamp(rawStress + (direction * dt) / TRANSITION_SECONDS, 0, 1);
    const blend = getStressBlend();

    states.forEach((state, i) => {
      const { model, scale, ripples } = state;
      const { fish, tail, mouth, mouthCavity, pectorals } = model;

      const normalSpeed = 0.19 + i * 0.025;
      const lowOxygenSpeed = 0.048;
      state.angle += dt * THREE.MathUtils.lerp(normalSpeed, lowOxygenSpeed, blend);

      state.tailPhase += dt * THREE.MathUtils.lerp(6.0, 3.0, blend);
      state.pectoralPhase += dt * THREE.MathUtils.lerp(2.5, 8.5, blend);
      state.gaspPhase += dt * (1.35 - i * 0.11);

      const cycleFrac = THREE.MathUtils.euclideanModulo(state.gaspPhase, 1);
      const gasp = 0.5 - 0.5 * Math.cos(cycleFrac * Math.PI * 2);

      // Separated surface radii prevent fish overlapping and leave room for wider ripples.
      const normalRadius = 1.65 - i * 0.2;
      const surfaceRadius = Math.max(0.68, 1.62 - i * 0.46);
      const radius = THREE.MathUtils.lerp(normalRadius, surfaceRadius, blend);

      const normalY = 1.15 + i * 0.5 + Math.sin(safeTime * 0.7 + i) * 0.12;
      // Keep the tilted head and dorsal fin submerged just below WATER_SURFACE_Y = 3.0
      // while bringing the mouth right up to the surface film on each gulp.
      const surfaceY = WATER_SURFACE_Y - 0.405 * scale - 0.025 + 0.024 * gasp;
      const y = THREE.MathUtils.lerp(normalY, surfaceY, blend);

      fish.position.set(
        Math.cos(state.angle) * radius,
        y,
        Math.sin(state.angle) * radius,
      );

      const yaw = -state.angle - Math.PI / 2;
      const pitch = blend * (0.45 + 0.08 * gasp);
      const roll = blend * Math.sin(safeTime * 1.45 + i * 2.1) * 0.085;
      fish.rotation.set(roll, yaw, pitch);

      tail.rotation.y = Math.sin(state.tailPhase) * THREE.MathUtils.lerp(0.35, 0.16, blend);

      for (const { fin, side } of pectorals) {
        fin.rotation.x = side * (0.65 + Math.sin(state.pectoralPhase) * 0.24 * blend);
        fin.rotation.y = side * Math.cos(state.pectoralPhase) * 0.14 * blend;
      }

      const mouthOpen = blend * gasp;
      mouth.position.set(0.57 + 0.016 * mouthOpen, -0.03 + 0.008 * mouthOpen, 0);
      mouth.scale.set(1 + 0.28 * mouthOpen, 1 + 0.95 * mouthOpen, 1);
      mouthCavity.visible = mouthOpen > 0.06;

      if (blend > 0.15) {
        const mouthForward = (0.57 + 0.016 * mouthOpen) * scale * Math.cos(pitch);
        const mouthX = fish.position.x - Math.sin(state.angle) * mouthForward;
        const mouthZ = fish.position.z + Math.cos(state.angle) * mouthForward;
        for (const ring of ripples) {
          const rippleWave = THREE.MathUtils.euclideanModulo(cycleFrac - 0.35 + ring.phaseOffset, 1);
          const ringScale = 0.7 + rippleWave * 2.8;
          ring.mesh.position.set(mouthX, WATER_SURFACE_Y + 0.014, mouthZ);
          ring.mesh.scale.set(ringScale, ringScale, 1);
          ring.material.opacity = blend * Math.pow(1 - rippleWave, 0.55) * 0.88;
          ring.mesh.visible = true;
        }
      } else {
        for (const ring of ripples) {
          ring.mesh.visible = false;
          ring.material.opacity = 0;
        }
      }
    });
  }

  update(0);

  return {
    fishes: states.map(s => s.model),
    ripples: states.flatMap(s => s.ripples.map(r => r.mesh)),
    setOxygenLevel,
    getOxygenLevel,
    getStressBlend,
    update,
  };
}
