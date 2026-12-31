import { CHARACTER_BY_ID, type CharacterId, type WeaponId } from '@contracts/index';
import type { AIArchetype, BotBrain, PersonalityProfile } from './aiTypes';

const DEG2RAD = Math.PI / 180;

const ARCHETYPE_PROFILES: Record<AIArchetype, PersonalityProfile> = {
  skirmisher: {
    archetype: 'skirmisher',
    labelZh: '灵动游击手',
    closeWeapons: ['wool_pump_shotgun', 'breeze_smg'],
    midWeapons: ['grassland_ar', 'breeze_smg'],
    longWeapons: ['grassland_ar', 'bell_sniper'],
    gadgetWeapons: ['grapple_launcher', 'wind_shock_grenade'],
    optimalRangeMin: 14,
    optimalRangeMax: 48,
    aggression: 0.72,
    strafeFrequency: 1.9,
    jumpProbability: 0.48,
    crouchAmbush: false,
    panicBuildChance: 0.82,
    panicBuildPattern: 'wall_ramp',
    preferredMaterial: 'wood',
    healHpThreshold: 52,
    aimJitterDeg: 2.8,
    aimLeadFactor: 0.78,
    burstLengthSec: 1.15,
    burstPauseSec: 0.35,
    sightRange: 108,
    fovHalfCos: Math.cos(68 * DEG2RAD),
    hearingRange: 95,
    squadCohesion: 0.35,
    sprintSpeed: 12.2,
    runSpeed: 9.0,
  },
  rusher: {
    archetype: 'rusher',
    labelZh: '冲锋突击手',
    closeWeapons: ['wool_pump_shotgun', 'breeze_smg'],
    midWeapons: ['breeze_smg', 'grassland_ar'],
    longWeapons: ['grassland_ar', 'breeze_smg'],
    gadgetWeapons: ['wind_shock_grenade', 'grapple_launcher'],
    optimalRangeMin: 4,
    optimalRangeMax: 18,
    aggression: 0.95,
    strafeFrequency: 1.6,
    jumpProbability: 0.56,
    crouchAmbush: false,
    panicBuildChance: 0.88,
    panicBuildPattern: 'ramp_rush',
    preferredMaterial: 'wood',
    healHpThreshold: 38,
    aimJitterDeg: 3.6,
    aimLeadFactor: 0.65,
    burstLengthSec: 1.5,
    burstPauseSec: 0.25,
    sightRange: 98,
    fovHalfCos: Math.cos(72 * DEG2RAD),
    hearingRange: 105,
    squadCohesion: 0.25,
    sprintSpeed: 12.5,
    runSpeed: 9.4,
  },
  camper: {
    archetype: 'camper',
    labelZh: '摸鱼伏击手',
    closeWeapons: ['breeze_smg', 'wool_pump_shotgun'],
    midWeapons: ['grassland_ar'],
    longWeapons: ['bell_sniper', 'grassland_ar'],
    gadgetWeapons: ['bubble_freeze_gun'],
    optimalRangeMin: 28,
    optimalRangeMax: 85,
    aggression: 0.42,
    strafeFrequency: 0.65,
    jumpProbability: 0.16,
    crouchAmbush: true,
    panicBuildChance: 0.78,
    panicBuildPattern: 'wall',
    preferredMaterial: 'wood',
    healHpThreshold: 74,
    aimJitterDeg: 1.9,
    aimLeadFactor: 0.88,
    burstLengthSec: 0.85,
    burstPauseSec: 0.6,
    sightRange: 132,
    fovHalfCos: Math.cos(62 * DEG2RAD),
    hearingRange: 92,
    squadCohesion: 0.2,
    sprintSpeed: 10.6,
    runSpeed: 7.8,
  },
  trapper: {
    archetype: 'trapper',
    labelZh: '堡垒发明家',
    closeWeapons: ['wool_pump_shotgun', 'bubble_freeze_gun'],
    midWeapons: ['radish_rpg', 'bubble_freeze_gun', 'grassland_ar'],
    longWeapons: ['radish_rpg', 'grassland_ar'],
    gadgetWeapons: ['wind_shock_grenade', 'gravity_bomb'],
    optimalRangeMin: 20,
    optimalRangeMax: 58,
    aggression: 0.68,
    strafeFrequency: 1.0,
    jumpProbability: 0.22,
    crouchAmbush: false,
    panicBuildChance: 0.94,
    panicBuildPattern: 'bunker_1x1',
    preferredMaterial: 'stone',
    healHpThreshold: 58,
    aimJitterDeg: 2.6,
    aimLeadFactor: 0.82,
    burstLengthSec: 1.1,
    burstPauseSec: 0.45,
    sightRange: 112,
    fovHalfCos: Math.cos(66 * DEG2RAD),
    hearingRange: 100,
    squadCohesion: 0.45,
    sprintSpeed: 11.0,
    runSpeed: 8.2,
  },
  berserker: {
    archetype: 'berserker',
    labelZh: '狂暴追击者',
    closeWeapons: ['harvest_pan', 'breeze_smg', 'wool_pump_shotgun'],
    midWeapons: ['breeze_smg', 'wolf_minigun', 'grassland_ar'],
    longWeapons: ['wolf_minigun', 'grassland_ar'],
    gadgetWeapons: ['gravity_bomb'],
    optimalRangeMin: 2,
    optimalRangeMax: 22,
    aggression: 0.98,
    strafeFrequency: 1.45,
    jumpProbability: 0.42,
    crouchAmbush: false,
    panicBuildChance: 0.72,
    panicBuildPattern: 'wall',
    preferredMaterial: 'metal',
    healHpThreshold: 30,
    aimJitterDeg: 3.9,
    aimLeadFactor: 0.7,
    burstLengthSec: 1.9,
    burstPauseSec: 0.22,
    sightRange: 106,
    fovHalfCos: Math.cos(74 * DEG2RAD),
    hearingRange: 115,
    squadCohesion: 0.3,
    sprintSpeed: 12.6,
    runSpeed: 9.5,
  },
  support: {
    archetype: 'support',
    labelZh: '团队火力掩护',
    closeWeapons: ['breeze_smg', 'wool_pump_shotgun'],
    midWeapons: ['grassland_ar', 'breeze_smg'],
    longWeapons: ['grassland_ar', 'bell_sniper'],
    gadgetWeapons: ['bubble_freeze_gun'],
    optimalRangeMin: 18,
    optimalRangeMax: 56,
    aggression: 0.62,
    strafeFrequency: 1.35,
    jumpProbability: 0.3,
    crouchAmbush: false,
    panicBuildChance: 0.86,
    panicBuildPattern: 'wall_ramp',
    preferredMaterial: 'wood',
    healHpThreshold: 66,
    aimJitterDeg: 2.5,
    aimLeadFactor: 0.76,
    burstLengthSec: 1.25,
    burstPauseSec: 0.38,
    sightRange: 110,
    fovHalfCos: Math.cos(66 * DEG2RAD),
    hearingRange: 98,
    squadCohesion: 0.9,
    sprintSpeed: 11.4,
    runSpeed: 8.6,
  },
};

