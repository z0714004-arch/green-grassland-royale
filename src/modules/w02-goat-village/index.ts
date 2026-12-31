import {
  type IGameModule,
  type IWorldContext,
} from '@contracts/index';
import { buildCentralPlazaAndClockTower } from './centralPlaza';
import { buildPerimeterAndMainGate } from './perimeterGate';
import { buildAllSheepHouses } from './sheepHouses';
import { buildSchoolAndWarehouse } from './sheepSchool';
import { buildSlowyLab } from './slowyLab';
import {
  createVillageBuildContext,
  type DoorwayAudit,
  type VillageBuildContext,
  type VillageStats,
} from './villageBuilderUtils';
import { buildVillagePropsAndAnchors } from './villageProps';

export interface GoatVillageAuditMetadata {
  readonly doorwayAudits: readonly DoorwayAudit[];
  readonly stats: Readonly<VillageStats>;
  readonly siteKeys: readonly string[];
  readonly destructibleCount: number;
}

/**
 * WINDOW 02 — Goat Village (羊村) Full 3D Architecture & Props
 * Exclusive write zone: src/modules/w02-goat-village/**
 */
export function createW02GoatVillageModule(): IGameModule {
  let vctx: VillageBuildContext | null = null;
  let localElapsed = 0;

  return {
    windowId: 'w02',
    name: 'Goat Village Architecture',

    init(ctx: IWorldContext) {
      localElapsed = 0;
      vctx = createVillageBuildContext(ctx);

      // M1: Perimeter Electric Wall, Iconic Main Gate & 4 Corner Watchtowers
      buildPerimeterAndMainGate(vctx);
      // M2: Central Cobblestone Plaza, Golden Sheep Founder Fountain & Clock Tower
      buildCentralPlazaAndClockTower(vctx);
      // M2: Slowy's High-Tech Dome Laboratory & Attached Residential Wing
      buildSlowyLab(vctx);
      // M3: 2-Story Sheep School & Windmill Grain Warehouse
      buildSchoolAndWarehouse(vctx);
      // M4: 5 Named Enterable Sheep Cottages (Weslie, Tibbie, Paddi, Sparky, Jonie)
      buildAllSheepHouses(vctx);
      // M5: Street Lanterns, Destructible Cover, 28 Loot Anchors, 3 Ziplines & 2 Launch Pads
      buildVillagePropsAndAnchors(vctx);

      // Expose structured audit metadata on root.userData for integration/QA & automated verification
      const audit: GoatVillageAuditMetadata = {
        doorwayAudits: vctx.doorwayAudits,
        stats: { ...vctx.stats },
        siteKeys: [...vctx.siteGroups.keys()],
        destructibleCount: vctx.destructibles.length,
      };
      vctx.root.userData.w02Audit = audit;

      // Run 1 initial animation step at t=0 so InstancedMesh droplets/rotors are positioned immediately
      for (let i = 0; i < vctx.animatables.length; i++) {
        vctx.animatables[i]!(0, 0);
      }

      ctx.scene.add(vctx.root);
    },

    update(ctx: IWorldContext, dt: number) {
      if (!vctx) return;
      const safeDt = Math.max(0, Math.min(dt, 0.25));
      localElapsed += safeDt;

      // 1. Update animated landmarks (windmill, radar dish, electric fence, fountain, clock hands, glow)
      const anims = vctx.animatables;
      for (let i = 0; i < anims.length; i++) {
        anims[i]!(localElapsed, safeDt);
      }

      // 2. Sync destructible props with CollisionRegistry (hide destroyed props automatically)
      const destructibles = vctx.destructibles;
      for (let i = 0; i < destructibles.length; i++) {
        const item = destructibles[i]!;
        if (item.destroyed) continue;
        if (!ctx.collisions.get(item.colliderId)) {
          item.destroyed = true;
          item.object.visible = false;
        }
      }
    },

    dispose() {
      if (!vctx) return;
      const current = vctx;
      vctx = null;

      current.ctx.scene.remove(current.root);
      for (let i = 0; i < current.colliderIds.length; i++) {
        current.ctx.collisions.unregister(current.colliderIds[i]!);
      }
    },
  };
}
