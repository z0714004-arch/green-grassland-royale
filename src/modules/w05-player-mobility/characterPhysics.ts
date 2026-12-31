import * as THREE from 'three';
import {
  WATER_LEVEL,
  sampleBiome,
  sampleTerrainHeight,
  sampleTerrainNormal,
  type AABB,
  type AudioEventId,
  type BuildMaterial,
  type BuildPieceState,
  type CharacterAnimState,
  type ColliderEntry,
  type CombatantState,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

export const CAPSULE_RADIUS = 0.42;
export const STANDING_HEIGHT = 1.85;
export const CROUCH_HEIGHT = 1.15;
export const STEP_UP_MAX = 0.65;
export const MANTLE_MIN_HEIGHT = 1.0;
export const MANTLE_MAX_HEIGHT = 2.3;
export const MANTLE_REACH = 1.18;
export const MANTLE_DURATION = 0.3;
export const GLIDER_MIN_ALTITUDE = 3.5;
export const WORLD_BOUND = 490;

const WALK_SPEED = 9.2;
const SPRINT_SPEED = 14.4;
const CROUCH_SPEED = 5.2;
const SWIM_SPEED = 6.8;
const GLIDE_SPEED = 15.8;
const SLIDE_INITIAL_SPEED = 16.8;
const SLIDE_MIN_SPEED = 5.8;
const SLIDE_MAX_SPEED = 24.0;
const JUMP_VELOCITY = 10.6;
const SLIDE_JUMP_BOOST = 1.15;

export interface MovementTelemetry {
  grounded: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  isSliding: boolean;
  isMantling: boolean;
  isInWater: boolean;
  isSwimming: boolean;
  stamina: number;
  maxStamina: number;
  altitudeAboveGround: number;
  capsuleHeight: number;
  speed: number;
  surfaceMaterial: BuildMaterial | 'grass';
}

interface MantleState {
  active: boolean;
  elapsed: number;
  duration: number;
  start: Vec3;
  end: Vec3;
}

interface DustPuff {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

function isSolidForCharacter(entry: ColliderEntry, ignoreIds?: Set<string>): boolean {
  if (ignoreIds?.has(entry.id)) return false;
  return (
    entry.tag === 'building_static' ||
    entry.tag === 'building_player' ||
    entry.tag === 'destructible_prop' ||
    entry.tag === 'vehicle'
  );
}

/**
 * Resolves the walkable surface height of a ramp collider at world (x, z).
 * Returns null if the collider is not a ramp.
 */
export function sampleRampHeight(
  entry: ColliderEntry,
  x: number,
  z: number,
  buildPieceMap: Map<string, BuildPieceState>,
): number | null {
  const ud = entry.userData;
  const piece = entry.tag === 'building_player' ? buildPieceMap.get(entry.id) : undefined;
  const isRamp =
    ud?.['kind'] === 'ramp' ||
    ud?.['isRamp'] === true ||
    piece?.kind === 'ramp';

  if (!isRamp) return null;

  const box = entry.aabb;
  const spanX = Math.max(0.01, box.maxX - box.minX);
  const spanZ = Math.max(0.01, box.maxZ - box.minZ);
  const slopeAxis = ud?.['slopeAxis'] as string | undefined;

  let t = 0.5;
  if (slopeAxis === '+x') {
    t = (x - box.minX) / spanX;
  } else if (slopeAxis === '-x') {
    t = 1 - (x - box.minX) / spanX;
  } else if (slopeAxis === '+z') {
    t = (z - box.minZ) / spanZ;
  } else if (slopeAxis === '-z') {
    t = 1 - (z - box.minZ) / spanZ;
  } else {
    const rawQ = typeof ud?.['rotationQuarter'] === 'number'
      ? ud['rotationQuarter']
      : (piece?.rotationQuarter ?? 0);
    const q = ((Math.round(rawQ) % 4) + 4) % 4;
    const angle = q * (Math.PI / 2);
    const highDirX = Math.sin(angle);
    const highDirZ = Math.cos(angle);
    if (Math.abs(highDirX) > 0.5) {
      const u = (x - box.minX) / spanX;
      t = highDirX > 0 ? u : 1 - u;
    } else {
      const u = (z - box.minZ) / spanZ;
      t = highDirZ > 0 ? u : 1 - u;
    }
  }

  const clampedT = Math.max(0, Math.min(1, t));
  return box.minY + clampedT * (box.maxY - box.minY);
}

function circleOverlapsAABBXZ(x: number, z: number, radius: number, box: AABB): boolean {
  const cx = Math.max(box.minX, Math.min(x, box.maxX));
  const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < radius * radius;
}

export class CharacterPhysicsController {
  grounded = true;
  isSprinting = false;
  isCrouching = false;
  isSliding = false;
  isInWater = false;
  isSwimming = false;
  stamina = 100;
  readonly maxStamina = 100;
  altitudeAboveGround = 0;
  capsuleHeight = STANDING_HEIGHT;
  surfaceMaterial: BuildMaterial | 'grass' = 'grass';

  private staminaRegenDelay = 0;
  private slideDirX = 0;
  private slideDirZ = -1;
  private slideSpeed = 0;
  private slideDustTimer = 0;
  private footstepDist = 0;
  private readonly mantle: MantleState = {
    active: false,
    elapsed: 0,
    duration: MANTLE_DURATION,
    start: { x: 0, y: 0, z: 0 },
    end: { x: 0, y: 0, z: 0 },
  };

  private readonly pieceMap = new Map<string, BuildPieceState>();
  private readonly dustPool: DustPuff[] = [];
  private dustGroup: THREE.Group | null = null;
  private dustGeo: THREE.DodecahedronGeometry | null = null;

  initVisuals(ctx: IWorldContext): void {
    this.dustGroup = new THREE.Group();
    this.dustGroup.name = 'w05-slide-dust-pool';
    this.dustGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const mat = getStylizedMaterial('w05-slide-dust', {
      color: 0xe7e5e4,
      roughness: 0.95,
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.visible = false;
      this.dustGroup.add(mesh);
      this.dustPool.push({ mesh, life: 0, maxLife: 0.45, vx: 0, vy: 0, vz: 0 });
    }
    ctx.scene.add(this.dustGroup);
  }

  dispose(ctx: IWorldContext): void {
    if (this.dustGroup) {
      ctx.scene.remove(this.dustGroup);
      this.dustGroup = null;
    }
    if (this.dustGeo) {
      this.dustGeo.dispose();
      this.dustGeo = null;
    }
    this.dustPool.length = 0;
  }

  resetState(): void {
    this.grounded = true;
    this.isSprinting = false;
    this.isCrouching = false;
    this.isSliding = false;
    this.isInWater = false;
    this.isSwimming = false;
    this.stamina = this.maxStamina;
    this.staminaRegenDelay = 0;
    this.slideSpeed = 0;
    this.mantle.active = false;
    this.capsuleHeight = STANDING_HEIGHT;
  }

  getTelemetry(player: CombatantState): MovementTelemetry {
    return {
      grounded: this.grounded,
      isSprinting: this.isSprinting,
      isCrouching: this.isCrouching,
      isSliding: this.isSliding,
      isMantling: this.mantle.active,
      isInWater: this.isInWater,
      isSwimming: this.isSwimming,
      stamina: this.stamina,
      maxStamina: this.maxStamina,
      altitudeAboveGround: this.altitudeAboveGround,
      capsuleHeight: this.capsuleHeight,
      speed: Math.hypot(player.velocity.x, player.velocity.z),
      surfaceMaterial: this.surfaceMaterial,
    };
  }

  private spawnDustPuff(x: number, y: number, z: number, dirX: number, dirZ: number): void {
    for (const p of this.dustPool) {
      if (p.life <= 0) {
        p.life = 0.42;
        p.maxLife = 0.42;
        p.mesh.position.set(
          x + (Math.random() - 0.5) * 0.45,
          y + 0.16,
          z + (Math.random() - 0.5) * 0.45,
        );
        p.vx = -dirX * 1.6 + (Math.random() - 0.5) * 1.2;
        p.vy = 0.9 + Math.random() * 0.9;
        p.vz = -dirZ * 1.6 + (Math.random() - 0.5) * 1.2;
        p.mesh.scale.setScalar(0.65);
        p.mesh.visible = true;
        return;
      }
    }
  }

  private updateDustPuffs(dt: number): void {
    for (const p of this.dustPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(0.65 + t * 1.45);
    }
  }

  private refreshBuildPieceCache(ctx: IWorldContext): void {
    this.pieceMap.clear();
    const pieces = ctx.services.building?.getAllPieces();
    if (!pieces) return;
    for (const p of pieces) {
      if (p.kind === 'ramp') {
        this.pieceMap.set(p.id, p);
      }
    }
  }

  private isSpaceClear(
    ctx: IWorldContext,
    x: number,
    feetY: number,
    z: number,
    radius: number,
    height: number,
    ignoreIds?: Set<string>,
  ): boolean {
    const query: AABB = {
      minX: x - radius,
      maxX: x + radius,
      minY: feetY + 0.05,
      maxY: feetY + height - 0.05,
      minZ: z - radius,
      maxZ: z + radius,
    };
    const hits = ctx.collisions.queryAABB(query);
    for (const entry of hits) {
      if (!isSolidForCharacter(entry, ignoreIds)) continue;
      const rampY = sampleRampHeight(entry, x, z, this.pieceMap);
      if (rampY !== null) {
        if (feetY + 0.2 < rampY && feetY + height > entry.aabb.minY) {
          return false;
        }
        continue;
      }
      if (circleOverlapsAABBXZ(x, z, radius, entry.aabb)) {
        return false;
      }
    }
    return true;
  }

  private tryStartMantle(ctx: IWorldContext, player: CombatantState, ignoreIds?: Set<string>): boolean {
    const fwdX = -Math.sin(player.yaw);
    const fwdZ = -Math.cos(player.yaw);
    const probeX = player.position.x + fwdX * MANTLE_REACH;
    const probeZ = player.position.z + fwdZ * MANTLE_REACH;

    const query: AABB = {
      minX: Math.min(player.position.x, probeX) - CAPSULE_RADIUS,
      maxX: Math.max(player.position.x, probeX) + CAPSULE_RADIUS,
      minY: player.position.y + MANTLE_MIN_HEIGHT - 0.2,
      maxY: player.position.y + MANTLE_MAX_HEIGHT + 0.2,
      minZ: Math.min(player.position.z, probeZ) - CAPSULE_RADIUS,
      maxZ: Math.max(player.position.z, probeZ) + CAPSULE_RADIUS,
    };

    const candidates = ctx.collisions.queryAABB(query);
    let bestTop = -Infinity;
    let bestEntry: ColliderEntry | null = null;

    for (const entry of candidates) {
      if (!isSolidForCharacter(entry, ignoreIds)) continue;
      if (sampleRampHeight(entry, probeX, probeZ, this.pieceMap) !== null) continue;
      const ledgeHeight = entry.aabb.maxY - player.position.y;
      if (ledgeHeight < MANTLE_MIN_HEIGHT || ledgeHeight > MANTLE_MAX_HEIGHT) continue;
      if (!circleOverlapsAABBXZ(probeX, probeZ, CAPSULE_RADIUS * 1.15, entry.aabb)) continue;
      if (entry.aabb.maxY > bestTop) {
        bestTop = entry.aabb.maxY;
        bestEntry = entry;
      }
    }

    if (!bestEntry) return false;

    const landX = Math.max(
      bestEntry.aabb.minX + 0.22,
      Math.min(bestEntry.aabb.maxX - 0.22, player.position.x + fwdX * 0.95),
    );
    const landZ = Math.max(
      bestEntry.aabb.minZ + 0.22,
      Math.min(bestEntry.aabb.maxZ - 0.22, player.position.z + fwdZ * 0.95),
    );
    const landY = bestEntry.aabb.maxY;

    if (!this.isSpaceClear(ctx, landX, landY + 0.04, landZ, CAPSULE_RADIUS * 0.9, STANDING_HEIGHT - 0.1, ignoreIds)) {
      return false;
    }

    this.mantle.active = true;
    this.mantle.elapsed = 0;
    this.mantle.duration = MANTLE_DURATION;
    this.mantle.start = { ...player.position };
    this.mantle.end = { x: landX, y: landY, z: landZ };
    player.velocity.x = 0;
    player.velocity.y = 0;
    player.velocity.z = 0;
    player.isGliding = false;
    this.isSliding = false;
    this.grounded = false;
    ctx.events.emit('audio:play', { id: 'jump', position: { ...player.position }, pitch: 1.18 });
    return true;
  }

  private sampleHighestSupport(
    ctx: IWorldContext,
    x: number,
    z: number,
    feetY: number,
    prevFeetY: number,
    ignoreIds?: Set<string>,
  ): { y: number; material: BuildMaterial | 'grass' } {
    let bestY = sampleTerrainHeight(x, z);
    let material: BuildMaterial | 'grass' = 'grass';

    const query: AABB = {
      minX: x - CAPSULE_RADIUS,
      maxX: x + CAPSULE_RADIUS,
      minY: bestY - 1,
      maxY: Math.max(feetY, prevFeetY) + STEP_UP_MAX + 0.5,
      minZ: z - CAPSULE_RADIUS,
      maxZ: z + CAPSULE_RADIUS,
    };

    const candidates = ctx.collisions.queryAABB(query);
    for (const entry of candidates) {
      if (!isSolidForCharacter(entry, ignoreIds)) continue;
      if (!circleOverlapsAABBXZ(x, z, CAPSULE_RADIUS * 0.95, entry.aabb)) continue;

      const rampY = sampleRampHeight(entry, x, z, this.pieceMap);
      if (rampY !== null) {
        const approachCeiling = Math.max(feetY, prevFeetY) + STEP_UP_MAX + 0.35;
        if (rampY <= approachCeiling && rampY > bestY) {
          bestY = rampY;
          material = entry.material ?? 'wood';
        }
        continue;
      }

      const topY = entry.aabb.maxY;
      const canStandOn =
        topY <= prevFeetY + STEP_UP_MAX + 0.12 ||
        topY <= feetY + STEP_UP_MAX + 0.08;
      if (canStandOn && topY > bestY) {
        bestY = topY;
        material = entry.material ?? (entry.tag === 'building_static' ? 'stone' : 'metal');
      }
    }

    return { y: bestY, material };
  }

  private resolveHorizontalCollisions(
    ctx: IWorldContext,
    player: CombatantState,
    ignoreIds?: Set<string>,
  ): number {
    let stepUpY = -Infinity;
    const height = this.capsuleHeight;

    for (let iter = 0; iter < 2; iter++) {
      const px = player.position.x;
      const py = player.position.y;
      const pz = player.position.z;

      const query: AABB = {
        minX: px - CAPSULE_RADIUS - 0.15,
        maxX: px + CAPSULE_RADIUS + 0.15,
        minY: py + 0.04,
        maxY: py + height - 0.04,
        minZ: pz - CAPSULE_RADIUS - 0.15,
        maxZ: pz + CAPSULE_RADIUS + 0.15,
      };

      const candidates = ctx.collisions.queryAABB(query);
      for (const entry of candidates) {
        if (!isSolidForCharacter(entry, ignoreIds)) continue;
        const box = entry.aabb;
        if (box.maxY <= py + 0.04 || box.minY >= py + height - 0.04) continue;

        // If this is a walkable ramp and player is near or above the sloped surface, let vertical solver handle it
        const rampY = sampleRampHeight(entry, px, pz, this.pieceMap);
        if (rampY !== null) {
          if (py + STEP_UP_MAX + 0.35 >= rampY) {
            stepUpY = Math.max(stepUpY, rampY);
            continue;
          }
        }

        const cx = Math.max(box.minX, Math.min(px, box.maxX));
        const cz = Math.max(box.minZ, Math.min(pz, box.maxZ));
        const dx = px - cx;
        const dz = pz - cz;
        const distSq = dx * dx + dz * dz;

        if (distSq >= CAPSULE_RADIUS * CAPSULE_RADIUS) continue;

        // Auto step-up for steps <= 0.65m when headroom above top is clear
        const stepDelta = box.maxY - py;
        if (stepDelta > 0 && stepDelta <= STEP_UP_MAX && (this.grounded || player.velocity.y <= 2.2)) {
          if (this.isSpaceClear(ctx, px, box.maxY + 0.04, pz, CAPSULE_RADIUS * 0.92, height - 0.08, ignoreIds)) {
            stepUpY = Math.max(stepUpY, box.maxY);
            continue;
          }
        }

        let nx = 0;
        let nz = 0;
        let push = 0;

        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
          push = CAPSULE_RADIUS - dist;
        } else {
          // Capsule center penetrated inside AABB — resolve along shallowest horizontal face
          const penLeft = Math.abs(px - box.minX);
          const penRight = Math.abs(box.maxX - px);
          const penBack = Math.abs(pz - box.minZ);
          const penFront = Math.abs(box.maxZ - pz);
          const minPen = Math.min(penLeft, penRight, penBack, penFront);
          if (minPen === penLeft) {
            nx = -1;
            push = penLeft + CAPSULE_RADIUS;
          } else if (minPen === penRight) {
            nx = 1;
            push = penRight + CAPSULE_RADIUS;
          } else if (minPen === penBack) {
            nz = -1;
            push = penBack + CAPSULE_RADIUS;
          } else {
            nz = 1;
            push = penFront + CAPSULE_RADIUS;
          }
        }

        player.position.x += nx * push;
        player.position.z += nz * push;

        // Smooth wall sliding: remove inward velocity component along collision normal
        const vn = player.velocity.x * nx + player.velocity.z * nz;
        if (vn < 0) {
          player.velocity.x -= vn * nx;
          player.velocity.z -= vn * nz;
        }
      }
    }

    return stepUpY;
  }

  private resolveCeilingCollisions(
    ctx: IWorldContext,
    player: CombatantState,
    prevFeetY: number,
    ignoreIds?: Set<string>,
  ): void {
    if (player.velocity.y <= 0) return;
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    const headY = py + this.capsuleHeight;
    const prevHeadY = prevFeetY + this.capsuleHeight;

    const query: AABB = {
      minX: px - CAPSULE_RADIUS * 0.9,
      maxX: px + CAPSULE_RADIUS * 0.9,
      minY: prevHeadY - 0.15,
      maxY: headY + 0.1,
      minZ: pz - CAPSULE_RADIUS * 0.9,
      maxZ: pz + CAPSULE_RADIUS * 0.9,
    };

    const candidates = ctx.collisions.queryAABB(query);
    for (const entry of candidates) {
      if (!isSolidForCharacter(entry, ignoreIds)) continue;
      if (!circleOverlapsAABBXZ(px, pz, CAPSULE_RADIUS * 0.85, entry.aabb)) continue;
      const ceilingY = entry.aabb.minY;
      if (ceilingY >= prevHeadY - 0.2 && ceilingY < headY) {
        player.position.y = ceilingY - this.capsuleHeight;
        player.velocity.y = 0;
        return;
      }
    }
  }

  private emitFootstep(ctx: IWorldContext, player: CombatantState): void {
    let audioId: AudioEventId = 'footstep_grass';
    if (this.surfaceMaterial === 'wood') audioId = 'footstep_wood';
    else if (this.surfaceMaterial === 'stone') audioId = 'footstep_stone';
    else if (this.surfaceMaterial === 'metal') audioId = 'footstep_metal';
    else {
      const biome = sampleBiome(player.position.x, player.position.z);
      if (biome === 'wolf_crag' || biome === 'cliff') audioId = 'footstep_stone';
    }
    ctx.events.emit('audio:play', {
      id: audioId,
      position: { ...player.position },
      volume: this.isCrouching ? 0.32 : this.isSprinting ? 0.72 : 0.52,
      pitch: this.isSprinting ? 1.12 : 0.96 + Math.random() * 0.08,
    });
  }

  update(
    ctx: IWorldContext,
    player: CombatantState,
    dt: number,
    options: {
      jetpackActive?: boolean;
      grappleActive?: boolean;
      ignoreIds?: Set<string>;
    } = {},
  ): void {
    this.updateDustPuffs(dt);
    this.refreshBuildPieceCache(ctx);

    const ignoreIds = options.ignoreIds;

    // 1. Active Ledge Mantle arc
    if (this.mantle.active) {
      this.mantle.elapsed += dt;
      const rawT = Math.min(1, this.mantle.elapsed / this.mantle.duration);
      const easeY = 1 - Math.pow(1 - rawT, 3);
      const easeXZ = rawT * rawT * (3 - 2 * rawT);
      player.position.x = this.mantle.start.x + (this.mantle.end.x - this.mantle.start.x) * easeXZ;
      player.position.z = this.mantle.start.z + (this.mantle.end.z - this.mantle.start.z) * easeXZ;
      player.position.y = this.mantle.start.y + (this.mantle.end.y - this.mantle.start.y) * easeY;
      player.animState = 'jump';
      if (rawT >= 1) {
        this.mantle.active = false;
        this.grounded = true;
        player.position.x = this.mantle.end.x;
        player.position.y = this.mantle.end.y;
        player.position.z = this.mantle.end.z;
      }
      return;
    }

    // 2. Read WASD & tactical inputs (ControlLeft / AltLeft ONLY for crouch/slide so KeyC stays free for W06 Ramp!)
    let inputX = 0;
    let inputZ = 0;
    if (ctx.input.isDown('KeyW')) inputZ -= 1;
    if (ctx.input.isDown('KeyS')) inputZ += 1;
    if (ctx.input.isDown('KeyA')) inputX -= 1;
    if (ctx.input.isDown('KeyD')) inputX += 1;

    const inputLen = Math.hypot(inputX, inputZ);
    if (inputLen > 0) {
      inputX /= inputLen;
      inputZ /= inputLen;
    }

    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    const wishX = inputX * cosY + inputZ * sinY;
    const wishZ = -inputX * sinY + inputZ * cosY;

    const crouchHeld = ctx.input.isDown('ControlLeft') || ctx.input.isDown('AltLeft');
    const crouchPressed = ctx.input.wasPressed('ControlLeft') || ctx.input.wasPressed('AltLeft');
    const shiftHeld = ctx.input.isDown('ShiftLeft') || ctx.input.isDown('ShiftRight');
    const jumpPressed = ctx.input.wasPressed('Space');

    const currentHorizSpeed = Math.hypot(player.velocity.x, player.velocity.z);

    // 3. Tactical Slide trigger & simulation
    if (
      crouchPressed &&
      this.grounded &&
      !this.isSwimming &&
      !this.isSliding &&
      (this.isSprinting || currentHorizSpeed >= 8.5)
    ) {
      this.isSliding = true;
      this.isCrouching = true;
      if (inputLen > 0) {
        this.slideDirX = wishX;
        this.slideDirZ = wishZ;
      } else if (currentHorizSpeed > 0.5) {
        this.slideDirX = player.velocity.x / currentHorizSpeed;
        this.slideDirZ = player.velocity.z / currentHorizSpeed;
      } else {
        this.slideDirX = -sinY;
        this.slideDirZ = -cosY;
      }
      this.slideSpeed = Math.max(SLIDE_INITIAL_SPEED, currentHorizSpeed + 2.6);
      this.spawnDustPuff(player.position.x, player.position.y, player.position.z, this.slideDirX, this.slideDirZ);
    }

    if (this.isSliding) {
      const normal = sampleTerrainNormal(player.position.x, player.position.z);
      // Downhill slope dot product: positive when sliding downhill!
      const downhillDot = normal.x * this.slideDirX + normal.z * this.slideDirZ;
      const slopeAccel = downhillDot > 0.05 ? downhillDot * 26 : -11.5;
      this.slideSpeed = Math.min(SLIDE_MAX_SPEED, this.slideSpeed + slopeAccel * dt);

      // Allow gentle steering while sliding
      if (inputLen > 0) {
        const steerBlend = Math.min(1, dt * 2.4);
        const nx = this.slideDirX + (wishX - this.slideDirX) * steerBlend;
        const nz = this.slideDirZ + (wishZ - this.slideDirZ) * steerBlend;
        const nLen = Math.hypot(nx, nz) || 1;
        this.slideDirX = nx / nLen;
        this.slideDirZ = nz / nLen;
      }

      player.velocity.x = this.slideDirX * this.slideSpeed;
      player.velocity.z = this.slideDirZ * this.slideSpeed;

      this.slideDustTimer += dt;
      if (this.slideDustTimer >= 0.07) {
        this.slideDustTimer = 0;
        this.spawnDustPuff(player.position.x, player.position.y, player.position.z, this.slideDirX, this.slideDirZ);
      }

      if (!crouchHeld || !this.grounded || this.isSwimming || this.slideSpeed < SLIDE_MIN_SPEED) {
        this.isSliding = false;
      }
    }

    // 4. Crouch / Stand height transitions
    const wantsCrouch = (crouchHeld || this.isSliding) && !this.isSwimming && !player.isGliding;
    if (!wantsCrouch && this.isCrouching) {
      // Check headroom before standing up
      if (this.isSpaceClear(ctx, player.position.x, player.position.y, player.position.z, CAPSULE_RADIUS * 0.9, STANDING_HEIGHT, ignoreIds)) {
        this.isCrouching = false;
      }
    } else if (wantsCrouch) {
      this.isCrouching = true;
    }
    this.capsuleHeight = this.isCrouching ? CROUCH_HEIGHT : STANDING_HEIGHT;

    // 5. Sprint & Stamina
    const canSprint =
      shiftHeld &&
      inputLen > 0 &&
      !this.isCrouching &&
      !this.isSliding &&
      !player.isAiming &&
      !this.isSwimming &&
      this.stamina > 2;

    this.isSprinting = canSprint;
    if (this.isSprinting && !ctx.sandboxSettings.infiniteMaterials) {
      this.stamina = Math.max(0, this.stamina - 14 * dt);
      this.staminaRegenDelay = 0.65;
    } else {
      this.staminaRegenDelay = Math.max(0, this.staminaRegenDelay - dt);
      if (this.staminaRegenDelay <= 0) {
        this.stamina = Math.min(this.maxStamina, this.stamina + 28 * dt);
      }
    }

    // 6. Horizontal acceleration (skip overriding when sliding or actively grappling)
    if (!this.isSliding && !options.grappleActive) {
      let targetSpeed = WALK_SPEED;
      if (player.isGliding) targetSpeed = GLIDE_SPEED;
      else if (this.isSwimming) targetSpeed = SWIM_SPEED;
      else if (this.isInWater) targetSpeed = WALK_SPEED * 0.78;
      else if (this.isCrouching) targetSpeed = CROUCH_SPEED;
      else if (player.isAiming) targetSpeed = WALK_SPEED * 0.64;
      else if (this.isSprinting) targetSpeed = SPRINT_SPEED;

      const accel = this.grounded ? 18 : player.isGliding ? 5.5 : 8.5;
      const decel = this.grounded ? 16 : 2.2;
      if (inputLen > 0) {
        const targetVx = wishX * targetSpeed;
        const targetVz = wishZ * targetSpeed;
        const blend = Math.min(1, accel * dt);
        player.velocity.x += (targetVx - player.velocity.x) * blend;
        player.velocity.z += (targetVz - player.velocity.z) * blend;
      } else {
        const damp = Math.max(0, 1 - decel * dt);
        player.velocity.x *= damp;
        player.velocity.z *= damp;
      }
    }

    // 7. Jump / Ledge Mantle / High-Freedom Glider Redeploy
    if (jumpPressed && !options.grappleActive) {
      if (this.grounded || this.isSwimming) {
        // Attempt mantle first if facing a climbable wall while holding forward
        if (inputZ < 0 && this.tryStartMantle(ctx, player, ignoreIds)) {
          return;
        }
        const wasSliding = this.isSliding;
        this.isSliding = false;
        this.isCrouching = false;
        this.capsuleHeight = STANDING_HEIGHT;
        player.velocity.y = this.isSwimming ? JUMP_VELOCITY * 0.94 : JUMP_VELOCITY;
        if (wasSliding) {
          player.velocity.x *= SLIDE_JUMP_BOOST;
          player.velocity.z *= SLIDE_JUMP_BOOST;
        }
        this.grounded = false;
        this.isSwimming = false;
        ctx.events.emit('audio:play', { id: 'jump', position: { ...player.position } });
      } else {
        // Airborne Space: try ledge mantle first, then high-freedom Glider Redeploy!
        if (this.tryStartMantle(ctx, player, ignoreIds)) {
          return;
        }
        if (player.isGliding) {
          player.isGliding = false;
          ctx.events.emit('player:gliderToggled', { active: false });
        } else if (this.altitudeAboveGround >= GLIDER_MIN_ALTITUDE) {
          player.isGliding = true;
          player.velocity.y = Math.max(player.velocity.y, -4.2);
          ctx.events.emit('player:gliderToggled', { active: true });
          ctx.events.emit('audio:play', { id: 'glider_open', position: { ...player.position } });
        }
      }
    }

    // 8. Gravity & River Swimming Buoyancy
    if (!options.grappleActive) {
      if (this.isSwimming) {
        const targetWaterY = WATER_LEVEL - 1.05;
        const buoyancy = (targetWaterY - player.position.y) * 14;
        player.velocity.y += (buoyancy - player.velocity.y * 5.5) * dt;
      } else {
        const baseGravity = player.isGliding ? -4.2 : -26.5;
        const gravity = baseGravity * ctx.sandboxSettings.gravityScale;
        const maxFall = player.isGliding ? -4.4 : -48;
        player.velocity.y = Math.max(maxFall, player.velocity.y + gravity * dt);
      }
    }

    // 9. Integrate position & resolve full 3D capsule-vs-AABB + terrain collisions
    const prevX = player.position.x;
    const prevY = player.position.y;
    const prevZ = player.position.z;

    player.position.x = Math.max(-WORLD_BOUND, Math.min(WORLD_BOUND, player.position.x + player.velocity.x * dt));
    player.position.z = Math.max(-WORLD_BOUND, Math.min(WORLD_BOUND, player.position.z + player.velocity.z * dt));

    const stepUpY = this.resolveHorizontalCollisions(ctx, player, ignoreIds);
    if (stepUpY > player.position.y) {
      player.position.y = stepUpY;
      if (player.velocity.y < 0) player.velocity.y = 0;
    }

    player.position.y += player.velocity.y * dt;
    this.resolveCeilingCollisions(ctx, player, prevY, ignoreIds);

    const support = this.sampleHighestSupport(ctx, player.position.x, player.position.z, player.position.y, prevY, ignoreIds);
    const snapMargin = this.grounded && player.velocity.y <= 0 ? 0.2 : 0.02;

    if (player.position.y <= support.y + snapMargin && player.velocity.y <= 0.15) {
      player.position.y = support.y;
      player.velocity.y = 0;
      this.grounded = true;
      this.surfaceMaterial = support.material;
      if (player.isGliding) {
        player.isGliding = false;
        ctx.events.emit('player:gliderToggled', { active: false });
      }
    } else {
      this.grounded = false;
    }

    this.altitudeAboveGround = Math.max(0, player.position.y - support.y);

    // 10. Water / river check
    const waterDepth = WATER_LEVEL - player.position.y;
    this.isInWater = waterDepth > 0.08;
    if (waterDepth >= 0.85) {
      if (!this.isSwimming && player.velocity.y < -6) {
        player.velocity.y *= 0.35;
      }
      this.isSwimming = true;
      this.grounded = false;
      if (player.isGliding) {
        player.isGliding = false;
        ctx.events.emit('player:gliderToggled', { active: false });
      }
    } else {
      this.isSwimming = false;
    }

    // 11. Footstep audio cadence
    const movedDist = Math.hypot(player.position.x - prevX, player.position.z - prevZ);
    if (this.grounded && !this.isSliding && movedDist > 0.001) {
      this.footstepDist += movedDist;
      const stepStride = this.isSprinting ? 2.65 : this.isCrouching ? 1.85 : 2.25;
      if (this.footstepDist >= stepStride) {
        this.footstepDist = 0;
        this.emitFootstep(ctx, player);
      }
    }

    // 12. Derive canonical CharacterAnimState
    const speedXZ = Math.hypot(player.velocity.x, player.velocity.z);
    let anim: CharacterAnimState = 'idle';
    if (player.isGliding) {
      anim = 'glide';
    } else if (options.jetpackActive) {
      anim = 'jump';
    } else if (!this.grounded && !this.isSwimming) {
      anim = player.velocity.y > 0.8 ? 'jump' : 'fall';
    } else if (this.isSliding) {
      anim = 'slide';
    } else if (this.isCrouching) {
      anim = 'crouch';
    } else if (player.isAiming && speedXZ < 2.2) {
      anim = 'aim';
    } else if (speedXZ > 11.2) {
      anim = 'sprint';
    } else if (speedXZ > 4.2) {
      anim = 'run';
    } else if (speedXZ > 0.6) {
      anim = 'walk';
    }
    player.animState = anim;
  }
}
