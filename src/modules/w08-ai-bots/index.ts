import {
  CHARACTER_BY_ID,
  CHARACTER_ROSTER,
  GOAT_VILLAGE_SITES,
  POI_BY_ID,
  POI_ZONES,
  WOLF_CASTLE_SITES,
  sampleTerrainHeight,
  type CharacterId,
  type CombatantState,
  type GameModeId,
  type IAIService,
  type IGameModule,
  type IWorldContext,
  type StormState,
  type Vec3,
} from '@contracts/index';
import { SeededRandom } from '@core/index';
import type { AIGlobalState, BotBrain } from './aiTypes';
import { GrasslandNavGraph } from './navGraph';
import { handleCombatDamageReflex, handleWeaponFiredPerception } from './perception';
import { createStarterWeapons, getCharacterProfile } from './personalities';
import { stepAIScheduler } from './scheduler';

export type { AIGlobalState, AISimMetrics, BotBrain, PersonalityProfile } from './aiTypes';
export { GrasslandNavGraph } from './navGraph';
export { getArchetypeProfile, getCharacterProfile } from './personalities';
export { isHostileTarget } from './perception';

const SHEEP_ROSTER: readonly CharacterId[] = CHARACTER_ROSTER.filter(
  (c) => c.faction === 'sheep',
).map((c) => c.id);

const WOLF_ROSTER: readonly CharacterId[] = CHARACTER_ROSTER.filter(
  (c) => c.faction === 'wolf',
).map((c) => c.id);

const GOAT_SPAWN_ANCHORS: readonly Vec3[] = [
  GOAT_VILLAGE_SITES.centralPlaza,
  GOAT_VILLAGE_SITES.mainGate,
  GOAT_VILLAGE_SITES.slowyLab,
  GOAT_VILLAGE_SITES.school,
  GOAT_VILLAGE_SITES.weslieHouse,
  GOAT_VILLAGE_SITES.tibbieHouse,
  GOAT_VILLAGE_SITES.paddiHouse,
  GOAT_VILLAGE_SITES.sparkyHouse,
];

const WOLF_SPAWN_ANCHORS: readonly Vec3[] = [
  WOLF_CASTLE_SITES.courtyard,
  WOLF_CASTLE_SITES.drawbridge,
  WOLF_CASTLE_SITES.mainKeep,
  WOLF_CASTLE_SITES.wolfLabWing,
  WOLF_CASTLE_SITES.secretTunnelExit,
  POI_BY_ID.wolf_outpost.center,
];

function createDefaultStorm(): StormState {
  return {
    phase: 0,
    currentCenter: { x: 0, y: 0, z: 0 },
    currentRadius: 480,
    nextCenter: { x: 0, y: 0, z: 0 },
    nextRadius: 320,
    shrinking: false,
    timeRemainingSec: 90,
    damagePerSec: 1,
  };
}

/**
 * WINDOW 08 — Smart AI Bots (Sheep Squad & Wolf Pack Tactics)
 * Exclusive write zone: src/modules/w08-ai-bots/**
 */
