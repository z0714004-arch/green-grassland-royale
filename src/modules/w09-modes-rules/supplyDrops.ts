import * as THREE from 'three';
import {
  sampleTerrainHeight,
  WATER_LEVEL,
  type IWorldContext,
  type StormState,
  type Vec3,
  type WeaponId,
} from '@contracts/index';
import {
  createStripedCanvasTexture,
  getStylizedMaterial,
  SeededRandom,
} from '@core/index';

export const SUPPLY_DROP_INTERVAL_SEC = 45;
export const SUPPLY_DROP_START_ALTITUDE = 120;
export const SUPPLY_DROP_DESCENT_SPEED = 14;
const MAX_ACTIVE_DROPS = 6;

const SUPPLY_LOOT_POOL: readonly WeaponId[] = [
  'radish_rpg',
  'bell_sniper',
  'wolf_minigun',
  'bubble_freeze_gun',
  'grapple_launcher',
];

export interface SupplyDropInstance {
  readonly id: string;
  readonly targetPosition: Vec3;
  readonly position: Vec3;
  landed: boolean;
  opened: boolean;
  elapsedSec: number;
  readonly root: THREE.Group;
  readonly parachute: THREE.Group;
  readonly skyBeam: THREE.Mesh;
  readonly smokePuffs: THREE.Mesh[];
}

/**
 * Battle Royale Parachute Supply Drops:
 * Every 45s spawns a glowing blue crate descending under a colorful striped parachute
 * with a tall sky-beam beacon & landing smoke puffs. Emits `supply:drop` on touchdown!
 */
export class SupplyDropManager {
  readonly group: THREE.Group;
  private readonly drops: SupplyDropInstance[] = [];
  private readonly sharedGeos: {
    crate: THREE.BoxGeometry;
    trim: THREE.BoxGeometry;
    canopy: THREE.SphereGeometry;
    cord: THREE.CylinderGeometry;
    beam: THREE.CylinderGeometry;
    smoke: THREE.SphereGeometry;
  };
  private readonly sharedMats: THREE.Material[] = [];
  private readonly canopyTex: THREE.CanvasTexture | null;
  private readonly canopyMat: THREE.MeshStandardMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly smokeMat: THREE.MeshBasicMaterial;

  private rng: SeededRandom;
  private intervalSec: number;
  private spawnTimer = 0;
  private nextId = 1;

