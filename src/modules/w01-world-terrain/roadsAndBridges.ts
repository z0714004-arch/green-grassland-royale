import * as THREE from 'three';
import {
  GOAT_VILLAGE_SITES,
  POI_BY_ID,
  WATER_LEVEL,
  WOLF_CASTLE_SITES,
  riverCenterZAtX,
  sampleTerrainHeight,
  type ColliderEntry,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';
import {
  createProceduralCanvasTexture,
  mergeBufferGeometries,
  tintGeometry,
} from './geometryUtils';

export type RoadSurface = 'dirt' | 'cobble' | 'wolf_trail';

export interface RoadSegment {
  readonly id: string;
  readonly surface: RoadSurface;
  readonly halfWidth: number;
  readonly points: readonly Readonly<{ x: number; z: number }>[];
}

export interface BridgeSpec {
  readonly id: string;
  readonly name: string;
  readonly style: 'wooden_market' | 'stone_arch' | 'wolf_rickety';
  readonly riverX: number;
  readonly halfLength: number;
  readonly width: number;
  readonly archLift: number;
}

export interface BridgeInstanceInfo {
  readonly spec: BridgeSpec;
  readonly center: Vec3;
  readonly dirX: number;
  readonly dirZ: number;
  readonly start: Vec3;
  readonly end: Vec3;
  readonly deckYAtCenter: number;
  readonly colliderIds: readonly string[];
}

export interface RoadsAndBridgesHandle {
  readonly group: THREE.Group;
  readonly bridges: readonly BridgeInstanceInfo[];
  readonly colliderIds: readonly string[];
  update(elapsedTime: number): void;
  dispose(): void;
}

/**
 * Three iconic crossing bridges across Qingqing River.
 * Each site was surveyed against frozen sampleTerrainHeight(x, z) so both banks
 * sit solidly above WATER_LEVEL and outside every POI's flatRadius.
 */
export const BRIDGE_SPECS: readonly BridgeSpec[] = [
  {
    id: 'w01-bridge-central-wood',
    name: 'Central Wooden Market Bridge',
    style: 'wooden_market',
    riverX: 72,
    halfLength: 25,
    width: 7.4,
    archLift: 2.1,
  },
  {
    id: 'w01-bridge-north-stone',
    name: 'Northern Stone Arch Bridge',
    style: 'stone_arch',
    riverX: 195,
    halfLength: 26,
    width: 7.8,
    archLift: 2.8,
  },
  {
    id: 'w01-bridge-south-wolf',
    name: 'Southern Rickety Wolf Bridge',
    style: 'wolf_rickety',
    riverX: -285,
    halfLength: 25,
    width: 6.4,
    archLift: 1.4,
  },
] as const;

function computeBridgeGeometryBasis(spec: BridgeSpec): {
  cx: number;
  cz: number;
  nx: number;
  nz: number;
  startX: number;
  startZ: number;
  startY: number;
  endX: number;
  endZ: number;
  endY: number;
} {
  const cx = spec.riverX;
  const cz = riverCenterZAtX(cx);
  const slope = (riverCenterZAtX(cx + 1) - riverCenterZAtX(cx - 1)) * 0.5;
  const len = Math.hypot(1, slope) || 1;
  // Unit vector perpendicular to river centerline (from NW bank -> SE bank)
  const nx = -slope / len;
  const nz = 1 / len;

  const startX = cx - nx * spec.halfLength;
  const startZ = cz - nz * spec.halfLength;
  const endX = cx + nx * spec.halfLength;
  const endZ = cz + nz * spec.halfLength;

  const startY = Math.max(WATER_LEVEL + 1.2, sampleTerrainHeight(startX, startZ));
  const endY = Math.max(WATER_LEVEL + 1.2, sampleTerrainHeight(endX, endZ));

  return { cx, cz, nx, nz, startX, startZ, startY, endX, endZ, endY };
}

const centralBasis = computeBridgeGeometryBasis(BRIDGE_SPECS[0]!);
const northBasis = computeBridgeGeometryBasis(BRIDGE_SPECS[1]!);
const southBasis = computeBridgeGeometryBasis(BRIDGE_SPECS[2]!);

/**
 * Deterministic stylized road network connecting Goat Village, Wolf Castle,
 * all secondary POIs, and the 3 Qingqing River bridges.
 */
export const ROAD_NETWORK: readonly RoadSegment[] = [
  // 1. Goat Village Main Gate -> Central Meadow -> River Market -> Central Bridge -> Wolf Castle
  {
    id: 'road-main-east-west',
    surface: 'cobble',
    halfWidth: 4.8,
    points: [
      { x: GOAT_VILLAGE_SITES.mainGate.x + 8, z: GOAT_VILLAGE_SITES.mainGate.z },
      { x: -78, z: -92 },
      { x: -55, z: -55 },
      { x: -22, z: -26 },
      { x: POI_BY_ID.river_market.center.x, z: POI_BY_ID.river_market.center.z },
      { x: centralBasis.startX, z: centralBasis.startZ },
      { x: centralBasis.endX, z: centralBasis.endZ },
      { x: 112, z: 22 },
      { x: 138, z: 82 },
      { x: WOLF_CASTLE_SITES.drawbridge.x - 10, z: WOLF_CASTLE_SITES.drawbridge.z - 8 },
    ],
  },
  // 2. Goat Village -> Central Meadow -> Windmill Farm
  {
    id: 'road-west-meadow-farm',
    surface: 'dirt',
    halfWidth: 4.2,
    points: [
      { x: -120, z: -52 },
      { x: -82, z: -12 },
      { x: POI_BY_ID.central_meadow.center.x, z: POI_BY_ID.central_meadow.center.z },
      { x: -92, z: 96 },
      { x: -162, z: 146 },
      { x: POI_BY_ID.windmill_farm.center.x, z: POI_BY_ID.windmill_farm.center.z },
    ],
  },
  // 3. Windmill Farm -> Southern Wolf Bridge -> Wolf Outpost -> Wolf Castle
  {
    id: 'road-south-wolf-flank',
    surface: 'wolf_trail',
    halfWidth: 4.0,
    points: [
      { x: POI_BY_ID.windmill_farm.center.x - 24, z: POI_BY_ID.windmill_farm.center.z + 28 },
      { x: southBasis.startX, z: southBasis.startZ },
      { x: southBasis.endX, z: southBasis.endZ },
      { x: -215, z: 298 },
      { x: -108, z: 304 },
      { x: -12, z: 282 },
      { x: POI_BY_ID.wolf_outpost.center.x, z: POI_BY_ID.wolf_outpost.center.z },
      { x: 118, z: 236 },
      { x: 162, z: 198 },
    ],
  },
  // 4. Goat Village -> Cliff Observatory -> Mushroom Camp
  {
    id: 'road-north-highlands',
    surface: 'dirt',
    halfWidth: 3.9,
    points: [
      { x: -140, z: -176 },
      { x: -104, z: -228 },
      { x: POI_BY_ID.cliff_observatory.center.x, z: POI_BY_ID.cliff_observatory.center.z },
      { x: 46, z: -268 },
      { x: 118, z: -232 },
      { x: POI_BY_ID.mushroom_camp.center.x, z: POI_BY_ID.mushroom_camp.center.z },
    ],
  },
  // 5. Mushroom Camp -> Northern Stone Arch Bridge -> Wolf Castle East Trail
  {
    id: 'road-east-stone-bridge',
    surface: 'cobble',
    halfWidth: 4.3,
    points: [
      { x: POI_BY_ID.mushroom_camp.center.x, z: POI_BY_ID.mushroom_camp.center.z },
      { x: northBasis.startX, z: northBasis.startZ },
      { x: northBasis.endX, z: northBasis.endZ },
      { x: 248, z: -56 },
      { x: 266, z: 28 },
      { x: 246, z: 108 },
    ],
  },
  // 6. River Market -> Northern Stone Bridge Riverside Trail
  {
    id: 'road-riverside-north',
    surface: 'dirt',
    halfWidth: 3.4,
    points: [
      { x: POI_BY_ID.river_market.center.x + 12, z: POI_BY_ID.river_market.center.z - 22 },
      { x: 86, z: -86 },
      { x: 138, z: -124 },
      { x: northBasis.startX, z: northBasis.startZ },
    ],
  },
] as const;

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

export interface RoadSample {
  /** 0 = off road, 1 = dead center on road */
  readonly blend: number;
  readonly distance: number;
  readonly surface: RoadSurface;
}

/**
 * Evaluates closest road proximity & surface type at world (x, z).
 * Used both by terrainMesh.ts (zero-z-fighting road texturing) and foliageSystem.ts
 * (strictly excluding trees/rocks from roads).
 */
export function sampleRoadProximity(x: number, z: number): RoadSample {
  let bestDist = Infinity;
  let bestHalfWidth = 4.0;
  let bestSurface: RoadSurface = 'dirt';

  for (const road of ROAD_NETWORK) {
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const dSq = pointToSegmentDistSq(x, z, a.x, a.z, b.x, b.z);
      const d = Math.sqrt(dSq);
      if (d < bestDist) {
        bestDist = d;
        bestHalfWidth = road.halfWidth;
        bestSurface = road.surface;
      }
    }
  }

  const edgeOuter = bestHalfWidth + 2.2;
  if (bestDist >= edgeOuter) {
    return { blend: 0, distance: bestDist, surface: bestSurface };
  }
  if (bestDist <= bestHalfWidth * 0.65) {
    return { blend: 1, distance: bestDist, surface: bestSurface };
  }
  const t = (bestDist - bestHalfWidth * 0.65) / (edgeOuter - bestHalfWidth * 0.65);
  const blend = 1 - t * t * (3 - 2 * t);
  return { blend, distance: bestDist, surface: bestSurface };
}

