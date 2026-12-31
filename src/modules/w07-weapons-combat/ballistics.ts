import * as THREE from 'three';
import {
  CHARACTER_BY_ID,
  sampleTerrainHeight,
  type BuildMaterial,
  type CombatantState,
  type IWorldContext,
  type Vec3,
  type WeaponId,
  type WeaponRarity,
} from '@contracts/index';
import { SeededRandom, getStylizedMaterial } from '@core/index';
import type { CombatVfxSystem } from './combatVfx';
import type { InventoryManager } from './inventoryManager';
import { getScaledWeaponStats } from './weaponCatalog';
import type { WeaponRigAttachmentManager } from './weaponModels';

export interface CombatantRayHit {
  combatant: CombatantState;
  distance: number;
  point: Vec3;
  normal: Vec3;
  isHeadshot: boolean;
}

export interface ActiveProjectile {
  id: string;
  shooterId: string;
  weaponId: WeaponId;
  rarity: WeaponRarity;
  position: Vec3;
  velocity: Vec3;
  gravity: number;
  damage: number;
  headshotMultiplier: number;
  buildingDamage: number;
  explosionRadius: number;
  knockbackForce: number;
  age: number;
  maxAge: number;
  bouncesLeft: number;
  freezeDurationSec: number;
  gravityDurationSec: number;
  shockImpulse: number;
  mesh: THREE.Object3D;
}

export interface ActiveGravityZone {
  id: string;
  sourceId: string;
  center: Vec3;
  radius: number;
  expiresAt: number;
}

function normalizeVec3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function rayIntersectSphere(
  origin: Vec3,
  dir: Vec3,
  center: Vec3,
  radius: number,
  maxDist: number,
): number | null {
  const ocX = origin.x - center.x;
  const ocY = origin.y - center.y;
  const ocZ = origin.z - center.z;
  const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  let t = -b - sqrtD;
  if (t < 0) t = -b + sqrtD;
  if (t < 0 || t > maxDist) return null;
  return t;
}

/**
 * Ray intersection against an upright vertical capsule from yMin to yMax at (cx, cz).
 */
function rayIntersectVerticalCapsule(
  origin: Vec3,
  dir: Vec3,
  cx: number,
  cz: number,
  yMin: number,
  yMax: number,
  radius: number,
  maxDist: number,
): number | null {
  let bestT: number | null = null;

  // 1. Infinite cylinder around (cx, cz) clipped to [yMin, yMax]
  const ox = origin.x - cx;
  const oz = origin.z - cz;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a > 1e-8) {
    const b = 2 * (ox * dir.x + oz * dir.z);
    const c = ox * ox + oz * oz - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sqrtD = Math.sqrt(disc);
      const t1 = (-b - sqrtD) / (2 * a);
      const t2 = (-b + sqrtD) / (2 * a);
      for (const t of [t1, t2]) {
        if (t >= 0 && t <= maxDist) {
          const hitY = origin.y + dir.y * t;
          if (hitY >= yMin && hitY <= yMax) {
            if (bestT === null || t < bestT) bestT = t;
          }
        }
      }
    }
  }

  // 2. Endcap spheres
  const tBot = rayIntersectSphere(origin, dir, { x: cx, y: yMin, z: cz }, radius, maxDist);
  if (tBot !== null && (bestT === null || tBot < bestT)) bestT = tBot;
  const tTop = rayIntersectSphere(origin, dir, { x: cx, y: yMax, z: cz }, radius, maxDist);
  if (tTop !== null && (bestT === null || tTop < bestT)) bestT = tTop;

  return bestT;
}

export function raycastCombatants(
  ctx: IWorldContext,
  origin: Vec3,
  direction: Vec3,
  maxDistance: number,
  shooterId: string,
): CombatantRayHit | null {
  const dir = normalizeVec3(direction);
  const shooter = ctx.combatants.get(shooterId);
  const mode = ctx.services.modes?.getSnapshot().mode;
  let best: CombatantRayHit | null = null;

  for (const target of ctx.combatants.values()) {
    if (!target.alive || target.id === shooterId) continue;
    // Block friendly fire only in Team Deathmatch
    if (mode === 'tdm' && shooter && shooter.faction === target.faction) continue;

    const scale = CHARACTER_BY_ID[target.characterId]?.scale ?? 1.0;
    const headCenter: Vec3 = {
      x: target.position.x,
      y: target.position.y + 1.68 * scale,
      z: target.position.z,
    };
    const headRadius = 0.42 * scale;
    const bodyRadius = 0.52 * scale;
    const bodyMinY = target.position.y + 0.42 * scale;
    const bodyMaxY = target.position.y + 1.32 * scale;

    const limit = best ? best.distance : maxDistance;
    const tHead = rayIntersectSphere(origin, dir, headCenter, headRadius, limit);
    const tBody = rayIntersectVerticalCapsule(
      origin,
      dir,
      target.position.x,
      target.position.z,
      bodyMinY,
      bodyMaxY,
      bodyRadius,
      limit,
    );

    let hitT: number | null = null;
    let isHeadshot = false;
    if (tHead !== null && (tBody === null || tHead <= tBody + 0.16)) {
      hitT = tHead;
      isHeadshot = true;
    } else if (tBody !== null) {
      hitT = tBody;
      isHeadshot = false;
    }

    if (hitT !== null) {
      const point: Vec3 = {
        x: origin.x + dir.x * hitT,
        y: origin.y + dir.y * hitT,
        z: origin.z + dir.z * hitT,
      };
      const normal = normalizeVec3({
        x: point.x - target.position.x,
        y: isHeadshot ? point.y - headCenter.y : 0.25,
        z: point.z - target.position.z,
      });
      best = {
        combatant: target,
        distance: hitT,
        point,
        normal,
        isHeadshot,
      };
    }
  }

  return best;
}