  constructor(seed = 7709, intervalSec = SUPPLY_DROP_INTERVAL_SEC) {
    this.rng = new SeededRandom(seed);
    this.intervalSec = intervalSec;
    this.group = new THREE.Group();
    this.group.name = 'w09-supply-drops';

    this.sharedGeos = {
      crate: new THREE.BoxGeometry(1.9, 1.9, 1.9),
      trim: new THREE.BoxGeometry(2.04, 0.3, 2.04),
      canopy: new THREE.SphereGeometry(3.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      cord: new THREE.CylinderGeometry(0.03, 0.03, 4.4, 5),
      beam: new THREE.CylinderGeometry(0.45, 0.95, 165, 12, 1, true),
      smoke: new THREE.SphereGeometry(0.65, 8, 6),
    };

    const isJsdom =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    this.canopyTex = isJsdom
      ? null
      : createStripedCanvasTexture('#38bdf8', '#facc15', 8);
    this.canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      ...(this.canopyTex ? { map: this.canopyTex } : {}),
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.sharedMats.push(this.canopyMat, this.beamMat, this.smokeMat);
  }

  reset(seed?: number): void {
    if (seed !== undefined) {
      this.rng = new SeededRandom(seed);
    }
    for (const drop of this.drops) {
      this.group.remove(drop.root);
    }
    this.drops.length = 0;
    this.spawnTimer = 0;
  }

  getDrops(): readonly SupplyDropInstance[] {
    return this.drops;
  }

  /**
   * Spawns a new parachute supply drop descending onto targetPos (or a random safe-zone spot).
   */
  spawnSupplyDrop(
    ctx: IWorldContext,
    storm?: StormState,
    explicitTarget?: Vec3,
  ): SupplyDropInstance {
    // Evict oldest opened or oldest drop if cap reached
    if (this.drops.length >= MAX_ACTIVE_DROPS) {
      const oldestIdx = this.drops.findIndex((d) => d.opened);
      const removeIdx = oldestIdx >= 0 ? oldestIdx : 0;
      const [removed] = this.drops.splice(removeIdx, 1);
      if (removed) {
        this.group.remove(removed.root);
      }
    }

    const target = explicitTarget
      ? {
          x: explicitTarget.x,
          y: sampleTerrainHeight(explicitTarget.x, explicitTarget.z),
          z: explicitTarget.z,
        }
      : this.pickDropTarget(storm);

    const id = `supply-${this.nextId++}`;
    const startY = target.y + SUPPLY_DROP_START_ALTITUDE;

    const root = new THREE.Group();
    root.name = `w09-${id}`;
    root.position.set(target.x, startY, target.z);

    // Glowing blue crate body
    const crateMat = getStylizedMaterial('w09-supply-crate', {
      color: '#0284c7',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.25,
    });
    const trimMat = getStylizedMaterial('w09-supply-trim', {
      color: '#facc15',
      emissive: '#ca8a04',
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.4,
    });
    const cordMat = getStylizedMaterial('w09-supply-cord', {
      color: '#e2e8f0',
      roughness: 0.8,
    });

    const crate = new THREE.Mesh(this.sharedGeos.crate, crateMat);
    crate.position.y = 0.95;
    root.add(crate);

    const trimBottom = new THREE.Mesh(this.sharedGeos.trim, trimMat);
    trimBottom.position.y = 0.25;
    const trimTop = new THREE.Mesh(this.sharedGeos.trim, trimMat);
    trimTop.position.y = 1.68;
    root.add(trimBottom, trimTop);

    // Parachute canopy + 4 suspension cords
    const parachute = new THREE.Group();
    parachute.position.y = 5.4;
    const canopy = new THREE.Mesh(this.sharedGeos.canopy, this.canopyMat);
    canopy.position.y = 0.6;
    parachute.add(canopy);

    const cordOffsets: ReadonlyArray<readonly [number, number]> = [
      [-1.1, -1.1],
      [1.1, -1.1],
      [-1.1, 1.1],
      [1.1, 1.1],
    ];
    for (const [cx, cz] of cordOffsets) {
      const cord = new THREE.Mesh(this.sharedGeos.cord, cordMat);
      cord.position.set(cx * 0.6, -1.8, cz * 0.6);
      cord.rotation.z = cx > 0 ? -0.22 : 0.22;
      cord.rotation.x = cz > 0 ? 0.22 : -0.22;
      parachute.add(cord);
    }
    root.add(parachute);

    // Tall sky-beam beacon visible across the island
    const skyBeam = new THREE.Mesh(this.sharedGeos.beam, this.beamMat);
    skyBeam.position.y = 82.5;
    root.add(skyBeam);

    // Pooled landing smoke puffs (hidden until touchdown)
    const smokePuffs: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(this.sharedGeos.smoke, this.smokeMat);
      puff.visible = false;
      root.add(puff);
      smokePuffs.push(puff);
    }

    this.group.add(root);

    const instance: SupplyDropInstance = {
      id,
      targetPosition: target,
      position: { x: target.x, y: startY, z: target.z },
      landed: false,
      opened: false,
      elapsedSec: 0,
      root,
      parachute,
      skyBeam,
      smokePuffs,
    };
    this.drops.push(instance);

    ctx.events.emit('hud:toast', {
      text: '空投补给正在空降青青草原！跟随蓝色光柱前往争夺！',
      tone: 'info',
    });

    return instance;
  }

