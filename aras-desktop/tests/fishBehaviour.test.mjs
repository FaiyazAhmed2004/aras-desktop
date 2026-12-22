import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createFishBehaviour } from '../src/three/fishBehaviour.ts';

function assertFiniteHierarchy(root, label) {
  root.traverse(object => {
    assert.ok(object.position.toArray().every(Number.isFinite), `${label} ${object.name}: position`);
    assert.ok(object.quaternion.toArray().every(Number.isFinite), `${label} ${object.name}: quaternion`);
    assert.ok(object.scale.toArray().every(Number.isFinite), `${label} ${object.name}: scale`);
  });
}

test('fish behaviour survives negative startup timestamps and transitions smoothly between normal and low oxygen', () => {
  const tankAssembly = new THREE.Group();
  const behaviour = createFishBehaviour(tankAssembly);

  for (const startupTime of [-0.016, -0.001, -Number.EPSILON, 0]) {
    assert.doesNotThrow(() => behaviour.update(startupTime));
    assertFiniteHierarchy(tankAssembly, `startup ${startupTime}`);
  }

  // Advance 2 seconds in normal oxygen mode at 60 fps.
  let time = 0;
  let normalTravel = 0;
  let prevPos = behaviour.fishes[0].fish.position.clone();
  for (let frame = 1; frame <= 120; frame++) {
    time = frame / 60;
    behaviour.update(time, 'normal');
    normalTravel += behaviour.fishes[0].fish.position.distanceTo(prevPos);
    prevPos.copy(behaviour.fishes[0].fish.position);
  }
  assert.equal(behaviour.getStressBlend(), 0);
  behaviour.fishes.forEach(({ fish, mouthCavity }, i) => {
    assert.ok(fish.position.y < 2.35 && fish.position.y > 0.75, `fish ${i} stays at mid-water depth in normal mode`);
    assert.ok(Math.abs(fish.rotation.z) < 0.3, `fish ${i} keeps gentle natural pitch in normal mode`);
    assert.equal(mouthCavity.visible, false, `fish ${i} mouth cavity hidden at rest`);
  });
  behaviour.ripples.forEach((ripple, i) => {
    assert.equal(ripple.visible, false, `ripple ${i} hidden in normal mode`);
  });

  // Toggle low oxygen: first frame should begin smoothly without an abrupt jump to 1.
  const positionsBeforeToggle = behaviour.fishes.map(({ fish }) => fish.position.clone());
  time += 1 / 60;
  behaviour.update(time, 'low');
  assert.ok(behaviour.getStressBlend() > 0 && behaviour.getStressBlend() < 0.05, 'smooth transition onset');
  behaviour.fishes.forEach(({ fish }, i) => {
    assert.ok(fish.position.distanceTo(positionsBeforeToggle[i]) < 0.08, `fish ${i} does not teleport on toggle`);
  });

  // Advance 2.6 seconds so all fish settle into low-oxygen surface gasping.
  for (let frame = 1; frame <= 156; frame++) {
    time += 1 / 60;
    behaviour.update(time, 'low');
  }
  assert.equal(behaviour.getStressBlend(), 1);

  // Measure path length and mouth-gasping cycle over 2 seconds at the surface.
  let lowOxTravel = 0;
  prevPos.copy(behaviour.fishes[0].fish.position);
  let sawMouthOpen = false;
  let sawMouthClosed = false;
  for (let frame = 1; frame <= 120; frame++) {
    time += 1 / 60;
    behaviour.update(time, 'low');
    assertFiniteHierarchy(tankAssembly, `low oxygen frame ${frame}`);
    lowOxTravel += behaviour.fishes[0].fish.position.distanceTo(prevPos);
    prevPos.copy(behaviour.fishes[0].fish.position);

    const mouthScaleY = behaviour.fishes[0].mouth.scale.y;
    if (mouthScaleY > 1.7 && behaviour.fishes[0].mouthCavity.visible) sawMouthOpen = true;
    if (mouthScaleY < 1.1 && !behaviour.fishes[0].mouthCavity.visible) sawMouthClosed = true;

    behaviour.fishes.forEach(({ fish }, i) => {
      const radialDistance = Math.hypot(fish.position.x, fish.position.z);
      assert.ok(radialDistance < 2.2, `fish ${i} remains safely inside tank wall`);
      assert.ok(fish.position.y > 2.45 && fish.position.y < 2.75, `fish ${i} hovers just below water surface`);
      assert.ok(fish.rotation.z >= 0.44, `fish ${i} pitches nose-up toward surface`);
    });
    behaviour.ripples.forEach((ripple, i) => {
      assert.equal(ripple.visible, true, `surface gasping ripple ${i} visible`);
      assert.ok(ripple.position.y > 3.0 && ripple.position.y < 3.03);
    });
  }
  assert.ok(lowOxTravel < normalTravel * 0.45, 'horizontal swimming slows substantially during low oxygen');
  assert.ok(sawMouthOpen && sawMouthClosed, 'fish rhythmically opens and closes mouth while gasping');

  // Switch back to normal oxygen and confirm full recovery after transition duration.
  for (let frame = 1; frame <= 180; frame++) {
    time += 1 / 60;
    behaviour.update(time, 'normal');
  }
  assert.equal(behaviour.getStressBlend(), 0);
  behaviour.fishes.forEach(({ fish, mouthCavity }, i) => {
    assert.ok(fish.position.y < 2.35, `fish ${i} returns to mid-water depth`);
    assert.ok(Math.abs(fish.rotation.z) < 0.3, `fish ${i} returns to natural swimming pitch`);
    assert.equal(mouthCavity.visible, false);
  });
  behaviour.ripples.forEach(ripple => assert.equal(ripple.visible, false));
});

test('healthy fish follow dynamic non-circular 3D paths inside tank bounds with polished tilapia mesh', () => {
  const tankAssembly = new THREE.Group();
  const behaviour = createFishBehaviour(tankAssembly);

  // Confirm polished sculpted body carries a procedural scale DataTexture.
  const body = behaviour.fishes[0].fish.getObjectByName('Sculpted tilapia body');
  assert.ok(body instanceof THREE.Mesh);
  assert.ok(body.material.map instanceof THREE.DataTexture);

  const minR = [Infinity, Infinity, Infinity];
  const maxR = [0, 0, 0];
  const minY = [Infinity, Infinity, Infinity];
  const maxY = [0, 0, 0];

  for (let frame = 1; frame <= 900; frame++) {
    behaviour.update(frame / 60, 'normal');
    behaviour.fishes.forEach(({ fish }, i) => {
      const r = Math.hypot(fish.position.x, fish.position.z);
      assert.ok(r <= 2.1, `fish ${i} stays safely inside tank glass`);
      assert.ok(fish.position.y >= 0.75 && fish.position.y <= 2.35, `fish ${i} stays within mid-water bounds`);
      minR[i] = Math.min(minR[i], r);
      maxR[i] = Math.max(maxR[i], r);
      minY[i] = Math.min(minY[i], fish.position.y);
      maxY[i] = Math.max(maxY[i], fish.position.y);
    });
  }

  for (let i = 0; i < 3; i++) {
    assert.ok(maxR[i] - minR[i] > 0.35, `fish ${i} varies radial distance instead of fixed circular orbit`);
    assert.ok(maxY[i] - minY[i] > 0.2, `fish ${i} explores multiple depths`);
  }
});
