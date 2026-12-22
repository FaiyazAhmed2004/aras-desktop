import * as THREE from 'three';
import { createFish } from './tank.ts';

export type OxygenLevel = 'normal' | 'low';

const WATER_SURFACE_Y = 3.0;
const TRANSITION_SECONDS = 1.6;
const DEFAULT_FISH_COLORS = ['#f48472', '#ed786c', '#ff9b83'];

const MIN_NORMAL_Y = 0.85;
const MAX_NORMAL_Y = 2.22;
const MAX_SWIM_RADIUS = 1.74;
const HARD_WALL_RADIUS = 2.08;

interface RippleRing {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

interface FishState {
  model: ReturnType<typeof createFish>;
  scale: number;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  retargetTimer: number;
  seed: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  vy: number;
  surfaceAngle: number;
  burstPhase: number;
  tailPhase: number;
  pectoralPhase: number;
  gaspPhase: number;
  ripples: RippleRing[];
}

function wrapAngle(angle: number): number {
  return THREE.MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;
}

function nextSeeded(state: FishState): number {
  state.seed = (state.seed * 1664525 + 1013904223) >>> 0;
  return (state.seed & 0xffff) / 0xffff;
}

function pickNextTarget(state: FishState) {
  const currentAngle = Math.atan2(state.pos.z, state.pos.x);
  // Shift azimuth significantly (75°..165° clockwise or counter-clockwise) so fish
  // cut across the middle of the tank and reverse direction instead of circling.
  const turnSign = nextSeeded(state) < 0.5 ? 1 : -1;
  const deltaAngle = (1.3 + nextSeeded(state) * 1.55) * turnSign;
  const nextAngle = currentAngle + deltaAngle;
  const radius = 0.24 + nextSeeded(state) * (MAX_SWIM_RADIUS - 0.24);
  const y = MIN_NORMAL_Y + nextSeeded(state) * (MAX_NORMAL_Y - MIN_NORMAL_Y);

  state.target.set(Math.cos(nextAngle) * radius, y, Math.sin(nextAngle) * radius);
  state.retargetTimer = 3.6 + nextSeeded(state) * 3.0;
}

/**
 * State-driven fish school animation supporting dynamic, lifelike 3D mid-water
 * wandering (burst-and-glide propulsion, tank-crossing curves, depth changes,
 * turn banking, and fish/wall separation) and low-dissolved-oxygen surface-gasping
 * ("piping") behaviour.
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
    // Intrinsic Y (world yaw) -> Z (nose pitch) -> X (turn banking / fatigue roll)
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

    const startAngle = (i * Math.PI * 2) / Math.max(1, colors.length) + 0.35;
    const startRadius = 1.48 - i * 0.28;
    const startY = 1.12 + i * 0.44;
    const pos = new THREE.Vector3(
      Math.cos(startAngle) * startRadius,
      startY,
      Math.sin(startAngle) * startRadius,
    );

    const state: FishState = {
      model,
      scale,
      pos,
      target: new THREE.Vector3(),
      retargetTimer: 0,
      seed: 1337 + i * 7919,
      yaw: wrapAngle(-startAngle - Math.PI / 2),
      pitch: 0,
      roll: 0,
      speed: 0.48,
      vy: 0,
      surfaceAngle: startAngle,
      burstPhase: i * 1.8,
      tailPhase: i,
      pectoralPhase: i * 1.3,
      gaspPhase: i * 0.37,
      ripples,
    };
    pickNextTarget(state);
    return state;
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

      state.burstPhase += dt * (1.3 + i * 0.22);
      state.gaspPhase += dt * (1.35 - i * 0.11);

      const cycleFrac = THREE.MathUtils.euclideanModulo(state.gaspPhase, 1);
      const gasp = 0.5 - 0.5 * Math.cos(cycleFrac * Math.PI * 2);
      const burst = 0.5 + 0.5 * Math.sin(state.burstPhase);

      let turnRate = 0;

      if (dt > 0) {
        // --- 1. Dynamic 3D mid-water wandering steering ---
        state.retargetTimer -= dt;
        const distToTargetXZ = Math.hypot(state.target.x - state.pos.x, state.target.z - state.pos.z);
        if (state.retargetTimer <= 0 || distToTargetXZ < 0.42) {
          pickNextTarget(state);
        }

        let steerX = state.target.x - state.pos.x;
        let steerZ = state.target.z - state.pos.z;
        const steerLen = Math.hypot(steerX, steerZ);
        if (steerLen > 1e-4) {
          steerX /= steerLen;
          steerZ /= steerLen;
        }

        // Gentle fish-to-fish separation so paths weave past each other cleanly.
        for (let j = 0; j < states.length; j++) {
          if (j === i) continue;
          const other = states[j]!;
          const dx = state.pos.x - other.pos.x;
          const dy = state.pos.y - other.pos.y;
          const dz = state.pos.z - other.pos.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist > 1e-4 && dist < 0.98) {
            const push = ((0.98 - dist) / 0.98) * 1.9;
            steerX += (dx / dist) * push;
            steerZ += (dz / dist) * push;
          }
        }

        // Soft circular wall cushion well inside the r=2.96 tank glass.
        const currentR = Math.hypot(state.pos.x, state.pos.z);
        if (currentR > MAX_SWIM_RADIUS) {
          const inward = ((currentR - MAX_SWIM_RADIUS) / 0.34) * 2.6;
          steerX -= (state.pos.x / currentR) * inward;
          steerZ -= (state.pos.z / currentR) * inward;
        }

        const normalDesiredYaw = Math.atan2(-steerZ, steerX);
        const normalYawErr = wrapAngle(normalDesiredYaw - state.yaw);
        const normalTurnRate = THREE.MathUtils.clamp(normalYawErr * 1.85, -1.25, 1.25);

        const turnSlowdown = 1 - Math.min(0.32, Math.abs(normalYawErr) * 0.22);
        const normalTargetSpeed = (0.44 + 0.28 * burst) * turnSlowdown;

        const desiredVy =
          THREE.MathUtils.clamp((state.target.y - state.pos.y) * 0.72, -0.34, 0.34) +
          Math.sin(safeTime * 0.9 + i * 1.7) * 0.035;
        state.vy += (desiredVy - state.vy) * (1 - Math.exp(-dt * 3.2));

        // --- 2. Low-oxygen surface hovering lane ---
        if (blend < 0.001) {
          state.surfaceAngle = Math.atan2(state.pos.z, state.pos.x);
        } else {
          state.surfaceAngle += dt * 0.048;
        }

        const surfaceRadius = Math.max(0.68, 1.62 - i * 0.46);
        const surfaceX = Math.cos(state.surfaceAngle) * surfaceRadius;
        const surfaceZ = Math.sin(state.surfaceAngle) * surfaceRadius;
        const surfaceY = WATER_SURFACE_Y - 0.405 * scale - 0.025 + 0.024 * gasp;
        const surfaceYaw = wrapAngle(-state.surfaceAngle - Math.PI / 2);
        const surfaceYawErr = wrapAngle(surfaceYaw - state.yaw);
        const surfaceTurnRate = THREE.MathUtils.clamp(surfaceYawErr * 2.8, -2.2, 2.2);

        turnRate = THREE.MathUtils.lerp(normalTurnRate, surfaceTurnRate, blend);
        state.yaw = wrapAngle(state.yaw + turnRate * dt);

        const targetSpeed = THREE.MathUtils.lerp(normalTargetSpeed, 0.075, blend);
        state.speed += (targetSpeed - state.speed) * (1 - Math.exp(-dt * 4.0));

        // Integrate normal dynamic position, then smoothly pull toward surface lane as blend rises.
        const normalNextX = state.pos.x + Math.cos(state.yaw) * state.speed * dt;
        const normalNextZ = state.pos.z - Math.sin(state.yaw) * state.speed * dt;
        const maxSafeY = WATER_SURFACE_Y - 0.36 * scale;
        const normalNextY = THREE.MathUtils.clamp(
          state.pos.y + state.vy * dt,
          MIN_NORMAL_Y - 0.04,
          maxSafeY,
        );

        if (blend > 0) {
          const pull = 1 - Math.exp(-dt * (2.6 + 4.2 * blend));
          const driftY = state.pos.y + state.vy * dt * (1 - blend);
          const x = THREE.MathUtils.lerp(normalNextX, surfaceX, pull * blend);
          const z = THREE.MathUtils.lerp(normalNextZ, surfaceZ, pull * blend);
          const y = THREE.MathUtils.lerp(driftY, surfaceY, pull * Math.min(1, blend * 1.25));
          state.pos.set(x, y, z);
        } else {
          state.pos.set(normalNextX, normalNextY, normalNextZ);
        }

        // Hard radial safety bound so neither nose nor tail ever clips tank glass.
        const nextR = Math.hypot(state.pos.x, state.pos.z);
        if (nextR > HARD_WALL_RADIUS) {
          state.pos.x = (state.pos.x / nextR) * HARD_WALL_RADIUS;
          state.pos.z = (state.pos.z / nextR) * HARD_WALL_RADIUS;
        }
      }

      // Orientation: subtle climb/dive pitch & turn banking when healthy; nose-up gasping when low O2.
      const normalPitch = THREE.MathUtils.clamp(
        Math.atan2(state.vy, Math.max(0.28, state.speed)) * 0.65,
        -0.22,
        0.22,
      );
      const lowOxPitch = 0.46 + 0.08 * gasp;
      const targetPitch = THREE.MathUtils.lerp(normalPitch, lowOxPitch, blend);

      const normalRoll = THREE.MathUtils.clamp(-turnRate * 0.2, -0.22, 0.22);
      const lowOxRoll = Math.sin(safeTime * 1.45 + i * 2.1) * 0.085;
      const targetRoll = THREE.MathUtils.lerp(normalRoll, lowOxRoll, blend);

      if (dt > 0) {
        state.pitch += (targetPitch - state.pitch) * (1 - Math.exp(-dt * 7.5));
        state.roll += (targetRoll - state.roll) * (1 - Math.exp(-dt * 6.0));
      } else {
        state.pitch = targetPitch;
        state.roll = targetRoll;
      }

      fish.position.copy(state.pos);
      fish.rotation.set(state.roll, state.yaw, state.pitch);

      // Tail beat speed responds to burst-and-glide swimming and turning, slowing under low O2.
      const normalTailFreq = 4.6 + burst * 4.2 + Math.abs(turnRate) * 1.8;
      state.tailPhase += dt * THREE.MathUtils.lerp(normalTailFreq, 3.0, blend);
      const normalTailAmp = 0.24 + burst * 0.16 + Math.min(0.1, Math.abs(turnRate) * 0.08);
      tail.rotation.y = Math.sin(state.tailPhase) * THREE.MathUtils.lerp(normalTailAmp, 0.16, blend);

      state.pectoralPhase += dt * THREE.MathUtils.lerp(3.2, 8.5, blend);
      const pecAmp = THREE.MathUtils.lerp(0.08, 0.24, blend);
      for (const { fin, side } of pectorals) {
        fin.rotation.x = side * (0.65 + Math.sin(state.pectoralPhase) * pecAmp);
        fin.rotation.y = side * Math.cos(state.pectoralPhase) * (0.06 + 0.08 * blend);
      }

      const mouthOpen = blend * gasp;
      mouth.position.set(0.57 + 0.016 * mouthOpen, -0.025 + 0.008 * mouthOpen, 0);
      mouth.scale.set(1 + 0.28 * mouthOpen, 1 + 0.95 * mouthOpen, 1);
      mouthCavity.visible = mouthOpen > 0.06;

      if (blend > 0.15) {
        const mouthForward = (0.57 + 0.016 * mouthOpen) * scale * Math.cos(state.pitch);
        const mouthX = fish.position.x + Math.cos(state.yaw) * mouthForward;
        const mouthZ = fish.position.z - Math.sin(state.yaw) * mouthForward;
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
