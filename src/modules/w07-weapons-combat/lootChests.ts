import * as THREE from 'three';
import {
  sampleTerrainHeight,
  type CombatantState,
  type IWorldContext,
  type LootAnchor,
  type Vec3,
  type WeaponId,
  type WeaponRarity,
} from '@contracts/index';
import { SeededRandom, getStylizedMaterial } from '@core/index';
import type { CombatVfxSystem } from './combatVfx';
import type { InventoryManager } from './inventoryManager';
import {
  CHEST_WEAPON_POOL,
  CONSUMABLE_LOOT_POOL,
  FLOOR_LOOT_WEAPONS,
  SUPPLY_WEAPON_POOL,
  getRaritySpec,
  getWeaponDefById,
  rollWeightedRarity,
} from './weaponCatalog';
import { createWeaponMesh } from './weaponModels';

export interface WorldChestInstance {
  readonly id: string;
  readonly isSupplyCrate: boolean;
  readonly position: Vec3;
  readonly root: THREE.Group;
  readonly lidPivot: THREE.Group;
  readonly beaconMesh: THREE.Mesh;
  readonly parachuteGroup?: THREE.Group;
  opened: boolean;
  openAnim: number;
  targetGroundY: number;
  falling: boolean;
}

export interface WorldLootDrop {
  readonly id: string;
  readonly weaponId: WeaponId;
  readonly rarity: WeaponRarity;
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly root: THREE.Group;
  readonly itemSpinGroup: THREE.Group;
  grounded: boolean;
  age: number;
}

const CHEST_INTERACT_RADIUS = 3.8;
const LOOT_INTERACT_RADIUS = 3.0;

export class LootChestManager {
  readonly root = new THREE.Group();
  private readonly chests = new Map<string, WorldChestInstance>();
  private readonly drops = new Map<string, WorldLootDrop>();
  private readonly processedAnchors = new Set<string>();
  private readonly rng = new SeededRandom(20260707);
  private nextLootId = 1;
  private promptEl: HTMLDivElement | null = null;

  constructor(
    ctx: IWorldContext,
    private readonly inventory: InventoryManager,
    private readonly vfx: CombatVfxSystem,
  ) {
    this.root.name = 'w07-loot-and-chests';
    ctx.scene.add(this.root);

    if (typeof document !== 'undefined' && ctx.hudRoot) {
      this.promptEl = document.createElement('div');
      this.promptEl.id = 'w07-interact-prompt';
      this.promptEl.style.cssText =
        'position:fixed;left:50%;bottom:26%;transform:translateX(-50%);background:rgba(15,23,42,0.86);color:#fef08a;padding:8px 16px;border-radius:10px;font-weight:700;font-size:14px;border:1px solid rgba(250,204,21,0.55);pointer-events:none;display:none;z-index:25;box-shadow:0 6px 20px rgba(0,0,0,0.35);';
      ctx.hudRoot.appendChild(this.promptEl);
    }

    this.syncLootAnchors(ctx);
  }

  getChests(): readonly WorldChestInstance[] {
    return [...this.chests.values()];
  }

  getChest(id: string): WorldChestInstance | undefined {
    return this.chests.get(id);
  }

  getDrops(): readonly WorldLootDrop[] {
    return [...this.drops.values()];
  }

  getDrop(id: string): WorldLootDrop | undefined {
    return this.drops.get(id);
  }

  syncLootAnchors(ctx: IWorldContext): void {
    for (const anchor of ctx.lootAnchors) {
      if (this.processedAnchors.has(anchor.id)) continue;
      this.processedAnchors.add(anchor.id);

      if (anchor.tier === 'chest') {
        this.spawnChest(anchor.id, anchor.position, false);
      } else if (anchor.tier === 'supply') {
        this.spawnSupplyCrate(anchor.id, anchor.position, false);
      } else if (anchor.tier === 'floor') {
        const weaponId = this.rng.pick(FLOOR_LOOT_WEAPONS);
        const rarity = rollWeightedRarity(() => this.rng.next(), 'common');
        this.spawnWorldLoot(weaponId, rarity, anchor.position);
      }
    }
  }

