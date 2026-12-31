import * as THREE from 'three';
import {
  GOAT_VILLAGE_SITES,
  POI_BY_ID,
  sampleTerrainHeight,
  type CombatantState,
  type IWorldContext,
  type LaunchPadAnchor,
  type Vec3,
  type ZiplineAnchor,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

const LAUNCH_PAD_RADIUS = 2.35;
const LAUNCH_PAD_VERTICAL_TOL = 1.9;
const LAUNCH_PAD_COOLDOWN_SEC = 0.75;

const ZIPLINE_GRAB_RADIUS = 3.6;
const ZIPLINE_SPEED = 21.5;
const ZIPLINE_HANG_OFFSET = 1.85;

const JETPACK_MAX_FUEL = 100;
const JETPACK_DRAIN_PER_SEC = 36;
const JETPACK_RECHARGE_AIR_PER_SEC = 24;
const JETPACK_RECHARGE_GROUND_PER_SEC = 40;
const JETPACK_MIN_START_FUEL = 8;
const JETPACK_MAX_ASCENT = 11.8;

const GRAPPLE_MAX_RANGE = 54;
const GRAPPLE_REEL_SPEED = 29;
const GRAPPLE_RELEASE_DIST = 2.7;
const GRAPPLE_MAX_DURATION = 1.85;

interface ZiplineRideState {
  active: boolean;
  anchor: ZiplineAnchor | null;
  t: number;
  direction: 1 | -1;
  length: number;
}

interface GrappleState {
  active: boolean;
  anchor: Vec3;
  elapsed: number;
}

interface ExhaustPuff {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface NearestZiplineMatch {
  anchor: ZiplineAnchor;
  distance: number;
  t: number;
}

function closestPointOnSegment(p: Vec3, a: Vec3, b: Vec3): { t: number; point: Vec3; dist: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) {
    return { t: 0, point: { ...a }, dist: Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) };
  }
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq));
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  const cz = a.z + abz * t;
  return {
    t,
    point: { x: cx, y: cy, z: cz },
    dist: Math.hypot(p.x - cx, p.y - cy, p.z - cz),
  };
}

export class MobilityGadgetsSystem {
  jetpackFuel = JETPACK_MAX_FUEL;
  readonly jetpackMaxFuel = JETPACK_MAX_FUEL;
  jetpackActive = false;

  readonly zipline: ZiplineRideState = {
    active: false,
    anchor: null,
    t: 0,
    direction: 1,
    length: 1,
  };

  readonly grapple: GrappleState = {
    active: false,
    anchor: { x: 0, y: 0, z: 0 },
    elapsed: 0,
  };

  private jetpackRegenDelay = 0;
  private exhaustSpawnTimer = 0;
  private readonly padCooldowns = new Map<string, number>();

