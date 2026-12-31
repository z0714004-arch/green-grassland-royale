import type {
  CombatantState,
  InventorySlot,
  IWorldContext,
  Vec3,
  WeaponId,
  WeaponRarity,
} from '@contracts/index';
import {
  getRarityRank,
  getScaledWeaponStats,
  getWeaponDefById,
  getWeaponMeta,
} from './weaponCatalog';

export const HOTBAR_SIZE = 6;
export const PAN_DEFLECT_WINDOW_SEC = 0.48;
export const PAN_DEFLECT_COOLDOWN_SEC = 1.1;

export interface ReloadState {
  slotIndex: number;
  weaponId: WeaponId;
  startedAt: number;
  durationSec: number;
}

export interface ChannelState {
  slotIndex: number;
  weaponId: WeaponId;
  startedAt: number;
  durationSec: number;
  originPos: Vec3;
}

export interface CombatantInventory {
  combatantId: string;
  slots: Array<InventorySlot | null>;
  activeSlot: number;
  reload: ReloadState | null;
  channel: ChannelState | null;
  lastShotAt: number;
  bloomDeg: number;
  minigunSpin: number;
  panDeflectUntil: number;
  panDeflectReadyAt: number;
  frozenUntil: number;
  lowGravityUntil: number;
}

export interface ConsumableCompleteEvent {
  combatantId: string;
  weaponId: WeaponId;
  healedHp: number;
  healedShield: number;
  position: Vec3;
}

export class InventoryManager {
  private readonly inventories = new Map<string, CombatantInventory>();

  createSlot(weaponId: WeaponId, rarity?: WeaponRarity): InventorySlot {
    const def = getWeaponDefById(weaponId);
    const meta = getWeaponMeta(weaponId);
    const effectiveRarity = rarity ?? def.rarity;
    const slot: InventorySlot = {
      weaponId,
      rarity: effectiveRarity,
      ammoInMag: def.magSize,
      reserveAmmo: meta.defaultReserveAmmo,
    };
    if (meta.defaultCharges !== undefined) {
      slot.charges = meta.defaultCharges;
    }
    return slot;
  }

  ensureInventory(combatant: CombatantState, syncActiveWeapon = true): CombatantInventory {
    let inv = this.inventories.get(combatant.id);
    if (!inv) {
      const slots: Array<InventorySlot | null> = [
        this.createSlot('harvest_pan', 'rare'),
        this.createSlot('grassland_ar', 'uncommon'),
        this.createSlot('wool_pump_shotgun', 'rare'),
        this.createSlot('wind_shock_grenade', 'rare'),
        this.createSlot('clover_shield_potion', 'rare'),
        null,
      ];

      // Respect combatant's initial activeWeaponId if set before inventory creation
      let activeSlot = 1;
      const existingIdx = slots.findIndex((s) => s?.weaponId === combatant.activeWeaponId);
      if (existingIdx >= 0) {
        activeSlot = existingIdx;
      } else if (combatant.activeWeaponId) {
        slots[5] = this.createSlot(combatant.activeWeaponId);
        activeSlot = 5;
      }

      inv = {
        combatantId: combatant.id,
        slots,
        activeSlot,
        reload: null,
        channel: null,
        lastShotAt: -999,
        bloomDeg: 0,
        minigunSpin: 0,
        panDeflectUntil: -999,
        panDeflectReadyAt: -999,
        frozenUntil: -999,
        lowGravityUntil: -999,
      };
      this.inventories.set(combatant.id, inv);
      this.syncCombatant(combatant, inv);
    } else if (syncActiveWeapon && combatant.activeWeaponId) {
      // Keep synced if external code mutated combatant.activeWeaponId directly (without mutual recursion)
      const current = inv.slots[inv.activeSlot];
      if (!current || current.weaponId !== combatant.activeWeaponId) {
        const idx = inv.slots.findIndex((s) => s?.weaponId === combatant.activeWeaponId);
        if (idx >= 0) {
          inv.activeSlot = idx;
        } else {
          this.giveWeapon(combatant, combatant.activeWeaponId);
        }
      }
    }
    return inv;
  }

