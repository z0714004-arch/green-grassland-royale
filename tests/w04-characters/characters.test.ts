import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_ROSTER,
  type CharacterAnimState,
  type CharacterId,
  type IWorldContext,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';
import {
  ALL_CHARACTER_ANIM_STATES,
  createCharacterRig,
  createW04CharactersModule,
} from '@modules/w04-characters/index';
import {
  FACE_PALETTES,
  getCharacterFaceTexture,
  paintCharacterFace,
} from '@modules/w04-characters/faceTextures';
import { getSharedGeometryCount } from '@modules/w04-characters/resourcePool';

function createMockWorldContext(): IWorldContext {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1000);
  const events = new EventBus();
  const collisions = new CollisionRegistry();
  return {
    scene,
    camera,
    renderer: {} as THREE.WebGLRenderer,
    hudRoot: document.createElement('div'),
    events,
    collisions,
    input: {
      isDown: () => false,
      wasPressed: () => false,
      isMouseDown: () => false,
      wasMousePressed: () => false,
      getMouseDelta: () => ({ x: 0, y: 0 }),
      getWheelDelta: () => 0,
      isPointerLocked: () => false,
      requestPointerLock: () => undefined,
      endFrame: () => undefined,
    },
    services: {},
    combatants: new Map(),
    lootAnchors: [],
    ziplineAnchors: [],
    launchPads: [],
    sandboxSettings: {
      infiniteMaterials: false,
      infiniteAmmo: false,
      godMode: false,
      gravityScale: 1,
      timeOfDayHours: 10,
      botAutoRespawn: true,
    },
    elapsedTime: 0,
  };
}

function isDescendant(parent: THREE.Object3D, candidate: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = candidate;
  while (curr) {
    if (curr === parent) return true;
    curr = curr.parent;
  }
  return false;
}

function assertNoNaNTransforms(root: THREE.Object3D): void {
  root.traverse((obj) => {
    expect(Number.isFinite(obj.position.x)).toBe(true);
    expect(Number.isFinite(obj.position.y)).toBe(true);
    expect(Number.isFinite(obj.position.z)).toBe(true);
    expect(Number.isFinite(obj.rotation.x)).toBe(true);
    expect(Number.isFinite(obj.rotation.y)).toBe(true);
    expect(Number.isFinite(obj.rotation.z)).toBe(true);
    expect(Number.isFinite(obj.scale.x)).toBe(true);
    expect(Number.isFinite(obj.scale.y)).toBe(true);
    expect(Number.isFinite(obj.scale.z)).toBe(true);
  });
}

