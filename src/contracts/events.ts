import type {
  AudioEventId,
  BuildMaterial,
  BuildPieceState,
  CharacterId,
  DamagePayload,
  GameModeId,
  MatchSnapshot,
  SandboxCommand,
  StormState,
  Vec3,
  WeaponId,
} from './types';

export interface GameEventMap {
  'app:ready': Record<string, never>;
  'match:start': { mode: GameModeId; playerCharacter: CharacterId };
  'match:snapshot': MatchSnapshot;
  'match:end': { victory: boolean; winnerLabel: string; kills: number };
  'storm:updated': StormState;
  'supply:drop': { id: string; position: Vec3 };

  'player:moved': { position: Vec3; yaw: number; pitch: number; speed: number };
  'player:characterChanged': { characterId: CharacterId };
  'player:gliderToggled': { active: boolean };
  'vehicle:entered': { combatantId: string; vehicleId: string };
  'vehicle:exited': { combatantId: string; vehicleId: string };
  'launch:triggered': { combatantId: string; impulse: Vec3 };

  'weapon:fired': {
    shooterId: string;
    weaponId: WeaponId;
    origin: Vec3;
    direction: Vec3;
  };
  'combat:damage': DamagePayload;
  'combat:eliminated': {
    victimId: string;
    victimName: string;
    killerId: string;
    killerName: string;
    weaponId: WeaponId;
    isHeadshot: boolean;
  };
  'combat:explosion': {
    sourceId: string;
    center: Vec3;
    radius: number;
    damage: number;
    buildingDamage: number;
  };

  'build:placed': { piece: BuildPieceState };
  'build:edited': { piece: BuildPieceState };
  'build:destroyed': { pieceId: string; position: Vec3; material: BuildMaterial };
  'harvest:gained': {
    combatantId: string;
    material: BuildMaterial;
    amount: number;
    hitPoint: Vec3;
  };

  'loot:picked': { combatantId: string; weaponId: WeaponId; position: Vec3 };
  'chest:opened': { combatantId: string; chestId: string; position: Vec3 };

  'sandbox:command': SandboxCommand;
  'audio:play': { id: AudioEventId; position?: Vec3; volume?: number; pitch?: number };
  'camera:shake': { intensity: number; durationSec: number };
  'hud:toast': { text: string; tone?: 'info' | 'success' | 'warn' | 'danger' };
  'debug:metrics': { fps: number; drawCalls: number; triangles: number; entities: number };
}

export type GameEventName = keyof GameEventMap;
