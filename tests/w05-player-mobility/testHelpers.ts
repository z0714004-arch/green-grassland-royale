import * as THREE from 'three';
import {
  type CombatantState,
  type IInputManager,
  type IWorldContext,
  type LaunchPadAnchor,
  type LootAnchor,
  type SandboxSettings,
  type ServiceRegistry,
  type ZiplineAnchor,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';

export class MockInputManager implements IInputManager {
  readonly downKeys = new Set<string>();
  readonly pressedKeys = new Set<string>();
  readonly downButtons = new Set<number>();
  readonly pressedButtons = new Set<number>();
  mouseDX = 0;
  mouseDY = 0;
  wheelDelta = 0;
  pointerLocked = true;

  pressKey(code: string): void {
    if (!this.downKeys.has(code)) {
      this.pressedKeys.add(code);
    }
    this.downKeys.add(code);
  }

  releaseKey(code: string): void {
    this.downKeys.delete(code);
  }

  pressMouse(button: number): void {
    if (!this.downButtons.has(button)) {
      this.pressedButtons.add(button);
    }
    this.downButtons.add(button);
  }

  releaseMouse(button: number): void {
    this.downButtons.delete(button);
  }

  isDown(code: string): boolean {
    return this.downKeys.has(code);
  }

  wasPressed(code: string): boolean {
    return this.pressedKeys.has(code);
  }

  isMouseDown(button: number): boolean {
    return this.downButtons.has(button);
  }

  wasMousePressed(button: number): boolean {
    return this.pressedButtons.has(button);
  }

  getMouseDelta(): { x: number; y: number } {
    return { x: this.mouseDX, y: this.mouseDY };
  }

  getWheelDelta(): number {
    return this.wheelDelta;
  }

  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  requestPointerLock(): void {
    this.pointerLocked = true;
  }

  endFrame(): void {
    this.pressedKeys.clear();
    this.pressedButtons.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelDelta = 0;
  }
}

export interface HeadlessTestHarness {
  ctx: IWorldContext;
  input: MockInputManager;
}

export function createHeadlessWorldContext(): HeadlessTestHarness {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1400);
  const canvas = document.createElement('canvas');
  const hudRoot = document.createElement('div');
  const input = new MockInputManager();

  const sandboxSettings: SandboxSettings = {
    infiniteMaterials: false,
    infiniteAmmo: false,
    godMode: false,
    gravityScale: 1.0,
    timeOfDayHours: 10.5,
    botAutoRespawn: false,
  };

  const services: ServiceRegistry = {};
  const combatants = new Map<string, CombatantState>();
  const lootAnchors: LootAnchor[] = [];
  const ziplineAnchors: ZiplineAnchor[] = [];
  const launchPads: LaunchPadAnchor[] = [];

  const mockRenderer = {
    domElement: canvas,
  } as unknown as THREE.WebGLRenderer;

  const ctx: IWorldContext = {
    scene,
    camera,
    renderer: mockRenderer,
    hudRoot,
    events: new EventBus(),
    collisions: new CollisionRegistry(),
    input,
    services,
    combatants,
    lootAnchors,
    ziplineAnchors,
    launchPads,
    sandboxSettings,
    elapsedTime: 0,
  };

  return { ctx, input };
}

export function stepModule(
  mod: { update(ctx: IWorldContext, dt: number): void },
  harness: HeadlessTestHarness,
  frames: number,
  dt = 1 / 60,
): void {
  for (let i = 0; i < frames; i++) {
    harness.ctx.elapsedTime += dt;
    mod.update(harness.ctx, dt);
    harness.input.endFrame();
  }
}
