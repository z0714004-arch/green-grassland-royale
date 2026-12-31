import * as THREE from 'three';
import type {
  IWorldContext,
  StormState,
  Vec3,
} from '@contracts/index';
import { SeededRandom } from '@core/index';

export interface StormPhaseSpec {
  readonly phase: number;
  readonly startRadius: number;
  readonly targetRadius: number;
  readonly waitSec: number;
  readonly shrinkSec: number;
  readonly damagePerSec: number;
}

/**
 * 5-stage Battle Royale shrinking storm schedule:
 * 520m -> 320m -> 180m -> 85m -> 30m -> 0m
 */
export const STORM_PHASE_SPECS: readonly StormPhaseSpec[] = [
  { phase: 1, startRadius: 520, targetRadius: 320, waitSec: 30, shrinkSec: 35, damagePerSec: 1 },
  { phase: 2, startRadius: 320, targetRadius: 180, waitSec: 25, shrinkSec: 30, damagePerSec: 2 },
  { phase: 3, startRadius: 180, targetRadius: 85, waitSec: 20, shrinkSec: 25, damagePerSec: 5 },
  { phase: 4, startRadius: 85, targetRadius: 30, waitSec: 15, shrinkSec: 20, damagePerSec: 8 },
  { phase: 5, startRadius: 30, targetRadius: 0, waitSec: 12, shrinkSec: 18, damagePerSec: 15 },
] as const;

const SAFE_CENTER_CLAMP = 320;
const DOME_HEIGHT = 320;

