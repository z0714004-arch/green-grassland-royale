import * as THREE from 'three';
import {
  GOAT_VILLAGE_SITES,
  POI_BY_ID,
  type IGameModule,
  type IWorldContext,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

/**
 * WINDOW 02 — Goat Village (羊村) Full 3D Architecture
 * Exclusive write zone: src/modules/w02-goat-village/**
 */
export function createW02GoatVillageModule(): IGameModule {
  return {
    windowId: 'w02',
    name: 'Goat Village Architecture',
    init(ctx: IWorldContext) {
      const group = new THREE.Group();
      group.name = 'w02-goat-village-root';

      // Baseline Goat Village iconic gate placeholder so spawn area is immediately recognizable
      const gate = GOAT_VILLAGE_SITES.mainGate;
      const pillarMat = getStylizedMaterial('w02-gate-pillar', { color: 0xe2e8f0, roughness: 0.6 });
      const archMat = getStylizedMaterial('w02-gate-arch', { color: 0x38bdf8, roughness: 0.45 });

      const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10, 2.2), pillarMat);
      leftPillar.position.set(gate.x, gate.y + 5, gate.z - 6);
      leftPillar.castShadow = true;
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10, 2.2), pillarMat);
      rightPillar.position.set(gate.x, gate.y + 5, gate.z + 6);
      rightPillar.castShadow = true;
      group.add(rightPillar);

      const topArch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 15.5), archMat);
      topArch.position.set(gate.x, gate.y + 10.6, gate.z);
      topArch.castShadow = true;
      group.add(topArch);

      // Baseline plaza pad
      const plaza = GOAT_VILLAGE_SITES.centralPlaza;
      const plazaMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(14, 14.5, 0.35, 24),
        getStylizedMaterial('w02-plaza-stone', { color: 0xfef3c7, roughness: 0.85 }),
      );
      plazaMesh.position.set(plaza.x, plaza.y + 0.15, plaza.z);
      plazaMesh.receiveShadow = true;
      group.add(plazaMesh);

      ctx.scene.add(group);

      // Register baseline loot anchor in Goat Village
      ctx.lootAnchors.push({
        id: 'w02-plaza-chest-01',
        position: { x: plaza.x, y: plaza.y + 0.6, z: plaza.z },
        tier: 'chest',
        poiId: POI_BY_ID.goat_village.id,
        ownerWindow: 'w02',
      });
    },
    update(_ctx: IWorldContext, _dt: number) {
      // W02 Codex agent will animate windmill blades, electric gate pulse, clock tower, etc.
    },
  };
}
