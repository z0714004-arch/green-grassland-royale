import {
  BUILD_GRID_HEIGHT,
  BUILD_GRID_SIZE,
  type BuildMaterial,
  type BuildPieceKind,
  type BuildPieceState,
  type Vec3,
} from '@contracts/index';
import { EDIT_PRESETS } from './editSystem';
import {
  FULL_EDIT_MASK,
  rotationQuarterToYaw,
  yawToRotationQuarter,
  type RotationQuarter,
} from './gridMath';

export type PrefabId = 'tower_1x1' | 'ramp_rush' | 'mini_fort';

export interface BlueprintPieceEntry {
  kind: BuildPieceKind;
  material: BuildMaterial;
  relX: number;
  relY: number;
  relZ: number;
  rotationQuarter: RotationQuarter;
  editMask?: number;
}

export interface BlueprintFileV1 {
  version: 1;
  name?: string;
  pieces: BlueprintPieceEntry[];
}

/**
 * Rotate local integer grid offsets (dx, dz) by quarter turns around Y matching Three.js rotY.
 */
function rotateGridOffset(dx: number, dz: number, quarter: RotationQuarter): { x: number; z: number } {
  switch (quarter) {
    case 0:
      return { x: dx, z: dz };
    case 1:
      return { x: dz, z: -dx };
    case 2:
      return { x: -dx, z: -dz };
    case 3:
      return { x: -dz, z: dx };
  }
}

export function getPrefabEntries(prefabId: PrefabId): BlueprintPieceEntry[] {
  if (prefabId === 'tower_1x1') {
    // Authentic 3-story Fortnite 1x1 Battle Tower with ascending spiral ramps, peek windows & half-wall roof parapet
    return [
      // Floor 0 (grounded base)
      { kind: 'floor', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 0 },
      { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 0 },
      { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 1 },
      { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 2, editMask: EDIT_PRESETS.WALL_CENTER_DOOR },
      { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 3 },
      { kind: 'ramp', material: 'wood', relX: 0, relY: 0, relZ: 0, rotationQuarter: 0 },
      // Floor 1 (mid level with peek windows)
      { kind: 'floor', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 0, editMask: EDIT_PRESETS.FLOOR_HALF_FRONT },
      { kind: 'wall', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 0, editMask: EDIT_PRESETS.WALL_CENTER_WINDOW },
      { kind: 'wall', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 1 },
      { kind: 'wall', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 2 },
      { kind: 'wall', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 3, editMask: EDIT_PRESETS.WALL_CENTER_WINDOW },
      { kind: 'ramp', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 2 },
      // Floor 2 (sniper parapet crown)
      { kind: 'floor', material: 'metal', relX: 0, relY: 2, relZ: 0, rotationQuarter: 0 },
      { kind: 'wall', material: 'metal', relX: 0, relY: 2, relZ: 0, rotationQuarter: 0, editMask: EDIT_PRESETS.WALL_LOW_HALF },
      { kind: 'wall', material: 'metal', relX: 0, relY: 2, relZ: 0, rotationQuarter: 1, editMask: EDIT_PRESETS.WALL_LOW_HALF },
      { kind: 'wall', material: 'metal', relX: 0, relY: 2, relZ: 0, rotationQuarter: 2, editMask: EDIT_PRESETS.WALL_LOW_HALF },
      { kind: 'wall', material: 'metal', relX: 0, relY: 2, relZ: 0, rotationQuarter: 3, editMask: EDIT_PRESETS.WALL_LOW_HALF },
    ];
  }

  if (prefabId === 'ramp_rush') {
    // Reinforced 4-step pro Fortnite 3-layer ramp rush (floor + front wall + ascending ramp at each step)
    const entries: BlueprintPieceEntry[] = [];
    for (let step = 0; step < 4; step++) {
      const mat: BuildMaterial = step < 2 ? 'stone' : 'wood';
      entries.push(
        { kind: 'floor', material: mat, relX: 0, relY: step, relZ: -step, rotationQuarter: 0 },
        { kind: 'wall', material: mat, relX: 0, relY: step, relZ: -step, rotationQuarter: 0 },
        { kind: 'ramp', material: 'wood', relX: 0, relY: step, relZ: -step, rotationQuarter: 0 },
      );
    }
    return entries;
  }

  // mini_fort: 2x2 Goat-Village defensive bunker with front doorway, windows, interior ramp & battlements
  return [
    // 2x2 Ground floors
    { kind: 'floor', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 0 },
    { kind: 'floor', material: 'stone', relX: 1, relY: 0, relZ: 0, rotationQuarter: 0 },
    { kind: 'floor', material: 'stone', relX: 0, relY: 0, relZ: -1, rotationQuarter: 0 },
    { kind: 'floor', material: 'stone', relX: 1, relY: 0, relZ: -1, rotationQuarter: 0 },
    // 8 Perimeter Walls
    { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: -1, rotationQuarter: 0, editMask: EDIT_PRESETS.WALL_DOUBLE_WINDOW },
    { kind: 'wall', material: 'stone', relX: 1, relY: 0, relZ: -1, rotationQuarter: 0, editMask: EDIT_PRESETS.WALL_DOUBLE_WINDOW },
    { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 2, editMask: EDIT_PRESETS.WALL_CENTER_DOOR },
    { kind: 'wall', material: 'stone', relX: 1, relY: 0, relZ: 0, rotationQuarter: 2 },
    { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: 0, rotationQuarter: 1 },
    { kind: 'wall', material: 'stone', relX: 0, relY: 0, relZ: -1, rotationQuarter: 1, editMask: EDIT_PRESETS.WALL_CENTER_WINDOW },
    { kind: 'wall', material: 'stone', relX: 1, relY: 0, relZ: 0, rotationQuarter: 3 },
    { kind: 'wall', material: 'stone', relX: 1, relY: 0, relZ: -1, rotationQuarter: 3, editMask: EDIT_PRESETS.WALL_CENTER_WINDOW },
    // Interior ramp up to battlements
    { kind: 'ramp', material: 'wood', relX: 1, relY: 0, relZ: 0, rotationQuarter: 0 },
    // 2nd Story Battlement Floors + Low Walls + Corner Pyramid Roofs
    { kind: 'floor', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 0 },
    { kind: 'floor', material: 'wood', relX: 0, relY: 1, relZ: -1, rotationQuarter: 0 },
    { kind: 'floor', material: 'wood', relX: 1, relY: 1, relZ: -1, rotationQuarter: 0 },
    { kind: 'wall', material: 'metal', relX: 0, relY: 1, relZ: -1, rotationQuarter: 0, editMask: EDIT_PRESETS.WALL_LOW_HALF },
    { kind: 'wall', material: 'metal', relX: 1, relY: 1, relZ: -1, rotationQuarter: 0, editMask: EDIT_PRESETS.WALL_LOW_HALF },
    { kind: 'wall', material: 'metal', relX: 0, relY: 1, relZ: -1, rotationQuarter: 1, editMask: EDIT_PRESETS.WALL_LOW_HALF },
    { kind: 'wall', material: 'metal', relX: 1, relY: 1, relZ: -1, rotationQuarter: 3, editMask: EDIT_PRESETS.WALL_LOW_HALF },
    { kind: 'roof', material: 'wood', relX: 0, relY: 1, relZ: 0, rotationQuarter: 0, editMask: EDIT_PRESETS.ROOF_DORITO },
  ];
}

