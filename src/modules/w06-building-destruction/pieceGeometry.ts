import * as THREE from 'three';
import {
  BUILD_GRID_HEIGHT,
  BUILD_GRID_SIZE,
  type BuildMaterial,
  type BuildPieceKind,
  type BuildPieceState,
} from '@contracts/index';
import {
  FLOOR_THICKNESS,
  FULL_EDIT_MASK,
  MATERIAL_SPECS,
  RAMP_THICKNESS,
  ROOF_APEX_HEIGHT,
  WALL_THICKNESS,
  isEditTileSolid,
} from './gridMath';

const proceduralTextureCache = new Map<BuildMaterial, THREE.CanvasTexture | null>();
const materialTierCache = new Map<string, THREE.MeshStandardMaterial>();
const accentMaterialCache = new Map<BuildMaterial, THREE.MeshStandardMaterial>();
let holoValidMaterial: THREE.MeshStandardMaterial | null = null;
let holoInvalidMaterial: THREE.MeshStandardMaterial | null = null;
let holoWireValidMaterial: THREE.LineBasicMaterial | null = null;
let holoWireInvalidMaterial: THREE.LineBasicMaterial | null = null;
let buildScaffoldMaterial: THREE.MeshBasicMaterial | null = null;

function createCanvas2D(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { canvas, ctx };
  } catch {
    return null;
  }
}

/**
 * Generates rich procedural CanvasTextures for Wood planks, Stone bricks, and Riveted Metal.
 * Gracefully returns null in headless/jsdom environments where 2D canvas is unavailable.
 */
