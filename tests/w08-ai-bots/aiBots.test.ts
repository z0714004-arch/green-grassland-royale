import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  CHARACTER_ROSTER,
  POI_BY_ID,
  POI_ZONES,
  sampleTerrainHeight,
  type BuildMaterial,
  type BuildPieceKind,
  type BuildPieceState,
  type CharacterAnimState,
  type CharacterId,
  type CombatantState,
  type IBuildingService,
  type ICharacterRigInstance,
  type ICharacterService,
  type IInputManager,
  type IWeaponService,
  type IWorldContext,
  type StormState,
  type Vec3,
  type WeaponDef,
  type WeaponId,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';
import {
  GrasslandNavGraph,
  createW08AIBotsModule,
  getCharacterProfile,
  isHostileTarget,
} from '@modules/w08-ai-bots/index';

interface MockWorldHarness {
  ctx: IWorldContext;
  placePieceSpy: ReturnType<typeof vi.fn>;
  fireWeaponSpy: ReturnType<typeof vi.fn>;
  giveWeaponSpy: ReturnType<typeof vi.fn>;
  placedPieces: BuildPieceState[];
  firedShots: Array<{ shooterId: string; origin: Vec3; direction: Vec3 }>;
  rigs: Map<string, { rig: ICharacterRigInstance; hitFlashes: number; gliderVisible: boolean; lastAnim: CharacterAnimState }>;
}

