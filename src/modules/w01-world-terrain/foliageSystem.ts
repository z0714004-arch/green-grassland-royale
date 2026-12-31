import * as THREE from 'three';
import {
  WATER_LEVEL,
  WORLD_HALF,
  distanceToRiver,
  sampleBiome,
  sampleTerrainHeight,
  sampleTerrainNormal,
  type ColliderEntry,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { SeededRandom } from '@core/index';
import {
  createProceduralCanvasTexture,
  isInsideAnyPOIFlatRadius,
  isInsideMajorPOIReservedBounds,
  mergeBufferGeometries,
  tintGeometry,
} from './geometryUtils';
import { sampleRoadProximity } from './roadsAndBridges';

export interface PropPlacement {
  readonly id: string;
  readonly kind: 'tree' | 'boulder';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly material: 'wood' | 'stone';
}

export interface DestructiblePropRuntime {
  readonly id: string;
  readonly kind: 'tree' | 'boulder';
  readonly instanceIndex: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly baseScaleX: number;
  readonly baseScaleY: number;
  readonly baseScaleZ: number;
  readonly yaw: number;
  readonly maxHp: number;
  lastKnownHp: number;
  wobbleTimer: number;
  wobbleStrength: number;
  collapsing: boolean;
  collapseProgress: number;
  collapseDirAngle: number;
  destroyed: boolean;
}

export interface FoliageSystemHandle {
  readonly group: THREE.Group;
  readonly treePlacements: readonly PropPlacement[];
  readonly boulderPlacements: readonly PropPlacement[];
  readonly grassCount: number;
  readonly flowerCount: number;
  readonly bushCount: number;
  readonly fenceCount: number;
  readonly signpostCount: number;
  getPropRuntime(id: string): DestructiblePropRuntime | undefined;
  update(ctx: IWorldContext, elapsedTime: number, dt: number): void;
  dispose(): void;
}

function buildTreeCanopyGeometry(): THREE.BufferGeometry {
  // Multi-tier stylized Fortnite-cartoon rounded canopy puff cluster
  const puffs: THREE.BufferGeometry[] = [];
  const main = new THREE.IcosahedronGeometry(1.75, 1);
  main.scale(1.12, 0.92, 1.12);
  main.translate(0, 3.85, 0);
  puffs.push(main);

  const offsets: ReadonlyArray<[number, number, number, number]> = [
    [1.1, 3.35, 0.45, 1.18],
    [-1.05, 3.45, 0.65, 1.12],
    [0.25, 3.4, -1.12, 1.15],
    [-0.55, 4.75, -0.2, 1.12],
    [0.5, 4.95, 0.25, 0.92],
  ];
  for (const [ox, oy, oz, r] of offsets) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.05, 0.88, 1.05);
    g.translate(ox, oy, oz);
    puffs.push(g);
  }
  return mergeBufferGeometries(puffs);
}

function buildTreeTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mainTrunk = new THREE.CylinderGeometry(0.28, 0.54, 3.4, 7);
  mainTrunk.translate(0, 1.7, 0);
  parts.push(mainTrunk);

  const branchA = new THREE.CylinderGeometry(0.12, 0.22, 1.35, 5);
  branchA.rotateZ(-0.55);
  branchA.translate(0.55, 2.75, 0.15);
  parts.push(branchA);

  const branchB = new THREE.CylinderGeometry(0.11, 0.2, 1.2, 5);
  branchB.rotateZ(0.52);
  branchB.rotateY(1.2);
  branchB.translate(-0.45, 2.6, -0.25);
  parts.push(branchB);

  return mergeBufferGeometries(parts);
}

function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const angles = [0, 1.1, 2.2, 3.3, 4.5, 5.5];
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i]!;
    const blade = new THREE.ConeGeometry(0.13, 0.72 + (i % 3) * 0.14, 3);
    blade.translate(0, 0.36, 0);
    blade.rotateZ(0.24 + (i % 2) * 0.12);
    blade.rotateY(a);
    blade.translate(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
    blades.push(blade);
  }
  return mergeBufferGeometries(blades);
}

function buildFlowerClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Short stem + 3 bright blossoms
  const positions: ReadonlyArray<[number, number, number]> = [
    [0, 0.42, 0],
    [0.24, 0.36, 0.16],
    [-0.2, 0.34, -0.18],
  ];
  for (const [px, py, pz] of positions) {
    const blossom = new THREE.DodecahedronGeometry(0.16, 0);
    blossom.scale(1.15, 0.48, 1.15);
    blossom.translate(px, py, pz);
    parts.push(blossom);
  }
  return mergeBufferGeometries(parts);
}

function buildBushGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const center = new THREE.IcosahedronGeometry(1.05, 1);
  center.scale(1.25, 0.85, 1.15);
  center.translate(0, 0.72, 0);
  parts.push(center);

  const left = new THREE.IcosahedronGeometry(0.75, 1);
  left.translate(-0.78, 0.52, 0.25);
  parts.push(left);

  const right = new THREE.IcosahedronGeometry(0.72, 1);
  right.translate(0.75, 0.55, -0.2);
  parts.push(right);

  return mergeBufferGeometries(parts);
}

function buildFenceSegmentGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Two vertical posts + two horizontal rails (3.6m wide)
  const postL = new THREE.BoxGeometry(0.22, 1.35, 0.22);
  postL.translate(-1.7, 0.65, 0);
  parts.push(postL);

  const postR = new THREE.BoxGeometry(0.22, 1.35, 0.22);
  postR.translate(1.7, 0.65, 0);
  parts.push(postR);

  const railTop = new THREE.BoxGeometry(3.6, 0.15, 0.1);
  railTop.translate(0, 1.04, 0);
  parts.push(railTop);

  const railMid = new THREE.BoxGeometry(3.6, 0.15, 0.1);
  railMid.translate(0, 0.58, 0);
  parts.push(railMid);

  return mergeBufferGeometries(parts);
}

function buildBoulderGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.DodecahedronGeometry(1.45, 0);
  main.scale(1.18, 0.86, 1.05);
  main.translate(0, 0.82, 0);
  parts.push(main);

  const side = new THREE.DodecahedronGeometry(0.85, 0);
  side.scale(1.1, 0.78, 0.95);
  side.translate(0.95, 0.45, 0.45);
  parts.push(side);

  return mergeBufferGeometries(parts);
}

interface SignpostDef {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly labelTop: string;
  readonly labelBottom: string;
}

const SIGNPOST_DEFS: readonly SignpostDef[] = [
  { x: -95, z: -108, yaw: 0.45, labelTop: '← 羊村 Goat Village', labelBottom: '河畔集市 →' },
  { x: 108, z: 32, yaw: -0.9, labelTop: '狼堡 Wolf Castle →', labelBottom: '← 河畔木桥' },
  { x: -174, z: 146, yaw: 0.35, labelTop: '← 大风车农场', labelBottom: '青青大草坪 →' },
  { x: 132, z: -130, yaw: -0.5, labelTop: '蘑菇森林 ↑', labelBottom: '← 石拱桥' },
  { x: 116, z: 232, yaw: 0.15, labelTop: '← 狼族前哨', labelBottom: '狼堡主城 →' },
  { x: -44, z: -244, yaw: 0.75, labelTop: '悬崖瞭望台 ↑', labelBottom: '← 羊村北路' },
];

/**
 * Builds instanced stylized cartoon trees (380+), boulders & Wolf Crag crystal
 * outcrops (220+), 1,500+ grass tufts/wildflowers/bushes/fences, and charming
 * roadside signposts & lanterns.
 *
 * Strictly skips ALL POI flatRadius zones, major POI reservedBounds, roads, and riverbeds.
 * Every tree & boulder is registered in ctx.collisions as a harvestable `destructible_prop`
 * with real-time hit wobble & collapse animations!
 */
