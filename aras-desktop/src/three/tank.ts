import * as THREE from 'three';

const material = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });

function mesh(geometry: THREE.BufferGeometry, surface: THREE.Material, parent: THREE.Object3D,
  position: [number, number, number] = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

export function createTank() {
  const tank = new THREE.Group();
  tank.name = 'Circular fish tank';
  const metal = material('#afc5cc', 0.35);
  const dark = material('#365663');
  const sand = material('#c8bc8c');
  const radius = 3;
  mesh(new THREE.CylinderGeometry(radius, radius, 0.18, 96), dark, tank, [0, 0.12, 0]);
  mesh(new THREE.CylinderGeometry(2.89, 2.89, 0.12, 96), sand, tank, [0, 0.26, 0]);
  for (const height of [0.3, 3.4]) {
    const rim = mesh(new THREE.TorusGeometry(radius, 0.105, 12, 96), metal, tank, [0, height, 0]);
    rim.rotation.x = Math.PI / 2;
  }
  const glass = mesh(new THREE.CylinderGeometry(radius, radius, 3.05, 96, 1, true),
    new THREE.MeshPhysicalMaterial({ color: '#a5e8ee', transparent: true, opacity: 0.12,
      roughness: 0.12, metalness: 0.05, side: THREE.DoubleSide, depthWrite: false }), tank, [0, 1.85, 0]);
  glass.name = 'Transparent tank wall';
  glass.castShadow = false;
  glass.renderOrder = 4;
  const water = new THREE.Group();
  water.name = 'Water';
  tank.add(water);
  const waterSideMaterial = new THREE.MeshBasicMaterial({ color: '#24b8d5', transparent: true, opacity: 0.09,
    side: THREE.DoubleSide, depthWrite: false });
  const waterSide = mesh(new THREE.CylinderGeometry(2.96, 2.96, 2.65, 96, 1, true),
    waterSideMaterial, water, [0, 1.67, 0]);
  waterSide.renderOrder = 2;
  const surfaceMaterial = new THREE.MeshStandardMaterial({ color: '#5bd7e6', transparent: true, opacity: 0.2,
    roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const surface = mesh(new THREE.CircleGeometry(2.96, 96),
    surfaceMaterial, water, [0, 3, 0]);
  surface.rotation.x = -Math.PI / 2;
  surface.castShadow = false;
  surface.renderOrder = 3;

  const cleanSideColor = new THREE.Color('#24b8d5');
  const murkySideColor = new THREE.Color('#6b451c');
  const cleanSurfaceColor = new THREE.Color('#5bd7e6');
  const murkySurfaceColor = new THREE.Color('#7a5328');

  function setWaterMurkiness(blend: number) {
    const t = THREE.MathUtils.clamp(blend, 0, 1);
    waterSideMaterial.color.copy(cleanSideColor).lerp(murkySideColor, t);
    waterSideMaterial.opacity = THREE.MathUtils.lerp(0.09, 0.36, t);
    surfaceMaterial.color.copy(cleanSurfaceColor).lerp(murkySurfaceColor, t);
    surfaceMaterial.opacity = THREE.MathUtils.lerp(0.2, 0.54, t);
  }

  const grid = new THREE.Group();
  grid.name = 'Removable protective grid';
  tank.add(grid);
  for (let offset = -2.5; offset <= 2.5; offset += 0.5) {
    const length = 2 * Math.sqrt(radius * radius - offset * offset);
    mesh(new THREE.CylinderGeometry(0.022, 0.022, length, 6), dark, grid, [offset, 3.42, 0]).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.022, 0.022, length, 6), dark, grid, [0, 3.43, offset]).rotation.z = Math.PI / 2;
  }
  const stone = material('#889c8a');
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.399;
    const rock = mesh(new THREE.IcosahedronGeometry(0.2 + (i % 3) * 0.06, 1), stone, tank,
      [Math.cos(angle) * 2.35, 0.4, Math.sin(angle) * 2.35]);
    rock.scale.set(1.2, 0.6, 0.9);
  }
  const leaves = material('#488d65');
  for (let i = 0; i < 7; i++) {
    const angle = i * 0.7;
    for (let j = 0; j < 3; j++) {
      const leaf = mesh(new THREE.SphereGeometry(1, 10, 8), leaves, tank,
        [Math.cos(angle) * 2.5, 0.65 + j * 0.08, Math.sin(angle) * 2.5]);
      leaf.scale.set(0.09, 0.4 + j * 0.1, 0.14);
      leaf.rotation.z = (j - 1) * 0.45;
    }
  }
  return { tank, grid, surface, setWaterMurkiness };
}

function createTilapiaBodyGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 32, 20);
  const pos = geometry.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i); // -1 (tail) .. +1 (snout)
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const tailTaperY = 0.34 + 0.66 * THREE.MathUtils.smoothstep(vx, -1.0, 0.12);
    const snoutTaperY = 1 - 0.14 * THREE.MathUtils.smoothstep(vx, 0.55, 1.0);
    const tailTaperZ = 0.28 + 0.72 * THREE.MathUtils.smoothstep(vx, -1.0, 0.1);
    const snoutTaperZ = 1 - 0.2 * THREE.MathUtils.smoothstep(vx, 0.45, 1.0);

    // Tilapia silhouette: arched upper back, fuller chest/belly, tapered tail peduncle.
    const dorsalArch = Math.max(0, 1 - Math.pow((vx - 0.12) / 0.78, 2)) * 0.045;
    const x = vx * 0.58;
    const y = vy * 0.31 * tailTaperY * snoutTaperY + (vy > 0 ? dorsalArch * vy : -dorsalArch * 0.35 * -vy);
    const z = vz * 0.195 * tailTaperZ * snoutTaperZ;
    pos.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Pure-JS 128x64 RGBA scale-shimmer gradient texture (Node-safe, zero DOM dependency):
 * rich coral-red dorsal ridge, delicate iridescent scale arcs on flanks, warm pearlescent belly.
 */
