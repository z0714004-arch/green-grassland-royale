export type WindowId =
  | 'w01'
  | 'w02'
  | 'w03'
  | 'w04'
  | 'w05'
  | 'w06'
  | 'w07'
  | 'w08'
  | 'w09'
  | 'w10';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export type BiomeId =
  | 'meadow'
  | 'village_plateau'
  | 'forest'
  | 'river'
  | 'wolf_crag'
  | 'cliff';

export type Faction = 'sheep' | 'wolf' | 'neutral';

export type CharacterId =
  | 'xiyangyang'
  | 'meiyangyang'
  | 'lanyangyang'
  | 'feiyangyang'
  | 'nuanyangyang'
  | 'manyangyang'
  | 'huitailang'
  | 'hongtailang'
  | 'xiaohuihui';

export interface CharacterDescriptor {
  id: CharacterId;
  nameZh: string;
  nameEn: string;
  faction: Faction;
  signatureColor: string;
  accentColor: string;
  scale: number;
  aiArchetype: 'skirmisher' | 'rusher' | 'camper' | 'trapper' | 'berserker' | 'support';
}

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'glide'
  | 'crouch'
  | 'slide'
  | 'aim'
  | 'shoot'
  | 'reload'
  | 'harvest'
  | 'build'
  | 'emote'
  | 'knocked'
  | 'victory';

export type BuildMaterial = 'wood' | 'stone' | 'metal';
export type BuildPieceKind = 'wall' | 'floor' | 'ramp' | 'roof';

export interface BuildPieceState {
  id: string;
  kind: BuildPieceKind;
  material: BuildMaterial;
  gridX: number;
  gridY: number;
  gridZ: number;
  rotationQuarter: 0 | 1 | 2 | 3;
  editMask: number;
  hp: number;
  maxHp: number;
  buildProgress: number;
  ownerId: string;
  isGrounded: boolean;
}

export type WeaponRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type WeaponId =
  | 'harvest_pan'
  | 'grassland_ar'
  | 'wool_pump_shotgun'
  | 'breeze_smg'
  | 'bell_sniper'
  | 'radish_rpg'
  | 'wolf_minigun'
  | 'bubble_freeze_gun'
  | 'wind_shock_grenade'
  | 'gravity_bomb'
  | 'grapple_launcher'
  | 'grass_medkit'
  | 'clover_shield_potion'
  | 'grass_cake';

export type WeaponCategory = 'melee' | 'hitscan' | 'projectile' | 'gadget' | 'consumable';

export interface WeaponDef {
  id: WeaponId;
  nameZh: string;
  nameEn: string;
  category: WeaponCategory;
  rarity: WeaponRarity;
  damage: number;
  headshotMultiplier: number;
  buildingDamage: number;
  fireRatePerSec: number;
  magSize: number;
  reloadSec: number;
  spreadDeg: number;
  adsSpreadDeg: number;
  range: number;
  projectileSpeed?: number;
  pellets?: number;
  explosionRadius?: number;
  meta?: Record<string, unknown>;
}

export interface InventorySlot {
  weaponId: WeaponId;
  rarity: WeaponRarity;
  ammoInMag: number;
  reserveAmmo: number;
  charges?: number;
}

export interface CombatantState {
  id: string;
  name: string;
  isPlayer: boolean;
  characterId: CharacterId;
  faction: Faction;
  alive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  animState: CharacterAnimState;
  activeSlot: number;
  activeWeaponId: WeaponId;
  isAiming: boolean;
  isGliding: boolean;
  isBuildingMode: boolean;
  inVehicleId: string | null;
  materials: Record<BuildMaterial, number>;
  kills: number;
  eliminatedBy?: string;
  meta?: Record<string, unknown>;
}

export interface DamagePayload {
  sourceId: string;
  targetId: string;
  amount: number;
  weaponId: WeaponId;
  isHeadshot: boolean;
  hitPoint: Vec3;
  knockback?: Vec3;
}