export function getProceduralMaterialTexture(material: BuildMaterial): THREE.CanvasTexture | null {
  if (proceduralTextureCache.has(material)) {
    return proceduralTextureCache.get(material) ?? null;
  }

  const pair = createCanvas2D(256);
  if (!pair) {
    proceduralTextureCache.set(material, null);
    return null;
  }

  const { canvas, ctx } = pair;

  if (material === 'wood') {
    // Warm timber planks with grain lines, plank seams & nail heads
    ctx.fillStyle = '#c8925a';
    ctx.fillRect(0, 0, 256, 256);

    const plankCount = 8;
    const plankH = 256 / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const y = i * plankH;
      const shade = i % 2 === 0 ? '#cc965e' : '#bc844c';
      ctx.fillStyle = shade;
      ctx.fillRect(0, y, 256, plankH - 2);

      // Grain streaks
      ctx.strokeStyle = 'rgba(110, 62, 24, 0.25)';
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 4; g++) {
        const gy = y + 5 + g * 6;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(80, gy + ((i + g) % 3) - 1, 170, gy - ((i + g) % 3) + 1, 256, gy);
        ctx.stroke();
      }

      // Seam
      ctx.fillStyle = '#6f451d';
      ctx.fillRect(0, y + plankH - 2, 256, 2);

      // Vertical plank joint & nail heads
      const jointX = ((i * 83 + 40) % 200) + 28;
      ctx.fillRect(jointX, y, 2, plankH);

      ctx.fillStyle = '#3f2a1d';
      for (const nx of [14, jointX - 8, jointX + 8, 242]) {
        ctx.beginPath();
        ctx.arc(nx, y + plankH * 0.35, 2.2, 0, Math.PI * 2);
        ctx.arc(nx, y + plankH * 0.72, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (material === 'stone') {
    // Stacked grey masonry bricks with mortar & stone speckles
    ctx.fillStyle = '#525f70';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const cols = 4;
    const rowH = 256 / rows;
    const colW = 256 / cols;
    const tones = ['#9aa6b8', '#8d99ac', '#a4b0c0', '#8491a3'];

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : colW / 2;
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset + 2;
        const by = r * rowH + 2;
        ctx.fillStyle = tones[(r * 3 + c + 4) % tones.length]!;
        ctx.fillRect(bx, by, colW - 4, rowH - 4);

        // Top highlight bevel
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(bx, by, colW - 4, 3);
        // Bottom shadow bevel
        ctx.fillStyle = 'rgba(15,23,42,0.22)';
        ctx.fillRect(bx, by + rowH - 7, colW - 4, 3);
      }
    }

    // Subtle stone speckles
    ctx.fillStyle = 'rgba(30,41,59,0.22)';
    for (let i = 0; i < 120; i++) {
      const sx = (i * 47) % 256;
      const sy = (i * 91) % 256;
      ctx.fillRect(sx, sy, 2, 2);
    }
  } else {
    // Riveted steel plates with welded seams and diagonal tread shine
    ctx.fillStyle = '#5a6e86';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle brushed diagonal highlights
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.lineWidth = 10;
    for (let d = -256; d < 512; d += 44) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + 256, 256);
      ctx.stroke();
    }

    // 2x2 steel plate weld lines
    ctx.strokeStyle = '#253344';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();

    // Inner bright weld edges
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.strokeRect(134, 6, 116, 116);
    ctx.strokeRect(6, 134, 116, 116);
    ctx.strokeRect(134, 134, 116, 116);

    // Rivets around plate corners
    const rivetCoords = [14, 114, 142, 242];
    for (const rx of rivetCoords) {
      for (const ry of rivetCoords) {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(rx + 1, ry + 1, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  proceduralTextureCache.set(material, tex);
  return tex;
}

/**
 * Damage tier 0 = pristine (>=75%), 1 = chipped (50..75%), 2 = cracked (25..50%), 3 = critical (<25%).
 */
export function getDamageTier(hp: number, maxHp: number): 0 | 1 | 2 | 3 {
  const ratio = maxHp > 0 ? hp / maxHp : 1;
  if (ratio >= 0.75) return 0;
  if (ratio >= 0.5) return 1;
  if (ratio >= 0.25) return 2;
  return 3;
}

export function getBuildMaterialForTier(
  material: BuildMaterial,
  damageTier: 0 | 1 | 2 | 3,
): THREE.MeshStandardMaterial {
  const key = `${material}:${damageTier}`;
  const cached = materialTierCache.get(key);
  if (cached) return cached;

  const spec = MATERIAL_SPECS[material];
  const tex = getProceduralMaterialTexture(material);

  const darkenFactor = damageTier === 0 ? 1.0 : damageTier === 1 ? 0.86 : damageTier === 2 ? 0.7 : 0.52;
  const color = new THREE.Color(tex ? 0xffffff : spec.baseColor).multiplyScalar(darkenFactor);

  // Add subtle crimson stress tint at critical HP (<25%)
  const emissive = damageTier === 3 ? new THREE.Color(0x5a1818) : new THREE.Color(0x000000);

  const mat = new THREE.MeshStandardMaterial({
    color,
    ...(tex ? { map: tex } : {}),
    roughness: Math.min(1, spec.roughness + damageTier * 0.04),
    metalness: Math.max(0, spec.metalness - damageTier * 0.08),
    emissive,
    emissiveIntensity: damageTier === 3 ? 0.35 : 0,
  });

  materialTierCache.set(key, mat);
  return mat;
}

export function getBuildAccentMaterial(material: BuildMaterial): THREE.MeshStandardMaterial {
  const cached = accentMaterialCache.get(material);
  if (cached) return cached;
  const spec = MATERIAL_SPECS[material];
  const mat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: Math.min(1, spec.roughness + 0.05),
    metalness: spec.metalness,
  });
  accentMaterialCache.set(material, mat);
  return mat;
}

export function getHologramMaterial(valid: boolean): THREE.MeshStandardMaterial {
  if (valid) {
    if (!holoValidMaterial) {
      holoValidMaterial = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.44,
        roughness: 0.2,
        metalness: 0.1,
        depthWrite: false,
      });
    }
    return holoValidMaterial;
  }

  if (!holoInvalidMaterial) {
    holoInvalidMaterial = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xdc2626,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.44,
      roughness: 0.25,
      metalness: 0.1,
      depthWrite: false,
    });
  }
  return holoInvalidMaterial;
}

