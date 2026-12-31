import type {
  AudioEventId,
  WeaponCategory,
  WeaponDef,
  WeaponId,
  WeaponRarity,
} from '@contracts/index';

export interface RaritySpec {
  rarity: WeaponRarity;
  labelZh: string;
  labelEn: string;
  damageMultiplier: number;
  buildingMultiplier: number;
  reloadScale: number;
  colorHex: string;
  colorInt: number;
  weight: number;
}

export const RARITY_ORDER: readonly WeaponRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
] as const;

export const RARITY_SPECS: Record<WeaponRarity, RaritySpec> = {
  common: {
    rarity: 'common',
    labelZh: '普通',
    labelEn: 'Common',
    damageMultiplier: 1.0,
    buildingMultiplier: 1.0,
    reloadScale: 1.0,
    colorHex: '#94a3b8',
    colorInt: 0x94a3b8,
    weight: 42,
  },
  uncommon: {
    rarity: 'uncommon',
    labelZh: '精良',
    labelEn: 'Uncommon',
    damageMultiplier: 1.08,
    buildingMultiplier: 1.06,
    reloadScale: 0.96,
    colorHex: '#22c55e',
    colorInt: 0x22c55e,
    weight: 28,
  },
  rare: {
    rarity: 'rare',
    labelZh: '稀有',
    labelEn: 'Rare',
    damageMultiplier: 1.16,
    buildingMultiplier: 1.14,
    reloadScale: 0.92,
    colorHex: '#38bdf8',
    colorInt: 0x38bdf8,
    weight: 18,
  },
  epic: {
    rarity: 'epic',
    labelZh: '史诗',
    labelEn: 'Epic',
    damageMultiplier: 1.24,
    buildingMultiplier: 1.22,
    reloadScale: 0.88,
    colorHex: '#a855f7',
    colorInt: 0xa855f7,
    weight: 9,
  },
  legendary: {
    rarity: 'legendary',
    labelZh: '传说',
    labelEn: 'Legendary',
    damageMultiplier: 1.32,
    buildingMultiplier: 1.3,
    reloadScale: 0.84,
    colorHex: '#facc15',
    colorInt: 0xfacc15,
    weight: 3,
  },
};

export interface WeaponMeta {
  audioId: AudioEventId;
  defaultReserveAmmo: number;
  maxReserveAmmo: number;
  defaultCharges?: number;
  maxCharges?: number;
  automatic?: boolean;
  recoilStrength: number;
  tracerColor: number;
  projectileGravity?: number;
  fuseSec?: number;
  bounces?: number;
  freezeDurationSec?: number;
  gravityDurationSec?: number;
  shockImpulse?: number;
  healHp?: number;
  healShield?: number;
  channelSec?: number;
  knockbackForce?: number;
  bloomPerShotDeg?: number;
  maxBloomDeg?: number;
  isQuickGadget?: boolean;
}