  private rootGroup: THREE.Group | null = null;
  private readonly ziplineVisuals = new Map<string, THREE.Group>();
  private readonly padVisuals = new Map<string, THREE.Mesh>();
  private grappleRopeMesh: THREE.Mesh | null = null;
  private grappleTipMesh: THREE.Mesh | null = null;
  private trolleyMesh: THREE.Mesh | null = null;
  private readonly exhaustPool: ExhaustPuff[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  // Scratch vectors to avoid per-frame allocations
  private readonly vA = new THREE.Vector3();
  private readonly vB = new THREE.Vector3();
  private readonly vMid = new THREE.Vector3();
  private readonly vDir = new THREE.Vector3();
  private readonly vUp = new THREE.Vector3(0, 1, 0);
  private readonly rayIgnore = new Set<string>();

  init(ctx: IWorldContext): void {
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'w05-mobility-gadgets-root';
    ctx.scene.add(this.rootGroup);

    // Seed fallback world mobility toys ONLY if W01/W02/W03 did not populate any yet
    if (ctx.launchPads.length === 0) {
      const plaza = GOAT_VILLAGE_SITES.centralPlaza;
      const pad1X = plaza.x + 18;
      const pad1Z = plaza.z + 6;
      const meadow = POI_BY_ID.central_meadow.center;
      const pad2X = meadow.x + 10;
      const pad2Z = meadow.z - 8;

      ctx.launchPads.push(
        {
          id: 'w05-fallback-pad-village',
          position: { x: pad1X, y: sampleTerrainHeight(pad1X, pad1Z), z: pad1Z },
          impulse: { x: 8, y: 26, z: 6 },
          ownerWindow: 'w05',
        },
        {
          id: 'w05-fallback-pad-meadow',
          position: { x: pad2X, y: sampleTerrainHeight(pad2X, pad2Z), z: pad2Z },
          impulse: { x: 10, y: 28, z: -6 },
          ownerWindow: 'w05',
        },
      );
    }

    if (ctx.ziplineAnchors.length === 0) {
      const sX = -82;
      const sZ = -48;
      const eX = 18;
      const eZ = -18;
      ctx.ziplineAnchors.push({
        id: 'w05-fallback-zipline-river',
        start: { x: sX, y: sampleTerrainHeight(sX, sZ) + 6.5, z: sZ },
        end: { x: eX, y: sampleTerrainHeight(eX, eZ) + 6.2, z: eZ },
        ownerWindow: 'w05',
      });
    }

    // Grapple rope & hook tip meshes
    const ropeGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 6);
    const tipGeo = new THREE.OctahedronGeometry(0.26, 0);
    const trolleyGeo = new THREE.TorusGeometry(0.28, 0.08, 8, 14);
    const exhaustGeo = new THREE.SphereGeometry(0.22, 8, 6);
    this.ownedGeometries.push(ropeGeo, tipGeo, trolleyGeo, exhaustGeo);

    const ropeMat = getStylizedMaterial('w05-grapple-rope', {
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.5,
    });
    const tipMat = getStylizedMaterial('w05-grapple-tip', {
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.7,
    });
    const trolleyMat = getStylizedMaterial('w05-zipline-trolley', {
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.8,
    });
    const exhaustMat = getStylizedMaterial('w05-jetpack-exhaust', {
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 1.15,
      roughness: 0.4,
      transparent: true,
      opacity: 0.85,
    });

    this.grappleRopeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    this.grappleRopeMesh.visible = false;
    this.rootGroup.add(this.grappleRopeMesh);

    this.grappleTipMesh = new THREE.Mesh(tipGeo, tipMat);
    this.grappleTipMesh.visible = false;
    this.rootGroup.add(this.grappleTipMesh);

    this.trolleyMesh = new THREE.Mesh(trolleyGeo, trolleyMat);
    this.trolleyMesh.visible = false;
    this.rootGroup.add(this.trolleyMesh);

    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(exhaustGeo, exhaustMat);
      mesh.visible = false;
      this.rootGroup.add(mesh);
      this.exhaustPool.push({ mesh, life: 0, maxLife: 0.34, vx: 0, vy: 0, vz: 0 });
    }

