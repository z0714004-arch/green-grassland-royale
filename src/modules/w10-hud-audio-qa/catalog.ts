import type {
  BuildMaterial,
  BuildPieceKind,
  GameModeId,
  WeaponDef,
  WeaponId,
  WeaponRarity,
} from '@contracts/index';

export interface ModeOption {
  id: GameModeId;
  nameZh: string;
  nameEn: string;
  badge: string;
  description: string;
  accent: string;
}

export const GAME_MODES: readonly ModeOption[] = [
  {
    id: 'battle_royale',
    nameZh: '大逃杀',
    nameEn: 'Battle Royale',
    badge: 'BR',
    description: '空降青青草原，搜刮宝箱、自由搭板、躲避风暴，成为最后幸存者！',
    accent: '#38bdf8',
  },
  {
    id: 'tdm',
    nameZh: '羊狼团竞',
    nameEn: 'Sheep vs Wolf TDM',
    badge: 'TDM',
    description: '羊族 vs 狼族 阵营对抗，无限复活，率先达到目标淘汰数获胜！',
    accent: '#f97316',
  },
  {
    id: 'sandbox',
    nameZh: '无限自由沙盒',
    nameEn: 'Unlimited Sandbox',
    badge: 'CREATIVE',
    description: '按 B 打开创意工具箱：全角色/全武器/载具/AI战队/预制体/重力时间自由定制！',
    accent: '#a855f7',
  },
] as const;

export const RARITY_COLORS: Record<WeaponRarity, { border: string; bg: string; labelZh: string }> = {
  common: { border: '#94a3b8', bg: 'rgba(148, 163, 184, 0.22)', labelZh: '普通' },
  uncommon: { border: '#22c55e', bg: 'rgba(34, 197, 94, 0.22)', labelZh: '优良' },
  rare: { border: '#38bdf8', bg: 'rgba(56, 189, 248, 0.24)', labelZh: '稀有' },
  epic: { border: '#a855f7', bg: 'rgba(168, 85, 247, 0.26)', labelZh: '史诗' },
  legendary: { border: '#f59e0b', bg: 'rgba(245, 158, 11, 0.28)', labelZh: '传说' },
};

export interface WeaponCatalogItem {
  id: WeaponId;
  nameZh: string;
  nameEn: string;
  icon: string;
  defaultRarity: WeaponRarity;
  magSize: number;
  category: WeaponDef['category'];
}

export const WEAPON_CATALOG: readonly WeaponCatalogItem[] = [
  { id: 'harvest_pan', nameZh: '平底锅', nameEn: 'Frying Pan', icon: '🍳', defaultRarity: 'common', magSize: 0, category: 'melee' },
  { id: 'grassland_ar', nameZh: '草原突击枪', nameEn: 'Grassland AR', icon: '🔫', defaultRarity: 'rare', magSize: 30, category: 'hitscan' },
  { id: 'wool_pump_shotgun', nameZh: '羊毛霰弹枪', nameEn: 'Wool Pump', icon: '💥', defaultRarity: 'rare', magSize: 6, category: 'hitscan' },
  { id: 'breeze_smg', nameZh: '微风冲锋枪', nameEn: 'Breeze SMG', icon: '⚡', defaultRarity: 'uncommon', magSize: 32, category: 'hitscan' },
  { id: 'bell_sniper', nameZh: '铃铛狙击枪', nameEn: 'Bell Sniper', icon: '🎯', defaultRarity: 'epic', magSize: 5, category: 'projectile' },
  { id: 'radish_rpg', nameZh: '萝卜火箭筒', nameEn: 'Radish RPG', icon: '🚀', defaultRarity: 'legendary', magSize: 1, category: 'projectile' },
  { id: 'wolf_minigun', nameZh: '狼族加特林', nameEn: 'Wolf Minigun', icon: '🔥', defaultRarity: 'legendary', magSize: 90, category: 'hitscan' },
  { id: 'bubble_freeze_gun', nameZh: '泡泡冰冻枪', nameEn: 'Bubble Freeze', icon: '❄️', defaultRarity: 'epic', magSize: 12, category: 'projectile' },
  { id: 'wind_shock_grenade', nameZh: '震荡手雷', nameEn: 'Shock Grenade', icon: '🌪️', defaultRarity: 'rare', magSize: 3, category: 'gadget' },
  { id: 'gravity_bomb', nameZh: '重力炸弹', nameEn: 'Gravity Bomb', icon: '🪐', defaultRarity: 'epic', magSize: 2, category: 'gadget' },
  { id: 'grapple_launcher', nameZh: '抓钩发射器', nameEn: 'Grappler', icon: '🪝', defaultRarity: 'epic', magSize: 10, category: 'gadget' },
  { id: 'grass_medkit', nameZh: '青草医疗包', nameEn: 'Grass Medkit', icon: '🩹', defaultRarity: 'uncommon', magSize: 1, category: 'consumable' },
  { id: 'clover_shield_potion', nameZh: '护盾药水', nameEn: 'Shield Potion', icon: '🧪', defaultRarity: 'rare', magSize: 2, category: 'consumable' },
  { id: 'grass_cake', nameZh: '青草蛋糕', nameEn: 'Grass Cake', icon: '🍰', defaultRarity: 'uncommon', magSize: 3, category: 'consumable' },
] as const;

