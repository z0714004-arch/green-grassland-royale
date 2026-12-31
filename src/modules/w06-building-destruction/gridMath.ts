import {
  BUILD_GRID_HEIGHT,
  BUILD_GRID_SIZE,
  sampleTerrainHeight,
  type AABB,
  type BuildMaterial,
  type BuildPieceKind,
  type BuildPieceState,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';

export type RotationQuarter = 0 | 1 | 2 | 3;

export const BUILD_MATERIAL_COST = 10;
export const WALL_THICKNESS = 0.28;
export const FLOOR_THICKNESS = 0.26;
export const RAMP_THICKNESS = 0.24;
export const ROOF_APEX_HEIGHT = 2.4;
export const FULL_EDIT_MASK = 0b111111111;

export interface MaterialSpec {
  readonly maxHp: number;
  readonly startHpRatio: number;
  readonly buildDurationSec: number;
  readonly baseColor: number;
  readonly accentColor: number;
  readonly roughness: number;
  readonly metalness: number;
  readonly harvestYieldBase: number;
}

export const MATERIAL_SPECS: Record<BuildMaterial, MaterialSpec> = {
  wood: {
    maxHp: 150,
    startHpRatio: 0.3,
    buildDurationSec: 1.2,
    baseColor: 0xc8925a,
    accentColor: 0x8b5a2b,
    roughness: 0.84,
    metalness: 0.05,
    harvestYieldBase: 14,
  },
  stone: {
    maxHp: 300,
    startHpRatio: 0.3,
    buildDurationSec: 2.2,
    baseColor: 0x9aa6b8,
    accentColor: 0x64748b,
    roughness: 0.9,
    metalness: 0.08,
    harvestYieldBase: 12,
  },
  metal: {
    maxHp: 500,
    startHpRatio: 0.3,
    buildDurationSec: 3.5,
    baseColor: 0x5c7088,
    accentColor: 0x334155,
    roughness: 0.36,
    metalness: 0.72,
    harvestYieldBase: 10,
  },
};

export interface SnappedPlacement {
  kind: BuildPieceKind;
  gridX: number;
  gridY: number;
  gridZ: number;
  rotationQuarter: RotationQuarter;
  occupancyKey: string;
  worldCenter: Vec3;
  worldBaseY: number;
  rotY: number;
}

/**
 * Create a 9-bit 3x3 edit mask from tile indices (0..8) that are REMOVED (cut out).
 * Grid layout (looking at the front face of a wall, or top-down for floor/ramp/roof):
 *   Row 0 (Top / Far -Z):    0 (TL) | 1 (TC) | 2 (TR)
 *   Row 1 (Middle):          3 (ML) | 4 (MC) | 5 (MR)
 *   Row 2 (Bottom / Near+Z): 6 (BL) | 7 (BC) | 8 (BR)
 */
export function maskFromRemoved(...removedIndices: number[]): number {
  let mask = FULL_EDIT_MASK;
  for (const idx of removedIndices) {
    if (idx >= 0 && idx < 9) {
      mask &= ~(1 << idx);
    }
  }
  return mask;
}

export function isEditTileSolid(editMask: number, index: number): boolean {
  if (index < 0 || index >= 9) return false;
  return (editMask & (1 << index)) !== 0;
}

export function countSolidTiles(editMask: number): number {
  let count = 0;
  for (let i = 0; i < 9; i++) {
    if ((editMask & (1 << i)) !== 0) count++;
  }
  return count;
}

export function yawToRotationQuarter(yaw: number, extraQuarter = 0): RotationQuarter {
  const base = Math.round(yaw / (Math.PI / 2));
  return ((((base + extraQuarter) % 4) + 4) % 4) as RotationQuarter;
}

export function rotationQuarterToYaw(q: RotationQuarter): number {
  return q * (Math.PI / 2);
}

/**
 * Canonical grid occupancy key:
 * - Floors occupy the bottom plane of (gridX, gridY, gridZ).
 * - Ramps and Roofs share the interior volume of (gridX, gridY, gridZ).
 * - Walls sit on cell boundary edges and share canonical keys across adjacent cells so
 *   opposite-facing walls on the same shared edge never double-stack.
 */
export function getOccupancyKey(
  kind: BuildPieceKind,
  gridX: number,
  gridY: number,
  gridZ: number,
  rotationQuarter: RotationQuarter,
): string {
  if (kind === 'floor') {
    return `floor:${gridX},${gridY},${gridZ}`;
  }
  if (kind === 'ramp' || kind === 'roof') {
    return `interior:${gridX},${gridY},${gridZ}`;
  }
  // Wall sits on the edge in its local -Z direction after rotationQuarter * (PI/2):
  // q=0 -> (0, -half) -> wallZ at (gridX, gridY, gridZ)
  // q=1 -> (-half, 0) -> wallX at (gridX, gridY, gridZ)
  // q=2 -> (0, +half) -> wallZ at (gridX, gridY, gridZ + 1)
  // q=3 -> (+half, 0) -> wallX at (gridX + 1, gridY, gridZ)
  switch (rotationQuarter) {
    case 0:
      return `wallZ:${gridX},${gridY},${gridZ}`;
    case 1:
      return `wallX:${gridX},${gridY},${gridZ}`;
    case 2:
      return `wallZ:${gridX},${gridY},${gridZ + 1}`;
    case 3:
      return `wallX:${gridX + 1},${gridY},${gridZ}`;
  }
}

export function getPieceWorldTransform(
  kind: BuildPieceKind,
  gridX: number,
  gridY: number,
  gridZ: number,
  rotationQuarter: RotationQuarter,
): { center: Vec3; baseY: number; rotY: number } {
  const half = BUILD_GRID_SIZE / 2;
  const baseX = gridX * BUILD_GRID_SIZE;
  const baseY = gridY * BUILD_GRID_HEIGHT;
  const baseZ = gridZ * BUILD_GRID_SIZE;
  const rotY = rotationQuarterToYaw(rotationQuarter);

  if (kind === 'wall') {
    let cx = baseX;
    let cz = baseZ;
    if (rotationQuarter === 0) cz -= half;
    else if (rotationQuarter === 1) cx -= half;
    else if (rotationQuarter === 2) cz += half;
    else if (rotationQuarter === 3) cx += half;
    return {
      center: { x: cx, y: baseY + BUILD_GRID_HEIGHT / 2, z: cz },
      baseY,
      rotY,
    };
  }

  if (kind === 'floor') {
    return {
      center: { x: baseX, y: baseY + FLOOR_THICKNESS / 2, z: baseZ },
      baseY,
      rotY,
    };
  }

  if (kind === 'roof') {
    return {
      center: { x: baseX, y: baseY + ROOF_APEX_HEIGHT / 2, z: baseZ },
      baseY,
      rotY,
    };
  }

  // Ramp
  return {
    center: { x: baseX, y: baseY + BUILD_GRID_HEIGHT / 2, z: baseZ },
    baseY,
    rotY,
  };
}

export function snapWorldToPlacement(
  kind: BuildPieceKind,
  worldPos: Vec3,
  yaw: number,
  extraQuarter = 0,
): SnappedPlacement {
  const gridX = Math.round(worldPos.x / BUILD_GRID_SIZE);
  const gridY = Math.round(worldPos.y / BUILD_GRID_HEIGHT);
  const gridZ = Math.round(worldPos.z / BUILD_GRID_SIZE);
  const rotationQuarter = yawToRotationQuarter(yaw, extraQuarter);
  const occupancyKey = getOccupancyKey(kind, gridX, gridY, gridZ, rotationQuarter);
  const { center, baseY, rotY } = getPieceWorldTransform(
    kind,
    gridX,
    gridY,
    gridZ,
    rotationQuarter,
  );

  return {
    kind,
    gridX,
    gridY,
    gridZ,
    rotationQuarter,
    occupancyKey,
    worldCenter: center,
    worldBaseY: baseY,
    rotY,
  };
}

/**
 * Computes Fortnite-style build preview target in front of the player based on aim yaw & pitch.
 */
export function computePlacementAimTarget(
  playerPos: Vec3,
  yaw: number,
  pitch: number,
  kind: BuildPieceKind,
): Vec3 {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);

  if (kind === 'wall') {
    const horizDist = 3.2;
    const heightOffset = pitch > 0.38 ? BUILD_GRID_HEIGHT : pitch < -0.55 ? -BUILD_GRID_HEIGHT * 0.6 : 0.2;
    return {
      x: playerPos.x + fx * horizDist,
      y: playerPos.y + heightOffset,
      z: playerPos.z + fz * horizDist,
    };
  }

  if (kind === 'floor') {
    const horizDist = pitch < -0.5 ? 0.8 : 3.8;
    const heightOffset = pitch > 0.42 ? BUILD_GRID_HEIGHT : 0;
    return {
      x: playerPos.x + fx * horizDist,
      y: playerPos.y + heightOffset,
      z: playerPos.z + fz * horizDist,
    };
  }

  if (kind === 'roof') {
    const horizDist = pitch > 0.45 ? 0.6 : 3.8;
    const heightOffset = pitch > 0.42 ? BUILD_GRID_HEIGHT : 0;
    return {
      x: playerPos.x + fx * horizDist,
      y: playerPos.y + heightOffset,
      z: playerPos.z + fz * horizDist,
    };
  }

  // Ramp
  const horizDist = 3.8;
  const heightOffset = pitch > 0.4 ? BUILD_GRID_HEIGHT : pitch < -0.55 ? -BUILD_GRID_HEIGHT : 0;
  return {
    x: playerPos.x + fx * horizDist,
    y: playerPos.y + heightOffset,
    z: playerPos.z + fz * horizDist,
  };
}

