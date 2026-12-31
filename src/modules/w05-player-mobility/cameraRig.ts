import * as THREE from 'three';
import {
  sampleTerrainHeight,
  type CombatantState,
  type IWorldContext,
  type Vec3,
  type WeaponId,
} from '@contracts/index';

const BASE_FOV = 68;
const ADS_FOV = 44;
const SPRINT_FOV = 75;
const BOOST_FOV = 80;
const VEHICLE_BASE_FOV = 72;
const VEHICLE_TURBO_FOV = 82;

const NORMAL_DISTANCE = 6.0;
const ADS_DISTANCE = 2.85;
const VEHICLE_DISTANCE = 8.4;

const NORMAL_SHOULDER = 1.15;
const ADS_SHOULDER = 0.78;
const CAMERA_WALL_MARGIN = 0.35;
const MIN_SPRING_DISTANCE = 0.75;

const WEAPON_RECOIL: Partial<Record<WeaponId, { kick: number; shake: number }>> = {
  grassland_ar: { kick: 0.012, shake: 0.14 },
  wool_pump_shotgun: { kick: 0.042, shake: 0.38 },
  breeze_smg: { kick: 0.009, shake: 0.11 },
  bell_sniper: { kick: 0.065, shake: 0.48 },
  radish_rpg: { kick: 0.075, shake: 0.58 },
  wolf_minigun: { kick: 0.011, shake: 0.16 },
  bubble_freeze_gun: { kick: 0.014, shake: 0.15 },
  grapple_launcher: { kick: 0.025, shake: 0.22 },
  harvest_pan: { kick: 0.008, shake: 0.12 },
};

export interface CameraUpdateInput {
  player: CombatantState;
  dt: number;
  isSprinting: boolean;
  isCrouching: boolean;
  isSliding: boolean;
  isBoosting: boolean;
  inVehicle: boolean;
  vehicleSpeedRatio?: number;
  vehicleTurbo?: boolean;
  ignoreColliderIds?: Set<string>;
}

export class FortniteCameraRig {
  shoulderTarget: 1 | -1 = 1;
  shoulderCurrent = 1;
  adsBlend = 0;
  currentFov = BASE_FOV;
  springDistance = NORMAL_DISTANCE;
  trauma = 0;

  private shakeTime = 0;
  private recoilKick = 0;
  private initialized = false;

  // Reusable scratch vectors to guarantee zero per-frame allocations
  private readonly desiredPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly camForward = new THREE.Vector3();
  private readonly scratchOrigin: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly scratchDir: Vec3 = { x: 0, y: 0, z: -1 };
  private readonly rayIgnore = new Set<string>();

  addTrauma(intensity: number): void {
    this.trauma = Math.min(1, Math.max(this.trauma, 0) + Math.max(0, intensity));
  }

  onWeaponFired(weaponId: WeaponId): void {
    const profile = WEAPON_RECOIL[weaponId] ?? { kick: 0.014, shake: 0.14 };
    this.recoilKick = Math.min(0.14, this.recoilKick + profile.kick);
    this.addTrauma(profile.shake);
  }

  toggleShoulder(): 1 | -1 {
    this.shoulderTarget = this.shoulderTarget === 1 ? -1 : 1;
    return this.shoulderTarget;
  }

  /**
   * Raycasts against ctx.collisions while skipping non-occluding tags (characters, triggers, water)
   * and any caller-specified ignored IDs (e.g., player's own vehicle).
   */
  private raycastOccluding(
    ctx: IWorldContext,
    origin: Vec3,
    dir: Vec3,
    maxDistance: number,
    extraIgnore?: Set<string>,
  ) {
    this.rayIgnore.clear();
    if (extraIgnore) {
      for (const id of extraIgnore) this.rayIgnore.add(id);
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const hit = ctx.collisions.raycast(origin, dir, maxDistance, this.rayIgnore);
      if (!hit) return null;
      const tag = hit.collider.tag;
      if (tag === 'character' || tag === 'trigger' || tag === 'water') {
        this.rayIgnore.add(hit.collider.id);
        continue;
      }
      return hit;
    }
    return null;
  }

