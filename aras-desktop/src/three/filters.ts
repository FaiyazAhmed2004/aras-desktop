import * as THREE from 'three';

export type FilterStageId =
  | 'pre-filter'
  | 'biomass-1'
  | 'biomass-2'
  | 'ph-filter'
  | 'return-filter';

export interface FilterStageInfo {
  index: number;
  id: FilterStageId;
  name: string;
  symbolLabel: string;
  accentColor: string;
}

export const FILTER_STAGES: readonly FilterStageInfo[] = [
  { index: 0, id: 'pre-filter', name: 'Pre-Filter', symbolLabel: 'Sieve catching coarse debris', accentColor: '#c79558' },
  { index: 1, id: 'biomass-1', name: '1st Biomass Filter', symbolLabel: 'Single biomass leaf', accentColor: '#66b578' },
  { index: 2, id: 'biomass-2', name: '2nd Biomass Filter', symbolLabel: 'Twin biological leaves', accentColor: '#3fb09c' },
  { index: 3, id: 'ph-filter', name: 'pH Filter', symbolLabel: 'pH balance scale', accentColor: '#5c8ee0' },
  { index: 4, id: 'return-filter', name: 'Return Filter', symbolLabel: 'Clean sparkling water drop', accentColor: '#3cc0de' },
];

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

/**
 * Pure-JS 128x128 RGBA pictogram renderer (zero DOM dependency, Node-test safe)
 * for high-contrast side badges mounted flush on each cylindrical filter barrel.
 */
