import {
  CHARACTER_ROSTER,
  POI_BY_ID,
  sampleTerrainHeight,
  type CharacterId,
  type CombatantState,
  type IAIService,
  type IGameModule,
  type IWorldContext,
} from '@contracts/index';
import { SeededRandom } from '@core/index';

/**
 * WINDOW 08 — Smart AI Bots (Sheep Squad & Wolf Pack Tactics)
 * Exclusive write zone: src/modules/w08-ai-bots/**
 */
export function createW08AIBotsModule(): IGameModule {
  const botIds = new Set<string>();
  const rng = new SeededRandom(20261231);
  let nextBotNum = 1;

  return {
    windowId: 'w08',
    name: 'Smart AI Bots',
    init(ctx: IWorldContext) {
      const service: IAIService = {
        spawnBotsForMatch(_mode, count) {
          this.clearBots();
          const village = POI_BY_ID.goat_village.center;
          for (let i = 0; i < count; i++) {
            const desc = CHARACTER_ROSTER[i % CHARACTER_ROSTER.length]!;
            const angle = (i / Math.max(1, count)) * Math.PI * 2;
            const r = 28 + rng.range(0, 32);
            const x = village.x + Math.cos(angle) * r;
            const z = village.z + Math.sin(angle) * r;
            this.spawnCustomBot(desc.id, desc.faction === 'wolf' ? 'wolf' : 'sheep', {
              x,
              y: sampleTerrainHeight(x, z),
              z,
            });
          }
        },
        spawnCustomBot(characterId: CharacterId, faction, position) {
          const id = `bot-${nextBotNum++}`;
          const state: CombatantState = {
            id,
            name: `${characterId.toUpperCase()} #${nextBotNum - 1}`,
            isPlayer: false,
            characterId,
            faction,
            alive: true,
            hp: 100,
            maxHp: 100,
            shield: 25,
            maxShield: 100,
            position: { ...position },
            velocity: { x: 0, y: 0, z: 0 },
            yaw: rng.range(0, Math.PI * 2),
            pitch: 0,
            animState: 'idle',
            activeSlot: 0,
            activeWeaponId: 'grassland_ar',
            isAiming: false,
            isGliding: false,
            isBuildingMode: false,
            inVehicleId: null,
            materials: { wood: 200, stone: 100, metal: 50 },
            kills: 0,
          };
          botIds.add(id);
          ctx.combatants.set(id, state);
          const rig = ctx.services.characters?.createRig(id, characterId);
          if (rig) {
            rig.root.position.set(position.x, position.y, position.z);
          }
          return id;
        },
        clearBots() {
          for (const id of botIds) {
            ctx.combatants.delete(id);
            ctx.services.characters?.removeRig(id);
          }
          botIds.clear();
        },
        getBotCount() {
          return botIds.size;
        },
      };
      ctx.services.ai = service;
    },
    update(ctx: IWorldContext, dt: number) {
      // Minimal baseline idle patrol so bots visibly exist on day 0
      for (const id of botIds) {
        const bot = ctx.combatants.get(id);
        if (!bot || !bot.alive) continue;
        bot.yaw += dt * 0.4;
        const speed = 2.6;
        bot.position.x += Math.sin(bot.yaw) * speed * dt;
        bot.position.z += Math.cos(bot.yaw) * speed * dt;
        bot.position.y = sampleTerrainHeight(bot.position.x, bot.position.z);
        bot.animState = 'walk';
        const rig = ctx.services.characters?.getRig(id);
        if (rig) {
          rig.root.position.set(bot.position.x, bot.position.y, bot.position.z);
          rig.root.rotation.y = bot.yaw;
          rig.setAnimState('walk');
        }
      }
    },
  };
}
