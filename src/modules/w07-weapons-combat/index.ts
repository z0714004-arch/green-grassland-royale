import {
  type IGameModule,
  type IWeaponService,
  type IWorldContext,
  type WeaponDef,
  type WeaponId,
} from '@contracts/index';

const BASELINE_WEAPONS: readonly WeaponDef[] = [
  {
    id: 'harvest_pan',
    nameZh: '灰太狼平底锅',
    nameEn: 'Wolffy Frying Pan',
    category: 'melee',
    rarity: 'rare',
    damage: 35,
    headshotMultiplier: 1.5,
    buildingDamage: 65,
    fireRatePerSec: 1.8,
    magSize: 0,
    reloadSec: 0,
    spreadDeg: 0,
    adsSpreadDeg: 0,
    range: 3.4,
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
    spreadDeg: 2.4,
    adsSpreadDeg: 0.7,
    range: 240,
  },
  {
    id: 'wool_pump_shotgun',
    nameZh: '绵羊泵动霰弹枪',
    nameEn: 'Wool Pump Shotgun',
    category: 'hitscan',
    rarity: 'rare',
    damage: 14,
    pellets: 8,
    headshotMultiplier: 1.65,
    buildingDamage: 55,
    fireRatePerSec: 1.1,
    magSize: 6,
    reloadSec: 3.2,
    spreadDeg: 7.5,
    adsSpreadDeg: 5.0,
    range: 42,
  },
  {
    id: 'radish_rpg',
    nameZh: '萝卜火箭炮',
    nameEn: 'Radish RPG',
    category: 'projectile',
    rarity: 'epic',
    damage: 110,
    headshotMultiplier: 1.0,
    buildingDamage: 260,
    fireRatePerSec: 0.45,
    magSize: 1,
    reloadSec: 2.6,
    spreadDeg: 0.5,
    adsSpreadDeg: 0.2,
    range: 220,
    projectileSpeed: 42,
    explosionRadius: 7.5,
  },
];

const WEAPON_MAP = new Map<WeaponId, WeaponDef>(BASELINE_WEAPONS.map((w) => [w.id, w]));

/**
 * WINDOW 07 — Weapons, Ballistics, IP Gadgets & Combat Sandbox
 * Exclusive write zone: src/modules/w07-weapons-combat/**
 */
export function createW07WeaponsCombatModule(): IGameModule {
  const lastShotAt = new Map<string, number>();

  return {
    windowId: 'w07',
    name: 'Weapons & Combat',
    init(ctx: IWorldContext) {
      const service: IWeaponService = {
        getWeaponDef(id) {
          return WEAPON_MAP.get(id) ?? BASELINE_WEAPONS[1]!;
        },
        getAllWeaponDefs() {
          return BASELINE_WEAPONS;
        },
        giveWeapon(combatantId, weaponId) {
          const c = ctx.combatants.get(combatantId);
          if (!c) return false;
          c.activeWeaponId = weaponId;
          return true;
        },
        fireWeapon(combatantId, origin, direction) {
          const shooter = ctx.combatants.get(combatantId);
          if (!shooter || !shooter.alive) return false;
          const def = this.getWeaponDef(shooter.activeWeaponId);
          const now = ctx.elapsedTime;
          const cooldown = 1 / Math.max(0.1, def.fireRatePerSec);
          if (now - (lastShotAt.get(combatantId) ?? -999) < cooldown) {
            return false;
          }
          lastShotAt.set(combatantId, now);

          ctx.events.emit('weapon:fired', {
            shooterId: combatantId,
            weaponId: def.id,
            origin,
            direction,
          });
          ctx.events.emit('audio:play', {
            id: def.id === 'harvest_pan' ? 'weapon_pan_clang' : 'weapon_ar',
            position: origin,
          });

          const hit = ctx.collisions.raycast(origin, direction, def.range);
          if (hit && hit.collider.tag === 'building_player') {
            ctx.services.building?.damagePiece(hit.collider.id, def.buildingDamage);
          }
          return true;
        },
        spawnWorldLoot(_weaponId, _rarity, _position) {
          return `loot-${Date.now()}`;
        },
      };
      ctx.services.weapons = service;
    },
    update(_ctx: IWorldContext, _dt: number) {
      // W07 Codex agent will step projectiles, tracers, muzzle flashes, chests & loot pickups here.
    },
  };
}
