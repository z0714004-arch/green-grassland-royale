import type { BiomeId, CharacterDescriptor, Vec3, WindowId } from './types';

/**
 * FROZEN WORLD ATLAS — Green Green Grassland (青青草原)
 * Coordinate convention: Y-up, 1 unit = 1 meter, world spans [-500, +500] on X and Z.
 * All 10 parallel windows rely on these exact coordinates to avoid any overlap.
 */
export const WORLD_SIZE = 1000;
export const WORLD_HALF = WORLD_SIZE / 2;
export const WATER_LEVEL = -1.5;
export const BUILD_GRID_SIZE = 4.0;
export const BUILD_GRID_HEIGHT = 3.6;

export type POIId =
  | 'goat_village'
  | 'wolf_castle'
  | 'central_meadow'
  | 'windmill_farm'
  | 'river_market'
  | 'mushroom_camp'
  | 'wolf_outpost'
  | 'cliff_observatory';

export interface POIZone {
  id: POIId;
  nameZh: string;
  nameEn: string;
  center: Vec3;
  flatRadius: number;
  blendRadius: number;
  targetElevation: number;
  biome: BiomeId;
  ownerWindow: WindowId;
  reservedBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

export const POI_ZONES: readonly POIZone[] = [
  {
    id: 'goat_village',
    nameZh: '羊村',
    nameEn: 'Goat Village',
    center: { x: -170, y: 8, z: -110 },
    flatRadius: 68,
    blendRadius: 102,
    targetElevation: 8,
    biome: 'village_plateau',
    ownerWindow: 'w02',
    reservedBounds: { minX: -260, maxX: -80, minZ: -200, maxZ: -20 },
  },
  {
    id: 'wolf_castle',
    nameZh: '狼堡',
    nameEn: 'Wolf Castle',
    center: { x: 210, y: 22, z: 165 },
    flatRadius: 56,
    blendRadius: 92,
    targetElevation: 22,
    biome: 'wolf_crag',
    ownerWindow: 'w03',
    reservedBounds: { minX: 130, maxX: 290, minZ: 85, maxZ: 245 },
  },
  {
    id: 'central_meadow',
    nameZh: '青青大草坪',
    nameEn: 'Central Meadow',
    center: { x: -45, y: 4, z: 35 },
    flatRadius: 30,
    blendRadius: 52,
    targetElevation: 4,
    biome: 'meadow',
    ownerWindow: 'w01',
    reservedBounds: { minX: -78, maxX: -12, minZ: 2, maxZ: 68 },
  },
  {
    id: 'river_market',
    nameZh: '河畔木桥集市',
    nameEn: 'River Bridge Market',
    center: { x: 30, y: 3, z: -15 },
    flatRadius: 28,
    blendRadius: 48,
    targetElevation: 3,
    biome: 'meadow',
    ownerWindow: 'w03',
    reservedBounds: { minX: -10, maxX: 70, minZ: -55, maxZ: 25 },
  },
  {
    id: 'windmill_farm',
    nameZh: '大风车农场',
    nameEn: 'Windmill Farm',
    center: { x: -230, y: 12, z: 175 },
    flatRadius: 42,
    blendRadius: 70,
    targetElevation: 12,
    biome: 'meadow',
    ownerWindow: 'w03',
    reservedBounds: { minX: -290, maxX: -170, minZ: 115, maxZ: 235 },
  },
  {
    id: 'mushroom_camp',
    nameZh: '蘑菇森林营地',
    nameEn: 'Mushroom Forest Camp',
    center: { x: 185, y: 10, z: -190 },
    flatRadius: 38,
    blendRadius: 66,
    targetElevation: 10,
    biome: 'forest',
    ownerWindow: 'w03',
    reservedBounds: { minX: 130, maxX: 240, minZ: -245, maxZ: -135 },
  },
  {
    id: 'wolf_outpost',
    nameZh: '狼族前哨站',
    nameEn: 'Wolf Outpost',
    center: { x: 50, y: 14, z: 260 },
    flatRadius: 32,
    blendRadius: 56,
    targetElevation: 14,
    biome: 'wolf_crag',
    ownerWindow: 'w03',
    reservedBounds: { minX: 5, maxX: 95, minZ: 215, maxZ: 305 },
  },
  {
    id: 'cliff_observatory',
    nameZh: '悬崖瞭望台',
    nameEn: 'Cliff Observatory',
    center: { x: -30, y: 30, z: -285 },
    flatRadius: 28,
    blendRadius: 58,
    targetElevation: 30,
    biome: 'cliff',
    ownerWindow: 'w03',
    reservedBounds: { minX: -75, maxX: 15, minZ: -330, maxZ: -240 },
  },
] as const;

export const POI_BY_ID: Record<POIId, POIZone> = Object.fromEntries(
  POI_ZONES.map((z) => [z.id, z]),
) as Record<POIId, POIZone>;

/** Iconic sub-sites inside Goat Village (owned by W02, elevation y=8) */
export const GOAT_VILLAGE_SITES = {
  mainGate: { x: -108, y: 8, z: -110 },
  centralPlaza: { x: -170, y: 8, z: -110 },
  slowyLab: { x: -170, y: 8, z: -158 },
  school: { x: -216, y: 8, z: -110 },
  weslieHouse: { x: -146, y: 8, z: -72 },
  tibbieHouse: { x: -186, y: 8, z: -70 },
  paddiHouse: { x: -206, y: 8, z: -146 },
  sparkyHouse: { x: -136, y: 8, z: -146 },
  jonieHouse: { x: -154, y: 8, z: -124 },
  warehouse: { x: -218, y: 8, z: -78 },
} as const;

/** Iconic sub-sites inside Wolf Castle (owned by W03, elevation y=22) */
export const WOLF_CASTLE_SITES = {
  drawbridge: { x: 162, y: 22, z: 146 },
  courtyard: { x: 188, y: 22, z: 156 },
  mainKeep: { x: 215, y: 22, z: 168 },
  wolfLabWing: { x: 238, y: 22, z: 142 },
  rooftopCannon: { x: 215, y: 40, z: 168 },
  secretTunnelExit: { x: 146, y: 9, z: 202 },
} as const;

/** Canonical character roster shared across W04, W05, W08, W09, W10 */
export const CHARACTER_ROSTER: readonly CharacterDescriptor[] = [
  {
    id: 'xiyangyang',
    nameZh: '喜羊羊',
    nameEn: 'Weslie',
    faction: 'sheep',
    signatureColor: '#38bdf8',
    accentColor: '#facc15',
    scale: 1.0,
    aiArchetype: 'skirmisher',
  },
  {
    id: 'meiyangyang',
    nameZh: '美羊羊',
    nameEn: 'Tibbie',
    faction: 'sheep',
    signatureColor: '#f472b6',
    accentColor: '#fbcfe8',
    scale: 0.96,
    aiArchetype: 'support',
  },
  {
    id: 'lanyangyang',
    nameZh: '懒羊羊',
    nameEn: 'Paddi',
    faction: 'sheep',
    signatureColor: '#facc15',
    accentColor: '#fef08a',
    scale: 0.94,
    aiArchetype: 'camper',
  },
  {
    id: 'feiyangyang',
    nameZh: '沸羊羊',
    nameEn: 'Sparky',
    faction: 'sheep',
    signatureColor: '#ea580c',
    accentColor: '#38bdf8',
    scale: 1.06,
    aiArchetype: 'rusher',
  },
  {
    id: 'nuanyangyang',
    nameZh: '暖羊羊',
    nameEn: 'Jonie',
    faction: 'sheep',
    signatureColor: '#fb7185',
    accentColor: '#fde68a',
    scale: 1.12,
    aiArchetype: 'support',
  },
  {
    id: 'manyangyang',
    nameZh: '慢羊羊',
    nameEn: 'Slowy',
    faction: 'sheep',
    signatureColor: '#84cc16',
    accentColor: '#d9f99d',
    scale: 0.95,
    aiArchetype: 'trapper',
  },
  {
    id: 'huitailang',
    nameZh: '灰太狼',
    nameEn: 'Wolffy',
    faction: 'wolf',
    signatureColor: '#64748b',
    accentColor: '#eab308',
    scale: 1.12,
    aiArchetype: 'trapper',
  },
  {
    id: 'hongtailang',
    nameZh: '红太狼',
    nameEn: 'Wolnie',
    faction: 'wolf',
    signatureColor: '#dc2626',
    accentColor: '#f59e0b',
    scale: 1.1,
    aiArchetype: 'berserker',
  },
  {
    id: 'xiaohuihui',
    nameZh: '小灰灰',
    nameEn: 'Wilie',
    faction: 'wolf',
    signatureColor: '#94a3b8',
    accentColor: '#38bdf8',
    scale: 0.82,
    aiArchetype: 'skirmisher',
  },
] as const;

export const CHARACTER_BY_ID = Object.fromEntries(
  CHARACTER_ROSTER.map((c) => [c.id, c]),
) as Record<CharacterDescriptor['id'], CharacterDescriptor>;