  update(ctx: IWorldContext, input: CameraUpdateInput): void {
    const { player, dt } = input;

    // 1. Mouse look (only when pointer locked, or when mouse delta is injected in tests)
    const mouse = ctx.input.getMouseDelta();
    const sensitivity = 0.0024 * (1 - this.adsBlend * 0.42);
    player.yaw -= mouse.x * sensitivity;
    player.pitch = Math.max(-1.18, Math.min(0.88, player.pitch - mouse.y * sensitivity * 0.92));

    // 2. Shoulder swap on KeyH
    if (ctx.input.wasPressed('KeyH')) {
      this.toggleShoulder();
    }
    this.shoulderCurrent += (this.shoulderTarget - this.shoulderCurrent) * Math.min(1, dt * 12);

    // 3. Right-Click ADS zoom (disabled in vehicles, build mode, or gliding)
    const wantsAds =
      ctx.input.isMouseDown(2) &&
      !input.inVehicle &&
      !player.isBuildingMode &&
      !player.isGliding;

    const adsTarget = wantsAds ? 1 : 0;
    this.adsBlend += (adsTarget - this.adsBlend) * Math.min(1, dt * 14);
    if (Math.abs(this.adsBlend - adsTarget) < 0.002) {
      this.adsBlend = adsTarget;
    }
    player.isAiming = this.adsBlend > 0.35;

    // 4. Recoil recovery & trauma shake decay
    this.recoilKick = Math.max(0, this.recoilKick - dt * 0.22);
    this.trauma = Math.max(0, this.trauma - dt * 1.65);
    this.shakeTime += dt;

    const effectivePitch = Math.min(0.95, player.pitch + this.recoilKick);
    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    const cosP = Math.cos(effectivePitch);
    const sinP = Math.sin(effectivePitch);

    // Forward direction vector in world space: yaw=0 faces -Z
    const fwdX = -sinY * cosP;
    const fwdY = sinP;
    const fwdZ = -cosY * cosP;

    // Right vector perpendicular to yaw on XZ plane
    const rightX = cosY;
    const rightZ = -sinY;

    // 5. Pivot & desired spring-arm position
    const pivotHeight = input.inVehicle
      ? 2.15
      : input.isCrouching || input.isSliding
        ? 1.28
        : 1.78;
    const pivotX = player.position.x;
    const pivotY = player.position.y + pivotHeight;
    const pivotZ = player.position.z;

    const targetDist = input.inVehicle
      ? VEHICLE_DISTANCE + (input.vehicleSpeedRatio ?? 0) * 1.4
      : NORMAL_DISTANCE + (ADS_DISTANCE - NORMAL_DISTANCE) * this.adsBlend;

    const shoulderMag = input.inVehicle
      ? 0
      : NORMAL_SHOULDER + (ADS_SHOULDER - NORMAL_SHOULDER) * this.adsBlend;
    const shoulder = shoulderMag * this.shoulderCurrent;

    const idealX = pivotX - fwdX * targetDist + rightX * shoulder;
    const idealY = pivotY - fwdY * targetDist + (input.inVehicle ? 0.85 : 0.22);
    const idealZ = pivotZ - fwdZ * targetDist + rightZ * shoulder;

    // 6. Spring-arm collision raycast against ctx.collisions so camera NEVER clips walls/roofs
    const armDX = idealX - pivotX;
    const armDY = idealY - pivotY;
    const armDZ = idealZ - pivotZ;
    const idealArmLen = Math.hypot(armDX, armDY, armDZ) || 1;

    this.scratchOrigin.x = pivotX;
    this.scratchOrigin.y = pivotY;
    this.scratchOrigin.z = pivotZ;
    this.scratchDir.x = armDX / idealArmLen;
    this.scratchDir.y = armDY / idealArmLen;
    this.scratchDir.z = armDZ / idealArmLen;

    const hit = this.raycastOccluding(ctx, this.scratchOrigin, this.scratchDir, idealArmLen, input.ignoreColliderIds);
    const targetSafeLen = hit
      ? Math.max(MIN_SPRING_DISTANCE, hit.distance - CAMERA_WALL_MARGIN)
      : idealArmLen;

    if (!this.initialized) {
      this.springDistance = targetSafeLen;
      this.initialized = true;
    } else {
      // Pull in rapidly on obstruction; extend gently when clear
      const armRate = targetSafeLen < this.springDistance ? 32 : 9;
      this.springDistance += (targetSafeLen - this.springDistance) * Math.min(1, dt * armRate);
      if (hit && this.springDistance > targetSafeLen) {
        this.springDistance = targetSafeLen;
      }
    }

    let finalCamX = pivotX + this.scratchDir.x * this.springDistance;
    let finalCamY = pivotY + this.scratchDir.y * this.springDistance;
    let finalCamZ = pivotZ + this.scratchDir.z * this.springDistance;

    // Terrain floor guard so camera never clips underground
    const terrainAtCam = sampleTerrainHeight(finalCamX, finalCamZ);
    if (finalCamY < terrainAtCam + 0.65) {
      finalCamY = terrainAtCam + 0.65;
    }

    // 7. Apply quadratic trauma camera shake
    const shakeSq = this.trauma * this.trauma;
    const shakeX = shakeSq * Math.sin(this.shakeTime * 51.3) * 0.32;
    const shakeY = shakeSq * Math.cos(this.shakeTime * 63.7) * 0.28;
    const shakeZ = shakeSq * Math.sin(this.shakeTime * 43.1) * 0.24;

    this.desiredPos.set(finalCamX + shakeX, finalCamY + shakeY, finalCamZ + shakeZ);
    const posLerp = hit ? 1 : Math.min(1, dt * 20);
    if (posLerp >= 0.99) {
      ctx.camera.position.copy(this.desiredPos);
    } else {
      ctx.camera.position.lerp(this.desiredPos, posLerp);
    }

    // 8. Look-at point aligned with shoulder crosshair convergence
    const lookAhead = 28;
    const lookShoulder = shoulder * (1 - this.adsBlend * 0.15);
    this.lookTarget.set(
      pivotX + fwdX * lookAhead + rightX * lookShoulder + shakeX * 0.4,
      pivotY + fwdY * lookAhead + shakeY * 0.4,
      pivotZ + fwdZ * lookAhead + rightZ * lookShoulder + shakeZ * 0.4,
    );
    ctx.camera.lookAt(this.lookTarget);

    // 9. Smooth dynamic FOV (ADS 44°, normal 68°, sprint 75°, slide/boost 80°, vehicle turbo 82°)
    let targetFov = BASE_FOV;
    if (input.inVehicle) {
      targetFov = input.vehicleTurbo
        ? VEHICLE_TURBO_FOV
        : VEHICLE_BASE_FOV + (input.vehicleSpeedRatio ?? 0) * 5;
    } else if (this.adsBlend > 0.01) {
      targetFov = BASE_FOV + (ADS_FOV - BASE_FOV) * this.adsBlend;
    } else if (input.isBoosting || input.isSliding) {
      targetFov = BOOST_FOV;
    } else if (input.isSprinting) {
      targetFov = SPRINT_FOV;
    }

    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 11);
    if (Math.abs(ctx.camera.fov - this.currentFov) > 0.05) {
      ctx.camera.fov = this.currentFov;
      ctx.camera.updateProjectionMatrix();
    }
  }

  /**
   * Computes a reticle-converged firing direction from a character muzzle toward the exact
   * world point under the center crosshair.
   */
  computeAimDirection(ctx: IWorldContext, muzzleOrigin: Vec3, ignoreIds?: Set<string>): Vec3 {
    ctx.camera.getWorldDirection(this.camForward);
    const camOrigin: Vec3 = {
      x: ctx.camera.position.x,
      y: ctx.camera.position.y,
      z: ctx.camera.position.z,
    };
    const camDir: Vec3 = {
      x: this.camForward.x,
      y: this.camForward.y,
      z: this.camForward.z,
    };

    const hit = this.raycastOccluding(ctx, camOrigin, camDir, 240, ignoreIds);
    const targetDist = hit && hit.distance > 3.2 ? hit.distance : 240;
    const targetX = camOrigin.x + camDir.x * targetDist;
    const targetY = camOrigin.y + camDir.y * targetDist;
    const targetZ = camOrigin.z + camDir.z * targetDist;

    const dx = targetX - muzzleOrigin.x;
    const dy = targetY - muzzleOrigin.y;
    const dz = targetZ - muzzleOrigin.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    return { x: dx / len, y: dy / len, z: dz / len };
  }
}