export const WEAPON_CATALOG_BY_ID: Record<WeaponId, WeaponCatalogItem> = Object.fromEntries(
  WEAPON_CATALOG.map((w) => [w.id, w]),
) as Record<WeaponId, WeaponCatalogItem>;

export const BUILD_PIECE_SLOTS: readonly {
  kind: BuildPieceKind;
  key: string;
  code: string;
  nameZh: string;
  icon: string;
}[] = [
  { kind: 'wall', key: 'Z', code: 'KeyZ', nameZh: '墙', icon: '🧱' },
  { kind: 'floor', key: 'X', code: 'KeyX', nameZh: '地板', icon: '⬜' },
  { kind: 'ramp', key: 'C', code: 'KeyC', nameZh: '斜坡', icon: '📐' },
  { kind: 'roof', key: 'V', code: 'KeyV', nameZh: '屋顶', icon: '⛺' },
] as const;

export const MATERIAL_META: Record<BuildMaterial, { nameZh: string; icon: string; color: string }> = {
  wood: { nameZh: '木材', icon: '🪵', color: '#d97706' },
  stone: { nameZh: '石料', icon: '🪨', color: '#94a3b8' },
  metal: { nameZh: '金属', icon: '⚙️', color: '#38bdf8' },
};

export const VEHICLE_OPTIONS: readonly {
  kind: 'sheep_buggy' | 'wolf_steam_car';
  nameZh: string;
  nameEn: string;
  icon: string;
  accent: string;
}[] = [
  { kind: 'sheep_buggy', nameZh: '羊村装甲越野车', nameEn: 'Sheep Buggy', icon: '🚙', accent: '#38bdf8' },
  { kind: 'wolf_steam_car', nameZh: '灰太狼蒸汽飞车', nameEn: 'Wolf Steam Car', icon: '🏎️', accent: '#ef4444' },
] as const;

export const PREFAB_OPTIONS: readonly {
  id: 'tower_1x1' | 'ramp_rush' | 'mini_fort';
  nameZh: string;
  desc: string;
  icon: string;
}[] = [
  { id: 'tower_1x1', nameZh: '1×1 堡垒', desc: '经典四面掩体+斜坡', icon: '🗼' },
  { id: 'ramp_rush', nameZh: '斜坡冲锋', desc: '加固双层推进坡道', icon: '⚡' },
  { id: 'mini_fort', nameZh: '羊村碉堡', desc: '大型防御工事阵地', icon: '🏰' },
] as const;

export const CONTROLS_CHEATSHEET: readonly { key: string; action: string }[] = [
  { key: 'WASD / Space', action: '移动 / 跳跃与滑翔' },
  { key: 'Shift / Ctrl', action: '冲刺 / 蹲伏滑铲' },
  { key: 'Left / Right', action: '开火采集 / 举镜瞄准' },
  { key: '1 - 6 / R / G', action: '武器栏 / 换弹 / 投掷物' },
  { key: 'Q / Z X C V', action: '建造模式 / 墙·地·坡·顶' },
  { key: 'T / F / R(建)', action: '切换材料 / 编辑 / 旋转' },
  { key: 'E / J / H', action: '交互载具 / 喷气 / 换肩' },
  { key: 'M / B / Tab', action: '大地图 / 沙盒工具 / 战绩' },
  { key: 'Esc / F3 / F4', action: '菜单 / 性能面板 / 拍照模式' },
] as const;

export function safeExitPointerLock(): void {
  try {
    if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  } catch {
    // Ignore in headless/jsdom environments
  }
}

export function formatClockTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function formatHourOfDay(hours: number): string {
  const wrapped = ((hours % 24) + 24) % 24;
  const hh = Math.floor(wrapped);
  const mm = Math.round((wrapped - hh) * 60);
  const finalH = mm === 60 ? (hh + 1) % 24 : hh;
  const finalM = mm === 60 ? 0 : mm;
  return `${finalH.toString().padStart(2, '0')}:${finalM.toString().padStart(2, '0')}`;
}

export function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
