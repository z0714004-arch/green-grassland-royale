import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  sampleTerrainHeight,
  type CharacterId,
  type CombatantState,
  type ICharacterRigInstance,
  type IInputManager,
  type IWorldContext,
  type Vec3,
  type WeaponId,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';
import {
  ALL_WEAPON_IDS,
  RARITY_ORDER,
  createW07WeaponsCombatModule,
  createWeaponMesh,
  getScaledWeaponStats,
  raycastCombatants,
} from '@modules/w07-weapons-combat/index';

interface MockInput extends IInputManager {
  pressKey(code: string): void;
  pressMouse(button: number): void;
  setWheel(delta: number): void;
}

function createMockInput(): MockInput {
  const downKeys = new Set<string>();
  const pressedKeys = new Set<string>();
  const downButtons = new Set<number>();
  const pressedButtons = new Set<number>();
  let wheelDelta = 0;

  return {
    pressKey(code: string) {
      pressedKeys.add(code);
      downKeys.add(code);
    },
    pressMouse(button: number) {
      pressedButtons.add(button);
      downButtons.add(button);
    },
    setWheel(delta: number) {
      wheelDelta = delta;
    },
    isDown: (code) => downKeys.has(code),
    wasPressed: (code) => pressedKeys.has(code),
    isMouseDown: (button) => downButtons.has(button),
    wasMousePressed: (button) => pressedButtons.has(button),
    getMouseDelta: () => ({ x: 0, y: 0 }),
    getWheelDelta: () => wheelDelta,
    isPointerLocked: () => true,
    requestPointerLock: () => {},
    endFrame() {
      pressedKeys.clear();
      pressedButtons.clear();
      downKeys.clear();
      downButtons.clear();
      wheelDelta = 0;
    },
  };
}

function createMockRig(entityId: string, characterId: CharacterId): ICharacterRigInstance {
  const root = new THREE.Group();
  const rightHandSocket = new THREE.Object3D();
  rightHandSocket.position.set(0.5, 1.0, 0.32);
  root.add(rightHandSocket);
  const backSocket = new THREE.Object3D();
  const headSocket = new THREE.Object3D();
  root.add(backSocket, headSocket);

  return {
    id: entityId,
    characterId,
    root,
    rightHandSocket,
    backSocket,
    headSocket,
    setAnimState: vi.fn(),
    setGliderVisible: vi.fn(),
    triggerHitFlash: vi.fn(),
    update: vi.fn(),
    dispose: vi.fn(),
  };
}

function makeCombatant(
  id: string,
  overrides: Partial<CombatantState> = {},
): CombatantState {
  const pos: Vec3 = overrides.position ?? { x: 0, y: sampleTerrainHeight(0, 0), z: 0 };
  return {
    id,
    name: overrides.name ?? id,
    isPlayer: overrides.isPlayer ?? false,
    characterId: overrides.characterId ?? 'xiyangyang',
    faction: overrides.faction ?? 'sheep',
    alive: overrides.alive ?? true,
    hp: overrides.hp ?? 100,
    maxHp: overrides.maxHp ?? 100,
    shield: overrides.shield ?? 50,
    maxShield: overrides.maxShield ?? 100,
    position: { ...pos },
    velocity: overrides.velocity ? { ...overrides.velocity } : { x: 0, y: 0, z: 0 },
    yaw: overrides.yaw ?? 0,
    pitch: overrides.pitch ?? 0,
    animState: overrides.animState ?? 'idle',
    activeSlot: overrides.activeSlot ?? 1,
    activeWeaponId: overrides.activeWeaponId ?? 'grassland_ar',
    isAiming: overrides.isAiming ?? false,
    isGliding: overrides.isGliding ?? false,
    isBuildingMode: overrides.isBuildingMode ?? false,
    inVehicleId: null,
    materials: overrides.materials ?? { wood: 100, stone: 100, metal: 100 },
    kills: overrides.kills ?? 0,
  };
}