export type PlacePrefabPieceFn = (
  ownerId: string,
  kind: BuildPieceKind,
  material: BuildMaterial,
  worldPos: Vec3,
  yaw: number,
  options?: { freeCost?: boolean; instantBuild?: boolean },
) => BuildPieceState | null;

export type EditPrefabPieceFn = (pieceId: string, editMask: number) => boolean;

export function spawnPrefabStructure(
  ownerId: string,
  prefabId: PrefabId,
  origin: Vec3,
  yaw: number,
  placeFn: PlacePrefabPieceFn,
  editFn: EditPrefabPieceFn,
): number {
  const entries = getPrefabEntries(prefabId);
  const baseQuarter = yawToRotationQuarter(yaw);

  // Place bottom-up so lower supports register in StructuralSupportGraph before upper stories
  const sorted = [...entries].sort((a, b) => a.relY - b.relY);
  let placedCount = 0;

  for (const item of sorted) {
    const rotOffset = rotateGridOffset(item.relX, item.relZ, baseQuarter);
    const pieceQuarter = (((item.rotationQuarter + baseQuarter) % 4) as RotationQuarter);
    const worldPos: Vec3 = {
      x: origin.x + rotOffset.x * BUILD_GRID_SIZE,
      y: origin.y + item.relY * BUILD_GRID_HEIGHT,
      z: origin.z + rotOffset.z * BUILD_GRID_SIZE,
    };

    const created = placeFn(
      ownerId,
      item.kind,
      item.material,
      worldPos,
      rotationQuarterToYaw(pieceQuarter),
      { freeCost: true, instantBuild: true },
    );

    if (created) {
      placedCount++;
      if (item.editMask !== undefined && item.editMask !== FULL_EDIT_MASK) {
        editFn(created.id, item.editMask);
      }
    }
  }

  return placedCount;
}

/**
 * Exports all current player build pieces into a portable versioned JSON blueprint.
 * Normalizes grid coordinates relative to the minimum (gridX, gridY, gridZ) anchor so
 * re-importing at any new world origin reproduces the exact layout & editMasks.
 */