function createFishSkinTexture(baseHex: string): THREE.DataTexture {
  const width = 128;
  const height = 64;
  const data = new Uint8Array(width * height * 4);
  const base = new THREE.Color(baseHex);
  const dorsal = base.clone().multiplyScalar(0.76);
  const belly = new THREE.Color('#ffe9d6');
  const shimmer = new THREE.Color('#ffd3a8');
  const tmp = new THREE.Color();

  for (let y = 0; y < height; y++) {
    // SphereGeometry v: 0 = bottom belly, 0.5 = mid-flank, 1 = top dorsal ridge.
    const v = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / width;

      if (v < 0.42) {
        tmp.copy(belly).lerp(base, THREE.MathUtils.smoothstep(v, 0.08, 0.42));
      } else {
        tmp.copy(base).lerp(dorsal, THREE.MathUtils.smoothstep(v, 0.56, 0.96));
      }

      // Subtle overlapping fish-scale shimmer crescents across mid-flanks.
      const flankWeight = Math.max(0, 1 - Math.abs(v - 0.52) / 0.34);
      if (flankWeight > 0) {
        const scaleCols = 22;
        const scaleRows = 11;
        const row = Math.floor(v * scaleRows);
        const cellU = ((u * scaleCols + (row % 2) * 0.5) % 1 + 1) % 1 - 0.5;
        const cellV = (v * scaleRows) % 1 - 0.5;
        const arcDist = Math.hypot(cellU, cellV * 1.15);
        const rim = Math.exp(-Math.pow((arcDist - 0.42) / 0.09, 2)) * (cellU < 0.25 ? 1 : 0.35);
        tmp.lerp(shimmer, rim * 0.22 * flankWeight);
      }

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(THREE.MathUtils.clamp(tmp.r, 0, 1) * 255);
      data[idx + 1] = Math.round(THREE.MathUtils.clamp(tmp.g, 0, 1) * 255);
      data[idx + 2] = Math.round(THREE.MathUtils.clamp(tmp.b, 0, 1) * 255);
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createFish(color: string) {
  const fish = new THREE.Group();
  fish.name = 'Red tilapia';

  const skinTexture = createFishSkinTexture(color);
  const skin = new THREE.MeshPhysicalMaterial({
    map: skinTexture,
    roughness: 0.32,
    metalness: 0.04,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const finMaterial = new THREE.MeshPhysicalMaterial({
    color: '#e66058',
    roughness: 0.42,
    clearcoat: 0.35,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const lipMaterial = new THREE.MeshStandardMaterial({ color: '#d85852', roughness: 0.45 });
  const gillMaterial = new THREE.MeshStandardMaterial({ color: '#c44d46', roughness: 0.55 });
  const irisMaterial = new THREE.MeshStandardMaterial({ color: '#ffd37a', roughness: 0.28 });
  const pupilMaterial = new THREE.MeshPhysicalMaterial({ color: '#14232b', roughness: 0.08, clearcoat: 1.0 });
  const catchlightMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const body = mesh(createTilapiaBodyGeometry(), skin, fish);
  body.name = 'Sculpted tilapia body';

  function sculptedFin(shape: THREE.Shape, depth: number, parent: THREE.Object3D, name: string) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.45,
      bevelSize: depth * 0.45,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geometry.translate(0, 0, -depth / 2);
    const finMesh = mesh(geometry, finMaterial, parent);
    finMesh.name = name;
    return finMesh;
  }

  // Softly rounded-fan Red Tilapia caudal (tail) fin pivoting at the tapered peduncle.
  const tail = new THREE.Group();
  tail.name = 'Tail fin group';
  tail.position.x = -0.49;
  fish.add(tail);
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.04, 0.07);
  tailShape.quadraticCurveTo(-0.18, 0.24, -0.39, 0.31);
  tailShape.quadraticCurveTo(-0.44, 0.14, -0.35, 0);
  tailShape.quadraticCurveTo(-0.44, -0.14, -0.39, -0.31);
  tailShape.quadraticCurveTo(-0.18, -0.24, 0.04, -0.07);
  tailShape.closePath();
  sculptedFin(tailShape, 0.012, tail, 'Caudal fin');

  // Continuous scalloped tilapia dorsal fin sweeping gracefully along the back.
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0.24, 0.21);
  dorsalShape.quadraticCurveTo(0.08, 0.41, -0.04, 0.42);
  dorsalShape.quadraticCurveTo(-0.18, 0.44, -0.32, 0.39);
  dorsalShape.quadraticCurveTo(-0.41, 0.32, -0.39, 0.15);
  dorsalShape.quadraticCurveTo(-0.08, 0.22, 0.24, 0.21);
  dorsalShape.closePath();
  sculptedFin(dorsalShape, 0.012, fish, 'Dorsal fin');

  // Curved ventral anal fin beneath the rear body.
  const analShape = new THREE.Shape();
  analShape.moveTo(0.04, -0.25);
  analShape.quadraticCurveTo(-0.14, -0.4, -0.32, -0.34);
  analShape.quadraticCurveTo(-0.37, -0.23, -0.3, -0.15);
  analShape.quadraticCurveTo(-0.12, -0.22, 0.04, -0.25);
  analShape.closePath();
  sculptedFin(analShape, 0.011, fish, 'Anal fin');

  // Curved teardrop pectoral paddle shape.
  const pectoralShape = new THREE.Shape();
  pectoralShape.moveTo(0.05, 0.02);
  pectoralShape.quadraticCurveTo(-0.08, 0.07, -0.23, -0.02);
  pectoralShape.quadraticCurveTo(-0.27, -0.16, -0.14, -0.22);
  pectoralShape.quadraticCurveTo(-0.01, -0.15, 0.05, 0.02);
  pectoralShape.closePath();

  const pelvicShape = new THREE.Shape();
  pelvicShape.moveTo(0.04, 0);
  pelvicShape.quadraticCurveTo(-0.06, -0.16, -0.17, -0.15);
  pelvicShape.quadraticCurveTo(-0.12, -0.03, 0.04, 0);
  pelvicShape.closePath();

  const pectorals: { fin: THREE.Mesh; side: -1 | 1 }[] = [];
  for (const side of [-1, 1] as const) {
    // Glossy eye with warm golden iris, deep pupil, and crisp catchlight dot.
    const iris = mesh(new THREE.SphereGeometry(0.078, 16, 12), irisMaterial, fish, [0.35, 0.085, side * 0.145]);
    iris.scale.set(1, 1, 0.42);
    const pupil = mesh(new THREE.SphereGeometry(0.048, 14, 10), pupilMaterial, fish, [0.365, 0.088, side * 0.168]);
    pupil.scale.set(1, 1, 0.55);
    const catchlight = mesh(
      new THREE.SphereGeometry(0.017, 8, 6),
      catchlightMaterial,
      fish,
      [0.39, 0.112, side * 0.186],
    );
    catchlight.castShadow = false;

    // Subtle curved gill cover (operculum) behind the eye.
    const gill = mesh(
      new THREE.TorusGeometry(0.135, 0.01, 6, 16, Math.PI * 0.78),
      gillMaterial,
      fish,
      [0.24, -0.01, side * 0.158],
    );
    gill.rotation.set(0, side * 0.28, Math.PI * 0.62);
    gill.castShadow = false;

    // Sculpted paddle pectoral fin positioned behind the gill plate.
    const pectoral = sculptedFin(pectoralShape, 0.009, fish, 'Pectoral fin');
    pectoral.position.set(0.13, -0.045, side * 0.175);
    pectoral.rotation.x = side * 0.65;
    pectorals.push({ fin: pectoral, side });

    // Paired ventral pelvic fins under the chest.
    const pelvic = sculptedFin(pelvicShape, 0.008, fish, 'Pelvic fin');
    pelvic.position.set(0.16, -0.22, side * 0.06);
    pelvic.rotation.x = side * 0.45;
  }

  const mouth = new THREE.Group();
  mouth.name = 'Fish mouth';
  mouth.position.set(0.57, -0.025, 0);
  mouth.rotation.y = Math.PI / 2;
  fish.add(mouth);
  mesh(new THREE.TorusGeometry(0.048, 0.014, 8, 16), lipMaterial, mouth);
  const mouthCavity = mesh(
    new THREE.CircleGeometry(0.04, 12),
    new THREE.MeshBasicMaterial({ color: '#3b1518', side: THREE.DoubleSide }),
    mouth,
    [0, 0, -0.002],
  );
  mouthCavity.castShadow = false;
  mouthCavity.visible = false;
  return { fish, tail, mouth, mouthCavity, pectorals };
}