function applySpread(dir: Vec3, spreadDeg: number, rng: SeededRandom): Vec3 {
  if (spreadDeg <= 0.001) return normalizeVec3(dir);
  const rad = (spreadDeg * Math.PI) / 180;
  const rx = (rng.next() - 0.5) * 2 * rad;
  const ry = (rng.next() - 0.5) * 2 * rad;
  const rz = (rng.next() - 0.5) * 2 * rad;
  return normalizeVec3({
    x: dir.x + rx,
    y: dir.y + ry,
    z: dir.z + rz,
  });
}

function createProjectileMesh(weaponId: WeaponId): THREE.Object3D {
  const group = new THREE.Group();
  switch (weaponId) {
    case 'radish_rpg': {
      const carrotMat = getStylizedMaterial('w07-proj-carrot', {
        color: 0xf97316,
        emissive: 0xfb923c,
        emissiveIntensity: 0.75,
        roughness: 0.35,
      });
      const leafMat = getStylizedMaterial('w07-proj-leaf', {
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.3,
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 10), carrotMat);
      cone.rotation.x = Math.PI / 2;
      group.add(cone);

      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 6), leafMat);
      leaf.rotation.x = -Math.PI / 2;
      leaf.position.z = -0.4;
      group.add(leaf);
      break;
    }
    case 'bubble_freeze_gun': {
      const bubbleMat = getStylizedMaterial('w07-proj-bubble', {
        color: 0x67e8f9,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.8,
        roughness: 0.1,
        transparent: true,
        opacity: 0.72,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bubbleMat);
      group.add(sphere);
      break;
    }
    case 'wind_shock_grenade': {
      const shockMat = getStylizedMaterial('w07-proj-shock', {
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.85,
      });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), shockMat);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.035, 6, 12),
        getStylizedMaterial('w07-proj-shock-gold', { color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.5 }),
      );
      group.add(orb, ring);
      break;
    }
    case 'gravity_bomb': {
      const gravMat = getStylizedMaterial('w07-proj-grav', {
        color: 0x9333ea,
        emissive: 0xc084fc,
        emissiveIntensity: 0.9,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), gravMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 14), gravMat);
      ring.rotation.x = Math.PI / 3;
      group.add(core, ring);
      break;
    }
    case 'bell_sniper':
    default: {
      const dartMat = getStylizedMaterial('w07-proj-sniper', {
        color: 0xfacc15,
        emissive: 0xfde047,
        emissiveIntensity: 1.0,
      });
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 6), dartMat);
      bolt.rotation.x = Math.PI / 2;
      group.add(bolt);
      break;
    }
  }
  return group;
}

const _lookTarget = new THREE.Vector3();

export class BallisticsSystem {
  readonly projectileGroup = new THREE.Group();
  private readonly projectiles: ActiveProjectile[] = [];
  private readonly gravityZones: ActiveGravityZone[] = [];
  private readonly rng = new SeededRandom(70707);
  private nextProjectileId = 1;
  private nextGravityZoneId = 1;

  constructor(
    ctx: IWorldContext,
    private readonly inventory: InventoryManager,
    private readonly rigModels: WeaponRigAttachmentManager,
    private readonly vfx: CombatVfxSystem,
  ) {
    this.projectileGroup.name = 'w07-projectiles';
    ctx.scene.add(this.projectileGroup);
  }

  getActiveProjectiles(): readonly ActiveProjectile[] {
    return this.projectiles;
  }

  getActiveGravityZones(): readonly ActiveGravityZone[] {
    return this.gravityZones;
  }

  applyCombatDamage(
    ctx: IWorldContext,
    params: {
      sourceId: string;
      targetId: string;
      amount: number;
      weaponId: WeaponId;
      isHeadshot: boolean;
      hitPoint: Vec3;
      knockback?: Vec3;
    },
  ): boolean {
    const target = ctx.combatants.get(params.targetId);
    if (!target || !target.alive) return false;

    const amount = Math.max(0, Math.round(params.amount * 10) / 10);
    if (amount <= 0) return false;

    // Respect sandbox godMode for local player
    if (target.isPlayer && ctx.sandboxSettings.godMode) {
      this.vfx.spawnFloatingNumber(params.hitPoint, 'GOD', '#facc15', 0.9);
      return false;
    }

    const shieldBefore = target.shield;
    const shieldAbsorbed = Math.min(target.shield, amount);
    target.shield = Math.max(0, Math.round((target.shield - shieldAbsorbed) * 10) / 10);
    const hpDamage = Math.max(0, amount - shieldAbsorbed);
    target.hp = Math.max(0, Math.round((target.hp - hpDamage) * 10) / 10);

    if (params.knockback) {
      this.applyImpulseToCombatant(ctx, target, params.knockback);
    }

    ctx.services.characters?.getRig(target.id)?.triggerHitFlash();

    const colorCss = params.isHeadshot
      ? '#facc15'
      : shieldBefore > 0 && hpDamage === 0
        ? '#38bdf8'
        : '#ffffff';
    const label = params.isHeadshot ? `${Math.round(amount)}!` : `${Math.round(amount)}`;
    this.vfx.spawnFloatingNumber(params.hitPoint, label, colorCss, params.isHeadshot ? 1.35 : 1.0);

    ctx.events.emit('combat:damage', {
      sourceId: params.sourceId,
      targetId: params.targetId,
      amount,
      weaponId: params.weaponId,
      isHeadshot: params.isHeadshot,
      hitPoint: { ...params.hitPoint },
      knockback: params.knockback ? { ...params.knockback } : undefined,
    });

    ctx.events.emit('audio:play', {
      id: params.isHeadshot ? 'headshot' : 'hitmarker',
      position: { ...params.hitPoint },
    });

    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      target.animState = 'knocked';
      target.eliminatedBy = params.sourceId;

      const killer = ctx.combatants.get(params.sourceId);
      if (killer && killer.id !== target.id) {
        killer.kills += 1;
      }

      ctx.events.emit('combat:eliminated', {
        victimId: target.id,
        victimName: target.name,
        killerId: params.sourceId,
        killerName: killer?.name ?? params.sourceId,
        weaponId: params.weaponId,
        isHeadshot: params.isHeadshot,
      });

      ctx.events.emit('audio:play', {
        id: 'elimination',
        position: { ...params.hitPoint },
      });
    }

