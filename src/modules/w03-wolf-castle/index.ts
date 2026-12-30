import * as THREE from 'three';
import {
  POI_BY_ID,
  WOLF_CASTLE_SITES,
  type IGameModule,
  type IWorldContext,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

/**
 * WINDOW 03 — Wolf Castle (狼堡) & Secondary Landmarks
 * Exclusive write zone: src/modules/w03-wolf-castle/**
 */
export function createW03WolfCastleModule(): IGameModule {
  return {
    windowId: 'w03',
    name: 'Wolf Castle & Wild Landmarks',
    init(ctx: IWorldContext) {
      const group = new THREE.Group();
      group.name = 'w03-wolf-castle-root';

      // Baseline Wolf Castle silhouette placeholder on the SE crag
      const keep = WOLF_CASTLE_SITES.mainKeep;
      const wallMat = getStylizedMaterial('w03-castle-stone', { color: 0x334155, roughness: 0.85 });
      const roofMat = getStylizedMaterial('w03-castle-roof', { color: 0x7c2d12, roughness: 0.65 });

      const base = new THREE.Mesh(new THREE.BoxGeometry(26, 18, 24), wallMat);
      base.position.set(keep.x, keep.y + 9, keep.z);
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(10, 14, 6), roofMat);
      spire.position.set(keep.x, keep.y + 25, keep.z);
      spire.castShadow = true;
      group.add(spire);

      ctx.scene.add(group);

      ctx.collisions.register({
        id: 'w03-baseline-keep',
        tag: 'building_static',
        aabb: {
          minX: keep.x - 13,
          maxX: keep.x + 13,
          minY: keep.y,
          maxY: keep.y + 18,
          minZ: keep.z - 12,
          maxZ: keep.z + 12,
        },
        ownerWindow: 'w03',
      });

      ctx.lootAnchors.push({
        id: 'w03-castle-chest-01',
        position: { x: WOLF_CASTLE_SITES.courtyard.x, y: WOLF_CASTLE_SITES.courtyard.y + 0.6, z: WOLF_CASTLE_SITES.courtyard.z },
        tier: 'chest',
        poiId: POI_BY_ID.wolf_castle.id,
        ownerWindow: 'w03',
      });
    },
    update(_ctx: IWorldContext, _dt: number) {
      // W03 Codex agent will animate windmill farm, boiling pot steam, wolf beacon, drawbridge.
    },
  };
}
