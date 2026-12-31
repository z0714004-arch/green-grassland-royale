import * as THREE from 'three';
import { vi } from 'vitest';
import type {
  CombatantState,
  IInputManager,
  IWorldContext,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';

export interface MockInput extends IInputManager {
  press(code: string): void;
  setDown(code: string, down: boolean): void;
  clearFrame(): void;
}

export function createMockInput(): MockInput {
  const down = new Set<string>();
  const pressed = new Set<string>();
  return {
    press(code: string) {
      pressed.add(code);
    },
    setDown(code: string, isDown: boolean) {
      if (isDown) down.add(code);
      else down.delete(code);
    },
    clearFrame() {
      pressed.clear();
    },
    isDown: (code: string) => down.has(code),
    wasPressed: (code: string) => pressed.has(code),
    isMouseDown: () => false,
    wasMousePressed: () => false,
    getMouseDelta: () => ({ x: 0, y: 0 }),
    getWheelDelta: () => 0,
    isPointerLocked: () => false,
    requestPointerLock: vi.fn(),
    endFrame: () => pressed.clear(),
  };
}

export function createTestContext(): {
  ctx: IWorldContext;
  hudRoot: HTMLDivElement;
  input: MockInput;
  player: CombatantState;
} {
  const hudRoot = document.createElement('div');
  hudRoot.id = 'hud-root';
  document.body.appendChild(hudRoot);

  const input = createMockInput();
  const events = new EventBus();
  const collisions = new CollisionRegistry();
  const combatants = new Map<string, CombatantState>();

  const player: CombatantState = {
    id: 'player-local',
    name: '喜羊羊',
    isPlayer: true,
    characterId: 'xiyangyang',
    faction: 'sheep',
    alive: true,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 100,
    position: { x: -170, y: 8, z: -110 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    animState: 'idle',
    activeSlot: 1,
    activeWeaponId: 'grassland_ar',
    isAiming: false,
    isGliding: false,
    isBuildingMode: false,
    inVehicleId: null,
    materials: { wood: 150, stone: 80, metal: 40 },
    kills: 2,
  };
  combatants.set(player.id, player);

  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1400);
  camera.position.set(-170, 14, -100);

  const mockRenderer = {
    info: { render: { calls: 42, triangles: 12345 } },
  } as unknown as THREE.WebGLRenderer;

  const ctx: IWorldContext = {
    scene: new THREE.Scene(),
    camera,
    renderer: mockRenderer,
    hudRoot,
    events,
    collisions,
    input,
    services: {
      player: {
        getPlayerId: () => player.id,
        teleport: vi.fn(),
        setCharacter: vi.fn(),
        spawnVehicle: vi.fn(() => 'veh-1'),
        applyExternalImpulse: vi.fn(),
      },
      building: {
        placePiece: vi.fn(() => null),
        editPiece: vi.fn(() => false),
        damagePiece: vi.fn(() => false),
        spawnPrefab: vi.fn(() => 6),
        exportBlueprintJson: vi.fn(() => '[{"kind":"wall","material":"wood"}]'),
        importBlueprintJson: vi.fn(() => 1),
        getAllPieces: vi.fn(() => []),
      },
      terrain: {
        getHeight: () => 8,
        setTimeOfDay: vi.fn(),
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
    elapsedTime: 45,
  };

  return { ctx, hudRoot, input, player };
}