/**
 * Evaluates the walkable deck elevation at normalized parameter u in [-1, 1]
 * along a bridge span.
 */
function bridgeDeckY(
  startY: number,
  endY: number,
  archLift: number,
  u: number,
): number {
  const t = (u + 1) * 0.5;
  const linear = startY + (endY - startY) * t;
  const arch = Math.cos(u * Math.PI * 0.5) * archLift;
  return linear + arch;
}

/**
 * Builds the 3 iconic crossing bridges across Qingqing River with merged stylized
 * geometry (<= 4 draw calls total for all 3 bridges + lanterns) and registers
 * segmented walkable AABB colliders into ctx.collisions.
 */
export function buildRoadsAndBridges(ctx: IWorldContext): RoadsAndBridgesHandle {
  const group = new THREE.Group();
  group.name = 'w01-roads-and-bridges';

  const woodParts: THREE.BufferGeometry[] = [];
  const stoneParts: THREE.BufferGeometry[] = [];
  const metalParts: THREE.BufferGeometry[] = [];
  const lanternGlowParts: THREE.BufferGeometry[] = [];

  const bridges: BridgeInstanceInfo[] = [];
  const allColliderIds: string[] = [];

  const tmpMatrix = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const upVec = new THREE.Vector3(0, 1, 0);

  const pushBox = (
    target: THREE.BufferGeometry[],
    w: number,
    h: number,
    d: number,
    pos: THREE.Vector3,
    yaw: number,
    pitch: number,
    colorHex: number,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
    tmpQuat.setFromEuler(euler);
    tmpMatrix.compose(pos, tmpQuat, tmpScale);
    g.applyMatrix4(tmpMatrix);
    tintGeometry(g, colorHex);
    target.push(g);
  };

  const pushCylinder = (
    target: THREE.BufferGeometry[],
    rTop: number,
    rBot: number,
    h: number,
    radialSegs: number,
    pos: THREE.Vector3,
    colorHex: number,
  ) => {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, radialSegs);
    g.translate(pos.x, pos.y, pos.z);
    tintGeometry(g, colorHex);
    target.push(g);
  };

  for (const spec of BRIDGE_SPECS) {
    const basis = computeBridgeGeometryBasis(spec);
    const yaw = Math.atan2(basis.nx, basis.nz);
    const spanLen = spec.halfLength * 2;
    const perpX = -basis.nz;
    const perpZ = basis.nx;

    const colliderIds: string[] = [];

    // 1. Register 10 overlapping walkable deck AABB segments so diagonal crossing
    //    supports smooth walking and accurate raycast/AABB checks everywhere.
    const colliderSegs = 10;
    const segStep = spanLen / colliderSegs;
    for (let i = 0; i < colliderSegs; i++) {
      const u0 = -1 + (i / colliderSegs) * 2;
      const u1 = -1 + ((i + 1) / colliderSegs) * 2;
      const uMid = (u0 + u1) * 0.5;
      const distAlong = uMid * spec.halfLength;
      const segX = basis.cx + basis.nx * distAlong;
      const segZ = basis.cz + basis.nz * distAlong;
      const deckY = bridgeDeckY(basis.startY, basis.endY, spec.archLift, uMid);

      // Compute tight axis-aligned envelope covering the rotated deck slice
      const halfAlong = segStep * 0.58;
      const halfAcross = spec.width * 0.52;
      const extentX =
        Math.abs(basis.nx) * halfAlong + Math.abs(perpX) * halfAcross;
      const extentZ =
        Math.abs(basis.nz) * halfAlong + Math.abs(perpZ) * halfAcross;

      const cid = `${spec.id}-deck-${i}`;
      const entry: ColliderEntry = {
        id: cid,
        tag: 'building_static',
        ownerWindow: 'w01',
        material: spec.style === 'stone_arch' ? 'stone' : 'wood',
        aabb: {
          minX: segX - extentX,
          maxX: segX + extentX,
          minY: deckY - 1.2,
          maxY: deckY + 0.12,
          minZ: segZ - extentZ,
          maxZ: segZ + extentZ,
        },
        userData: {
          bridgeId: spec.id,
          bridgeStyle: spec.style,
          segmentIndex: i,
        },
      };
      ctx.collisions.register(entry);
      colliderIds.push(cid);
      allColliderIds.push(cid);
    }

    // 2. Build stylized 3D bridge visual geometry matching the exact deck profile
    const plankCount = spec.style === 'stone_arch' ? 14 : 26;
    const plankLen = spanLen / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const u = -1 + ((i + 0.5) / plankCount) * 2;
      const uPrev = -1 + (i / plankCount) * 2;
      const uNext = -1 + ((i + 1) / plankCount) * 2;
      const yMid = bridgeDeckY(basis.startY, basis.endY, spec.archLift, u);
      const yPrev = bridgeDeckY(basis.startY, basis.endY, spec.archLift, uPrev);
      const yNext = bridgeDeckY(basis.startY, basis.endY, spec.archLift, uNext);
      const pitch = -Math.atan2(yNext - yPrev, plankLen);

      const distAlong = u * spec.halfLength;
      const px = basis.cx + basis.nx * distAlong;
      const pz = basis.cz + basis.nz * distAlong;

      if (spec.style === 'wooden_market') {
        const shade = i % 2 === 0 ? 0xb8763e : 0xa36430;
        tmpPos.set(px, yMid - 0.18, pz);
        pushBox(
          woodParts,
          spec.width,
          0.36,
          plankLen * 0.92,
          tmpPos,
          yaw,
          pitch,
          shade,
        );
        // Longitudinal side curb beams
        for (const side of [-1, 1]) {
          tmpPos.set(
            px + perpX * side * (spec.width * 0.46),
            yMid + 0.12,
            pz + perpZ * side * (spec.width * 0.46),
          );
          pushBox(
            woodParts,
            0.42,
            0.34,
            plankLen * 1.04,
            tmpPos,
            yaw,
            pitch,
            0x7c4a21,
          );
        }
      } else if (spec.style === 'stone_arch') {
        const shade = i % 2 === 0 ? 0xa8a29e : 0x96918d;
        tmpPos.set(px, yMid - 0.45, pz);
        pushBox(
          stoneParts,
          spec.width,
          0.9,
          plankLen * 1.04,
          tmpPos,
          yaw,
          pitch,
          shade,
        );
        // Low crenellated stone parapets along both sides
        for (const side of [-1, 1]) {
          tmpPos.set(
            px + perpX * side * (spec.width * 0.47),
            yMid + 0.55,
            pz + perpZ * side * (spec.width * 0.47),
          );
          pushBox(
            stoneParts,
            0.55,
            1.15,
            plankLen * 1.05,
            tmpPos,
            yaw,
            pitch,
            0x87837e,
          );
        }
      } else {
        // Wolf rickety bridge: dark weathered planks with slight stylized stagger
        const wobbleYaw = yaw + Math.sin(i * 2.7) * 0.04;
        const shade = i % 3 === 0 ? 0x57483e : i % 3 === 1 ? 0x463a33 : 0x625045;
        tmpPos.set(px, yMid - 0.14, pz);
        pushBox(
          woodParts,
          spec.width * (0.94 + (i % 3) * 0.03),
          0.28,
          plankLen * 0.84,
          tmpPos,
          wobbleYaw,
          pitch,
          shade,
        );
      }
    }

    // 3. Support piers descending firmly into the riverbed + railings + lanterns
    const pierUs = [-0.88, -0.44, 0, 0.44, 0.88];
    for (let pi = 0; pi < pierUs.length; pi++) {
      const u = pierUs[pi]!;
      const distAlong = u * spec.halfLength;
      const px = basis.cx + basis.nx * distAlong;
      const pz = basis.cz + basis.nz * distAlong;
      const deckY = bridgeDeckY(basis.startY, basis.endY, spec.archLift, u);
      const bedY = WATER_LEVEL - 4.2;
      const pierH = Math.max(2, deckY - bedY);

      for (const side of [-1, 1]) {
        const sx = px + perpX * side * (spec.width * 0.44);
        const sz = pz + perpZ * side * (spec.width * 0.44);

        if (spec.style === 'stone_arch') {
          tmpPos.set(sx, bedY + pierH * 0.5, sz);
          pushBox(stoneParts, 1.5, pierH, 2.2, tmpPos, yaw, 0, 0x78716c);
          // Ornamental stone pillar cap
          tmpPos.set(sx, deckY + 1.35, sz);
          pushBox(stoneParts, 0.85, 0.7, 0.85, tmpPos, yaw, 0, 0xb8b2ab);
        } else if (spec.style === 'wooden_market') {
          // Timber pilings + railing posts
          tmpPos.set(sx, bedY + pierH * 0.5, sz);
          pushCylinder(woodParts, 0.34, 0.42, pierH, 7, tmpPos, 0x6b3e1b);
          tmpPos.set(sx, deckY + 0.95, sz);
          pushCylinder(woodParts, 0.16, 0.18, 1.9, 6, tmpPos, 0x854d23);
        } else {
          // Wolf territory jagged posts & iron spikes
          tmpPos.set(sx, bedY + pierH * 0.5, sz);
          pushCylinder(woodParts, 0.28, 0.36, pierH, 6, tmpPos, 0x3b312c);
          tmpPos.set(sx, deckY + 1.05, sz);
          pushCylinder(woodParts, 0.12, 0.18, 2.1, 5, tmpPos, 0x4b3d37);
          // Iron wolf spike cap
          const spike = new THREE.ConeGeometry(0.16, 0.55, 5);
          spike.translate(sx, deckY + 2.35, sz);
          tintGeometry(spike, 0x334155);
          metalParts.push(spike);
        }

        // Lanterns / torches on outer & center piers
        if (pi === 0 || pi === 2 || pi === 4) {
          const ly = deckY + (spec.style === 'stone_arch' ? 2.1 : 2.25);
          tmpPos.set(sx, ly, sz);
          if (spec.style === 'wolf_rickety') {
            const flame = new THREE.OctahedronGeometry(0.32, 0);
            flame.translate(sx, ly + 0.25, sz);
            tintGeometry(flame, 0xc084fc);
            lanternGlowParts.push(flame);
          } else {
            // Lantern cap + warm glowing core
            const cap = new THREE.ConeGeometry(0.34, 0.28, 6);
            cap.translate(sx, ly + 0.34, sz);
            tintGeometry(cap, 0x334155);
            metalParts.push(cap);

            const bulb = new THREE.BoxGeometry(0.34, 0.44, 0.34);
            bulb.translate(sx, ly, sz);
            tintGeometry(bulb, 0xfef08a);
            lanternGlowParts.push(bulb);
          }
        }
      }

      // Cross-beam under deck at each pier
      if (spec.style !== 'stone_arch') {
        tmpPos.set(px, deckY - 0.55, pz);
        pushBox(
          woodParts,
          spec.width + 0.6,
          0.42,
          0.46,
          tmpPos,
          yaw,
          0,
          spec.style === 'wooden_market' ? 0x6b3e1b : 0x3b312c,
        );
      }
    }

    // 4. Handrails connecting pier posts for wooden & wolf bridges
    if (spec.style !== 'stone_arch') {
      for (let pi = 0; pi < pierUs.length - 1; pi++) {
        const uA = pierUs[pi]!;
        const uB = pierUs[pi + 1]!;
        const ax = basis.cx + basis.nx * (uA * spec.halfLength);
        const az = basis.cz + basis.nz * (uA * spec.halfLength);
        const ay = bridgeDeckY(basis.startY, basis.endY, spec.archLift, uA);
        const bx = basis.cx + basis.nx * (uB * spec.halfLength);
        const bz = basis.cz + basis.nz * (uB * spec.halfLength);
        const by = bridgeDeckY(basis.startY, basis.endY, spec.archLift, uB);

        const segVec = new THREE.Vector3(bx - ax, by - ay, bz - az);
        const segLen = segVec.length();
        const railPitch = -Math.atan2(by - ay, Math.hypot(bx - ax, bz - az));

        for (const side of [-1, 1]) {
          const rx = (ax + bx) * 0.5 + perpX * side * (spec.width * 0.44);
          const rz = (az + bz) * 0.5 + perpZ * side * (spec.width * 0.44);
          const ry = (ay + by) * 0.5 + 1.35;
          tmpPos.set(rx, ry, rz);
          pushBox(
            spec.style === 'wooden_market' ? woodParts : metalParts,
            0.16,
            0.16,
            segLen,
            tmpPos,
            yaw,
            railPitch,
            spec.style === 'wooden_market' ? 0x9a5b28 : 0x78716c,
          );
        }
      }
    }

    // 5. Arch keystone & side arch ribs for Northern Stone Arch Bridge
    if (spec.style === 'stone_arch') {
      const archSegs = 12;
      for (let i = 0; i < archSegs; i++) {
        const u = -0.82 + ((i + 0.5) / archSegs) * 1.64;
        const distAlong = u * spec.halfLength;
        const px = basis.cx + basis.nx * distAlong;
        const pz = basis.cz + basis.nz * distAlong;
        const archY =
          WATER_LEVEL +
          0.6 +
          Math.cos((u / 0.85) * Math.PI * 0.5) * (spec.archLift + 5.2);
        for (const side of [-1, 1]) {
          tmpPos.set(
            px + perpX * side * (spec.width * 0.45),
            archY,
            pz + perpZ * side * (spec.width * 0.45),
          );
          pushBox(stoneParts, 0.72, 1.1, 3.6, tmpPos, yaw, 0, 0x6b6763);
        }
      }
    }

    // Keep unused upVec referenced cleanly if needed for future upgrades
    void upVec;

    const deckYAtCenter = bridgeDeckY(
      basis.startY,
      basis.endY,
      spec.archLift,
      0,
    );
    bridges.push({
      spec,
      center: { x: basis.cx, y: deckYAtCenter, z: basis.cz },
      dirX: basis.nx,
      dirZ: basis.nz,
      start: { x: basis.startX, y: basis.startY, z: basis.startZ },
      end: { x: basis.endX, y: basis.endY, z: basis.endZ },
      deckYAtCenter,
      colliderIds,
    });
  }

  // Merge all bridge meshes by material -> ONLY 4 draw calls total for all 3 bridges!
  const woodTex = createProceduralCanvasTexture(
    128,
    128,
    (c, w, h) => {
      c.fillStyle = '#d4b896';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#b99770';
      for (let y = 0; y < h; y += 16) {
        c.fillRect(0, y, w, 3);
      }
      c.fillStyle = 'rgba(70,40,15,0.14)';
      for (let i = 0; i < 40; i++) {
        c.fillRect((i * 29) % w, (i * 19) % h, 26, 2);
      }
    },
    { repeatX: 2, repeatY: 2 },
  );

  const stoneTex = createProceduralCanvasTexture(
    128,
    128,
    (c, w, h) => {
      c.fillStyle = '#d6d3d1';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(60,55,50,0.28)';
      c.lineWidth = 2;
      for (let row = 0; row < 4; row++) {
        const y = row * 32;
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
        const offset = (row % 2) * 32;
        for (let col = 0; col < 3; col++) {
          const x = (col * 64 + offset) % w;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x, y + 32);
          c.stroke();
        }
      }
    },
    { repeatX: 2, repeatY: 2 },
  );

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  if (woodParts.length > 0) {
    const geo = mergeBufferGeometries(woodParts);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.04,
    });
    if (woodTex) mat.map = woodTex;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'w01-bridges-wood';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  }

  if (stoneParts.length > 0) {
    const geo = mergeBufferGeometries(stoneParts);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.05,
    });
    if (stoneTex) mat.map = stoneTex;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'w01-bridges-stone';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  }

  if (metalParts.length > 0) {
    const geo = mergeBufferGeometries(metalParts);
    const mat = getStylizedMaterial('w01-bridge-metal', {
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.65,
    }).clone();
    mat.vertexColors = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'w01-bridges-metal';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(mat);
  }

  let lanternMat: THREE.MeshStandardMaterial | null = null;
  if (lanternGlowParts.length > 0) {
    const geo = mergeBufferGeometries(lanternGlowParts);
    lanternMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: new THREE.Color(0xffd275),
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(geo, lanternMat);
    mesh.name = 'w01-bridges-lanterns';
    group.add(mesh);
    disposableGeos.push(geo);
    disposableMats.push(lanternMat);
  }

  ctx.scene.add(group);

  return {
    group,
    bridges,
    colliderIds: allColliderIds,
    update(elapsedTime: number) {
      if (lanternMat) {
        lanternMat.emissiveIntensity =
          1.05 + Math.sin(elapsedTime * 3.4) * 0.18;
      }
    },
    dispose() {
      ctx.scene.remove(group);
      for (const cid of allColliderIds) {
        ctx.collisions.unregister(cid);
      }
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      woodTex?.dispose();
      stoneTex?.dispose();
    },
  };
}