  getInventory(combatantId: string): CombatantInventory | undefined {
    return this.inventories.get(combatantId);
  }

  removeInventory(combatantId: string): void {
    this.inventories.delete(combatantId);
  }

  clearAll(): void {
    this.inventories.clear();
  }

  getActiveSlot(combatant: CombatantState): InventorySlot {
    const inv = this.ensureInventory(combatant);
    const slot = inv.slots[inv.activeSlot];
    if (slot) return slot;
    // Fallback to slot 0 harvest pan
    inv.activeSlot = 0;
    const pan = inv.slots[0] ?? this.createSlot('harvest_pan', 'rare');
    inv.slots[0] = pan;
    this.syncCombatant(combatant, inv);
    return pan;
  }

  selectSlot(combatant: CombatantState, slotIndex: number): boolean {
    const inv = this.ensureInventory(combatant);
    if (slotIndex < 0 || slotIndex >= HOTBAR_SIZE) return false;
    const target = inv.slots[slotIndex];
    if (!target) return false;
    if (inv.activeSlot !== slotIndex) {
      inv.reload = null;
      inv.channel = null;
      inv.bloomDeg = 0;
      inv.lastShotAt = -999;
    }
    inv.activeSlot = slotIndex;
    combatant.isBuildingMode = false;
    this.syncCombatant(combatant, inv);
    return true;
  }

  cycleSlot(combatant: CombatantState, direction: 1 | -1): boolean {
    const inv = this.ensureInventory(combatant);
    for (let step = 1; step <= HOTBAR_SIZE; step++) {
      const candidate = (inv.activeSlot + direction * step + HOTBAR_SIZE) % HOTBAR_SIZE;
      if (inv.slots[candidate]) {
        return this.selectSlot(combatant, candidate);
      }
    }
    return false;
  }

  findQuickGadgetSlot(combatant: CombatantState): number {
    const inv = this.ensureInventory(combatant);
    for (let i = 1; i < HOTBAR_SIZE; i++) {
      const s = inv.slots[i];
      if (!s) continue;
      const meta = getWeaponMeta(s.weaponId);
      if (meta.isQuickGadget && (s.charges ?? 1) > 0) {
        return i;
      }
    }
    return -1;
  }

  giveWeapon(
    combatant: CombatantState,
    weaponId: WeaponId,
    rarity?: WeaponRarity,
    equipNow = true,
  ): InventorySlot {
    const inv = this.ensureInventory(combatant, false);
    const def = getWeaponDefById(weaponId);
    const meta = getWeaponMeta(weaponId);
    const effectiveRarity = rarity ?? def.rarity;

    // Slot 0 is reserved for harvest_pan
    if (weaponId === 'harvest_pan') {
      const existing = inv.slots[0];
      if (existing) {
        if (getRarityRank(effectiveRarity) > getRarityRank(existing.rarity)) {
          existing.rarity = effectiveRarity;
        }
      } else {
        inv.slots[0] = this.createSlot('harvest_pan', effectiveRarity);
      }
      if (equipNow) {
        if (inv.activeSlot !== 0) inv.lastShotAt = -999;
        inv.activeSlot = 0;
        inv.reload = null;
        inv.channel = null;
      }
      this.syncCombatant(combatant, inv);
      return inv.slots[0]!;
    }

    // Check if combatant already carries this weapon
    const existingIdx = inv.slots.findIndex((s) => s?.weaponId === weaponId);
    if (existingIdx >= 0) {
      const existing = inv.slots[existingIdx]!;
      if (getRarityRank(effectiveRarity) > getRarityRank(existing.rarity)) {
        existing.rarity = effectiveRarity;
      }
      if (meta.defaultCharges !== undefined) {
        const cap = meta.maxCharges ?? meta.defaultCharges;
        existing.charges = Math.min(cap, (existing.charges ?? 0) + meta.defaultCharges);
      } else if (def.magSize > 0) {
        existing.ammoInMag = def.magSize;
        existing.reserveAmmo = Math.min(
          meta.maxReserveAmmo,
          existing.reserveAmmo + meta.defaultReserveAmmo,
        );
      }
      if (equipNow) {
        if (inv.activeSlot !== existingIdx) inv.lastShotAt = -999;
        inv.activeSlot = existingIdx;
        inv.reload = null;
        inv.channel = null;
      }
      this.syncCombatant(combatant, inv);
      return existing;
    }

    // Find first empty slot in 1..5
    let targetSlot = -1;
    for (let i = 1; i < HOTBAR_SIZE; i++) {
      if (!inv.slots[i]) {
        targetSlot = i;
        break;
      }
    }

    // If all 1..5 slots are occupied, replace active slot (if 1..5), else slot 5
    if (targetSlot < 0) {
      targetSlot = inv.activeSlot >= 1 && inv.activeSlot < HOTBAR_SIZE ? inv.activeSlot : HOTBAR_SIZE - 1;
    }

    const newSlot = this.createSlot(weaponId, effectiveRarity);
    inv.slots[targetSlot] = newSlot;
    if (equipNow) {
      inv.activeSlot = targetSlot;
      inv.reload = null;
      inv.channel = null;
      inv.lastShotAt = -999;
    }
    this.syncCombatant(combatant, inv);
    return newSlot;
  }

