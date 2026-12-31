import {
  type IGameModule,
  type IWorldContext,
} from '@contracts/index';
import {
  createW03BuildContext,
  getW03Materials,
  type W03BuildContext,
} from './castleUtils';
import { buildWolfCastleOuter } from './wolfCastleMain';
import { buildWolfCastleKeepAndLab } from './wolfCastleInteriors';
import { buildWindmillFarm } from './windmillFarm';
import { buildRiverMarket } from './riverMarket';
import { buildWildLandmarks } from './wildLandmarks';

/**
 * WINDOW 03 — Wolf Castle (狼堡) & 5 Wild Grassland Landmarks
 * Exclusive write zone: src/modules/w03-wolf-castle/**
 *
 * Owned POIs:
 * 1. wolf_castle (狼堡) — Wolf-Head Keep, 3-level Boiling Pot Hall, Lab Wing, Moat/Drawbridge, Secret Tunnel
 * 2. windmill_farm (大风车农场) — Rotating Windmill, Enterable Red Barn + Loft, Silo, Water Tower, Tractor
 * 3. river_market (河畔木桥集市) — Arched River Bridge, Striped Stalls, Pier, Bobbing Rowboat, Lanterns
 * 4. mushroom_camp (蘑菇森林营地) — Multi-level Spotted Mushrooms, Rope Skybridges, Campfire, Bounce Pads
 * 5. wolf_outpost (狼族前哨站) — Iron-Spike Bunker, Rotating Radar Mast, Watchtower, Vehicle Pad
 * 6. cliff_observatory (悬崖瞭望台) — Rotating Telescope Dome, Glass Skywalk, Jump Pad, Long Zipline
 */
export function createW03WolfCastleModule(): IGameModule {
  let buildCtx: W03BuildContext | null = null;
  let animTime = 0;
  let destructibleSyncTimer = 0;

  return {
    windowId: 'w03',
    name: 'Wolf Castle & Wild Landmarks',

    init(ctx: IWorldContext) {
      const b = createW03BuildContext(ctx);
      const mats = getW03Materials();

      // Build all 6 owned POIs strictly inside their frozen reservedBounds
      buildWolfCastleOuter(b, mats);
      buildWolfCastleKeepAndLab(b, mats);
      buildWindmillFarm(b, mats);
      buildRiverMarket(b, mats);
      buildWildLandmarks(b, mats);

      ctx.scene.add(b.root);
      buildCtx = b;
      animTime = 0;
      destructibleSyncTimer = 0;
    },

    update(ctx: IWorldContext, dt: number) {
      if (!buildCtx || dt <= 0) return;
      const safeDt = Math.min(dt, 0.1);
      animTime += safeDt;

      const { spinners, oscillators, bubbles, flickers, bounceCaps, teslaRings } = buildCtx.anims;

      // 1. Continuous spinners (windmill blades, radar mast, lab gears, observatory astrolabe)
      for (let i = 0; i < spinners.length; i++) {
        const s = spinners[i]!;
        if (s.axis === 'x') s.obj.rotation.x += s.speed * safeDt;
        else if (s.axis === 'y') s.obj.rotation.y += s.speed * safeDt;
        else s.obj.rotation.z += s.speed * safeDt;
      }

      // 2. Smooth harmonic oscillators (banners, bobbing rowboat, telescope dome, mega-cannon, lanterns)
      for (let i = 0; i < oscillators.length; i++) {
        const o = oscillators[i]!;
        const v = o.base + Math.sin(animTime * o.freq + o.phase) * o.amp;
        if (o.mode === 'position') {
          if (o.axis === 'x') o.obj.position.x = v;
          else if (o.axis === 'y') o.obj.position.y = v;
          else o.obj.position.z = v;
        } else {
          if (o.axis === 'x') o.obj.rotation.x = v;
          else if (o.axis === 'y') o.obj.rotation.y = v;
          else o.obj.rotation.z = v;
        }
      }

      // 3. Boiling cauldron rising green/purple steam bubbles (zero-allocation loop)
      for (let i = 0; i < bubbles.length; i++) {
        const bub = bubbles[i]!;
        const progress = (animTime * bub.speed + bub.phase) % 1;
        const y = bub.baseY + progress * bub.riseHeight;
        const wobble = Math.sin(animTime * 3.0 + bub.phase * 5) * 0.25;
        bub.mesh.position.set(bub.baseX + wobble, y, bub.baseZ - wobble * 0.7);
        const scale = bub.baseRadius * Math.sin(progress * Math.PI) * 1.15 + 0.12;
        bub.mesh.scale.set(scale, scale, scale);
      }

      // 4. Flickering torches, campfire flames, cauldron fire & glowing spore lanterns
      for (let i = 0; i < flickers.length; i++) {
        const fl = flickers[i]!;
        const pulse = fl.baseScale * (0.9 + 0.16 * Math.sin(animTime * fl.speed + fl.phase));
        fl.mesh.scale.set(pulse, pulse * 1.08, pulse);
      }

      // 5. Bouncy mushroom pads & launch pad glow rings pulsing softly
      for (let i = 0; i < bounceCaps.length; i++) {
        const cap = bounceCaps[i]!;
        const bob = Math.sin(animTime * 3.2 + cap.phase) * 0.06;
        cap.mesh.position.y = cap.baseY + bob;
      }

      // 6. Wolffy's Lab Tesla coil electric plasma rings pulsing & tilting
      for (let i = 0; i < teslaRings.length; i++) {
        const tr = teslaRings[i]!;
        const pulse = tr.baseScale * (0.85 + 0.28 * Math.sin(animTime * 8.5 + tr.phase));
        tr.mesh.scale.set(pulse, pulse, pulse);
        tr.mesh.rotation.y = animTime * 3.4 + tr.phase;
        tr.mesh.rotation.x = Math.PI * 0.5 + Math.sin(animTime * 5.0 + tr.phase) * 0.35;
      }

      // 7. Sync destructible props visibility when W06/W07 destroys their colliders
      destructibleSyncTimer += safeDt;
      if (destructibleSyncTimer >= 0.1) {
        destructibleSyncTimer = 0;
        const list = buildCtx.destructibles;
        for (let i = 0; i < list.length; i++) {
          const item = list[i]!;
          if (!item.destroyed && !ctx.collisions.get(item.id)) {
            item.destroyed = true;
            item.object.visible = false;
          }
        }
      }
    },

    dispose() {
      if (!buildCtx) return;
      for (const cid of buildCtx.colliderIds) {
        buildCtx.ctx.collisions.unregister(cid);
      }
      buildCtx.root.parent?.remove(buildCtx.root);
      for (const geo of buildCtx.ownedGeometries) {
        geo.dispose();
      }
      for (const mat of buildCtx.ownedMaterials) {
        mat.dispose();
      }
      for (const tex of buildCtx.ownedTextures) {
        tex.dispose();
      }
      buildCtx = null;
    },
  };
}