  spawnChest(id: string, position: Vec3, isSupplyCrate = false): WorldChestInstance {
    const existing = this.chests.get(id);
    if (existing) return existing;

    const groundY = Math.max(position.y, sampleTerrainHeight(position.x, position.z));
    const root = new THREE.Group();
    root.name = `w07-chest-${id}`;
    root.position.set(position.x, groundY, position.z);

    const baseWoodMat = getStylizedMaterial(
      isSupplyCrate ? 'w07-supply-body' : 'w07-chest-wood',
      {
        color: isSupplyCrate ? 0x0284c7 : 0x92400e,
        roughness: isSupplyCrate ? 0.45 : 0.72,
        metalness: isSupplyCrate ? 0.35 : 0.08,
      },
    );
    const goldMat = getStylizedMaterial('w07-chest-gold', {
      color: 0xfacc15,
      roughness: 0.25,
      metalness: 0.8,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
    });

    // Chest base
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(isSupplyCrate ? 1.55 : 1.32, isSupplyCrate ? 1.05 : 0.72, isSupplyCrate ? 1.55 : 0.92),
      baseWoodMat,
    );
    base.position.y = isSupplyCrate ? 0.525 : 0.36;
    base.castShadow = true;
    base.receiveShadow = true;
    root.add(base);

