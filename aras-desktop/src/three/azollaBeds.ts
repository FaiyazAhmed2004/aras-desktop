import * as THREE from 'three';

/** Three independently addressable shallow beds; dimensions are visual proportions,
 * not surveyed hardware measurements. The space below the rack is for the air pump. */
export function createAzollaBeds() {
  const rack = new THREE.Group();
  rack.name = 'Azolla growing rack';
  const steel = new THREE.MeshStandardMaterial({ color: '#405560', roughness: 0.55 });
  const trayMaterial = new THREE.MeshStandardMaterial({ color: '#bacbd0', roughness: 0.4 });
  const waterMaterial = new THREE.MeshStandardMaterial({ color: '#479eaa', roughness: 0.25 });
  const cleanBedWaterColor = new THREE.Color('#479eaa');
  const murkyBedWaterColor = new THREE.Color('#6b4822');
  function setWaterMurkiness(blend: number) {
    const t = THREE.MathUtils.clamp(blend, 0, 1);
    waterMaterial.color.copy(cleanBedWaterColor).lerp(murkyBedWaterColor, t);
  }
  const leafMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#2c7818',
    emissiveIntensity: 0,
    roughness: 0.85,
  });
  const leafGeometry = new THREE.SphereGeometry(1, 8, 6);
  const nitrogenIonMaterial = new THREE.MeshStandardMaterial({
    color: '#19cf3e',
    emissive: '#0c7c22',
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const phosphorusIonMaterial = new THREE.MeshStandardMaterial({
    color: '#bf26db',
    emissive: '#75108a',
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const nitrogenGeometry = new THREE.OctahedronGeometry(0.068, 0);
  const phosphorusGeometry = new THREE.SphereGeometry(0.06, 10, 8);
  const width = 4.2;
  const depth = 2.25;
  function box(parent: THREE.Object3D, name: string, size: [number, number, number],
    position: [number, number, number], material: THREE.Material) {
    const object = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    object.name = name;
    object.position.set(...position);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  for (const x of [-2.22, 2.22]) {
    for (const z of [-1.24, 1.24]) {
      box(rack, 'Rack upright', [0.13, 7.35, 0.13], [x, 3.725, z], steel);
      box(rack, 'Foot plate', [0.35, 0.1, 0.35], [x, 0.05, z], steel);
    }
  }
  const beds = [3.8, 5.3, 6.8].map((height, index) => {
    const bed = new THREE.Group();
    bed.name = `Azolla bed ${index + 1} (bottom to top)`;
    bed.position.y = height;
    rack.add(bed);
    box(bed, 'Tray floor', [width, 0.09, depth], [0, 0, 0], trayMaterial);
    for (const z of [-depth / 2, depth / 2]) {
      box(bed, 'Long tray wall', [width + 0.12, 0.32, 0.08], [0, 0.16, z], trayMaterial);
      box(bed, 'Rolled rim', [width + 0.18, 0.055, 0.13], [0, 0.34, z], trayMaterial);
      box(bed, 'Shelf rail', [4.55, 0.14, 0.12], [0, -0.12, z], steel);
    }
    for (const x of [-width / 2, width / 2]) {
      box(bed, 'Short tray wall', [0.08, 0.32, depth], [x, 0.16, 0], trayMaterial);
      box(bed, 'Rolled end rim', [0.13, 0.055, depth + 0.18], [x, 0.34, 0], trayMaterial);
      box(bed, 'Shelf support', [0.12, 0.14, 2.55], [x, -0.12, 0], steel);
    }
    const water = box(bed, 'Shallow water', [width - 0.1, 0.015, depth - 0.1], [0, 0.22, 0], waterMaterial);
    water.castShadow = false;
    // Instanced rosettes keep a dense floating plant mat inexpensive to render.
    const plants = new THREE.InstancedMesh(leafGeometry, leafMaterial, 12 * 6 * 5);
    plants.name = 'Floating Azolla mat';
    plants.castShadow = true;
    plants.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const colors = ['#68a82f', '#8ac441', '#4e942f', '#a1ca46'];
    let instance = 0;
    for (let row = 0; row < 6; row++) {
      for (let column = 0; column < 12; column++) {
        const seed = column * 17 + row * 31 + index * 13;
        const x = -1.83 + column * 0.33 + Math.sin(seed) * 0.045;
        const z = -0.86 + row * 0.34 + Math.cos(seed) * 0.04;
        for (let leaf = 0; leaf < 5; leaf++) {
          const angle = leaf * Math.PI * 2 / 5 + seed;
          dummy.position.set(x + Math.cos(angle) * 0.075, 0.265 + (leaf % 2) * 0.012, z + Math.sin(angle) * 0.075);
          dummy.rotation.set(0, -angle, 0);
          dummy.scale.set(0.13, 0.035, 0.075);
          dummy.updateMatrix();
          plants.setMatrixAt(instance, dummy.matrix);
          plants.setColorAt(instance++, new THREE.Color(colors[(seed + leaf) % colors.length]));
        }
      }
    }
    bed.add(plants);

    // Tutorial-only nutrient ions illustrating Azolla absorbing dissolved N & P from tray water.
    const uptakeIons = Array.from({ length: 12 }, (_, ionIndex) => {
      const isNitrogen = ionIndex % 2 === 0;
      const ion = new THREE.Mesh(
        isNitrogen ? nitrogenGeometry : phosphorusGeometry,
        isNitrogen ? nitrogenIonMaterial : phosphorusIonMaterial,
      );
      ion.name = isNitrogen ? 'Azolla uptake ion (nitrogen)' : 'Azolla uptake ion (phosphorus)';
      ion.castShadow = false;
      ion.receiveShadow = false;
      ion.visible = false;
      bed.add(ion);
      const col = (ionIndex % 6) - 2.5;
      const lane = ionIndex < 6 ? -0.42 : 0.42;
      return {
        mesh: ion,
        isNitrogen,
        baseX: col * 0.56,
        startZ: lane + (lane > 0 ? 0.35 : -0.35),
        endZ: lane * 0.35,
        phaseOffset: ((ionIndex * 0.17 + index * 0.29) % 1 + 1) % 1,
      };
    });

    // Named attachment points only; water pipes and separate air hoses come later.
    const ports = new THREE.Group();
    ports.name = 'Future connections';
    bed.add(ports);
    for (const [name, x, z] of [
      ['Water inlet', width / 2, -0.65],
      ['Water outlet', -width / 2, 0.65],
      ['Air supply', 0, -depth / 2],
    ] as const) {
      const port = new THREE.Object3D();
      port.name = name;
      port.position.set(x, 0.2, z);
      ports.add(port);
    }
    return { bed, plants, water, ports, uptakeIons };
  });

  function updateTutorialVisuals(options: {
    elapsed: number;
    ionUptake: number;
    vitality: number;
  }) {
    const uptake = THREE.MathUtils.clamp(options.ionUptake, 0, 1);
    const vitality = THREE.MathUtils.clamp(options.vitality, 0, 1);
    const t = Math.max(0, options.elapsed);

    // Subtle vitality glow on the floating Azolla fronds during tutorial highlights.
    const pulse = 0.72 + 0.28 * Math.sin(t * 2.6);
    leafMaterial.emissiveIntensity = vitality * 0.34 * pulse;

    beds.forEach(({ plants, uptakeIons }, bedIndex) => {
      // Gentle buoyancy sway on the floating Azolla mat.
      plants.position.y = Math.sin(t * 1.5 + bedIndex * 1.1) * 0.01 * (0.35 + vitality * 0.85);

      const showIons = uptake > 0.02;
      for (let i = 0; i < uptakeIons.length; i++) {
        const ion = uptakeIons[i]!;
        ion.mesh.visible = showIons;
        if (!showIons) continue;

        const phase = THREE.MathUtils.euclideanModulo(t * 0.42 + ion.phaseOffset, 1);
        const x = ion.baseX + Math.sin(phase * Math.PI * 2 + i) * 0.14;
        const z = THREE.MathUtils.lerp(ion.startZ, ion.endZ, phase);

        // Rise gently from shallow water (0.23) into the floating Azolla fronds (0.36) as absorbed.
        let y = 0.24 + phase * 0.06;
        let scaleFactor = 1;
        if (phase < 0.18) {
          scaleFactor = phase / 0.18;
        } else if (phase > 0.7) {
          const absorb = (phase - 0.7) / 0.3;
          y = 0.28 + absorb * 0.11;
          scaleFactor = Math.max(0.001, 1 - absorb);
        }

        ion.mesh.position.set(x, y, z);
        ion.mesh.scale.setScalar(Math.max(0.001, scaleFactor * uptake));
        ion.mesh.rotation.set(t * 1.6 + i, t * 1.2, i * 0.5);
      }
    });
  }

  return { rack, beds, setWaterMurkiness, updateTutorialVisuals };
}