    return true;
  }

  applyImpulseToCombatant(ctx: IWorldContext, target: CombatantState, impulse: Vec3): void {
    if (target.isPlayer && ctx.services.player) {
      ctx.services.player.applyExternalImpulse(impulse);
    } else {
      target.velocity.x += impulse.x;
      target.velocity.y += impulse.y;
      target.velocity.z += impulse.z;
    }
  }

  fireWeapon(
    ctx: IWorldContext,
    combatantId: string,
    origin: Vec3,
    direction: Vec3,
  ): boolean {
    const shooter = ctx.combatants.get(combatantId);
    if (!shooter || !shooter.alive) return false;

    const inv = this.inventory.ensureInventory(shooter);
    const slot = this.inventory.getActiveSlot(shooter);
    const stats = getScaledWeaponStats(slot.weaponId, slot.rarity);
    const now = ctx.elapsedTime;

    // Gate while reloading
    if (inv.reload) return false;

    // Fire-rate cooldown
    const cooldown = 1 / Math.max(0.1, stats.def.fireRatePerSec);
    if (now - inv.lastShotAt < cooldown) return false;

    // Consumable handling
    if (stats.def.category === 'consumable') {
      const res = this.inventory.startConsumableChannel(ctx, shooter);
      if (!res.started) return false;
      inv.lastShotAt = now;
      if (res.instantResult) {
        this.emitConsumableVfx(ctx, res.instantResult.position, res.instantResult.healedHp, res.instantResult.healedShield);
      }
      return true;
    }

    // Cancel active consumable channel if firing a weapon
    inv.channel = null;

    // Ammo / charge checks
    const infiniteAmmo = ctx.sandboxSettings.infiniteAmmo;
    if (stats.def.magSize > 0) {
      if (slot.ammoInMag <= 0) {
        this.inventory.startReload(ctx, shooter);
        return false;
      }
      if (!infiniteAmmo) {
        slot.ammoInMag = Math.max(0, slot.ammoInMag - 1);
      }
    } else if (stats.meta.defaultCharges !== undefined) {
      const charges = slot.charges ?? 0;
      if (!infiniteAmmo && charges <= 0) {
        return false;
      }
      if (!infiniteAmmo) {
        slot.charges = Math.max(0, charges - 1);
      }
    }

    inv.lastShotAt = now;
    if (slot.weaponId === 'wolf_minigun') {
      inv.minigunSpin = Math.min(1, inv.minigunSpin + 0.35);
    }

    const normDir = normalizeVec3(direction);
    const muzzlePos = this.rigModels.getMuzzleWorldPosition(combatantId, origin);

    ctx.events.emit('weapon:fired', {
      shooterId: combatantId,
      weaponId: slot.weaponId,
      origin: { ...origin },
      direction: { ...normDir },
    });

    ctx.events.emit('audio:play', {
      id: stats.meta.audioId,
      position: { ...origin },
    });

    // Trigger rig kickback / swing
    this.rigModels.triggerRecoil(
      combatantId,
      stats.meta.recoilStrength,
      stats.def.category === 'melee',
    );

    if (shooter.isPlayer && stats.meta.recoilStrength >= 0.4) {
      ctx.events.emit('camera:shake', {
        intensity: stats.meta.recoilStrength * 0.22,
        durationSec: 0.14,
      });
    }

    // Dispatch by weapon category/id
    if (stats.def.category === 'melee') {
      this.fireMeleePan(ctx, shooter, stats, origin, normDir);
    } else if (slot.weaponId === 'grapple_launcher') {
      this.fireGrappleLauncher(ctx, shooter, stats, origin, muzzlePos, normDir);
    } else if (stats.def.category === 'hitscan') {
      this.fireHitscan(ctx, shooter, inv, stats, origin, muzzlePos, normDir);
    } else {
      // Projectile weapons & throwable gadgets
      this.spawnBallisticProjectile(shooter, stats, origin, muzzlePos, normDir);
    }

    // Clean up depleted single-use gadget slot
    if (!infiniteAmmo && stats.meta.defaultCharges !== undefined && (slot.charges ?? 0) <= 0) {
      inv.slots[inv.activeSlot] = null;
      const nextIdx = inv.slots.findIndex((s, i) => i > 0 && s !== null);
      inv.activeSlot = nextIdx >= 0 ? nextIdx : 0;
    }

    // Auto-start reload when magazine hits 0 (if reserve ammo or infiniteAmmo)
    if (stats.def.magSize > 0 && slot.ammoInMag === 0) {
      if (infiniteAmmo || slot.reserveAmmo > 0) {
        this.inventory.startReload(ctx, shooter);
      }
    }

    this.inventory.syncCombatant(shooter, inv, now);
    return true;
  }

  private fireMeleePan(
    ctx: IWorldContext,
    shooter: CombatantState,
    stats: ReturnType<typeof getScaledWeaponStats>,
    origin: Vec3,
    dir: Vec3,
  ): void {
    shooter.animState = 'harvest';
    const range = stats.def.range;
    const combatantHit = raycastCombatants(ctx, origin, dir, range, shooter.id);
    const worldHit = ctx.collisions.raycast(origin, dir, range);

    if (combatantHit && (!worldHit || combatantHit.distance <= worldHit.distance)) {
      const kbForce = stats.meta.knockbackForce ?? 11.5;
      const knockback: Vec3 = {
        x: dir.x * kbForce,
        y: 6.8,
        z: dir.z * kbForce,
      };
      const dmg = combatantHit.isHeadshot ? stats.headshotDamage : stats.damage;
      this.applyCombatDamage(ctx, {
        sourceId: shooter.id,
        targetId: combatantHit.combatant.id,
        amount: dmg,
        weaponId: stats.def.id,
        isHeadshot: combatantHit.isHeadshot,
        hitPoint: combatantHit.point,
        knockback,
      });
      this.vfx.spawnImpactSparks(combatantHit.point, combatantHit.normal, 0xfef08a, 10, 8.5);
      this.vfx.spawnFloatingNumber(
        { x: combatantHit.point.x, y: combatantHit.point.y + 0.5, z: combatantHit.point.z },
        'CLANG!',
        '#fb923c',
        1.15,
      );
      return;
    }

    if (worldHit) {
      this.damageWorldCollider(ctx, shooter, worldHit.collider.id, worldHit.collider.tag, worldHit.collider.material, stats.buildingDamage, worldHit.point, true);
      this.vfx.spawnImpactSparks(worldHit.point, worldHit.normal, 0xfbbf24, 8, 6.5);
    }
  }

  private fireGrappleLauncher(
    ctx: IWorldContext,
    shooter: CombatantState,
    stats: ReturnType<typeof getScaledWeaponStats>,
    origin: Vec3,
    muzzlePos: Vec3,
    dir: Vec3,
  ): void {
    const worldHit = ctx.collisions.raycast(origin, dir, stats.def.range);
    const combatantHit = raycastCombatants(ctx, origin, dir, stats.def.range, shooter.id);

    let anchorPoint: Vec3 | null = null;
    if (combatantHit && (!worldHit || combatantHit.distance <= worldHit.distance)) {
      anchorPoint = combatantHit.point;
      this.applyCombatDamage(ctx, {
        sourceId: shooter.id,
        targetId: combatantHit.combatant.id,
        amount: stats.damage,
        weaponId: stats.def.id,
        isHeadshot: false,
        hitPoint: combatantHit.point,
      });
    } else if (worldHit) {
      anchorPoint = worldHit.point;
    } else {
      // Check terrain intersection along ray
      for (let dist = 4; dist <= stats.def.range; dist += 2) {
        const px = origin.x + dir.x * dist;
        const py = origin.y + dir.y * dist;
        const pz = origin.z + dir.z * dist;
        if (py <= sampleTerrainHeight(px, pz) + 0.25) {
          anchorPoint = { x: px, y: sampleTerrainHeight(px, pz), z: pz };
          break;
        }
      }
    }

    const endPos = anchorPoint ?? {
      x: origin.x + dir.x * stats.def.range,
      y: origin.y + dir.y * stats.def.range,
      z: origin.z + dir.z * stats.def.range,
    };

    this.vfx.spawnGrappleLine(muzzlePos, endPos);
    this.vfx.spawnMuzzleFlash(muzzlePos, stats.meta.tracerColor, 0.85);

    if (anchorPoint) {
      const pullDir = normalizeVec3({
        x: anchorPoint.x - shooter.position.x,
        y: anchorPoint.y - shooter.position.y + 2.2,
        z: anchorPoint.z - shooter.position.z,
      });
      const strength = stats.meta.shockImpulse ?? 19.5;
      const impulse: Vec3 = {
        x: pullDir.x * strength,
        y: Math.max(9.5, pullDir.y * strength),
        z: pullDir.z * strength,
      };
      this.applyImpulseToCombatant(ctx, shooter, impulse);
      ctx.events.emit('launch:triggered', { combatantId: shooter.id, impulse });
      this.vfx.spawnImpactSparks(anchorPoint, { x: 0, y: 1, z: 0 }, 0xfde047, 8, 7);
    }
  }

  private fireHitscan(
    ctx: IWorldContext,
    shooter: CombatantState,
    inv: ReturnType<InventoryManager['ensureInventory']>,
    stats: ReturnType<typeof getScaledWeaponStats>,
    origin: Vec3,
    muzzlePos: Vec3,
    dir: Vec3,
  ): void {
    shooter.animState = 'shoot';
    this.vfx.spawnMuzzleFlash(muzzlePos, stats.meta.tracerColor, stats.pellets > 1 ? 1.35 : 0.95);

    const baseSpread = shooter.isAiming ? stats.def.adsSpreadDeg : stats.def.spreadDeg;
    const totalSpread = baseSpread + inv.bloomDeg;
    const pellets = stats.pellets;

    for (let p = 0; p < pellets; p++) {
      // First-shot accuracy for single-bullet rifles when bloom is 0
      const pelletSpread =
        pellets === 1 && inv.bloomDeg < 0.05 && shooter.isAiming
          ? stats.def.adsSpreadDeg * 0.25
          : totalSpread;
      const rayDir = applySpread(dir, pelletSpread, this.rng);

      const worldHit = ctx.collisions.raycast(origin, rayDir, stats.def.range);
      const maxCombatantDist = worldHit ? worldHit.distance : stats.def.range;
      const combatantHit = raycastCombatants(ctx, origin, rayDir, maxCombatantDist, shooter.id);

      if (combatantHit) {
        // Check timed Harvest Pan bullet deflect!
        if (this.inventory.isPanDeflecting(combatantHit.combatant.id, ctx.elapsedTime)) {
          this.handlePanDeflect(ctx, combatantHit.combatant, shooter, combatantHit.point, stats.damage, stats.def.id);
          this.vfx.spawnTracer(muzzlePos, combatantHit.point, stats.meta.tracerColor, 0.14);
          continue;
        }

        const dmg = combatantHit.isHeadshot ? stats.headshotDamage : stats.damage;
        const kb = stats.meta.knockbackForce
          ? {
              x: rayDir.x * stats.meta.knockbackForce,
              y: 1.5,
              z: rayDir.z * stats.meta.knockbackForce,
            }
          : undefined;

        this.applyCombatDamage(ctx, {
          sourceId: shooter.id,
          targetId: combatantHit.combatant.id,
          amount: dmg,
          weaponId: stats.def.id,
          isHeadshot: combatantHit.isHeadshot,
          hitPoint: combatantHit.point,
          knockback: kb,
        });
        this.vfx.spawnTracer(muzzlePos, combatantHit.point, stats.meta.tracerColor, 0.11);
        this.vfx.spawnImpactSparks(
          combatantHit.point,
          combatantHit.normal,
          combatantHit.isHeadshot ? 0xfacc15 : 0xfef08a,
          combatantHit.isHeadshot ? 8 : 4,
          6.0,
        );
      } else if (worldHit) {
        this.damageWorldCollider(
          ctx,
          shooter,
          worldHit.collider.id,
          worldHit.collider.tag,
          worldHit.collider.material,
          stats.buildingDamage / Math.max(1, pellets),
          worldHit.point,
          false,
        );
        this.vfx.spawnTracer(muzzlePos, worldHit.point, stats.meta.tracerColor, 0.11);
        this.vfx.spawnImpactSparks(worldHit.point, worldHit.normal, 0xe2e8f0, 4, 5.5);
      } else {
        const endPt: Vec3 = {
          x: origin.x + rayDir.x * Math.min(stats.def.range, 160),
          y: origin.y + rayDir.y * Math.min(stats.def.range, 160),
          z: origin.z + rayDir.z * Math.min(stats.def.range, 160),
        };
        this.vfx.spawnTracer(muzzlePos, endPt, stats.meta.tracerColor, 0.1);
      }
    }

    const bloomGain = stats.meta.bloomPerShotDeg ?? 0.25;
    const maxBloom = stats.meta.maxBloomDeg ?? 4.5;
    inv.bloomDeg = Math.min(maxBloom, inv.bloomDeg + bloomGain);
  }

  private handlePanDeflect(
    ctx: IWorldContext,
    defender: CombatantState,
    attacker: CombatantState,
    deflectPoint: Vec3,
    reflectedDamage: number,
    weaponId: WeaponId,
  ): void {
    ctx.events.emit('audio:play', {
      id: 'weapon_pan_clang',
      position: { ...deflectPoint },
      pitch: 1.4,
    });
    this.vfx.spawnImpactSparks(deflectPoint, { x: 0, y: 1, z: 0 }, 0x38bdf8, 12, 9.5);
    this.vfx.spawnFloatingNumber(deflectPoint, 'DEFLECT! CLANG!', '#38bdf8', 1.25);

    if (attacker.alive && attacker.id !== defender.id) {
      const targetPt: Vec3 = {
        x: attacker.position.x,
        y: attacker.position.y + 1.25,
        z: attacker.position.z,
      };
      this.vfx.spawnTracer(deflectPoint, targetPt, 0x38bdf8, 0.18);
      this.applyCombatDamage(ctx, {
        sourceId: defender.id,
        targetId: attacker.id,
        amount: Math.max(15, reflectedDamage),
        weaponId,
        isHeadshot: false,
        hitPoint: targetPt,
      });
    }
  }

  private spawnBallisticProjectile(
    shooter: CombatantState,
    stats: ReturnType<typeof getScaledWeaponStats>,
    origin: Vec3,
    muzzlePos: Vec3,
    dir: Vec3,
  ): void {
    shooter.animState = 'shoot';
    this.vfx.spawnMuzzleFlash(muzzlePos, stats.meta.tracerColor, 1.2);

    const speed = stats.def.projectileSpeed ?? 42;
    const mesh = createProjectileMesh(stats.def.id);
    const startPos: Vec3 = {
      x: origin.x + dir.x * 0.65,
      y: origin.y + dir.y * 0.65,
      z: origin.z + dir.z * 0.65,
    };
    mesh.position.set(startPos.x, startPos.y, startPos.z);
    _lookTarget.set(startPos.x + dir.x, startPos.y + dir.y, startPos.z + dir.z);
    mesh.lookAt(_lookTarget);
    this.projectileGroup.add(mesh);

    const maxAge = stats.meta.fuseSec ?? Math.max(3.5, stats.def.range / Math.max(1, speed));

    this.projectiles.push({
      id: `proj-${this.nextProjectileId++}`,
      shooterId: shooter.id,
      weaponId: stats.def.id,
      rarity: stats.rarity,
      position: startPos,
      velocity: { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed },
      gravity: stats.meta.projectileGravity ?? -9.8,
      damage: stats.damage,
      headshotMultiplier: stats.def.headshotMultiplier,
      buildingDamage: stats.buildingDamage,
      explosionRadius: stats.def.explosionRadius ?? 0,
      knockbackForce: stats.meta.knockbackForce ?? 0,
      age: 0,
      maxAge,
      bouncesLeft: stats.meta.bounces ?? 0,
      freezeDurationSec: stats.meta.freezeDurationSec ?? 0,
      gravityDurationSec: stats.meta.gravityDurationSec ?? 0,
      shockImpulse: stats.meta.shockImpulse ?? 0,
      mesh,
    });
  }

  private damageWorldCollider(
    ctx: IWorldContext,
    shooter: CombatantState | undefined,
    colliderId: string,
    tag: string,
    material: BuildMaterial | undefined,
    amount: number,
    hitPoint: Vec3,
    grantHarvest: boolean,
  ): void {
    const dmg = Math.max(1, Math.round(amount));
    if (tag === 'building_player') {
      ctx.services.building?.damagePiece(colliderId, dmg);
      if (grantHarvest && shooter) {
        const mat: BuildMaterial = material ?? 'wood';
        const gain = 12;
        shooter.materials[mat] = Math.min(999, shooter.materials[mat] + gain);
        ctx.events.emit('harvest:gained', {
          combatantId: shooter.id,
          material: mat,
          amount: gain,
          hitPoint: { ...hitPoint },
        });
      }
    } else if (tag === 'destructible_prop') {
      ctx.collisions.damageCollider(colliderId, dmg);
      if (grantHarvest && shooter) {
        const mat: BuildMaterial = material ?? 'wood';
        const gain = 15;
        shooter.materials[mat] = Math.min(999, shooter.materials[mat] + gain);
        ctx.events.emit('harvest:gained', {
          combatantId: shooter.id,
          material: mat,
          amount: gain,
          hitPoint: { ...hitPoint },
        });
      }
    }
  }

  private detonateProjectile(
    ctx: IWorldContext,
    proj: ActiveProjectile,
    center: Vec3,
    directHit?: CombatantRayHit,
  ): void {
    const radius = proj.explosionRadius;
    const isShock = proj.weaponId === 'wind_shock_grenade';
    const isGravity = proj.weaponId === 'gravity_bomb';
    const isFreeze = proj.weaponId === 'bubble_freeze_gun';

    // 1. Direct non-explosive ballistic hit (bell_sniper)
    if (radius <= 0) {
      if (directHit) {
        const dmg = directHit.isHeadshot
          ? Math.round(proj.damage * proj.headshotMultiplier * 10) / 10
          : proj.damage;
        const velNorm = normalizeVec3(proj.velocity);
        this.applyCombatDamage(ctx, {
          sourceId: proj.shooterId,
          targetId: directHit.combatant.id,
          amount: dmg,
          weaponId: proj.weaponId,
          isHeadshot: directHit.isHeadshot,
          hitPoint: center,
          knockback:
            proj.knockbackForce > 0
              ? {
                  x: velNorm.x * proj.knockbackForce,
                  y: 2.2,
                  z: velNorm.z * proj.knockbackForce,
                }
              : undefined,
        });
      }
      this.vfx.spawnImpactSparks(center, { x: 0, y: 1, z: 0 }, 0xfacc15, 8, 7.5);
      return;
    }

    // 2. Explosion / AoE VFX & events
    const visualKind = isShock ? 'shock' : isGravity ? 'gravity' : isFreeze ? 'freeze' : 'rpg';
    this.vfx.spawnExplosion(center, radius, visualKind);

    if (!isFreeze) {
      ctx.events.emit('combat:explosion', {
        sourceId: proj.shooterId,
        center: { ...center },
        radius,
        damage: proj.damage,
        buildingDamage: proj.buildingDamage,
      });
      ctx.events.emit('audio:play', {
        id: isShock ? 'launch_pad' : 'explosion',
        position: { ...center },
      });
      ctx.events.emit('camera:shake', {
        intensity: isShock ? 0.35 : 0.65,
        durationSec: 0.28,
      });
    } else {
      ctx.events.emit('audio:play', {
        id: 'weapon_freeze',
        position: { ...center },
        pitch: 1.3,
      });
    }

    // 3. Damage nearby player builds & destructible props
    if (proj.buildingDamage > 0) {
      const aabb = {
        minX: center.x - radius,
        maxX: center.x + radius,
        minY: center.y - radius,
        maxY: center.y + radius,
        minZ: center.z - radius,
        maxZ: center.z + radius,
      };
      const nearby = ctx.collisions.queryAABB(aabb);
      for (const col of nearby) {
        const cx = (col.aabb.minX + col.aabb.maxX) * 0.5;
        const cy = (col.aabb.minY + col.aabb.maxY) * 0.5;
        const cz = (col.aabb.minZ + col.aabb.maxZ) * 0.5;
        const dist = Math.hypot(cx - center.x, cy - center.y, cz - center.z);
        if (dist > radius + 2.5) continue;
        if (col.tag === 'building_player') {
          ctx.services.building?.damagePiece(col.id, proj.buildingDamage);
        } else if (col.tag === 'destructible_prop') {
          ctx.collisions.damageCollider(col.id, proj.buildingDamage);
        }
      }
    }

    // 4. Spawn 5s Gravity Inversion Vortex Dome
    if (isGravity && proj.gravityDurationSec > 0) {
      const zoneId = `grav-${this.nextGravityZoneId++}`;
      const expiresAt = ctx.elapsedTime + proj.gravityDurationSec;
      this.gravityZones.push({
        id: zoneId,
        sourceId: proj.shooterId,
        center: { ...center },
        radius,
        expiresAt,
      });
      this.vfx.addGravityZone(zoneId, center, radius, expiresAt, proj.gravityDurationSec);
    }

    // 5. Affect all combatants within blast radius
    for (const target of ctx.combatants.values()) {
      if (!target.alive) continue;
      const tCenterY = target.position.y + 1.0;
      const dx = target.position.x - center.x;
      const dy = tCenterY - center.y;
      const dz = target.position.z - center.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > radius) continue;

      const falloff = Math.max(0.35, 1 - dist / (radius * 1.15));
      const outDir = dist > 0.05 ? { x: dx / dist, y: Math.max(0.35, dy / dist), z: dz / dist } : { x: 0, y: 1, z: 0 };

      // Wind Shock Grenade: massive Fortnite skyward impulse with ZERO damage!
      if (isShock) {
        const impulseMag = proj.shockImpulse * falloff;
        const impulse: Vec3 = {
          x: outDir.x * impulseMag * 0.9,
          y: Math.max(11.5, impulseMag * 1.05),
          z: outDir.z * impulseMag * 0.9,
        };
        this.applyImpulseToCombatant(ctx, target, impulse);
        ctx.events.emit('launch:triggered', { combatantId: target.id, impulse });
        continue;
      }

      // Freeze bubble encases targets in ice (skip self-freeze on point blank splash)
      if (isFreeze && target.id !== proj.shooterId) {
        const targetInv = this.inventory.ensureInventory(target);
        targetInv.frozenUntil = Math.max(
          targetInv.frozenUntil,
          ctx.elapsedTime + proj.freezeDurationSec,
        );
        this.inventory.syncCombatant(target, targetInv, ctx.elapsedTime);
        this.vfx.syncFreezeShell(target.id, target.position, true);
        this.vfx.spawnFloatingNumber(
          { x: target.position.x, y: target.position.y + 2.1, z: target.position.z },
          'FROZEN!',
          '#67e8f9',
          1.15,
        );
      }

      // Gravity bomb doesn't hurt self
      if (isGravity && target.id === proj.shooterId) continue;

      // Apply radial explosion damage
      if (proj.damage > 0) {
        const isDirect = directHit?.combatant.id === target.id;
        const isHead = isDirect && Boolean(directHit?.isHeadshot);
        const dmg = isDirect
          ? proj.damage * (isHead ? proj.headshotMultiplier : 1)
          : proj.damage * falloff;
        const kbMag = proj.knockbackForce * falloff;
        const knockback: Vec3 | undefined =
          kbMag > 0
            ? {
                x: outDir.x * kbMag,
                y: Math.max(5.5, kbMag * 0.65),
                z: outDir.z * kbMag,
              }
            : undefined;

        this.applyCombatDamage(ctx, {
          sourceId: proj.shooterId,
          targetId: target.id,
          amount: dmg,
          weaponId: proj.weaponId,
          isHeadshot: isHead,
          hitPoint: { x: target.position.x, y: tCenterY, z: target.position.z },
          knockback,
        });
      }
    }
  }

  emitConsumableVfx(ctx: IWorldContext, pos: Vec3, healedHp: number, healedShield: number): void {
    const color = healedShield > 0 && healedHp === 0 ? 0x22d3ee : 0x4ade80;
    this.vfx.spawnImpactSparks(
      { x: pos.x, y: pos.y + 1.1, z: pos.z },
      { x: 0, y: 1, z: 0 },
      color,
      12,
      5.5,
    );
    if (healedHp > 0) {
      this.vfx.spawnFloatingNumber(
        { x: pos.x, y: pos.y + 2.0, z: pos.z },
        `+${Math.round(healedHp)} HP`,
        '#4ade80',
        1.15,
      );
    }
    if (healedShield > 0) {
      this.vfx.spawnFloatingNumber(
        { x: pos.x, y: pos.y + 2.35, z: pos.z },
        `+${Math.round(healedShield)} SHIELD`,
        '#22d3ee',
        1.15,
      );
    }
    ctx.events.emit('audio:play', { id: 'shield_drink', position: { ...pos }, volume: 0.85 });
  }

  update(ctx: IWorldContext, dt: number): void {
    // 1. Step active ballistic projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      p.age += dt;

      // Apply gravity
      p.velocity.y += p.gravity * dt;

      const stepDx = p.velocity.x * dt;
      const stepDy = p.velocity.y * dt;
      const stepDz = p.velocity.z * dt;
      const stepDist = Math.hypot(stepDx, stepDy, stepDz);
      const stepDir =
        stepDist > 1e-6
          ? { x: stepDx / stepDist, y: stepDy / stepDist, z: stepDz / stepDist }
          : { x: 0, y: -1, z: 0 };

      let shouldDetonate = p.age >= p.maxAge;
      let detonatePoint: Vec3 = {
        x: p.position.x + stepDx,
        y: p.position.y + stepDy,
        z: p.position.z + stepDz,
      };
      let directCombatantHit: CombatantRayHit | undefined;

      if (!shouldDetonate && stepDist > 1e-5) {
        const worldHit = ctx.collisions.raycast(p.position, stepDir, stepDist);
        const combatantHit = raycastCombatants(
          ctx,
          p.position,
          stepDir,
          worldHit ? worldHit.distance : stepDist,
          p.shooterId,
        );

        if (combatantHit) {
          // Check pan deflect on projectiles too!
          if (this.inventory.isPanDeflecting(combatantHit.combatant.id, ctx.elapsedTime)) {
            p.shooterId = combatantHit.combatant.id;
            p.velocity.x = -p.velocity.x;
            p.velocity.y = Math.abs(p.velocity.y) + 2.5;
            p.velocity.z = -p.velocity.z;
            p.position = { ...combatantHit.point };
            this.vfx.spawnImpactSparks(combatantHit.point, { x: 0, y: 1, z: 0 }, 0x38bdf8, 10, 9);
            this.vfx.spawnFloatingNumber(combatantHit.point, 'CLANG REFLECT!', '#38bdf8', 1.25);
            ctx.events.emit('audio:play', { id: 'weapon_pan_clang', position: { ...combatantHit.point }, pitch: 1.4 });
            continue;
          }
          directCombatantHit = combatantHit;
          detonatePoint = combatantHit.point;
          shouldDetonate = true;
        } else if (worldHit) {
          if (p.bouncesLeft > 0) {
            p.bouncesLeft -= 1;
            const dot =
              p.velocity.x * worldHit.normal.x +
              p.velocity.y * worldHit.normal.y +
              p.velocity.z * worldHit.normal.z;
            p.velocity.x = (p.velocity.x - 2 * dot * worldHit.normal.x) * 0.55;
            p.velocity.y = (p.velocity.y - 2 * dot * worldHit.normal.y) * 0.55;
            p.velocity.z = (p.velocity.z - 2 * dot * worldHit.normal.z) * 0.55;
            detonatePoint = {
              x: worldHit.point.x + worldHit.normal.x * 0.15,
              y: worldHit.point.y + worldHit.normal.y * 0.15,
              z: worldHit.point.z + worldHit.normal.z * 0.15,
            };
            this.vfx.spawnImpactSparks(worldHit.point, worldHit.normal, 0x7dd3fc, 4, 4);
          } else {
            detonatePoint = worldHit.point;
            shouldDetonate = true;
            if (p.explosionRadius <= 0) {
              this.damageWorldCollider(
                ctx,
                ctx.combatants.get(p.shooterId),
                worldHit.collider.id,
                worldHit.collider.tag,
                worldHit.collider.material,
                p.buildingDamage,
                worldHit.point,
                false,
              );
            }
          }
        } else {
          const groundY = sampleTerrainHeight(detonatePoint.x, detonatePoint.z);
          if (detonatePoint.y <= groundY + 0.15) {
            detonatePoint.y = groundY + 0.15;
            if (p.bouncesLeft > 0) {
              p.bouncesLeft -= 1;
              p.velocity.y = Math.abs(p.velocity.y) * 0.52;
              p.velocity.x *= 0.72;
              p.velocity.z *= 0.72;
              this.vfx.spawnImpactSparks(detonatePoint, { x: 0, y: 1, z: 0 }, 0x7dd3fc, 4, 4);
            } else {
              shouldDetonate = true;
            }
          }
        }
      }

      if (shouldDetonate) {
        this.detonateProjectile(ctx, p, detonatePoint, directCombatantHit);
        this.removeProjectileAt(i);
        continue;
      }

      p.position = detonatePoint;
      p.mesh.position.set(p.position.x, p.position.y, p.position.z);
      _lookTarget.set(
        p.position.x + p.velocity.x,
        p.position.y + p.velocity.y,
        p.position.z + p.velocity.z,
      );
      p.mesh.lookAt(_lookTarget);
      if (p.weaponId === 'radish_rpg') {
        p.mesh.rotation.z += dt * 14;
        // Subtle carrot rocket smoke puff trail
        if (Math.floor(p.age * 35) !== Math.floor((p.age - dt) * 35)) {
          this.vfx.spawnImpactSparks(p.position, { x: 0, y: 0.4, z: 0 }, 0xfed7aa, 1, 1.8);
        }
      }
    }

    // 2. Step active Low-Gravity Vortex Zones
    for (let i = this.gravityZones.length - 1; i >= 0; i--) {
      const zone = this.gravityZones[i]!;
      if (ctx.elapsedTime >= zone.expiresAt) {
        this.gravityZones.splice(i, 1);
        continue;
      }
      for (const c of ctx.combatants.values()) {
        if (!c.alive) continue;
        const dx = zone.center.x - c.position.x;
        const dy = zone.center.y + 2.5 - c.position.y;
        const dz = zone.center.z - c.position.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > zone.radius) continue;

        const inv = this.inventory.ensureInventory(c);
        inv.lowGravityUntil = Math.max(inv.lowGravityUntil, ctx.elapsedTime + 0.25);
        this.inventory.syncCombatant(c, inv, ctx.elapsedTime);

        // Counteract standard gravity & gently float combatants upward toward vortex core
        const liftImpulse: Vec3 = {
          x: (dx / Math.max(1, dist)) * 3.2 * dt,
          y: 23.5 * dt,
          z: (dz / Math.max(1, dist)) * 3.2 * dt,
        };
        this.applyImpulseToCombatant(ctx, c, liftImpulse);
        if (c.velocity.y > 7.5) c.velocity.y = 7.5;
      }
    }

    // 3. Step Freeze status effects & sync cryo-bubble shells
    for (const c of ctx.combatants.values()) {
      const inv = this.inventory.getInventory(c.id);
      if (!inv) continue;
      const isFrozen = c.alive && ctx.elapsedTime < inv.frozenUntil;
      if (isFrozen) {
        // Apply 65% cryo movement slow
        const slowFactor = Math.max(0.25, 1 - dt * 6.5);
        c.velocity.x *= slowFactor;
        c.velocity.z *= slowFactor;
      }
      this.vfx.syncFreezeShell(c.id, c.position, isFrozen);
    }
  }

  private removeProjectileAt(index: number): void {
    const p = this.projectiles[index]!;
    this.projectileGroup.remove(p.mesh);
    p.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.projectiles.splice(index, 1);
  }

  clearAll(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.removeProjectileAt(i);
    }
    this.gravityZones.length = 0;
  }

  dispose(ctx: IWorldContext): void {
    this.clearAll();
    ctx.scene.remove(this.projectileGroup);
  }
}