/**
 * Rotate a local (lx, lz) point around Y by rotY = rotationQuarter * (PI / 2).
 */
export function rotateLocalXZ(
  lx: number,
  lz: number,
  rotationQuarter: RotationQuarter,
): { x: number; z: number } {
  switch (rotationQuarter) {
    case 0:
      return { x: lx, z: lz };
    case 1:
      // rotY = +PI/2: x' = z, z' = -x
      return { x: lz, z: -lx };
    case 2:
      return { x: -lx, z: -lz };
    case 3:
      // rotY = +3*PI/2: x' = -z, z' = x
      return { x: -lz, z: lx };
  }
}

/**
 * Full outer AABB of a piece (used for structural adjacency & blast radius checks).
 */
export function computePieceOuterAABB(
  piece: Pick<BuildPieceState, 'kind' | 'gridX' | 'gridY' | 'gridZ' | 'rotationQuarter'>,
): AABB {
  const half = BUILD_GRID_SIZE / 2;
  const { center, baseY } = getPieceWorldTransform(
    piece.kind,
    piece.gridX,
    piece.gridY,
    piece.gridZ,
    piece.rotationQuarter,
  );

  if (piece.kind === 'wall') {
    const alongX = piece.rotationQuarter === 0 || piece.rotationQuarter === 2;
    const hx = alongX ? half : WALL_THICKNESS / 2;
    const hz = alongX ? WALL_THICKNESS / 2 : half;
    return {
      minX: center.x - hx,
      maxX: center.x + hx,
      minY: baseY,
      maxY: baseY + BUILD_GRID_HEIGHT,
      minZ: center.z - hz,
      maxZ: center.z + hz,
    };
  }

  if (piece.kind === 'floor') {
    return {
      minX: center.x - half,
      maxX: center.x + half,
      minY: baseY,
      maxY: baseY + FLOOR_THICKNESS,
      minZ: center.z - half,
      maxZ: center.z + half,
    };
  }

  if (piece.kind === 'roof') {
    return {
      minX: center.x - half,
      maxX: center.x + half,
      minY: baseY,
      maxY: baseY + ROOF_APEX_HEIGHT,
      minZ: center.z - half,
      maxZ: center.z + half,
    };
  }

  // Ramp
  return {
    minX: center.x - half,
    maxX: center.x + half,
    minY: baseY,
    maxY: baseY + BUILD_GRID_HEIGHT,
    minZ: center.z - half,
    maxZ: center.z + half,
  };
}

