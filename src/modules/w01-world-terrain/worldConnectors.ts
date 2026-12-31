import * as THREE from 'three';
import {
  WATER_LEVEL,
  sampleTerrainHeight,
  type IWorldContext,
  type LaunchPadAnchor,
  type ZiplineAnchor,
} from '@contracts/index';
import { SeededRandom } from '@core/index';
import {
  isInsideAnyPOIFlatRadius,
  mergeBufferGeometries,
  tintGeometry,
} from './geometryUtils';

export interface WorldConnectorsHandle {
  readonly group: THREE.Group;
  readonly ziplines: readonly ZiplineAnchor[];
  readonly launchPads: readonly LaunchPadAnchor[];
  update(elapsedTime: number, dt: number): void;
  dispose(): void;
}

interface ZiplineDef {
  readonly id: string;
  readonly startX: number;
  readonly startZ: number;
  readonly endX: number;
  readonly endZ: number;
  readonly towerHeight: number;
}

interface BounceMushroomDef {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly impulseY: number;
  readonly impulseX: number;
  readonly impulseZ: number;
}

/**
 * 6 Scenic tactical ziplines connecting elevated ridges & river bluffs.
 * Every endpoint is strictly outside all POI flatRadius boundaries.
 */
const ZIPLINE_DEFS: readonly ZiplineDef[] = [
  // 1. Cliff Observatory Ridge -> Goat Village Northern Outskirts
  { id: 'w01-zip-cliff-to-village', startX: -64, startZ: -268, endX: -124, endZ: -186, towerHeight: 6.2 },
  // 2. Cliff Observatory East Spur -> Mushroom Forest Outskirts
  { id: 'w01-zip-cliff-to-mushroom', startX: 8, startZ: -266, endX: 132, endZ: -212, towerHeight: 6.0 },
  // 3. River Bluff Express (NW Bank -> SE Highland Ridge toward Wolf Castle)
  { id: 'w01-zip-river-express', startX: 98, startZ: -92, endX: 158, endZ: -22, towerHeight: 5.8 },
  // 4. Wolf Crag Ridge -> Wolf Outpost Overlook
  { id: 'w01-zip-wolf-ridge', startX: 134, startZ: 196, endX: 92, endZ: 242, towerHeight: 5.5 },
  // 5. Windmill Highlands -> Central Meadow South Ridge
  { id: 'w01-zip-windmill-meadow', startX: -176, startZ: 148, endX: -88, endZ: 68, towerHeight: 5.6 },
  // 6. Northern Gorge Scenic Zipline (Mushroom East -> Wolf Castle North Ridge)
  { id: 'w01-zip-east-gorge', startX: 236, startZ: -148, endX: 256, endZ: -28, towerHeight: 6.0 },
];

/**
 * 8 Bouncy Grassland Mushrooms registered into ctx.launchPads for vertical traversal!
 * Every mushroom sits cleanly outside all POI flatRadius zones.
 */
const BOUNCE_MUSHROOM_DEFS: readonly BounceMushroomDef[] = [
  { id: 'w01-pad-meadow-north', x: -52, z: -12, impulseX: 4, impulseY: 22, impulseZ: -6 },
  { id: 'w01-pad-meadow-east', x: -4, z: 48, impulseX: 7, impulseY: 23, impulseZ: 3 },
  { id: 'w01-pad-village-south', x: -168, z: -30, impulseX: 0, impulseY: 21, impulseZ: 8 },
  { id: 'w01-pad-river-northbank', x: 52, z: -56, impulseX: 6, impulseY: 23, impulseZ: 6 },
  { id: 'w01-pad-mushroom-edge', x: 144, z: -166, impulseX: -6, impulseY: 24, impulseZ: -5 },
  { id: 'w01-pad-cliff-ascent', x: -64, z: -222, impulseX: 5, impulseY: 26, impulseZ: -10 },
  { id: 'w01-pad-wolf-flank', x: 128, z: 122, impulseX: 8, impulseY: 24, impulseZ: 6 },
  { id: 'w01-pad-windmill-crest', x: -176, z: 186, impulseX: 8, impulseY: 22, impulseZ: -5 },
];

const POLLEN_COUNT = 220;
const EMBER_COUNT = 140;

function buildMushroomCapGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cap = new THREE.SphereGeometry(1.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  cap.scale(1.05, 0.72, 1.05);
  cap.translate(0, 0.95, 0);
  tintGeometry(cap, 0xef4444);
  parts.push(cap);

  // Cream polka-dot spots on the cartoon mushroom cap
  const spots: ReadonlyArray<[number, number, number, number]> = [
    [0, 2.08, 0, 0.42],
    [0.95, 1.68, 0.42, 0.34],
    [-0.88, 1.72, 0.55, 0.32],
    [0.32, 1.74, -0.96, 0.34],
    [-0.74, 1.62, -0.72, 0.3],
    [1.18, 1.28, -0.58, 0.28],
    [-1.22, 1.3, 0.12, 0.28],
  ];
  for (const [sx, sy, sz, sr] of spots) {
    const dot = new THREE.SphereGeometry(sr, 7, 6);
    dot.scale(1.0, 0.55, 1.0);
    dot.translate(sx, sy, sz);
    tintGeometry(dot, 0xfef3c7);
    parts.push(dot);
  }
  return mergeBufferGeometries(parts);
}

function buildMushroomStalkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stalk = new THREE.CylinderGeometry(0.62, 0.88, 1.15, 10);
  stalk.translate(0, 0.55, 0);
  tintGeometry(stalk, 0xfde68a);
  parts.push(stalk);

  const ring = new THREE.TorusGeometry(0.76, 0.12, 6, 12);
  ring.rotateX(Math.PI * 0.5);
  ring.translate(0, 0.96, 0);
  tintGeometry(ring, 0xfef9c3);
  parts.push(ring);

  return mergeBufferGeometries(parts);
}

/**
 * Builds M5 Tactical World Connectors & Ambient Atmosphere:
 * - 6 scenic ziplines registered in ctx.ziplineAnchors
 * - 8 bouncy grassland mushrooms registered in ctx.launchPads
 * - Floating golden meadow pollen motes & glowing Wolf Crag ash embers
 */
