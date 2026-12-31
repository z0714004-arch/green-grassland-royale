import {
  GOAT_VILLAGE_SITES,
  WATER_LEVEL,
  WOLF_CASTLE_SITES,
  sampleTerrainHeight,
  sampleTerrainNormal,
  type AABB,
  type BuildPieceState,
  type CombatantState,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { sampleRampHeight, WORLD_BOUND } from './characterPhysics';
import { createVehicleVisual, type VehicleKind, type VehicleVisualRig } from './vehicleModels';

export interface VehicleSpec {
  readonly kind: VehicleKind;
  readonly labelZh: string;
  readonly maxSpeed: number;
  readonly boostMaxSpeed: number;
  readonly reverseSpeed: number;
  readonly accel: number;
  readonly boostAccel: number;
  readonly brakeDecel: number;
  readonly turnRate: number;
  readonly maxHp: number;
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly height: number;
}

const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  sheep_buggy: {
    kind: 'sheep_buggy',
    labelZh: '羊村装甲越野车',
    maxSpeed: 28,
    boostMaxSpeed: 41,
    reverseSpeed: 12,
    accel: 24,
    boostAccel: 44,
    brakeDecel: 34,
    turnRate: 2.35,
    maxHp: 460,
    halfWidth: 1.38,
    halfLength: 2.15,
    height: 2.15,
  },
  wolf_steam_car: {
    kind: 'wolf_steam_car',
    labelZh: '灰太狼蒸汽飞车',
    maxSpeed: 31,
    boostMaxSpeed: 45,
    reverseSpeed: 13,
    accel: 22,
    boostAccel: 48,
    brakeDecel: 32,
    turnRate: 2.1,
    maxHp: 540,
    halfWidth: 1.48,
    halfLength: 2.4,
    height: 2.35,
  },
};

export interface VehicleEntity {
  readonly id: string;
  readonly kind: VehicleKind;
  readonly spec: VehicleSpec;
  readonly visual: VehicleVisualRig;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  steerAngle: number;
  forwardSpeed: number;
  nitro: number;
  isBoosting: boolean;
  isDrifting: boolean;
  grounded: boolean;
  driverId: string | null;
  hp: number;
  maxHp: number;
}

const VEHICLE_ENTER_RADIUS = 4.25;
const VEHICLE_GRAVITY = -25;

export class VehicleSystem {
  private readonly vehicles = new Map<string, VehicleEntity>();
  private readonly pieceMap = new Map<string, BuildPieceState>();
  private nextVehicleSeq = 1;
  private flamePhase = 0;

  init(ctx: IWorldContext): void {
    // Auto-spawn up to 4 starter vehicles from ctx.lootAnchors (tier === 'vehicle') + scenic fallbacks
    const vehicleAnchors = ctx.lootAnchors.filter((a) => a.tier === 'vehicle');
    let spawned = 0;

    for (const anchor of vehicleAnchors) {
      if (spawned >= 4) break;
      const isWolfZone = anchor.poiId.includes('wolf');
      this.spawnVehicle(ctx, isWolfZone ? 'wolf_steam_car' : 'sheep_buggy', anchor.position);
      spawned++;
    }

    const fallbackSpawns: Array<{ kind: VehicleKind; x: number; z: number; yaw: number }> = [
      { kind: 'sheep_buggy', x: GOAT_VILLAGE_SITES.mainGate.x + 12, z: GOAT_VILLAGE_SITES.mainGate.z + 8, yaw: -0.6 },
      { kind: 'sheep_buggy', x: GOAT_VILLAGE_SITES.centralPlaza.x + 15, z: GOAT_VILLAGE_SITES.centralPlaza.z + 18, yaw: 0.4 },
      { kind: 'wolf_steam_car', x: WOLF_CASTLE_SITES.courtyard.x - 10, z: WOLF_CASTLE_SITES.courtyard.z - 6, yaw: 2.3 },
      { kind: 'wolf_steam_car', x: WOLF_CASTLE_SITES.drawbridge.x - 14, z: WOLF_CASTLE_SITES.drawbridge.z - 8, yaw: 2.6 },
    ];

    let idx = 0;
    while (spawned < 4 && idx < fallbackSpawns.length) {
      const fb = fallbackSpawns[idx++]!;
      const y = sampleTerrainHeight(fb.x, fb.z);
      const id = this.spawnVehicle(ctx, fb.kind, { x: fb.x, y, z: fb.z });
      const v = this.vehicles.get(id);
      if (v) {
        v.yaw = fb.yaw;
        this.syncVisualAndCollider(ctx, v);
      }
      spawned++;
    }
  }

