import * as THREE from 'three';
import {
  GOAT_VILLAGE_SITES,
  POI_BY_ID,
  sampleTerrainHeight,
  WOLF_CASTLE_SITES,
  type CombatantState,
  type Faction,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

export const TDM_TARGET_SCORE = 30;
export const TDM_RESPAWN_DELAY_SEC = 4.0;
export const TDM_SPAWN_INVULN_SEC = 3.0;
export const TDM_BEACON_RADIUS = 12.0;
export const TDM_BEACON_SCORE_INTERVAL_SEC = 8.0;

export interface CaptureBeaconSpec {
  readonly id: string;
  readonly nameZh: string;
  readonly position: Vec3;
}

export const TDM_BEACON_SPECS: readonly CaptureBeaconSpec[] = [
  {
    id: 'beacon_village_gate',
    nameZh: '羊村大门信标',
    position: {
      x: GOAT_VILLAGE_SITES.mainGate.x + 8,
      y: sampleTerrainHeight(GOAT_VILLAGE_SITES.mainGate.x + 8, GOAT_VILLAGE_SITES.mainGate.z),
      z: GOAT_VILLAGE_SITES.mainGate.z,
    },
  },
  {
    id: 'beacon_river_market',
    nameZh: '河畔木桥集市信标',
    position: {
      x: POI_BY_ID.river_market.center.x,
      y: sampleTerrainHeight(POI_BY_ID.river_market.center.x, POI_BY_ID.river_market.center.z),
      z: POI_BY_ID.river_market.center.z,
    },
  },
  {
    id: 'beacon_castle_bridge',
    nameZh: '狼堡吊桥信标',
    position: {
      x: WOLF_CASTLE_SITES.drawbridge.x - 6,
      y: sampleTerrainHeight(WOLF_CASTLE_SITES.drawbridge.x - 6, WOLF_CASTLE_SITES.drawbridge.z - 4),
      z: WOLF_CASTLE_SITES.drawbridge.z - 4,
    },
  },
] as const;

export interface CaptureBeaconState {
  readonly id: string;
  readonly nameZh: string;
  readonly position: Vec3;
  owner: Faction;
  /** -1 = full Wolf, 0 = neutral, +1 = full Sheep */
  progress: number;
  contested: boolean;
}

interface BeaconVisual {
  readonly state: CaptureBeaconState;
  readonly crystal: THREE.Mesh;
  readonly crystalMat: THREE.MeshStandardMaterial;
  readonly ring: THREE.Mesh;
  readonly ringMat: THREE.MeshBasicMaterial;
  readonly beam: THREE.Mesh;
  readonly beamMat: THREE.MeshBasicMaterial;
  readonly halo: THREE.Mesh;
}

interface PendingRespawn {
  readonly combatantId: string;
  remainingSec: number;
}

const COLOR_NEUTRAL = 0xfef08a;
const COLOR_SHEEP = 0x38bdf8;
const COLOR_WOLF = 0xef4444;
const COLOR_CONTESTED = 0xf59e0b;

/**
 * 羊狼大作战 (Village vs Castle TDM Controller)
 * - 3 glowing Capture Beacons flipping Sheep-Blue or Wolf-Crimson
 * - Kill score (+1) + Capture Beacon score ticks up to TDM_TARGET_SCORE (30)
 * - 4s respawn loop + 3s spawn invulnerability
 */
export class TdmController {
  readonly group: THREE.Group;
  private readonly beacons: BeaconVisual[] = [];
  private readonly sharedGeos: {
    pedestal: THREE.CylinderGeometry;
    crystal: THREE.OctahedronGeometry;
    halo: THREE.TorusGeometry;
    ring: THREE.RingGeometry;
    beam: THREE.CylinderGeometry;
  };
  private readonly ownedMaterials: THREE.Material[] = [];

  private sheepScore = 0;
  private wolfScore = 0;
  private scoreTickAcc = 0;
  private animTime = 0;
  private respawnSeq = 0;
  private readonly pendingRespawns = new Map<string, PendingRespawn>();
  private readonly spawnInvuln = new Map<string, number>();

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'w09-tdm-beacons';
    this.group.visible = false;

    this.sharedGeos = {
      pedestal: new THREE.CylinderGeometry(2.1, 2.7, 1.1, 12),
      crystal: new THREE.OctahedronGeometry(1.15, 0),
      halo: new THREE.TorusGeometry(1.85, 0.14, 8, 28),
      ring: new THREE.RingGeometry(TDM_BEACON_RADIUS - 0.45, TDM_BEACON_RADIUS, 48),
      beam: new THREE.CylinderGeometry(0.45, 0.75, 95, 12, 1, true),
    };
    this.sharedGeos.ring.rotateX(-Math.PI / 2);

    const pedestalMat = getStylizedMaterial('w09-tdm-pedestal', {
      color: '#475569',
      roughness: 0.75,
      metalness: 0.25,
    });

    for (const spec of TDM_BEACON_SPECS) {
      const beaconRoot = new THREE.Group();
      beaconRoot.name = `w09-${spec.id}`;
      beaconRoot.position.set(spec.position.x, spec.position.y, spec.position.z);

      const pedestal = new THREE.Mesh(this.sharedGeos.pedestal, pedestalMat);
      pedestal.position.y = 0.55;
      beaconRoot.add(pedestal);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: COLOR_NEUTRAL,
        emissive: COLOR_NEUTRAL,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.2,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: COLOR_NEUTRAL,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beamMat = new THREE.MeshBasicMaterial({
        color: COLOR_NEUTRAL,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.ownedMaterials.push(crystalMat, ringMat, beamMat);

      const crystal = new THREE.Mesh(this.sharedGeos.crystal, crystalMat);
      crystal.position.y = 3.2;
      beaconRoot.add(crystal);

      const halo = new THREE.Mesh(this.sharedGeos.halo, crystalMat);
      halo.position.y = 3.2;
      halo.rotation.x = Math.PI / 3;
      beaconRoot.add(halo);

      const ring = new THREE.Mesh(this.sharedGeos.ring, ringMat);
      ring.position.y = 0.22;
      beaconRoot.add(ring);

      const beam = new THREE.Mesh(this.sharedGeos.beam, beamMat);
      beam.position.y = 48;
      beaconRoot.add(beam);

      this.group.add(beaconRoot);

      this.beacons.push({
        state: {
          id: spec.id,
          nameZh: spec.nameZh,
          position: { ...spec.position },
          owner: 'neutral',
          progress: 0,
          contested: false,
        },
        crystal,
        crystalMat,
        ring,
        ringMat,
        beam,
        beamMat,
        halo,
      });
    }
  }

  reset(visible: boolean): void {
    this.sheepScore = 0;
    this.wolfScore = 0;
    this.scoreTickAcc = 0;
    this.animTime = 0;
    this.pendingRespawns.clear();
    this.spawnInvuln.clear();
    this.group.visible = visible;

    for (const b of this.beacons) {
      b.state.owner = 'neutral';
      b.state.progress = 0;
      b.state.contested = false;
      this.applyBeaconColor(b, COLOR_NEUTRAL);
    }
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  getScores(): { sheepScore: number; wolfScore: number } {
    return { sheepScore: this.sheepScore, wolfScore: this.wolfScore };
  }

  getBeaconStates(): CaptureBeaconState[] {
    return this.beacons.map((b) => ({
      ...b.state,
      position: { ...b.state.position },
    }));
  }

  getWinnerFaction(): 'sheep' | 'wolf' | null {
    if (this.sheepScore >= TDM_TARGET_SCORE) return 'sheep';
    if (this.wolfScore >= TDM_TARGET_SCORE) return 'wolf';
    return null;
  }

  isSpawnInvulnerable(combatantId: string): boolean {
    return (this.spawnInvuln.get(combatantId) ?? 0) > 0;
  }

  getSpawnPointForFaction(faction: Faction, slotIndex = 0): Vec3 {
    const base =
      faction === 'wolf'
        ? WOLF_CASTLE_SITES.courtyard
        : GOAT_VILLAGE_SITES.centralPlaza;
    const angle = (slotIndex % 8) * (Math.PI / 4);
    const radius = 5 + (slotIndex % 3) * 3;
    const x = base.x + Math.cos(angle) * radius;
    const z = base.z + Math.sin(angle) * radius;
    return { x, y: sampleTerrainHeight(x, z) + 0.5, z };
  }

  /**
   * Handles a `combat:eliminated` event during active TDM play.
   */
  onCombatantEliminated(
    ctx: IWorldContext,
    victimId: string,
    killerId: string,
  ): void {
    const victim = ctx.combatants.get(victimId);
    const killer = ctx.combatants.get(killerId);

    // Award kill point to killer's faction (or opposing faction of victim)
    if (killer && killer.id !== victimId && (killer.faction === 'sheep' || killer.faction === 'wolf')) {
      if (killer.faction === 'sheep') {
        this.sheepScore = Math.min(TDM_TARGET_SCORE, this.sheepScore + 1);
      } else {
        this.wolfScore = Math.min(TDM_TARGET_SCORE, this.wolfScore + 1);
      }
    } else if (victim) {
      if (victim.faction === 'wolf') {
        this.sheepScore = Math.min(TDM_TARGET_SCORE, this.sheepScore + 1);
      } else if (victim.faction === 'sheep') {
        this.wolfScore = Math.min(TDM_TARGET_SCORE, this.wolfScore + 1);
      }
    }

    // Queue 4s respawn for victim
    if (victim && !this.pendingRespawns.has(victimId)) {
      this.pendingRespawns.set(victimId, {
        combatantId: victimId,
        remainingSec: TDM_RESPAWN_DELAY_SEC,
      });
      if (victim.isPlayer) {
        ctx.events.emit('hud:toast', {
          text: `已被淘汰！${TDM_RESPAWN_DELAY_SEC} 秒后在基地复活！`,
          tone: 'warn',
        });
      }
    }
  }

  /**
   * Restores HP if a combatant takes damage during 3s TDM spawn invulnerability.
   */
  onCombatDamage(ctx: IWorldContext, targetId: string, amount: number): void {
    if (!this.isSpawnInvulnerable(targetId)) return;
    const target = ctx.combatants.get(targetId);
    if (!target || !target.alive) return;
    target.hp = Math.min(target.maxHp, target.hp + amount);
  }

  update(ctx: IWorldContext, dt: number, active: boolean): void {
    if (!active) return;

    this.animTime += dt;

    // 1. Update spawn invulnerability timers
    for (const [id, remaining] of [...this.spawnInvuln.entries()]) {
      const next = remaining - dt;
      const combatant = ctx.combatants.get(id);
      if (next <= 0) {
        this.spawnInvuln.delete(id);
        if (combatant?.meta) {
          combatant.meta.spawnProtected = false;
        }
      } else {
        this.spawnInvuln.set(id, next);
        if (combatant) {
          combatant.hp = combatant.maxHp;
        }
      }
    }

    // 2. Step 4s respawn queue (and catch any dead combatant missed by event)
    for (const c of ctx.combatants.values()) {
      if (!c.alive && !this.pendingRespawns.has(c.id)) {
        this.pendingRespawns.set(c.id, {
          combatantId: c.id,
          remainingSec: TDM_RESPAWN_DELAY_SEC,
        });
      }
    }

    for (const [id, entry] of [...this.pendingRespawns.entries()]) {
      entry.remainingSec -= dt;
      if (entry.remainingSec <= 0) {
        this.pendingRespawns.delete(id);
        const combatant = ctx.combatants.get(id);
        if (combatant) {
          this.respawnCombatant(ctx, combatant);
        }
      }
    }

    // 3. Update Capture Beacons (presence, flip state, animations)
    let sheepBeacons = 0;
    let wolfBeacons = 0;

    for (const b of this.beacons) {
      let sheepCount = 0;
      let wolfCount = 0;

      for (const c of ctx.combatants.values()) {
        if (!c.alive) continue;
        const dist = Math.hypot(
          c.position.x - b.state.position.x,
          c.position.z - b.state.position.z,
        );
        if (dist <= TDM_BEACON_RADIUS) {
          if (c.faction === 'sheep') sheepCount++;
          else if (c.faction === 'wolf') wolfCount++;
        }
      }

      b.state.contested = sheepCount > 0 && wolfCount > 0;
      const prevOwner = b.state.owner;

      if (!b.state.contested && (sheepCount > 0 || wolfCount > 0)) {
        const diff = sheepCount - wolfCount;
        const captureRate = 0.25 * Math.min(3, Math.abs(diff));
        b.state.progress = Math.max(
          -1,
          Math.min(1, b.state.progress + Math.sign(diff) * captureRate * dt),
        );

        if (b.state.progress >= 1 && prevOwner !== 'sheep') {
          b.state.owner = 'sheep';
          ctx.events.emit('hud:toast', {
            text: `羊族占领了【${b.state.nameZh}】！`,
            tone: 'success',
          });
          ctx.events.emit('audio:play', {
            id: 'launch_pad',
            position: { ...b.state.position },
          });
        } else if (b.state.progress <= -1 && prevOwner !== 'wolf') {
          b.state.owner = 'wolf';
          ctx.events.emit('hud:toast', {
            text: `狼族占领了【${b.state.nameZh}】！`,
            tone: 'danger',
          });
          ctx.events.emit('audio:play', {
            id: 'storm_warning',
            position: { ...b.state.position },
          });
        }
      }

      if (b.state.owner === 'sheep') sheepBeacons++;
      else if (b.state.owner === 'wolf') wolfBeacons++;

      // Animate crystal & halo and update faction color
      b.crystal.rotation.y += dt * 1.4;
      b.crystal.position.y = 3.2 + Math.sin(this.animTime * 2.5) * 0.35;
      b.halo.rotation.z += dt * 1.8;

      const color = b.state.contested
        ? COLOR_CONTESTED
        : b.state.owner === 'sheep'
          ? COLOR_SHEEP
          : b.state.owner === 'wolf'
            ? COLOR_WOLF
            : COLOR_NEUTRAL;
      this.applyBeaconColor(b, color);
    }

    // 4. Controlled beacon score ticks (+1 per held beacon every TDM_BEACON_SCORE_INTERVAL_SEC)
    this.scoreTickAcc += dt;
    while (this.scoreTickAcc >= TDM_BEACON_SCORE_INTERVAL_SEC) {
      this.scoreTickAcc -= TDM_BEACON_SCORE_INTERVAL_SEC;
      if (sheepBeacons > 0) {
        this.sheepScore = Math.min(TDM_TARGET_SCORE, this.sheepScore + sheepBeacons);
      }
      if (wolfBeacons > 0) {
        this.wolfScore = Math.min(TDM_TARGET_SCORE, this.wolfScore + wolfBeacons);
      }
    }
  }

  private respawnCombatant(ctx: IWorldContext, combatant: CombatantState): void {
    const pos = this.getSpawnPointForFaction(combatant.faction, this.respawnSeq++);
    combatant.alive = true;
    combatant.hp = combatant.maxHp;
    combatant.shield = Math.min(combatant.maxShield, 50);
    combatant.eliminatedBy = undefined;
    combatant.animState = 'idle';
    combatant.isGliding = false;
    combatant.velocity.x = 0;
    combatant.velocity.y = 0;
    combatant.velocity.z = 0;
    combatant.position.x = pos.x;
    combatant.position.y = pos.y;
    combatant.position.z = pos.z;

    if (!combatant.meta) combatant.meta = {};
    combatant.meta.spawnProtected = true;
    this.spawnInvuln.set(combatant.id, TDM_SPAWN_INVULN_SEC);

    if (combatant.isPlayer) {
      ctx.services.player?.teleport(pos);
      ctx.events.emit('hud:toast', {
        text: `已重新部署！拥有 ${TDM_SPAWN_INVULN_SEC} 秒无敌保护！`,
        tone: 'info',
      });
    } else {
      const rig = ctx.services.characters?.getRig(combatant.id);
      rig?.root.position.set(pos.x, pos.y, pos.z);
    }
  }

  private applyBeaconColor(b: BeaconVisual, hex: number): void {
    b.crystalMat.color.setHex(hex);
    b.crystalMat.emissive.setHex(hex);
    b.ringMat.color.setHex(hex);
    b.beamMat.color.setHex(hex);
  }

  dispose(): void {
    this.sharedGeos.pedestal.dispose();
    this.sharedGeos.crystal.dispose();
    this.sharedGeos.halo.dispose();
    this.sharedGeos.ring.dispose();
    this.sharedGeos.beam.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
    this.pendingRespawns.clear();
    this.spawnInvuln.clear();
  }
}