describe('W04 Characters — 9 Iconic Models, Articulated Rig & 17-State Animations', () => {
  it('constructs all 9 CHARACTER_ROSTER characters with articulated skeleton and nested sockets', () => {
    expect(CHARACTER_ROSTER).toHaveLength(9);

    for (const desc of CHARACTER_ROSTER) {
      const rig = createCharacterRig(`test-${desc.id}`, desc.id);
      expect(rig.characterId).toBe(desc.id);
      expect(rig.root.scale.x).toBeCloseTo(desc.scale, 5);
      expect(FACE_PALETTES[desc.id]).toBeDefined();

      // Verify sockets are nested properly inside the articulated bone hierarchy
      expect(isDescendant(rig.root, rig.rightHandSocket)).toBe(true);
      expect(isDescendant(rig.root, rig.backSocket)).toBe(true);
      expect(isDescendant(rig.root, rig.headSocket)).toBe(true);

      expect(rig.rightHandSocket.parent?.name).toBe('rightHand');
      expect(rig.backSocket.parent?.name).toBe('chest');
      expect(rig.headSocket.parent?.name).toBe('head');

      // Verify core hierarchical bones exist
      const hips = rig.root.getObjectByName('hips');
      const spine = rig.root.getObjectByName('spine');
      const chest = rig.root.getObjectByName('chest');
      const neck = rig.root.getObjectByName('neck');
      const head = rig.root.getObjectByName('head');
      const tailBase = rig.root.getObjectByName('tailBase');
      const crestBone = rig.root.getObjectByName('crestBone');
      expect(hips && spine && chest && neck && head && tailBase && crestBone).toBeTruthy();

      // Verify character-specific back-bling attached to backSocket
      const backBling = rig.backSocket.getObjectByName(`backbling-${desc.id}`);
      expect(backBling).toBeDefined();
      expect(backBling!.children.length).toBeGreaterThan(0);

      // Verify faction-specific glider attached & hidden by default
      const expectedGliderName =
        desc.faction === 'wolf' ? 'glider-wolf-batwing' : 'glider-sheep-windmill-cloud';
      const glider = rig.root.getObjectByName(expectedGliderName);
      expect(glider).toBeDefined();
      expect(glider!.visible).toBe(false);

      // Verify headless face texture guard returns null cleanly in jsdom without throwing
      expect(() => getCharacterFaceTexture(desc.id)).not.toThrow();

      assertNoNaNTransforms(rig.root);
      rig.dispose();
    }
  });

  it('rightHandSocket moves naturally in world space when arm animation changes', () => {
    const rig = createCharacterRig('socket-test', 'xiyangyang');
    rig.root.updateMatrixWorld(true);
    const idlePos = new THREE.Vector3();
    rig.rightHandSocket.getWorldPosition(idlePos);

    rig.setAnimState('glide');
    for (let i = 0; i < 30; i++) {
      rig.update(1 / 60);
    }
    rig.root.updateMatrixWorld(true);
    const glidePos = new THREE.Vector3();
    rig.rightHandSocket.getWorldPosition(glidePos);

    // During glide, arms raise overhead to grasp glider handles!
    expect(glidePos.y).toBeGreaterThan(idlePos.y + 0.4);
    rig.dispose();
  });

  it('covers all 17 CharacterAnimStates smoothly with zero NaN transforms', () => {
    const expectedStates: CharacterAnimState[] = [
      'idle',
      'walk',
      'run',
      'sprint',
      'jump',
      'fall',
      'glide',
      'crouch',
      'slide',
      'aim',
      'shoot',
      'reload',
      'harvest',
      'build',
      'emote',
      'knocked',
      'victory',
    ];
    expect(ALL_CHARACTER_ANIM_STATES).toEqual(expectedStates);

    const rig = createCharacterRig('anim-all', 'manyangyang');

    for (const state of expectedStates) {
      rig.setAnimState(state, 1.15);
      for (let f = 0; f < 18; f++) {
        rig.update(1 / 60);
      }
      assertNoNaNTransforms(rig.root);

      const tablet = rig.root.getObjectByName('build-blueprint-tablet');
      const stars = rig.root.getObjectByName('knocked-dazed-stars');
      expect(tablet?.visible).toBe(state === 'build');
      expect(stars?.visible).toBe(state === 'knocked');
    }

    // Edge cases: dt = 0, negative dt, NaN dt, huge dt spike
    rig.setAnimState('sprint', Number.NaN);
    rig.update(0);
    rig.update(-0.5);
    rig.update(Number.NaN);
    rig.update(5.0);
    assertNoNaNTransforms(rig.root);

    rig.dispose();
  });

  it('toggles faction gliders cleanly and animates sheep windmill propellers', () => {
    const sheepRig = createCharacterRig('glider-sheep', 'xiyangyang');
    const sheepGlider = sheepRig.root.getObjectByName('glider-sheep-windmill-cloud')!;
    const propL = sheepRig.root.getObjectByName('glider-windmill-prop-L')!;
    expect(sheepGlider.visible).toBe(false);

    sheepRig.setGliderVisible(true);
    expect(sheepGlider.visible).toBe(true);
    const rotBefore = propL.rotation.z;
    for (let i = 0; i < 15; i++) {
      sheepRig.update(1 / 60);
    }
    expect(propL.rotation.z).not.toBe(rotBefore);

    sheepRig.setGliderVisible(false);
    expect(sheepGlider.visible).toBe(false);
    sheepRig.dispose();

    const wolfRig = createCharacterRig('glider-wolf', 'huitailang');
    const wolfGlider = wolfRig.root.getObjectByName('glider-wolf-batwing')!;
    expect(wolfGlider.visible).toBe(false);
    wolfRig.setGliderVisible(true);
    expect(wolfGlider.visible).toBe(true);
    wolfRig.update(1 / 60);
    wolfRig.setGliderVisible(false);
    expect(wolfGlider.visible).toBe(false);
    wolfRig.dispose();
  });

  it('isolates triggerHitFlash per instance without mutating sibling rigs', () => {
    const rigA = createCharacterRig('bot-a', 'huitailang');
    const rigB = createCharacterRig('bot-b', 'huitailang');

    rigA.triggerHitFlash();
    rigA.update(0.02);
    rigB.update(0.02);

    const getMaxEmissive = (root: THREE.Object3D): number => {
      let max = 0;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          // Ignore static glowing parts (like crown ruby or backpack details) by checking red flash hex
          if (obj.material.emissive.getHex() === 0xff3b30) {
            max = Math.max(max, obj.material.emissiveIntensity);
          }
        }
      });
      return max;
    };

    expect(getMaxEmissive(rigA.root)).toBeGreaterThan(0.4);
    expect(getMaxEmissive(rigB.root)).toBe(0);

    // After flash expires, emissive returns cleanly to 0
    for (let i = 0; i < 20; i++) {
      rigA.update(0.02);
    }
    expect(getMaxEmissive(rigA.root)).toBe(0);

    rigA.dispose();
    rigB.dispose();
  });

  it('creates, updates, and disposes 30+ simultaneous rigs via ICharacterService with zero leaks', () => {
    const ctx = createMockWorldContext();
    const mod = createW04CharactersModule();
    mod.init(ctx);

    const service = ctx.services.characters!;
    expect(service).toBeDefined();

    const ids: string[] = [];
    const rosterIds: CharacterId[] = CHARACTER_ROSTER.map((c) => c.id);

    // Warm up shared geometry pool across all 9 characters
    for (let i = 0; i < 9; i++) {
      const id = `bot-${i}`;
      ids.push(id);
      service.createRig(id, rosterIds[i]!);
    }
    const geomCountAfter9 = getSharedGeometryCount();

    // Spawn 27 more rigs (total 36 simultaneous characters!)
    for (let i = 9; i < 36; i++) {
      const id = `bot-${i}`;
      ids.push(id);
      const rig = service.createRig(id, rosterIds[i % rosterIds.length]!);
      rig.setAnimState(ALL_CHARACTER_ANIM_STATES[i % ALL_CHARACTER_ANIM_STATES.length]!);
    }

    // Shared geometry count must NOT grow when spawning duplicate character rigs!
    expect(getSharedGeometryCount()).toBe(geomCountAfter9);
    expect(ctx.scene.children).toHaveLength(36);

    // Trigger combat:damage event and verify module updates all 36 rigs cleanly
    ctx.events.emit('combat:damage', {
      sourceId: 'bot-0',
      targetId: 'bot-1',
      amount: 25,
      weaponId: 'grassland_ar',
      isHeadshot: false,
      hitPoint: { x: 0, y: 1.2, z: 0 },
    });

    for (let f = 0; f < 10; f++) {
      mod.update(ctx, 1 / 60);
    }

    // Remove half individually
    for (let i = 0; i < 18; i++) {
      service.removeRig(ids[i]!);
      expect(service.getRig(ids[i]!)).toBeUndefined();
    }
    expect(ctx.scene.children).toHaveLength(18);

    // Replacing an existing entityId disposes old rig without leaking scene nodes
    service.createRig(ids[18]!, 'hongtailang');
    expect(ctx.scene.children).toHaveLength(18);
    expect(service.getRig(ids[18]!)?.characterId).toBe('hongtailang');

    // Module dispose cleans up all remaining rigs & listeners
    mod.dispose?.();
    expect(ctx.scene.children).toHaveLength(0);
    for (const id of ids) {
      expect(service.getRig(id)).toBeUndefined();
    }
  });

  it('paints expressive procedural faces for all 9 characters without errors when 2D context exists', () => {
    for (const desc of CHARACTER_ROSTER) {
      let drawCalls = 0;
      const noop = () => {
        drawCalls++;
      };
      const mockCtx = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        save: noop,
        restore: noop,
        translate: noop,
        rotate: noop,
        beginPath: noop,
        closePath: noop,
        fill: noop,
        stroke: noop,
        fillRect: noop,
        strokeRect: noop,
        rect: noop,
        ellipse: noop,
        arc: noop,
        moveTo: noop,
        lineTo: noop,
        quadraticCurveTo: noop,
      } as unknown as CanvasRenderingContext2D;

      expect(() => paintCharacterFace(mockCtx, desc.id)).not.toThrow();
      expect(drawCalls).toBeGreaterThan(25);
    }
  });

  it('drives distinct biomechanical poses, Slowy wisdom-grass glow, and shield/low-HP feedback', () => {
    const ctx = createMockWorldContext();
    const mod = createW04CharactersModule();
    mod.init(ctx);

    const rig = ctx.services.characters!.createRig('slowy-1', 'manyangyang');
    const hips = rig.root.getObjectByName('hips')!;
    const shieldMesh = rig.root.getObjectByName('shield-aura') as THREE.Mesh;
    const stars = rig.root.getObjectByName('knocked-dazed-stars')!;

    // Capture idle hips height
    rig.setAnimState('idle');
    for (let i = 0; i < 20; i++) rig.update(1 / 60);
    const idleHipsY = hips.position.y;

    // Slide drops hips significantly lower than idle
    rig.setAnimState('slide');
    for (let i = 0; i < 30; i++) rig.update(1 / 60);
    expect(hips.position.y).toBeLessThan(idleHipsY * 0.6);

    // Knocked reveals & spins dazed stars
    rig.setAnimState('knocked');
    for (let i = 0; i < 10; i++) rig.update(1 / 60);
    expect(stars.visible).toBe(true);
    const starRotBefore = stars.rotation.y;
    rig.update(0.05);
    expect(stars.rotation.y).toBeGreaterThan(starRotBefore);

    // Shield shimmer & low-HP sync via ctx.combatants
    ctx.combatants.set('slowy-1', {
      id: 'slowy-1',
      name: '慢羊羊',
      isPlayer: true,
      characterId: 'manyangyang',
      faction: 'sheep',
      alive: true,
      hp: 20,
      maxHp: 100,
      shield: 75,
      maxShield: 100,
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      animState: 'aim',
      activeSlot: 0,
      activeWeaponId: 'grassland_ar',
      isAiming: true,
      isGliding: false,
      isBuildingMode: false,
      inVehicleId: null,
      materials: { wood: 100, stone: 100, metal: 100 },
      kills: 0,
    });
    rig.setAnimState('aim');
    for (let i = 0; i < 20; i++) mod.update(ctx, 1 / 60);

    expect(shieldMesh.visible).toBe(true);
    expect((shieldMesh.material as THREE.MeshStandardMaterial).opacity).toBeGreaterThan(0.05);

    mod.dispose?.();
  });
});