  private pickDropTarget(storm?: StormState): Vec3 {
    const center = storm ? storm.nextCenter : { x: 0, y: 0, z: 0 };
    const radius = storm ? Math.max(30, storm.currentRadius * 0.65) : 220;

    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = this.rng.range(0, Math.PI * 2);
      const dist = Math.sqrt(this.rng.next()) * radius;
      const x = Math.max(-400, Math.min(400, center.x + Math.cos(angle) * dist));
      const z = Math.max(-400, Math.min(400, center.z + Math.sin(angle) * dist));
      const y = sampleTerrainHeight(x, z);
      if (y > WATER_LEVEL + 1.0) {
        return { x, y, z };
      }
    }
    const fallbackY = sampleTerrainHeight(center.x, center.z);
    return { x: center.x, y: Math.max(WATER_LEVEL + 1, fallbackY), z: center.z };
  }

  update(ctx: IWorldContext, dt: number, active: boolean, storm: StormState): void {
    if (!active) return;

    const playerId = ctx.services.player?.getPlayerId();
    const player = playerId ? ctx.combatants.get(playerId) : undefined;

    for (const drop of this.drops) {
      drop.elapsedSec += dt;

      if (!drop.landed) {
        drop.position.y = Math.max(
          drop.targetPosition.y,
          drop.position.y - SUPPLY_DROP_DESCENT_SPEED * dt,
        );
        drop.root.position.set(drop.position.x, drop.position.y, drop.position.z);
        drop.parachute.rotation.z = Math.sin(drop.elapsedSec * 2.1) * 0.12;
        drop.parachute.rotation.x = Math.cos(drop.elapsedSec * 1.6) * 0.08;

        if (drop.position.y <= drop.targetPosition.y + 0.05) {
          drop.position.y = drop.targetPosition.y;
          drop.landed = true;
          drop.parachute.visible = false;
          for (const puff of drop.smokePuffs) {
            puff.visible = true;
          }

          // Emit supply:drop event & register world loot/anchor
          const landedPos: Vec3 = { ...drop.position };
          ctx.lootAnchors.push({
            id: drop.id,
            position: landedPos,
            tier: 'supply',
            poiId: 'supply_drop',
            ownerWindow: 'w09',
          });
          const rewardWeapon = this.rng.pick(SUPPLY_LOOT_POOL);
          ctx.services.weapons?.spawnWorldLoot(rewardWeapon, 'legendary', {
            x: landedPos.x + 1.4,
            y: landedPos.y + 0.5,
            z: landedPos.z,
          });
          ctx.events.emit('supply:drop', { id: drop.id, position: landedPos });
          ctx.events.emit('hud:toast', {
            text: '空投补给已着陆！靠近蓝色补给箱领取传说武器与护盾！',
            tone: 'success',
          });
          ctx.events.emit('audio:play', {
            id: 'chest_open',
            position: landedPos,
            volume: 0.7,
          });
        }
      } else {
        // Animate rising landing smoke flare puffs while unopened
        for (let i = 0; i < drop.smokePuffs.length; i++) {
          const puff = drop.smokePuffs[i]!;
          if (drop.opened) {
            puff.visible = false;
            continue;
          }
          const phase = (drop.elapsedSec * 0.75 + i * 0.25) % 1;
          puff.position.set(
            Math.sin(drop.elapsedSec * 2 + i * 1.7) * (0.4 + phase * 0.7),
            2.1 + phase * 7.5,
            Math.cos(drop.elapsedSec * 1.8 + i * 2.1) * (0.4 + phase * 0.7),
          );
          const scale = 0.65 + phase * 1.6;
          puff.scale.set(scale, scale, scale);
        }

        // Allow local player to open landed supply crate on approach
        if (!drop.opened && player && player.alive) {
          const dist = Math.hypot(
            player.position.x - drop.position.x,
            player.position.z - drop.position.z,
          );
          if (dist <= 3.2 && Math.abs(player.position.y - drop.position.y) <= 3.5) {
            drop.opened = true;
            drop.skyBeam.visible = false;
            const bonusWeapon = this.rng.pick(SUPPLY_LOOT_POOL);
            ctx.services.weapons?.giveWeapon(player.id, bonusWeapon, 'legendary');
            player.shield = Math.min(player.maxShield, player.shield + 50);
            player.materials.wood += 150;
            player.materials.stone += 150;
            player.materials.metal += 150;

            ctx.events.emit('chest:opened', {
              combatantId: player.id,
              chestId: drop.id,
              position: { ...drop.position },
            });
            ctx.events.emit('audio:play', {
              id: 'chest_open',
              position: { ...drop.position },
            });
            ctx.events.emit('hud:toast', {
              text: '开启空投补给箱！获得传说装备 +50 护盾 +150 全材料！',
              tone: 'success',
            });
          }
        }
      }
    }

    this.spawnTimer += dt;
    if (this.spawnTimer >= this.intervalSec) {
      this.spawnTimer -= this.intervalSec;
      this.spawnSupplyDrop(ctx, storm);
    }
  }

  dispose(): void {
    this.reset();
    this.sharedGeos.crate.dispose();
    this.sharedGeos.trim.dispose();
    this.sharedGeos.canopy.dispose();
    this.sharedGeos.cord.dispose();
    this.sharedGeos.beam.dispose();
    this.sharedGeos.smoke.dispose();
    for (const mat of this.sharedMats) mat.dispose();
    this.canopyTex?.dispose();
  }
}
