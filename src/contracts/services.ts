import type * as THREE from 'three';
import type { GameEventMap, GameEventName } from './events';
import type {
  AABB,
  BuildMaterial,
  BuildPieceKind,
  BuildPieceState,
  CharacterAnimState,
  CharacterId,
  ColliderEntry,
  CombatantState,
  GameModeId,
  LaunchPadAnchor,
  LootAnchor,
  MatchSnapshot,
  NetDeltaPacket,
  RaycastHit,
  SandboxSettings,
  Vec3,
  WeaponDef,
  WeaponId,
  WeaponRarity,
  WindowId,
  ZiplineAnchor,
} from './types';

export interface IEventBus {
  on<K extends GameEventName>(
    event: K,
    handler: (payload: GameEventMap[K]) => void,
  ): () => void;
  once<K extends GameEventName>(
    event: K,
    handler: (payload: GameEventMap[K]) => void,
  ): () => void;
  emit<K extends GameEventName>(event: K, payload: GameEventMap[K]): void;
}

export interface ICollisionRegistry {
  register(entry: ColliderEntry): void;
  unregister(id: string): void;
  get(id: string): ColliderEntry | undefined;
  damageCollider(id: string, amount: number): { destroyed: boolean; remainingHp: number };
  queryAABB(bounds: AABB): ColliderEntry[];
  raycast(origin: Vec3, direction: Vec3, maxDistance: number, ignoreIds?: Set<string>): RaycastHit | null;
  getAll(): readonly ColliderEntry[];
}

export interface ICharacterRigInstance {
  readonly id: string;
  readonly characterId: CharacterId;
  readonly root: THREE.Group;
  readonly rightHandSocket: THREE.Object3D;
  readonly backSocket: THREE.Object3D;
  readonly headSocket: THREE.Object3D;
  setAnimState(state: CharacterAnimState, speedRatio?: number): void;
  setGliderVisible(visible: boolean): void;
  triggerHitFlash(): void;
  update(dt: number): void;
  dispose(): void;
}

export interface ICharacterService {
  createRig(entityId: string, characterId: CharacterId): ICharacterRigInstance;
  getRig(entityId: string): ICharacterRigInstance | undefined;
  removeRig(entityId: string): void;
}

export interface ITerrainService {
  getHeight(x: number, z: number): number;
  setTimeOfDay(hours: number): void;
}

export interface IBuildingService {
  placePiece(
    ownerId: string,
    kind: BuildPieceKind,
    material: BuildMaterial,
    worldPos: Vec3,
    yaw: number,
  ): BuildPieceState | null;
  editPiece(pieceId: string, editMask: number): boolean;
  damagePiece(pieceId: string, amount: number): boolean;
  spawnPrefab(ownerId: string, prefabId: 'tower_1x1' | 'ramp_rush' | 'mini_fort', origin: Vec3, yaw: number): number;
  exportBlueprintJson(): string;
  importBlueprintJson(ownerId: string, json: string, origin: Vec3): number;
  getAllPieces(): readonly BuildPieceState[];
}

export interface IWeaponService {
  getWeaponDef(id: WeaponId): WeaponDef;
  getAllWeaponDefs(): readonly WeaponDef[];
  giveWeapon(combatantId: string, weaponId: WeaponId, rarity?: WeaponRarity): boolean;
  fireWeapon(combatantId: string, origin: Vec3, direction: Vec3): boolean;
  spawnWorldLoot(weaponId: WeaponId, rarity: WeaponRarity, position: Vec3): string;
}

export interface IPlayerService {
  getPlayerId(): string;
  teleport(position: Vec3): void;
  setCharacter(characterId: CharacterId): void;
  spawnVehicle(kind: 'sheep_buggy' | 'wolf_steam_car', position: Vec3): string;
  applyExternalImpulse(impulse: Vec3): void;
}

export interface IAIService {
  spawnBotsForMatch(mode: GameModeId, count: number): void;
  spawnCustomBot(characterId: CharacterId, faction: 'sheep' | 'wolf', position: Vec3): string;
  clearBots(): void;
  getBotCount(): number;
}

export interface IModeService {
  startMode(mode: GameModeId, playerCharacter: CharacterId): void;
  getSnapshot(): MatchSnapshot;
  getSandboxSettings(): SandboxSettings;
  serializeNetDelta(): NetDeltaPacket;
}

export interface IAudioService {
  unlock(): void;
  setMuted(muted: boolean): void;
  setMasterVolume(vol: number): void;
}

export interface IHudService {
  showMenu(visible: boolean): void;
  toggleMap(): void;
  toggleSandboxPanel(): void;
}

export interface ServiceRegistry {
  terrain?: ITerrainService;
  characters?: ICharacterService;
  player?: IPlayerService;
  building?: IBuildingService;
  weapons?: IWeaponService;
  ai?: IAIService;
  modes?: IModeService;
  audio?: IAudioService;
  hud?: IHudService;
}

export interface IInputManager {
  isDown(code: string): boolean;
  wasPressed(code: string): boolean;
  isMouseDown(button: number): boolean;
  wasMousePressed(button: number): boolean;
  getMouseDelta(): { x: number; y: number };
  getWheelDelta(): number;
  isPointerLocked(): boolean;
  requestPointerLock(): void;
  endFrame(): void;
}

export interface IWorldContext {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly hudRoot: HTMLElement;
  readonly events: IEventBus;
  readonly collisions: ICollisionRegistry;
  readonly input: IInputManager;
  readonly services: ServiceRegistry;
  readonly combatants: Map<string, CombatantState>;
  readonly lootAnchors: LootAnchor[];
  readonly ziplineAnchors: ZiplineAnchor[];
  readonly launchPads: LaunchPadAnchor[];
  readonly sandboxSettings: SandboxSettings;
  elapsedTime: number;
}

export interface IGameModule {
  readonly windowId: WindowId;
  readonly name: string;
  init(ctx: IWorldContext): void;
  update(ctx: IWorldContext, dt: number): void;
  dispose?(): void;
}
