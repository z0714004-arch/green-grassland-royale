import * as THREE from 'three';
import type { IWorldContext, Vec3 } from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

export type ExplosionVisualKind = 'rpg' | 'shock' | 'gravity' | 'freeze';

interface TracerSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  lifetime: number;
  length: number;
}

interface MuzzleFlashSlot {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  lifetime: number;
}

interface SparkSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  lifetime: number;
  vx: number;
  vy: number;
  vz: number;
}

interface ExplosionSlot {
  group: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  lifetime: number;
  maxRadius: number;
}

interface GravityZoneVisual {
  id: string;
  group: THREE.Group;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  domeMat: THREE.MeshBasicMaterial;
  expiresAt: number;
  duration: number;
}

interface FreezeShellVisual {
  combatantId: string;
  mesh: THREE.Mesh;
}

interface GrappleLineVisual {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  lifetime: number;
}

interface FloatingNumberSlot {
  el: HTMLDivElement;
  worldPos: Vec3;
  active: boolean;
  age: number;
  lifetime: number;
}

const _vStart = new THREE.Vector3();
const _vEnd = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _proj = new THREE.Vector3();

const TRACER_POOL_SIZE = 48;
const MUZZLE_POOL_SIZE = 24;
const SPARK_POOL_SIZE = 72;
const EXPLOSION_POOL_SIZE = 16;
const FLOATING_NUM_POOL_SIZE = 24;

export class CombatVfxSystem {
  readonly root = new THREE.Group();
  private readonly tracers: TracerSlot[] = [];
  private readonly muzzleFlashes: MuzzleFlashSlot[] = [];
  private readonly sparks: SparkSlot[] = [];
  private readonly explosions: ExplosionSlot[] = [];
  private readonly gravityZones = new Map<string, GravityZoneVisual>();
  private readonly freezeShells = new Map<string, FreezeShellVisual>();
  private readonly grappleLines: GrappleLineVisual[] = [];
  private readonly floatingNumbers: FloatingNumberSlot[] = [];

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private hudOverlay: HTMLDivElement | null = null;

  private tracerCursor = 0;
  private muzzleCursor = 0;
  private sparkCursor = 0;
  private explosionCursor = 0;
  private floatingCursor = 0;

