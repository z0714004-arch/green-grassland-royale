import type {
  BuildMaterial,
  CharacterDescriptor,
  CharacterId,
  GameModeId,
  POIId,
  StormState,
  Vec3,
  WeaponId,
} from '@contracts/index';

export type AIArchetype = CharacterDescriptor['aiArchetype'];

export type AIBehaviorState =
  | 'glide_drop'
  | 'storm_rotate'
  | 'panic_build'
  | 'heal_cover'
  | 'combat_engage'
  | 'ramp_rush'
  | 'loot_seek'
  | 'tdm_objective'
  | 'patrol';

export type PanicBuildPattern = 'wall' | 'wall_ramp' | 'bunker_1x1' | 'ramp_rush';

export interface PersonalityProfile {
  readonly archetype: AIArchetype;
  readonly labelZh: string;
  readonly closeWeapons: readonly WeaponId[];
  readonly midWeapons: readonly WeaponId[];
  readonly longWeapons: readonly WeaponId[];
  readonly gadgetWeapons: readonly WeaponId[];
  readonly optimalRangeMin: number;
  readonly optimalRangeMax: number;
  readonly aggression: number;
  readonly strafeFrequency: number;
  readonly jumpProbability: number;
  readonly crouchAmbush: boolean;
  readonly panicBuildChance: number;
  readonly panicBuildPattern: PanicBuildPattern;
  readonly preferredMaterial: BuildMaterial;
  readonly healHpThreshold: number;
  readonly aimJitterDeg: number;
  readonly aimLeadFactor: number;
  readonly burstLengthSec: number;
  readonly burstPauseSec: number;
  readonly sightRange: number;
  readonly fovHalfCos: number;
  readonly hearingRange: number;
  readonly squadCohesion: number;
  readonly sprintSpeed: number;
  readonly runSpeed: number;
}

export interface NavNode {
  readonly id: string;
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly poiId?: POIId;
  readonly kind: 'poi' | 'subsite' | 'bridge' | 'meadow' | 'highground';
  readonly neighbors: number[];
}

export interface PerceivedThreat {
  combatantId: string;
  position: Vec3;
  velocity: Vec3;
  lastSeenAt: number;
  lastHeardAt: number;
  lastDamagedAt: number;
  distance: number;
  hasLineOfSight: boolean;
  threatScore: number;
}

export interface ObstacleAvoidanceResult {
  steerX: number;
  steerZ: number;
  blockedAhead: boolean;
  shouldJump: boolean;
}

export interface BotBrain {
  readonly id: string;
  readonly characterId: CharacterId;
  readonly faction: 'sheep' | 'wolf';
  readonly profile: PersonalityProfile;
  state: AIBehaviorState;
  stateTimer: number;
  targetId: string | null;
  readonly threats: Map<string, PerceivedThreat>;
  path: Vec3[];
  pathIndex: number;
  goalPos: Vec3 | null;
  goalPoiId: POIId | null;
  moveDirX: number;
  moveDirZ: number;
  desiredSpeed: number;
  desiredYaw: number;
  desiredPitch: number;
  grounded: boolean;
  jumpCooldown: number;
  strafeDir: number;
  strafeTimer: number;
  burstTimer: number;
  burstActive: boolean;
  fireCooldown: number;
  panicBuildCooldown: number;
  panicBuildPending: boolean;
  rampRushCooldown: number;
  lastDamagedAt: number;
  lastAttackerId: string | null;
  lastAttackerPos: Vec3 | null;
  healTimer: number;
  healKind: 'medkit' | 'shield' | 'cake' | null;
  medkits: number;
  shields: number;
  weapons: WeaponId[];
  readonly lootedAnchorIds: Set<string>;
  targetLootId: string | null;
  stuckTimer: number;
  lastProgressPos: Vec3;
  avoidYawOffset: number;
  avoidTimer: number;
  stuckRecoveryCount: number;
  dropTarget: Vec3 | null;
  spawnHome: Vec3;
  lastThinkAt: number;
  urgentReflex: boolean;
  stormInwardBoost: boolean;
  buildFlashTimer: number;
  shootFlashTimer: number;
  crouching: boolean;
  respawnScheduled: boolean;
}

export interface RespawnEntry {
  characterId: CharacterId;
  faction: 'sheep' | 'wolf';
  position: Vec3;
  respawnAt: number;
  mode: GameModeId;
}

export interface SupplyDropTarget {
  id: string;
  position: Vec3;
  spawnedAt: number;
}

export interface AISimMetrics {
  activeBots: number;
  aliveBots: number;
  thinksThisFrame: number;
  totalThinks: number;
  totalPanicBuilds: number;
  totalShotsFired: number;
  totalStuckRecoveries: number;
  totalLootPickups: number;
  lastUpdateMs: number;
}

export interface AIGlobalState {
  mode: GameModeId;
  storm: StormState;
  readonly brains: Map<string, BotBrain>;
  readonly botOrder: string[];
  thinkCursor: number;
  readonly respawnQueue: RespawnEntry[];
  readonly supplyDrops: SupplyDropTarget[];
  readonly metrics: AISimMetrics;
}
