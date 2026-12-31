import * as THREE from 'three';
import type {
  BuildMaterial,
  ColliderEntry,
  IWorldContext,
  Vec3,
} from '@contracts/index';
import { MATERIAL_SPECS } from './gridMath';
import type { DebrisSystem } from './debrisSystem';

export const HARVEST_RANGE = 4.2;
export const HARVEST_BASE_DAMAGE = 65;
export const WEAK_SPOT_RADIUS = 0.62;
export const WEAK_SPOT_LIFETIME_SEC = 4.2;
export const MAX_MATERIAL_CAP = 999;

export interface ActiveWeakSpot {
  targetColliderId: string;
  position: Vec3;
  normal: Vec3;
  ageSec: number;
}

export interface HarvestHitResult {
  hit: boolean;
  colliderId?: string;
  material?: BuildMaterial;
  isWeakSpotCrit: boolean;
  damageApplied: number;
  materialGained: number;
  destroyed: boolean;
}

/**
 * Handles:
 * 1) Melee harvesting (`harvest_pan`) on `destructible_prop` and `building_player`
 *    with a floating blue Fortnite critical weak-spot ring (2x damage + 2x yield).
 * 2) `combat:explosion` radial damage to both player buildings (triggering structural collapse)
 *    and world `destructible_prop`s!
 */
export class HarvestAndDestructionSystem {
  private readonly ctx: IWorldContext;
  private readonly debris: DebrisSystem;
  private readonly damageBuildPiece: (pieceId: string, amount: number) => boolean;
  private readonly resolvePieceId: (colliderId: string) => string;

  private readonly weakSpotGroup: THREE.Group;
  private readonly outerRingMat: THREE.MeshBasicMaterial;
  private readonly innerDotMat: THREE.MeshBasicMaterial;
  private readonly outerRingGeo: THREE.RingGeometry;
  private readonly innerDotGeo: THREE.CircleGeometry;

  private activeWeakSpot: ActiveWeakSpot | null = null;
  private rngState = 424242;
  private readonly unsubs: Array<() => void> = [];

  constructor(
    ctx: IWorldContext,
    parentGroup: THREE.Object3D,
    debris: DebrisSystem,
    damageBuildPiece: (pieceId: string, amount: number) => boolean,
    resolvePieceId: (colliderId: string) => string,
  ) {
    this.ctx = ctx;
    this.debris = debris;
    this.damageBuildPiece = damageBuildPiece;
    this.resolvePieceId = resolvePieceId;

    // Floating blue critical weak-spot target ring
    this.weakSpotGroup = new THREE.Group();
    this.weakSpotGroup.name = 'w06-harvest-weakspot';
    this.weakSpotGroup.visible = false;

    this.outerRingGeo = new THREE.RingGeometry(0.26, 0.38, 24);
    this.outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const outerRing = new THREE.Mesh(this.outerRingGeo, this.outerRingMat);
    this.weakSpotGroup.add(outerRing);

    this.innerDotGeo = new THREE.CircleGeometry(0.11, 16);
    this.innerDotMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const innerDot = new THREE.Mesh(this.innerDotGeo, this.innerDotMat);
    this.weakSpotGroup.add(innerDot);

    parentGroup.add(this.weakSpotGroup);

    // Subscribe to weapon:fired for harvest_pan swings
    this.unsubs.push(
      ctx.events.on('weapon:fired', (payload) => {
        if (payload.weaponId !== 'harvest_pan') return;
        this.processHarvestSwing(payload.shooterId, payload.origin, payload.direction, true);
      }),
    );

    // Subscribe to combat:explosion for radial destruction
    this.unsubs.push(
      ctx.events.on('combat:explosion', (payload) => {
        this.handleExplosion(payload.center, payload.radius, payload.buildingDamage);
      }),
    );
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0xffffffff;
  }

  getActiveWeakSpot(): Readonly<ActiveWeakSpot> | null {
    return this.activeWeakSpot;
  }