    // Decorative golden trim bands
    const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.14, isSupplyCrate ? 1.08 : 0.75, isSupplyCrate ? 1.6 : 0.96), goldMat);
    bandL.position.set(-0.42, isSupplyCrate ? 0.525 : 0.36, 0);
    const bandR = bandL.clone();
    bandR.position.x = 0.42;
    root.add(bandL, bandR);

    // Glowing lock clasp
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.08), goldMat);
    clasp.position.set(0, isSupplyCrate ? 0.85 : 0.65, isSupplyCrate ? 0.8 : 0.48);
    root.add(clasp);

    // Hinged lid pivot at rear top edge
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, isSupplyCrate ? 1.05 : 0.72, isSupplyCrate ? -0.76 : -0.45);
    root.add(lidPivot);

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(isSupplyCrate ? 1.58 : 1.36, 0.32, isSupplyCrate ? 1.58 : 0.94),
      baseWoodMat,
    );
    lid.position.set(0, 0.16, isSupplyCrate ? 0.76 : 0.45);
    lid.castShadow = true;
    lidPivot.add(lid);

    const lidTrim = new THREE.Mesh(
      new THREE.BoxGeometry(isSupplyCrate ? 1.62 : 1.4, 0.08, isSupplyCrate ? 1.62 : 0.98),
      goldMat,
    );
    lidTrim.position.set(0, 0.04, isSupplyCrate ? 0.76 : 0.45);
    lidPivot.add(lidTrim);

    // Soft glowing golden/cyan beacon beam
    const beaconMat = new THREE.MeshBasicMaterial({
      color: isSupplyCrate ? 0x38bdf8 : 0xfacc15,
      transparent: true,
      opacity: isSupplyCrate ? 0.28 : 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beaconMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(isSupplyCrate ? 0.35 : 0.22, isSupplyCrate ? 0.75 : 0.55, isSupplyCrate ? 24 : 5.5, 10, 1, true),
      beaconMat,
    );
    beaconMesh.position.y = isSupplyCrate ? 12 : 2.9;
    root.add(beaconMesh);

    let parachuteGroup: THREE.Group | undefined;
    if (isSupplyCrate) {
      parachuteGroup = new THREE.Group();
      const canopyMat = getStylizedMaterial('w07-supply-chute', {
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.25,
        side: THREE.DoubleSide,
      });
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(2.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        canopyMat,
      );
      canopy.position.y = 3.2;
      parachuteGroup.add(canopy);
      root.add(parachuteGroup);
    }

    this.root.add(root);

    const chest: WorldChestInstance = {
      id,
      isSupplyCrate,
      position: { x: position.x, y: groundY, z: position.z },
      root,
      lidPivot,
      beaconMesh,
      parachuteGroup,
      opened: false,
      openAnim: 0,
      targetGroundY: groundY,
      falling: false,
    };
    this.chests.set(id, chest);
    return chest;
  }

  spawnSupplyCrate(id: string, position: Vec3, dropFromSky = true): WorldChestInstance {
    const chest = this.spawnChest(id, position, true);
    const groundY = sampleTerrainHeight(position.x, position.z);
    chest.targetGroundY = groundY;
    if (dropFromSky) {
      chest.position.y = groundY + 34;
      chest.root.position.y = chest.position.y;
      chest.falling = true;
      if (chest.parachuteGroup) chest.parachuteGroup.visible = true;
    } else if (chest.parachuteGroup) {
      chest.parachuteGroup.visible = false;
    }
    return chest;
  }

  spawnWorldLoot(
    weaponId: WeaponId,
    rarity: WeaponRarity,
    position: Vec3,
    initialVelocity?: Vec3,
  ): string {
    const id = `loot-${this.nextLootId++}`;
    const groundY = sampleTerrainHeight(position.x, position.z);
    const startY = initialVelocity ? Math.max(position.y, groundY + 0.55) : Math.max(position.y, groundY + 0.55);
    const spec = getRaritySpec(rarity);

    const root = new THREE.Group();
    root.name = `w07-loot-${id}`;
    root.position.set(position.x, startY, position.z);

    // Floating spinning weapon preview
    const itemSpinGroup = new THREE.Group();
    const model = createWeaponMesh(weaponId, rarity);
    model.root.scale.setScalar(1.25);
    itemSpinGroup.add(model.root);
    root.add(itemSpinGroup);

    // Vertical rarity light beam
    const beamMat = new THREE.MeshBasicMaterial({
      color: spec.colorInt,
      transparent: true,
      opacity: rarity === 'legendary' ? 0.36 : 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamHeight = rarity === 'legendary' ? 5.2 : rarity === 'epic' ? 4.4 : 3.2;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.34, beamHeight, 10, 1, true),
      beamMat,
    );
    beam.position.y = beamHeight * 0.5 - 0.35;
    root.add(beam);

    // Ground rarity halo ring
    const haloMat = new THREE.MeshBasicMaterial({
      color: spec.colorInt,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.52, 18), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.45;
    root.add(halo);

    this.root.add(root);

    const drop: WorldLootDrop = {
      id,
      weaponId,
      rarity,
      position: { x: position.x, y: startY, z: position.z },
      velocity: initialVelocity
        ? { ...initialVelocity }
        : { x: 0, y: 0, z: 0 },
      root,
      itemSpinGroup,
      grounded: !initialVelocity,
      age: 0,
    };
    this.drops.set(id, drop);
    return id;
  }

  openChest(
    ctx: IWorldContext,
    chestId: string,
    combatantId: string,
  ): { weaponDropId: string; consumableDropId: string } | null {
    const chest = this.chests.get(chestId);
    if (!chest || chest.opened) return null;

    chest.opened = true;
    chest.beaconMesh.visible = false;
    if (chest.parachuteGroup) chest.parachuteGroup.visible = false;

    const opener = ctx.combatants.get(combatantId);
    const isSupply = chest.isSupplyCrate;

    // Roll 1 weapon + 1 consumable
    const weaponId = this.rng.pick(isSupply ? SUPPLY_WEAPON_POOL : CHEST_WEAPON_POOL);
    const weaponRarity: WeaponRarity = isSupply
      ? 'legendary'
      : rollWeightedRarity(() => this.rng.next(), 'uncommon');
    const consumableId = this.rng.pick(CONSUMABLE_LOOT_POOL);
    const consumableRarity: WeaponRarity = isSupply ? 'epic' : getWeaponDefById(consumableId).rarity;

    // Eject in a joyful sparkling fountain arc around the chest!
    const angleA = this.rng.range(0, Math.PI * 2);
    const angleB = angleA + Math.PI * 0.85;
    const spawnOrigin: Vec3 = {
      x: chest.position.x,
      y: chest.position.y + 1.15,
      z: chest.position.z,
    };

    const weaponDropId = this.spawnWorldLoot(weaponId, weaponRarity, spawnOrigin, {
      x: Math.cos(angleA) * 3.4,
      y: 6.4,
      z: Math.sin(angleA) * 3.4,
    });
    const consumableDropId = this.spawnWorldLoot(consumableId, consumableRarity, spawnOrigin, {
      x: Math.cos(angleB) * 3.1,
      y: 5.8,
      z: Math.sin(angleB) * 3.1,
    });

    // Grant bonus ammo & building materials directly to opener
    if (opener) {
      this.inventory.grantAmmo(opener, isSupply ? 1.0 : 0.55);
      const mult = isSupply ? 2 : 1;
      opener.materials.wood = Math.min(999, opener.materials.wood + 40 * mult);
      opener.materials.stone = Math.min(999, opener.materials.stone + 25 * mult);
      opener.materials.metal = Math.min(999, opener.materials.metal + 15 * mult);
    }

    this.vfx.spawnImpactSparks(spawnOrigin, { x: 0, y: 1, z: 0 }, 0xfacc15, 16, 8.5);
    this.vfx.spawnFloatingNumber(spawnOrigin, isSupply ? 'LEGENDARY DROP!' : 'TREASURE!', '#facc15', 1.25);

    ctx.events.emit('chest:opened', {
      combatantId,
      chestId: chest.id,
      position: { ...chest.position },
    });
    ctx.events.emit('audio:play', {
      id: 'chest_open',
      position: { ...chest.position },
    });
    ctx.events.emit('hud:toast', {
      text: isSupply
        ? `开启传说空投补给箱！掉落 ${getWeaponDefById(weaponId).nameZh}`
        : `开启青青草原宝箱！获得 ${getWeaponDefById(weaponId).nameZh} + 补给`,
      tone: 'success',
    });

    return { weaponDropId, consumableDropId };
  }

  pickupLoot(ctx: IWorldContext, lootId: string, combatantId: string): boolean {
    const drop = this.drops.get(lootId);
    const combatant = ctx.combatants.get(combatantId);
    if (!drop || !combatant || !combatant.alive) return false;

    this.inventory.giveWeapon(combatant, drop.weaponId, drop.rarity, true);

    const pos = { ...drop.position };
    const weaponId = drop.weaponId;
    const raritySpec = getRaritySpec(drop.rarity);
    const def = getWeaponDefById(weaponId);

    this.removeDrop(lootId);

    ctx.events.emit('loot:picked', {
      combatantId,
      weaponId,
      position: pos,
    });
    ctx.events.emit('audio:play', { id: 'ui_click', position: pos });
    if (combatant.isPlayer) {
      ctx.events.emit('hud:toast', {
        text: `拾取 [${raritySpec.labelZh}] ${def.nameZh}`,
        tone: 'info',
      });
    }
    return true;
  }

  interactNearest(ctx: IWorldContext, combatant: CombatantState): boolean {
    // 1. Prioritize unopened chests / landed supply crates
    const nearestChest = this.findNearestUnopenedChest(combatant.position, CHEST_INTERACT_RADIUS);
    if (nearestChest) {
      return this.openChest(ctx, nearestChest.id, combatant.id) !== null;
    }

    // 2. Otherwise pick up nearest floor loot drop
    const nearestDrop = this.findNearestDrop(combatant.position, LOOT_INTERACT_RADIUS);
    if (nearestDrop) {
      return this.pickupLoot(ctx, nearestDrop.id, combatant.id);
    }
    return false;
  }

  private findNearestUnopenedChest(pos: Vec3, maxDist: number): WorldChestInstance | null {
    let best: WorldChestInstance | null = null;
    let bestD = maxDist;
    for (const c of this.chests.values()) {
      if (c.opened || c.falling) continue;
      const d = Math.hypot(c.position.x - pos.x, c.position.y - pos.y, c.position.z - pos.z);
      if (d <= bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private findNearestDrop(pos: Vec3, maxDist: number): WorldLootDrop | null {
    let best: WorldLootDrop | null = null;
    let bestD = maxDist;
    for (const drop of this.drops.values()) {
      const d = Math.hypot(drop.position.x - pos.x, drop.position.y - pos.y, drop.position.z - pos.z);
      if (d <= bestD) {
        bestD = d;
        best = drop;
      }
    }
    return best;
  }

  private removeDrop(lootId: string): void {
    const drop = this.drops.get(lootId);
    if (!drop) return;
    this.root.remove(drop.root);
    drop.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (o.material instanceof THREE.MeshBasicMaterial) {
          o.material.dispose();
        }
      }
    });
    this.drops.delete(lootId);
  }

  resetChests(ctx: IWorldContext): void {
    const anchorIds = new Set(ctx.lootAnchors.map((a) => a.id));
    for (const [id, c] of this.chests) {
      if (c.isSupplyCrate && !anchorIds.has(id)) {
        this.root.remove(c.root);
        c.root.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            if (o.material instanceof THREE.MeshBasicMaterial) {
              o.material.dispose();
            }
          }
        });
        this.chests.delete(id);
        continue;
      }
      c.opened = false;
      c.openAnim = 0;
      c.lidPivot.rotation.x = 0;
      c.beaconMesh.visible = true;
    }
    for (const id of [...this.drops.keys()]) {
      this.removeDrop(id);
    }
    this.processedAnchors.clear();
    for (const id of this.chests.keys()) {
      this.processedAnchors.add(id);
    }
    this.syncLootAnchors(ctx);
  }

  update(ctx: IWorldContext, dt: number): void {
    // Pick up any loot anchors registered after init
    if (ctx.lootAnchors.length > this.processedAnchors.size) {
      this.syncLootAnchors(ctx);
    }

    // Animate chests (lid opening, beacon shimmer, supply crate parachute descent)
    for (const c of this.chests.values()) {
      if (c.falling) {
        c.position.y -= 7.5 * dt;
        if (c.position.y <= c.targetGroundY) {
          c.position.y = c.targetGroundY;
          c.falling = false;
          if (c.parachuteGroup) c.parachuteGroup.visible = false;
          this.vfx.spawnImpactSparks(c.position, { x: 0, y: 1, z: 0 }, 0x38bdf8, 12, 7);
        }
        c.root.position.y = c.position.y;
      }

      if (c.opened && c.openAnim < 1) {
        c.openAnim = Math.min(1, c.openAnim + dt * 3.8);
        c.lidPivot.rotation.x = -c.openAnim * 1.95;
      } else if (!c.opened) {
        c.beaconMesh.rotation.y += dt * 1.1;
      }
    }

    // Animate world loot drops (fountain arc physics + floating spin)
    for (const drop of this.drops.values()) {
      drop.age += dt;
      if (!drop.grounded) {
        drop.velocity.y -= 18 * dt;
        drop.position.x += drop.velocity.x * dt;
        drop.position.y += drop.velocity.y * dt;
        drop.position.z += drop.velocity.z * dt;
        const groundY = sampleTerrainHeight(drop.position.x, drop.position.z) + 0.55;
        if (drop.position.y <= groundY) {
          drop.position.y = groundY;
          drop.velocity.x = 0;
          drop.velocity.y = 0;
          drop.velocity.z = 0;
          drop.grounded = true;
        }
        drop.root.position.set(drop.position.x, drop.position.y, drop.position.z);
      } else {
        const bob = Math.sin(drop.age * 3.2) * 0.14;
        drop.itemSpinGroup.position.y = bob;
      }
      drop.itemSpinGroup.rotation.y += dt * 1.9;
    }

    // Update optional [E] HUD prompt for local player
    if (this.promptEl) {
      const playerId = ctx.services.player?.getPlayerId();
      const player = playerId ? ctx.combatants.get(playerId) : undefined;
      if (player && player.alive) {
        const chest = this.findNearestUnopenedChest(player.position, CHEST_INTERACT_RADIUS);
        const drop = chest ? null : this.findNearestDrop(player.position, LOOT_INTERACT_RADIUS);
        if (chest) {
          this.promptEl.textContent = chest.isSupplyCrate
            ? '[E] 开启传说空投补给箱'
            : '[E] 开启青青草原宝箱';
          this.promptEl.style.display = 'block';
        } else if (drop) {
          const def = getWeaponDefById(drop.weaponId);
          const r = getRaritySpec(drop.rarity);
          this.promptEl.textContent = `[E] 拾取 [${r.labelZh}] ${def.nameZh}`;
          this.promptEl.style.display = 'block';
        } else {
          this.promptEl.style.display = 'none';
        }
      } else {
        this.promptEl.style.display = 'none';
      }
    }
  }

  dispose(ctx: IWorldContext): void {
    for (const id of [...this.drops.keys()]) {
      this.removeDrop(id);
    }
    for (const c of this.chests.values()) {
      c.root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (o.material instanceof THREE.MeshBasicMaterial) {
            o.material.dispose();
          }
        }
      });
    }
    this.chests.clear();
    this.processedAnchors.clear();
    ctx.scene.remove(this.root);
    if (this.promptEl && this.promptEl.parentElement) {
      this.promptEl.parentElement.removeChild(this.promptEl);
      this.promptEl = null;
    }
  }
}

export type LootAnchorInput = LootAnchor;
