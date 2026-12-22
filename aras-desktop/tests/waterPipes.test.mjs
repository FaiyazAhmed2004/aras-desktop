import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createAzollaBeds } from '../src/three/azollaBeds.ts';
import { createFilters } from '../src/three/filters.ts';
import { createTank } from '../src/three/tank.ts';
import {
  createWaterPipes,
  PIPE_OUTER_RADIUS,
  PIPE_WATER_RADIUS,
  STREAM_WATER_RADIUS,
} from '../src/three/waterPipes.ts';

function buildSceneParts() {
  const tankParts = createTank();
  const tank = new THREE.Group();
  tank.position.set(-3.7, 0, -0.7);
  tank.add(tankParts.tank);

  const bedParts = createAzollaBeds();
  bedParts.rack.rotation.y = Math.PI / 2;
  bedParts.rack.position.set(1.5, 0, -0.7);

  const filterParts = createFilters();
  filterParts.array.rotation.y = Math.PI / 2;
  filterParts.array.position.set(4.4, 0, -0.7);

  const pipes = createWaterPipes(
    tank,
    bedParts.rack,
    bedParts.beds,
    filterParts.array,
    filterParts.housings,
  );
  return { tankParts, bedParts, filterParts, pipes };
}

test('water animation survives a negative first-frame timestamp and subsequent frames', () => {
  const { pipes } = buildSceneParts();
  const times = [-0.016, -0.001, -Number.EPSILON, 0, 0.001];
  for (let frame = 1; frame <= 600; frame++) times.push(frame / 60);
  for (const time of times) {
    assert.doesNotThrow(() => pipes.update(time), `animation time ${time}`);
    pipes.group.traverse(object => {
      assert.ok(object.position.toArray().every(Number.isFinite), `${object.name}: position`);
      assert.ok(object.quaternion.toArray().every(Number.isFinite), `${object.name}: rotation`);
    });
  }
});

test('transparent water pipes show progressive filtration, nutrient uptake, enlarged sizing, and no external cone markers', () => {
  const { pipes } = buildSceneParts();

  assert.equal(PIPE_OUTER_RADIUS, 0.278);
  assert.equal(PIPE_WATER_RADIUS, 0.228);
  assert.equal(STREAM_WATER_RADIUS, 0.132);

  pipes.group.traverse(object => {
    if (object instanceof THREE.Mesh) {
      assert.notEqual(
        object.geometry.type,
        'ConeGeometry',
        'water pipes should not use external ConeGeometry flow arrows',
      );
    }
  });

  const countKinds = segment => {
    const counts = { solid: 0, nitrogen: 0, phosphorus: 0, microbubble: 0 };
    for (const p of segment.particles) counts[p.kind]++;
    return counts;
  };

  const findSegment = name => {
    const seg = pipes.segments.find(s => s.name === name);
    assert.ok(seg, `expected segment "${name}"`);
    return seg;
  };

  const raw = countKinds(findSegment('Tank water with fish waste → filter array'));
  assert.ok(raw.solid > 0, 'raw tank outflow carries solid waste');
  assert.ok(raw.nitrogen > 0 && raw.phosphorus > 0, 'raw tank outflow carries N and P ions');
  assert.equal(raw.microbubble, 0);

  const f12 = countKinds(findSegment('Filter 1 → filter 2'));
  const f23 = countKinds(findSegment('Filter 2 → filter 3'));
  const f34 = countKinds(findSegment('Filter 3 → filter 4'));
  const f45 = countKinds(findSegment('Filter 4 → filter 5'));
  assert.ok(f12.solid > f23.solid && f23.solid > f34.solid, 'solids step down across filter stages');
  assert.equal(f34.solid, 0, 'solids cleared by biological filtration stages');
  assert.equal(f45.solid, 0, 'solids remain cleared entering the return filter');
  assert.ok(f45.nitrogen > 0 && f45.phosphorus > 0, 'dissolved ions remain after filtration');

  const bedFeed = countKinds(findSegment('Bed 1 overhead feed'));
  const bedDrop = countKinds(findSegment('Water falling into bed 1'));
  assert.equal(bedFeed.solid, 0);
  assert.ok(bedFeed.nitrogen > 0 && bedFeed.phosphorus > 0);
  assert.ok(bedDrop.nitrogen > 0 && bedDrop.phosphorus > 0);

  const cleanReturnSeg = findSegment('Bed 1 gravity return → tank');
  const cleanReturn = countKinds(cleanReturnSeg);
  const cleanDrop = countKinds(findSegment('Water falling back into tank from bed 1'));
  assert.equal(cleanReturn.solid, 0);
  assert.equal(cleanReturn.nitrogen, 0);
  assert.equal(cleanReturn.phosphorus, 0);
  assert.ok(cleanReturn.microbubble > 0, 'clean return carries subtle oxygen micro-bubbles');
  assert.equal(cleanDrop.nitrogen, 0);
  assert.equal(cleanDrop.phosphorus, 0);

  // Confirm clean-return water has a uniform clear tint with no current streak lines.
  const returnPixels = cleanReturnSeg.texture.image.data;
  for (let i = 0; i < returnPixels.length; i += 4) {
    assert.equal(returnPixels[i], returnPixels[0]);
    assert.equal(returnPixels[i + 1], returnPixels[1]);
    assert.equal(returnPixels[i + 2], returnPixels[2]);
    assert.equal(returnPixels[i + 3], returnPixels[3]);
  }

  const offsetAtZero = pipes.segments[0].texture.offset.x;
  pipes.update(0.2);
  assert.notEqual(pipes.segments[0].texture.offset.x, offsetAtZero);
});