function createFilterSymbolTexture(stage: FilterStageInfo): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const accent = hexToRgb(stage.accentColor);
  const dark: Rgb = [32, 54, 64];
  const white: Rgb = [248, 252, 253];
  const brown: Rgb = [110, 68, 30];

  function blendPixel(x: number, y: number, rgb: Rgb, alpha: number) {
    if (x < 0 || x >= size || y < 0 || y >= size || alpha <= 0) return;
    // Flip Y so y=0 is top when drawing icons, matching DataTexture flipY=false (row 0 = bottom).
    const dy = size - 1 - y;
    const idx = (dy * size + x) * 4;
    const a = THREE.MathUtils.clamp(alpha, 0, 1);
    const prevA = data[idx + 3]! / 255;
    const outA = a + prevA * (1 - a);
    if (outA <= 0) return;
    data[idx] = Math.round((rgb[0] * a + data[idx]! * prevA * (1 - a)) / outA);
    data[idx + 1] = Math.round((rgb[1] * a + data[idx + 1]! * prevA * (1 - a)) / outA);
    data[idx + 2] = Math.round((rgb[2] * a + data[idx + 2]! * prevA * (1 - a)) / outA);
    data[idx + 3] = Math.round(outA * 255);
  }

  function fillCircle(cx: number, cy: number, r: number, rgb: Rgb, alpha = 1) {
    const minX = Math.max(0, Math.floor(cx - r - 2));
    const maxX = Math.min(size - 1, Math.ceil(cx + r + 2));
    const minY = Math.max(0, Math.floor(cy - r - 2));
    const maxY = Math.min(size - 1, Math.ceil(cy + r + 2));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d = Math.hypot(x - cx, y - cy);
        const cov = THREE.MathUtils.clamp(r + 0.75 - d, 0, 1);
        if (cov > 0) blendPixel(x, y, rgb, cov * alpha);
      }
    }
  }

  function strokeRing(cx: number, cy: number, r: number, thickness: number, rgb: Rgb, alpha = 1) {
    const half = thickness / 2;
    const minX = Math.max(0, Math.floor(cx - r - half - 2));
    const maxX = Math.min(size - 1, Math.ceil(cx + r + half + 2));
    const minY = Math.max(0, Math.floor(cy - r - half - 2));
    const maxY = Math.min(size - 1, Math.ceil(cy + r + half + 2));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d = Math.abs(Math.hypot(x - cx, y - cy) - r);
        const cov = THREE.MathUtils.clamp(half + 0.75 - d, 0, 1);
        if (cov > 0) blendPixel(x, y, rgb, cov * alpha);
      }
    }
  }

  function drawLine(x1: number, y1: number, x2: number, y2: number, width: number, rgb: Rgb, alpha = 1) {
    const half = width / 2;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - half - 2));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(x1, x2) + half + 2));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - half - 2));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(y1, y2) + half + 2));
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = Math.max(1e-6, vx * vx + vy * vy);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = THREE.MathUtils.clamp(((x - x1) * vx + (y - y1) * vy) / lenSq, 0, 1);
        const px = x1 + vx * t;
        const py = y1 + vy * t;
        const d = Math.hypot(x - px, y - py);
        const cov = THREE.MathUtils.clamp(half + 0.75 - d, 0, 1);
        if (cov > 0) blendPixel(x, y, rgb, cov * alpha);
      }
    }
  }

  function fillLeaf(cx: number, cy: number, rx: number, ry: number, angleRad: number, rgb: Rgb) {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const bound = Math.max(rx, ry) + 4;
    for (let y = Math.max(0, Math.floor(cy - bound)); y <= Math.min(size - 1, Math.ceil(cy + bound)); y++) {
      for (let x = Math.max(0, Math.floor(cx - bound)); x <= Math.min(size - 1, Math.ceil(cx + bound)); x++) {
        const dx = x - cx;
        const dy = y - cy;
        const lx = (dx * cos + dy * sin) / rx;
        const ly = (-dx * sin + dy * cos) / ry;
        // Pointed almond/leaf silhouette
        const widthAtY = Math.max(0, Math.cos((ly * Math.PI) / 2));
        const inside = Math.abs(ly) <= 1 ? widthAtY - Math.abs(lx) : -1;
        const cov = THREE.MathUtils.clamp(inside * rx + 0.6, 0, 1);
        if (cov > 0) blendPixel(x, y, rgb, cov);
      }
    }
    // Center vein
    const tipX = cx + Math.sin(angleRad) * (ry * 0.75);
    const tipY = cy - Math.cos(angleRad) * (ry * 0.75);
    const stemX = cx - Math.sin(angleRad) * (ry * 0.95);
    const stemY = cy + Math.cos(angleRad) * (ry * 0.95);
    drawLine(stemX, stemY, tipX, tipY, 3.2, white, 0.9);
  }

  function fillDroplet(cx: number, cy: number, radius: number, rgb: Rgb) {
    const tipY = cy - radius * 1.55;
    for (let y = Math.max(0, Math.floor(tipY - 2)); y <= Math.min(size - 1, Math.ceil(cy + radius + 2)); y++) {
      for (let x = Math.max(0, Math.floor(cx - radius - 2)); x <= Math.min(size - 1, Math.ceil(cx + radius + 2)); x++) {
        let cov = 0;
        if (y >= cy) {
          cov = THREE.MathUtils.clamp(radius + 0.75 - Math.hypot(x - cx, y - cy), 0, 1);
        } else if (y >= tipY) {
          const frac = (y - tipY) / (cy - tipY);
          const halfW = radius * Math.pow(frac, 0.85);
          cov = THREE.MathUtils.clamp(halfW + 0.75 - Math.abs(x - cx), 0, 1);
        }
        if (cov > 0) blendPixel(x, y, rgb, cov);
      }
    }
  }

  // Crisp circular badge background with stage-accent border ring.
  fillCircle(64, 64, 57, accent, 1);
  fillCircle(64, 64, 50, white, 1);

  switch (stage.id) {
    case 'pre-filter': {
      // Bold sieve mesh bars catching large brown solids above & letting clear drops pass below.
      for (const y of [58, 70]) drawLine(30, y, 98, y, 5.5, dark);
      for (const x of [38, 51, 64, 77, 90]) drawLine(x, 54, x, 74, 4.5, dark);
      // Blocked coarse solids above screen
      fillCircle(45, 42, 9.5, brown);
      fillCircle(66, 38, 11, brown);
      fillCircle(84, 44, 8.5, brown);
      // Clean filtered drops below screen
      fillDroplet(48, 93, 6.5, [48, 175, 212]);
      fillDroplet(80, 93, 6.5, [48, 175, 212]);
      break;
    }
    case 'biomass-1': {
      // Single bold biomass leaf + subtle "1" badge dot on upper right.
      fillLeaf(62, 66, 22, 32, 0.25, accent);
      drawLine(53, 95, 62, 66, 4.5, dark);
      // Clean numeral "1" marker at top-right
      fillCircle(91, 37, 13, dark);
      drawLine(91, 30, 91, 44, 3.6, white);
      drawLine(87, 33, 91, 30, 3.2, white);
      break;
    }
    case 'biomass-2': {
      // Twin biological leaves + friendly bio-cluster dots + numeral "2" marker.
      fillLeaf(48, 69, 17, 25, -0.45, accent);
      fillLeaf(74, 67, 17, 26, 0.42, accent);
      drawLine(61, 96, 61, 74, 4.5, dark);
      // Clean numeral "2" marker at top-right
      fillCircle(91, 37, 13, dark);
      drawLine(86, 32, 95, 32, 3.2, white);
      drawLine(95, 32, 95, 37, 3.2, white);
      drawLine(86, 37, 95, 37, 3.2, white);
      drawLine(86, 37, 86, 43, 3.2, white);
      drawLine(86, 43, 95, 43, 3.2, white);
      break;
    }
    case 'ph-filter': {
      // Bold "pH" letters above a balanced scale beam.
      // Letter "p"
      drawLine(36, 40, 36, 68, 5.5, dark);
      strokeRing(45, 48, 8.5, 5.2, dark);
      // Letter "H"
      drawLine(68, 34, 68, 62, 5.5, dark);
      drawLine(88, 34, 88, 62, 5.5, dark);
      drawLine(68, 48, 88, 48, 5.5, dark);
      // Balanced pH scale underneath
      drawLine(34, 80, 94, 80, 5.5, accent);
      drawLine(64, 80, 54, 96, 5.0, accent);
      drawLine(64, 80, 74, 96, 5.0, accent);
      drawLine(50, 96, 78, 96, 5.0, accent);
      fillCircle(36, 80, 5, dark);
      fillCircle(92, 80, 5, dark);
      break;
    }
    case 'return-filter': {
      // Large crystal-clean water droplet with bright sparkle star.
      fillDroplet(62, 74, 24, accent);
      fillCircle(53, 72, 5.5, white, 0.9);
      // Crisp 4-point sparkle top-right
      drawLine(86, 36, 86, 54, 4.0, dark);
      drawLine(77, 45, 95, 45, 4.0, dark);
      fillCircle(86, 45, 4.5, accent);
      break;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Five-stage sequential exterior filter housings with permanent colour-coded stage bands
 * and symbolic side badges on both faces:
 * 1. Pre-Filter -> 2. 1st Biomass Filter -> 3. 2nd Biomass Filter -> 4. pH Filter -> 5. Return Filter.
 * Filter media internals remain omitted pending physical hardware inspection.
 */
export function createFilters() {
  const array = new THREE.Group();
  array.name = 'Five-stage filter array';
  const shell = new THREE.MeshStandardMaterial({ color: '#566574', roughness: 0.55 });
  const baseMaterial = new THREE.MeshStandardMaterial({ color: '#b2bec3', roughness: 0.8 });

  const warningTrimColor = new THREE.Color('#d67e22');
  const warningEmissiveColor = new THREE.Color('#9e4b08');

  function add(
    parent: THREE.Object3D,
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: [number, number, number],
  ) {
    const part = new THREE.Mesh(geometry, material);
    part.name = name;
    part.position.set(...position);
    part.castShadow = true;
    part.receiveShadow = true;
    parent.add(part);
    return part;
  }

  // Extended platform cleanly supports all 5 sequential cylindrical housings.
  add(array, 'Filter platform', new THREE.BoxGeometry(6.4, 0.2, 1.65), baseMaterial, [0, 0.35, 0]);
  for (const x of [-2.65, 2.65]) {
    add(array, 'Platform foot', new THREE.BoxGeometry(0.25, 0.3, 1.35), baseMaterial, [x, 0.15, 0]);
  }

  // Curved cylindrical badge panels wrapping flush on both +Z and -Z sides of each barrel.
  const badgeArc = 1.2;
  const frontBadgeGeometry = new THREE.CylinderGeometry(0.503, 0.498, 0.68, 24, 1, true, -badgeArc / 2, badgeArc);
  const backBadgeGeometry = new THREE.CylinderGeometry(0.503, 0.498, 0.68, 24, 1, true, Math.PI - badgeArc / 2, badgeArc);

  const trimMaterials: THREE.MeshStandardMaterial[] = [];
  const accentColors: THREE.Color[] = [];
  const currentLifts = FILTER_STAGES.map(() => 0);

  const housings = FILTER_STAGES.map((stage, index) => {
    const housing = new THREE.Group();
    housing.name = `Filter ${index + 1}: ${stage.name}`;
    housing.position.x = (index - 2) * 1.22;
    array.add(housing);

    const accent = new THREE.Color(stage.accentColor);
    const trim = new THREE.MeshStandardMaterial({ color: accent.clone(), roughness: 0.38 });
    trimMaterials.push(trim);
    accentColors.push(accent);

    add(housing, 'Opaque cylindrical shell', new THREE.CylinderGeometry(0.5, 0.47, 2.8, 40), shell, [0, 1.86, 0]);
    for (const y of [0.55, 3.16]) {
      add(housing, 'Reinforcing collar', new THREE.CylinderGeometry(0.53, 0.53, 0.12, 40), trim, [0, y, 0]);
    }
    add(housing, 'Closed lid', new THREE.CylinderGeometry(0.52, 0.52, 0.13, 40), shell, [0, 3.3, 0]);
    add(housing, 'Lid grip', new THREE.BoxGeometry(0.32, 0.1, 0.12), trim, [0, 3.41, 0]);

    // Mount symbolic identification badges flush on both open sides of the barrel.
    const symbolTexture = createFilterSymbolTexture(stage);
    const badgeMaterial = new THREE.MeshBasicMaterial({
      map: symbolTexture,
      transparent: true,
      alphaTest: 0.08,
    });
    const frontBadge = new THREE.Mesh(frontBadgeGeometry, badgeMaterial);
    frontBadge.name = `${stage.name} symbol badge (front)`;
    frontBadge.position.set(0, 1.86, 0);
    frontBadge.castShadow = false;
    housing.add(frontBadge);

    const backBadge = new THREE.Mesh(backBadgeGeometry, badgeMaterial);
    backBadge.name = `${stage.name} symbol badge (back)`;
    backBadge.position.set(0, 1.86, 0);
    backBadge.castShadow = false;
    housing.add(backBadge);

    for (const [name, x] of [['Water inlet', -0.52], ['Water outlet', 0.52]] as const) {
      const port = new THREE.Object3D();
      port.name = name;
      port.position.set(x, 2.7, 0);
      housing.add(port);
    }
    return housing;
  });

  let activeMaintenanceBlend = 0;
  let activeFocusIndex: number | null = null;

  function applyVisuals(time: number, delta = 0.016) {
    const t = Math.max(0, time);
    const maintenancePulse = 0.65 + 0.35 * Math.sin(t * 3.5);
    const focusPulse = 0.72 + 0.28 * Math.sin(t * 3.2);
    const liftRate = 1 - Math.exp(-Math.max(0, delta) * 6.5);

    housings.forEach((housing, index) => {
      const trim = trimMaterials[index]!;
      const accent = accentColors[index]!;
      const isFocused = activeFocusIndex === index;
      const targetLift = isFocused ? 0.24 : 0;
      currentLifts[index] = currentLifts[index]! + (targetLift - currentLifts[index]!) * liftRate;
      if (Math.abs(targetLift - currentLifts[index]!) < 0.002) currentLifts[index] = targetLift;
      housing.position.y = currentLifts[index]!;

      if (activeMaintenanceBlend > 0.01) {
        trim.color.copy(accent).lerp(warningTrimColor, activeMaintenanceBlend);
        trim.emissive.copy(warningEmissiveColor);
        trim.emissiveIntensity = activeMaintenanceBlend * 0.55 * maintenancePulse;
      } else if (isFocused) {
        trim.color.copy(accent);
        trim.emissive.copy(accent);
        trim.emissiveIntensity = 0.7 * focusPulse;
      } else {
        trim.color.copy(accent);
        trim.emissive.set('#000000');
        trim.emissiveIntensity = 0;
      }
    });
  }

  function setMaintenanceHighlight(blend: number, time = 0, delta = 0.016) {
    activeMaintenanceBlend = THREE.MathUtils.clamp(blend, 0, 1);
    applyVisuals(time, delta);
  }

  function setTutorialFocus(stageIndex: number | null, time = 0, delta = 0.016) {
    activeFocusIndex =
      stageIndex !== null && stageIndex >= 0 && stageIndex < housings.length ? stageIndex : null;
    applyVisuals(time, delta);
  }

  return {
    array,
    housings,
    stages: FILTER_STAGES,
    setMaintenanceHighlight,
    setTutorialFocus,
  };
}