export function getHologramWireMaterial(valid: boolean): THREE.LineBasicMaterial {
  if (valid) {
    if (!holoWireValidMaterial) {
      holoWireValidMaterial = new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.9,
      });
    }
    return holoWireValidMaterial;
  }
  if (!holoWireInvalidMaterial) {
    holoWireInvalidMaterial = new THREE.LineBasicMaterial({
      color: 0xfca5a5,
      transparent: true,
      opacity: 0.9,
    });
  }
  return holoWireInvalidMaterial;
}

function getBuildScaffoldMaterial(): THREE.MeshBasicMaterial {
  if (!buildScaffoldMaterial) {
    buildScaffoldMaterial = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
  }
  return buildScaffoldMaterial;
}

function addCrackOverlays(group: THREE.Group, kind: BuildPieceKind, damageTier: 0 | 1 | 2 | 3): void {
  if (damageTier === 0) return;
  const crackMat = new THREE.MeshBasicMaterial({
    color: damageTier === 3 ? 0x111827 : 0x1f2937,
    side: THREE.DoubleSide,
  });
  crackMat.userData.w06Disposable = true;

  const crackCount = damageTier * 2;
  for (let i = 0; i < crackCount; i++) {
    const len = 0.75 + (i % 3) * 0.42;
    const width = 0.045 + damageTier * 0.015;
    const geo = new THREE.BoxGeometry(len, width, 0.04);
    const bar = new THREE.Mesh(geo, crackMat);
    const x = ((i * 1.17) % 2.8) - 1.4;
    const y = ((i * 0.93) % 2.4) - 1.2;
    if (kind === 'wall') {
      bar.position.set(x, y, WALL_THICKNESS * 0.52);
      bar.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.45 + (i % 3) * 0.25);
    } else if (kind === 'floor') {
      bar.position.set(x, FLOOR_THICKNESS * 0.55, y);
      bar.rotation.x = Math.PI / 2;
      bar.rotation.z = 0.6 * (i + 1);
    } else {
      bar.position.set(x, y * 0.5, 0.1);
      bar.rotation.z = 0.5 * (i + 1);
    }
    group.add(bar);
  }
}

