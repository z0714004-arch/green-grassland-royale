import {
  POI_BY_ID,
  sampleTerrainHeight,
  type GameModeId,
  type IGameModule,
  type IModeService,
  type IWorldContext,
  type MatchSnapshot,
  type NetDeltaPacket,
} from '@contracts/index';

/**
 * WINDOW 09 — Game Modes, Storm Ring, Loot Economy & Net Protocol Adapter
 * Exclusive write zone: src/modules/w09-modes-rules/**
 */
export function createW09ModesRulesModule(): IGameModule {
  let snapshot: MatchSnapshot = {
    mode: 'sandbox',
    phase: 'active',
    elapsedSec: 0,
    aliveCount: 1,
    totalCombatants: 1,
    sheepScore: 0,
    wolfScore: 0,
    storm: {
      phase: 0,
      currentCenter: { x: 0, y: 0, z: 0 },
      currentRadius: 480,
      nextCenter: { x: 0, y: 0, z: 0 },
      nextRadius: 320,
      shrinking: false,
      timeRemainingSec: 90,
      damagePerSec: 1,
    },
  };
  let tick = 0;

  return {
    windowId: 'w09',
    name: 'Game Modes & Rules',
    init(ctx: IWorldContext) {
      const service: IModeService = {
        startMode(mode: GameModeId, playerCharacter) {
          ctx.services.player?.setCharacter(playerCharacter);
          ctx.sandboxSettings.infiniteMaterials = mode === 'sandbox';
          ctx.sandboxSettings.infiniteAmmo = mode === 'sandbox';
          snapshot = {
            ...snapshot,
            mode,
            phase: 'active',
            elapsedSec: 0,
            sheepScore: 0,
            wolfScore: 0,
          };
          const botCount = mode === 'battle_royale' ? 16 : mode === 'tdm' ? 12 : 6;
          ctx.services.ai?.spawnBotsForMatch(mode, botCount);
          const spawnPoi = POI_BY_ID.goat_village.center;
          ctx.services.player?.teleport({
            x: spawnPoi.x,
            y: sampleTerrainHeight(spawnPoi.x, spawnPoi.z) + 0.5,
            z: spawnPoi.z + 12,
          });
          ctx.events.emit('match:start', { mode, playerCharacter });
          ctx.events.emit('match:snapshot', snapshot);
        },
        getSnapshot: () => snapshot,
        getSandboxSettings: () => ctx.sandboxSettings,
        serializeNetDelta(): NetDeltaPacket {
          return {
            tick: tick++,
            timestampMs: Date.now(),
            match: snapshot,
            combatants: [...ctx.combatants.values()].map((c) => ({
              id: c.id,
              x: c.position.x,
              y: c.position.y,
              z: c.position.z,
              yaw: c.yaw,
              hp: c.hp,
              shield: c.shield,
              anim: c.animState,
              weapon: c.activeWeaponId,
            })),
          };
        },
      };
      ctx.services.modes = service;

      ctx.events.on('sandbox:command', (cmd) => {
        if (cmd.type === 'teleport_poi') {
          const poi = POI_BY_ID[cmd.poiId as keyof typeof POI_BY_ID];
          if (poi) {
            ctx.services.player?.teleport({
              x: poi.center.x,
              y: sampleTerrainHeight(poi.center.x, poi.center.z) + 1,
              z: poi.center.z,
            });
          }
        } else if (cmd.type === 'switch_character') {
          ctx.services.player?.setCharacter(cmd.characterId);
        } else if (cmd.type === 'update_settings') {
          Object.assign(ctx.sandboxSettings, cmd.patch);
          if (cmd.patch.timeOfDayHours !== undefined) {
            ctx.services.terrain?.setTimeOfDay(cmd.patch.timeOfDayHours);
          }
        }
      });

      // Boot immediately into playable Sandbox baseline
      service.startMode('sandbox', 'xiyangyang');
    },
    update(ctx: IWorldContext, dt: number) {
      snapshot.elapsedSec += dt;
      let alive = 0;
      for (const c of ctx.combatants.values()) {
        if (c.alive) alive++;
      }
      snapshot.aliveCount = alive;
      snapshot.totalCombatants = ctx.combatants.size;
    },
  };
}