  constructor(ctx: IWorldContext) {
    this.root.name = 'w07-combat-vfx';
    ctx.scene.add(this.root);

    // 1. Pooled bullet tracers
    const tracerGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 6);
    this.sharedGeos.push(tracerGeo);
    for (let i = 0; i < TRACER_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.9,
      });
      this.ownedMats.push(mat);
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.tracers.push({ mesh, mat, active: false, age: 0, lifetime: 0.12, length: 1 });
    }

    // 2. Pooled muzzle flashes (crossed stylized star planes)
    const flashGeo = new THREE.PlaneGeometry(0.55, 0.55);
    this.sharedGeos.push(flashGeo);
    for (let i = 0; i < MUZZLE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.ownedMats.push(mat);
      const group = new THREE.Group();
      const p1 = new THREE.Mesh(flashGeo, mat);
      const p2 = new THREE.Mesh(flashGeo, mat);
      p2.rotation.y = Math.PI / 2;
      const p3 = new THREE.Mesh(flashGeo, mat);
      p3.rotation.x = Math.PI / 2;
      group.add(p1, p2, p3);
      group.visible = false;
      this.root.add(group);
      this.muzzleFlashes.push({ group, mat, active: false, age: 0, lifetime: 0.06 });
    }

    // 3. Pooled impact sparks / wood chips / deflect flashes
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    this.sharedGeos.push(sparkGeo);
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 1,
      });
      this.ownedMats.push(mat);
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.sparks.push({
        mesh,
        mat,
        active: false,
        age: 0,
        lifetime: 0.35,
        vx: 0,
        vy: 0,
        vz: 0,
      });
    }

    // 4. Pooled cartoon explosions + shockwave rings
    const expSphereGeo = new THREE.IcosahedronGeometry(1, 1);
    const expRingGeo = new THREE.TorusGeometry(1, 0.1, 8, 24);
    this.sharedGeos.push(expSphereGeo, expRingGeo);
    for (let i = 0; i < EXPLOSION_POOL_SIZE; i++) {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.9,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.95,
      });
      this.ownedMats.push(coreMat, ringMat);
      const core = new THREE.Mesh(expSphereGeo, coreMat);
      const ring = new THREE.Mesh(expRingGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      group.add(core, ring);
      group.visible = false;
      this.root.add(group);
      this.explosions.push({
        group,
        core,
        coreMat,
        ring,
        ringMat,
        active: false,
        age: 0,
        lifetime: 0.5,
        maxRadius: 6,
      });
    }

    // 5. Optional DOM floating damage numbers overlay
    if (typeof document !== 'undefined' && ctx.hudRoot) {
      this.hudOverlay = document.createElement('div');
      this.hudOverlay.id = 'w07-damage-numbers';
      this.hudOverlay.style.cssText =
        'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:20;';
      ctx.hudRoot.appendChild(this.hudOverlay);

      for (let i = 0; i < FLOATING_NUM_POOL_SIZE; i++) {
        const el = document.createElement('div');
        el.style.cssText =
          'position:absolute;left:0;top:0;font-weight:900;font-size:18px;text-shadow:0 2px 4px rgba(0,0,0,0.8);transform:translate(-50%,-50%);display:none;white-space:nowrap;';
        this.hudOverlay.appendChild(el);
        this.floatingNumbers.push({
          el,
          worldPos: { x: 0, y: 0, z: 0 },
          active: false,
          age: 0,
          lifetime: 0.85,
        });
      }
    }
  }

  spawnTracer(start: Vec3, end: Vec3, color = 0xfde047, lifetime = 0.12): void {
    const slot = this.tracers[this.tracerCursor]!;
    this.tracerCursor = (this.tracerCursor + 1) % TRACER_POOL_SIZE;

    _vStart.set(start.x, start.y, start.z);
    _vEnd.set(end.x, end.y, end.z);
    _vDir.subVectors(_vEnd, _vStart);
    const len = _vDir.length();
    if (len < 0.05) return;

    _vMid.addVectors(_vStart, _vEnd).multiplyScalar(0.5);
    _vDir.divideScalar(len);
    _quat.setFromUnitVectors(_vUp, _vDir);

    slot.mesh.position.copy(_vMid);
    slot.mesh.quaternion.copy(_quat);
    slot.mesh.scale.set(1, len, 1);
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.92;
    slot.mesh.visible = true;
    slot.active = true;
    slot.age = 0;
    slot.lifetime = lifetime;
    slot.length = len;
  }

  spawnMuzzleFlash(position: Vec3, color = 0xfef08a, scale = 1.0): void {
    const slot = this.muzzleFlashes[this.muzzleCursor]!;
    this.muzzleCursor = (this.muzzleCursor + 1) % MUZZLE_POOL_SIZE;

    slot.group.position.set(position.x, position.y, position.z);
    slot.group.rotation.set(
      Math.random() * Math.PI,
      Math.random() * Math.PI,
      Math.random() * Math.PI,
    );
    slot.group.scale.setScalar(scale);
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.95;
    slot.group.visible = true;
    slot.active = true;
    slot.age = 0;
    slot.lifetime = 0.065;
  }

  spawnImpactSparks(
    position: Vec3,
    normal: Vec3,
    color = 0xfbbf24,
    count = 6,
    speed = 6.5,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.sparks[this.sparkCursor]!;
      this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;

      slot.mesh.position.set(position.x, position.y, position.z);
      slot.mesh.scale.setScalar(0.8 + Math.random() * 0.7);
      slot.mat.color.setHex(color);
      slot.mat.opacity = 1;
      slot.mesh.visible = true;
      slot.active = true;
      slot.age = 0;
      slot.lifetime = 0.25 + Math.random() * 0.25;

      slot.vx = (normal.x + (Math.random() - 0.5) * 1.4) * speed;
      slot.vy = (Math.abs(normal.y) + 0.4 + Math.random() * 0.9) * speed;
      slot.vz = (normal.z + (Math.random() - 0.5) * 1.4) * speed;
    }
  }

  spawnExplosion(
    center: Vec3,
    radius: number,
    kind: ExplosionVisualKind = 'rpg',
  ): void {
    const slot = this.explosions[this.explosionCursor]!;
    this.explosionCursor = (this.explosionCursor + 1) % EXPLOSION_POOL_SIZE;

    const palette =
      kind === 'shock'
        ? { core: 0x38bdf8, ring: 0xe0f2fe, sparks: 0x7dd3fc }
        : kind === 'gravity'
          ? { core: 0x9333ea, ring: 0xe9d5ff, sparks: 0xc084fc }
          : kind === 'freeze'
            ? { core: 0x22d3ee, ring: 0xcffafe, sparks: 0x67e8f9 }
            : { core: 0xf97316, ring: 0xfde047, sparks: 0xfb923c };

    slot.group.position.set(center.x, center.y, center.z);
    slot.core.scale.setScalar(0.35);
    slot.ring.scale.setScalar(0.4);
    slot.coreMat.color.setHex(palette.core);
    slot.coreMat.opacity = 0.92;
    slot.ringMat.color.setHex(palette.ring);
    slot.ringMat.opacity = 0.98;
    slot.group.visible = true;
    slot.active = true;
    slot.age = 0;
    slot.lifetime = kind === 'shock' ? 0.42 : 0.58;
    slot.maxRadius = Math.max(1.8, radius);

    this.spawnImpactSparks(center, { x: 0, y: 1, z: 0 }, palette.sparks, 10, 9.5);
  }

  spawnGrappleLine(start: Vec3, end: Vec3): void {
    const geo = new THREE.CylinderGeometry(0.04, 0.04, 1, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(geo, mat);

    _vStart.set(start.x, start.y, start.z);
    _vEnd.set(end.x, end.y, end.z);
    _vDir.subVectors(_vEnd, _vStart);
    const len = Math.max(0.1, _vDir.length());
    _vMid.addVectors(_vStart, _vEnd).multiplyScalar(0.5);
    _vDir.divideScalar(len);
    _quat.setFromUnitVectors(_vUp, _vDir);

    mesh.position.copy(_vMid);
    mesh.quaternion.copy(_quat);
    mesh.scale.set(1, len, 1);
    this.root.add(mesh);
    this.grappleLines.push({ mesh, mat, age: 0, lifetime: 0.38 });
  }

  addGravityZone(id: string, center: Vec3, radius: number, expiresAt: number, duration: number): void {
    const group = new THREE.Group();
    group.position.set(center.x, center.y, center.z);

    const domeGeo = new THREE.SphereGeometry(radius, 20, 14);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.18,
      wireframe: true,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    group.add(dome);

    const ringGeo = new THREE.TorusGeometry(radius * 0.92, 0.14, 8, 32);
    const ringMat = getStylizedMaterial('w07-gravity-ring', {
      color: 0xc084fc,
      emissive: 0xa855f7,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const ringA = new THREE.Mesh(ringGeo, ringMat);
    ringA.rotation.x = Math.PI / 2;
    const ringB = new THREE.Mesh(ringGeo, ringMat);
    ringB.rotation.x = Math.PI / 3;
    ringB.rotation.y = Math.PI / 4;
    group.add(ringA, ringB);

    this.root.add(group);
    this.gravityZones.set(id, {
      id,
      group,
      ringA,
      ringB,
      domeMat,
      expiresAt,
      duration,
    });
  }

  spawnFloatingNumber(
    worldPos: Vec3,
    text: string,
    colorCss: string,
    scale = 1.0,
  ): void {
    if (this.floatingNumbers.length === 0) return;
    const slot = this.floatingNumbers[this.floatingCursor]!;
    this.floatingCursor = (this.floatingCursor + 1) % this.floatingNumbers.length;

    slot.worldPos = { x: worldPos.x, y: worldPos.y + 0.35, z: worldPos.z };
    slot.active = true;
    slot.age = 0;
    slot.lifetime = 0.85;
    slot.el.textContent = text;
    slot.el.style.color = colorCss;
    slot.el.style.fontSize = `${Math.round(18 * scale)}px`;
    slot.el.style.opacity = '1';
    slot.el.style.display = 'block';
  }

  syncFreezeShell(combatantId: string, position: Vec3, isFrozen: boolean): void {
    const existing = this.freezeShells.get(combatantId);
    if (!isFrozen) {
      if (existing) {
        this.root.remove(existing.mesh);
        existing.mesh.geometry.dispose();
        this.freezeShells.delete(combatantId);
        this.spawnImpactSparks(
          { x: position.x, y: position.y + 1.0, z: position.z },
          { x: 0, y: 1, z: 0 },
          0x67e8f9,
          8,
          5.5,
        );
      }
      return;
    }

    if (!existing) {
      const mat = getStylizedMaterial('w07-cryo-shell', {
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.45,
      });
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), mat);
      this.root.add(mesh);
      this.freezeShells.set(combatantId, { combatantId, mesh });
    }
    const shell = this.freezeShells.get(combatantId)!;
    shell.mesh.position.set(position.x, position.y + 1.05, position.z);
  }

  getActiveCounts(): {
    tracers: number;
    muzzleFlashes: number;
    sparks: number;
    explosions: number;
    gravityZones: number;
    freezeShells: number;
  } {
    return {
      tracers: this.tracers.filter((t) => t.active).length,
      muzzleFlashes: this.muzzleFlashes.filter((m) => m.active).length,
      sparks: this.sparks.filter((s) => s.active).length,
      explosions: this.explosions.filter((e) => e.active).length,
      gravityZones: this.gravityZones.size,
      freezeShells: this.freezeShells.size,
    };
  }

  update(ctx: IWorldContext, dt: number): void {
    // 1. Tracers
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.age += dt;
      if (t.age >= t.lifetime) {
        t.active = false;
        t.mesh.visible = false;
      } else {
        const k = 1 - t.age / t.lifetime;
        t.mat.opacity = k * 0.92;
        t.mesh.scale.set(k, t.length, k);
      }
    }

    // 2. Muzzle flashes
    for (const m of this.muzzleFlashes) {
      if (!m.active) continue;
      m.age += dt;
      if (m.age >= m.lifetime) {
        m.active = false;
        m.group.visible = false;
      } else {
        const k = 1 - m.age / m.lifetime;
        m.mat.opacity = k;
        m.group.scale.setScalar(0.6 + k * 0.9);
      }
    }

    // 3. Sparks
    for (const s of this.sparks) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.lifetime) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        s.vy -= 18 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += dt * 8;
        s.mesh.rotation.y += dt * 6;
        s.mat.opacity = 1 - s.age / s.lifetime;
      }
    }

    // 4. Explosions
    for (const e of this.explosions) {
      if (!e.active) continue;
      e.age += dt;
      if (e.age >= e.lifetime) {
        e.active = false;
        e.group.visible = false;
      } else {
        const p = e.age / e.lifetime;
        const easeOut = 1 - (1 - p) * (1 - p);
        e.core.scale.setScalar(0.4 + easeOut * e.maxRadius * 0.62);
        e.ring.scale.setScalar(0.5 + easeOut * e.maxRadius * 1.05);
        e.coreMat.opacity = (1 - p) * 0.85;
        e.ringMat.opacity = (1 - p) * 0.95;
      }
    }

    // 5. Grapple lines
    for (let i = this.grappleLines.length - 1; i >= 0; i--) {
      const g = this.grappleLines[i]!;
      g.age += dt;
      if (g.age >= g.lifetime) {
        this.root.remove(g.mesh);
        g.mesh.geometry.dispose();
        g.mat.dispose();
        this.grappleLines.splice(i, 1);
      } else {
        g.mat.opacity = 1 - g.age / g.lifetime;
      }
    }

    // 6. Gravity zones
    for (const [id, gz] of this.gravityZones) {
      if (ctx.elapsedTime >= gz.expiresAt) {
        this.root.remove(gz.group);
        gz.group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
        });
        gz.domeMat.dispose();
        this.gravityZones.delete(id);
      } else {
        gz.ringA.rotation.z += dt * 1.6;
        gz.ringB.rotation.z -= dt * 2.1;
        gz.ringB.rotation.x += dt * 0.9;
        const remainRatio = Math.min(1, (gz.expiresAt - ctx.elapsedTime) / Math.max(0.2, gz.duration));
        gz.domeMat.opacity = 0.08 + remainRatio * 0.16;
      }
    }

    // 7. Freeze shells animation
    for (const [id, shell] of this.freezeShells) {
      const c = ctx.combatants.get(id);
      if (!c || !c.alive) {
        this.root.remove(shell.mesh);
        shell.mesh.geometry.dispose();
        this.freezeShells.delete(id);
        continue;
      }
      shell.mesh.rotation.y += dt * 1.2;
    }

    // 8. Floating damage numbers screen projection
    if (this.hudOverlay && typeof window !== 'undefined') {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      for (const f of this.floatingNumbers) {
        if (!f.active) continue;
        f.age += dt;
        if (f.age >= f.lifetime) {
          f.active = false;
          f.el.style.display = 'none';
          continue;
        }
        f.worldPos.y += dt * 1.35;
        _proj.set(f.worldPos.x, f.worldPos.y, f.worldPos.z).project(ctx.camera);
        if (_proj.z > 1) {
          f.el.style.display = 'none';
          continue;
        }
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        f.el.style.display = 'block';
        f.el.style.left = `${sx.toFixed(1)}px`;
        f.el.style.top = `${sy.toFixed(1)}px`;
        f.el.style.opacity = `${(1 - f.age / f.lifetime).toFixed(2)}`;
      }
    }
  }

  dispose(ctx: IWorldContext): void {
    ctx.scene.remove(this.root);
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const g of this.grappleLines) {
      g.mesh.geometry.dispose();
      g.mat.dispose();
    }
    this.grappleLines.length = 0;
    for (const gz of this.gravityZones.values()) {
      gz.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      gz.domeMat.dispose();
    }
    this.gravityZones.clear();
    for (const f of this.freezeShells.values()) {
      f.mesh.geometry.dispose();
    }
    this.freezeShells.clear();
    if (this.hudOverlay && this.hudOverlay.parentElement) {
      this.hudOverlay.parentElement.removeChild(this.hudOverlay);
      this.hudOverlay = null;
    }
  }
}