function createWallGeometryGroup(
  editMask: number,
  primaryMat: THREE.Material,
  accentMat: THREE.Material,
  isHologram: boolean,
): THREE.Group {
  const root = new THREE.Group();
  const halfW = BUILD_GRID_SIZE / 2;
  const halfH = BUILD_GRID_HEIGHT / 2;
  const cellW = BUILD_GRID_SIZE / 3;
  const cellH = BUILD_GRID_HEIGHT / 3;

  if ((editMask & FULL_EDIT_MASK) === FULL_EDIT_MASK) {
    const mainMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BUILD_GRID_SIZE, BUILD_GRID_HEIGHT, WALL_THICKNESS),
      primaryMat,
    );
    mainMesh.castShadow = !isHologram;
    mainMesh.receiveShadow = !isHologram;
    root.add(mainMesh);

    if (!isHologram) {
      // Framing studs & horizontal crossbeams for crisp cartoon-PBR silhouette
      const postGeo = new THREE.BoxGeometry(0.16, BUILD_GRID_HEIGHT, WALL_THICKNESS + 0.05);
      for (const px of [-halfW + 0.08, halfW - 0.08]) {
        const post = new THREE.Mesh(postGeo, accentMat);
        post.position.set(px, 0, 0);
        post.castShadow = true;
        root.add(post);
      }
      const railGeo = new THREE.BoxGeometry(BUILD_GRID_SIZE, 0.16, WALL_THICKNESS + 0.05);
      for (const py of [-halfH + 0.08, halfH - 0.08]) {
        const rail = new THREE.Mesh(railGeo, accentMat);
        rail.position.set(0, py, 0);
        root.add(rail);
      }
    }
    return root;
  }

  // Build merged horizontal runs for each of the 3 wall rows
  for (let row = 0; row < 3; row++) {
    const cy = (1 - row) * cellH; // row 0 -> +cellH, row 1 -> 0, row 2 -> -cellH
    let col = 0;
    while (col < 3) {
      if (!isEditTileSolid(editMask, row * 3 + col)) {
        col++;
        continue;
      }
      const startCol = col;
      while (col < 3 && isEditTileSolid(editMask, row * 3 + col)) {
        col++;
      }
      const span = col - startCol;
      const segW = span * cellW;
      const cx = -halfW + (startCol + span / 2) * cellW;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(segW, cellH, WALL_THICKNESS),
        primaryMat,
      );
      mesh.position.set(cx, cy, 0);
      mesh.castShadow = !isHologram;
      mesh.receiveShadow = !isHologram;
      root.add(mesh);
    }
  }

  // Add framing trim around cutout openings (doorways, windows, low half-wall caps)
  if (!isHologram) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        if (isEditTileSolid(editMask, row * 3 + col)) continue;
        const cx = -halfW + (col + 0.5) * cellW;
        const cy = (1 - row) * cellH;

        // Top lintel frame if solid above
        if (row > 0 && isEditTileSolid(editMask, (row - 1) * 3 + col)) {
          const lintel = new THREE.Mesh(
            new THREE.BoxGeometry(cellW + 0.08, 0.12, WALL_THICKNESS + 0.07),
            accentMat,
          );
          lintel.position.set(cx, cy + cellH / 2, 0);
          root.add(lintel);
        }
        // Bottom sill if solid below
        if (row < 2 && isEditTileSolid(editMask, (row + 1) * 3 + col)) {
          const sill = new THREE.Mesh(
            new THREE.BoxGeometry(cellW + 0.08, 0.12, WALL_THICKNESS + 0.07),
            accentMat,
          );
          sill.position.set(cx, cy - cellH / 2, 0);
          root.add(sill);
        }
        // Side jambs if solid to left or right
        if (col > 0 && isEditTileSolid(editMask, row * 3 + (col - 1))) {
          const jamb = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, cellH + 0.04, WALL_THICKNESS + 0.07),
            accentMat,
          );
          jamb.position.set(cx - cellW / 2, cy, 0);
          root.add(jamb);
        }
        if (col < 2 && isEditTileSolid(editMask, row * 3 + (col + 1))) {
          const jamb = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, cellH + 0.04, WALL_THICKNESS + 0.07),
            accentMat,
          );
          jamb.position.set(cx + cellW / 2, cy, 0);
          root.add(jamb);
        }
      }
    }
  }

  return root;
}

function createFloorGeometryGroup(
  editMask: number,
  primaryMat: THREE.Material,
  accentMat: THREE.Material,
  isHologram: boolean,
): THREE.Group {
  const root = new THREE.Group();
  const half = BUILD_GRID_SIZE / 2;
  const cellW = BUILD_GRID_SIZE / 3;

  if ((editMask & FULL_EDIT_MASK) === FULL_EDIT_MASK) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(BUILD_GRID_SIZE, FLOOR_THICKNESS, BUILD_GRID_SIZE),
      primaryMat,
    );
    slab.castShadow = !isHologram;
    slab.receiveShadow = !isHologram;
    root.add(slab);

    if (!isHologram) {
      const trimX = new THREE.BoxGeometry(BUILD_GRID_SIZE, FLOOR_THICKNESS + 0.04, 0.14);
      for (const tz of [-half + 0.07, half - 0.07]) {
        const t = new THREE.Mesh(trimX, accentMat);
        t.position.set(0, 0, tz);
        root.add(t);
      }
    }
    return root;
  }

  for (let row = 0; row < 3; row++) {
    const cz = -half + (row + 0.5) * cellW;
    let col = 0;
    while (col < 3) {
      if (!isEditTileSolid(editMask, row * 3 + col)) {
        col++;
        continue;
      }
      const startCol = col;
      while (col < 3 && isEditTileSolid(editMask, row * 3 + col)) {
        col++;
      }
      const span = col - startCol;
      const segW = span * cellW;
      const cx = -half + (startCol + span / 2) * cellW;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(segW, FLOOR_THICKNESS, cellW),
        primaryMat,
      );
      mesh.position.set(cx, 0, cz);
      mesh.castShadow = !isHologram;
      mesh.receiveShadow = !isHologram;
      root.add(mesh);
    }
  }

  // Balcony railing along cut edges
  if (!isHologram) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        if (!isEditTileSolid(editMask, row * 3 + col)) continue;
        const cx = -half + (col + 0.5) * cellW;
        const cz = -half + (row + 0.5) * cellW;
        if (row > 0 && !isEditTileSolid(editMask, (row - 1) * 3 + col)) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(cellW, 0.72, 0.09), accentMat);
          rail.position.set(cx, 0.42, cz - cellW / 2 + 0.05);
          root.add(rail);
        }
        if (row < 2 && !isEditTileSolid(editMask, (row + 1) * 3 + col)) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(cellW, 0.72, 0.09), accentMat);
          rail.position.set(cx, 0.42, cz + cellW / 2 - 0.05);
          root.add(rail);
        }
        if (col > 0 && !isEditTileSolid(editMask, row * 3 + (col - 1))) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, cellW), accentMat);
          rail.position.set(cx - cellW / 2 + 0.05, 0.42, cz);
          root.add(rail);
        }
        if (col < 2 && !isEditTileSolid(editMask, row * 3 + (col + 1))) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, cellW), accentMat);
          rail.position.set(cx + cellW / 2 - 0.05, 0.42, cz);
          root.add(rail);
        }
      }
    }
  }

  return root;
}