function createStormWallTexture(): THREE.CanvasTexture | null {
  if (
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
  ) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(126, 34, 206, 0.12)');
  grad.addColorStop(0.25, 'rgba(147, 51, 234, 0.42)');
  grad.addColorStop(0.6, 'rgba(168, 85, 247, 0.56)');
  grad.addColorStop(1, 'rgba(88, 28, 135, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical glowing energy streaks
  ctx.fillStyle = 'rgba(233, 213, 255, 0.28)';
  for (let i = 0; i < 16; i++) {
    const x = i * 16 + (i % 2) * 3;
    ctx.fillRect(x, 0, 2, 256);
  }
  // Horizontal pulsing shimmer bands
  ctx.fillStyle = 'rgba(216, 180, 254, 0.22)';
  for (let y = 16; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 5-Stage Battle Royale Shrinking Storm System & 3D Glowing Purple Storm Cylinder Dome.
 */
export class StormSystem {
  readonly group: THREE.Group;
  private readonly wallMesh: THREE.Mesh;
  private readonly wallMaterial: THREE.MeshBasicMaterial;
  private readonly wallTexture: THREE.CanvasTexture | null;
  private readonly baseRingMesh: THREE.Mesh;
  private readonly nextZoneRingMesh: THREE.Mesh;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  private rng: SeededRandom;
  private phaseSpecs: readonly StormPhaseSpec[];
  private phaseIndex = 0; // 0..4
  private closed = false;

  private phaseStartCenter: Vec3 = { x: 0, y: 0, z: 0 };
  private phaseStartRadius = 520;
  private state: StormState;

  private damageTickAcc = 0;
  private audioCooldownAcc = 0;
  private emitAcc = 0;
  private animTime = 0;

  constructor(seed = 202609, phaseSpecs: readonly StormPhaseSpec[] = STORM_PHASE_SPECS) {
    this.rng = new SeededRandom(seed);
    this.phaseSpecs = phaseSpecs;
    this.group = new THREE.Group();
    this.group.name = 'w09-storm-dome';
    this.group.visible = false;

    // 1. Main semi-transparent glowing purple 3D storm cylinder wall
    this.wallTexture = createStormWallTexture();
    const wallGeo = new THREE.CylinderGeometry(1, 1, DOME_HEIGHT, 64, 1, true);
    this.ownedGeometries.push(wallGeo);

    this.wallMaterial = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      ...(this.wallTexture ? { map: this.wallTexture } : {}),
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ownedMaterials.push(this.wallMaterial);

    this.wallMesh = new THREE.Mesh(wallGeo, this.wallMaterial);
    this.wallMesh.position.y = DOME_HEIGHT * 0.45;
    this.group.add(this.wallMesh);

    // 2. Glowing purple ground boundary rim
    const ringGeo = new THREE.RingGeometry(0.985, 1.0, 64);
    ringGeo.rotateX(-Math.PI / 2);
    this.ownedGeometries.push(ringGeo);

    const baseRingMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ownedMaterials.push(baseRingMat);

    this.baseRingMesh = new THREE.Mesh(ringGeo, baseRingMat);
    this.baseRingMesh.position.y = 1.6;
    this.group.add(this.baseRingMesh);

    // 3. Next safe-zone target ring (clean cyan/white guide)
    const nextRingGeo = new THREE.RingGeometry(0.99, 1.0, 64);
    nextRingGeo.rotateX(-Math.PI / 2);
    this.ownedGeometries.push(nextRingGeo);

    const nextRingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ownedMaterials.push(nextRingMat);

    this.nextZoneRingMesh = new THREE.Mesh(nextRingGeo, nextRingMat);
    this.nextZoneRingMesh.position.y = 1.9;
    this.group.add(this.nextZoneRingMesh);

    this.state = this.createInitialState();
    this.syncVisuals();
  }

  private createInitialState(): StormState {
    const first = this.phaseSpecs[0]!;
    const initialCenter: Vec3 = { x: 0, y: 0, z: 0 };
    const nextCenter = this.pickNextCenter(
      initialCenter,
      first.startRadius,
      first.targetRadius,
    );
    this.phaseStartCenter = { ...initialCenter };
    this.phaseStartRadius = first.startRadius;
    return {
      phase: first.phase,
      currentCenter: { ...initialCenter },
      currentRadius: first.startRadius,
      nextCenter,
      nextRadius: first.targetRadius,
      shrinking: false,
      timeRemainingSec: first.waitSec,
      damagePerSec: first.damagePerSec,
    };
  }

  private pickNextCenter(
    currCenter: Vec3,
    currRadius: number,
    nextRadius: number,
  ): Vec3 {
    if (nextRadius <= 0) {
      return { ...currCenter };
    }
    const maxOffset = Math.max(0, (currRadius - nextRadius) * 0.68);
    const angle = this.rng.range(0, Math.PI * 2);
    const dist = Math.sqrt(this.rng.next()) * maxOffset;
    const rawX = currCenter.x + Math.cos(angle) * dist;
    const rawZ = currCenter.z + Math.sin(angle) * dist;
    return {
      x: Math.max(-SAFE_CENTER_CLAMP, Math.min(SAFE_CENTER_CLAMP, rawX)),
      y: 0,
      z: Math.max(-SAFE_CENTER_CLAMP, Math.min(SAFE_CENTER_CLAMP, rawZ)),
    };
  }

  reset(seed?: number, visible = true): void {
    if (seed !== undefined) {
      this.rng = new SeededRandom(seed);
    }
    this.phaseIndex = 0;
    this.closed = false;
    this.damageTickAcc = 0;
    this.audioCooldownAcc = 0;
    this.emitAcc = 0;
    this.animTime = 0;
    this.state = this.createInitialState();
    this.group.visible = visible;
    this.syncVisuals();
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  getState(): StormState {
    return {
      ...this.state,
      currentCenter: { ...this.state.currentCenter },
      nextCenter: { ...this.state.nextCenter },
    };
  }

  isOutsideStorm(pos: Vec3): boolean {
    if (this.state.currentRadius <= 0.001) return true;
    const dx = pos.x - this.state.currentCenter.x;
    const dz = pos.z - this.state.currentCenter.z;
    return Math.hypot(dx, dz) > this.state.currentRadius;
  }

  /**
   * Advances storm timer, phase transitions, 3D dome shimmer, and periodic storm damage.
   */
  update(ctx: IWorldContext, dt: number, active: boolean): void {
    if (!active) return;

    this.animTime += dt;
    this.emitAcc += dt;
    this.audioCooldownAcc = Math.max(0, this.audioCooldownAcc - dt);

    let stateChanged = false;
    let remainingDt = dt;

    // Step across phase boundaries accurately even under large dt steps in tests
    while (remainingDt > 0 && !this.closed) {
      const spec = this.phaseSpecs[this.phaseIndex]!;
      const step = Math.min(remainingDt, Math.max(0.0001, this.state.timeRemainingSec));
      this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - step);
      remainingDt -= step;

      if (this.state.shrinking) {
        const shrinkProgress =
          spec.shrinkSec > 0
            ? Math.min(1, 1 - this.state.timeRemainingSec / spec.shrinkSec)
            : 1;
        this.state.currentRadius = Math.max(
          spec.targetRadius,
          this.phaseStartRadius +
            (spec.targetRadius - this.phaseStartRadius) * shrinkProgress,
        );
        this.state.currentCenter.x =
          this.phaseStartCenter.x +
          (this.state.nextCenter.x - this.phaseStartCenter.x) * shrinkProgress;
        this.state.currentCenter.z =
          this.phaseStartCenter.z +
          (this.state.nextCenter.z - this.phaseStartCenter.z) * shrinkProgress;

        if (this.state.timeRemainingSec <= 1e-6) {
          this.state.currentRadius = spec.targetRadius;
          this.state.currentCenter.x = this.state.nextCenter.x;
          this.state.currentCenter.z = this.state.nextCenter.z;
          this.state.shrinking = false;
          stateChanged = true;

          if (this.phaseIndex + 1 < this.phaseSpecs.length) {
            this.phaseIndex++;
            const nextSpec = this.phaseSpecs[this.phaseIndex]!;
            this.phaseStartCenter = { ...this.state.currentCenter };
            this.phaseStartRadius = this.state.currentRadius;
            this.state.phase = nextSpec.phase;
            this.state.nextRadius = nextSpec.targetRadius;
            this.state.nextCenter = this.pickNextCenter(
              this.state.currentCenter,
              this.state.currentRadius,
              nextSpec.targetRadius,
            );
            this.state.timeRemainingSec = nextSpec.waitSec;
            this.state.damagePerSec = nextSpec.damagePerSec;
          } else {
            this.closed = true;
            this.state.timeRemainingSec = 0;
            this.state.currentRadius = 0;
            this.state.nextRadius = 0;
            ctx.events.emit('hud:toast', {
              text: '青青风暴圈已完全闭合！决战时刻！',
              tone: 'danger',
            });
          }
        }
      } else if (this.state.timeRemainingSec <= 1e-6) {
        // Transition from waiting -> shrinking
        this.state.shrinking = true;
        this.phaseStartCenter = { ...this.state.currentCenter };
        this.phaseStartRadius = this.state.currentRadius;
        this.state.timeRemainingSec = spec.shrinkSec;
        stateChanged = true;

        ctx.events.emit('hud:toast', {
          text: `风暴圈正在缩小（第 ${spec.phase} 阶段 · ${spec.damagePerSec} 点/秒伤害）！`,
          tone: 'warn',
        });
        ctx.events.emit('audio:play', {
          id: 'storm_warning',
          volume: 0.75,
        });
      }
    }

    // Apply periodic storm damage once per second to combatants outside currentRadius
    this.damageTickAcc += dt;
    while (this.damageTickAcc >= 1.0) {
      this.damageTickAcc -= 1.0;
      this.applyStormDamageTick(ctx);
    }

    // Animate glowing purple storm curtain
    if (this.wallTexture) {
      this.wallTexture.offset.y = (this.wallTexture.offset.y + dt * 0.22) % 1;
      this.wallTexture.offset.x = (this.wallTexture.offset.x + dt * 0.03) % 1;
    }
    this.wallMaterial.opacity = 0.34 + 0.1 * Math.sin(this.animTime * 2.6);
    this.syncVisuals();

    if (stateChanged || this.emitAcc >= 0.5) {
      this.emitAcc = 0;
      ctx.events.emit('storm:updated', this.getState());
    }
  }

  private applyStormDamageTick(ctx: IWorldContext): void {
    const dmg = this.state.damagePerSec;
    if (dmg <= 0) return;

    for (const c of ctx.combatants.values()) {
      if (!c.alive) continue;
      if (!this.isOutsideStorm(c.position)) continue;
      if (c.isPlayer && ctx.sandboxSettings.godMode) continue;

      c.hp = Math.max(0, c.hp - dmg);
      ctx.events.emit('combat:damage', {
        sourceId: 'storm',
        targetId: c.id,
        amount: dmg,
        weaponId: 'gravity_bomb',
        isHeadshot: false,
        hitPoint: { ...c.position },
      });

      if (c.isPlayer && this.audioCooldownAcc <= 0) {
        this.audioCooldownAcc = 2.0;
        ctx.events.emit('audio:play', {
          id: 'storm_warning',
          position: { ...c.position },
          volume: 0.65,
        });
      }

      if (c.hp <= 0) {
        c.alive = false;
        c.eliminatedBy = 'storm';
        c.animState = 'knocked';
        ctx.events.emit('combat:eliminated', {
          victimId: c.id,
          victimName: c.name,
          killerId: 'storm',
          killerName: '青青风暴圈',
          weaponId: 'gravity_bomb',
          isHeadshot: false,
        });
      }
    }
  }

  private syncVisuals(): void {
    const r = Math.max(0.5, this.state.currentRadius);
    this.wallMesh.position.x = this.state.currentCenter.x;
    this.wallMesh.position.z = this.state.currentCenter.z;
    this.wallMesh.scale.set(r, 1, r);

    this.baseRingMesh.position.x = this.state.currentCenter.x;
    this.baseRingMesh.position.z = this.state.currentCenter.z;
    this.baseRingMesh.scale.set(r, r, 1);

    const nextR = this.state.nextRadius;
    this.nextZoneRingMesh.visible = nextR > 1;
    if (nextR > 1) {
      this.nextZoneRingMesh.position.x = this.state.nextCenter.x;
      this.nextZoneRingMesh.position.z = this.state.nextCenter.z;
      this.nextZoneRingMesh.scale.set(nextR, nextR, 1);
    }
  }

  dispose(): void {
    for (const geo of this.ownedGeometries) geo.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    this.wallTexture?.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
  }
}
