import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createAirSystem } from '../src/three/airSystem.ts';
import { createAzollaBeds } from '../src/three/azollaBeds.ts';
import { createFilters, FILTER_STAGES } from '../src/three/filters.ts';
import {
  COMPONENT_TUTORIALS,
  createTutorialPlayer,
} from '../src/services/componentTutorial.ts';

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

test('tank tutorial definition demonstrates normal operation, protective grid, low oxygen, and dirty filters', () => {
  const tankDef = COMPONENT_TUTORIALS.tank;
  assert.equal(tankDef.componentId, 'tank');
  assert.ok(tankDef.steps.length >= 5);

  assert.ok(
    tankDef.steps.some(step => step.visualState.gridLift > 0.5),
    'includes protective grid lift demonstration',
  );
  assert.ok(
    tankDef.steps.some(step => step.visualState.oxygenLevel === 'low'),
    'includes low-dissolved-oxygen critical demonstration',
  );
  assert.ok(
    tankDef.steps.some(step => step.visualState.filterCondition === 'needs-cleaning'),
    'includes dirty-filter murky-water demonstration',
  );
  const lastStep = tankDef.steps[tankDef.steps.length - 1];
  assert.equal(lastStep.visualState.oxygenLevel, 'normal');
  assert.equal(lastStep.visualState.filterCondition, 'normal');
  assert.equal(lastStep.visualState.gridLift, 0);
});

test('tutorial player advances automatically through all tank steps and completes cleanly', () => {
  const { clock, advanceBy, pendingCount } = createFakeClock();
  const seenStepIds = [];

  const player = createTutorialPlayer({
    definition: COMPONENT_TUTORIALS.tank,
    clock,
    onChange: snapshot => {
      if (snapshot.currentStep) seenStepIds.push(snapshot.currentStep.id);
    },
  });

  assert.equal(player.getSnapshot().phase, 'idle');
  player.play();
  assert.equal(player.getSnapshot().phase, 'playing');
  assert.equal(player.getSnapshot().stepIndex, 0);

  const totalDuration = COMPONENT_TUTORIALS.tank.steps.reduce((sum, s) => sum + s.durationMs, 0);
  advanceBy(totalDuration);

  assert.equal(player.getSnapshot().phase, 'completed');
  assert.equal(player.getSnapshot().currentStep, null);
  assert.equal(pendingCount(), 0);
  assert.deepEqual(
    seenStepIds,
    COMPONENT_TUTORIALS.tank.steps.map(s => s.id),
  );
});

test('tutorial player supports manual next/prev navigation, stop, and dispose without stale timers', () => {
  const { clock, advanceBy, pendingCount } = createFakeClock();
  const player = createTutorialPlayer({
    definition: COMPONENT_TUTORIALS.tank,
    clock,
  });

  player.play();
  assert.equal(player.getSnapshot().stepIndex, 0);
  player.nextStep();
  assert.equal(player.getSnapshot().stepIndex, 1);
  player.prevStep();
  assert.equal(player.getSnapshot().stepIndex, 0);

  player.stop();
  assert.equal(player.getSnapshot().phase, 'idle');
  assert.equal(pendingCount(), 0);

  advanceBy(60_000);
  assert.equal(player.getSnapshot().phase, 'idle');

  player.play();
  assert.ok(pendingCount() > 0);
  player.dispose();
  assert.equal(pendingCount(), 0);
});

