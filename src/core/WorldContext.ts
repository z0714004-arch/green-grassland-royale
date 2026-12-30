import * as THREE from 'three';
import type {
  CombatantState,
  IWorldContext,
  LaunchPadAnchor,
  LootAnchor,
  SandboxSettings,
  ServiceRegistry,
  ZiplineAnchor,
} from '@contracts/index';
import { CollisionRegistry } from './CollisionRegistry';
import { EventBus } from './EventBus';
import { InputManager } from './InputManager';

export function createWorldContext(
  canvas: HTMLCanvasElement,
  hudRoot: HTMLElement,
): IWorldContext {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7cc8ff);
  scene.fog = new THREE.FogExp2(0x9ad8ff, 0.0014);

  const camera = new THREE.PerspectiveCamera(
    68,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.2,
    1400,
  );
  camera.position.set(-155, 20, -90);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const sandboxSettings: SandboxSettings = {
    infiniteMaterials: false,
    infiniteAmmo: false,
    godMode: false,
    gravityScale: 1.0,
    timeOfDayHours: 10.5,
    botAutoRespawn: true,
  };

  const services: ServiceRegistry = {};
  const combatants = new Map<string, CombatantState>();
  const lootAnchors: LootAnchor[] = [];
  const ziplineAnchors: ZiplineAnchor[] = [];
  const launchPads: LaunchPadAnchor[] = [];

  return {
    scene,
    camera,
    renderer,
    hudRoot,
    events: new EventBus(),
    collisions: new CollisionRegistry(),
    input: new InputManager(canvas),
    services,
    combatants,
    lootAnchors,
    ziplineAnchors,
    launchPads,
    sandboxSettings,
    elapsedTime: 0,
  };
}