const CHARACTER_OVERRIDES: Partial<Record<CharacterId, Partial<PersonalityProfile>>> = {
  xiyangyang: {
    aimJitterDeg: 2.3,
    sprintSpeed: 12.6,
    jumpProbability: 0.52,
  },
  xiaohuihui: {
    sprintSpeed: 12.4,
    strafeFrequency: 2.2,
    healHpThreshold: 60,
  },
  manyangyang: {
    midWeapons: ['bubble_freeze_gun', 'grassland_ar', 'radish_rpg'],
    gadgetWeapons: ['wind_shock_grenade', 'bubble_freeze_gun'],
    sprintSpeed: 10.2,
  },
  huitailang: {
    midWeapons: ['radish_rpg', 'wolf_minigun', 'grassland_ar'],
    closeWeapons: ['harvest_pan', 'wool_pump_shotgun'],
    aggression: 0.78,
  },
  hongtailang: {
    closeWeapons: ['harvest_pan', 'breeze_smg'],
    midWeapons: ['breeze_smg', 'wolf_minigun'],
  },
  nuanyangyang: {
    healHpThreshold: 70,
    preferredMaterial: 'stone',
    squadCohesion: 0.95,
  },
};

const RESOLVED_PROFILES = new Map<CharacterId, PersonalityProfile>();

export function getArchetypeProfile(archetype: AIArchetype): PersonalityProfile {
  return ARCHETYPE_PROFILES[archetype];
}

export function getCharacterProfile(characterId: CharacterId): PersonalityProfile {
  const cached = RESOLVED_PROFILES.get(characterId);
  if (cached) return cached;
  const desc = CHARACTER_BY_ID[characterId];
  const base = ARCHETYPE_PROFILES[desc.aiArchetype];
  const override = CHARACTER_OVERRIDES[characterId];
  const merged: PersonalityProfile = override ? { ...base, ...override } : base;
  RESOLVED_PROFILES.set(characterId, merged);
  return merged;
}

export function createStarterWeapons(characterId: CharacterId, isBattleRoyale: boolean): WeaponId[] {
  const profile = getCharacterProfile(characterId);
  if (isBattleRoyale) {
    // BR starts lean with melee + primary AR/SMG so bots still seek loot upgrades
    return ['harvest_pan', profile.midWeapons[0] ?? 'grassland_ar'];
  }
  const set = new Set<WeaponId>();
  set.add('harvest_pan');
  if (profile.closeWeapons[0]) set.add(profile.closeWeapons[0]);
  if (profile.midWeapons[0]) set.add(profile.midWeapons[0]);
  if (profile.longWeapons[0]) set.add(profile.longWeapons[0]);
  return [...set];
}

export function selectBestWeaponForDistance(brain: BotBrain, distance: number): WeaponId {
  const { profile, weapons } = brain;
  const has = (id: WeaponId): boolean => weapons.includes(id);

  // Berserker loves frying pan at point-blank range
  if (distance <= 3.6 && profile.archetype === 'berserker' && has('harvest_pan')) {
    return 'harvest_pan';
  }

  if (distance <= 15) {
    for (const w of profile.closeWeapons) {
      if (w === 'harvest_pan' && distance > 3.6) continue;
      if (has(w)) return w;
    }
  } else if (distance >= 52) {
    for (const w of profile.longWeapons) {
      if (has(w)) return w;
    }
  }

  for (const w of profile.midWeapons) {
    if (has(w)) return w;
  }

  for (const w of weapons) {
    if (w !== 'harvest_pan') return w;
  }
  return weapons[0] ?? 'grassland_ar';
}

export function getLootWeaponScore(profile: PersonalityProfile, weaponId: WeaponId): number {
  if (profile.midWeapons.includes(weaponId)) return 10;
  if (profile.closeWeapons.includes(weaponId)) return 9;
  if (profile.longWeapons.includes(weaponId)) return 9;
  if (profile.gadgetWeapons.includes(weaponId)) return 7;
  if (weaponId === 'grassland_ar' || weaponId === 'wool_pump_shotgun' || weaponId === 'breeze_smg') {
    return 6;
  }
  return 3;
}