export function buildWorldConnectors(ctx: IWorldContext): WorldConnectorsHandle {
  const group = new THREE.Group();
  group.name = 'w01-world-connectors';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const ziplines: ZiplineAnchor[] = [];
  const launchPads: LaunchPadAnchor[] = [];

  // =========================================================================
  // 1. Scenic Ziplines (merged towers + catenary steel cables -> 2 draw calls)
  // =========================================================================
  const towerParts: THREE.BufferGeometry[] = [];
  const cableParts: THREE.BufferGeometry[] = [];

  for (const def of ZIPLINE_DEFS) {
    if (
      isInsideAnyPOIFlatRadius(def.startX, def.startZ, 3) ||
      isInsideAnyPOIFlatRadius(def.endX, def.endZ, 3)
    ) {
      continue;
    }

    const startGround = Math.max(WATER_LEVEL + 1, sampleTerrainHeight(def.startX, def.startZ));
    const endGround = Math.max(WATER_LEVEL + 1, sampleTerrainHeight(def.endX, def.endZ));

    const start = { x: def.startX, y: startGround + def.towerHeight, z: def.startZ };
    const end = { x: def.endX, y: endGround + def.towerHeight, z: def.endZ };

    const anchor: ZiplineAnchor = {
      id: def.id,
      start,
      end,
      ownerWindow: 'w01',
    };
    ctx.ziplineAnchors.push(anchor);
    ziplines.push(anchor);

    // Build stylized A-frame timber & iron pulley towers at both ends
    for (const pt of [
      { x: start.x, z: start.z, gy: startGround, topY: start.y },
      { x: end.x, z: end.z, gy: endGround, topY: end.y },
    ]) {
      const h = pt.topY - pt.gy;
      const pole = new THREE.CylinderGeometry(0.22, 0.34, h + 1.2, 7);
      pole.translate(pt.x, pt.gy + h * 0.5, pt.z);
      tintGeometry(pole, 0x7c4a21);
      towerParts.push(pole);

      const cap = new THREE.BoxGeometry(1.1, 0.42, 1.1);
      cap.translate(pt.x, pt.topY + 0.35, pt.z);
      tintGeometry(cap, 0xfacc15);
      towerParts.push(cap);

      const pulley = new THREE.CylinderGeometry(0.32, 0.32, 0.25, 8);
      pulley.rotateZ(Math.PI * 0.5);
      pulley.translate(pt.x, pt.topY, pt.z);
      tintGeometry(pulley, 0x334155);
      towerParts.push(pulley);
    }

    // Multi-segment catenary cable geometry
    const segs = 12;
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();
    const mat4 = new THREE.Matrix4();
    const unitScale = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const sag0 = Math.sin(t0 * Math.PI) * 1.4;
      const sag1 = Math.sin(t1 * Math.PI) * 1.4;

      vA.set(
        start.x + (end.x - start.x) * t0,
        start.y + (end.y - start.y) * t0 - sag0,
        start.z + (end.z - start.z) * t0,
      );
      vB.set(
        start.x + (end.x - start.x) * t1,
        start.y + (end.y - start.y) * t1 - sag1,
        start.z + (end.z - start.z) * t1,
      );
      dir.subVectors(vB, vA);
      const len = dir.length();
      if (len < 0.01) continue;
      mid.addVectors(vA, vB).multiplyScalar(0.5);
      quat.setFromUnitVectors(up, dir.normalize());
      mat4.compose(mid, quat, unitScale);

      const segGeo = new THREE.CylinderGeometry(0.08, 0.08, len + 0.08, 5);
      segGeo.applyMatrix4(mat4);
      tintGeometry(segGeo, 0xf8fafc);
      cableParts.push(segGeo);
    }
  }

  if (towerParts.length > 0) {
    const geo = mergeBufferGeometries(towerParts);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.12,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'w01-zipline-towers';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  }

  if (cableParts.length > 0) {
    const geo = mergeBufferGeometries(cableParts);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.75,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'w01-zipline-cables';
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  }

  // =========================================================================
  // 2. Bouncy Grassland Mushrooms (ctx.launchPads + 2 InstancedMeshes)
  // =========================================================================
  const mushroomCoords: Array<{ x: number; y: number; z: number; phase: number }> = [];
  for (let i = 0; i < BOUNCE_MUSHROOM_DEFS.length; i++) {
    const def = BOUNCE_MUSHROOM_DEFS[i]!;
    if (isInsideAnyPOIFlatRadius(def.x, def.z, 3)) continue;
    const y = Math.max(WATER_LEVEL + 0.8, sampleTerrainHeight(def.x, def.z));

    const pad: LaunchPadAnchor = {
      id: def.id,
      position: { x: def.x, y: y + 1.2, z: def.z },
      impulse: { x: def.impulseX, y: def.impulseY, z: def.impulseZ },
      ownerWindow: 'w01',
    };
    ctx.launchPads.push(pad);
    launchPads.push(pad);
    mushroomCoords.push({ x: def.x, y, z: def.z, phase: i * 0.85 });
  }

  const capGeo = buildMushroomCapGeometry();
  const stalkGeo = buildMushroomStalkGeometry();
  const capMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color(0x991b1b),
    emissiveIntensity: 0.16,
    roughness: 0.42,
    metalness: 0.04,
  });
  const stalkMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    metalness: 0.02,
  });

  const capInst = new THREE.InstancedMesh(
    capGeo,
    capMat,
    Math.max(1, mushroomCoords.length),
  );
  capInst.name = 'w01-bounce-mushroom-caps';
  capInst.castShadow = true;
  capInst.receiveShadow = true;

  const stalkInst = new THREE.InstancedMesh(
    stalkGeo,
    stalkMat,
    Math.max(1, mushroomCoords.length),
  );
  stalkInst.name = 'w01-bounce-mushroom-stalks';
  stalkInst.castShadow = true;
  stalkInst.receiveShadow = true;

  const m4 = new THREE.Matrix4();
  const vPos = new THREE.Vector3();
  const qId = new THREE.Quaternion();
  const vScale = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < mushroomCoords.length; i++) {
    const mc = mushroomCoords[i]!;
    vPos.set(mc.x, mc.y - 0.1, mc.z);
    m4.compose(vPos, qId, vScale);
    stalkInst.setMatrixAt(i, m4);
    capInst.setMatrixAt(i, m4);
  }
  stalkInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  group.add(stalkInst, capInst);
  disposableGeos.push(capGeo, stalkGeo);
  disposableMats.push(capMat, stalkMat);

  // =========================================================================
  // 3. Ambient Atmosphere Particles: Meadow Pollen Motes & Wolf Crag Embers
  // =========================================================================
  const rng = new SeededRandom(55005);

  // Golden floating pollen / dandelion motes across the central & western meadows
  const pollenPos = new Float32Array(POLLEN_COUNT * 3);
  const pollenBase = new Float32Array(POLLEN_COUNT * 4); // [bx, by, bz, phase]
  for (let i = 0; i < POLLEN_COUNT; i++) {
    const bx = rng.range(-360, 120);
    const bz = rng.range(-320, 260);
    const by = Math.max(WATER_LEVEL + 2.5, sampleTerrainHeight(bx, bz)) + rng.range(1.8, 18.0);
    const i4 = i * 4;
    pollenBase[i4] = bx;
    pollenBase[i4 + 1] = by;
    pollenBase[i4 + 2] = bz;
    pollenBase[i4 + 3] = rng.range(0, Math.PI * 2);

    const i3 = i * 3;
    pollenPos[i3] = bx;
    pollenPos[i3 + 1] = by;
    pollenPos[i3 + 2] = bz;
  }
  const pollenGeo = new THREE.BufferGeometry();
  const pollenAttr = new THREE.BufferAttribute(pollenPos, 3);
  pollenGeo.setAttribute('position', pollenAttr);
  const pollenMat = new THREE.PointsMaterial({
    color: 0xfef08a,
    size: 0.72,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
  pollenPoints.name = 'w01-meadow-pollen';
  group.add(pollenPoints);
  disposableGeos.push(pollenGeo);
  disposableMats.push(pollenMat);

  // Dark volcanic ash & glowing crimson embers in Wolf Crag (SE quadrant)
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  const emberBase = new Float32Array(EMBER_COUNT * 4); // [bx, groundY, bz, phase]
  for (let i = 0; i < EMBER_COUNT; i++) {
    const bx = rng.range(60, 420);
    const bz = rng.range(40, 420);
    const gy = Math.max(WATER_LEVEL + 1, sampleTerrainHeight(bx, bz));
    const i4 = i * 4;
    emberBase[i4] = bx;
    emberBase[i4 + 1] = gy;
    emberBase[i4 + 2] = bz;
    emberBase[i4 + 3] = rng.range(0, 1);

    const i3 = i * 3;
    emberPos[i3] = bx;
    emberPos[i3 + 1] = gy + 4;
    emberPos[i3 + 2] = bz;
  }
  const emberGeo = new THREE.BufferGeometry();
  const emberAttr = new THREE.BufferAttribute(emberPos, 3);
  emberGeo.setAttribute('position', emberAttr);
  const emberMat = new THREE.PointsMaterial({
    color: 0xfb7185,
    size: 0.85,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.name = 'w01-wolf-embers';
  group.add(emberPoints);
  disposableGeos.push(emberGeo);
  disposableMats.push(emberMat);

  ctx.scene.add(group);

  return {
    group,
    ziplines,
    launchPads,
    update(elapsedTime: number, dt: number) {
      // Gentle playful bouncy breathing on mushroom launch pads (0 allocations)
      for (let i = 0; i < mushroomCoords.length; i++) {
        const mc = mushroomCoords[i]!;
        const pulse = Math.sin(elapsedTime * 2.8 + mc.phase) * 0.06;
        vPos.set(mc.x, mc.y - 0.1, mc.z);
        vScale.set(1 + pulse, 1 - pulse * 0.85, 1 + pulse);
        m4.compose(vPos, qId, vScale);
        capInst.setMatrixAt(i, m4);
      }
      if (mushroomCoords.length > 0) {
        capInst.instanceMatrix.needsUpdate = true;
      }

      // Drift meadow pollen lazily in sunlight
      for (let i = 0; i < POLLEN_COUNT; i++) {
        const i4 = i * 4;
        const i3 = i * 3;
        const phase = pollenBase[i4 + 3]!;
        pollenPos[i3] = pollenBase[i4]! + Math.sin(elapsedTime * 0.55 + phase) * 3.2;
        pollenPos[i3 + 1] = pollenBase[i4 + 1]! + Math.sin(elapsedTime * 0.9 + phase * 1.7) * 1.4;
        pollenPos[i3 + 2] = pollenBase[i4 + 2]! + Math.cos(elapsedTime * 0.48 + phase) * 3.2;
      }
      pollenAttr.needsUpdate = true;

      // Rise volcanic embers in Wolf Crag
      for (let i = 0; i < EMBER_COUNT; i++) {
        const i4 = i * 4;
        const i3 = i * 3;
        let phase = emberBase[i4 + 3]! + dt * 0.14;
        if (phase >= 1) phase -= 1;
        emberBase[i4 + 3] = phase;

        emberPos[i3] = emberBase[i4]! + Math.sin(elapsedTime * 1.3 + i) * 2.4;
        emberPos[i3 + 1] = emberBase[i4 + 1]! + 1.0 + phase * 24.0;
        emberPos[i3 + 2] = emberBase[i4 + 2]! + Math.cos(elapsedTime * 1.1 + i) * 2.4;
      }
      emberAttr.needsUpdate = true;
    },
    dispose() {
      ctx.scene.remove(group);
      // Remove only W01's anchors from shared registries
      for (let i = ctx.ziplineAnchors.length - 1; i >= 0; i--) {
        if (ctx.ziplineAnchors[i]?.ownerWindow === 'w01') {
          ctx.ziplineAnchors.splice(i, 1);
        }
      }
      for (let i = ctx.launchPads.length - 1; i >= 0; i--) {
        if (ctx.launchPads[i]?.ownerWindow === 'w01') {
          ctx.launchPads.splice(i, 1);
        }
      }
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