  /**
   * Processes a melee harvesting swing along (origin, direction).
   * When invoked from `weapon:fired` (`fromWeaponEvent = true`), W07 applies base damage to
   * `building_player`, so W06 adds the weak-spot crit bonus damage (+base) while directly
   * damaging `destructible_prop` and awarding Wood/Stone/Metal via `harvest:gained`.
   */
  processHarvestSwing(
    combatantId: string,
    origin: Vec3,
    direction: Vec3,
    fromWeaponEvent = false,
  ): HarvestHitResult {
    const ignore = new Set<string>([combatantId]);
    const hit = this.ctx.collisions.raycast(origin, direction, HARVEST_RANGE, ignore);
    if (!hit) {
      return { hit: false, isWeakSpotCrit: false, damageApplied: 0, materialGained: 0, destroyed: false };
    }

    const col = hit.collider;
    if (col.tag !== 'destructible_prop' && col.tag !== 'building_player') {
      return { hit: false, isWeakSpotCrit: false, damageApplied: 0, materialGained: 0, destroyed: false };
    }

    const targetKey = col.tag === 'building_player' ? this.resolvePieceId(col.id) : col.id;
    const material: BuildMaterial = col.material ?? 'wood';

    // Check whether hit landed on active blue critical weak-spot ring
    let isWeakSpotCrit = false;
    if (this.activeWeakSpot && this.activeWeakSpot.targetColliderId === targetKey) {
      const dist = Math.hypot(
        hit.point.x - this.activeWeakSpot.position.x,
        hit.point.y - this.activeWeakSpot.position.y,
        hit.point.z - this.activeWeakSpot.position.z,
      );
      if (dist <= WEAK_SPOT_RADIUS) {
        isWeakSpotCrit = true;
      }
    }

    const weaponDef = this.ctx.services.weapons?.getWeaponDef('harvest_pan');
    const baseDmg = weaponDef?.buildingDamage ?? HARVEST_BASE_DAMAGE;
    const totalDmg = isWeakSpotCrit ? baseDmg * 2 : baseDmg;

    let destroyed = false;
    let damageApplied = totalDmg;

    if (col.tag === 'destructible_prop') {
      const res = this.ctx.collisions.damageCollider(col.id, totalDmg);
      destroyed = res.destroyed;
      if (destroyed) {
        const center: Vec3 = {
          x: (col.aabb.minX + col.aabb.maxX) * 0.5,
          y: (col.aabb.minY + col.aabb.maxY) * 0.5,
          z: (col.aabb.minZ + col.aabb.maxZ) * 0.5,
        };
        this.debris.spawnBurst(center, material, 12, 7.0, 0.7);
        this.ctx.events.emit('build:destroyed', {
          pieceId: col.id,
          position: center,
          material,
        });
        this.ctx.events.emit('audio:play', { id: 'build_break', position: center });
      }
    } else {
      // building_player: if called via weapon:fired, W07 applies baseDmg right after; apply crit bonus here
      const pieceId = this.resolvePieceId(col.id);
      if (fromWeaponEvent) {
        damageApplied = isWeakSpotCrit ? baseDmg : 0;
        if (damageApplied > 0) {
          destroyed = this.damageBuildPiece(pieceId, damageApplied);
        }
      } else {
        destroyed = this.damageBuildPiece(pieceId, totalDmg);
      }
    }

    // Award materials to the harvester
    const baseYield = MATERIAL_SPECS[material].harvestYieldBase;
    const yieldAmount = Math.round(baseYield * (isWeakSpotCrit ? 2 : 1) + (destroyed ? baseYield * 0.5 : 0));
    const combatant = this.ctx.combatants.get(combatantId);
    if (combatant) {
      combatant.materials[material] = Math.min(
        MAX_MATERIAL_CAP,
        combatant.materials[material] + yieldAmount,
      );
    }

    this.ctx.events.emit('harvest:gained', {
      combatantId,
      material,
      amount: yieldAmount,
      hitPoint: hit.point,
    });
    this.ctx.events.emit('audio:play', {
      id: isWeakSpotCrit ? 'headshot' : 'hitmarker',
      position: hit.point,
      pitch: isWeakSpotCrit ? 1.25 : 1.0,
    });

    this.debris.spawnBurst(hit.point, material, isWeakSpotCrit ? 8 : 4, 4.5, 0.45);

    // Move or clear weak-spot ring
    if (destroyed) {
      this.clearWeakSpot();
    } else {
      this.spawnNextWeakSpot(targetKey, col, hit.point, hit.normal);
    }

    return {
      hit: true,
      colliderId: targetKey,
      material,
      isWeakSpotCrit,
      damageApplied,
      materialGained: yieldAmount,
      destroyed,
    };
  }

  private spawnNextWeakSpot(
    targetKey: string,
    col: ColliderEntry,
    hitPoint: Vec3,
    normal: Vec3,
  ): void {
    const aabb = col.aabb;
    const spanX = Math.max(0.2, aabb.maxX - aabb.minX);
    const spanY = Math.max(0.2, aabb.maxY - aabb.minY);
    const spanZ = Math.max(0.2, aabb.maxZ - aabb.minZ);

    // Shift weak-spot along the surface tangent within reachable bounds
    const jitterA = (this.rand() - 0.5) * 0.9;
    const jitterB = (this.rand() - 0.5) * 0.7;

    let wx = hitPoint.x;
    let wy = hitPoint.y;
    let wz = hitPoint.z;

    if (Math.abs(normal.z) > 0.5) {
      wx = Math.max(aabb.minX + 0.25, Math.min(aabb.maxX - 0.25, hitPoint.x + jitterA * Math.min(1.4, spanX * 0.45)));
      wy = Math.max(aabb.minY + 0.35, Math.min(aabb.maxY - 0.35, hitPoint.y + jitterB * Math.min(1.2, spanY * 0.4)));
      wz = hitPoint.z + normal.z * 0.05;
    } else if (Math.abs(normal.x) > 0.5) {
      wx = hitPoint.x + normal.x * 0.05;
      wy = Math.max(aabb.minY + 0.35, Math.min(aabb.maxY - 0.35, hitPoint.y + jitterB * Math.min(1.2, spanY * 0.4)));
      wz = Math.max(aabb.minZ + 0.25, Math.min(aabb.maxZ - 0.25, hitPoint.z + jitterA * Math.min(1.4, spanZ * 0.45)));
    } else {
      wx = Math.max(aabb.minX + 0.25, Math.min(aabb.maxX - 0.25, hitPoint.x + jitterA * Math.min(1.4, spanX * 0.45)));
      wy = hitPoint.y + (normal.y || 1) * 0.05;
      wz = Math.max(aabb.minZ + 0.25, Math.min(aabb.maxZ - 0.25, hitPoint.z + jitterB * Math.min(1.4, spanZ * 0.45)));
    }

    this.activeWeakSpot = {
      targetColliderId: targetKey,
      position: { x: wx, y: wy, z: wz },
      normal: { ...normal },
      ageSec: 0,
    };

    this.weakSpotGroup.visible = true;
    this.weakSpotGroup.position.set(wx, wy, wz);
    const targetLook = new THREE.Vector3(wx + normal.x, wy + normal.y, wz + normal.z);
    this.weakSpotGroup.lookAt(targetLook);
  }

