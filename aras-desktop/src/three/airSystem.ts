import * as THREE from 'three';

/** Independent aeration circuit. This pump supplies air, never circulation water. */
export function createAirSystem(tank: THREE.Group, rack: THREE.Group, beds: { bed: THREE.Group }[]) {
  const group = new THREE.Group();
  group.name = 'Air pump and independent aeration hoses';
  const hosesGroup = new THREE.Group();
  hosesGroup.name = 'Independent aeration hoses and diffusers';
  group.add(hosesGroup);

  tank.updateWorldMatrix(true, true);
  rack.updateWorldMatrix(true, true);
  const world = (object: THREE.Object3D, x: number, y: number, z: number) =>
    object.localToWorld(new THREE.Vector3(x, y, z));

  const graphite = new THREE.MeshStandardMaterial({ color: '#34434e', roughness: 0.55 });
  const silver = new THREE.MeshStandardMaterial({ color: '#8fa5b0', roughness: 0.4 });
  const hoseMaterial = new THREE.MeshStandardMaterial({ color: '#dc9a40', roughness: 0.65 });
  const diffuserMaterial = new THREE.MeshStandardMaterial({ color: '#617078', roughness: 1 });
  const bubbleMaterial = new THREE.MeshBasicMaterial({
    color: '#e5fbff',
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const bubbleGeometry = new THREE.SphereGeometry(0.035, 8, 6);

  function mesh(
    parent: THREE.Object3D,
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: THREE.Vector3,
  ) {
    const part = new THREE.Mesh(geometry, material);
    part.name = name;
    part.position.copy(position);
    part.castShadow = true;
    part.receiveShadow = true;
    parent.add(part);
    return part;
  }

  const pump = new THREE.Group();
  pump.name = 'Air pump underneath the beds';
  pump.position.copy(world(rack, 0, 0, 0));
  group.add(pump);

  mesh(pump, 'Rubber base', new THREE.BoxGeometry(1.1, 0.12, 0.75), graphite, new THREE.Vector3(0, 0.1, 0));
  const body = mesh(
    pump,
    'Rounded pump housing',
    new THREE.SphereGeometry(1, 24, 16),
    silver,
    new THREE.Vector3(0, 0.38, 0),
  );
  body.scale.set(0.62, 0.35, 0.43);
  mesh(pump, 'Top cover', new THREE.BoxGeometry(0.65, 0.07, 0.42), graphite, new THREE.Vector3(0, 0.68, 0));
  for (let i = 0; i < 5; i++) {
    mesh(
      pump,
      'Vent',
      new THREE.BoxGeometry(0.025, 0.13, 0.025),
      graphite,
      new THREE.Vector3(-0.2 + i * 0.1, 0.4, 0.4),
    );
  }

  const normalIndicatorColor = new THREE.Color('#89df75');
  const normalIndicatorEmissive = new THREE.Color('#358524');
  const faultIndicatorColor = new THREE.Color('#f06438');
  const faultIndicatorEmissive = new THREE.Color('#b82a0b');
  const indicator = new THREE.MeshStandardMaterial({
    color: normalIndicatorColor.clone(),
    emissive: normalIndicatorEmissive.clone(),
    emissiveIntensity: 0.4,
  });
  mesh(
    pump,
    'Illustrative running indicator',
    new THREE.SphereGeometry(0.045, 12, 8),
    indicator,
    new THREE.Vector3(0.38, 0.47, 0.3),
  );

  const outletXs = [-0.36, -0.12, 0.12, 0.36];
  const outlets = outletXs.map(x => {
    const outlet = mesh(
      pump,
      'Air outlet',
      new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10),
      hoseMaterial,
      new THREE.Vector3(x, 0.32, -0.43),
    );
    outlet.rotation.x = Math.PI / 2;
    return pump.position.clone().add(new THREE.Vector3(x, 0.32, -0.51));
  });

  // Tutorial-only airflow visuals attached directly to `pump` so they travel with it when isolated.
  const intakeWispGeometry = new THREE.CylinderGeometry(0.011, 0.016, 0.16, 8);
  intakeWispGeometry.rotateX(Math.PI / 2);
  const intakeWispMaterial = new THREE.MeshBasicMaterial({
    color: '#2eb5d8',
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const intakeWisps = Array.from({ length: 10 }, (_, i) => {
    const wisp = new THREE.Mesh(intakeWispGeometry, intakeWispMaterial);
    wisp.name = `Air pump intake flow ${i + 1}`;
    wisp.castShadow = false;
    wisp.receiveShadow = false;
    wisp.visible = false;
    pump.add(wisp);
    const lane = i % 5;
    return {
      mesh: wisp,
      x: -0.2 + lane * 0.1,
      y: 0.36 + (i >= 5 ? 0.08 : 0),
      phaseOffset: ((i * 0.21) % 1 + 1) % 1,
    };
  });

  const puffGeometry = new THREE.SphereGeometry(0.042, 10, 8);
  const puffMaterial = new THREE.MeshBasicMaterial({
    color: '#46cae8',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const outletPuffs: { mesh: THREE.Mesh; x: number; phaseOffset: number; index: number }[] = [];
  outletXs.forEach((x, outletIndex) => {
    for (let j = 0; j < 6; j++) {
      const puff = new THREE.Mesh(puffGeometry, puffMaterial);
      puff.name = `Air pump outlet stream ${outletIndex + 1}-${j + 1}`;
      puff.castShadow = false;
      puff.receiveShadow = false;
      puff.visible = false;
      pump.add(puff);
      outletPuffs.push({
        mesh: puff,
        x,
        phaseOffset: (j / 6 + outletIndex * 0.13) % 1,
        index: outletIndex * 6 + j,
      });
    }
  });

  function hose(name: string, points: THREE.Vector3[]) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1]!, points[i]!));
    mesh(
      hosesGroup,
      name,
      new THREE.TubeGeometry(path, points.length * 24, 0.033, 8, false),
      hoseMaterial,
      new THREE.Vector3(),
    );
    for (const point of points.slice(1, -1)) {
      mesh(hosesGroup, 'Air hose elbow', new THREE.SphereGeometry(0.036, 8, 6), hoseMaterial, point);
    }
  }

  const emitters: { origin: THREE.Vector3; surface: number; bubbles: THREE.Mesh[] }[] = [];
  function diffuser(name: string, origin: THREE.Vector3, surface: number) {
    mesh(hosesGroup, name, new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12), diffuserMaterial, origin);
    const bubbles = Array.from({ length: surface - origin.y > 1 ? 20 : 8 }, () => {
      const bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
      hosesGroup.add(bubble);
      return bubble;
    });
    emitters.push({ origin: origin.clone().add(new THREE.Vector3(0, 0.045, 0)), surface, bubbles });
  }

  const tankStone = world(tank, -1.8, 0.43, 0.5);
  const tankRim = world(tank, -1.8, 3.6, 0.5);
  hose('Air only: pump → fish tank', [
    outlets[0]!,
    world(rack, 0, 0.2, -1.6),
    new THREE.Vector3(tank.position.x + 3.3, 0.2, tankStone.z),
    new THREE.Vector3(tank.position.x + 3.3, 3.6, tankStone.z),
    tankRim,
    tankStone,
  ]);
  diffuser('Fish tank air stone', tankStone, world(tank, 0, 3, 0).y);

  beds.forEach(({ bed }, i) => {
    const stone = world(bed, 1.5, 0.1, 0.35);
    const overRim = world(bed, 1.5, 0.48, 0.35);
    const riser = world(rack, 2.4 + i * 0.12, 0.25, 1.45 + i * 0.1);
    hose(`Air only: pump → bed ${i + 1}`, [
      outlets[i + 1]!,
      riser,
      new THREE.Vector3(riser.x, overRim.y, riser.z),
      overRim,
      stone,
    ]);
    diffuser(`Bed ${i + 1} air stone`, stone, world(bed, 0, 0.22, 0).y);
  });

  function update(time: number, aerationStrength = 1) {
    const strength = THREE.MathUtils.clamp(aerationStrength, 0, 1);
    const showBubbles = strength > 0.04;
    bubbleMaterial.opacity = 0.75 * strength;

    emitters.forEach(({ origin, surface, bubbles }, index) => {
      const height = surface - origin.y;
      bubbles.forEach((bubble, i) => {
        bubble.visible = showBubbles;
        if (!showBubbles) return;
        const phase = THREE.MathUtils.euclideanModulo((time * 0.5) / height + i / bubbles.length, 1);
        bubble.position.set(
          origin.x + Math.sin(i * 2.4 + time) * 0.055,
          origin.y + phase * height,
          origin.z + Math.cos(i * 2.4 + index) * 0.055,
        );
        bubble.scale.setScalar((height < 1 ? 0.5 : 0.7 + phase * 0.5) * (0.4 + 0.6 * strength));
      });
    });
  }

  function updateTutorialVisuals(options: {
    elapsed: number;
    airFlow: number;
    faultWarning: number;
  }) {
    const t = Math.max(0, options.elapsed);
    const flow = THREE.MathUtils.clamp(options.airFlow, 0, 1);
    const fault = THREE.MathUtils.clamp(options.faultWarning, 0, 1);

    // Subtle compressor breathing vibration when pumping air during inspection.
    const hum = flow > 0.02 ? Math.sin(t * 28) * 0.014 * flow : 0;
    body.scale.set(0.62 + hum, 0.35 - hum * 0.6, 0.43 + hum * 0.5);

    // Indicator light transitions from healthy green to pulsing amber-red on fault demonstration.
    indicator.color.copy(normalIndicatorColor).lerp(faultIndicatorColor, fault);
    indicator.emissive.copy(normalIndicatorEmissive).lerp(faultIndicatorEmissive, fault);
    const faultPulse = 0.55 + 0.45 * Math.sin(t * 7);
    indicator.emissiveIntensity = THREE.MathUtils.lerp(0.4 + flow * 0.35, 1.05 * faultPulse, fault);

    const showFlow = flow > 0.03;
    intakeWispMaterial.opacity = 0.68 * flow;
    puffMaterial.opacity = 0.75 * flow;

    for (const wisp of intakeWisps) {
      wisp.mesh.visible = showFlow;
      if (!showFlow) continue;
      // Air streaks pull inward from z = +1.05 into the front intake vents at z = +0.43.
      const phase = THREE.MathUtils.euclideanModulo(t * 1.15 + wisp.phaseOffset, 1);
      const z = THREE.MathUtils.lerp(1.05, 0.43, phase);
      const fade = Math.sin(phase * Math.PI);
      wisp.mesh.position.set(wisp.x, wisp.y, z);
      wisp.mesh.scale.set(1, 1, Math.max(0.001, fade * flow));
    }

    for (const puff of outletPuffs) {
      puff.mesh.visible = showFlow;
      if (!showFlow) continue;
      // Air puffs shoot outward from the 4 rear nozzles (z = -0.52) to z = -1.48.
      const phase = THREE.MathUtils.euclideanModulo(t * 1.25 + puff.phaseOffset, 1);
      const z = THREE.MathUtils.lerp(-0.52, -1.48, phase);
      const wobbleX = Math.sin(phase * Math.PI * 3 + puff.index) * 0.035 * phase;
      const riseY = phase * 0.14;
      const radiusScale = Math.max(0.001, (0.55 + phase * 0.9) * (1 - phase * 0.45) * flow);
      puff.mesh.position.set(puff.x + wobbleX, 0.32 + riseY, z);
      puff.mesh.scale.setScalar(radiusScale);
    }
  }

  update(0);
  return { group, pump, hosesGroup, update, updateTutorialVisuals };
}