function createRampFlight(
  width: number,
  offsetX: number,
  yStart: number,
  yEnd: number,
  zStart: number,
  zEnd: number,
  steps: number,
  primaryMat: THREE.Material,
  accentMat: THREE.Material,
  isHologram: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const dz = zEnd - zStart;
  const dy = yEnd - yStart;
  const slopeLen = Math.hypot(dz, dy);
  const slopeAngle = Math.atan2(dy, Math.abs(dz)) * (dz < 0 ? 1 : -1);

  // Main inclined deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(width, RAMP_THICKNESS, slopeLen),
    primaryMat,
  );
  deck.position.set(offsetX, (yStart + yEnd) / 2, (zStart + zEnd) / 2);
  deck.rotation.x = slopeAngle;
  deck.castShadow = !isHologram;
  deck.receiveShadow = !isHologram;
  g.add(deck);

  if (!isHologram) {
    // Stepped stair treads on top of the ramp for authentic Fortnite stair feel
    const treadDepth = Math.abs(dz) / steps;
    const treadGeo = new THREE.BoxGeometry(width - 0.14, 0.14, treadDepth * 0.92);
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const tread = new THREE.Mesh(treadGeo, accentMat);
      tread.position.set(offsetX, yStart + dy * t + 0.08, zStart + dz * t);
      tread.castShadow = true;
      tread.receiveShadow = true;
      g.add(tread);
    }

    // Side stringer rails
    const railGeo = new THREE.BoxGeometry(0.12, 0.28, slopeLen);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, accentMat);
      rail.position.set(offsetX + side * (width / 2 - 0.06), (yStart + yEnd) / 2 + 0.1, (zStart + zEnd) / 2);
      rail.rotation.x = slopeAngle;
      g.add(rail);
    }
  }

  return g;
}