  dispose(ctx: IWorldContext): void {
    for (const v of this.vehicles.values()) {
      ctx.scene.remove(v.visual.root);
      v.visual.dispose();
      ctx.collisions.unregister(v.id);
    }
    this.vehicles.clear();
  }

  getVehicle(id: string): VehicleEntity | undefined {
    return this.vehicles.get(id);
  }

  getAllVehicles(): readonly VehicleEntity[] {
    return [...this.vehicles.values()];
  }

  spawnVehicle(ctx: IWorldContext, kind: VehicleKind, position: Vec3): string {
    const spec = VEHICLE_SPECS[kind];
    const id = `vehicle-${kind}-${this.nextVehicleSeq++}`;
    const groundY = sampleTerrainHeight(position.x, position.z);
    const spawnY = Math.max(position.y, groundY);

    const visual = createVehicleVisual(kind);
    ctx.scene.add(visual.root);

    const entity: VehicleEntity = {
      id,
      kind,
      spec,
      visual,
      position: { x: position.x, y: spawnY, z: position.z },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      roll: 0,
      steerAngle: 0,
      forwardSpeed: 0,
      nitro: 100,
      isBoosting: false,
      isDrifting: false,
      grounded: true,
      driverId: null,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
    };

    this.vehicles.set(id, entity);
    this.syncVisualAndCollider(ctx, entity);
    return id;
  }

  findNearestVehicle(pos: Vec3): { vehicle: VehicleEntity; distance: number } | null {
    let best: { vehicle: VehicleEntity; distance: number } | null = null;
    for (const v of this.vehicles.values()) {
      if (v.driverId !== null) continue;
      const dist = Math.hypot(
        pos.x - v.position.x,
        pos.y - v.position.y,
        pos.z - v.position.z,
      );
      if (dist <= VEHICLE_ENTER_RADIUS && (!best || dist < best.distance)) {
        best = { vehicle: v, distance: dist };
      }
    }
    return best;
  }

  enterVehicle(ctx: IWorldContext, player: CombatantState, vehicleId: string): boolean {
    const v = this.vehicles.get(vehicleId);
    if (!v || v.driverId !== null) return false;

    v.driverId = player.id;
    player.inVehicleId = v.id;
    player.isGliding = false;
    player.isAiming = false;
    player.isBuildingMode = false;
    player.yaw = v.yaw;
    this.syncPlayerToSeat(player, v);

    ctx.events.emit('vehicle:entered', { combatantId: player.id, vehicleId: v.id });
    ctx.events.emit('audio:play', { id: 'ui_click', position: { ...v.position }, pitch: 1.1 });
    ctx.events.emit('hud:toast', {
      text: `驾驶 ${v.spec.labelZh} — WASD 驾驶 | Shift 氮气 | Space 漂移 | E 下车`,
      tone: 'info',
    });
    return true;
  }