function createMockWorldContext(): MockWorldHarness {
  const events = new EventBus();
  const collisions = new CollisionRegistry();
  const combatants = new Map<string, CombatantState>();
  const placedPieces: BuildPieceState[] = [];
  const firedShots: Array<{ shooterId: string; origin: Vec3; direction: Vec3 }> = [];
  const rigs = new Map<
    string,
    { rig: ICharacterRigInstance; hitFlashes: number; gliderVisible: boolean; lastAnim: CharacterAnimState }
  >();

  let pieceSeq = 1;
  const placePieceSpy = vi.fn(
    (
      ownerId: string,
      kind: BuildPieceKind,
      material: BuildMaterial,
      worldPos: Vec3,
      yaw: number,
    ): BuildPieceState => {
      const piece: BuildPieceState = {
        id: `test-build-${pieceSeq++}`,
        kind,
        material,
        gridX: Math.round(worldPos.x / 4),
        gridY: Math.max(0, Math.round(worldPos.y / 3.6)),
        gridZ: Math.round(worldPos.z / 4),
        rotationQuarter: ((((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3),
        editMask: 0b111111111,
        hp: 150,
        maxHp: 150,
        buildProgress: 1,
        ownerId,
        isGrounded: true,
      };
      placedPieces.push(piece);
      return piece;
    },
  );

  const buildingService: IBuildingService = {
    placePiece: placePieceSpy,
    editPiece: () => true,
    damagePiece: () => false,
    spawnPrefab: () => 4,
    exportBlueprintJson: () => '[]',
    importBlueprintJson: () => 0,
    getAllPieces: () => placedPieces,
  };

  const defaultWeaponDef = (id: WeaponId): WeaponDef => ({
    id,
    nameZh: id,
    nameEn: id,
    category: id === 'harvest_pan' ? 'melee' : id === 'radish_rpg' ? 'projectile' : 'hitscan',
    rarity: 'rare',
    damage: 28,
    headshotMultiplier: 1.5,
    buildingDamage: 35,
    fireRatePerSec: 6,
    magSize: 30,
    reloadSec: 2,
    spreadDeg: 2,
    adsSpreadDeg: 0.7,
    range: id === 'harvest_pan' ? 3.5 : 220,
    projectileSpeed: id === 'radish_rpg' ? 42 : undefined,
  });

  const giveWeaponSpy = vi.fn((combatantId: string, weaponId: WeaponId) => {
    const c = combatants.get(combatantId);
    if (!c) return false;
    c.activeWeaponId = weaponId;
    return true;
  });

  const fireWeaponSpy = vi.fn((combatantId: string, origin: Vec3, direction: Vec3) => {
    const shooter = combatants.get(combatantId);
    if (!shooter || !shooter.alive) return false;
    firedShots.push({ shooterId: combatantId, origin: { ...origin }, direction: { ...direction } });
    events.emit('weapon:fired', {
      shooterId: combatantId,
      weaponId: shooter.activeWeaponId,
      origin,
      direction,
    });
    return true;
  });

  const weaponService: IWeaponService = {
    getWeaponDef: defaultWeaponDef,
    getAllWeaponDefs: () => [defaultWeaponDef('grassland_ar')],
    giveWeapon: giveWeaponSpy,
    fireWeapon: fireWeaponSpy,
    spawnWorldLoot: () => 'loot-1',
  };

  const characterService: ICharacterService = {
    createRig(entityId: string, characterId: CharacterId): ICharacterRigInstance {
      const root = new THREE.Group();
      const record = {
        hitFlashes: 0,
        gliderVisible: false,
        lastAnim: 'idle' as CharacterAnimState,
        rig: null as unknown as ICharacterRigInstance,
      };
      const rig: ICharacterRigInstance = {
        id: entityId,
        characterId,
        root,
        rightHandSocket: new THREE.Object3D(),
        backSocket: new THREE.Object3D(),
        headSocket: new THREE.Object3D(),
        setAnimState(state) {
          record.lastAnim = state;
        },
        setGliderVisible(visible) {
          record.gliderVisible = visible;
        },
        triggerHitFlash() {
          record.hitFlashes += 1;
        },
        update() {},
        dispose() {},
      };
      record.rig = rig;
      rigs.set(entityId, record);
      return rig;
    },
    getRig(entityId) {
      return rigs.get(entityId)?.rig;
    },
    removeRig(entityId) {
      rigs.delete(entityId);
    },
  };

  const dummyInput: IInputManager = {
    isDown: () => false,
    wasPressed: () => false,
    isMouseDown: () => false,
    wasMousePressed: () => false,
    getMouseDelta: () => ({ x: 0, y: 0 }),
    getWheelDelta: () => 0,
    isPointerLocked: () => false,
    requestPointerLock: () => {},
    endFrame: () => {},
  };

  const ctx: IWorldContext = {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
    hudRoot: document.createElement('div'),
    events,
    collisions,
    input: dummyInput,
    services: {
      building: buildingService,
      weapons: weaponService,
      characters: characterService,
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

  return {
    ctx,
    placePieceSpy,
    fireWeaponSpy,
    giveWeaponSpy,
    placedPieces,
    firedShots,
    rigs,
  };
}

function stepFrames(
  ctx: IWorldContext,
  mod: ReturnType<typeof createW08AIBotsModule>,
  frames: number,
  dt = 1 / 60,
): void {
  for (let i = 0; i < frames; i++) {
    ctx.elapsedTime += dt;
    mod.update(ctx, dt);
  }
}

describe('W08 Smart AI Bots — Spatial Nav, Personalities, Combat, Panic-Building & Modes', () => {
  it('connects all 8 POI_ZONES across GrasslandNavGraph with valid paths over river bridges', () => {
    const graph = new GrasslandNavGraph();
    for (const poi of POI_ZONES) {
      const node = graph.getNodeById(`poi:${poi.id}`);
      expect(node, `Missing nav node for POI ${poi.id}`).toBeDefined();
      expect(node!.neighbors.length).toBeGreaterThan(0);
    }

    // Goat Village (NW) -> Wolf Castle (SE) must produce a multi-hop route
    const gvToWc = graph.findPath(POI_BY_ID.goat_village.center, POI_BY_ID.wolf_castle.center);
    expect(gvToWc.length).toBeGreaterThanOrEqual(4);
    const last = gvToWc[gvToWc.length - 1]!;
    expect(Math.hypot(last.x - POI_BY_ID.wolf_castle.center.x, last.z - POI_BY_ID.wolf_castle.center.z)).toBeLessThan(10);

    // Safe zone node selector respects shrinking storm
    const storm: StormState = {
      phase: 3,
      currentCenter: { x: 30, y: 0, z: -15 },
      currentRadius: 95,
      nextCenter: { x: 30, y: 0, z: -15 },
      nextRadius: 60,
      shrinking: true,
      timeRemainingSec: 30,
      damagePerSec: 4,
    };
    const safeNode = graph.findSafeZoneNode(storm, POI_BY_ID.wolf_castle.center);
    expect(Math.hypot(safeNode.x - storm.nextCenter.x, safeNode.z - storm.nextCenter.z)).toBeLessThanOrEqual(
      storm.currentRadius,
    );
  });

  it('maps all 9 iconic characters across all 6 vivid AI personality archetypes', () => {
    const archetypes = new Set<string>();
    for (const char of CHARACTER_ROSTER) {
      const profile = getCharacterProfile(char.id);
      expect(profile.archetype).toBe(char.aiArchetype);
      archetypes.add(profile.archetype);
    }
    expect(archetypes.size).toBe(6);

    expect(getCharacterProfile('feiyangyang').panicBuildPattern).toBe('ramp_rush');
    expect(getCharacterProfile('huitailang').panicBuildPattern).toBe('bunker_1x1');
    expect(getCharacterProfile('lanyangyang').crouchAmbush).toBe(true);
    expect(getCharacterProfile('meiyangyang').squadCohesion).toBeGreaterThanOrEqual(0.8);
    expect(getCharacterProfile('hongtailang').closeWeapons).toContain('harvest_pan');
  });

  it('spawns valid CombatantState entries in Battle Royale (with glider drop + loot), TDM, and Sandbox modes', () => {
    const harness = createMockWorldContext();
    const { ctx } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);

    // 1. Battle Royale: bots spawn airborne gliding & descend cleanly to ground
    ctx.services.ai!.spawnBotsForMatch('battle_royale', 12);
    expect(ctx.services.ai!.getBotCount()).toBe(12);
    expect(ctx.combatants.size).toBe(12);
    for (const c of ctx.combatants.values()) {
      expect(c.isPlayer).toBe(false);
      expect(c.alive).toBe(true);
      expect(c.isGliding).toBe(true);
      expect(c.position.y).toBeGreaterThan(sampleTerrainHeight(c.position.x, c.position.z) + 40);
    }

    // Advance simulation so gliders descend and land safely
    stepFrames(ctx, mod, 1100, 1 / 60);
    let landedCount = 0;
    for (const c of ctx.combatants.values()) {
      if (!c.isGliding) landedCount++;
    }
    expect(landedCount).toBe(12);

    // 2. TDM: balanced sheep (Goat Village) vs wolf (Wolf Castle)
    ctx.services.ai!.spawnBotsForMatch('tdm', 12);
    expect(ctx.services.ai!.getBotCount()).toBe(12);
    let sheep = 0;
    let wolf = 0;
    for (const c of ctx.combatants.values()) {
      if (c.faction === 'sheep') sheep++;
      if (c.faction === 'wolf') wolf++;
    }
    expect(sheep).toBe(6);
    expect(wolf).toBe(6);

    // 3. Sandbox commands: clear_bots + spawn_bot
    ctx.events.emit('sandbox:command', { type: 'clear_bots' });
    expect(ctx.services.ai!.getBotCount()).toBe(0);
    expect(ctx.combatants.size).toBe(0);

    ctx.events.emit('sandbox:command', {
      type: 'spawn_bot',
      characterId: 'huitailang',
      faction: 'wolf',
      count: 3,
    });
    expect(ctx.services.ai!.getBotCount()).toBe(3);
    for (const c of ctx.combatants.values()) {
      expect(c.characterId).toBe('huitailang');
      expect(c.faction).toBe('wolf');
    }

    mod.dispose?.();
  });

  it('enforces ZERO TDM friendly-fire (sheep never target sheep; wolves never target wolves; opposing factions engage)', () => {
    const harness = createMockWorldContext();
    const { ctx, firedShots } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('tdm', 0);

    const baseY = sampleTerrainHeight(-45, 35);
    const sheepAId = ctx.services.ai!.spawnCustomBot('xiyangyang', 'sheep', { x: -45, y: baseY, z: 35 });
    const sheepBId = ctx.services.ai!.spawnCustomBot('meiyangyang', 'sheep', { x: -45, y: baseY, z: 45 });
    const wolfAId = ctx.services.ai!.spawnCustomBot('huitailang', 'wolf', { x: 200, y: 22, z: 165 });
    const wolfBId = ctx.services.ai!.spawnCustomBot('hongtailang', 'wolf', { x: 200, y: 22, z: 175 });

    const sheepA = ctx.combatants.get(sheepAId)!;
    const sheepB = ctx.combatants.get(sheepBId)!;
    const wolfA = ctx.combatants.get(wolfAId)!;
    const wolfB = ctx.combatants.get(wolfBId)!;

    // Face teammates directly
    sheepA.yaw = 0;
    sheepB.yaw = Math.PI;
    wolfA.yaw = 0;
    wolfB.yaw = Math.PI;

    expect(isHostileTarget(sheepA, sheepB, 'tdm')).toBe(false);
    expect(isHostileTarget(wolfA, wolfB, 'tdm')).toBe(false);
    expect(isHostileTarget(sheepA, wolfA, 'tdm')).toBe(true);

    // Even if a stray friendly damage event arrives, same-faction bots never fire on allies
    ctx.events.emit('combat:damage', {
      sourceId: sheepBId,
      targetId: sheepAId,
      amount: 10,
      weaponId: 'grassland_ar',
      isHeadshot: false,
      hitPoint: { ...sheepA.position },
    });

    stepFrames(ctx, mod, 45, 1 / 60);
    expect(firedShots.length).toBe(0);

    // Now move wolfA into clear line of sight in front of sheepA -> sheepA engages wolfA!
    wolfA.position = { x: sheepA.position.x, y: baseY, z: sheepA.position.z + 18 };
    sheepA.yaw = 0;
    stepFrames(ctx, mod, 45, 1 / 60);
    expect(firedShots.some((s) => s.shooterId === sheepAId)).toBe(true);

    mod.dispose?.();
  });

  it('steers bots outside storm.currentRadius inward toward storm.currentCenter', () => {
    const harness = createMockWorldContext();
    const { ctx } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('battle_royale', 0);

    const startX = 240;
    const startZ = 0;
    const botId = ctx.services.ai!.spawnCustomBot('xiyangyang', 'sheep', {
      x: startX,
      y: sampleTerrainHeight(startX, startZ),
      z: startZ,
    });
    const bot = ctx.combatants.get(botId)!;

    // Place storm centered at (0, 0) with radius 120 — bot at x=240 is 120m outside!
    ctx.events.emit('storm:updated', {
      phase: 2,
      currentCenter: { x: 0, y: 0, z: 0 },
      currentRadius: 120,
      nextCenter: { x: 0, y: 0, z: 0 },
      nextRadius: 65,
      shrinking: true,
      timeRemainingSec: 40,
      damagePerSec: 3,
    });

    const initialDist = Math.hypot(bot.position.x, bot.position.z);
    stepFrames(ctx, mod, 90, 1 / 60); // 1.5s of movement
    const afterDist = Math.hypot(bot.position.x, bot.position.z);

    expect(afterDist).toBeLessThan(initialDist - 10);
    expect(bot.velocity.x).toBeLessThan(-5);

    mod.dispose?.();
  });

  it('triggers reactive Fortnite panic-building via building.placePiece when taking combat:damage with materials > 0', () => {
    const harness = createMockWorldContext();
    const { ctx, placePieceSpy, placedPieces } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('battle_royale', 0);

    const baseY = sampleTerrainHeight(-45, 35);
    const victimId = ctx.services.ai!.spawnCustomBot('huitailang', 'wolf', { x: -45, y: baseY, z: 35 });
    const attackerId = ctx.services.ai!.spawnCustomBot('xiyangyang', 'sheep', { x: -45, y: baseY, z: 60 });
    const victim = ctx.combatants.get(victimId)!;
    const initialWood = victim.materials.wood;
    const initialStone = victim.materials.stone;

    ctx.events.emit('combat:damage', {
      sourceId: attackerId,
      targetId: victimId,
      amount: 28,
      weaponId: 'grassland_ar',
      isHeadshot: false,
      hitPoint: { ...victim.position },
    });

    // Urgent reflex should trigger panic-building on the very next tick!
    stepFrames(ctx, mod, 3, 1 / 60);

    expect(placePieceSpy).toHaveBeenCalled();
    expect(placedPieces.some((p) => p.ownerId === victimId && p.kind === 'wall')).toBe(true);
    expect(placedPieces.some((p) => p.ownerId === victimId && p.kind === 'ramp')).toBe(true);
    expect(victim.materials.wood + victim.materials.stone).toBeLessThan(initialWood + initialStone);
    expect(harness.rigs.get(victimId)!.hitFlashes).toBeGreaterThanOrEqual(1);

    // Bot with 0 materials and infiniteMaterials=false must NOT place pieces
    placePieceSpy.mockClear();
    const brokeBotId = ctx.services.ai!.spawnCustomBot('lanyangyang', 'sheep', {
      x: -20,
      y: sampleTerrainHeight(-20, 35),
      z: 35,
    });
    const brokeBot = ctx.combatants.get(brokeBotId)!;
    brokeBot.materials = { wood: 0, stone: 0, metal: 0 };

    ctx.events.emit('combat:damage', {
      sourceId: attackerId,
      targetId: brokeBotId,
      amount: 20,
      weaponId: 'grassland_ar',
      isHeadshot: false,
      hitPoint: { ...brokeBot.position },
    });
    stepFrames(ctx, mod, 5, 1 / 60);
    const brokeCalls = placePieceSpy.mock.calls.filter((call) => call[0] === brokeBotId);
    expect(brokeCalls.length).toBe(0);

    mod.dispose?.();
  });

  it('recovers from facing a solid wall collider by changing steering or jumping within 1.5s', () => {
    const harness = createMockWorldContext();
    const { ctx } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('battle_royale', 0);

    const startX = -45;
    const startZ = 35;
    const groundY = sampleTerrainHeight(startX, startZ);
    const botId = ctx.services.ai!.spawnCustomBot('feiyangyang', 'sheep', {
      x: startX,
      y: groundY,
      z: startZ,
    });
    const bot = ctx.combatants.get(botId)!;
    bot.yaw = 0; // Facing +Z

    // Place a wide U-shaped wall box directly in front (+Z) and sides so bot must avoid/jump!
    ctx.collisions.register({
      id: 'blocking-wall-front',
      tag: 'building_static',
      ownerWindow: 'w02',
      aabb: {
        minX: startX - 6,
        maxX: startX + 6,
        minY: groundY - 1,
        maxY: groundY + 4.5,
        minZ: startZ + 1.0,
        maxZ: startZ + 2.0,
      },
    });
    ctx.collisions.register({
      id: 'blocking-wall-left',
      tag: 'building_static',
      ownerWindow: 'w02',
      aabb: {
        minX: startX - 2.0,
        maxX: startX - 1.0,
        minY: groundY - 1,
        maxY: groundY + 4.5,
        minZ: startZ - 1.5,
        maxZ: startZ + 2.0,
      },
    });
    ctx.collisions.register({
      id: 'blocking-wall-right',
      tag: 'building_static',
      ownerWindow: 'w02',
      aabb: {
        minX: startX + 1.0,
        maxX: startX + 2.0,
        minY: groundY - 1,
        maxY: groundY + 4.5,
        minZ: startZ - 1.5,
        maxZ: startZ + 2.0,
      },
    });

    // Give storm outside behind the front wall so bot wants to sprint straight +Z into the wall!
    ctx.events.emit('storm:updated', {
      phase: 2,
      currentCenter: { x: startX, y: groundY, z: startZ + 180 },
      currentRadius: 80,
      nextCenter: { x: startX, y: groundY, z: startZ + 180 },
      nextRadius: 60,
      shrinking: true,
      timeRemainingSec: 30,
      damagePerSec: 2,
    });

    let jumped = false;
    let maxYawChange = 0;
    const initialYaw = bot.yaw;

    for (let f = 0; f < 90; f++) {
      ctx.elapsedTime += 1 / 60;
      mod.update(ctx, 1 / 60);
      if (bot.velocity.y > 4 || bot.position.y > groundY + 0.5) {
        jumped = true;
      }
      const deltaYaw = Math.abs(Math.atan2(Math.sin(bot.yaw - initialYaw), Math.cos(bot.yaw - initialYaw)));
      if (deltaYaw > maxYawChange) maxYawChange = deltaYaw;
    }

    expect(jumped || maxYawChange > 0.45).toBe(true);
    expect(jumped).toBe(true);

    mod.dispose?.();
  });

  it('respects sightline occlusion, seeks BR loot anchors, heals behind cover, and auto-respawns in TDM', () => {
    const harness = createMockWorldContext();
    const { ctx, firedShots } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('battle_royale', 0);

    const baseY = sampleTerrainHeight(-45, 35);
    const botAId = ctx.services.ai!.spawnCustomBot('lanyangyang', 'sheep', { x: -45, y: baseY, z: 35 });
    const botBId = ctx.services.ai!.spawnCustomBot('huitailang', 'wolf', { x: -45, y: baseY, z: 55 });
    const botA = ctx.combatants.get(botAId)!;
    const botB = ctx.combatants.get(botBId)!;
    botA.yaw = 0;
    botB.yaw = Math.PI;

    // Place a tall opaque wall directly between botA and botB
    ctx.collisions.register({
      id: 'occlusion-wall',
      tag: 'building_static',
      ownerWindow: 'w02',
      aabb: {
        minX: -55,
        maxX: -35,
        minY: baseY - 1,
        maxY: baseY + 6,
        minZ: 44,
        maxZ: 46,
      },
    });

    stepFrames(ctx, mod, 30, 1 / 60);
    expect(firedShots.length).toBe(0);

    // Wounded camper heals behind cover (medkit + shield potion)
    botA.hp = 40;
    botA.shield = 0;
    stepFrames(ctx, mod, 260, 1 / 60); // ~4.3s: finishes medkit + shield potion
    expect(botA.hp).toBe(100);
    expect(botA.shield).toBeGreaterThanOrEqual(50);

    // Loot anchor pickup in BR (chest opens + emits loot:picked & chest:opened)
    ctx.collisions.unregister('occlusion-wall');
    ctx.combatants.delete(botBId);
    const pickedEvents: string[] = [];
    const chestEvents: string[] = [];
    ctx.events.on('loot:picked', (e) => pickedEvents.push(e.combatantId));
    ctx.events.on('chest:opened', (e) => chestEvents.push(e.combatantId));
    ctx.lootAnchors.push({
      id: 'chest-test-1',
      position: { x: botA.position.x + 2.5, y: baseY, z: botA.position.z },
      tier: 'chest',
      poiId: 'central_meadow',
      ownerWindow: 'w02',
    });
    stepFrames(ctx, mod, 90, 1 / 60);
    expect(pickedEvents).toContain(botAId);
    expect(chestEvents).toContain(botAId);

    // TDM 5s auto-respawn test
    ctx.services.ai!.spawnBotsForMatch('tdm', 2);
    const initialIds = [...ctx.combatants.keys()];
    const victimId = initialIds[0]!;
    const victim = ctx.combatants.get(victimId)!;
    ctx.events.emit('combat:eliminated', {
      victimId,
      victimName: victim.name,
      killerId: 'player-local',
      killerName: 'Player',
      weaponId: 'grassland_ar',
      isHeadshot: false,
    });
    expect(victim.alive).toBe(false);

    stepFrames(ctx, mod, 330, 1 / 60); // 5.5s -> should respawn!
    let aliveCount = 0;
    for (const c of ctx.combatants.values()) {
      if (c.alive) aliveCount++;
    }
    expect(aliveCount).toBe(2);

    mod.dispose?.();
  });

  it('reacts to nearby hostile gunfire (weapon:fired) even when facing away', () => {
    const harness = createMockWorldContext();
    const { ctx } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('battle_royale', 0);

    const baseY = sampleTerrainHeight(-45, 35);
    const listenerId = ctx.services.ai!.spawnCustomBot('xiyangyang', 'sheep', { x: -45, y: baseY, z: 35 });
    const shooterId = ctx.services.ai!.spawnCustomBot('huitailang', 'wolf', { x: -45, y: baseY, z: 10 });
    const listener = ctx.combatants.get(listenerId)!;
    const shooter = ctx.combatants.get(shooterId)!;

    // Listener faces +Z (0 rad), shooter is directly behind at -Z (PI rad)
    listener.yaw = 0;

    ctx.events.emit('weapon:fired', {
      shooterId,
      weaponId: 'grassland_ar',
      origin: { ...shooter.position },
      direction: { x: 0, y: 0, z: 1 },
    });

    stepFrames(ctx, mod, 45, 1 / 60);
    // Listener should have turned around toward shooter (cos(yaw) < 0)
    expect(Math.cos(listener.yaw)).toBeLessThan(0.2);

    mod.dispose?.();
  });

  it('respects sandbox botAutoRespawn toggle and infiniteMaterials panic-building', () => {
    const harness = createMockWorldContext();
    const { ctx, placePieceSpy } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('sandbox', 0);

    // 1. infiniteMaterials allows panic-building even when raw material counts are 0
    ctx.sandboxSettings.infiniteMaterials = true;
    const baseY = sampleTerrainHeight(-45, 35);
    const botId = ctx.services.ai!.spawnCustomBot('feiyangyang', 'sheep', { x: -45, y: baseY, z: 35 });
    const bot = ctx.combatants.get(botId)!;
    bot.materials = { wood: 0, stone: 0, metal: 0 };

    ctx.events.emit('combat:damage', {
      sourceId: 'wolf-attacker',
      targetId: botId,
      amount: 20,
      weaponId: 'grassland_ar',
      isHeadshot: false,
      hitPoint: { x: -45, y: baseY + 1, z: 50 },
    });
    stepFrames(ctx, mod, 3, 1 / 60);
    expect(placePieceSpy).toHaveBeenCalled();

    // 2. When botAutoRespawn is false, eliminated sandbox bot does NOT respawn
    ctx.sandboxSettings.botAutoRespawn = false;
    ctx.events.emit('combat:eliminated', {
      victimId: botId,
      victimName: bot.name,
      killerId: 'wolf-attacker',
      killerName: 'Wolf',
      weaponId: 'grassland_ar',
      isHeadshot: false,
    });
    stepFrames(ctx, mod, 300, 1 / 60); // 5s
    expect(bot.alive).toBe(false);
    expect([...ctx.combatants.values()].filter((c) => c.alive).length).toBe(0);

    // 3. Re-enabling botAutoRespawn respawns the bot cleanly
    ctx.sandboxSettings.botAutoRespawn = true;
    const bot2Id = ctx.services.ai!.spawnCustomBot('hongtailang', 'wolf', { x: -30, y: baseY, z: 35 });
    ctx.events.emit('combat:eliminated', {
      victimId: bot2Id,
      victimName: 'Red Wolf',
      killerId: 'player-local',
      killerName: 'Player',
      weaponId: 'grassland_ar',
      isHeadshot: false,
    });
    stepFrames(ctx, mod, 270, 1 / 60); // 4.5s
    expect([...ctx.combatants.values()].filter((c) => c.alive).length).toBeGreaterThanOrEqual(1);

    mod.dispose?.();
  });

  it('builds a multi-piece fortified 1x1 bunker for trapper archetype (Wolffy / Slowy) and contests supply drops', () => {
    const harness = createMockWorldContext();
    const { ctx, placedPieces } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);
    ctx.services.ai!.spawnBotsForMatch('battle_royale', 0);

    const baseY = sampleTerrainHeight(-45, 35);
    const trapperId = ctx.services.ai!.spawnCustomBot('manyangyang', 'sheep', { x: -45, y: baseY, z: 35 });
    const trapper = ctx.combatants.get(trapperId)!;

    ctx.events.emit('combat:damage', {
      sourceId: 'wolf-sniper',
      targetId: trapperId,
      amount: 25,
      weaponId: 'bell_sniper',
      isHeadshot: false,
      hitPoint: { x: -45, y: baseY + 1, z: 75 },
    });
    stepFrames(ctx, mod, 3, 1 / 60);

    // Trapper 1x1 bunker places 3 walls + 1 ramp = 4 pieces!
    const trapperPieces = placedPieces.filter((p) => p.ownerId === trapperId);
    expect(trapperPieces.length).toBeGreaterThanOrEqual(4);
    expect(trapperPieces.filter((p) => p.kind === 'wall').length).toBeGreaterThanOrEqual(3);
    expect(trapperPieces.filter((p) => p.kind === 'ramp').length).toBeGreaterThanOrEqual(1);

    // Supply drop event draws nearby BR bot to move toward and open it
    const dropPos = { x: trapper.position.x + 12, y: baseY, z: trapper.position.z };
    const pickedDrops: string[] = [];
    ctx.events.on('chest:opened', (e) => pickedDrops.push(e.chestId));
    ctx.events.emit('supply:drop', { id: 'supply-drop-42', position: dropPos });

    stepFrames(ctx, mod, 180, 1 / 60);
    expect(pickedDrops).toContain('supply-drop-42');

    mod.dispose?.();
  });

  it('scales cleanly to 32 concurrent bots with staggered thinking and finite transforms', () => {
    const harness = createMockWorldContext();
    const { ctx } = harness;
    const mod = createW08AIBotsModule();
    mod.init(ctx);

    ctx.services.ai!.spawnBotsForMatch('battle_royale', 32);
    expect(ctx.services.ai!.getBotCount()).toBe(32);

    const start = performance.now();
    stepFrames(ctx, mod, 60, 1 / 60);
    const elapsedMs = performance.now() - start;

    // 60 frames of 32 concurrent bots should run super fast in Node/jsdom too
    expect(elapsedMs).toBeLessThan(1500);
    for (const c of ctx.combatants.values()) {
      expect(Number.isFinite(c.position.x)).toBe(true);
      expect(Number.isFinite(c.position.y)).toBe(true);
      expect(Number.isFinite(c.position.z)).toBe(true);
      expect(Math.abs(c.position.x)).toBeLessThanOrEqual(500);
      expect(Math.abs(c.position.z)).toBeLessThanOrEqual(500);
    }

    mod.dispose?.();
  });
});