export const WEAPON_CATALOG: readonly WeaponDef[] = [
  {
    id: 'harvest_pan',
    nameZh: '灰太狼平底锅',
    nameEn: 'Wolffy Frying Pan',
    category: 'melee',
    rarity: 'rare',
    damage: 35,
    headshotMultiplier: 1.5,
    buildingDamage: 65,
    fireRatePerSec: 1.85,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0,
    adsSpreadDeg: 0,
    range: 3.4,
    meta: {
      audioId: 'weapon_pan_clang',
      defaultReserveAmmo: 0,
      maxReserveAmmo: 0,
      automatic: true,
      recoilStrength: 1.0,
      tracerColor: 0xfef08a,
      knockbackForce: 11.5,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'grassland_ar',
    nameZh: '草原突击步枪',
    nameEn: 'Grassland Assault Rifle',
    category: 'hitscan',
    rarity: 'uncommon',
    damage: 28,
    headshotMultiplier: 1.75,
    buildingDamage: 32,
    fireRatePerSec: 6.5,
    magSize: 30,
    reloadSec: 2.1,
    spreadDeg: 2.2,
    adsSpreadDeg: 0.45,
    range: 240,
    meta: {
      audioId: 'weapon_ar',
      defaultReserveAmmo: 120,
      maxReserveAmmo: 360,
      automatic: true,
      recoilStrength: 0.38,
      tracerColor: 0xfde047,
      bloomPerShotDeg: 0.38,
      maxBloomDeg: 4.5,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'wool_pump_shotgun',
    nameZh: '绵羊泵动霰弹枪',
    nameEn: 'Wool Pump Shotgun',
    category: 'hitscan',
    rarity: 'rare',
    damage: 14,
    pellets: 8,
    headshotMultiplier: 1.85,
    buildingDamage: 60,
    fireRatePerSec: 1.05,
    magSize: 6,
    reloadSec: 3.1,
    spreadDeg: 6.8,
    adsSpreadDeg: 4.6,
    range: 42,
    meta: {
      audioId: 'weapon_shotgun',
      defaultReserveAmmo: 24,
      maxReserveAmmo: 72,
      automatic: false,
      recoilStrength: 0.95,
      tracerColor: 0xfbbf24,
      knockbackForce: 4.5,
      bloomPerShotDeg: 0.8,
      maxBloomDeg: 2.5,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'breeze_smg',
    nameZh: '疾风冲锋枪',
    nameEn: 'Breeze SMG',
    category: 'hitscan',
    rarity: 'common',
    damage: 17,
    headshotMultiplier: 1.6,
    buildingDamage: 24,
    fireRatePerSec: 11.5,
    magSize: 32,
    reloadSec: 1.85,
    spreadDeg: 3.1,
    adsSpreadDeg: 1.35,
    range: 135,
    meta: {
      audioId: 'weapon_smg',
      defaultReserveAmmo: 160,
      maxReserveAmmo: 480,
      automatic: true,
      recoilStrength: 0.24,
      tracerColor: 0x38bdf8,
      bloomPerShotDeg: 0.28,
      maxBloomDeg: 5.0,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'bell_sniper',
    nameZh: '金铃狙击步枪',
    nameEn: 'Golden Bell Sniper',
    category: 'projectile',
    rarity: 'epic',
    damage: 96,
    headshotMultiplier: 2.5,
    buildingDamage: 115,
    fireRatePerSec: 0.72,
    magSize: 4,
    reloadSec: 2.75,
    spreadDeg: 1.6,
    adsSpreadDeg: 0.05,
    range: 420,
    projectileSpeed: 175,
    meta: {
      audioId: 'weapon_sniper',
      defaultReserveAmmo: 16,
      maxReserveAmmo: 48,
      automatic: false,
      recoilStrength: 1.1,
      tracerColor: 0xfacc15,
      projectileGravity: -9.8,
      knockbackForce: 5.0,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'radish_rpg',
    nameZh: '萝卜火箭炮',
    nameEn: 'Radish RPG',
    category: 'projectile',
    rarity: 'epic',
    damage: 110,
    headshotMultiplier: 1.0,
    buildingDamage: 280,
    fireRatePerSec: 0.45,
    magSize: 1,
    reloadSec: 2.6,
    spreadDeg: 0.5,
    adsSpreadDeg: 0.15,
    range: 240,
    projectileSpeed: 42,
    explosionRadius: 7.5,
    meta: {
      audioId: 'weapon_rpg',
      defaultReserveAmmo: 6,
      maxReserveAmmo: 16,
      automatic: false,
      recoilStrength: 1.25,
      tracerColor: 0xf97316,
      projectileGravity: -2.2,
      knockbackForce: 13.5,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'wolf_minigun',
    nameZh: '狼堡加特林',
    nameEn: 'Wolf Castle Minigun',
    category: 'hitscan',
    rarity: 'legendary',
    damage: 16,
    headshotMultiplier: 1.5,
    buildingDamage: 30,
    fireRatePerSec: 13.5,
    magSize: 80,
    reloadSec: 3.4,
    spreadDeg: 4.1,
    adsSpreadDeg: 2.2,
    range: 170,
    meta: {
      audioId: 'weapon_minigun',
      defaultReserveAmmo: 240,
      maxReserveAmmo: 600,
      automatic: true,
      recoilStrength: 0.22,
      tracerColor: 0xf87171,
      bloomPerShotDeg: 0.16,
      maxBloomDeg: 5.5,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'bubble_freeze_gun',
    nameZh: '慢羊羊泡泡冻结枪',
    nameEn: 'Slowy Cryo-Bubble Blaster',
    category: 'projectile',
    rarity: 'rare',
    damage: 26,
    headshotMultiplier: 1.4,
    buildingDamage: 20,
    fireRatePerSec: 2.4,
    magSize: 12,
    reloadSec: 2.2,
    spreadDeg: 1.4,
    adsSpreadDeg: 0.5,
    range: 120,
    projectileSpeed: 34,
    explosionRadius: 2.4,
    meta: {
      audioId: 'weapon_freeze',
      defaultReserveAmmo: 48,
      maxReserveAmmo: 144,
      automatic: true,
      recoilStrength: 0.42,
      tracerColor: 0x67e8f9,
      projectileGravity: -1.4,
      freezeDurationSec: 3.5,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'wind_shock_grenade',
    nameZh: '风铃震荡手雷',
    nameEn: 'Wind Chime Shock Grenade',
    category: 'gadget',
    rarity: 'rare',
    damage: 0,
    headshotMultiplier: 1.0,
    buildingDamage: 420,
    fireRatePerSec: 1.25,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0.6,
    adsSpreadDeg: 0.2,
    range: 75,
    projectileSpeed: 28,
    explosionRadius: 8.5,
    meta: {
      audioId: 'launch_pad',
      defaultReserveAmmo: 0,
      maxReserveAmmo: 0,
      defaultCharges: 4,
      maxCharges: 6,
      automatic: false,
      recoilStrength: 0.55,
      tracerColor: 0x38bdf8,
      projectileGravity: -20,
      fuseSec: 1.1,
      bounces: 2,
      shockImpulse: 18.5,
      isQuickGadget: true,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'gravity_bomb',
    nameZh: '重力反转炸弹',
    nameEn: 'Gravity Inversion Bomb',
    category: 'gadget',
    rarity: 'epic',
    damage: 15,
    headshotMultiplier: 1.0,
    buildingDamage: 80,
    fireRatePerSec: 0.9,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0.6,
    adsSpreadDeg: 0.2,
    range: 75,
    projectileSpeed: 25,
    explosionRadius: 9.5,
    meta: {
      audioId: 'explosion',
      defaultReserveAmmo: 0,
      maxReserveAmmo: 0,
      defaultCharges: 3,
      maxCharges: 4,
      automatic: false,
      recoilStrength: 0.6,
      tracerColor: 0xc084fc,
      projectileGravity: -18,
      fuseSec: 1.35,
      bounces: 1,
      gravityDurationSec: 5.0,
      isQuickGadget: true,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'grapple_launcher',
    nameZh: '草原抓钩枪',
    nameEn: 'Grassland Grapple Launcher',
    category: 'gadget',
    rarity: 'epic',
    damage: 10,
    headshotMultiplier: 1.0,
    buildingDamage: 15,
    fireRatePerSec: 1.2,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0.2,
    adsSpreadDeg: 0.1,
    range: 58,
    projectileSpeed: 120,
    meta: {
      audioId: 'launch_pad',
      defaultReserveAmmo: 0,
      maxReserveAmmo: 0,
      defaultCharges: 10,
      maxCharges: 15,
      automatic: false,
      recoilStrength: 0.5,
      tracerColor: 0xfde047,
      shockImpulse: 19.5,
      isQuickGadget: true,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'grass_medkit',
    nameZh: '青草急救包',
    nameEn: 'Grass Medkit',
    category: 'consumable',
    rarity: 'uncommon',
    damage: 0,
    headshotMultiplier: 1.0,
    buildingDamage: 0,
    fireRatePerSec: 0.5,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0,
    adsSpreadDeg: 0,
    range: 0,
    meta: {
      audioId: 'shield_drink',
      defaultReserveAmmo: 0,
      maxReserveAmmo: 0,
      defaultCharges: 2,
      maxCharges: 3,
      automatic: false,
      recoilStrength: 0.15,
      tracerColor: 0x4ade80,
      healHp: 75,
      channelSec: 2.6,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'clover_shield_potion',
    nameZh: '四叶草护盾药水',
    nameEn: 'Clover Shield Potion',
    category: 'consumable',
    rarity: 'rare',
    damage: 0,
    headshotMultiplier: 1.0,
    buildingDamage: 0,
    fireRatePerSec: 0.65,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0,
    adsSpreadDeg: 0,
    range: 0,
    meta: {
      audioId: 'shield_drink',
      defaultReserveAmmo: 0,
      maxReserveAmmo: 0,
      defaultCharges: 2,
      maxCharges: 4,
      automatic: false,
      recoilStrength: 0.15,
      tracerColor: 0x22d3ee,
      healShield: 50,
      channelSec: 1.5,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
  {
    id: 'grass_cake',
    nameZh: '青草蛋糕',
    nameEn: 'Grass Cake',
    category: 'consumable',
    rarity: 'uncommon',
    damage: 0,
    headshotMultiplier: 1.0,
    buildingDamage: 0,
    fireRatePerSec: 1.35,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0,
    adsSpreadDeg: 0,
    range: 0,
    meta: {
      audioId: 'shield_drink',
      defaultReserveAmmo: 0,
      maxReserveAmmo: 0,
      defaultCharges: 3,
      maxCharges: 6,
      automatic: false,
      recoilStrength: 0.2,
      tracerColor: 0x86efac,
      healHp: 25,
      healShield: 25,
      channelSec: 0,
    } satisfies WeaponMeta as Record<string, unknown>,
  },
] as const;

export const WEAPON_MAP = new Map<WeaponId, WeaponDef>(
  WEAPON_CATALOG.map((w) => [w.id, w]),
);

export const ALL_WEAPON_IDS: readonly WeaponId[] = WEAPON_CATALOG.map((w) => w.id);

export const FLOOR_LOOT_WEAPONS: readonly WeaponId[] = [
  'grassland_ar',
  'wool_pump_shotgun',
  'breeze_smg',
  'bubble_freeze_gun',
  'wind_shock_grenade',
  'grass_cake',
  'clover_shield_potion',
  'grass_medkit',
] as const;

export const CHEST_WEAPON_POOL: readonly WeaponId[] = [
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
] as const;

export const SUPPLY_WEAPON_POOL: readonly WeaponId[] = [
  'radish_rpg',
  'wolf_minigun',
  'bell_sniper',
  'gravity_bomb',
  'grapple_launcher',
  'bubble_freeze_gun',
] as const;

export const CONSUMABLE_LOOT_POOL: readonly WeaponId[] = [
  'grass_medkit',
  'clover_shield_potion',
  'grass_cake',
] as const;

export interface ScaledWeaponStats {
  def: WeaponDef;
  meta: WeaponMeta;
  rarity: WeaponRarity;
  raritySpec: RaritySpec;
  damage: number;
  headshotDamage: number;
  buildingDamage: number;
  reloadSec: number;
  pellets: number;
}

export function getWeaponDefById(id: WeaponId): WeaponDef {
  return WEAPON_MAP.get(id) ?? WEAPON_CATALOG[1]!;
}

export function getWeaponMeta(id: WeaponId): WeaponMeta {
  const def = getWeaponDefById(id);
  return def.meta as unknown as WeaponMeta;
}

export function getRaritySpec(rarity: WeaponRarity): RaritySpec {
  return RARITY_SPECS[rarity] ?? RARITY_SPECS.common;
}

export function getRarityRank(rarity: WeaponRarity): number {
  const idx = RARITY_ORDER.indexOf(rarity);
  return idx >= 0 ? idx : 0;
}

export function getScaledWeaponStats(
  id: WeaponId,
  rarity?: WeaponRarity,
): ScaledWeaponStats {
  const def = getWeaponDefById(id);
  const effectiveRarity = rarity ?? def.rarity;
  const raritySpec = getRaritySpec(effectiveRarity);
  const meta = getWeaponMeta(id);
  const damage =
    def.damage > 0 ? Math.round(def.damage * raritySpec.damageMultiplier * 10) / 10 : 0;
  const headshotDamage =
    damage > 0 ? Math.round(damage * def.headshotMultiplier * 10) / 10 : 0;
  const buildingDamage =
    def.buildingDamage > 0
      ? Math.round(def.buildingDamage * raritySpec.buildingMultiplier)
      : 0;
  const reloadSec =
    def.reloadSec > 0 ? Math.round(def.reloadSec * raritySpec.reloadScale * 100) / 100 : 0;

  return {
    def,
    meta,
    rarity: effectiveRarity,
    raritySpec,
    damage,
    headshotDamage,
    buildingDamage,
    reloadSec,
    pellets: def.pellets ?? 1,
  };
}

export function isCategory(id: WeaponId, category: WeaponCategory): boolean {
  return getWeaponDefById(id).category === category;
}

export function rollWeightedRarity(
  rand: () => number,
  minRarity: WeaponRarity = 'common',
): WeaponRarity {
  const minRank = getRarityRank(minRarity);
  const candidates = RARITY_ORDER.slice(minRank).map((r) => RARITY_SPECS[r]);
  const totalWeight = candidates.reduce((acc, c) => acc + c.weight, 0);
  let pick = rand() * totalWeight;
  for (const c of candidates) {
    pick -= c.weight;
    if (pick <= 0) return c.rarity;
  }
  return candidates[candidates.length - 1]!.rarity;
}