  exitVehicle(ctx: IWorldContext, player: CombatantState): boolean {
    if (!player.inVehicleId) return false;
    const v = this.vehicles.get(player.inVehicleId);
    const vehicleId = player.inVehicleId;
    player.inVehicleId = null;

    if (v) {
      v.driverId = null;
      v.isBoosting = false;
      v.isDrifting = false;
      for (const flame of v.visual.boostFlames) flame.visible = false;

      // Pick a clear exit spot (left -> right -> roof) so player never gets trapped in a wall
      const cosY = Math.cos(v.yaw);
      const sinY = Math.sin(v.yaw);
      const candidates: Vec3[] = [
        { x: v.position.x - cosY * (v.spec.halfWidth + 1.05), y: v.position.y + 0.35, z: v.position.z + sinY * (v.spec.halfWidth + 1.05) },
        { x: v.position.x + cosY * (v.spec.halfWidth + 1.05), y: v.position.y + 0.35, z: v.position.z - sinY * (v.spec.halfWidth + 1.05) },
        { x: v.position.x, y: v.position.y + v.spec.height + 0.3, z: v.position.z },
      ];

      let chosen = candidates[0]!;
      for (const cand of candidates) {
        const probe: AABB = {
          minX: cand.x - 0.4,
          maxX: cand.x + 0.4,
          minY: cand.y + 0.1,
          maxY: cand.y + 1.7,
          minZ: cand.z - 0.4,
          maxZ: cand.z + 0.4,
        };
        const blockers = ctx.collisions.queryAABB(probe).filter(
          (c) => c.id !== v.id && (c.tag === 'building_static' || c.tag === 'building_player' || c.tag === 'destructible_prop'),
        );
        if (blockers.length === 0) {
          chosen = cand;
          break;
        }
      }

      const exitGround = sampleTerrainHeight(chosen.x, chosen.z);
      player.position.x = chosen.x;
      player.position.y = Math.max(chosen.y, exitGround);
      player.position.z = chosen.z;
      player.velocity.x = v.velocity.x * 0.4;
      player.velocity.y = 3.2;
      player.velocity.z = v.velocity.z * 0.4;
    }

    ctx.events.emit('vehicle:exited', { combatantId: player.id, vehicleId });
    ctx.events.emit('audio:play', { id: 'ui_click', position: { ...player.position }, pitch: 0.9 });
    return true;
  }

  applyImpulseToVehicle(vehicleId: string, impulse: Vec3): void {
    const v = this.vehicles.get(vehicleId);
    if (!v) return;
    v.velocity.x += impulse.x * 0.7;
    v.velocity.y += impulse.y * 0.7;
    v.velocity.z += impulse.z * 0.7;
    v.grounded = false;
  }

  private syncPlayerToSeat(player: CombatantState, v: VehicleEntity): void {
    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const sx = v.visual.seatOffset.x;
    const sz = v.visual.seatOffset.z;
    player.position.x = v.position.x + sx * cosY + sz * sinY;
    player.position.y = v.position.y + v.visual.seatOffset.y;
    player.position.z = v.position.z - sx * sinY + sz * cosY;
    player.velocity.x = v.velocity.x;
    player.velocity.y = v.velocity.y;
    player.velocity.z = v.velocity.z;
    player.animState = 'crouch';
  }

  private computeVehicleAABB(v: VehicleEntity): AABB {
    const cos = Math.abs(Math.cos(v.yaw));
    const sin = Math.abs(Math.sin(v.yaw));
    const ex = v.spec.halfWidth * cos + v.spec.halfLength * sin;
    const ez = v.spec.halfWidth * sin + v.spec.halfLength * cos;
    return {
      minX: v.position.x - ex,
      maxX: v.position.x + ex,
      minY: v.position.y,
      maxY: v.position.y + v.spec.height,
      minZ: v.position.z - ez,
      maxZ: v.position.z + ez,
    };
  }

  private syncVisualAndCollider(ctx: IWorldContext, v: VehicleEntity): void {
    v.visual.root.position.set(v.position.x, v.position.y, v.position.z);
    v.visual.root.rotation.order = 'YXZ';
    v.visual.root.rotation.y = v.yaw;
    v.visual.root.rotation.x = v.pitch;
    v.visual.root.rotation.z = v.roll;

    for (const pivot of v.visual.frontWheelPivots) {
      pivot.rotation.y = v.steerAngle * 0.52;
    }

    ctx.collisions.register({
      id: v.id,
      tag: 'vehicle',
      aabb: this.computeVehicleAABB(v),
      destructible: true,
      hp: v.hp,
      maxHp: v.maxHp,
      material: 'metal',
      ownerWindow: 'w05',
      userData: { vehicleKind: v.kind },
    });
  }