export type ColliderTag =
  | 'terrain'
  | 'building_static'
  | 'building_player'
  | 'destructible_prop'
  | 'vehicle'
  | 'character'
  | 'water'
  | 'trigger';

export interface ColliderEntry {
  id: string;
  tag: ColliderTag;
  aabb: AABB;
  destructible?: boolean;
  hp?: number;
  maxHp?: number;
  material?: BuildMaterial;
  ownerWindow: WindowId;
  userData?: Record<string, unknown>;
}

export interface RaycastHit {
  collider: ColliderEntry;
  point: Vec3;
  normal: Vec3;
  distance: number;
}

export interface LootAnchor {
  id: string;
  position: Vec3;
  tier: 'floor' | 'chest' | 'supply' | 'vehicle';
  poiId: string;
  ownerWindow: WindowId;
}

export interface ZiplineAnchor {
  id: string;
  start: Vec3;
  end: Vec3;
  ownerWindow: WindowId;
}

export interface LaunchPadAnchor {
  id: string;
  position: Vec3;
  impulse: Vec3;
  ownerWindow: WindowId;
}

export type GameModeId = 'battle_royale' | 'tdm' | 'sandbox';
export type MatchPhase = 'menu' | 'airship_drop' | 'active' | 'victory' | 'defeat';

export interface StormState {
  phase: number;
  currentCenter: Vec3;
  currentRadius: number;
  nextCenter: Vec3;
  nextRadius: number;
  shrinking: boolean;
  timeRemainingSec: number;
  damagePerSec: number;
}

export interface MatchSnapshot {
  mode: GameModeId;
  phase: MatchPhase;
  elapsedSec: number;
  aliveCount: number;
  totalCombatants: number;
  sheepScore: number;
  wolfScore: number;
  storm: StormState;
  winnerLabel?: string;
}

export interface SandboxSettings {
  infiniteMaterials: boolean;
  infiniteAmmo: boolean;
  godMode: boolean;
  gravityScale: number;
  timeOfDayHours: number;
  botAutoRespawn: boolean;
}

export type SandboxCommand =
  | { type: 'spawn_weapon'; weaponId: WeaponId; rarity?: WeaponRarity }
  | { type: 'spawn_vehicle'; kind: 'sheep_buggy' | 'wolf_steam_car' }
  | { type: 'spawn_bot'; characterId: CharacterId; faction: Faction; count?: number }
  | { type: 'clear_bots' }
  | { type: 'teleport_poi'; poiId: string }
  | { type: 'switch_character'; characterId: CharacterId }
  | { type: 'spawn_prefab'; prefabId: 'tower_1x1' | 'ramp_rush' | 'mini_fort' }
  | { type: 'update_settings'; patch: Partial<SandboxSettings> }
  | { type: 'export_builds' }
  | { type: 'import_builds'; json: string };

export interface NetDeltaPacket {
  tick: number;
  timestampMs: number;
  match: MatchSnapshot;
  combatants: Array<{
    id: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    hp: number;
    shield: number;
    anim: CharacterAnimState;
    weapon: WeaponId;
  }>;
}

export type AudioEventId =
  | 'ui_click'
  | 'footstep_grass'
  | 'footstep_wood'
  | 'footstep_stone'
  | 'footstep_metal'
  | 'jump'
  | 'glider_open'
  | 'weapon_ar'
  | 'weapon_shotgun'
  | 'weapon_smg'
  | 'weapon_sniper'
  | 'weapon_rpg'
  | 'weapon_minigun'
  | 'weapon_freeze'
  | 'weapon_pan_clang'
  | 'weapon_reload'
  | 'hitmarker'
  | 'headshot'
  | 'elimination'
  | 'explosion'
  | 'build_place'
  | 'build_edit'
  | 'build_break'
  | 'chest_open'
  | 'shield_drink'
  | 'launch_pad'
  | 'storm_warning'
  | 'victory_fanfare';