test('azolla beds tutorial covers Azolla, ion uptake, system benefits, dirty filters, and drives 3D uptake ions cleanly', () => {
  const azollaDef = COMPONENT_TUTORIALS['azolla-beds'];
  assert.equal(azollaDef.componentId, 'azolla-beds');
  assert.ok(azollaDef.steps.length >= 5);
  assert.ok(
    azollaDef.steps.some(step => (step.visualState.ionUptake ?? 0) >= 0.8),
    'includes animated Nitrogen & Phosphorus ion-uptake step',
  );
  assert.ok(
    azollaDef.steps.some(step => (step.visualState.azollaVitality ?? 0) >= 0.8),
    'includes Azolla vitality highlight step',
  );
  assert.ok(
    azollaDef.steps.some(step => step.visualState.filterCondition === 'needs-cleaning'),
    'includes upstream dirty-filter water demonstration',
  );
  const lastStep = azollaDef.steps[azollaDef.steps.length - 1];
  assert.equal(lastStep.visualState.filterCondition, 'normal');
  assert.equal(lastStep.visualState.ionUptake ?? 0, 0);

  // Verify 3D Azolla bed uptake ions toggle visibility cleanly and survive negative timestamps.
  const { beds, updateTutorialVisuals } = createAzollaBeds();
  assert.doesNotThrow(() => updateTutorialVisuals({ elapsed: -0.016, ionUptake: 0, vitality: 0 }));
  beds.forEach(({ uptakeIons }) => {
    assert.ok(uptakeIons.length > 0);
    uptakeIons.forEach(ion => assert.equal(ion.mesh.visible, false));
  });

  updateTutorialVisuals({ elapsed: 1.5, ionUptake: 1, vitality: 0.9 });
  beds.forEach(({ uptakeIons }) => {
    uptakeIons.forEach(ion => {
      assert.equal(ion.mesh.visible, true);
      assert.ok(ion.mesh.position.toArray().every(Number.isFinite));
      assert.ok(ion.mesh.scale.toArray().every(Number.isFinite));
    });
  });

  updateTutorialVisuals({ elapsed: 2.5, ionUptake: 0, vitality: 0 });
  beds.forEach(({ uptakeIons }) => {
    uptakeIons.forEach(ion => assert.equal(ion.mesh.visible, false));
  });
});

test('air pump tutorial is concise (3 steps), comfortably paced, reveals dependent components on fault, and drives airflow visuals cleanly', () => {
  const airDef = COMPONENT_TUTORIALS['air-pump'];
  assert.equal(airDef.componentId, 'air-pump');
  assert.equal(airDef.steps.length, 3);
  airDef.steps.forEach(step => assert.ok(step.durationMs >= 8000, `${step.id} has comfortable reading duration`));
  assert.ok(airDef.steps.some(step => (step.visualState.airPumpFlow ?? 0) === 1));
  const faultStep = airDef.steps.find(step => (step.visualState.airPumpFault ?? 0) === 1);
  assert.ok(faultStep);
  assert.equal(faultStep.visualState.oxygenLevel, 'low');
  assert.ok(faultStep.visualState.revealAssemblies?.includes('tank'));
  assert.ok(faultStep.visualState.revealAssemblies?.includes('azolla-beds'));
  assert.ok(faultStep.visualState.revealAssemblies?.includes('air-hoses'));

  const tank = new THREE.Group();
  tank.position.set(-3.7, 0, -0.7);
  const { rack, beds } = createAzollaBeds();
  rack.rotation.y = Math.PI / 2;
  rack.position.set(1.5, 0, -0.7);

  const airSystem = createAirSystem(tank, rack, beds);
  assert.ok(airSystem.pump && airSystem.hosesGroup);
  assert.notEqual(airSystem.pump, airSystem.hosesGroup);

  const tutorialMeshes = [];
  airSystem.pump.traverse(obj => {
    if (obj.name.startsWith('Air pump intake flow') || obj.name.startsWith('Air pump outlet stream')) {
      tutorialMeshes.push(obj);
    }
  });
  assert.ok(tutorialMeshes.length > 0);
  tutorialMeshes.forEach(m => assert.equal(m.visible, false));

  assert.doesNotThrow(() => airSystem.updateTutorialVisuals({ elapsed: -0.016, airFlow: 0, faultWarning: 0 }));
  airSystem.updateTutorialVisuals({ elapsed: 1.2, airFlow: 1, faultWarning: 0 });
  tutorialMeshes.forEach(m => {
    assert.equal(m.visible, true);
    assert.ok(m.position.toArray().every(Number.isFinite));
    assert.ok(m.scale.toArray().every(Number.isFinite));
  });

  airSystem.updateTutorialVisuals({ elapsed: 2.0, airFlow: 0, faultWarning: 0 });
  tutorialMeshes.forEach(m => assert.equal(m.visible, false));

  // Verify diffuser bubbles hide cleanly when aeration drops to 0 and resume at 1.
  airSystem.update(1.0, 0);
  const diffuserBubbles = [];
  airSystem.hosesGroup.traverse(obj => {
    if (obj instanceof THREE.Mesh && obj.geometry.type === 'SphereGeometry' && obj.name === '') {
      diffuserBubbles.push(obj);
    }
  });
  assert.ok(diffuserBubbles.length > 0);
  diffuserBubbles.forEach(b => assert.equal(b.visible, false));
  airSystem.update(1.5, 1);
  diffuserBubbles.forEach(b => assert.equal(b.visible, true));
});