  grantAmmo(combatant: CombatantState, multiplier = 0.5): void {
    const inv = this.ensureInventory(combatant);
    for (const slot of inv.slots) {
      if (!slot) continue;
      const meta = getWeaponMeta(slot.weaponId);
      if (meta.defaultReserveAmmo > 0) {
        slot.reserveAmmo = Math.min(
          meta.maxReserveAmmo,
          slot.reserveAmmo + Math.max(1, Math.round(meta.defaultReserveAmmo * multiplier)),
        );
      }
    }
    this.syncCombatant(combatant, inv);
  }

  startReload(ctx: IWorldContext, combatant: CombatantState): boolean {
    const inv = this.ensureInventory(combatant);
    if (inv.reload) return false;
    const slot = inv.slots[inv.activeSlot];
    if (!slot) return false;
    const stats = getScaledWeaponStats(slot.weaponId, slot.rarity);
    if (stats.def.magSize <= 0 || stats.reloadSec <= 0) return false;
    if (slot.ammoInMag >= stats.def.magSize) return false;
    if (!ctx.sandboxSettings.infiniteAmmo && slot.reserveAmmo <= 0) return false;

    inv.channel = null;
    inv.reload = {
      slotIndex: inv.activeSlot,
      weaponId: slot.weaponId,
      startedAt: ctx.elapsedTime,
      durationSec: stats.reloadSec,
    };
    combatant.animState = 'reload';
    ctx.events.emit('audio:play', {
      id: 'weapon_reload',
      position: { ...combatant.position },
    });
    this.syncCombatant(combatant, inv);
    return true;
  }

  triggerPanDeflect(ctx: IWorldContext, combatant: CombatantState): boolean {
    const inv = this.ensureInventory(combatant);
    const active = this.getActiveSlot(combatant);
    if (active.weaponId !== 'harvest_pan') return false;
    if (ctx.elapsedTime < inv.panDeflectReadyAt) return false;

    inv.panDeflectUntil = ctx.elapsedTime + PAN_DEFLECT_WINDOW_SEC;
    inv.panDeflectReadyAt = ctx.elapsedTime + PAN_DEFLECT_COOLDOWN_SEC;
    ctx.events.emit('audio:play', {
      id: 'weapon_pan_clang',
      position: { ...combatant.position },
      pitch: 1.25,
    });
    this.syncCombatant(combatant, inv);
    return true;
  }