test('filter-cleaning condition smoothly turns all waters murky brown and recovers cleanly', () => {
  const { tankParts, bedParts, filterParts, pipes } = buildSceneParts();
  const rawSeg = pipes.segments.find(s => s.stage === 'raw-waste');
  const cleanReturnSeg = pipes.segments.find(s => s.stage === 'clean-return');
  assert.ok(rawSeg && cleanReturnSeg);

  const cleanStartBlue = cleanReturnSeg.texture.image.data[2];
  const rawBrownBlue = rawSeg.texture.image.data[2];
  assert.ok(cleanStartBlue > rawBrownBlue + 80, 'clean return starts distinctly aqua vs murky brown');
  assert.equal(pipes.getMurkinessBlend(), 0);
  cleanReturnSeg.bypassParticles.forEach(p => assert.equal(p.object.visible, false));

  // Transition to needs-cleaning over 2.2 seconds at 60 fps.
  let time = 0;
  for (let frame = 1; frame <= 132; frame++) {
    time = frame / 60;
    pipes.update(time, 'needs-cleaning');
    const murk = pipes.getMurkinessBlend();
    assert.doesNotThrow(() => {
      tankParts.setWaterMurkiness(murk);
      bedParts.setWaterMurkiness(murk);
      filterParts.setMaintenanceHighlight(murk, time);
    });
  }

  assert.equal(pipes.getMurkinessBlend(), 1);
  assert.equal(
    cleanReturnSeg.texture.image.data[0],
    rawSeg.texture.image.data[0],
    'clean return water texture matches murky brown palette when filters need cleaning',
  );
  assert.equal(cleanReturnSeg.texture.image.data[2], rawSeg.texture.image.data[2]);
  assert.ok(cleanReturnSeg.bypassParticles.length > 0);
  cleanReturnSeg.bypassParticles.forEach(p => {
    assert.equal(p.object.visible, true, 'bypass brown waste solids appear in downstream pipes');
    assert.ok(p.object.position.toArray().every(Number.isFinite));
  });

  // Switch back to normal and confirm clean recovery.
  for (let frame = 1; frame <= 132; frame++) {
    time += 1 / 60;
    pipes.update(time, 'normal');
  }
  assert.equal(pipes.getMurkinessBlend(), 0);
  assert.equal(cleanReturnSeg.texture.image.data[2], cleanStartBlue);
  cleanReturnSeg.bypassParticles.forEach(p => assert.equal(p.object.visible, false));
});
