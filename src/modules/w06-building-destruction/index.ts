import * as THREE from 'three';
import {
  type BuildMaterial,
  type BuildPieceKind,
  type BuildPieceState,
  type IBuildingService,
  type IGameModule,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { DebrisSystem } from './debrisSystem';
import {
  EditModeController,
  classifyEditShape,
  isValidEditMask,
} from './editSystem';
import {
  BUILD_MATERIAL_COST,
  FULL_EDIT_MASK,
  MATERIAL_SPECS,
  computePieceCollisionAABBs,
  computePlacementAimTarget,
  getPieceWorldTransform,
  isPieceGrounded,
  snapWorldToPlacement,
  type RotationQuarter,
} from './gridMath';
import { HarvestAndDestructionSystem } from './harvestSystem';
import {
  buildHologramGroup,
  buildPieceVisualGroup,
  disposePieceGroup,
  getDamageTier,
} from './pieceGeometry';
import {
  deserializeAndImportBlueprint,
  serializeBlueprintJson,
  spawnPrefabStructure,
} from './prefabs';
import { StructuralSupportGraph } from './structuralGraph';

export { EDIT_PRESETS, classifyEditShape, isValidEditMask } from './editSystem';
export {
  BUILD_MATERIAL_COST,
  FULL_EDIT_MASK,
  MATERIAL_SPECS,
  computePieceCollisionAABBs,
  computePieceOuterAABB,
  getOccupancyKey,
  maskFromRemoved,
  snapWorldToPlacement,
} from './gridMath';

interface PieceRuntimeRecord {
  state: BuildPieceState;
  occupancyKey: string;
  group: THREE.Group;
  colliderIds: string[];
  damageTier: 0 | 1 | 2 | 3;
  wobbleTimer: number;
  basePosition: Vec3;
  rotY: number;
}

const TURBO_BUILD_INTERVAL_SEC = 0.06;
const EDIT_INTERACT_RANGE = 8.5;
const EDIT_CANCEL_DISTANCE = 10.5;

/**
 * WINDOW 06 — Fortnite-Style Free Building, 3x3 Grid Editing, Structural Collapse & Harvesting
 * Exclusive write zone: src/modules/w06-building-destruction/**
 */
export function createW06BuildingDestructionModule(): IGameModule {
  const records = new Map<string, PieceRuntimeRecord>();
  const piecesView = new Map<string, BuildPieceState>();
  const occupiedCells = new Map<string, string>(); // occupancyKey -> pieceId
  const colliderToPiece = new Map<string, string>(); // colliderId -> pieceId

  const graph = new StructuralSupportGraph();

  let rootGroup: THREE.Group | null = null;
  let hologramRoot: THREE.Group | null = null;
  let hologramMesh: THREE.Group | null = null;
  let hologramKind: BuildPieceKind | null = null;
  let hologramValid: boolean | null = null;

  let debris: DebrisSystem | null = null;
  let editController: EditModeController | null = null;
  let harvestSystem: HarvestAndDestructionSystem | null = null;
  const unsubs: Array<() => void> = [];

  let nextId = 1;
  let activeKind: BuildPieceKind = 'wall';
  let activeMaterial: BuildMaterial = 'wood';
  let userRotationOffset: RotationQuarter = 0;
  let turboCooldown = 0;
  let lastInsufficientToastAt = -10;
  let lastExportedJson = '';

  const tmpCamDir = new THREE.Vector3();

  function resolvePieceId(colliderOrPieceId: string): string {
    return colliderToPiece.get(colliderOrPieceId) ?? colliderOrPieceId;
  }

  function unregisterPieceColliders(ctx: IWorldContext, rec: PieceRuntimeRecord): void {
    for (const cid of rec.colliderIds) {
      ctx.collisions.unregister(cid);
      colliderToPiece.delete(cid);
    }
    rec.colliderIds = [];
  }

  function syncPieceColliders(ctx: IWorldContext, rec: PieceRuntimeRecord): void {
    unregisterPieceColliders(ctx, rec);
    const aabbs = computePieceCollisionAABBs(rec.state);
    if (aabbs.length === 0) return;

    for (let i = 0; i < aabbs.length; i++) {
      const cid = aabbs.length === 1 ? rec.state.id : `${rec.state.id}#${i}`;
      ctx.collisions.register({
        id: cid,
        tag: 'building_player',
        destructible: true,
        hp: rec.state.hp,
        maxHp: rec.state.maxHp,
        material: rec.state.material,
        ownerWindow: 'w06',
        aabb: aabbs[i]!,
        userData: {
          pieceId: rec.state.id,
          kind: rec.state.kind,
          editMask: rec.state.editMask,
        },
      });
      rec.colliderIds.push(cid);
      colliderToPiece.set(cid, rec.state.id);
    }
  }

  function rebuildPieceVisual(rec: PieceRuntimeRecord): void {
    if (!rootGroup) return;
    rootGroup.remove(rec.group);
    disposePieceGroup(rec.group);

    const nextGroup = buildPieceVisualGroup(rec.state);
    nextGroup.position.set(rec.basePosition.x, rec.basePosition.y, rec.basePosition.z);
    nextGroup.rotation.y = rec.rotY;
    rootGroup.add(nextGroup);

    rec.group = nextGroup;
    rec.damageTier = getDamageTier(rec.state.hp, rec.state.maxHp);
  }

  function removePieceInternal(
    ctx: IWorldContext,
    pieceId: string,
    triggerCollapseGraph: boolean,
  ): boolean {
    const rec = records.get(pieceId);
    if (!rec) return false;

    if (editController?.getSession()?.pieceId === pieceId) {
      editController.cancel();
    }

    if (rootGroup) {
      rootGroup.remove(rec.group);
    }
    disposePieceGroup(rec.group);
    unregisterPieceColliders(ctx, rec);
    occupiedCells.delete(rec.occupancyKey);
    records.delete(pieceId);
    piecesView.delete(pieceId);

    debris?.spawnBurst(rec.basePosition, rec.state.material, 12, 7.2, 0.72);
    ctx.events.emit('build:destroyed', {
      pieceId,
      position: { ...rec.basePosition },
      material: rec.state.material,
    });
    ctx.events.emit('audio:play', {
      id: 'build_break',
      position: { ...rec.basePosition },
    });

    if (triggerCollapseGraph) {
      graph.removePieceAndQueueCollapse(pieceId, piecesView);
    }

    return true;
  }

  function updateHologram(
    ctx: IWorldContext,
    visible: boolean,
    kind: BuildPieceKind,
    center: Vec3,
    rotY: number,
    valid: boolean,
  ): void {
    if (!hologramRoot) return;
    hologramRoot.visible = visible;
    if (!visible) return;

    if (!hologramMesh || hologramKind !== kind || hologramValid !== valid) {
      if (hologramMesh) {
        hologramRoot.remove(hologramMesh);
        disposePieceGroup(hologramMesh);
      }
      hologramMesh = buildHologramGroup(kind, valid);
      hologramKind = kind;
      hologramValid = valid;
      hologramRoot.add(hologramMesh);
    }

    hologramRoot.position.set(center.x, center.y, center.z);
    hologramRoot.rotation.y = rotY;
    // Gentle holographic vertical shimmer
    const pulse = 1 + Math.sin(ctx.elapsedTime * 7.5) * 0.008;
    hologramRoot.scale.set(pulse, 1, pulse);
  }

  return {
    windowId: 'w06',
    name: 'Building & Destruction',

    init(ctx: IWorldContext) {
      rootGroup = new THREE.Group();
      rootGroup.name = 'w06-buildings-root';
      ctx.scene.add(rootGroup);

      hologramRoot = new THREE.Group();
      hologramRoot.name = 'w06-blueprint-hologram';
      hologramRoot.visible = false;
      ctx.scene.add(hologramRoot);

      debris = new DebrisSystem(rootGroup);
      editController = new EditModeController(rootGroup);

      const placePieceInternal = (
        ownerId: string,
        kind: BuildPieceKind,
        material: BuildMaterial,
        worldPos: Vec3,
        yaw: number,
        options?: { freeCost?: boolean; instantBuild?: boolean },
      ): BuildPieceState | null => {
        if (!rootGroup) return null;

        const snapped = snapWorldToPlacement(kind, worldPos, yaw);

        // Duplicate-cell rejection
        if (occupiedCells.has(snapped.occupancyKey)) {
          return null;
        }

        // Material cost check & deduction
        const owner = ctx.combatants.get(ownerId);
        const bypassCost = Boolean(options?.freeCost) || ctx.sandboxSettings.infiniteMaterials;
        if (owner && !bypassCost) {
          if (owner.materials[material] < BUILD_MATERIAL_COST) {
            if (owner.isPlayer && ctx.elapsedTime - lastInsufficientToastAt > 1.5) {
              lastInsufficientToastAt = ctx.elapsedTime;
              ctx.events.emit('hud:toast', {
                text: `材料不足 (${material.toUpperCase()} 需要 ${BUILD_MATERIAL_COST})`,
                tone: 'warn',
              });
            }
            return null;
          }
          owner.materials[material] -= BUILD_MATERIAL_COST;
        }

        const spec = MATERIAL_SPECS[material];
        const instant = Boolean(options?.instantBuild);
        const startHp = instant ? spec.maxHp : Math.round(spec.maxHp * spec.startHpRatio);
        const id = `build-${nextId++}`;

        const piece: BuildPieceState = {
          id,
          kind,
          material,
          gridX: snapped.gridX,
          gridY: snapped.gridY,
          gridZ: snapped.gridZ,
          rotationQuarter: snapped.rotationQuarter,
          editMask: FULL_EDIT_MASK,
          hp: startHp,
          maxHp: spec.maxHp,
          buildProgress: instant ? 1 : 0,
          ownerId,
          isGrounded: false,
        };

        piece.isGrounded = isPieceGrounded(ctx, piece);

        const { center, rotY } = getPieceWorldTransform(
          kind,
          piece.gridX,
          piece.gridY,
          piece.gridZ,
          piece.rotationQuarter,
        );

        const visual = buildPieceVisualGroup(piece);
        visual.position.set(center.x, center.y, center.z);
        visual.rotation.y = rotY;
        if (!instant) {
          visual.scale.set(0.95, 0.35, 0.95);
        }
        rootGroup.add(visual);

        const rec: PieceRuntimeRecord = {
          state: piece,
          occupancyKey: snapped.occupancyKey,
          group: visual,
          colliderIds: [],
          damageTier: getDamageTier(piece.hp, piece.maxHp),
          wobbleTimer: 0,
          basePosition: { ...center },
          rotY,
        };

        records.set(id, rec);
        piecesView.set(id, piece);
        occupiedCells.set(snapped.occupancyKey, id);
        syncPieceColliders(ctx, rec);
        graph.addPiece(piece, piecesView);

        // Subtle construction splinter burst
        if (!instant) {
          debris?.spawnBurst(center, material, 4, 3.2, 0.35);
        }

        ctx.events.emit('build:placed', { piece });
        ctx.events.emit('audio:play', { id: 'build_place', position: { ...center } });
        return piece;
      };

      const service: IBuildingService = {
        placePiece(ownerId, kind, material, worldPos, yaw) {
          return placePieceInternal(ownerId, kind, material, worldPos, yaw);
        },

        editPiece(pieceId, editMask) {
          const canonicalId = resolvePieceId(pieceId);
          const rec = records.get(canonicalId);
          if (!rec) return false;
          const masked = editMask & FULL_EDIT_MASK;
          if (!isValidEditMask(rec.state.kind, masked)) return false;

          rec.state.editMask = masked;
          rebuildPieceVisual(rec);
          syncPieceColliders(ctx, rec);
          rec.wobbleTimer = 0.14;

          ctx.events.emit('build:edited', { piece: rec.state });
          ctx.events.emit('audio:play', { id: 'build_edit', position: { ...rec.basePosition } });
          return true;
        },

        damagePiece(pieceId, amount) {
          if (amount <= 0) return false;
          const canonicalId = resolvePieceId(pieceId);
          const rec = records.get(canonicalId);
          if (!rec) return false;

          rec.state.hp = Math.max(0, rec.state.hp - amount);
          rec.wobbleTimer = 0.22;

          if (rec.state.hp <= 0) {
            return removePieceInternal(ctx, canonicalId, true);
          }

          // Keep collider HP in sync
          for (const cid of rec.colliderIds) {
            const col = ctx.collisions.get(cid);
            if (col) col.hp = rec.state.hp;
          }

          // Rebuild visual if piece crossed into a heavier damage crack tier
          const nextTier = getDamageTier(rec.state.hp, rec.state.maxHp);
          if (nextTier !== rec.damageTier) {
            rebuildPieceVisual(rec);
          }
          debris?.spawnBurst(rec.basePosition, rec.state.material, 3, 3.8, 0.35);
          return false;
        },

        spawnPrefab(ownerId, prefabId, origin, yaw) {
          return spawnPrefabStructure(
            ownerId,
            prefabId,
            origin,
            yaw,
            placePieceInternal,
            (pid, mask) => service.editPiece(pid, mask),
          );
        },

        exportBlueprintJson() {
          lastExportedJson = serializeBlueprintJson([...piecesView.values()]);
          return lastExportedJson;
        },

        importBlueprintJson(ownerId, json, origin) {
          return deserializeAndImportBlueprint(
            ownerId,
            json,
            origin,
            placePieceInternal,
            (pid, mask) => service.editPiece(pid, mask),
          );
        },

        getAllPieces() {
          return [...piecesView.values()];
        },
      };

      ctx.services.building = service;

      harvestSystem = new HarvestAndDestructionSystem(
        ctx,
        rootGroup,
        debris,
        (pid, amt) => service.damagePiece(pid, amt),
        resolvePieceId,
      );

      // Listen to Sandbox Creative commands (prefabs & blueprint export/import)
      unsubs.push(
        ctx.events.on('sandbox:command', (cmd) => {
          if (ctx.services.modes) return;
          const playerId = ctx.services.player?.getPlayerId() ?? 'player-local';
          const player = ctx.combatants.get(playerId);
          const origin: Vec3 = player
            ? {
                x: player.position.x - Math.sin(player.yaw) * 6,
                y: player.position.y,
                z: player.position.z - Math.cos(player.yaw) * 6,
              }
            : { x: 0, y: 0, z: 0 };
          const yaw = player?.yaw ?? 0;

          if (cmd.type === 'spawn_prefab') {
            const count = service.spawnPrefab(playerId, cmd.prefabId, origin, yaw);
            ctx.events.emit('hud:toast', {
              text: `已生成预制堡垒 ${cmd.prefabId} (${count} 构件)`,
              tone: 'success',
            });
          } else if (cmd.type === 'export_builds') {
            const json = service.exportBlueprintJson();
            ctx.events.emit('hud:toast', {
              text: `已导出蓝图 (${piecesView.size} 构件, ${json.length} B)`,
              tone: 'info',
            });
          } else if (cmd.type === 'import_builds') {
            const count = service.importBlueprintJson(playerId, cmd.json, origin);
            ctx.events.emit('hud:toast', {
              text: count > 0 ? `已导入蓝图 (${count} 构件)` : '蓝图 JSON 无效或位置被占用',
              tone: count > 0 ? 'success' : 'warn',
            });
          }
        }),
      );
    },

    update(ctx: IWorldContext, dt: number) {
      // 1. Step progressive construction animations & hit wobble
      for (const rec of records.values()) {
        const piece = rec.state;
        if (piece.buildProgress < 1) {
          const spec = MATERIAL_SPECS[piece.material];
          const prevProgress = piece.buildProgress;
          const nextProgress = Math.min(1, prevProgress + dt / spec.buildDurationSec);
          const deltaProgress = nextProgress - prevProgress;
          piece.buildProgress = nextProgress;

          // Smoothly regenerate HP from 30% -> 100% as construction completes
          const hpGain = deltaProgress * (1 - spec.startHpRatio) * spec.maxHp;
          piece.hp = Math.min(piece.maxHp, piece.hp + hpGain);
          for (const cid of rec.colliderIds) {
            const col = ctx.collisions.get(cid);
            if (col) col.hp = piece.hp;
          }

          // Ease scale-in along Y
          const ease = 1 - (1 - nextProgress) * (1 - nextProgress);
          rec.group.scale.set(0.95 + 0.05 * ease, 0.35 + 0.65 * ease, 0.95 + 0.05 * ease);

          const scaffold = rec.group.getObjectByName('w06-build-scaffold');
          if (scaffold && nextProgress >= 1) {
            rec.group.remove(scaffold);
            const mesh = scaffold as THREE.Mesh;
            mesh.geometry?.dispose();
          }
          if (nextProgress >= 1) {
            rec.group.scale.set(1, 1, 1);
            // Re-evaluate damage tier once construction completes
            const tier = getDamageTier(piece.hp, piece.maxHp);
            if (tier !== rec.damageTier) {
              rebuildPieceVisual(rec);
            }
          }
        }

        if (rec.wobbleTimer > 0) {
          rec.wobbleTimer = Math.max(0, rec.wobbleTimer - dt);
          const amp = rec.wobbleTimer * 0.14;
          const shake = Math.sin(rec.wobbleTimer * 95) * amp;
          rec.group.position.set(
            rec.basePosition.x + shake,
            rec.basePosition.y,
            rec.basePosition.z + shake * 0.6,
          );
          if (rec.wobbleTimer === 0) {
            rec.group.position.set(rec.basePosition.x, rec.basePosition.y, rec.basePosition.z);
          }
        }
      }

      // 2. Step structural collapse cascade queue (0.12s per hop)
      const collapsingIds = graph.stepCollapseQueue(dt);
      for (const id of collapsingIds) {
        removePieceInternal(ctx, id, false);
      }

      // 3. Step debris bursts & harvesting weak-spot ring
      debris?.update(dt);
      harvestSystem?.update(dt);

      // 4. Player building & 3x3 grid edit controls
      const playerId = ctx.services.player?.getPlayerId();
      if (!playerId) {
        updateHologram(ctx, false, activeKind, { x: 0, y: 0, z: 0 }, 0, true);
        return;
      }
      const player = ctx.combatants.get(playerId);
      if (!player || !player.alive) {
        editController?.cancel();
        updateHologram(ctx, false, activeKind, { x: 0, y: 0, z: 0 }, 0, true);
        return;
      }

      // Piece & Material keybinds (owned exclusively by W06)
      if (ctx.input.wasPressed('KeyQ')) {
        player.isBuildingMode = !player.isBuildingMode;
        if (!player.isBuildingMode) {
          editController?.cancel();
        }
        ctx.events.emit('audio:play', { id: 'ui_click' });
      }
      if (ctx.input.wasPressed('KeyZ')) {
        activeKind = 'wall';
        player.isBuildingMode = true;
        editController?.cancel();
      }
      if (ctx.input.wasPressed('KeyX')) {
        activeKind = 'floor';
        player.isBuildingMode = true;
        editController?.cancel();
      }
      if (ctx.input.wasPressed('KeyC')) {
        activeKind = 'ramp';
        player.isBuildingMode = true;
        editController?.cancel();
      }
      if (ctx.input.wasPressed('KeyV')) {
        activeKind = 'roof';
        player.isBuildingMode = true;
        editController?.cancel();
      }
      if (ctx.input.wasPressed('KeyT')) {
        activeMaterial =
          activeMaterial === 'wood' ? 'stone' : activeMaterial === 'stone' ? 'metal' : 'wood';
        ctx.events.emit('audio:play', { id: 'ui_click' });
      }
      if (player.isBuildingMode && ctx.input.wasPressed('KeyR')) {
        userRotationOffset = (((userRotationOffset + 1) % 4) as RotationQuarter);
        ctx.events.emit('audio:play', { id: 'ui_click' });
      }

      // Compute player eye ray for F-key Edit Mode
      const eyeOrigin: Vec3 = {
        x: player.position.x,
        y: player.position.y + 1.65,
        z: player.position.z,
      };
      ctx.camera.getWorldDirection(tmpCamDir);
      const aimDir: Vec3 =
        tmpCamDir.lengthSq() > 0.01
          ? { x: tmpCamDir.x, y: tmpCamDir.y, z: tmpCamDir.z }
          : {
              x: -Math.sin(player.yaw) * Math.cos(player.pitch),
              y: Math.sin(player.pitch),
              z: -Math.cos(player.yaw) * Math.cos(player.pitch),
            };

      // Handle F-key 3x3 Edit Mode toggle/confirm
      if (ctx.input.wasPressed('KeyF') && editController) {
        if (editController.isActive()) {
          const result = editController.confirm();
          if (result) {
            const ok = ctx.services.building?.editPiece(result.pieceId, result.editMask);
            if (ok) {
              const rec = records.get(result.pieceId);
              const shape = rec ? classifyEditShape(rec.state.kind, rec.state.editMask) : 'custom';
              ctx.events.emit('hud:toast', {
                text: `编辑完成: ${shape}`,
                tone: 'success',
              });
            } else {
              ctx.events.emit('hud:toast', {
                text: '编辑无效：至少保留有效支撑区块',
                tone: 'warn',
              });
            }
          }
        } else {
          // Raycast for a player-owned build piece to edit
          const hit = ctx.collisions.raycast(eyeOrigin, aimDir, EDIT_INTERACT_RANGE);
          if (hit && hit.collider.tag === 'building_player') {
            const pid = resolvePieceId(hit.collider.id);
            const rec = records.get(pid);
            if (rec && rec.state.ownerId === player.id) {
              editController.beginEdit(rec.state);
              ctx.events.emit('audio:play', { id: 'ui_click' });
              ctx.events.emit('hud:toast', {
                text: '编辑模式: 左键划选3×3格子，右键重置，F确认',
                tone: 'info',
              });
            }
          }
        }
      }

      if (ctx.input.wasPressed('Escape') && editController?.isActive()) {
        editController.cancel();
      }

      // Active Edit Mode interaction
      if (editController?.isActive()) {
        const session = editController.getSession()!;
        const rec = records.get(session.pieceId);
        if (!rec) {
          editController.cancel();
        } else {
          const dist = Math.hypot(
            player.position.x - rec.basePosition.x,
            player.position.y - rec.basePosition.y,
            player.position.z - rec.basePosition.z,
          );
          if (dist > EDIT_CANCEL_DISTANCE) {
            editController.cancel();
          } else {
            editController.updateHoverAndDrag(
              rec.state,
              eyeOrigin,
              aimDir,
              ctx.input.wasMousePressed(0),
              ctx.input.isMouseDown(0),
              ctx.input.wasMousePressed(2),
            );
          }
        }
        updateHologram(ctx, false, activeKind, { x: 0, y: 0, z: 0 }, 0, true);
      } else if (player.isBuildingMode) {
        // Blueprint Hologram Preview & Turbo-Building
        const aimTarget = computePlacementAimTarget(
          player.position,
          player.yaw,
          player.pitch,
          activeKind,
        );
        const effectiveYaw = player.yaw + userRotationOffset * (Math.PI / 2);
        const snapped = snapWorldToPlacement(activeKind, aimTarget, effectiveYaw);

        const hasMaterial =
          ctx.sandboxSettings.infiniteMaterials ||
          player.materials[activeMaterial] >= BUILD_MATERIAL_COST;
        const canPlace = !occupiedCells.has(snapped.occupancyKey) && hasMaterial;

        updateHologram(
          ctx,
          true,
          activeKind,
          snapped.worldCenter,
          snapped.rotY,
          canPlace,
        );

        turboCooldown = Math.max(0, turboCooldown - dt);
        const wantsPlace =
          ctx.input.isPointerLocked() &&
          (ctx.input.wasMousePressed(0) ||
            (ctx.input.isMouseDown(0) && turboCooldown <= 0));

        if (wantsPlace) {
          const placed = ctx.services.building?.placePiece(
            player.id,
            activeKind,
            activeMaterial,
            aimTarget,
            effectiveYaw,
          );
          if (placed) {
            turboCooldown = TURBO_BUILD_INTERVAL_SEC;
            player.animState = 'build';
          }
        }
      } else {
        updateHologram(ctx, false, activeKind, { x: 0, y: 0, z: 0 }, 0, true);
      }

      // Expose non-breaking live build metadata for W10 HUD
      player.meta = {
        ...player.meta,
        buildKind: activeKind,
        buildMaterial: activeMaterial,
        buildRotationQuarter: userRotationOffset,
        buildEditing: editController?.isActive() ?? false,
      };
    },

    dispose() {
      for (const unsub of unsubs) {
        unsub();
      }
      unsubs.length = 0;

      editController?.dispose();
      editController = null;

      harvestSystem?.dispose();
      harvestSystem = null;

      debris?.dispose();
      debris = null;

      for (const rec of records.values()) {
        if (rootGroup) rootGroup.remove(rec.group);
        disposePieceGroup(rec.group);
      }
      records.clear();
      piecesView.clear();
      occupiedCells.clear();
      colliderToPiece.clear();
      graph.clear();

      if (hologramMesh && hologramRoot) {
        hologramRoot.remove(hologramMesh);
        disposePieceGroup(hologramMesh);
        hologramMesh = null;
      }
      hologramRoot?.parent?.remove(hologramRoot);
      hologramRoot = null;

      rootGroup?.parent?.remove(rootGroup);
      rootGroup = null;
    },
  };
}