  isPanDeflecting(combatantId: string, now: number): boolean {
    const inv = this.inventories.get(combatantId);
    if (!inv) return false;
    const active = inv.slots[inv.activeSlot];
    return active?.weaponId === 'harvest_pan' && now <= inv.panDeflectUntil;
  }

  applyConsumableNow(
    ctx: IWorldContext,
    combatant: CombatantState,
    slotIndex: number,
  ): ConsumableCompleteEvent | null {
    const inv = this.ensureInventory(combatant);
    const slot = inv.slots[slotIndex];
    if (!slot) return null;
    const meta = getWeaponMeta(slot.weaponId);

    const prevHp = combatant.hp;
    const prevShield = combatant.shield;
    if (meta.healHp) {
      combatant.hp = Math.min(combatant.maxHp, combatant.hp + meta.healHp);
    }
    if (meta.healShield) {
      combatant.shield = Math.min(combatant.maxShield, combatant.shield + meta.healShield);
    }

    const healedHp = Math.round((combatant.hp - prevHp) * 10) / 10;
    const healedShield = Math.round((combatant.shield - prevShield) * 10) / 10;

    if (!ctx.sandboxSettings.infiniteAmmo && slot.charges !== undefined) {
      slot.charges = Math.max(0, slot.charges - 1);
      if (slot.charges <= 0) {
        inv.slots[slotIndex] = null;
        if (inv.activeSlot === slotIndex) {
          // Switch to first available weapon slot, or harvest_pan
          const nextIdx = inv.slots.findIndex((s, i) => i > 0 && s !== null);
          inv.activeSlot = nextIdx >= 0 ? nextIdx : 0;
        }
      }
    }

    ctx.events.emit('audio:play', {
      id: meta.audioId,
      position: { ...combatant.position },
    });

    this.syncCombatant(combatant, inv);
    return {
      combatantId: combatant.id,
      weaponId: slot.weaponId,
      healedHp,
      healedShield,
      position: { ...combatant.position },
    };
  }

  startConsumableChannel(
    ctx: IWorldContext,
    combatant: CombatantState,
  ): { started: boolean; instantResult: ConsumableCompleteEvent | null } {
    const inv = this.ensureInventory(combatant);
    const slot = inv.slots[inv.activeSlot];
    if (!slot) return { started: false, instantResult: null };
    const def = getWeaponDefById(slot.weaponId);
    const meta = getWeaponMeta(slot.weaponId);
    if (def.category !== 'consumable') return { started: false, instantResult: null };
    if (!ctx.sandboxSettings.infiniteAmmo && (slot.charges ?? 0) <= 0) {
      return { started: false, instantResult: null };
    }

    // Don't waste consumable if already full on everything it restores
    const needsHp = (meta.healHp ?? 0) > 0 && combatant.hp < combatant.maxHp;
    const needsShield = (meta.healShield ?? 0) > 0 && combatant.shield < combatant.maxShield;
    if (!needsHp && !needsShield) {
      return { started: false, instantResult: null };
    }

    const channelSec = meta.channelSec ?? 0;
    if (channelSec <= 0) {
      const result = this.applyConsumableNow(ctx, combatant, inv.activeSlot);
      return { started: result !== null, instantResult: result };
    }

    if (inv.channel) {
      return { started: false, instantResult: null };
    }

    inv.reload = null;
    inv.channel = {
      slotIndex: inv.activeSlot,
      weaponId: slot.weaponId,
      startedAt: ctx.elapsedTime,
      durationSec: channelSec,
      originPos: { ...combatant.position },
    };
    ctx.events.emit('audio:play', {
      id: meta.audioId,
      position: { ...combatant.position },
      volume: 0.55,
    });
    this.syncCombatant(combatant, inv);
    return { started: true, instantResult: null };
  }

