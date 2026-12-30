import * as THREE from 'three';
import {
  BUILD_GRID_HEIGHT,
  BUILD_GRID_SIZE,
  type BuildMaterial,
  type BuildPieceKind,
  type BuildPieceState,
  type IBuildingService,
  type IGameModule,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

const MATERIAL_MAX_HP: Record<BuildMaterial, number> = {
  wood: 150,
  stone: 300,
  metal: 500,
};

const MATERIAL_COLOR: Record<BuildMaterial, number> = {
  wood: 0xc28e5c,
  stone: 0x94a3b8,
  metal: 0x475569,
};

/**
 * WINDOW 06 — Fortnite-Style Free Building, Editing & Destructible Environment
 * Exclusive write zone: src/modules/w06-building-destruction/**
 */
export function createW06BuildingDestructionModule(): IGameModule {
  const pieces = new Map<string, BuildPieceState>();
  const meshes = new Map<string, THREE.Mesh>();
  let nextId = 1;
  let activeKind: BuildPieceKind = 'wall';
  let activeMaterial: BuildMaterial = 'wood';

  return {
    windowId: 'w06',
    name: 'Building & Destruction',
    init(ctx: IWorldContext) {
      const group = new THREE.Group();
      group.name = 'w06-buildings-root';
      ctx.scene.add(group);

      const service: IBuildingService = {
        placePiece(ownerId, kind, material, worldPos, yaw) {
          const gridX = Math.round(worldPos.x / BUILD_GRID_SIZE);
          const gridY = Math.max(0, Math.round(worldPos.y / BUILD_GRID_HEIGHT));
          const gridZ = Math.round(worldPos.z / BUILD_GRID_SIZE);
          const rotationQuarter = ((((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3);

          const id = `build-${nextId++}`;
          const maxHp = MATERIAL_MAX_HP[material];
          const piece: BuildPieceState = {
            id,
            kind,
            material,
            gridX,
            gridY,
            gridZ,
            rotationQuarter,
            editMask: 0b111111111,
            hp: maxHp,
            maxHp,
            buildProgress: 1,
            ownerId,
            isGrounded: gridY === 0,
          };

          const geo =
            kind === 'floor'
              ? new THREE.BoxGeometry(BUILD_GRID_SIZE, 0.25, BUILD_GRID_SIZE)
              : kind === 'ramp'
                ? new THREE.BoxGeometry(BUILD_GRID_SIZE, 0.25, BUILD_GRID_SIZE * 1.25)
                : new THREE.BoxGeometry(BUILD_GRID_SIZE, BUILD_GRID_HEIGHT, 0.28);

          const mat = getStylizedMaterial(`w06-mat-${material}`, {
            color: MATERIAL_COLOR[material],
            roughness: material === 'metal' ? 0.35 : 0.8,
            metalness: material === 'metal' ? 0.65 : 0.05,
          });
          const mesh = new THREE.Mesh(geo, mat);
          const px = gridX * BUILD_GRID_SIZE;
          const py = worldPos.y + (kind === 'floor' ? 0.12 : BUILD_GRID_HEIGHT / 2);
          const pz = gridZ * BUILD_GRID_SIZE;
          mesh.position.set(px, py, pz);
          mesh.rotation.y = rotationQuarter * (Math.PI / 2);
          if (kind === 'ramp') {
            mesh.rotation.x = -Math.PI / 4.4;
          }
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);

          pieces.set(id, piece);
          meshes.set(id, mesh);

          ctx.collisions.register({
            id,
            tag: 'building_player',
            destructible: true,
            hp: maxHp,
            maxHp,
            material,
            ownerWindow: 'w06',
            aabb: {
              minX: px - BUILD_GRID_SIZE / 2,
              maxX: px + BUILD_GRID_SIZE / 2,
              minY: py - BUILD_GRID_HEIGHT / 2,
              maxY: py + BUILD_GRID_HEIGHT / 2,
              minZ: pz - BUILD_GRID_SIZE / 2,
              maxZ: pz + BUILD_GRID_SIZE / 2,
            },
          });

          ctx.events.emit('build:placed', { piece });
          ctx.events.emit('audio:play', { id: 'build_place', position: { x: px, y: py, z: pz } });
          return piece;
        },
        editPiece(pieceId, editMask) {
          const piece = pieces.get(pieceId);
          if (!piece) return false;
          piece.editMask = editMask;
          ctx.events.emit('build:edited', { piece });
          ctx.events.emit('audio:play', { id: 'build_edit' });
          return true;
        },
        damagePiece(pieceId, amount) {
          const piece = pieces.get(pieceId);
          if (!piece) return false;
          piece.hp -= amount;
          if (piece.hp <= 0) {
            const mesh = meshes.get(pieceId);
            const pos: Vec3 = mesh
              ? { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z }
              : { x: 0, y: 0, z: 0 };
            if (mesh) {
              group.remove(mesh);
              meshes.delete(pieceId);
            }
            pieces.delete(pieceId);
            ctx.collisions.unregister(pieceId);
            ctx.events.emit('build:destroyed', { pieceId, position: pos, material: piece.material });
            ctx.events.emit('audio:play', { id: 'build_break', position: pos });
            return true;
          }
          return false;
        },
        spawnPrefab(ownerId, _prefabId, origin, yaw) {
          let created = 0;
          for (let q = 0; q < 4; q++) {
            const angle = yaw + q * (Math.PI / 2);
            const placed = this.placePiece(
              ownerId,
              'wall',
              'wood',
              {
                x: origin.x + Math.cos(angle) * (BUILD_GRID_SIZE / 2),
                y: origin.y,
                z: origin.z + Math.sin(angle) * (BUILD_GRID_SIZE / 2),
              },
              angle,
            );
            if (placed) created++;
          }
          return created;
        },
        exportBlueprintJson() {
          return JSON.stringify([...pieces.values()], null, 2);
        },
        importBlueprintJson(ownerId, json, origin) {
          const parsed = JSON.parse(json) as BuildPieceState[];
          let count = 0;
          for (const item of parsed) {
            if (
              this.placePiece(
                ownerId,
                item.kind,
                item.material,
                {
                  x: origin.x + item.gridX * BUILD_GRID_SIZE,
                  y: origin.y + item.gridY * BUILD_GRID_HEIGHT,
                  z: origin.z + item.gridZ * BUILD_GRID_SIZE,
                },
                item.rotationQuarter * (Math.PI / 2),
              )
            ) {
              count++;
            }
          }
          return count;
        },
        getAllPieces() {
          return [...pieces.values()];
        },
      };

      ctx.services.building = service;
    },
    update(ctx: IWorldContext, _dt: number) {
      const playerId = ctx.services.player?.getPlayerId();
      if (!playerId) return;
      const player = ctx.combatants.get(playerId);
      if (!player || !player.alive) return;

      if (ctx.input.wasPressed('KeyQ')) {
        player.isBuildingMode = !player.isBuildingMode;
      }
      if (ctx.input.wasPressed('KeyZ')) activeKind = 'wall';
      if (ctx.input.wasPressed('KeyX')) activeKind = 'floor';
      if (ctx.input.wasPressed('KeyC')) activeKind = 'ramp';
      if (ctx.input.wasPressed('KeyV')) activeKind = 'roof';
      if (ctx.input.wasPressed('KeyT')) {
        activeMaterial =
          activeMaterial === 'wood' ? 'stone' : activeMaterial === 'stone' ? 'metal' : 'wood';
      }

      if (player.isBuildingMode && ctx.input.isPointerLocked() && ctx.input.wasMousePressed(0)) {
        const forwardX = -Math.sin(player.yaw) * 4.5;
        const forwardZ = -Math.cos(player.yaw) * 4.5;
        ctx.services.building?.placePiece(
          player.id,
          activeKind,
          activeMaterial,
          {
            x: player.position.x + forwardX,
            y: player.position.y,
            z: player.position.z + forwardZ,
          },
          player.yaw,
        );
      }
    },
  };
}