test('filter array has 5 named sequential stages, tutorial covers all 5 plus maintenance impact, and focus lifts targeted housing', () => {
  const filters = createFilters();
  assert.equal(filters.housings.length, 5);
  assert.deepEqual(
    FILTER_STAGES.map(s => s.name),
    ['Pre-Filter', '1st Biomass Filter', '2nd Biomass Filter', 'pH Filter', 'Return Filter'],
  );

  // Confirm each filter housing defaults to its stage-coloured collar and has front + back symbol badges.
  filters.housings.forEach((housing, index) => {
    const collar = housing.getObjectByName('Reinforcing collar');
    assert.ok(collar instanceof THREE.Mesh);
    const expectedColor = new THREE.Color(FILTER_STAGES[index].accentColor);
    assert.equal(collar.material.color.getHexString(), expectedColor.getHexString());

    const frontBadge = housing.getObjectByName(`${FILTER_STAGES[index].name} symbol badge (front)`);
    const backBadge = housing.getObjectByName(`${FILTER_STAGES[index].name} symbol badge (back)`);
    assert.ok(frontBadge instanceof THREE.Mesh && frontBadge.material.map instanceof THREE.DataTexture);
    assert.ok(backBadge instanceof THREE.Mesh && backBadge.material.map instanceof THREE.DataTexture);
  });

  const filterDef = COMPONENT_TUTORIALS.filters;
  assert.equal(filterDef.componentId, 'filters');
  assert.equal(filterDef.steps.length, 6);
  for (let i = 0; i < 5; i++) {
    assert.equal(filterDef.steps[i].visualState.focusedFilterIndex, i);
  }
  const maintenanceStep = filterDef.steps[5];
  assert.equal(maintenanceStep.visualState.filterCondition, 'needs-cleaning');
  assert.ok(maintenanceStep.visualState.revealAssemblies?.includes('water-pipes'));
  assert.ok(maintenanceStep.visualState.revealAssemblies?.includes('tank'));
  assert.ok(maintenanceStep.visualState.revealAssemblies?.includes('azolla-beds'));

  // Focusing stage 2 (2nd Biomass Filter) smoothly lifts housing[2] while keeping others seated.
  for (let i = 0; i < 60; i++) {
    filters.setTutorialFocus(2, i / 60, 1 / 60);
  }
  assert.ok(filters.housings[2].position.y > 0.2, 'focused filter housing lifts subtly');
  assert.equal(filters.housings[0].position.y, 0, 'non-focused housing remains seated');

  for (let i = 0; i < 90; i++) {
    filters.setTutorialFocus(null, 1 + i / 60, 1 / 60);
  }
  assert.equal(filters.housings[2].position.y, 0, 'focused filter settles cleanly back down');
});