function localBoxToWorldAABB(
  center: Vec3,
  baseY: number,
  rotationQuarter: RotationQuarter,
  minLX: number,
  maxLX: number,
  minLY: number,
  maxLY: number,
  minLZ: number,
  maxLZ: number,
): AABB {
  const p1 = rotateLocalXZ(minLX, minLZ, rotationQuarter);
  const p2 = rotateLocalXZ(maxLX, maxLZ, rotationQuarter);
  return {
    minX: center.x + Math.min(p1.x, p2.x),
    maxX: center.x + Math.max(p1.x, p2.x),
    minY: baseY + minLY,
    maxY: baseY + maxLY,
    minZ: center.z + Math.min(p1.z, p2.z),
    maxZ: center.z + Math.max(p1.z, p2.z),
  };
}

/**
 * Generates exact passable collision AABBs reflecting a piece's 3x3 editMask.
 * Edited doorways, windows, archways, half-walls, half-floors, and half-ramps leave real
 * open spaces in CollisionRegistry so players and bullets pass right through!
 */
export function computePieceCollisionAABBs(
  piece: Pick<BuildPieceState, 'kind' | 'gridX' | 'gridY' | 'gridZ' | 'rotationQuarter' | 'editMask'>,
): AABB[] {
  const mask = piece.editMask & FULL_EDIT_MASK;
  if (mask === 0) return [];
  if (mask === FULL_EDIT_MASK) {
    return [computePieceOuterAABB(piece)];
  }

  const { center, baseY } = getPieceWorldTransform(
    piece.kind,
    piece.gridX,
    piece.gridY,
    piece.gridZ,
    piece.rotationQuarter,
  );
  const half = BUILD_GRID_SIZE / 2;
  const cellW = BUILD_GRID_SIZE / 3;
  const cellH = BUILD_GRID_HEIGHT / 3;

  if (piece.kind === 'wall') {
    const aabbs: AABB[] = [];
    // Merge horizontally contiguous solid cells per row (row 0 = top, row 2 = bottom)
    for (let row = 0; row < 3; row++) {
      const minLY = (2 - row) * cellH;
      const maxLY = (3 - row) * cellH;
      let col = 0;
      while (col < 3) {
        if (!isEditTileSolid(mask, row * 3 + col)) {
          col++;
          continue;
        }
        const startCol = col;
        while (col < 3 && isEditTileSolid(mask, row * 3 + col)) {
          col++;
        }
        const minLX = -half + startCol * cellW;
        const maxLX = -half + col * cellW;
        aabbs.push(
          localBoxToWorldAABB(
            center,
            baseY,
            piece.rotationQuarter,
            minLX,
            maxLX,
            minLY,
            maxLY,
            -WALL_THICKNESS / 2,
            WALL_THICKNESS / 2,
          ),
        );
      }
    }
    return aabbs;
  }

  if (piece.kind === 'floor') {
    const aabbs: AABB[] = [];
    for (let row = 0; row < 3; row++) {
      const minLZ = -half + row * cellW;
      const maxLZ = -half + (row + 1) * cellW;
      let col = 0;
      while (col < 3) {
        if (!isEditTileSolid(mask, row * 3 + col)) {
          col++;
          continue;
        }
        const startCol = col;
        while (col < 3 && isEditTileSolid(mask, row * 3 + col)) {
          col++;
        }
        const minLX = -half + startCol * cellW;
        const maxLX = -half + col * cellW;
        aabbs.push(
          localBoxToWorldAABB(
            center,
            baseY,
            piece.rotationQuarter,
            minLX,
            maxLX,
            0,
            FLOOR_THICKNESS,
            minLZ,
            maxLZ,
          ),
        );
      }
    }
    return aabbs;
  }

  if (piece.kind === 'ramp') {
    const leftSolid = isEditTileSolid(mask, 0) || isEditTileSolid(mask, 3) || isEditTileSolid(mask, 6);
    const midSolid = isEditTileSolid(mask, 1) || isEditTileSolid(mask, 4) || isEditTileSolid(mask, 7);
    const rightSolid = isEditTileSolid(mask, 2) || isEditTileSolid(mask, 5) || isEditTileSolid(mask, 8);

    // Half-ramp left
    if (leftSolid && !rightSolid) {
      return [
        localBoxToWorldAABB(
          center,
          baseY,
          piece.rotationQuarter,
          -half,
          midSolid ? half * 0.1 : -half * 0.15,
          0,
          BUILD_GRID_HEIGHT,
          -half,
          half,
        ),
      ];
    }
    // Half-ramp right
    if (rightSolid && !leftSolid) {
      return [
        localBoxToWorldAABB(
          center,
          baseY,
          piece.rotationQuarter,
          midSolid ? -half * 0.1 : half * 0.15,
          half,
          0,
          BUILD_GRID_HEIGHT,
          -half,
          half,
        ),
      ];
    }
    // U-turn / split ramp: two side flights + mid landing
    if (leftSolid && rightSolid && !midSolid) {
      return [
        localBoxToWorldAABB(center, baseY, piece.rotationQuarter, -half, -0.35, 0, BUILD_GRID_HEIGHT * 0.55, -half, half),
        localBoxToWorldAABB(center, baseY, piece.rotationQuarter, 0.35, half, BUILD_GRID_HEIGHT * 0.45, BUILD_GRID_HEIGHT, -half, half),
        localBoxToWorldAABB(center, baseY, piece.rotationQuarter, -half, half, BUILD_GRID_HEIGHT * 0.45, BUILD_GRID_HEIGHT * 0.58, -half, -half + 1.3),
      ];
    }
    return [computePieceOuterAABB(piece)];
  }

  // Roof: height adapts to raised corners
  const outer = computePieceOuterAABB(piece);
  const removedCorners =
    (!isEditTileSolid(mask, 0) ? 1 : 0) +
    (!isEditTileSolid(mask, 2) ? 1 : 0) +
    (!isEditTileSolid(mask, 6) ? 1 : 0) +
    (!isEditTileSolid(mask, 8) ? 1 : 0);
  if (removedCorners >= 2) {
    return [{ ...outer, maxY: baseY + BUILD_GRID_HEIGHT * 0.85 }];
  }
  return [outer];
}