    this.syncAnchorVisuals(ctx);
  }

  dispose(ctx: IWorldContext): void {
    if (this.rootGroup) {
      ctx.scene.remove(this.rootGroup);
      this.rootGroup = null;
    }
    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    this.ownedGeometries.length = 0;
    this.ziplineVisuals.clear();
    this.padVisuals.clear();
    this.exhaustPool.length = 0;
    this.grappleRopeMesh = null;
    this.grappleTipMesh = null;
    this.trolleyMesh = null;
  }

  resetState(): void {
    this.jetpackFuel = JETPACK_MAX_FUEL;
    this.jetpackActive = false;
    this.jetpackRegenDelay = 0;
    this.zipline.active = false;
    this.zipline.anchor = null;
    this.grapple.active = false;
    if (this.grappleRopeMesh) this.grappleRopeMesh.visible = false;
    if (this.grappleTipMesh) this.grappleTipMesh.visible = false;
    if (this.trolleyMesh) this.trolleyMesh.visible = false;
  }

  private createZiplineVisual(anchor: ZiplineAnchor): THREE.Group {
    const group = new THREE.Group();
    group.name = `w05-zipline-${anchor.id}`;

    const cableMat = getStylizedMaterial('w05-zipline-cable', {
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.3,
    });
    const pylonMat = getStylizedMaterial('w05-zipline-pylon', {
      color: 0xf59e0b,
      metalness: 0.4,
      roughness: 0.5,
    });
    const ringMat = getStylizedMaterial('w05-zipline-ring', {
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    const dx = anchor.end.x - anchor.start.x;
    const dy = anchor.end.y - anchor.start.y;
    const dz = anchor.end.z - anchor.start.z;
    const length = Math.max(0.5, Math.hypot(dx, dy, dz));

    const cableGeo = new THREE.CylinderGeometry(0.055, 0.055, length, 8);
    this.ownedGeometries.push(cableGeo);
    const cableMesh = new THREE.Mesh(cableGeo, cableMat);
    cableMesh.position.set(
      (anchor.start.x + anchor.end.x) * 0.5,
      (anchor.start.y + anchor.end.y) * 0.5,
      (anchor.start.z + anchor.end.z) * 0.5,
    );
    this.vDir.set(dx / length, dy / length, dz / length);
    cableMesh.quaternion.setFromUnitVectors(this.vUp, this.vDir);
    group.add(cableMesh);

    const ringGeo = new THREE.TorusGeometry(0.45, 0.09, 8, 16);
    this.ownedGeometries.push(ringGeo);

    for (const pt of [anchor.start, anchor.end]) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(pt.x, pt.y, pt.z);
      group.add(ring);

      const groundY = sampleTerrainHeight(pt.x, pt.z);
      const postH = Math.max(1.2, pt.y - groundY);
      const postGeo = new THREE.CylinderGeometry(0.16, 0.22, postH, 8);
      this.ownedGeometries.push(postGeo);
      const post = new THREE.Mesh(postGeo, pylonMat);
      post.position.set(pt.x, groundY + postH * 0.5, pt.z);
      post.castShadow = true;
      group.add(post);
    }

    return group;
  }

  private createLaunchPadVisual(pad: LaunchPadAnchor): THREE.Mesh {
    const padGeo = new THREE.CylinderGeometry(1.75, 1.95, 0.22, 18);
    this.ownedGeometries.push(padGeo);
    const padMat = getStylizedMaterial('w05-launch-pad-glow', {
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.72,
      roughness: 0.3,
      metalness: 0.5,
    });
    const mesh = new THREE.Mesh(padGeo, padMat);
    mesh.name = `w05-pad-${pad.id}`;
    mesh.position.set(pad.position.x, pad.position.y + 0.11, pad.position.z);
    mesh.receiveShadow = true;
    return mesh;
  }

  syncAnchorVisuals(ctx: IWorldContext): void {
    if (!this.rootGroup) return;
    for (const anchor of ctx.ziplineAnchors) {
      if (!this.ziplineVisuals.has(anchor.id)) {
        const visual = this.createZiplineVisual(anchor);
        this.ziplineVisuals.set(anchor.id, visual);
        this.rootGroup.add(visual);
      }
    }
    for (const pad of ctx.launchPads) {
      if (!this.padVisuals.has(pad.id)) {
        const visual = this.createLaunchPadVisual(pad);
        this.padVisuals.set(pad.id, visual);
        this.rootGroup.add(visual);
      }
    }
  }

  private spawnExhaustPuff(x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    for (const p of this.exhaustPool) {
      if (p.life <= 0) {
        p.life = 0.32;
        p.maxLife = 0.32;
        p.mesh.position.set(x, y, z);
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.mesh.scale.setScalar(0.8);
        p.mesh.visible = true;
        return;
      }
    }
  }

  private updateExhaustPool(dt: number): void {
    for (const p of this.exhaustPool) {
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
      p.mesh.scale.setScalar(0.8 + t * 1.1);
    }
  }

  findNearestZipline(ctx: IWorldContext, pos: Vec3): NearestZiplineMatch | null {
    let best: NearestZiplineMatch | null = null;
    const grabProbe: Vec3 = { x: pos.x, y: pos.y + 1.35, z: pos.z };

    for (const anchor of ctx.ziplineAnchors) {
      const seg = closestPointOnSegment(grabProbe, anchor.start, anchor.end);
      const distStart = Math.hypot(grabProbe.x - anchor.start.x, grabProbe.y - anchor.start.y, grabProbe.z - anchor.start.z);
      const distEnd = Math.hypot(grabProbe.x - anchor.end.x, grabProbe.y - anchor.end.y, grabProbe.z - anchor.end.z);
      const dist = Math.min(seg.dist, distStart, distEnd);
      if (dist <= ZIPLINE_GRAB_RADIUS && (!best || dist < best.distance)) {
        best = { anchor, distance: dist, t: seg.t };
      }
    }
    return best;
  }

  tryAttachZipline(ctx: IWorldContext, player: CombatantState): boolean {
    const match = this.findNearestZipline(ctx, player.position);
    if (!match) return false;

    const { anchor, t } = match;
    const length = Math.max(
      1,
      Math.hypot(
        anchor.end.x - anchor.start.x,
        anchor.end.y - anchor.start.y,
        anchor.end.z - anchor.start.z,
      ),
    );

    this.zipline.active = true;
    this.zipline.anchor = anchor;
    this.zipline.t = t;
    this.zipline.direction = t > 0.55 ? -1 : 1;
    this.zipline.length = length;

    this.grapple.active = false;
    this.jetpackActive = false;
    if (player.isGliding) {
      player.isGliding = false;
      ctx.events.emit('player:gliderToggled', { active: false });
    }
    ctx.events.emit('audio:play', { id: 'ui_click', position: { ...player.position }, pitch: 1.45 });
    return true;
  }

  detachZipline(ctx: IWorldContext, player: CombatantState, jumpBoost: boolean): void {
    if (!this.zipline.active) return;
    this.zipline.active = false;
    this.zipline.anchor = null;
    if (this.trolleyMesh) this.trolleyMesh.visible = false;
    if (jumpBoost) {
      player.velocity.y = Math.max(player.velocity.y, 10.4);
      ctx.events.emit('audio:play', { id: 'jump', position: { ...player.position }, pitch: 1.15 });
    }
  }

  updateZiplineRide(ctx: IWorldContext, player: CombatantState, dt: number): boolean {
    if (!this.zipline.active || !this.zipline.anchor) return false;

    if (ctx.input.wasPressed('Space')) {
      this.detachZipline(ctx, player, true);
      return false;
    }

    const anchor = this.zipline.anchor;
    const stepT = (ZIPLINE_SPEED * dt) / this.zipline.length;
    this.zipline.t += this.zipline.direction * stepT;

    const dx = anchor.end.x - anchor.start.x;
    const dy = anchor.end.y - anchor.start.y;
    const dz = anchor.end.z - anchor.start.z;
    const dirSign = this.zipline.direction;

    player.velocity.x = (dx / this.zipline.length) * ZIPLINE_SPEED * dirSign;
    player.velocity.y = (dy / this.zipline.length) * ZIPLINE_SPEED * dirSign;
    player.velocity.z = (dz / this.zipline.length) * ZIPLINE_SPEED * dirSign;

    const clampedT = Math.max(0, Math.min(1, this.zipline.t));
    const cableX = anchor.start.x + dx * clampedT;
    const cableY = anchor.start.y + dy * clampedT;
    const cableZ = anchor.start.z + dz * clampedT;

    player.position.x = cableX;
    player.position.y = cableY - ZIPLINE_HANG_OFFSET;
    player.position.z = cableZ;
    player.animState = 'glide';

    if (this.trolleyMesh) {
      this.trolleyMesh.visible = true;
      this.trolleyMesh.position.set(cableX, cableY, cableZ);
      this.trolleyMesh.rotation.z += dt * 12;
    }

    this.exhaustSpawnTimer += dt;
    if (this.exhaustSpawnTimer >= 0.06) {
      this.exhaustSpawnTimer = 0;
      this.spawnExhaustPuff(
        cableX,
        cableY - 0.1,
        cableZ,
        -player.velocity.x * 0.15 + (Math.random() - 0.5) * 2,
        -1.5,
        -player.velocity.z * 0.15 + (Math.random() - 0.5) * 2,
      );
    }

    if (this.zipline.t <= 0 || this.zipline.t >= 1) {
      this.zipline.active = false;
      this.zipline.anchor = null;
      if (this.trolleyMesh) this.trolleyMesh.visible = false;
      player.velocity.y = Math.max(player.velocity.y, 5.5);
      return false;
    }

    return true;
  }

  checkLaunchPads(
    ctx: IWorldContext,
    player: CombatantState,
    dt: number,
    onLaunched: () => void,
  ): boolean {
    for (const [id, cd] of this.padCooldowns) {
      if (cd - dt <= 0) this.padCooldowns.delete(id);
      else this.padCooldowns.set(id, cd - dt);
    }

    if (this.zipline.active || player.inVehicleId) return false;

    for (const pad of ctx.launchPads) {
      if (this.padCooldowns.has(pad.id)) continue;
      const dx = player.position.x - pad.position.x;
      const dz = player.position.z - pad.position.z;
      const dy = Math.abs(player.position.y - pad.position.y);
      if (dx * dx + dz * dz <= LAUNCH_PAD_RADIUS * LAUNCH_PAD_RADIUS && dy <= LAUNCH_PAD_VERTICAL_TOL) {
        this.padCooldowns.set(pad.id, LAUNCH_PAD_COOLDOWN_SEC);

        player.velocity.x += pad.impulse.x;
        player.velocity.y = Math.max(pad.impulse.y, 20);
        player.velocity.z += pad.impulse.z;
        player.position.y = Math.max(player.position.y, pad.position.y + 0.4);
        player.isGliding = true;
        this.grapple.active = false;
        onLaunched();

        ctx.events.emit('launch:triggered', {
          combatantId: player.id,
          impulse: { ...pad.impulse },
        });
        ctx.events.emit('player:gliderToggled', { active: true });
        ctx.events.emit('audio:play', { id: 'launch_pad', position: { ...pad.position } });
        ctx.events.emit('camera:shake', { intensity: 0.34, durationSec: 0.25 });
        return true;
      }
    }

    return false;
  }

  triggerGrapple(ctx: IWorldContext, player: CombatantState, origin: Vec3, direction: Vec3): boolean {
    const len = Math.hypot(direction.x, direction.y, direction.z) || 1;
    const dir: Vec3 = { x: direction.x / len, y: direction.y / len, z: direction.z / len };

    // Raycast colliders (ignoring characters/triggers/water)
    this.rayIgnore.clear();
    let hitPoint: Vec3 | null = null;
    for (let i = 0; i < 4; i++) {
      const hit = ctx.collisions.raycast(origin, dir, GRAPPLE_MAX_RANGE, this.rayIgnore);
      if (!hit) break;
      if (hit.collider.tag === 'character' || hit.collider.tag === 'trigger' || hit.collider.tag === 'water') {
        this.rayIgnore.add(hit.collider.id);
        continue;
      }
      hitPoint = hit.point;
      break;
    }

    // Fallback: march along ray to latch onto hills/cliffs terrain
    if (!hitPoint) {
      for (let d = 3; d <= GRAPPLE_MAX_RANGE; d += 1.8) {
        const px = origin.x + dir.x * d;
        const py = origin.y + dir.y * d;
        const pz = origin.z + dir.z * d;
        const ty = sampleTerrainHeight(px, pz);
        if (py <= ty + 0.25) {
          hitPoint = { x: px, y: Math.max(py, ty), z: pz };
          break;
        }
      }
    }

    if (!hitPoint) return false;

    this.grapple.active = true;
    this.grapple.anchor = hitPoint;
    this.grapple.elapsed = 0;
    this.zipline.active = false;
    if (player.isGliding) {
      player.isGliding = false;
      ctx.events.emit('player:gliderToggled', { active: false });
    }
    player.velocity.y = Math.max(player.velocity.y, 7.5);
    ctx.events.emit('audio:play', { id: 'launch_pad', position: { ...origin }, pitch: 1.5, volume: 0.65 });
    return true;
  }

  private updateGrappleVisual(player: CombatantState): void {
    if (!this.grappleRopeMesh || !this.grappleTipMesh) return;
    if (!this.grapple.active) {
      this.grappleRopeMesh.visible = false;
      this.grappleTipMesh.visible = false;
      return;
    }

    this.vA.set(player.position.x, player.position.y + 1.35, player.position.z);
    this.vB.set(this.grapple.anchor.x, this.grapple.anchor.y, this.grapple.anchor.z);
    const dist = Math.max(0.1, this.vA.distanceTo(this.vB));
    this.vMid.addVectors(this.vA, this.vB).multiplyScalar(0.5);
    this.vDir.subVectors(this.vB, this.vA).divideScalar(dist);

    this.grappleRopeMesh.visible = true;
    this.grappleRopeMesh.position.copy(this.vMid);
    this.grappleRopeMesh.scale.set(1, dist, 1);
    this.grappleRopeMesh.quaternion.setFromUnitVectors(this.vUp, this.vDir);

    this.grappleTipMesh.visible = true;
    this.grappleTipMesh.position.copy(this.vB);
  }

  updateGrappleAndJetpack(
    ctx: IWorldContext,
    player: CombatantState,
    dt: number,
    grounded: boolean,
    onLiftOff: () => void,
  ): void {
    this.syncAnchorVisuals(ctx);
    this.updateExhaustPool(dt);

    // 1. Grapple Hook physics reel/swing
    if (this.grapple.active) {
      this.grapple.elapsed += dt;
      const dx = this.grapple.anchor.x - player.position.x;
      const dy = this.grapple.anchor.y - (player.position.y + 1.1);
      const dz = this.grapple.anchor.z - player.position.z;
      const dist = Math.hypot(dx, dy, dz);

      if (ctx.input.wasPressed('Space')) {
        // Early sling release with stylish jump vault
        this.grapple.active = false;
        player.velocity.y = Math.max(player.velocity.y, 11.2);
        ctx.events.emit('audio:play', { id: 'jump', position: { ...player.position }, pitch: 1.2 });
      } else if (dist <= GRAPPLE_RELEASE_DIST || this.grapple.elapsed >= GRAPPLE_MAX_DURATION) {
        this.grapple.active = false;
        player.velocity.y = Math.max(player.velocity.y, 8.2);
      } else {
        onLiftOff();
        const inv = 1 / Math.max(0.01, dist);
        const arcLift = dist > 6 ? 5.2 : 2.0;
        const targetVx = dx * inv * GRAPPLE_REEL_SPEED;
        const targetVy = dy * inv * GRAPPLE_REEL_SPEED + arcLift;
        const targetVz = dz * inv * GRAPPLE_REEL_SPEED;
        const blend = Math.min(1, dt * 11);
        player.velocity.x += (targetVx - player.velocity.x) * blend;
        player.velocity.y += (targetVy - player.velocity.y) * blend;
        player.velocity.z += (targetVz - player.velocity.z) * blend;
      }
    }
    this.updateGrappleVisual(player);

    // 2. Jetpack boost (`KeyJ`)
    const wantsJetpack =
      ctx.input.isDown('KeyJ') &&
      !player.inVehicleId &&
      !this.zipline.active &&
      !this.grapple.active &&
      (this.jetpackActive ? this.jetpackFuel > 0 : this.jetpackFuel >= JETPACK_MIN_START_FUEL);

    if (wantsJetpack) {
      this.jetpackActive = true;
      onLiftOff();
      if (player.isGliding) {
        player.isGliding = false;
        ctx.events.emit('player:gliderToggled', { active: false });
      }

      const thrustAccel = 36 + 26.5 * ctx.sandboxSettings.gravityScale;
      player.velocity.y = Math.min(JETPACK_MAX_ASCENT, player.velocity.y + thrustAccel * dt);

      // Gentle directional boost along facing direction
      const fwdX = -Math.sin(player.yaw);
      const fwdZ = -Math.cos(player.yaw);
      player.velocity.x += fwdX * 7.5 * dt;
      player.velocity.z += fwdZ * 7.5 * dt;

      if (!ctx.sandboxSettings.infiniteAmmo) {
        this.jetpackFuel = Math.max(0, this.jetpackFuel - JETPACK_DRAIN_PER_SEC * dt);
      }
      this.jetpackRegenDelay = 0.72;

      this.exhaustSpawnTimer += dt;
      if (this.exhaustSpawnTimer >= 0.045) {
        this.exhaustSpawnTimer = 0;
        const backX = Math.sin(player.yaw) * 0.42;
        const backZ = Math.cos(player.yaw) * 0.42;
        this.spawnExhaustPuff(
          player.position.x + backX + (Math.random() - 0.5) * 0.25,
          player.position.y + 0.75,
          player.position.z + backZ + (Math.random() - 0.5) * 0.25,
          backX * 2 + (Math.random() - 0.5) * 1.1,
          -4.8,
          backZ * 2 + (Math.random() - 0.5) * 1.1,
        );
      }
    } else {
      this.jetpackActive = false;
      this.jetpackRegenDelay = Math.max(0, this.jetpackRegenDelay - dt);
      if (this.jetpackRegenDelay <= 0) {
        const rate = grounded ? JETPACK_RECHARGE_GROUND_PER_SEC : JETPACK_RECHARGE_AIR_PER_SEC;
        this.jetpackFuel = Math.min(JETPACK_MAX_FUEL, this.jetpackFuel + rate * dt);
      }
    }
  }
}