function createRampGeometryGroup(
  editMask: number,
  primaryMat: THREE.Material,
  accentMat: THREE.Material,
  isHologram: boolean,
): THREE.Group {
  const root = new THREE.Group();
  const half = BUILD_GRID_SIZE / 2;
  const halfH = BUILD_GRID_HEIGHT / 2;

  const leftSolid = isEditTileSolid(editMask, 0) || isEditTileSolid(editMask, 3) || isEditTileSolid(editMask, 6);
  const midSolid = isEditTileSolid(editMask, 1) || isEditTileSolid(editMask, 4) || isEditTileSolid(editMask, 7);
  const rightSolid = isEditTileSolid(editMask, 2) || isEditTileSolid(editMask, 5) || isEditTileSolid(editMask, 8);

  if (leftSolid && !rightSolid) {
    // Half-ramp left
    root.add(
      createRampFlight(
        BUILD_GRID_SIZE * 0.5,
        -half * 0.5,
        -halfH,
        halfH,
        half,
        -half,
        8,
        primaryMat,
        accentMat,
        isHologram,
      ),
    );
    return root;
  }

  if (rightSolid && !leftSolid) {
    // Half-ramp right
    root.add(
      createRampFlight(
        BUILD_GRID_SIZE * 0.5,
        half * 0.5,
        -halfH,
        halfH,
        half,
        -half,
        8,
        primaryMat,
        accentMat,
        isHologram,
      ),
    );
    return root;
  }

  if (leftSolid && rightSolid && !midSolid) {
    // U-Turn / Spiral staircase: left lower flight -> far landing -> right upper return flight
    root.add(
      createRampFlight(
        BUILD_GRID_SIZE * 0.44,
        -half * 0.52,
        -halfH,
        0,
        half,
        -half + 1.1,
        5,
        primaryMat,
        accentMat,
        isHologram,
      ),
    );
    const landing = new THREE.Mesh(
      new THREE.BoxGeometry(BUILD_GRID_SIZE, FLOOR_THICKNESS, 1.15),
      primaryMat,
    );
    landing.position.set(0, 0, -half + 0.58);
    landing.castShadow = !isHologram;
    landing.receiveShadow = !isHologram;
    root.add(landing);

    root.add(
      createRampFlight(
        BUILD_GRID_SIZE * 0.44,
        half * 0.52,
        0,
        halfH,
        -half + 1.1,
        half,
        5,
        primaryMat,
        accentMat,
        isHologram,
      ),
    );
    return root;
  }

  // Full ramp ascending from +Z (bottom) to -Z (top)
  root.add(
    createRampFlight(
      BUILD_GRID_SIZE,
      0,
      -halfH,
      halfH,
      half,
      -half,
      8,
      primaryMat,
      accentMat,
      isHologram,
    ),
  );
  return root;
}