/**
 * Checks whether a piece is structurally anchored to terrain or a static world building.
 */
export function isPieceGrounded(
  ctx: IWorldContext,
  piece: Pick<BuildPieceState, 'kind' | 'gridX' | 'gridY' | 'gridZ' | 'rotationQuarter'>,
): boolean {
  const sampleH = (x: number, z: number): number =>
    ctx.services.terrain ? ctx.services.terrain.getHeight(x, z) : sampleTerrainHeight(x, z);

  const outer = computePieceOuterAABB(piece);
  const cx = (outer.minX + outer.maxX) / 2;
  const cz = (outer.minZ + outer.maxZ) / 2;
  const samplePoints: Array<[number, number]> = [
    [cx, cz],
    [outer.minX, outer.minZ],
    [outer.maxX, outer.minZ],
    [outer.minX, outer.maxZ],
    [outer.maxX, outer.maxZ],
  ];

  let minTerrainY = Infinity;
  let maxTerrainY = -Infinity;
  for (const [sx, sz] of samplePoints) {
    const h = sampleH(sx, sz);
    if (h < minTerrainY) minTerrainY = h;
    if (h > maxTerrainY) maxTerrainY = h;
  }

  if (piece.kind === 'floor') {
    const distToTerrain = Math.min(
      Math.abs(outer.minY - minTerrainY),
      Math.abs(outer.minY - maxTerrainY),
      Math.abs(outer.minY - (minTerrainY + maxTerrainY) * 0.5),
    );
    if (distToTerrain <= BUILD_GRID_HEIGHT * 0.52 || (outer.minY >= minTerrainY - 0.6 && outer.minY <= maxTerrainY + 0.6)) {
      return true;
    }
  } else {
    if (outer.minY <= maxTerrainY + 0.65 && outer.maxY >= minTerrainY - 0.65) {
      return true;
    }
  }

  // Also anchored if touching a static building or terrain collider
  const pad = 0.35;
  const nearby = ctx.collisions.queryAABB({
    minX: outer.minX - pad,
    maxX: outer.maxX + pad,
    minY: outer.minY - pad,
    maxY: outer.maxY + pad,
    minZ: outer.minZ - pad,
    maxZ: outer.maxZ + pad,
  });

  for (const col of nearby) {
    if (col.tag === 'building_static' || col.tag === 'terrain') {
      return true;
    }
  }

  return false;
}