  private sampleVehicleSupport(ctx: IWorldContext, v: VehicleEntity, prevY: number): number {
    let supportY = sampleTerrainHeight(v.position.x, v.position.z);
    const radius = Math.max(v.spec.halfWidth, v.spec.halfLength) * 0.72;
    const query: AABB = {
      minX: v.position.x - radius,
      maxX: v.position.x + radius,
      minY: supportY - 1,
      maxY: Math.max(v.position.y, prevY) + 1.4,
      minZ: v.position.z - radius,
      maxZ: v.position.z + radius,
    };
    const hits = ctx.collisions.queryAABB(query);
    for (const c of hits) {
      if (c.id === v.id) continue;
      if (c.tag !== 'building_static' && c.tag !== 'building_player') continue;
      const rampY = sampleRampHeight(c, v.position.x, v.position.z, this.pieceMap);
      if (rampY !== null) {
        if (rampY <= Math.max(v.position.y, prevY) + 1.25 && rampY > supportY) {
          supportY = rampY;
        }
      } else if (c.aabb.maxY <= prevY + 0.9 && c.aabb.maxY > supportY) {
        supportY = c.aabb.maxY;
      }
    }
    return supportY;
  }

  private resolveVehicleObstacles(ctx: IWorldContext, v: VehicleEntity): void {
    const radius = v.spec.halfWidth * 1.15;
    const query: AABB = {
      minX: v.position.x - radius - 0.3,
      maxX: v.position.x + radius + 0.3,
      minY: v.position.y + 0.5,
      maxY: v.position.y + v.spec.height - 0.2,
      minZ: v.position.z - radius - 0.3,
      maxZ: v.position.z + radius + 0.3,
    };
    const hits = ctx.collisions.queryAABB(query);
    for (const c of hits) {
      if (c.id === v.id) continue;
      if (
        c.tag !== 'building_static' &&
        c.tag !== 'building_player' &&
        c.tag !== 'destructible_prop' &&
        c.tag !== 'vehicle'
      ) {
        continue;
      }

      // Allow driving up ramps!
      const rampY = sampleRampHeight(c, v.position.x, v.position.z, this.pieceMap);
      if (rampY !== null && v.position.y + 1.25 >= rampY) {
        continue;
      }
      if (c.aabb.maxY <= v.position.y + 0.85) continue;

      const cx = Math.max(c.aabb.minX, Math.min(v.position.x, c.aabb.maxX));
      const cz = Math.max(c.aabb.minZ, Math.min(v.position.z, c.aabb.maxZ));
      const dx = v.position.x - cx;
      const dz = v.position.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq >= radius * radius) continue;

      const speed = Math.hypot(v.velocity.x, v.velocity.z);
      // High-speed ramming smashes destructible props and player builds!
      if (speed > 14 && (c.tag === 'building_player' || c.tag === 'destructible_prop')) {
        const ramDamage = Math.round(speed * 4.5);
        if (c.tag === 'building_player') {
          ctx.services.building?.damagePiece(c.id, ramDamage);
        } else {
          ctx.collisions.damageCollider(c.id, ramDamage);
        }
        if (v.driverId) {
          ctx.events.emit('camera:shake', { intensity: 0.38, durationSec: 0.22 });
        }
      }

      const dist = Math.sqrt(distSq);
      let nx = 1;
      let nz = 0;
      let push = radius;
      if (dist > 1e-4) {
        nx = dx / dist;
        nz = dz / dist;
        push = radius - dist;
      }
      v.position.x += nx * push;
      v.position.z += nz * push;

      const vn = v.velocity.x * nx + v.velocity.z * nz;
      if (vn < 0) {
        v.velocity.x -= vn * nx * 1.25;
        v.velocity.z -= vn * nz * 1.25;
        v.forwardSpeed *= 0.65;
      }
    }
  }

  update(ctx: IWorldContext, player: CombatantState, dt: number): void {
    this.flamePhase += dt * 30;
    this.pieceMap.clear();
    const pieces = ctx.services.building?.getAllPieces();
    if (pieces) {
      for (const p of pieces) {
        if (p.kind === 'ramp') this.pieceMap.set(p.id, p);
      }
    }

    const destroyedIds: string[] = [];

    for (const v of this.vehicles.values()) {
      // Sync HP if external weapon/explosion damaged our registered collider
      const col = ctx.collisions.get(v.id);
      if (col && col.hp !== undefined) {
        v.hp = col.hp;
      }
      if (!col || v.hp <= 0) {
        destroyedIds.push(v.id);
        continue;
      }

      const isPlayerDriving = v.driverId === player.id && player.inVehicleId === v.id;
      let throttle = 0;
      let steerInput = 0;
      let wantsBoost = false;
      let handbrake = false;

      if (isPlayerDriving) {
        if (ctx.input.isDown('KeyW')) throttle += 1;
        if (ctx.input.isDown('KeyS')) throttle -= 1;
        if (ctx.input.isDown('KeyA')) steerInput += 1;
        if (ctx.input.isDown('KeyD')) steerInput -= 1;
        wantsBoost =
          (ctx.input.isDown('ShiftLeft') || ctx.input.isDown('ShiftRight')) &&
          v.nitro > 4 &&
          throttle >= 0;
        handbrake = ctx.input.isDown('Space');
      }

      v.isBoosting = wantsBoost;
      v.isDrifting = handbrake && Math.abs(v.forwardSpeed) > 6 && v.grounded;

      // Nitro tank management
      if (v.isBoosting) {
        if (!ctx.sandboxSettings.infiniteAmmo) {
          v.nitro = Math.max(0, v.nitro - 32 * dt);
        }
      } else {
        v.nitro = Math.min(100, v.nitro + 18 * dt);
      }

      // Forward & right basis vectors (yaw=0 faces -Z)
      const fwdX = -Math.sin(v.yaw);
      const fwdZ = -Math.cos(v.yaw);
      const rightX = Math.cos(v.yaw);
      const rightZ = -Math.sin(v.yaw);

      // Project current horizontal velocity onto forward & lateral axes
      let fwdVel = v.velocity.x * fwdX + v.velocity.z * fwdZ;
      let latVel = v.velocity.x * rightX + v.velocity.z * rightZ;

      const inWater = v.position.y < WATER_LEVEL - 0.15;
      const waterPenalty = inWater ? 0.62 : 1.0;

      if (v.grounded) {
        if (v.isBoosting) {
          fwdVel += v.spec.boostAccel * waterPenalty * dt;
        } else if (throttle > 0) {
          fwdVel += v.spec.accel * waterPenalty * dt;
        } else if (throttle < 0) {
          if (fwdVel > 1.5) {
            fwdVel = Math.max(0, fwdVel - v.spec.brakeDecel * dt);
          } else {
            fwdVel -= v.spec.accel * 0.62 * waterPenalty * dt;
          }
        } else {
          // Rolling resistance
          fwdVel *= Math.max(0, 1 - (isPlayerDriving ? 1.8 : 4.2) * dt);
          if (Math.abs(fwdVel) < 0.08) fwdVel = 0;
        }

        if (handbrake) {
          fwdVel *= Math.max(0, 1 - 1.65 * dt);
        }

        const topSpeed = (v.isBoosting ? v.spec.boostMaxSpeed : v.spec.maxSpeed) * waterPenalty;
        fwdVel = Math.max(-v.spec.reverseSpeed * waterPenalty, Math.min(topSpeed, fwdVel));

        // Steering scaled by speed
        const speedFactor = Math.min(1, Math.abs(fwdVel) / 7.5);
        const dirSign = fwdVel >= -0.2 ? 1 : -1;
        const driftTurnMult = v.isDrifting ? 1.48 : 1.0;
        v.steerAngle += (steerInput - v.steerAngle) * Math.min(1, dt * 10);
        v.yaw += v.steerAngle * v.spec.turnRate * driftTurnMult * speedFactor * dirSign * dt;

        // Lateral grip (lower grip during handbrake drift!)
        const lateralGrip = v.isDrifting ? 2.4 : 9.5;
        latVel *= Math.max(0, 1 - lateralGrip * dt);

        const newFwdX = -Math.sin(v.yaw);
        const newFwdZ = -Math.cos(v.yaw);
        const newRightX = Math.cos(v.yaw);
        const newRightZ = -Math.sin(v.yaw);
        v.velocity.x = newFwdX * fwdVel + newRightX * latVel;
        v.velocity.z = newFwdZ * fwdVel + newRightZ * latVel;
      } else {
        // Gentle air steer control
        v.steerAngle += (steerInput - v.steerAngle) * Math.min(1, dt * 6);
        v.yaw += v.steerAngle * 0.55 * dt;
      }

      v.forwardSpeed = fwdVel;

      // Gravity & vertical integration
      const prevY = v.position.y;
      v.velocity.y = Math.max(-44, v.velocity.y + VEHICLE_GRAVITY * ctx.sandboxSettings.gravityScale * dt);

      v.position.x = Math.max(-WORLD_BOUND + 5, Math.min(WORLD_BOUND - 5, v.position.x + v.velocity.x * dt));
      v.position.z = Math.max(-WORLD_BOUND + 5, Math.min(WORLD_BOUND - 5, v.position.z + v.velocity.z * dt));
      v.position.y += v.velocity.y * dt;

      const supportY = this.sampleVehicleSupport(ctx, v, prevY);
      if (v.position.y <= supportY + (v.grounded && v.velocity.y <= 0 ? 0.35 : 0.04) && v.velocity.y <= 0.5) {
        // Launch off steep terrain crests or ramps if moving fast!
        const prevSlopeVy = (supportY - prevY) / Math.max(0.008, dt);
        v.position.y = supportY;
        if (!v.grounded && v.velocity.y < -10 && isPlayerDriving) {
          ctx.events.emit('camera:shake', { intensity: 0.25, durationSec: 0.18 });
        }
        v.velocity.y = Math.max(0, Math.min(11, prevSlopeVy > 3.5 && fwdVel > 15 ? prevSlopeVy * 0.65 : 0));
        v.grounded = v.velocity.y <= 0.2;
      } else {
        v.grounded = false;
      }

      this.resolveVehicleObstacles(ctx, v);

      // Chassis slope alignment (pitch & roll) + boost squat
      if (v.grounded) {
        const n = sampleTerrainNormal(v.position.x, v.position.z, 1.4);
        const curFwdX = -Math.sin(v.yaw);
        const curFwdZ = -Math.cos(v.yaw);
        const curRightX = Math.cos(v.yaw);
        const curRightZ = -Math.sin(v.yaw);
        const slopePitch = Math.asin(Math.max(-0.55, Math.min(0.55, -(n.x * curFwdX + n.z * curFwdZ))));
        const slopeRoll = Math.asin(Math.max(-0.45, Math.min(0.45, n.x * curRightX + n.z * curRightZ)));
        const boostSquat = v.isBoosting ? 0.05 : 0;
        const turnLean = -v.steerAngle * Math.min(1, Math.abs(fwdVel) / 22) * 0.08;
        v.pitch += (slopePitch + boostSquat - v.pitch) * Math.min(1, dt * 8);
        v.roll += (slopeRoll + turnLean - v.roll) * Math.min(1, dt * 8);
      } else {
        const airPitch = Math.max(-0.45, Math.min(0.45, v.velocity.y * 0.03));
        v.pitch += (airPitch - v.pitch) * Math.min(1, dt * 4);
        v.roll *= Math.max(0, 1 - dt * 3);
      }

      // Spin all 4 wheels proportionally to forward speed
      const wheelSpin = -(fwdVel * dt) / 0.58;
      for (const wheel of v.visual.wheelMeshes) {
        wheel.rotation.x += wheelSpin;
      }

      // Animate turbo boost flames
      const flameScale = 0.82 + Math.sin(this.flamePhase) * 0.28;
      for (const flame of v.visual.boostFlames) {
        flame.visible = v.isBoosting;
        if (v.isBoosting) {
          flame.scale.set(1, 1, flameScale);
        }
      }

      this.syncVisualAndCollider(ctx, v);

      if (isPlayerDriving) {
        this.syncPlayerToSeat(player, v);
      }
    }

    // Handle destroyed vehicles safely
    for (const id of destroyedIds) {
      const v = this.vehicles.get(id);
      if (!v) continue;
      if (v.driverId === player.id && player.inVehicleId === v.id) {
        this.exitVehicle(ctx, player);
      }
      ctx.events.emit('combat:explosion', {
        sourceId: v.id,
        center: { ...v.position },
        radius: 6.5,
        damage: 45,
        buildingDamage: 120,
      });
      ctx.scene.remove(v.visual.root);
      v.visual.dispose();
      ctx.collisions.unregister(v.id);
      this.vehicles.delete(id);
    }
  }
}
