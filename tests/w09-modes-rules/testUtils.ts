import * as THREE from 'three';
import {
  type CharacterId,
  type CombatantState,
  type Faction,
  type IInputManager,
  type IWorldContext,
  type Vec3,
  type WeaponId,
  type WeaponRarity,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';

export interface MockInputController extends IInputManager {
  pressKey(code: string): void;
  releaseKey(code: string): void;
}

export interface ServiceSpies {
  timeOfDayCalls: number[];
  teleports: Vec3[];
  characterChanges: CharacterId[];
  spawnedVehicles: Array<{ kind: 'sheep_buggy' | 'wolf_steam_car'; pos: Vec3 }>;
  givenWeapons: Array<{ combatantId: string; weaponId: WeaponId; rarity?: WeaponRarity }>;
  worldLootSpawns: Array<{ weaponId: WeaponId; rarity: WeaponRarity; pos: Vec3 }>;
  spawnedPrefabs: Array<{
    ownerId: string;
    prefabId: 'tower_1x1' | 'ramp_rush' | 'mini_fort';
    origin: Vec3;
    yaw: number;
  }>;
  importedBlueprints: Array<{ ownerId: string; json: string; origin: Vec3 }>;
  spawnedMatchBots: Array<{ mode: string; count: number }>;
  spawnedCustomBots: Array<{ characterId: CharacterId; faction: 'sheep' | 'wolf'; pos: Vec3 }>;
  clearBotsCalls: number;
}

export function createCombatant(
  id: string,
  overrides: Partial<CombatantState> = {},
): CombatantState {
  const isPlayer = overrides.isPlayer ?? id === 'player-local';
  const faction: Faction = overrides.faction ?? 'sheep';
  return {
    id,
    name: overrides.name ?? (isPlayer ? '喜羊羊 (玩家)' : `Bot ${id}`),
    isPlayer,
    characterId: overrides.characterId ?? (faction === 'wolf' ? 'huitailang' : 'xiyangyang'),
    faction,
    alive: overrides.alive ?? true,
    hp: overrides.hp ?? 100,
    maxHp: overrides.maxHp ?? 100,
    shield: overrides.shield ?? 50,
    maxShield: overrides.maxShield ?? 100,
    position: overrides.position ? { ...overrides.position } : { x: 0, y: 10, z: 0 },
    velocity: overrides.velocity ? { ...overrides.velocity } : { x: 0, y: 0, z: 0 },
    yaw: overrides.yaw ?? 0,
    pitch: overrides.pitch ?? 0,
    animState: overrides.animState ?? 'idle',
    activeSlot: overrides.activeSlot ?? 0,
    activeWeaponId: overrides.activeWeaponId ?? 'grassland_ar',
    isAiming: overrides.isAiming ?? false,
    isGliding: overrides.isGliding ?? false,
    isBuildingMode: overrides.isBuildingMode ?? false,
    inVehicleId: overrides.inVehicleId ?? null,
    materials: overrides.materials
      ? { ...overrides.materials }
      : { wood: 200, stone: 150, metal: 100 },
    kills: overrides.kills ?? 0,
    eliminatedBy: overrides.eliminatedBy,
    meta: overrides.meta ? { ...overrides.meta } : undefined,
  };
}

export function createMockWorldContext(): {
  ctx: IWorldContext;
  input: MockInputController;
  spies: ServiceSpies;
  player: CombatantState;
} {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1400);
  const events = new EventBus();
  const collisions = new CollisionRegistry();
  const combatants = new Map<string, CombatantState>();

  const downKeys = new Set<string>();
  const pressedKeys = new Set<string>();

  const input: MockInputController = {
    pressKey(code: string) {
      if (!downKeys.has(code)) pressedKeys.add(code);
      downKeys.add(code);
    },
    releaseKey(code: string) {
      downKeys.delete(code);
    },
    isDown: (code) => downKeys.has(code),
    wasPressed: (code) => pressedKeys.has(code),
    isMouseDown: () => false,
    wasMousePressed: () => false,
    getMouseDelta: () => ({ x: 0, y: 0 }),
    getWheelDelta: () => 0,
    isPointerLocked: () => false,
    requestPointerLock: () => {},
    endFrame() {
      pressedKeys.clear();
    },
  };

  const spies: ServiceSpies = {
    timeOfDayCalls: [],
    teleports: [],
    characterChanges: [],
    spawnedVehicles: [],
    givenWeapons: [],
    worldLootSpawns: [],
    spawnedPrefabs: [],
    importedBlueprints: [],
    spawnedMatchBots: [],
    spawnedCustomBots: [],
    clearBotsCalls: 0,
  };

  const player = createCombatant('player-local', {
    isPlayer: true,
    characterId: 'xiyangyang',
    faction: 'sheep',
  });
  combatants.set(player.id, player);

  let nextBot = 1;
  let exportedJson = '[{"kind":"wall","material":"wood","gridX":0,"gridY":0,"gridZ":0}]';

  const ctx: IWorldContext = {
    scene,
    camera,
    renderer: {
      domElement: document.createElement('canvas'),
      info: { render: { calls: 0, triangles: 0 } },
    } as unknown as THREE.WebGLRenderer,
    hudRoot: document.createElement('div'),
    events,
    collisions,
    input,
    services: {
      terrain: {
        getHeight: () => 8,
        setTimeOfDay(hours: number) {
          spies.timeOfDayCalls.push(hours);
        },
      },
      player: {
        getPlayerId: () => player.id,
        teleport(pos: Vec3) {
          spies.teleports.push({ ...pos });
          player.position = { ...pos };
          player.velocity = { x: 0, y: 0, z: 0 };
        },
        setCharacter(charId: CharacterId) {
          spies.characterChanges.push(charId);
          player.characterId = charId;
        },
        spawnVehicle(kind, pos) {
          spies.spawnedVehicles.push({ kind, pos: { ...pos } });
          return `veh-${spies.spawnedVehicles.length}`;
        },
        applyExternalImpulse(impulse: Vec3) {
          player.velocity.x += impulse.x;
          player.velocity.y += impulse.y;
          player.velocity.z += impulse.z;
        },
      },
      weapons: {
        getWeaponDef: (id) => ({
          id,
          nameZh: id,
          nameEn: id,
          category: 'hitscan',
          rarity: 'rare',
          damage: 25,
          headshotMultiplier: 1.5,
          buildingDamage: 30,
          fireRatePerSec: 5,
          magSize: 30,
          reloadSec: 2,
          spreadDeg: 1,
          adsSpreadDeg: 0.5,
          range: 200,
        }),
        getAllWeaponDefs: () => [],
        giveWeapon(combatantId, weaponId, rarity) {
          spies.givenWeapons.push({ combatantId, weaponId, rarity });
          const c = combatants.get(combatantId);
          if (!c) return false;
          c.activeWeaponId = weaponId;
          return true;
        },
        fireWeapon: () => true,
        spawnWorldLoot(weaponId, rarity, pos) {
          spies.worldLootSpawns.push({ weaponId, rarity, pos: { ...pos } });
          return `loot-${spies.worldLootSpawns.length}`;
        },
      },
      building: {
        placePiece: () => null,
        editPiece: () => true,
        damagePiece: () => false,
        spawnPrefab(ownerId, prefabId, origin, yaw) {
          spies.spawnedPrefabs.push({ ownerId, prefabId, origin: { ...origin }, yaw });
          return 12;
        },
        exportBlueprintJson: () => exportedJson,
        importBlueprintJson(ownerId, json, origin) {
          spies.importedBlueprints.push({ ownerId, json, origin: { ...origin } });
          exportedJson = json;
          return 4;
        },
        getAllPieces: () => [],
      },
      ai: {
        spawnBotsForMatch(mode, count) {
          spies.spawnedMatchBots.push({ mode, count });
          this.clearBots();
          for (let i = 0; i < count; i++) {
            const faction: 'sheep' | 'wolf' = i % 2 === 0 ? 'sheep' : 'wolf';
            this.spawnCustomBot(
              faction === 'wolf' ? 'huitailang' : 'feiyangyang',
              faction,
              { x: -100 + i * 10, y: 8, z: -80 + i * 5 },
            );
          }
        },
        spawnCustomBot(characterId, faction, pos) {
          spies.spawnedCustomBots.push({ characterId, faction, pos: { ...pos } });
          const id = `bot-${nextBot++}`;
          combatants.set(
            id,
            createCombatant(id, {
              isPlayer: false,
              characterId,
              faction,
              position: pos,
            }),
          );
          return id;
        },
        clearBots() {
          spies.clearBotsCalls++;
          for (const [id, c] of [...combatants.entries()]) {
            if (!c.isPlayer) combatants.delete(id);
          }
        },
        getBotCount() {
          let n = 0;
          for (const c of combatants.values()) if (!c.isPlayer) n++;
          return n;
        },
      },
    },
    combatants,
    lootAnchors: [],
    ziplineAnchors: [],
    launchPads: [],
    sandboxSettings: {
      infiniteMaterials: false,
      infiniteAmmo: false,
      godMode: false,
      gravityScale: 1.0,
      timeOfDayHours: 10.5,
      botAutoRespawn: true,
    },
    elapsedTime: 0,
  };

  return { ctx, input, spies, player };
}