export function createW08AIBotsModule(): IGameModule {
  const navGraph = new GrasslandNavGraph();
  const rng = new SeededRandom(20261231);
  let nextBotNum = 1;
  let unsubscribers: Array<() => void> = [];

  const aiState: AIGlobalState = {
    mode: 'sandbox',
    storm: createDefaultStorm(),
    brains: new Map<string, BotBrain>(),
    botOrder: [],
    thinkCursor: 0,
    respawnQueue: [],
    supplyDrops: [],
    metrics: {
      activeBots: 0,
      aliveBots: 0,
      thinksThisFrame: 0,
      totalThinks: 0,
      totalPanicBuilds: 0,
      totalShotsFired: 0,
      totalStuckRecoveries: 0,
      totalLootPickups: 0,
      lastUpdateMs: 0,
    },
  };

  function createBotEntity(
    ctx: IWorldContext,
    characterId: CharacterId,
    faction: 'sheep' | 'wolf',
    position: Vec3,
    options?: { gliding?: boolean; dropTarget?: Vec3 },
  ): string {
    const num = nextBotNum++;
    const id = `bot-${num}`;
    const desc = CHARACTER_BY_ID[characterId];
    const profile = getCharacterProfile(characterId);
    const isBR = aiState.mode === 'battle_royale';
    const isGliding = Boolean(options?.gliding);
    const weapons = createStarterWeapons(characterId, isBR);
    const primaryWeapon = weapons.find((w) => w !== 'harvest_pan') ?? weapons[0] ?? 'grassland_ar';

    const groundY = sampleTerrainHeight(position.x, position.z);
    const spawnY = isGliding ? Math.max(position.y, groundY + 60) : position.y;
    const spawnYaw = rng.range(0, Math.PI * 2);

    const state: CombatantState = {
      id,
      name: `${desc.nameZh} #${num}`,
      isPlayer: false,
      characterId,
      faction,
      alive: true,
      hp: 100,
      maxHp: 100,
      shield: isBR ? 25 : 50,
      maxShield: 100,
      position: { x: position.x, y: spawnY, z: position.z },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: spawnYaw,
      pitch: 0,
      animState: isGliding ? 'glide' : 'idle',
      activeSlot: 0,
      activeWeaponId: primaryWeapon,
      isAiming: false,
      isGliding,
      isBuildingMode: false,
      inVehicleId: null,
      materials: isBR
        ? { wood: 160, stone: 80, metal: 40 }
        : { wood: 260, stone: 140, metal: 80 },
      kills: 0,
      meta: {
        aiArchetype: profile.archetype,
        aiLabel: profile.labelZh,
      },
    };

    ctx.combatants.set(id, state);
    ctx.services.weapons?.giveWeapon(id, primaryWeapon);

    const rig = ctx.services.characters?.createRig(id, characterId);
    if (rig) {
      rig.root.position.set(state.position.x, state.position.y, state.position.z);
      rig.root.rotation.y = spawnYaw;
      rig.setAnimState(state.animState);
      rig.setGliderVisible(isGliding);
    }

    const brain: BotBrain = {
      id,
      characterId,
      faction,
      profile,
      state: isGliding ? 'glide_drop' : 'patrol',
      stateTimer: 0,
      targetId: null,
      threats: new Map(),
      path: [],
      pathIndex: 0,
      goalPos: null,
      goalPoiId: null,
      moveDirX: 0,
      moveDirZ: 0,
      desiredSpeed: 0,
      desiredYaw: spawnYaw,
      desiredPitch: 0,
      grounded: !isGliding,
      jumpCooldown: 0,
      strafeDir: rng.next() < 0.5 ? -1 : 1,
      strafeTimer: rng.range(0.4, 1.4),
      burstTimer: rng.range(0.5, 1.2),
      burstActive: true,
      fireCooldown: 0,
      panicBuildCooldown: 0,
      panicBuildPending: false,
      rampRushCooldown: 0,
      lastDamagedAt: -999,
      lastAttackerId: null,
      lastAttackerPos: null,
      healTimer: 0,
      healKind: null,
      medkits: 1,
      shields: isBR ? 1 : 2,
      weapons,
      lootedAnchorIds: new Set(),
      targetLootId: null,
      stuckTimer: 0,
      lastProgressPos: { x: state.position.x, y: state.position.y, z: state.position.z },
      avoidYawOffset: 0,
      avoidTimer: 0,
      stuckRecoveryCount: 0,
      dropTarget: options?.dropTarget ? { ...options.dropTarget } : null,
      spawnHome: { x: position.x, y: groundY, z: position.z },
      lastThinkAt: ctx.elapsedTime - rng.range(0.05, 0.2),
      urgentReflex: false,
      stormInwardBoost: false,
      buildFlashTimer: 0,
      shootFlashTimer: 0,
      crouching: false,
      respawnScheduled: false,
    };

    aiState.brains.set(id, brain);
    aiState.botOrder.push(id);
    aiState.metrics.activeBots = aiState.brains.size;
    return id;
  }

  function clearAllBots(ctx: IWorldContext): void {
    for (const id of aiState.brains.keys()) {
      ctx.combatants.delete(id);
      ctx.services.characters?.removeRig(id);
    }
    aiState.brains.clear();
    aiState.botOrder.length = 0;
    aiState.respawnQueue.length = 0;
    aiState.thinkCursor = 0;
    aiState.metrics.activeBots = 0;
    aiState.metrics.aliveBots = 0;
  }

  function spawnMatchBots(ctx: IWorldContext, mode: GameModeId, count: number): void {
    clearAllBots(ctx);
    aiState.mode = mode;

    const currentSnapshot = ctx.services.modes?.getSnapshot();
    if (currentSnapshot?.storm) {
      aiState.storm = { ...currentSnapshot.storm };
    }

    const clampedCount = Math.max(0, Math.floor(count));

    if (mode === 'battle_royale') {
      // Battle Royale: spread all 9 iconic characters gliding down onto the 8 POIs!
      for (let i = 0; i < clampedCount; i++) {
        const desc = CHARACTER_ROSTER[i % CHARACTER_ROSTER.length]!;
        const poi = POI_ZONES[i % POI_ZONES.length]!;
        const angle = (i / Math.max(1, clampedCount)) * Math.PI * 2 + rng.range(-0.35, 0.35);
        const dropRadius = rng.range(8, Math.max(18, poi.flatRadius * 0.65));
        const tx = poi.center.x + Math.cos(angle) * dropRadius;
        const tz = poi.center.z + Math.sin(angle) * dropRadius;
        const groundY = sampleTerrainHeight(tx, tz);
        const dropAltitude = groundY + rng.range(64, 96);
        const spawnX = tx - Math.cos(angle) * rng.range(18, 42);
        const spawnZ = tz - Math.sin(angle) * rng.range(18, 42);

        createBotEntity(
          ctx,
          desc.id,
          desc.faction === 'wolf' ? 'wolf' : 'sheep',
          { x: spawnX, y: dropAltitude, z: spawnZ },
          {
            gliding: true,
            dropTarget: { x: tx, y: groundY, z: tz },
          },
        );
      }
      return;
    }

    if (mode === 'tdm') {
      // Team Deathmatch: balanced Sheep Squad at Goat Village vs Wolf Pack at Wolf Castle
      const sheepCount = Math.ceil(clampedCount / 2);
      const wolfCount = Math.floor(clampedCount / 2);

      for (let i = 0; i < sheepCount; i++) {
        const charId = SHEEP_ROSTER[i % SHEEP_ROSTER.length]!;
        const anchor = GOAT_SPAWN_ANCHORS[i % GOAT_SPAWN_ANCHORS.length]!;
        const x = anchor.x + rng.range(-10, 10);
        const z = anchor.z + rng.range(-10, 10);
        createBotEntity(ctx, charId, 'sheep', {
          x,
          y: sampleTerrainHeight(x, z),
          z,
        });
      }

      for (let i = 0; i < wolfCount; i++) {
        const charId = WOLF_ROSTER[i % WOLF_ROSTER.length]!;
        const anchor = WOLF_SPAWN_ANCHORS[i % WOLF_SPAWN_ANCHORS.length]!;
        const x = anchor.x + rng.range(-10, 10);
        const z = anchor.z + rng.range(-10, 10);
        createBotEntity(ctx, charId, 'wolf', {
          x,
          y: sampleTerrainHeight(x, z),
          z,
        });
      }
      return;
    }

    // Sandbox: lively mix of Sheep & Wolf bots around Goat Village & Central Meadow
    const sandboxCenters = [
      POI_BY_ID.goat_village.center,
      POI_BY_ID.central_meadow.center,
      POI_BY_ID.river_market.center,
    ];
    for (let i = 0; i < clampedCount; i++) {
      const desc = CHARACTER_ROSTER[i % CHARACTER_ROSTER.length]!;
      const hub = sandboxCenters[i % sandboxCenters.length]!;
      const angle = (i / Math.max(1, clampedCount)) * Math.PI * 2;
      const dist = 16 + rng.range(0, 26);
      const x = hub.x + Math.cos(angle) * dist;
      const z = hub.z + Math.sin(angle) * dist;
      createBotEntity(ctx, desc.id, desc.faction === 'wolf' ? 'wolf' : 'sheep', {
        x,
        y: sampleTerrainHeight(x, z),
        z,
      });
    }
  }

  return {
    windowId: 'w08',
    name: 'Smart AI Bots',
    init(ctx: IWorldContext) {
      const service: IAIService = {
        spawnBotsForMatch(mode, count) {
          spawnMatchBots(ctx, mode, count);
        },
        spawnCustomBot(characterId: CharacterId, faction, position) {
          const groundY = sampleTerrainHeight(position.x, position.z);
          const safePos: Vec3 = {
            x: position.x,
            y: Number.isFinite(position.y) ? position.y : groundY,
            z: position.z,
          };
          return createBotEntity(ctx, characterId, faction, safePos);
        },
        clearBots() {
          clearAllBots(ctx);
        },
        getBotCount() {
          return aiState.brains.size;
        },
      };
      ctx.services.ai = service;

      // Clean up any previous listeners if re-initialized
      for (const off of unsubscribers) off();
      unsubscribers = [];

      unsubscribers.push(
        ctx.events.on('match:start', (payload) => {
          aiState.mode = payload.mode;
        }),
      );

      unsubscribers.push(
        ctx.events.on('match:snapshot', (snapshot) => {
          aiState.mode = snapshot.mode;
          aiState.storm = { ...snapshot.storm };
        }),
      );

      unsubscribers.push(
        ctx.events.on('storm:updated', (storm) => {
          aiState.storm = { ...storm };
        }),
      );

      unsubscribers.push(
        ctx.events.on('weapon:fired', (payload) => {
          handleWeaponFiredPerception(ctx, aiState.brains, aiState.mode, payload, ctx.elapsedTime);
        }),
      );

      unsubscribers.push(
        ctx.events.on('combat:damage', (payload) => {
          handleCombatDamageReflex(ctx, aiState.brains, aiState.mode, payload, ctx.elapsedTime);
        }),
      );

      unsubscribers.push(
        ctx.events.on('combat:eliminated', (payload) => {
          const brain = aiState.brains.get(payload.victimId);
          const bot = ctx.combatants.get(payload.victimId);
          if (!brain || !bot) return;

          bot.alive = false;
          bot.animState = 'knocked';
          bot.isGliding = false;
          ctx.services.characters?.getRig(bot.id)?.setAnimState('knocked');
          ctx.services.characters?.getRig(bot.id)?.setGliderVisible(false);

          if (!brain.respawnScheduled) {
            if (aiState.mode === 'tdm') {
              brain.respawnScheduled = true;
              const anchors = brain.faction === 'sheep' ? GOAT_SPAWN_ANCHORS : WOLF_SPAWN_ANCHORS;
              const anchor = rng.pick(anchors);
              const rx = anchor.x + rng.range(-10, 10);
              const rz = anchor.z + rng.range(-10, 10);
              aiState.respawnQueue.push({
                characterId: brain.characterId,
                faction: brain.faction,
                position: { x: rx, y: sampleTerrainHeight(rx, rz), z: rz },
                respawnAt: ctx.elapsedTime + 5.0,
                mode: 'tdm',
              });
            } else if (aiState.mode === 'sandbox' && ctx.sandboxSettings.botAutoRespawn) {
              brain.respawnScheduled = true;
              aiState.respawnQueue.push({
                characterId: brain.characterId,
                faction: brain.faction,
                position: { ...brain.spawnHome },
                respawnAt: ctx.elapsedTime + 4.0,
                mode: 'sandbox',
              });
            }
          }
        }),
      );

      unsubscribers.push(
        ctx.events.on('supply:drop', (payload) => {
          aiState.supplyDrops.push({
            id: payload.id,
            position: { ...payload.position },
            spawnedAt: ctx.elapsedTime,
          });
          if (aiState.supplyDrops.length > 8) {
            aiState.supplyDrops.shift();
          }
        }),
      );

      unsubscribers.push(
        ctx.events.on('sandbox:command', (cmd) => {
          if (ctx.services.modes) return;
          if (cmd.type === 'clear_bots') {
            service.clearBots();
          } else if (cmd.type === 'spawn_bot') {
            const spawnCount = Math.max(1, Math.min(24, cmd.count ?? 1));
            const playerId = ctx.services.player?.getPlayerId();
            const player = playerId ? ctx.combatants.get(playerId) : undefined;
            const origin = player?.position ?? POI_BY_ID.goat_village.center;
            const faction: 'sheep' | 'wolf' = cmd.faction === 'wolf' ? 'wolf' : 'sheep';

            for (let i = 0; i < spawnCount; i++) {
              const angle = rng.range(0, Math.PI * 2);
              const dist = rng.range(10, 22);
              const x = origin.x + Math.cos(angle) * dist;
              const z = origin.z + Math.sin(angle) * dist;
              service.spawnCustomBot(cmd.characterId, faction, {
                x,
                y: sampleTerrainHeight(x, z),
                z,
              });
            }
          }
        }),
      );
    },

    update(ctx: IWorldContext, dt: number) {
      stepAIScheduler(ctx, aiState, navGraph, dt, rng, (characterId, faction, pos) => {
        // Reuse/remove old dead bot entries when respawning to keep bot count bounded
        for (const [oldId, oldBrain] of aiState.brains) {
          const oldState = ctx.combatants.get(oldId);
          if (
            oldState &&
            !oldState.alive &&
            oldBrain.respawnScheduled &&
            oldBrain.characterId === characterId &&
            oldBrain.faction === faction
          ) {
            ctx.combatants.delete(oldId);
            ctx.services.characters?.removeRig(oldId);
            aiState.brains.delete(oldId);
            const idx = aiState.botOrder.indexOf(oldId);
            if (idx >= 0) aiState.botOrder.splice(idx, 1);
            break;
          }
        }
        return createBotEntity(ctx, characterId, faction, pos);
      });
    },

    dispose() {
      for (const off of unsubscribers) off();
      unsubscribers = [];
      aiState.brains.clear();
      aiState.botOrder.length = 0;
      aiState.respawnQueue.length = 0;
      aiState.supplyDrops.length = 0;
    },
  };
}