  update(ctx: IWorldContext, dt: number): ConsumableCompleteEvent[] {
    const completedConsumables: ConsumableCompleteEvent[] = [];
    const now = ctx.elapsedTime;

    for (const [id, inv] of this.inventories) {
      const combatant = ctx.combatants.get(id);
      if (!combatant) {
        this.inventories.delete(id);
        continue;
      }

      if (!combatant.alive) {
        inv.reload = null;
        inv.channel = null;
        inv.bloomDeg = 0;
        inv.minigunSpin = Math.max(0, inv.minigunSpin - dt * 2.5);
        this.syncCombatant(combatant, inv);
        continue;
      }

      // Decay weapon bloom smoothly
      inv.bloomDeg = Math.max(0, inv.bloomDeg - dt * 7.5);

      // Decay minigun spin when not recently fired
      if (now - inv.lastShotAt > 0.22) {
        inv.minigunSpin = Math.max(0, inv.minigunSpin - dt * 1.8);
      }

      // Update active reload
      if (inv.reload) {
        const slot = inv.slots[inv.reload.slotIndex];
        if (!slot || slot.weaponId !== inv.reload.weaponId || inv.activeSlot !== inv.reload.slotIndex) {
          inv.reload = null;
        } else if (now - inv.reload.startedAt >= inv.reload.durationSec) {
          const def = getWeaponDefById(slot.weaponId);
          if (ctx.sandboxSettings.infiniteAmmo) {
            slot.ammoInMag = def.magSize;
          } else {
            const needed = Math.max(0, def.magSize - slot.ammoInMag);
            const transfer = Math.min(needed, slot.reserveAmmo);
            slot.ammoInMag += transfer;
            slot.reserveAmmo -= transfer;
          }
          inv.reload = null;
        }
      }

      // Update active consumable channel
      if (inv.channel) {
        const slot = inv.slots[inv.channel.slotIndex];
        const moveDist = Math.hypot(
          combatant.position.x - inv.channel.originPos.x,
          combatant.position.z - inv.channel.originPos.z,
        );
        if (
          !slot ||
          slot.weaponId !== inv.channel.weaponId ||
          inv.activeSlot !== inv.channel.slotIndex ||
          moveDist > 4.0
        ) {
          inv.channel = null;
        } else if (now - inv.channel.startedAt >= inv.channel.durationSec) {
          const slotIdx = inv.channel.slotIndex;
          inv.channel = null;
          const res = this.applyConsumableNow(ctx, combatant, slotIdx);
          if (res) completedConsumables.push(res);
        }
      }

      this.syncCombatant(combatant, inv, now);
    }

    return completedConsumables;
  }

  syncCombatant(combatant: CombatantState, inv: CombatantInventory, now = 0): void {
    const active = inv.slots[inv.activeSlot] ?? inv.slots[0];
    combatant.activeSlot = inv.activeSlot;
    if (active) {
      combatant.activeWeaponId = active.weaponId;
    }

    if (!combatant.meta) {
      combatant.meta = {};
    }
    combatant.meta.inventorySlots = inv.slots;
    combatant.meta.activeRarity = active?.rarity ?? 'common';
    combatant.meta.ammoInMag = active?.ammoInMag ?? 0;
    combatant.meta.reserveAmmo = active?.reserveAmmo ?? 0;
    combatant.meta.charges = active?.charges;
    combatant.meta.isReloading = inv.reload !== null;
    combatant.meta.reloadProgress = inv.reload
      ? Math.min(1, Math.max(0, (now - inv.reload.startedAt) / Math.max(0.01, inv.reload.durationSec)))
      : 0;
    combatant.meta.isChanneling = inv.channel !== null;
    combatant.meta.channelProgress = inv.channel
      ? Math.min(1, Math.max(0, (now - inv.channel.startedAt) / Math.max(0.01, inv.channel.durationSec)))
      : 0;
    combatant.meta.isFrozen = now < inv.frozenUntil;
    combatant.meta.isLowGravity = now < inv.lowGravityUntil;
    combatant.meta.isPanDeflecting = now <= inv.panDeflectUntil;
  }
}