function createRoofGeometryGroup(
  editMask: number,
  primaryMat: THREE.Material,
  _accentMat: THREE.Material,
  isHologram: boolean,
): THREE.Group {
  const root = new THREE.Group();
  const half = BUILD_GRID_SIZE / 2;
  const halfH = ROOF_APEX_HEIGHT / 2;

  // 4 corners: TL(0), TR(2), BL(6), BR(8). Editing a corner raises it to apex height!
  const yTL = isEditTileSolid(editMask, 0) ? -halfH : halfH;
  const yTR = isEditTileSolid(editMask, 2) ? -halfH : halfH;
  const yBL = isEditTileSolid(editMask, 6) ? -halfH : halfH;
  const yBR = isEditTileSolid(editMask, 8) ? -halfH : halfH;

  const raisedCount =
    (yTL > 0 ? 1 : 0) + (yTR > 0 ? 1 : 0) + (yBL > 0 ? 1 : 0) + (yBR > 0 ? 1 : 0);

  const yCenter = raisedCount === 0 ? halfH : raisedCount >= 3 ? halfH : 0;

  // Build 4 double-sided triangular faces around the center vertex
  const vertices = new Float32Array([
    // North face: Center, TR, TL
    0, yCenter, 0, half, yTR, -half, -half, yTL, -half,
    // East face: Center, BR, TR
    0, yCenter, 0, half, yBR, half, half, yTR, -half,
    // South face: Center, BL, BR
    0, yCenter, 0, -half, yBL, half, half, yBR, half,
    // West face: Center, TL, BL
    0, yCenter, 0, -half, yTL, -half, -half, yBL, half,
  ]);
  const uvs = new Float32Array([
    0.5, 0.5, 1, 0, 0, 0,
    0.5, 0.5, 1, 1, 1, 0,
    0.5, 0.5, 0, 1, 1, 1,
    0.5, 0.5, 0, 0, 0, 1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();

  // Ensure double-sided rendering for pyramid/dorito roof faces
  const mat = primaryMat.clone();
  mat.side = THREE.DoubleSide;
  mat.userData.w06Disposable = true;

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = !isHologram;
  mesh.receiveShadow = !isHologram;
  root.add(mesh);

  return root;
}

export function buildPieceVisualGroup(
  piece: Pick<BuildPieceState, 'kind' | 'material' | 'editMask' | 'hp' | 'maxHp' | 'buildProgress'>,
): THREE.Group {
  const tier = getDamageTier(piece.hp, piece.maxHp);
  const primaryMat = getBuildMaterialForTier(piece.material, tier);
  const accentMat = getBuildAccentMaterial(piece.material);

  const root = new THREE.Group();
  let body: THREE.Group;

  if (piece.kind === 'wall') {
    body = createWallGeometryGroup(piece.editMask, primaryMat, accentMat, false);
  } else if (piece.kind === 'floor') {
    body = createFloorGeometryGroup(piece.editMask, primaryMat, accentMat, false);
  } else if (piece.kind === 'ramp') {
    body = createRampGeometryGroup(piece.editMask, primaryMat, accentMat, false);
  } else {
    body = createRoofGeometryGroup(piece.editMask, primaryMat, accentMat, false);
  }

  body.name = 'w06-piece-body';
  root.add(body);

  if (tier > 0) {
    addCrackOverlays(root, piece.kind, tier);
  }

  // Blueprint construction wireframe overlay while buildProgress < 1
  if (piece.buildProgress < 0.999) {
    const scaffoldGeo =
      piece.kind === 'floor'
        ? new THREE.BoxGeometry(BUILD_GRID_SIZE + 0.04, FLOOR_THICKNESS + 0.08, BUILD_GRID_SIZE + 0.04)
        : piece.kind === 'wall'
          ? new THREE.BoxGeometry(BUILD_GRID_SIZE + 0.04, BUILD_GRID_HEIGHT + 0.04, WALL_THICKNESS + 0.08)
          : new THREE.BoxGeometry(BUILD_GRID_SIZE + 0.04, BUILD_GRID_HEIGHT * 0.7, BUILD_GRID_SIZE + 0.04);
    const scaffold = new THREE.Mesh(scaffoldGeo, getBuildScaffoldMaterial());
    scaffold.name = 'w06-build-scaffold';
    root.add(scaffold);
  }

  return root;
}

export function buildHologramGroup(kind: BuildPieceKind, valid: boolean): THREE.Group {
  const mat = getHologramMaterial(valid);
  const wireMat = getHologramWireMaterial(valid);

  const root = new THREE.Group();
  let body: THREE.Group;
  if (kind === 'wall') {
    body = createWallGeometryGroup(FULL_EDIT_MASK, mat, mat, true);
  } else if (kind === 'floor') {
    body = createFloorGeometryGroup(FULL_EDIT_MASK, mat, mat, true);
  } else if (kind === 'ramp') {
    body = createRampGeometryGroup(FULL_EDIT_MASK, mat, mat, true);
  } else {
    body = createRoofGeometryGroup(FULL_EDIT_MASK, mat, mat, true);
  }
  root.add(body);

  // Add crisp outline edges around the bounding footprint
  const edgeBox =
    kind === 'wall'
      ? new THREE.BoxGeometry(BUILD_GRID_SIZE, BUILD_GRID_HEIGHT, WALL_THICKNESS + 0.04)
      : kind === 'floor'
        ? new THREE.BoxGeometry(BUILD_GRID_SIZE, FLOOR_THICKNESS + 0.04, BUILD_GRID_SIZE)
        : kind === 'roof'
          ? new THREE.BoxGeometry(BUILD_GRID_SIZE, ROOF_APEX_HEIGHT, BUILD_GRID_SIZE)
          : new THREE.BoxGeometry(BUILD_GRID_SIZE, BUILD_GRID_HEIGHT, BUILD_GRID_SIZE);
  const edges = new THREE.EdgesGeometry(edgeBox);
  edgeBox.dispose();
  const lines = new THREE.LineSegments(edges, wireMat);
  root.add(lines);

  return root;
}

/**
 * Safely disposes all per-instance BufferGeometries and cloned materials inside a piece group
 * while keeping shared cached materials/textures intact.
 */
export function disposePieceGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m.userData?.w06Disposable) m.dispose();
      }
    } else if (mat && mat.userData?.w06Disposable) {
      mat.dispose();
    }
  });
}