  private clearWeakSpot(): void {
    this.activeWeakSpot = null;
    this.weakSpotGroup.visible = false;
  }

  /**
   * Handles radial explosion damage to all `building_player` pieces and `destructible_prop`s
   * inside blast radius. Deduplicates multi-AABB edited build pieces so each piece takes
   * radial explosion damage once.
   */
  handleExplosion(center: Vec3, radius: number, buildingDamage: number): number {
    if (radius <= 0 || buildingDamage <= 0) return 0;

    const candidates = this.ctx.collisions.queryAABB({
      minX: center.x - radius,
      maxX: center.x + radius,
      minY: center.y - radius,
      maxY: center.y + radius,
      minZ: center.z - radius,
      maxZ: center.z + radius,
    });

    const damagedPieces = new Set<string>();
    const damagedProps = new Set<string>();
    let affectedCount = 0;

    for (const col of candidates) {
      if (col.tag !== 'building_player' && col.tag !== 'destructible_prop') continue;

      // Closest point on collider AABB to explosion center
      const qx = Math.max(col.aabb.minX, Math.min(center.x, col.aabb.maxX));
      const qy = Math.max(col.aabb.minY, Math.min(center.y, col.aabb.maxY));
      const qz = Math.max(col.aabb.minZ, Math.min(center.z, col.aabb.maxZ));
      const dist = Math.hypot(qx - center.x, qy - center.y, qz - center.z);
      if (dist > radius) continue;

      // Linear falloff: 100% at center down to 45% at outer rim
      const falloff = 1 - 0.55 * (dist / radius);
      const dmg = Math.round(buildingDamage * falloff);

      if (col.tag === 'building_player') {
        const pieceId = this.resolvePieceId(col.id);
        if (damagedPieces.has(pieceId)) continue;
        damagedPieces.add(pieceId);
        this.damageBuildPiece(pieceId, dmg);
        affectedCount++;
      } else if (col.tag === 'destructible_prop') {
        if (damagedProps.has(col.id)) continue;
        damagedProps.add(col.id);
        const material: BuildMaterial = col.material ?? 'wood';
        const res = this.ctx.collisions.damageCollider(col.id, dmg);
        affectedCount++;
        if (res.destroyed) {
          const propCenter: Vec3 = {
            x: (col.aabb.minX + col.aabb.maxX) * 0.5,
            y: (col.aabb.minY + col.aabb.maxY) * 0.5,
            z: (col.aabb.minZ + col.aabb.maxZ) * 0.5,
          };
          this.debris.spawnBurst(propCenter, material, 12, 8.5, 0.75);
          this.ctx.events.emit('build:destroyed', {
            pieceId: col.id,
            position: propCenter,
            material,
          });
        }
      }
    }

    if (affectedCount > 0) {
      this.ctx.events.emit('camera:shake', {
        intensity: Math.min(0.8, 0.25 + affectedCount * 0.06),
        durationSec: 0.35,
      });
    }

    return affectedCount;
  }

  update(dt: number): void {
    if (!this.activeWeakSpot) return;
    this.activeWeakSpot.ageSec += dt;
    if (this.activeWeakSpot.ageSec >= WEAK_SPOT_LIFETIME_SEC) {
      this.clearWeakSpot();
      return;
    }

    const pulse = 1 + Math.sin(this.activeWeakSpot.ageSec * 9.5) * 0.14;
    this.weakSpotGroup.scale.setScalar(pulse);
  }

  dispose(): void {
    for (const unsub of this.unsubs) {
      unsub();
    }
    this.unsubs.length = 0;
    this.clearWeakSpot();
    this.outerRingGeo.dispose();
    this.outerRingMat.dispose();
    this.innerDotGeo.dispose();
    this.innerDotMat.dispose();
    this.weakSpotGroup.parent?.remove(this.weakSpotGroup);
  }
}