function createTestHarness() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1000);
  camera.position.set(0, 10, 10);
  camera.lookAt(0, 10, 0);
  const input = createMockInput();
  const events = new EventBus();
  const collisions = new CollisionRegistry();
  const combatants = new Map<string, CombatantState>();
  const rigs = new Map<string, ICharacterRigInstance>();
  const hudRoot = typeof document !== 'undefined' ? document.createElement('div') : (null as unknown as HTMLElement);

  const damagePieceSpy = vi.fn((pieceId: string, amount: number) => {
    const res = collisions.damageCollider(pieceId, amount);
    return res.destroyed;
  });

  const applyExternalImpulseSpy = vi.fn((impulse: Vec3) => {
    const p = combatants.get('player-local');
    if (p) {
      p.velocity.x += impulse.x;
      p.velocity.y += impulse.y;
      p.velocity.z += impulse.z;
    }
  });

  const ctx: IWorldContext = {
    scene,
    camera,
    renderer: {} as THREE.WebGLRenderer,
    hudRoot,
    events,
    collisions,
    input,
    services: {
      player: {
        getPlayerId: () => 'player-local',
        teleport: vi.fn(),
        setCharacter: vi.fn(),
        spawnVehicle: vi.fn(() => 'veh-1'),
        applyExternalImpulse: applyExternalImpulseSpy,
      },
      characters: {
        createRig(entityId, characterId) {
          const rig = createMockRig(entityId, characterId);
          rigs.set(entityId, rig);
          scene.add(rig.root);
          return rig;
        },
        getRig: (entityId) => rigs.get(entityId),
        removeRig(entityId) {
          const r = rigs.get(entityId);
          if (r) {
            scene.remove(r.root);
            rigs.delete(entityId);
          }
        },
      },
      building: {
        placePiece: vi.fn(() => null),
        editPiece: vi.fn(() => true),
        damagePiece: damagePieceSpy,
        spawnPrefab: vi.fn(() => 0),
        exportBlueprintJson: vi.fn(() => '[]'),
        importBlueprintJson: vi.fn(() => 0),
        getAllPieces: vi.fn(() => []),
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

  const mod = createW07WeaponsCombatModule();

  function step(dt = 0.05, steps = 1) {
    for (let i = 0; i < steps; i++) {
      ctx.elapsedTime += dt;
      mod.update(ctx, dt);
      input.endFrame();
    }
  }

  return {
    ctx,
    mod,
    input,
    rigs,
    damagePieceSpy,
    applyExternalImpulseSpy,
    step,
  };
}

describe('W07 — Weapons, IP Gadgets, Ballistics, Combat VFX & Loot System', () => {
  it('M1: defines all 14 WeaponId items with valid stats and monotonic rarity scaling', () => {
    const { ctx, mod } = createTestHarness();
    mod.init(ctx);
    const weapons = ctx.services.weapons!;
    const allDefs = weapons.getAllWeaponDefs();

    const expectedIds: WeaponId[] = [
      'harvest_pan',
      'grassland_ar',
      'wool_pump_shotgun',
      'breeze_smg',
      'bell_sniper',
      'radish_rpg',
      'wolf_minigun',
      'bubble_freeze_gun',
      'wind_shock_grenade',
      'gravity_bomb',
      'grapple_launcher',
      'grass_medkit',
      'clover_shield_potion',
      'grass_cake',
    ];

    expect(allDefs.length).toBe(14);
    expect(ALL_WEAPON_IDS.length).toBe(14);
    for (const id of expectedIds) {
      const def = weapons.getWeaponDef(id);
      expect(def.id).toBe(id);
      expect(def.nameZh.length).toBeGreaterThan(0);
      expect(def.nameEn.length).toBeGreaterThan(0);
      expect(def.fireRatePerSec).toBeGreaterThan(0);
    }

    // Rarity damage scaling common (1.0x) -> legendary (1.32x) & faster reload
    let prevDmg = 0;
    let prevReload = Infinity;
    for (const rarity of RARITY_ORDER) {
      const scaled = getScaledWeaponStats('grassland_ar', rarity);
      expect(scaled.damage).toBeGreaterThan(prevDmg);
      expect(scaled.reloadSec).toBeLessThan(prevReload);
      prevDmg = scaled.damage;
      prevReload = scaled.reloadSec;
    }
    expect(getScaledWeaponStats('grassland_ar', 'common').damage).toBe(28);
    expect(getScaledWeaponStats('grassland_ar', 'legendary').damage).toBeCloseTo(28 * 1.32, 1);

    mod.dispose?.();
  });

  it('M1: supports 6-slot loadout, hotbar 1-6 + wheel switching, R reload, and infiniteAmmo override', () => {
    const { ctx, mod, input, step } = createTestHarness();
    const player = makeCombatant('player-local', { isPlayer: true });
    ctx.combatants.set(player.id, player);
    mod.init(ctx);
    const weapons = ctx.services.weapons!;

    // Switch to slot 1 (harvest_pan) via Digit1, then slot 2 (grassland_ar) via Digit2
    input.pressKey('Digit1');
    step(0.02);
    expect(player.activeSlot).toBe(0);
    expect(player.activeWeaponId).toBe('harvest_pan');

    input.pressKey('Digit2');
    step(0.02);
    expect(player.activeSlot).toBe(1);
    expect(player.activeWeaponId).toBe('grassland_ar');

    // Wheel cycle forward to slot 3 (wool_pump_shotgun)
    input.setWheel(120);
    step(0.02);
    expect(player.activeSlot).toBe(2);
    expect(player.activeWeaponId).toBe('wool_pump_shotgun');

    // Fire 1 shot with finite ammo -> consumes ammo from mag
    const fired = weapons.fireWeapon(player.id, { x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(fired).toBe(true);
    expect(player.meta?.ammoInMag).toBe(5);

    // Reload via KeyR in combat mode
    const reloadAudio = vi.fn();
    ctx.events.on('audio:play', (p) => {
      if (p.id === 'weapon_reload') reloadAudio();
    });
    input.pressKey('KeyR');
    step(0.05);
    expect(reloadAudio).toHaveBeenCalledTimes(1);
    expect(player.meta?.isReloading).toBe(true);

    // Advance past reload time -> mag refilled from reserve
    step(0.5, 8);
    expect(player.meta?.isReloading).toBe(false);
    expect(player.meta?.ammoInMag).toBe(6);
    expect(player.meta?.reserveAmmo).toBe(23);

    // KeyR in building mode must NOT trigger reload
    weapons.fireWeapon(player.id, { x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: -1 });
    player.isBuildingMode = true;
    input.pressKey('KeyR');
    step(0.05);
    expect(player.meta?.isReloading).toBe(false);

    // infiniteAmmo override prevents ammo depletion
    player.isBuildingMode = false;
    ctx.sandboxSettings.infiniteAmmo = true;
    const beforeAmmo = player.meta?.ammoInMag;
    step(1.2);
    expect(weapons.fireWeapon(player.id, { x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: -1 })).toBe(true);
    expect(player.meta?.ammoInMag).toBe(beforeAmmo);

    mod.dispose?.();
  });

  it('M2: creates distinct 3D models for all 14 items and mounts/animates them on rightHandSocket', () => {
    const { ctx, mod, step } = createTestHarness();
    const player = makeCombatant('player-local', { isPlayer: true });
    ctx.combatants.set(player.id, player);
    const rig = ctx.services.characters!.createRig(player.id, 'xiyangyang');
    mod.init(ctx);

    // All 14 procedural meshes build cleanly with geometry children & muzzleAnchor
    for (const id of ALL_WEAPON_IDS) {
      const meshInst = createWeaponMesh(id, 'epic');
      expect(meshInst.root.children.length).toBeGreaterThan(1);
      expect(meshInst.muzzleAnchor).toBeDefined();
      if (id === 'wolf_minigun') {
        expect(meshInst.spinnerGroup).toBeDefined();
        expect(meshInst.spinnerGroup!.children.length).toBeGreaterThanOrEqual(6);
      }
    }

    // Rig socket mounts active weapon automatically on update
    step(0.05);
    expect(rig.rightHandSocket.children.length).toBe(1);

    // Give wolf_minigun, fire, and verify 6-barrel spinner rotates + recoil kicks back
    ctx.services.weapons!.giveWeapon(player.id, 'wolf_minigun', 'legendary');
    step(0.05);
    const mountedGroup = rig.rightHandSocket.children[0] as THREE.Group;
    expect(mountedGroup.name).toBe('w07-weapon-wolf_minigun');
    const spinner = mountedGroup.getObjectByName('minigun-barrel-spinner');
    expect(spinner).toBeDefined();
    const initialRotZ = spinner!.rotation.z;

    ctx.services.weapons!.fireWeapon(player.id, { x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: -1 });
    step(0.05);
    expect(spinner!.rotation.z).toBeGreaterThan(initialRotZ);
    expect(mountedGroup.position.z).toBeLessThan(0); // kickback recoil

    mod.dispose?.();
  });

  it('M3: resolves capsule body vs head-sphere headshot, shield-before-HP, elimination & cover blocking', () => {
    const { ctx, mod, step } = createTestHarness();
    const shooter = makeCombatant('player-local', {
      isPlayer: true,
      position: { x: 0, y: 8, z: 0 },
      isAiming: true,
    });
    const target = makeCombatant('bot-1', {
      name: '灰太狼 #1',
      characterId: 'huitailang', // scale 1.12
      faction: 'wolf',
      position: { x: 0, y: 8, z: -20 },
      hp: 50,
      shield: 30,
    });
    ctx.combatants.set(shooter.id, shooter);
    ctx.combatants.set(target.id, target);
    mod.init(ctx);
    const weapons = ctx.services.weapons!;

    // Verify raycastCombatants distinguishes head sphere vs body capsule
    const headHit = raycastCombatants(
      ctx,
      { x: 0, y: 8 + 1.68 * 1.12, z: 0 },
      { x: 0, y: 0, z: -1 },
      50,
      shooter.id,
    );
    expect(headHit).not.toBeNull();
    expect(headHit!.isHeadshot).toBe(true);

    const bodyHit = raycastCombatants(
      ctx,
      { x: 0, y: 8 + 0.9, z: 0 },
      { x: 0, y: 0, z: -1 },
      50,
      shooter.id,
    );
    expect(bodyHit).not.toBeNull();
    expect(bodyHit!.isHeadshot).toBe(false);

    const damageEvents: Array<{ amount: number; isHeadshot: boolean }> = [];
    const elimEvents: Array<{ victimId: string; killerId: string; isHeadshot: boolean }> = [];
    const audioIds: string[] = [];
    ctx.events.on('combat:damage', (p) => damageEvents.push({ amount: p.amount, isHeadshot: p.isHeadshot }));
    ctx.events.on('combat:eliminated', (p) =>
      elimEvents.push({ victimId: p.victimId, killerId: p.killerId, isHeadshot: p.isHeadshot }),
    );
    ctx.events.on('audio:play', (p) => audioIds.push(p.id));

    // Give legendary AR (damage 37, headshot 64.8)
    weapons.giveWeapon(shooter.id, 'grassland_ar', 'legendary');

    // Shot 1: Body shot -> shield (30) absorbed first, remaining 7 hits HP (50 -> 43)
    expect(
      weapons.fireWeapon(shooter.id, { x: 0, y: 8 + 0.95, z: 0 }, { x: 0, y: 0, z: -1 }),
    ).toBe(true);
    expect(target.shield).toBe(0);
    expect(target.hp).toBeCloseTo(43, 0);
    expect(target.alive).toBe(true);
    expect(damageEvents[0]?.isHeadshot).toBe(false);
    expect(audioIds).toContain('hitmarker');

    // Shot 2: Headshot (64.8 dmg) -> eliminates target, increments shooter kills!
    step(0.35);
    expect(
      weapons.fireWeapon(
        shooter.id,
        { x: 0, y: 8 + 1.68 * 1.12, z: 0 },
        { x: 0, y: 0, z: -1 },
      ),
    ).toBe(true);
    expect(target.hp).toBe(0);
    expect(target.alive).toBe(false);
    expect(target.eliminatedBy).toBe(shooter.id);
    expect(shooter.kills).toBe(1);
    expect(elimEvents.length).toBe(1);
    expect(elimEvents[0]).toEqual({
      victimId: 'bot-1',
      killerId: 'player-local',
      isHeadshot: true,
    });
    expect(audioIds).toContain('headshot');
    expect(audioIds).toContain('elimination');

    // Cover blocking test: wall between shooter and target2 blocks shot
    const target2 = makeCombatant('bot-2', {
      position: { x: 0, y: 8, z: -20 },
      hp: 100,
      shield: 0,
    });
    ctx.combatants.set(target2.id, target2);
    ctx.collisions.register({
      id: 'cover-wall',
      tag: 'building_player',
      destructible: true,
      hp: 200,
      maxHp: 200,
      material: 'wood',
      ownerWindow: 'w06',
      aabb: { minX: -3, maxX: 3, minY: 8, maxY: 12, minZ: -11, maxZ: -10 },
    });

    step(0.35);
    weapons.fireWeapon(shooter.id, { x: 0, y: 9, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(target2.hp).toBe(100); // blocked by wall
    expect(ctx.services.building!.damagePiece).toHaveBeenCalledWith('cover-wall', expect.any(Number));

    mod.dispose?.();
  });

  it('M3: RPG explosion damages nearby builds & combatants; shock grenade launches without damage; freeze & gravity & consumables work', () => {
    const { ctx, mod, damagePieceSpy, step } = createTestHarness();
    // Use Goat Village flat plateau (y=8, flatRadius=68) for clean ballistic trajectories
    const bx = -170;
    const bz = -110;
    const groundY = sampleTerrainHeight(bx, bz);
    const shooter = makeCombatant('player-local', {
      isPlayer: true,
      position: { x: bx, y: groundY, z: bz },
      hp: 40,
      shield: 10,
    });
    const enemy = makeCombatant('bot-1', {
      faction: 'wolf',
      position: { x: bx, y: groundY, z: bz - 14 },
      hp: 100,
      shield: 50,
    });
    ctx.combatants.set(shooter.id, shooter);
    ctx.combatants.set(enemy.id, enemy);

    ctx.collisions.register({
      id: 'rpg-wall',
      tag: 'building_player',
      destructible: true,
      hp: 150,
      maxHp: 150,
      material: 'wood',
      ownerWindow: 'w06',
      aabb: {
        minX: bx - 2,
        maxX: bx + 2,
        minY: groundY,
        maxY: groundY + 3.6,
        minZ: bz - 16.5,
        maxZ: bz - 15.5,
      },
    });

    mod.init(ctx);
    const weapons = ctx.services.weapons!;
    const explosions: Array<{ radius: number; buildingDamage: number }> = [];
    ctx.events.on('combat:explosion', (e) =>
      explosions.push({ radius: e.radius, buildingDamage: e.buildingDamage }),
    );

    // 1. Radish RPG rocket hits enemy / wall -> radial explosion damages both!
    weapons.giveWeapon(shooter.id, 'radish_rpg', 'epic');
    expect(
      weapons.fireWeapon(shooter.id, { x: bx, y: groundY + 1.2, z: bz }, { x: 0, y: 0, z: -1 }),
    ).toBe(true);
    step(0.05, 12); // ~0.6s -> travels ~25m, hits enemy at z = bz - 14
    expect(explosions.length).toBe(1);
    expect(damagePieceSpy).toHaveBeenCalledWith('rpg-wall', expect.any(Number));
    expect(enemy.shield + enemy.hp).toBeLessThan(150);
    expect(enemy.velocity.y).toBeGreaterThan(0);

    // 2. Bubble Freeze Gun freezes target
    enemy.alive = true;
    enemy.hp = 100;
    enemy.shield = 0;
    enemy.velocity = { x: 10, y: 0, z: 0 };
    weapons.giveWeapon(shooter.id, 'bubble_freeze_gun', 'rare');
    step(1.0);
    expect(
      weapons.fireWeapon(shooter.id, { x: bx, y: groundY + 1.1, z: bz }, { x: 0, y: 0, z: -1 }),
    ).toBe(true);
    step(0.05, 12);
    expect(enemy.meta?.isFrozen).toBe(true);
    expect(enemy.velocity.x).toBeLessThan(6);

    // 3. Wind Shock Grenade launches shooter skyward with ZERO self-damage!
    const hpBeforeShock = shooter.hp;
    const shieldBeforeShock = shooter.shield;
    const launches: string[] = [];
    ctx.events.on('launch:triggered', (l) => launches.push(l.combatantId));
    weapons.giveWeapon(shooter.id, 'wind_shock_grenade', 'rare');
    step(1.2);
    weapons.fireWeapon(shooter.id, { x: bx, y: groundY + 1.4, z: bz }, { x: 0, y: -1, z: 0 });
    step(0.05, 28); // fuse 1.1s
    expect(shooter.hp).toBe(hpBeforeShock);
    expect(shooter.shield).toBe(shieldBeforeShock);
    expect(launches).toContain(shooter.id);
    expect(shooter.velocity.y).toBeGreaterThan(8);

    // 4. Gravity Bomb spawns 5s low-gravity vortex lifting nearby combatant
    shooter.velocity = { x: 0, y: 0, z: 0 };
    weapons.giveWeapon(shooter.id, 'gravity_bomb', 'epic');
    step(1.5);
    weapons.fireWeapon(shooter.id, { x: bx, y: groundY + 1.4, z: bz }, { x: 0, y: -1, z: 0 });
    step(0.05, 34); // detonates around 1.35s and floats player inside
    expect(shooter.meta?.isLowGravity).toBe(true);
    expect(shooter.velocity.y).toBeGreaterThan(0);

    // 5. Consumables: Grass Cake (instant +25 HP/+25 Shield), Clover Shield Potion (+50 Shield), Medkit (+75 HP)
    shooter.hp = 20;
    shooter.shield = 10;
    weapons.giveWeapon(shooter.id, 'grass_cake', 'uncommon');
    step(1.0);
    expect(weapons.fireWeapon(shooter.id, shooter.position, { x: 0, y: 0, z: -1 })).toBe(true);
    expect(shooter.hp).toBe(45);
    expect(shooter.shield).toBe(35);

    weapons.giveWeapon(shooter.id, 'clover_shield_potion', 'rare');
    step(1.0);
    expect(weapons.fireWeapon(shooter.id, shooter.position, { x: 0, y: 0, z: -1 })).toBe(true);
    step(0.2, 10); // 2.0s > 1.5s channel
    expect(shooter.shield).toBe(85);

    weapons.giveWeapon(shooter.id, 'grass_medkit', 'uncommon');
    step(1.0);
    expect(weapons.fireWeapon(shooter.id, shooter.position, { x: 0, y: 0, z: -1 })).toBe(true);
    step(0.2, 15); // 3.0s > 2.6s channel
    expect(shooter.hp).toBe(100);

    mod.dispose?.();
  });

  it('M3/M4: Bell Sniper ballistic headshot, Grapple Launcher pull, KeyG quick gadget, and pooled VFX lifecycle', () => {
    const { ctx, mod, input, step } = createTestHarness();
    const bx = -170;
    const bz = -110;
    const y = sampleTerrainHeight(bx, bz);
    const player = makeCombatant('player-local', {
      isPlayer: true,
      position: { x: bx, y, z: bz },
      hp: 100,
      shield: 0,
    });
    const sniperTarget = makeCombatant('bot-sniper-victim', {
      faction: 'wolf',
      characterId: 'xiyangyang', // scale 1.0 -> head at y + 1.68
      position: { x: bx, y, z: bz - 22 },
      hp: 100,
      shield: 100,
    });
    ctx.combatants.set(player.id, player);
    ctx.combatants.set(sniperTarget.id, sniperTarget);
    mod.init(ctx);
    const weapons = ctx.services.weapons!;

    // 1. Bell Sniper ballistic headshot (epic: 96 * 1.24 * 2.5 = 297.5 -> one-shot elimination!)
    let sniperHeadshotElim = false;
    ctx.events.on('combat:eliminated', (e) => {
      if (e.weaponId === 'bell_sniper' && e.isHeadshot) sniperHeadshotElim = true;
    });
    weapons.giveWeapon(player.id, 'bell_sniper', 'epic');
    expect(
      weapons.fireWeapon(player.id, { x: bx, y: y + 1.72, z: bz }, { x: 0, y: 0, z: -1 }),
    ).toBe(true);
    step(0.02, 12); // travels ~42m at 175 m/s
    expect(sniperTarget.alive).toBe(false);
    expect(sniperHeadshotElim).toBe(true);

    // 2. Grapple Launcher pulls player toward wall collider & emits launch:triggered
    ctx.collisions.register({
      id: 'grapple-tower',
      tag: 'building_static',
      ownerWindow: 'w02',
      aabb: { minX: bx - 3, maxX: bx + 3, minY: y, maxY: y + 12, minZ: bz - 30, maxZ: bz - 26 },
    });
    let grappleLaunched = false;
    ctx.events.on('launch:triggered', (e) => {
      if (e.combatantId === player.id) grappleLaunched = true;
    });
    weapons.giveWeapon(player.id, 'grapple_launcher', 'epic');
    step(1.0);
    expect(
      weapons.fireWeapon(player.id, { x: bx, y: y + 2, z: bz }, { x: 0, y: 0.15, z: -1 }),
    ).toBe(true);
    expect(grappleLaunched).toBe(true);
    expect(player.velocity.z).toBeLessThan(-5);

    // 3. KeyG quick gadget throws equipped wind_shock_grenade and restores previous weapon slot
    weapons.giveWeapon(player.id, 'grassland_ar', 'rare');
    const prevSlot = player.activeSlot;
    let gadgetFired = false;
    ctx.events.on('weapon:fired', (e) => {
      if (e.weaponId === 'wind_shock_grenade') gadgetFired = true;
    });
    step(1.0);
    input.pressKey('KeyG');
    step(0.05);
    expect(gadgetFired).toBe(true);
    expect(player.activeSlot).toBe(prevSlot);

    // 4. Pooled VFX group exists and decays cleanly after firing
    const vfxGroup = ctx.scene.getObjectByName('w07-combat-vfx');
    expect(vfxGroup).toBeDefined();
    expect(vfxGroup!.children.length).toBeGreaterThan(50);
    step(0.5, 4);

    mod.dispose?.();
  });

  it('M3: Harvest Pan harvests props/builds and deflects incoming bullets on timed right-click', () => {
    const { ctx, mod, input, step } = createTestHarness();
    const y = sampleTerrainHeight(0, 0);
    const defender = makeCombatant('player-local', {
      isPlayer: true,
      position: { x: 0, y, z: 0 },
      hp: 100,
      shield: 0,
      activeWeaponId: 'harvest_pan',
    });
    const attacker = makeCombatant('bot-wolf', {
      faction: 'wolf',
      position: { x: 0, y, z: -12 },
      hp: 100,
      shield: 0,
      isAiming: true,
    });
    ctx.combatants.set(defender.id, defender);
    ctx.combatants.set(attacker.id, attacker);

    // Add destructible prop right beside defender
    ctx.collisions.register({
      id: 'tree-prop-1',
      tag: 'destructible_prop',
      destructible: true,
      hp: 120,
      maxHp: 120,
      material: 'wood',
      ownerWindow: 'w01',
      aabb: { minX: 1.5, maxX: 2.5, minY: y, maxY: y + 3, minZ: -0.5, maxZ: 0.5 },
    });

    mod.init(ctx);
    const weapons = ctx.services.weapons!;

    // Harvest prop with pan -> emits harvest:gained & grants wood
    const harvested: number[] = [];
    ctx.events.on('harvest:gained', (h) => harvested.push(h.amount));
    const woodBefore = defender.materials.wood;
    weapons.giveWeapon(defender.id, 'harvest_pan', 'rare');
    expect(weapons.fireWeapon(defender.id, { x: 0, y: y + 1.2, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(true);
    expect(harvested.length).toBe(1);
    expect(defender.materials.wood).toBeGreaterThan(woodBefore);

    // Right-click timed deflect reflects incoming rifle shot back to attacker!
    input.pressMouse(2);
    step(0.05);
    expect(defender.meta?.isPanDeflecting).toBe(true);

    weapons.giveWeapon(attacker.id, 'grassland_ar', 'rare');
    weapons.fireWeapon(attacker.id, { x: 0, y: y + 1.0, z: -12 }, { x: 0, y: 0, z: 1 });
    expect(defender.hp).toBe(100); // zero damage taken!
    expect(attacker.hp).toBeLessThan(100); // reflected back!

    mod.dispose?.();
  });

  it('M5: populates chests at lootAnchors, opens chest on KeyE spawning loot, handles supply:drop & sandbox:command', () => {
    const { ctx, mod, input, step } = createTestHarness();
    const y = sampleTerrainHeight(-170, -110);
    ctx.lootAnchors.push(
      {
        id: 'anchor-chest-1',
        position: { x: -170, y, z: -110 },
        tier: 'chest',
        poiId: 'goat_village',
        ownerWindow: 'w02',
      },
      {
        id: 'anchor-floor-1',
        position: { x: -165, y, z: -110 },
        tier: 'floor',
        poiId: 'goat_village',
        ownerWindow: 'w02',
      },
    );

    const player = makeCombatant('player-local', {
      isPlayer: true,
      position: { x: -170, y, z: -108.5 },
    });
    ctx.combatants.set(player.id, player);
    mod.init(ctx);

    const openedChests: string[] = [];
    const chestSounds: string[] = [];
    ctx.events.on('chest:opened', (e) => openedChests.push(e.chestId));
    ctx.events.on('audio:play', (a) => {
      if (a.id === 'chest_open') chestSounds.push(a.id);
    });

    const woodBefore = player.materials.wood;
    const lootGroup = ctx.scene.getObjectByName('w07-loot-and-chests') as THREE.Group;
    expect(lootGroup).toBeDefined();
    const childrenBeforeOpen = lootGroup.children.length; // 1 chest + 1 floor pickup = 2
    expect(childrenBeforeOpen).toBe(2);

    // Press KeyE next to chest -> opens chest and spawns 2 new loot drops (1 weapon + 1 consumable)
    input.pressKey('KeyE');
    step(0.05);
    expect(openedChests).toEqual(['anchor-chest-1']);
    expect(chestSounds.length).toBe(1);
    expect(player.materials.wood).toBeGreaterThan(woodBefore);
    expect(lootGroup.children.length).toBe(4); // 1 chest + 1 floor + 2 ejected drops

    // supply:drop event spawns a falling legendary crate
    ctx.events.emit('supply:drop', {
      id: 'supply-crate-1',
      position: { x: -170, y, z: -108.5 },
    });
    // Let crate parachute down (34m at 7.5 m/s -> ~4.6s)
    step(0.25, 22);
    input.pressKey('KeyE');
    step(0.05);
    expect(openedChests).toContain('supply-crate-1');

    // sandbox:command spawn_weapon immediately equips requested weapon + rarity
    ctx.events.emit('sandbox:command', {
      type: 'spawn_weapon',
      weaponId: 'bell_sniper',
      rarity: 'legendary',
    });
    expect(player.activeWeaponId).toBe('bell_sniper');
    expect(player.meta?.activeRarity).toBe('legendary');

    // Move next to spawned floor pickup at (-165, y, -110) and pick it up on KeyE
    const pickedEvents: WeaponId[] = [];
    ctx.events.on('loot:picked', (p) => pickedEvents.push(p.weaponId));
    player.position = { x: -165, y, z: -110 };
    input.pressKey('KeyE');
    step(0.05);
    expect(pickedEvents.length).toBe(1);

    // match:start resets chests cleanly
    ctx.events.emit('match:start', { mode: 'battle_royale', playerCharacter: 'xiyangyang' });
    player.position = { x: -170, y, z: -108.5 };
    input.pressKey('KeyE');
    step(0.05);
    expect(openedChests.filter((id) => id === 'anchor-chest-1').length).toBe(2);

    mod.dispose?.();
  });
});