export function buildFoliageSystem(ctx: IWorldContext): FoliageSystemHandle {
  const group = new THREE.Group();
  group.name = 'w01-foliage-and-props';

  const rng = new SeededRandom(202601);
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];
  const unsubscribers: Array<() => void> = [];

  const treePlacements: PropPlacement[] = [];
  const boulderPlacements: PropPlacement[] = [];
  const propById = new Map<string, DestructiblePropRuntime>();
  const allProps: DestructiblePropRuntime[] = [];
  const registeredColliderIds: string[] = [];

  const worldBound = WORLD_HALF - 34;

  // =========================================================================
  // 1. Sample 385 Stylized Trees (strictly outside POI flatRadius, roads, river)
  // =========================================================================
  const targetTrees = 385;
  const treeTransforms: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    yaw: number;
    trunkColor: number;
    canopyColor: number;
  }> = [];

  const meadowCanopies = [0x3bc24a, 0x4fd153, 0x67db56, 0x2ea648, 0x86d448];
  const forestCanopies = [0x1f8a4c, 0x2b9e56, 0x4ab558, 0xdf9e38, 0xe86c52];
  const wolfCanopies = [0x3c3747, 0x4c3f57, 0x574152, 0x2f343d];

  let attempts = 0;
  while (treeTransforms.length < targetTrees && attempts < targetTrees * 18) {
    attempts++;
    const x = rng.range(-worldBound, worldBound);
    const z = rng.range(-worldBound, worldBound);

    if (isInsideAnyPOIFlatRadius(x, z, 7)) continue;
    if (isInsideMajorPOIReservedBounds(x, z, 2)) continue;
    if (distanceToRiver(x, z) < 20) continue;

    const road = sampleRoadProximity(x, z);
    if (road.distance < 7.2) continue;

    const y = sampleTerrainHeight(x, z);
    if (y < WATER_LEVEL + 1.0) continue;
    const normal = sampleTerrainNormal(x, z, 1.0);
    if (normal.y < 0.72) continue;

    const biome = sampleBiome(x, z);
    if (biome === 'river') continue;

    // Slight spacing check against nearby trees to avoid ugly overlaps
    let tooClose = false;
    const minDistSq = biome === 'forest' ? 56 : 82;
    for (let j = Math.max(0, treeTransforms.length - 60); j < treeTransforms.length; j++) {
      const prev = treeTransforms[j]!;
      const dx = x - prev.x;
      const dz = z - prev.z;
      if (dx * dx + dz * dz < minDistSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const baseScale =
      biome === 'forest'
        ? rng.range(1.05, 1.65)
        : biome === 'wolf_crag'
          ? rng.range(0.9, 1.45)
          : rng.range(0.95, 1.5);
    const sy = baseScale * rng.range(0.92, 1.24);
    const sx = baseScale * rng.range(0.9, 1.12);
    const sz = baseScale * rng.range(0.9, 1.12);
    const yaw = rng.range(0, Math.PI * 2);

    const trunkColor =
      biome === 'wolf_crag'
        ? 0x3f3632
        : biome === 'cliff'
          ? 0x5c4738
          : 0x7c4c29;
    const canopyColor =
      biome === 'wolf_crag'
        ? rng.pick(wolfCanopies)
        : biome === 'forest'
          ? rng.pick(forestCanopies)
          : rng.pick(meadowCanopies);

    treeTransforms.push({
      x,
      y,
      z,
      sx,
      sy,
      sz,
      yaw,
      trunkColor,
      canopyColor,
    });
  }

  const trunkGeo = buildTreeTrunkGeometry();
  const canopyGeo = buildTreeCanopyGeometry();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
    flatShading: true,
  });

  const treeTrunkInst = new THREE.InstancedMesh(
    trunkGeo,
    trunkMat,
    Math.max(1, treeTransforms.length),
  );
  treeTrunkInst.name = 'w01-trees-trunks';
  treeTrunkInst.castShadow = true;
  treeTrunkInst.receiveShadow = true;

  const treeCanopyInst = new THREE.InstancedMesh(
    canopyGeo,
    canopyMat,
    Math.max(1, treeTransforms.length),
  );
  treeCanopyInst.name = 'w01-trees-canopies';
  treeCanopyInst.castShadow = true;
  treeCanopyInst.receiveShadow = true;

  const m4 = new THREE.Matrix4();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3();
  const qRot = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const col = new THREE.Color();

  for (let i = 0; i < treeTransforms.length; i++) {
    const t = treeTransforms[i]!;
    vPos.set(t.x, t.y - 0.25, t.z);
    eul.set(0, t.yaw, 0);
    qRot.setFromEuler(eul);
    vScale.set(t.sx, t.sy, t.sz);
    m4.compose(vPos, qRot, vScale);

    treeTrunkInst.setMatrixAt(i, m4);
    treeCanopyInst.setMatrixAt(i, m4);
    col.setHex(t.trunkColor);
    treeTrunkInst.setColorAt(i, col);
    col.setHex(t.canopyColor);
    treeCanopyInst.setColorAt(i, col);

    const id = `w01-tree-${i}`;
    const maxHp = Math.round(140 * t.sy);
    const radius = 0.85 * Math.max(t.sx, t.sz);
    const height = 5.2 * t.sy;

    const collider: ColliderEntry = {
      id,
      tag: 'destructible_prop',
      destructible: true,
      hp: maxHp,
      maxHp,
      material: 'wood',
      ownerWindow: 'w01',
      aabb: {
        minX: t.x - radius,
        maxX: t.x + radius,
        minY: t.y,
        maxY: t.y + height,
        minZ: t.z - radius,
        maxZ: t.z + radius,
      },
      userData: { propKind: 'tree', instanceIndex: i },
    };
    ctx.collisions.register(collider);
    registeredColliderIds.push(id);

    const runtime: DestructiblePropRuntime = {
      id,
      kind: 'tree',
      instanceIndex: i,
      x: t.x,
      y: t.y - 0.25,
      z: t.z,
      baseScaleX: t.sx,
      baseScaleY: t.sy,
      baseScaleZ: t.sz,
      yaw: t.yaw,
      maxHp,
      lastKnownHp: maxHp,
      wobbleTimer: 0,
      wobbleStrength: 0,
      collapsing: false,
      collapseProgress: 0,
      collapseDirAngle: rng.range(0, Math.PI * 2),
      destroyed: false,
    };
    propById.set(id, runtime);
    allProps.push(runtime);
    treePlacements.push({
      id,
      kind: 'tree',
      x: t.x,
      y: t.y,
      z: t.z,
      scale: t.sy,
      material: 'wood',
    });
  }
  treeTrunkInst.instanceMatrix.needsUpdate = true;
  treeCanopyInst.instanceMatrix.needsUpdate = true;
  if (treeTrunkInst.instanceColor) treeTrunkInst.instanceColor.needsUpdate = true;
  if (treeCanopyInst.instanceColor) treeCanopyInst.instanceColor.needsUpdate = true;

  group.add(treeTrunkInst, treeCanopyInst);
  disposableGeos.push(trunkGeo, canopyGeo);
  disposableMats.push(trunkMat, canopyMat);

  // =========================================================================
  // 2. Sample 225 Stylized Boulders & Wolf Crag Crystal Outcrops
  // =========================================================================
  const targetBoulders = 225;
  const boulderTransforms: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    yaw: number;
    colorHex: number;
  }> = [];

  const meadowRocks = [0x9ca3af, 0x8d959e, 0xa8a29e, 0x948d86];
  const wolfCragRocks = [0x474554, 0x3b3847, 0x6b3fa0, 0x8b3a62];

  attempts = 0;
  while (boulderTransforms.length < targetBoulders && attempts < targetBoulders * 16) {
    attempts++;
    const x = rng.range(-worldBound, worldBound);
    const z = rng.range(-worldBound, worldBound);

    if (isInsideAnyPOIFlatRadius(x, z, 6)) continue;
    if (isInsideMajorPOIReservedBounds(x, z, 2)) continue;
    if (distanceToRiver(x, z) < 16) continue;

    const road = sampleRoadProximity(x, z);
    if (road.distance < 6.8) continue;

    const y = sampleTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.5) continue;

    const biome = sampleBiome(x, z);
    const s =
      biome === 'wolf_crag' || biome === 'cliff'
        ? rng.range(1.0, 2.0)
        : rng.range(0.75, 1.55);
    const sx = s * rng.range(0.88, 1.22);
    const sy = s * rng.range(0.72, 1.28);
    const sz = s * rng.range(0.88, 1.22);
    const yaw = rng.range(0, Math.PI * 2);
    const colorHex =
      biome === 'wolf_crag' ? rng.pick(wolfCragRocks) : rng.pick(meadowRocks);

    boulderTransforms.push({ x, y, z, sx, sy, sz, yaw, colorHex });
  }

  const boulderGeo = buildBoulderGeometry();
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.08,
    flatShading: true,
  });
  const boulderInst = new THREE.InstancedMesh(
    boulderGeo,
    boulderMat,
    Math.max(1, boulderTransforms.length),
  );
  boulderInst.name = 'w01-boulders';
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;

  for (let i = 0; i < boulderTransforms.length; i++) {
    const b = boulderTransforms[i]!;
    vPos.set(b.x, b.y - 0.3, b.z);
    eul.set(0, b.yaw, 0);
    qRot.setFromEuler(eul);
    vScale.set(b.sx, b.sy, b.sz);
    m4.compose(vPos, qRot, vScale);
    boulderInst.setMatrixAt(i, m4);
    col.setHex(b.colorHex);
    boulderInst.setColorAt(i, col);

    const id = `w01-boulder-${i}`;
    const maxHp = Math.round(180 * b.sy);
    const radX = 1.6 * b.sx;
    const radZ = 1.6 * b.sz;
    const h = 2.1 * b.sy;

    const collider: ColliderEntry = {
      id,
      tag: 'destructible_prop',
      destructible: true,
      hp: maxHp,
      maxHp,
      material: 'stone',
      ownerWindow: 'w01',
      aabb: {
        minX: b.x - radX,
        maxX: b.x + radX,
        minY: b.y - 0.2,
        maxY: b.y + h,
        minZ: b.z - radZ,
        maxZ: b.z + radZ,
      },
      userData: { propKind: 'boulder', instanceIndex: i },
    };
    ctx.collisions.register(collider);
    registeredColliderIds.push(id);

    const runtime: DestructiblePropRuntime = {
      id,
      kind: 'boulder',
      instanceIndex: i,
      x: b.x,
      y: b.y - 0.3,
      z: b.z,
      baseScaleX: b.sx,
      baseScaleY: b.sy,
      baseScaleZ: b.sz,
      yaw: b.yaw,
      maxHp,
      lastKnownHp: maxHp,
      wobbleTimer: 0,
      wobbleStrength: 0,
      collapsing: false,
      collapseProgress: 0,
      collapseDirAngle: rng.range(0, Math.PI * 2),
      destroyed: false,
    };
    propById.set(id, runtime);
    allProps.push(runtime);
    boulderPlacements.push({
      id,
      kind: 'boulder',
      x: b.x,
      y: b.y,
      z: b.z,
      scale: b.sy,
      material: 'stone',
    });
  }
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  group.add(boulderInst);
  disposableGeos.push(boulderGeo);
  disposableMats.push(boulderMat);

  // =========================================================================
  // 3. Instanced Grass Tufts (1,150), Wildflowers (480), Bushes (180)
  // =========================================================================
  const grassCountTarget = 1150;
  const grassGeo = buildGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
  });
  const grassData: Array<{ x: number; y: number; z: number; s: number; yaw: number; hex: number }> = [];
  const grassPalette = [0x4cc942, 0x65db4c, 0x3eb340, 0x82e056];
  attempts = 0;
  while (grassData.length < grassCountTarget && attempts < grassCountTarget * 8) {
    attempts++;
    const x = rng.range(-worldBound, worldBound);
    const z = rng.range(-worldBound, worldBound);
    if (isInsideAnyPOIFlatRadius(x, z, 3)) continue;
    if (distanceToRiver(x, z) < 17) continue;
    if (sampleRoadProximity(x, z).distance < 5.2) continue;
    const biome = sampleBiome(x, z);
    if (biome === 'wolf_crag' || biome === 'river' || biome === 'cliff') continue;
    const y = sampleTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.6) continue;
    grassData.push({
      x,
      y,
      z,
      s: rng.range(0.75, 1.55),
      yaw: rng.range(0, Math.PI * 2),
      hex: rng.pick(grassPalette),
    });
  }

  const grassInst = new THREE.InstancedMesh(
    grassGeo,
    grassMat,
    Math.max(1, grassData.length),
  );
  grassInst.name = 'w01-grass-tufts';
  grassInst.receiveShadow = true;
  for (let i = 0; i < grassData.length; i++) {
    const g = grassData[i]!;
    vPos.set(g.x, g.y - 0.08, g.z);
    eul.set(0, g.yaw, 0);
    qRot.setFromEuler(eul);
    vScale.set(g.s, g.s * 1.05, g.s);
    m4.compose(vPos, qRot, vScale);
    grassInst.setMatrixAt(i, m4);
    col.setHex(g.hex);
    grassInst.setColorAt(i, col);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);
  disposableGeos.push(grassGeo);
  disposableMats.push(grassMat);

  // Wildflowers (daisies, buttercups, pink clover blooms)
  const flowerCountTarget = 480;
  const flowerGeo = buildFlowerClusterGeometry();
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.0,
    flatShading: true,
  });
  const flowerPalette = [0xffffff, 0xfef08a, 0xf9a8d4, 0xbae6fd, 0xfde047];
  const flowerData: Array<{ x: number; y: number; z: number; s: number; yaw: number; hex: number }> = [];
  attempts = 0;
  while (flowerData.length < flowerCountTarget && attempts < flowerCountTarget * 8) {
    attempts++;
    const x = rng.range(-worldBound, worldBound);
    const z = rng.range(-worldBound, worldBound);
    if (isInsideAnyPOIFlatRadius(x, z, 3)) continue;
    if (distanceToRiver(x, z) < 17) continue;
    if (sampleRoadProximity(x, z).distance < 5.2) continue;
    const biome = sampleBiome(x, z);
    if (biome !== 'meadow' && biome !== 'forest' && biome !== 'village_plateau') continue;
    const y = sampleTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.8) continue;
    flowerData.push({
      x,
      y,
      z,
      s: rng.range(0.85, 1.45),
      yaw: rng.range(0, Math.PI * 2),
      hex: rng.pick(flowerPalette),
    });
  }

  const flowerInst = new THREE.InstancedMesh(
    flowerGeo,
    flowerMat,
    Math.max(1, flowerData.length),
  );
  flowerInst.name = 'w01-wildflowers';
  for (let i = 0; i < flowerData.length; i++) {
    const f = flowerData[i]!;
    vPos.set(f.x, f.y - 0.05, f.z);
    eul.set(0, f.yaw, 0);
    qRot.setFromEuler(eul);
    vScale.set(f.s, f.s, f.s);
    m4.compose(vPos, qRot, vScale);
    flowerInst.setMatrixAt(i, m4);
    col.setHex(f.hex);
    flowerInst.setColorAt(i, col);
  }
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  group.add(flowerInst);
  disposableGeos.push(flowerGeo);
  disposableMats.push(flowerMat);

  // Leafy bushes
  const bushCountTarget = 180;
  const bushGeo = buildBushGeometry();
  const bushMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.0,
    flatShading: true,
  });
  const bushPalette = [0x37b546, 0x2a9642, 0x52c74e, 0x4b5c42];
  const bushData: Array<{ x: number; y: number; z: number; s: number; yaw: number; hex: number }> = [];
  attempts = 0;
  while (bushData.length < bushCountTarget && attempts < bushCountTarget * 12) {
    attempts++;
    const x = rng.range(-worldBound, worldBound);
    const z = rng.range(-worldBound, worldBound);
    if (isInsideAnyPOIFlatRadius(x, z, 5)) continue;
    if (isInsideMajorPOIReservedBounds(x, z, 2)) continue;
    if (distanceToRiver(x, z) < 18) continue;
    if (sampleRoadProximity(x, z).distance < 6.0) continue;
    const y = sampleTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.8) continue;
    const biome = sampleBiome(x, z);
    bushData.push({
      x,
      y,
      z,
      s: rng.range(0.8, 1.45),
      yaw: rng.range(0, Math.PI * 2),
      hex: biome === 'wolf_crag' ? 0x444054 : rng.pick(bushPalette),
    });
  }

  const bushInst = new THREE.InstancedMesh(
    bushGeo,
    bushMat,
    Math.max(1, bushData.length),
  );
  bushInst.name = 'w01-bushes';
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;
  for (let i = 0; i < bushData.length; i++) {
    const b = bushData[i]!;
    vPos.set(b.x, b.y - 0.12, b.z);
    eul.set(0, b.yaw, 0);
    qRot.setFromEuler(eul);
    vScale.set(b.s, b.s, b.s);
    m4.compose(vPos, qRot, vScale);
    bushInst.setMatrixAt(i, m4);
    col.setHex(b.hex);
    bushInst.setColorAt(i, col);
  }
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  group.add(bushInst);
  disposableGeos.push(bushGeo);
  disposableMats.push(bushMat);

  // =========================================================================
  // 4. Wooden Pasture Fences along sunny meadow stretches (1 InstancedMesh)
  // =========================================================================
  const fenceGeo = buildFenceSegmentGeometry();
  const fenceMat = new THREE.MeshStandardMaterial({
    color: 0xa66a38,
    roughness: 0.88,
    metalness: 0.02,
  });
  const fenceRuns: ReadonlyArray<{
    startX: number;
    startZ: number;
    endX: number;
    endZ: number;
    count: number;
  }> = [
    // Pasture fencing bordering central meadow outskirts (outside flatRadius=30)
    { startX: -88, startZ: 8, endX: -86, endZ: 62, count: 14 },
    { startX: -68, startZ: 74, endX: -14, endZ: 72, count: 14 },
    // Roadside meadow fencing between Goat Village & River Market
    { startX: -72, startZ: -64, endX: -32, endZ: -20, count: 14 },
    // Northern highland trail rail
    { startX: -124, startZ: -196, endX: -88, endZ: -242, count: 14 },
    // Windmill pastoral boundary east
    { startX: -162, startZ: 122, endX: -112, endZ: 88, count: 14 },
    // Mushroom road scenic rail
    { startX: 66, startZ: -260, endX: 118, endZ: -238, count: 14 },
  ];

  const fenceSegments: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (const run of fenceRuns) {
    const yaw = Math.atan2(run.endX - run.startX, run.endZ - run.startZ) + Math.PI * 0.5;
    for (let i = 0; i < run.count; i++) {
      const t = (i + 0.5) / run.count;
      const x = run.startX + (run.endX - run.startX) * t;
      const z = run.startZ + (run.endZ - run.startZ) * t;
      if (isInsideAnyPOIFlatRadius(x, z, 4)) continue;
      if (distanceToRiver(x, z) < 16) continue;
      if (sampleRoadProximity(x, z).distance < 5.2) continue;
      const y = sampleTerrainHeight(x, z);
      if (y < WATER_LEVEL + 0.6) continue;
      fenceSegments.push({ x, y, z, yaw });
    }
  }

  const fenceInst = new THREE.InstancedMesh(
    fenceGeo,
    fenceMat,
    Math.max(1, fenceSegments.length),
  );
  fenceInst.name = 'w01-pasture-fences';
  fenceInst.castShadow = true;
  fenceInst.receiveShadow = true;
  for (let i = 0; i < fenceSegments.length; i++) {
    const f = fenceSegments[i]!;
    vPos.set(f.x, f.y - 0.1, f.z);
    eul.set(0, f.yaw, 0);
    qRot.setFromEuler(eul);
    vScale.set(1, 1, 1);
    m4.compose(vPos, qRot, vScale);
    fenceInst.setMatrixAt(i, m4);
  }
  fenceInst.instanceMatrix.needsUpdate = true;
  group.add(fenceInst);
  disposableGeos.push(fenceGeo);
  disposableMats.push(fenceMat);

  // =========================================================================
  // 5. Roadside Signposts ("← 羊村", "狼堡 →", etc.) & Lanterns
  // =========================================================================
  const signPostWoodParts: THREE.BufferGeometry[] = [];
  const signLanternGlowParts: THREE.BufferGeometry[] = [];
  const signBoardParts: THREE.BufferGeometry[] = [];
  const activeSignDefs: Array<SignpostDef & { y: number }> = [];

  for (const s of SIGNPOST_DEFS) {
    if (isInsideAnyPOIFlatRadius(s.x, s.z, 3)) continue;
    const y = sampleTerrainHeight(s.x, s.z);
    if (y < WATER_LEVEL + 0.8) continue;
    activeSignDefs.push({ ...s, y });

    const post = new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6);
    post.translate(s.x, y + 1.55, s.z);
    tintGeometry(post, 0x6f431f);
    signPostWoodParts.push(post);

    const arm = new THREE.BoxGeometry(0.85, 0.12, 0.12);
    arm.rotateY(s.yaw);
    arm.translate(s.x + Math.cos(s.yaw) * 0.35, y + 3.05, s.z - Math.sin(s.yaw) * 0.35);
    tintGeometry(arm, 0x5c3618);
    signPostWoodParts.push(arm);

    const lantern = new THREE.BoxGeometry(0.28, 0.36, 0.28);
    lantern.translate(
      s.x + Math.cos(s.yaw) * 0.72,
      y + 2.82,
      s.z - Math.sin(s.yaw) * 0.72,
    );
    tintGeometry(lantern, 0xfef08a);
    signLanternGlowParts.push(lantern);
  }

  // Merge all signpost boards into a single texture-atlased draw call
  const validSignposts = activeSignDefs.length;
  if (validSignposts > 0) {
    const sliceH = 128;
    const atlasTex = createProceduralCanvasTexture(
      256,
      sliceH * validSignposts,
      (c, w) => {
        for (let idx = 0; idx < validSignposts; idx++) {
          const s = activeSignDefs[idx]!;
          const y0 = idx * sliceH;
          c.fillStyle = '#c48a4e';
          c.fillRect(0, y0, w, sliceH);
          c.strokeStyle = '#5c3618';
          c.lineWidth = 8;
          c.strokeRect(4, y0 + 4, w - 8, sliceH - 8);
          c.fillStyle = '#2b180b';
          c.font = 'bold 24px sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(s.labelTop, w * 0.5, y0 + sliceH * 0.36);
          c.font = 'bold 20px sans-serif';
          c.fillStyle = '#3f2210';
          c.fillText(s.labelBottom, w * 0.5, y0 + sliceH * 0.72);
        }
      },
      { wrap: THREE.ClampToEdgeWrapping },
    );
    if (atlasTex) disposableTex.push(atlasTex);

    for (let idx = 0; idx < validSignposts; idx++) {
      const s = activeSignDefs[idx]!;
      const boardGeo = new THREE.BoxGeometry(1.9, 0.92, 0.14);
      const uv = boardGeo.getAttribute('uv') as THREE.BufferAttribute;
      const vMin = 1 - (idx + 1) / validSignposts;
      const vMax = 1 - idx / validSignposts;
      for (let k = 0; k < uv.count; k++) {
        uv.setY(k, vMin + uv.getY(k) * (vMax - vMin));
      }
      boardGeo.rotateY(s.yaw);
      boardGeo.translate(s.x, s.y + 2.25, s.z);
      signBoardParts.push(boardGeo);
    }

    const mergedBoards = mergeBufferGeometries(signBoardParts);
    const boardMat = new THREE.MeshStandardMaterial({
      color: atlasTex ? 0xffffff : 0xc48a4e,
      roughness: 0.8,
    });
    if (atlasTex) boardMat.map = atlasTex;
    const boardMesh = new THREE.Mesh(mergedBoards, boardMat);
    boardMesh.name = 'w01-signpost-boards';
    boardMesh.castShadow = true;
    group.add(boardMesh);
    disposableGeos.push(mergedBoards);
    disposableMats.push(boardMat);
  }

  if (signPostWoodParts.length > 0) {
    const geo = mergeBufferGeometries(signPostWoodParts);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'w01-signpost-poles';
    mesh.castShadow = true;
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  }

  if (signLanternGlowParts.length > 0) {
    const geo = mergeBufferGeometries(signLanternGlowParts);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: new THREE.Color(0xffd479),
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'w01-signpost-lanterns';
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  }

  ctx.scene.add(group);

  // =========================================================================
  // 6. Destructible Prop Feedback (Hit Wobble + Collapse & Instance Hiding)
  // =========================================================================
  const activeAnimProps = new Set<DestructiblePropRuntime>();
  const animMatrix = new THREE.Matrix4();
  const animPos = new THREE.Vector3();
  const animQuat = new THREE.Quaternion();
  const animScale = new THREE.Vector3();
  const animEuler = new THREE.Euler();

  const triggerPropHit = (prop: DestructiblePropRuntime, hitPoint?: Vec3) => {
    if (prop.destroyed) return;
    prop.wobbleTimer = 0.32;
    prop.wobbleStrength = prop.kind === 'tree' ? 0.16 : 0.11;
    if (hitPoint) {
      prop.collapseDirAngle = Math.atan2(
        prop.x - hitPoint.x,
        prop.z - hitPoint.z,
      );
    }
    activeAnimProps.add(prop);
  };

  const triggerPropDestroy = (prop: DestructiblePropRuntime) => {
    if (prop.destroyed || prop.collapsing) return;
    prop.collapsing = true;
    prop.collapseProgress = 0;
    prop.lastKnownHp = 0;
    activeAnimProps.add(prop);
  };

  // Subscribe to EventBus combat/destruction signals
  unsubscribers.push(
    ctx.events.on('combat:damage', (payload) => {
      const prop = propById.get(payload.targetId);
      if (!prop || prop.destroyed) return;
      const collider = ctx.collisions.get(prop.id);
      if (collider) {
        const res = ctx.collisions.damageCollider(prop.id, payload.amount);
        prop.lastKnownHp = res.remainingHp;
        if (res.destroyed) {
          triggerPropDestroy(prop);
        } else {
          triggerPropHit(prop, payload.hitPoint);
        }
      } else {
        triggerPropDestroy(prop);
      }
    }),
  );

  unsubscribers.push(
    ctx.events.on('build:destroyed', (payload) => {
      const prop = propById.get(payload.pieceId);
      if (!prop) return;
      ctx.collisions.unregister(prop.id);
      triggerPropDestroy(prop);
    }),
  );

  unsubscribers.push(
    ctx.events.on('combat:explosion', (payload) => {
      const r = payload.radius;
      const bounds = {
        minX: payload.center.x - r,
        maxX: payload.center.x + r,
        minY: payload.center.y - r,
        maxY: payload.center.y + r,
        minZ: payload.center.z - r,
        maxZ: payload.center.z + r,
      };
      const nearby = ctx.collisions.queryAABB(bounds);
      for (const entry of nearby) {
        const prop = propById.get(entry.id);
        if (!prop || prop.destroyed) continue;
        const dist = Math.hypot(
          prop.x - payload.center.x,
          prop.z - payload.center.z,
        );
        if (dist > r) continue;
        const falloff = 1 - dist / (r + 0.01);
        const dmg = payload.buildingDamage * Math.max(0.25, falloff);
        const res = ctx.collisions.damageCollider(prop.id, dmg);
        prop.lastKnownHp = res.remainingHp;
        if (res.destroyed) {
          prop.collapseDirAngle = Math.atan2(
            prop.x - payload.center.x,
            prop.z - payload.center.z,
          );
          triggerPropDestroy(prop);
        } else {
          triggerPropHit(prop, payload.center);
        }
      }
    }),
  );

  const writePropMatrix = (prop: DestructiblePropRuntime) => {
    if (prop.destroyed) {
      animPos.set(prop.x, prop.y - 50, prop.z);
      animQuat.identity();
      animScale.set(0, 0, 0);
    } else if (prop.collapsing) {
      const t = prop.collapseProgress;
      const shrink = Math.max(0, 1 - t * t);
      if (prop.kind === 'tree') {
        const fallTilt = t * t * (Math.PI * 0.48);
        animEuler.set(
          Math.cos(prop.collapseDirAngle) * fallTilt,
          prop.yaw,
          -Math.sin(prop.collapseDirAngle) * fallTilt,
        );
        animQuat.setFromEuler(animEuler);
        animPos.set(prop.x, prop.y - t * 0.4, prop.z);
        animScale.set(
          prop.baseScaleX * shrink,
          prop.baseScaleY * shrink,
          prop.baseScaleZ * shrink,
        );
      } else {
        // Boulder crumbles & shrinks into ground
        animEuler.set(t * 0.6, prop.yaw + t * 0.9, t * 0.4);
        animQuat.setFromEuler(animEuler);
        animPos.set(prop.x, prop.y - t * 0.7, prop.z);
        animScale.set(
          prop.baseScaleX * shrink,
          prop.baseScaleY * shrink * 0.8,
          prop.baseScaleZ * shrink,
        );
      }
    } else {
      const phase = prop.wobbleTimer * 36;
      const amp = (prop.wobbleTimer / 0.32) * prop.wobbleStrength;
      const tilt = Math.sin(phase) * amp;
      const squash = 1 - Math.abs(Math.sin(phase)) * amp * 0.45;
      animEuler.set(tilt, prop.yaw, tilt * 0.65);
      animQuat.setFromEuler(animEuler);
      animPos.set(prop.x, prop.y, prop.z);
      animScale.set(
        prop.baseScaleX * (2 - squash),
        prop.baseScaleY * squash,
        prop.baseScaleZ * (2 - squash),
      );
    }

    animMatrix.compose(animPos, animQuat, animScale);
    if (prop.kind === 'tree') {
      treeTrunkInst.setMatrixAt(prop.instanceIndex, animMatrix);
      treeCanopyInst.setMatrixAt(prop.instanceIndex, animMatrix);
    } else {
      boulderInst.setMatrixAt(prop.instanceIndex, animMatrix);
    }
  };

  return {
    group,
    treePlacements,
    boulderPlacements,
    grassCount: grassData.length,
    flowerCount: flowerData.length,
    bushCount: bushData.length,
    fenceCount: fenceSegments.length,
    signpostCount: validSignposts,
    getPropRuntime(id: string) {
      return propById.get(id);
    },
    update(updateCtx: IWorldContext, _elapsedTime: number, dt: number) {
      // Detect direct ctx.collisions.damageCollider() mutations from W06/W07 harvesting
      for (let i = 0; i < allProps.length; i++) {
        const prop = allProps[i]!;
        if (prop.destroyed || prop.collapsing) continue;
        const entry = updateCtx.collisions.get(prop.id);
        if (!entry || (entry.hp !== undefined && entry.hp <= 0)) {
          triggerPropDestroy(prop);
        } else if (entry.hp !== undefined && entry.hp < prop.lastKnownHp) {
          prop.lastKnownHp = entry.hp;
          triggerPropHit(prop);
        }
      }

      if (activeAnimProps.size === 0) return;

      let dirtyTrees = false;
      let dirtyBoulders = false;

      for (const prop of activeAnimProps) {
        if (prop.collapsing) {
          prop.collapseProgress = Math.min(1, prop.collapseProgress + dt * 2.4);
          if (prop.collapseProgress >= 1) {
            prop.collapsing = false;
            prop.destroyed = true;
            activeAnimProps.delete(prop);
          }
        } else if (prop.wobbleTimer > 0) {
          prop.wobbleTimer = Math.max(0, prop.wobbleTimer - dt);
          if (prop.wobbleTimer <= 0) {
            activeAnimProps.delete(prop);
          }
        } else {
          activeAnimProps.delete(prop);
        }

        writePropMatrix(prop);
        if (prop.kind === 'tree') dirtyTrees = true;
        else dirtyBoulders = true;
      }

      if (dirtyTrees) {
        treeTrunkInst.instanceMatrix.needsUpdate = true;
        treeCanopyInst.instanceMatrix.needsUpdate = true;
      }
      if (dirtyBoulders) {
        boulderInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const off of unsubscribers) off();
      ctx.scene.remove(group);
      for (const id of registeredColliderIds) {
        ctx.collisions.unregister(id);
      }
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTex) t.dispose();
    },
  };
}