export function serializeBlueprintJson(pieces: readonly BuildPieceState[]): string {
  if (pieces.length === 0) {
    const empty: BlueprintFileV1 = { version: 1, pieces: [] };
    return JSON.stringify(empty, null, 2);
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  for (const p of pieces) {
    if (p.gridX < minX) minX = p.gridX;
    if (p.gridY < minY) minY = p.gridY;
    if (p.gridZ < minZ) minZ = p.gridZ;
  }

  const normalized: BlueprintPieceEntry[] = pieces.map((p) => ({
    kind: p.kind,
    material: p.material,
    relX: p.gridX - minX,
    relY: p.gridY - minY,
    relZ: p.gridZ - minZ,
    rotationQuarter: p.rotationQuarter,
    editMask: p.editMask,
  }));

  const payload: BlueprintFileV1 = {
    version: 1,
    pieces: normalized,
  };
  return JSON.stringify(payload, null, 2);
}

function isValidKind(v: unknown): v is BuildPieceKind {
  return v === 'wall' || v === 'floor' || v === 'ramp' || v === 'roof';
}

function isValidMaterial(v: unknown): v is BuildMaterial {
  return v === 'wood' || v === 'stone' || v === 'metal';
}

/**
 * Imports a JSON blueprint (supports both BlueprintFileV1 `{ version: 1, pieces }` and
 * legacy raw `BuildPieceState[]` arrays) at the given world origin.
 */
export function deserializeAndImportBlueprint(
  ownerId: string,
  json: string,
  origin: Vec3,
  placeFn: PlacePrefabPieceFn,
  editFn: EditPrefabPieceFn,
): number {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return 0;
  }

  const items: BlueprintPieceEntry[] = [];

  if (Array.isArray(raw)) {
    // Legacy array of BuildPieceState
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    for (const entry of raw) {
      if (entry && typeof entry === 'object') {
        const gx = Number((entry as Record<string, unknown>).gridX ?? 0);
        const gy = Number((entry as Record<string, unknown>).gridY ?? 0);
        const gz = Number((entry as Record<string, unknown>).gridZ ?? 0);
        if (gx < minX) minX = gx;
        if (gy < minY) minY = gy;
        if (gz < minZ) minZ = gz;
      }
    }
    if (!Number.isFinite(minX)) minX = 0;
    if (!Number.isFinite(minY)) minY = 0;
    if (!Number.isFinite(minZ)) minZ = 0;

    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      if (!isValidKind(obj.kind) || !isValidMaterial(obj.material)) continue;
      const rq = ((((Number(obj.rotationQuarter ?? 0) % 4) + 4) % 4) as RotationQuarter);
      items.push({
        kind: obj.kind,
        material: obj.material,
        relX: Number(obj.gridX ?? 0) - minX,
        relY: Number(obj.gridY ?? 0) - minY,
        relZ: Number(obj.gridZ ?? 0) - minZ,
        rotationQuarter: rq,
        editMask: typeof obj.editMask === 'number' ? obj.editMask : FULL_EDIT_MASK,
      });
    }
  } else if (raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).pieces)) {
    for (const entry of (raw as { pieces: unknown[] }).pieces) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      if (!isValidKind(obj.kind) || !isValidMaterial(obj.material)) continue;
      const rq = ((((Number(obj.rotationQuarter ?? 0) % 4) + 4) % 4) as RotationQuarter);
      items.push({
        kind: obj.kind,
        material: obj.material,
        relX: Number(obj.relX ?? 0),
        relY: Number(obj.relY ?? 0),
        relZ: Number(obj.relZ ?? 0),
        rotationQuarter: rq,
        editMask: typeof obj.editMask === 'number' ? obj.editMask : FULL_EDIT_MASK,
      });
    }
  } else {
    return 0;
  }

  // Sort bottom-up so lower supports register before upper pieces
  items.sort((a, b) => a.relY - b.relY);

  let count = 0;
  for (const item of items) {
    const worldPos: Vec3 = {
      x: origin.x + item.relX * BUILD_GRID_SIZE,
      y: origin.y + item.relY * BUILD_GRID_HEIGHT,
      z: origin.z + item.relZ * BUILD_GRID_SIZE,
    };
    const placed = placeFn(
      ownerId,
      item.kind,
      item.material,
      worldPos,
      rotationQuarterToYaw(item.rotationQuarter),
      { freeCost: true, instantBuild: true },
    );
    if (placed) {
      count++;
      if (item.editMask !== undefined && item.editMask !== FULL_EDIT_MASK) {
        editFn(placed.id, item.editMask);
      }
    }
  }

  return count;
}
