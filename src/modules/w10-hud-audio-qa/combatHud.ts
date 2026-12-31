import {
  CHARACTER_BY_ID,
  type BuildMaterial,
  type BuildPieceKind,
  type CombatantState,
  type DamagePayload,
  type IWorldContext,
  type MatchSnapshot,
  type StormState,
  type WeaponId,
  type WeaponRarity,
} from '@contracts/index';
import {
  BUILD_PIECE_SLOTS,
  MATERIAL_META,
  RARITY_COLORS,
  WEAPON_CATALOG_BY_ID,
  formatClockTime,
} from './catalog';

interface KillfeedEntry {
  el: HTMLDivElement;
  remainingSec: number;
}

interface ToastEntry {
  el: HTMLDivElement;
  remainingSec: number;
}

interface HotbarSlotState {
  weaponId: WeaponId | null;
  rarity: WeaponRarity;
  ammoText: string;
}

export class CombatHudController {
  readonly topCenter: HTMLDivElement;
  readonly topRight: HTMLDivElement;
  readonly bottomLeft: HTMLDivElement;
  readonly bottomRight: HTMLDivElement;
  readonly reticleLayer: HTMLDivElement;
  readonly minimapMount: HTMLDivElement;

  private readonly tdmBar: HTMLDivElement;
  private readonly tdmSheepScore: HTMLSpanElement;
  private readonly tdmWolfScore: HTMLSpanElement;
  private readonly airshipBanner: HTMLDivElement;
  private readonly toastStack: HTMLDivElement;

  private readonly aliveVal: HTMLSpanElement;
  private readonly killsVal: HTMLSpanElement;
  private readonly stormPill: HTMLDivElement;
  private readonly stormVal: HTMLSpanElement;
  private readonly killfeedEl: HTMLDivElement;

  private readonly statusTagsEl: HTMLDivElement;
  private readonly vehiclePill: HTMLDivElement;
  private readonly vehicleSpeedEl: HTMLSpanElement;
  private readonly playerNameEl: HTMLSpanElement;
  private readonly modeBadgeEl: HTMLSpanElement;
  private readonly shieldFill: HTMLDivElement;
  private readonly shieldTrail: HTMLDivElement;
  private readonly shieldText: HTMLSpanElement;
  private readonly hpFill: HTMLDivElement;
  private readonly hpTrail: HTMLDivElement;
  private readonly hpText: HTMLSpanElement;

  private readonly matChips = new Map<BuildMaterial, { chip: HTMLDivElement; val: HTMLSpanElement }>();
  private readonly buildRow: HTMLDivElement;
  private readonly buildSlotEls = new Map<BuildPieceKind, HTMLDivElement>();
  private readonly weaponSlots: Array<{
    root: HTMLDivElement;
    icon: HTMLDivElement;
    name: HTMLDivElement;
    ammo: HTMLDivElement;
  }> = [];

  private readonly crosshairEl: HTMLDivElement;
  private readonly hitmarkerEl: HTMLDivElement;
  private readonly dmgPopEl: HTMLDivElement;
  private readonly dmgArcEl: HTMLDivElement;

  private readonly killfeedItems: KillfeedEntry[] = [];
  private readonly toastItems: ToastEntry[] = [];

  private readonly hotbarData: HotbarSlotState[] = [
    { weaponId: 'harvest_pan', rarity: 'common', ammoText: '∞' },
    { weaponId: 'grassland_ar', rarity: 'rare', ammoText: '30' },
    { weaponId: 'wool_pump_shotgun', rarity: 'rare', ammoText: '6' },
    { weaponId: 'breeze_smg', rarity: 'uncommon', ammoText: '32' },
    { weaponId: null, rarity: 'common', ammoText: '' },
    { weaponId: null, rarity: 'common', ammoText: '' },
  ];

  private selectedBuildKind: BuildPieceKind = 'wall';
  private selectedMaterial: BuildMaterial = 'wood';
  private crosshairSpreadPx = 8;
  private hitmarkerTimer = 0;
  private dmgPopTimer = 0;
  private dmgArcTimer = 0;
  private lastHpPct = 100;
  private lastShieldPct = 0;

  constructor(root: HTMLElement) {
    // ===== Top Center (TDM Score, Airship Banner, Toast Queue) =====
    this.topCenter = document.createElement('div');
    this.topCenter.className = 'w10-top-center w10-hud-hideable';

    this.tdmBar = document.createElement('div');
    this.tdmBar.className = 'w10-tdm-bar';
    this.tdmBar.setAttribute('data-testid', 'w10-tdm-bar');
    this.tdmSheepScore = document.createElement('span');
    this.tdmSheepScore.className = 'w10-tdm-sheep';
    this.tdmSheepScore.textContent = '🐑 羊族 0';
    const vs = document.createElement('span');
    vs.style.color = '#94a3b8';
    vs.textContent = 'VS';
    this.tdmWolfScore = document.createElement('span');
    this.tdmWolfScore.className = 'w10-tdm-wolf';
    this.tdmWolfScore.textContent = '0 狼族 🐺';
    this.tdmBar.append(this.tdmSheepScore, vs, this.tdmWolfScore);

    this.airshipBanner = document.createElement('div');
    this.airshipBanner.className = 'w10-airship-banner';
    this.airshipBanner.textContent = '🎈 飞艇航行中 · 按 [SPACE] 跳伞降落青青草原！';

    this.toastStack = document.createElement('div');
    this.toastStack.className = 'w10-toast-stack';
    this.toastStack.setAttribute('data-testid', 'w10-toast-stack');

    this.topCenter.append(this.tdmBar, this.airshipBanner, this.toastStack);

    // ===== Top Right (Minimap Mount, Alive/Kills/Storm Pills, Killfeed) =====
    this.topRight = document.createElement('div');
    this.topRight.className = 'w10-top-right w10-hud-hideable';

    this.minimapMount = document.createElement('div');

    const pillsRow = document.createElement('div');
    pillsRow.className = 'w10-match-pills';

    const alivePill = document.createElement('div');
    alivePill.className = 'w10-skew-pill w10-stat-pill';
    this.aliveVal = document.createElement('span');
    this.aliveVal.className = 'w10-stat-val';
    this.aliveVal.setAttribute('data-testid', 'w10-alive-count');
    this.aliveVal.textContent = '1';
    alivePill.append(document.createTextNode('存活 '), this.aliveVal);

    const killsPill = document.createElement('div');
    killsPill.className = 'w10-skew-pill w10-stat-pill';
    this.killsVal = document.createElement('span');
    this.killsVal.className = 'w10-stat-val';
    this.killsVal.setAttribute('data-testid', 'w10-kills-count');
    this.killsVal.textContent = '0';
    killsPill.append(document.createTextNode('淘汰 '), this.killsVal);

    this.stormPill = document.createElement('div');
    this.stormPill.className = 'w10-skew-pill w10-stat-pill w10-storm-pill';
    this.stormVal = document.createElement('span');
    this.stormVal.className = 'w10-stat-val';
    this.stormVal.setAttribute('data-testid', 'w10-storm-timer');
    this.stormVal.textContent = '风暴 0:00';
    this.stormPill.append(document.createTextNode('⚡ '), this.stormVal);

    pillsRow.append(alivePill, killsPill, this.stormPill);

    this.killfeedEl = document.createElement('div');
    this.killfeedEl.className = 'w10-killfeed';
    this.killfeedEl.setAttribute('data-testid', 'w10-killfeed');

    this.topRight.append(this.minimapMount, pillsRow, this.killfeedEl);

    // ===== Bottom Left (Status Tags, Vehicle Speedometer, Shield & HP Bars) =====
    this.bottomLeft = document.createElement('div');
    this.bottomLeft.className = 'w10-bottom-left w10-hud-hideable';

    this.statusTagsEl = document.createElement('div');
    this.statusTagsEl.className = 'w10-status-tags';

    this.vehiclePill = document.createElement('div');
    this.vehiclePill.className = 'w10-vehicle-pill';
    const vehTitle = document.createElement('span');
    vehTitle.textContent = '🚙 载具驾驶中 (E 下车)';
    this.vehicleSpeedEl = document.createElement('span');
    this.vehicleSpeedEl.style.color = '#38bdf8';
    this.vehicleSpeedEl.textContent = '0 km/h';
    this.vehiclePill.append(vehTitle, this.vehicleSpeedEl);

    const vitalsCard = document.createElement('div');
    vitalsCard.className = 'w10-vitals-card';

    const vitalsHeader = document.createElement('div');
    vitalsHeader.className = 'w10-vitals-header';
    this.playerNameEl = document.createElement('span');
    this.playerNameEl.textContent = '喜羊羊 · 羊族';
    this.modeBadgeEl = document.createElement('span');
    this.modeBadgeEl.style.color = '#facc15';
    this.modeBadgeEl.textContent = 'SANDBOX';
    vitalsHeader.append(this.playerNameEl, this.modeBadgeEl);

    // Shield bar
    const shieldTrack = document.createElement('div');
    shieldTrack.className = 'w10-bar-track';
    this.shieldTrail = document.createElement('div');
    this.shieldTrail.className = 'w10-bar-trail';
    this.shieldTrail.style.width = '0%';
    this.shieldFill = document.createElement('div');
    this.shieldFill.className = 'w10-bar-fill w10-bar-shield';
    this.shieldFill.style.width = '0%';
    const shieldLabel = document.createElement('div');
    shieldLabel.className = 'w10-bar-label';
    this.shieldText = document.createElement('span');
    this.shieldText.setAttribute('data-testid', 'w10-shield-text');
    this.shieldText.textContent = '0 / 100';
    shieldLabel.append(document.createTextNode('🛡 护盾'), this.shieldText);
    shieldTrack.append(this.shieldTrail, this.shieldFill, shieldLabel);

    // Health bar
    const hpTrack = document.createElement('div');
    hpTrack.className = 'w10-bar-track';
    this.hpTrail = document.createElement('div');
    this.hpTrail.className = 'w10-bar-trail';
    this.hpTrail.style.width = '100%';
    this.hpFill = document.createElement('div');
    this.hpFill.className = 'w10-bar-fill w10-bar-hp';
    this.hpFill.style.width = '100%';
    const hpLabel = document.createElement('div');
    hpLabel.className = 'w10-bar-label';
    this.hpText = document.createElement('span');
    this.hpText.setAttribute('data-testid', 'w10-hp-text');
    this.hpText.textContent = '100 / 100';
    hpLabel.append(document.createTextNode('❤ 生命'), this.hpText);
    hpTrack.append(this.hpTrail, this.hpFill, hpLabel);

    vitalsCard.append(vitalsHeader, shieldTrack, hpTrack);
    this.bottomLeft.append(this.statusTagsEl, this.vehiclePill, vitalsCard);

    // ===== Bottom Right (Materials, Build Bar, 6-Slot Rarity Weapon Hotbar) =====
    this.bottomRight = document.createElement('div');
    this.bottomRight.className = 'w10-bottom-right w10-hud-hideable';

    const matRow = document.createElement('div');
    matRow.className = 'w10-materials-row';
    for (const mat of ['wood', 'stone', 'metal'] as const) {
      const meta = MATERIAL_META[mat];
      const chip = document.createElement('div');
      chip.className = 'w10-mat-chip';
      chip.setAttribute('data-material', mat);
      const val = document.createElement('span');
      val.textContent = '0';
      val.setAttribute('data-testid', `w10-mat-${mat}`);
      chip.append(document.createTextNode(`${meta.icon} ${meta.nameZh} `), val);
      this.matChips.set(mat, { chip, val });
      matRow.appendChild(chip);
    }

    this.buildRow = document.createElement('div');
    this.buildRow.className = 'w10-build-row';
    for (const piece of BUILD_PIECE_SLOTS) {
      const slot = document.createElement('div');
      slot.className = 'w10-build-slot';
      slot.setAttribute('data-build-piece', piece.kind);
      slot.innerHTML = `<span>${piece.icon} ${piece.nameZh}</span><span style="font-size:10px;color:#38bdf8;">[${piece.key}]</span>`;
      this.buildSlotEls.set(piece.kind, slot);
      this.buildRow.appendChild(slot);
    }
    const buildHint = document.createElement('div');
    buildHint.className = 'w10-build-hint';
    buildHint.innerHTML = '<div>[Q] 建造 [T] 材料</div><div>[F] 编辑 [R] 旋转</div>';
    this.buildRow.appendChild(buildHint);

    const hotbar = document.createElement('div');
    hotbar.className = 'w10-hotbar';
    hotbar.setAttribute('data-testid', 'w10-weapon-hotbar');
    for (let i = 0; i < 6; i++) {
      const slotEl = document.createElement('div');
      slotEl.className = 'w10-weapon-slot';
      slotEl.setAttribute('data-slot-index', String(i));

      const key = document.createElement('span');
      key.className = 'w10-slot-key';
      key.textContent = String(i + 1);

      const icon = document.createElement('div');
      icon.className = 'w10-slot-icon';

      const name = document.createElement('div');
      name.className = 'w10-slot-name';

      const ammo = document.createElement('div');
      ammo.className = 'w10-slot-ammo';

      slotEl.append(key, icon, name, ammo);
      hotbar.appendChild(slotEl);
      this.weaponSlots.push({ root: slotEl, icon, name, ammo });
    }

    this.bottomRight.append(matRow, this.buildRow, hotbar);

    // ===== Center Reticle, Hitmarker, Damage Pop & Directional Arc =====
    this.reticleLayer = document.createElement('div');
    this.reticleLayer.className = 'w10-reticle-layer w10-hud-hideable';

    this.crosshairEl = document.createElement('div');
    this.crosshairEl.className = 'w10-crosshair';
    this.crosshairEl.setAttribute('data-testid', 'w10-crosshair');
    this.crosshairEl.innerHTML =
      '<div class="w10-ch-dot"></div>' +
      '<div class="w10-ch-tick w10-ch-top"></div>' +
      '<div class="w10-ch-tick w10-ch-bottom"></div>' +
      '<div class="w10-ch-tick w10-ch-left"></div>' +
      '<div class="w10-ch-tick w10-ch-right"></div>';

    this.hitmarkerEl = document.createElement('div');
    this.hitmarkerEl.className = 'w10-hitmarker';
    this.hitmarkerEl.setAttribute('data-testid', 'w10-hitmarker');

    this.dmgPopEl = document.createElement('div');
    this.dmgPopEl.className = 'w10-dmg-pop';
    this.dmgPopEl.setAttribute('data-testid', 'w10-dmg-pop');

    this.dmgArcEl = document.createElement('div');
    this.dmgArcEl.className = 'w10-dmg-arc';
    this.dmgArcEl.setAttribute('data-testid', 'w10-dmg-arc');

    this.reticleLayer.append(this.crosshairEl, this.hitmarkerEl, this.dmgPopEl, this.dmgArcEl);

    root.append(
      this.topCenter,
      this.topRight,
      this.bottomLeft,
      this.bottomRight,
      this.reticleLayer,
    );

    this.renderHotbar(0);
    this.syncBuildSelection();
  }

  triggerWeaponFire(isLocalPlayer: boolean): void {
    if (!isLocalPlayer) return;
    this.crosshairSpreadPx = Math.min(26, this.crosshairSpreadPx + 9);
    this.crosshairEl.style.setProperty('--w10-spread', `${Math.round(this.crosshairSpreadPx)}px`);
  }

  triggerHitmarker(isHeadshot: boolean, damageAmount?: number): void {
    this.hitmarkerTimer = isHeadshot ? 0.34 : 0.22;
    this.hitmarkerEl.classList.add('w10-active');
    this.hitmarkerEl.classList.toggle('w10-headshot', isHeadshot);
    if (damageAmount !== undefined && damageAmount > 0) {
      this.dmgPopTimer = 0.65;
      this.dmgPopEl.textContent = isHeadshot ? `💥 ${Math.round(damageAmount)}` : `${Math.round(damageAmount)}`;
      this.dmgPopEl.classList.add('w10-active');
      this.dmgPopEl.classList.toggle('w10-headshot', isHeadshot);
    }
  }

  handleCombatDamage(payload: DamagePayload, ctx: IWorldContext): void {
    const localPlayer = this.getLocalPlayer(ctx);
    const localId = localPlayer?.id ?? ctx.services.player?.getPlayerId();
    if (!localId) return;

    if (payload.sourceId === localId && payload.targetId !== localId) {
      this.triggerHitmarker(payload.isHeadshot, payload.amount);
    }

    if (payload.targetId === localId) {
      const attacker = ctx.combatants.get(payload.sourceId);
      let angleDeg = 0;
      if (localPlayer && attacker) {
        const dx = attacker.position.x - localPlayer.position.x;
        const dz = attacker.position.z - localPlayer.position.z;
        const worldAngle = Math.atan2(dx, -dz);
        const relRad = worldAngle - localPlayer.yaw;
        angleDeg = (relRad * 180) / Math.PI;
      }
      this.dmgArcTimer = 0.75;
      this.dmgArcEl.style.transform = `rotate(${Math.round(angleDeg)}deg)`;
      this.dmgArcEl.classList.add('w10-active');
    }
  }

  pushKillfeed(entry: {
    killerName: string;
    victimName: string;
    weaponId: WeaponId;
    isHeadshot: boolean;
  }): void {
    const item = document.createElement('div');
    item.className = 'w10-killfeed-item';
    const wInfo = WEAPON_CATALOG_BY_ID[entry.weaponId];
    const wLabel = wInfo ? `${wInfo.icon}${wInfo.nameZh}` : entry.weaponId;
    const hsBadge = entry.isHeadshot ? '<span class="w10-kf-hs">🎯爆头</span>' : '';
    item.innerHTML =
      `<span class="w10-kf-killer">${entry.killerName}</span>` +
      `<span class="w10-kf-weapon">[${wLabel}]</span>` +
      `<span class="w10-kf-victim">${entry.victimName}</span>${hsBadge}`;

    this.killfeedEl.prepend(item);
    this.killfeedItems.unshift({ el: item, remainingSec: 6.0 });
    while (this.killfeedItems.length > 5) {
      const removed = this.killfeedItems.pop();
      removed?.el.remove();
    }
  }

  pushToast(text: string, tone: 'info' | 'success' | 'warn' | 'danger' = 'info'): void {
    const toast = document.createElement('div');
    toast.className = 'w10-toast';
    toast.setAttribute('data-tone', tone);
    toast.textContent = text;
    this.toastStack.appendChild(toast);
    this.toastItems.push({ el: toast, remainingSec: 3.4 });
    while (this.toastItems.length > 4) {
      const removed = this.toastItems.shift();
      removed?.el.remove();
    }
  }

  recordPickedWeapon(weaponId: WeaponId, rarity?: WeaponRarity, preferredSlot?: number): void {
    const catalog = WEAPON_CATALOG_BY_ID[weaponId];
    const resolvedRarity = rarity ?? catalog?.defaultRarity ?? 'rare';
    const ammoText = catalog && catalog.magSize > 0 ? String(catalog.magSize) : '∞';

    const existingIdx = this.hotbarData.findIndex((s) => s.weaponId === weaponId);
    if (existingIdx >= 0) {
      const slot = this.hotbarData[existingIdx];
      if (slot) {
        slot.rarity = resolvedRarity;
        slot.ammoText = ammoText;
      }
      return;
    }

    const emptyIdx = this.hotbarData.findIndex((s) => s.weaponId === null);
    const targetIdx =
      emptyIdx >= 0
        ? emptyIdx
        : preferredSlot !== undefined && preferredSlot >= 1 && preferredSlot < 6
          ? preferredSlot
          : 5;
    this.hotbarData[targetIdx] = { weaponId, rarity: resolvedRarity, ammoText };
  }

  updateSnapshot(snapshot: MatchSnapshot): void {
    this.aliveVal.textContent = String(snapshot.aliveCount);
    this.modeBadgeEl.textContent = snapshot.mode.toUpperCase();
    this.tdmBar.classList.toggle('w10-visible', snapshot.mode === 'tdm');
    this.tdmSheepScore.textContent = `🐑 羊族 ${snapshot.sheepScore}`;
    this.tdmWolfScore.textContent = `${snapshot.wolfScore} 狼族 🐺`;
    this.airshipBanner.classList.toggle('w10-visible', snapshot.phase === 'airship_drop');
    this.updateStorm(snapshot.storm);
  }

  updateStorm(storm: StormState): void {
    const stateLabel = storm.shrinking ? `收缩中` : `阶段${storm.phase}`;
    this.stormVal.textContent = `${stateLabel} ${formatClockTime(storm.timeRemainingSec)}`;
    this.stormPill.classList.toggle('w10-shrinking', storm.shrinking);
  }

  update(ctx: IWorldContext, dt: number): void {
    // Poll build keybinds to keep visual selection synced
    for (const slot of BUILD_PIECE_SLOTS) {
      if (ctx.input.wasPressed(slot.code)) {
        this.selectedBuildKind = slot.kind;
        this.syncBuildSelection();
      }
    }
    if (ctx.input.wasPressed('KeyT')) {
      const order: BuildMaterial[] = ['wood', 'stone', 'metal'];
      const next = order[(order.indexOf(this.selectedMaterial) + 1) % order.length] ?? 'wood';
      this.selectedMaterial = next;
      this.syncBuildSelection();
    }

    // Expire killfeed & toasts
    for (let i = this.killfeedItems.length - 1; i >= 0; i--) {
      const item = this.killfeedItems[i];
      if (!item) continue;
      item.remainingSec -= dt;
      if (item.remainingSec <= 0) {
        item.el.remove();
        this.killfeedItems.splice(i, 1);
      }
    }
    for (let i = this.toastItems.length - 1; i >= 0; i--) {
      const item = this.toastItems[i];
      if (!item) continue;
      item.remainingSec -= dt;
      if (item.remainingSec <= 0) {
        item.el.remove();
        this.toastItems.splice(i, 1);
      }
    }

    // Timers for hitmarker / damage pop / directional damage arc
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) {
        this.hitmarkerEl.classList.remove('w10-active', 'w10-headshot');
      }
    }
    if (this.dmgPopTimer > 0) {
      this.dmgPopTimer -= dt;
      if (this.dmgPopTimer <= 0) {
        this.dmgPopEl.classList.remove('w10-active', 'w10-headshot');
      }
    }
    if (this.dmgArcTimer > 0) {
      this.dmgArcTimer -= dt;
      if (this.dmgArcTimer <= 0) {
        this.dmgArcEl.classList.remove('w10-active');
      }
    }

    const player = this.getLocalPlayer(ctx);
    const snapshot = ctx.services.modes?.getSnapshot();
    if (snapshot) {
      this.updateSnapshot(snapshot);
    }

    if (!player) return;

    // Crosshair dynamics
    const targetSpread = player.isAiming ? 3 : player.isBuildingMode ? 12 : 8;
    this.crosshairSpreadPx += (targetSpread - this.crosshairSpreadPx) * Math.min(1, dt * 14);
    this.crosshairEl.style.setProperty('--w10-spread', `${this.crosshairSpreadPx.toFixed(1)}px`);
    this.crosshairEl.classList.toggle('w10-build-mode', player.isBuildingMode);

    // Kills
    this.killsVal.textContent = String(player.kills);

    // Vitals & damage trail
    const charMeta = CHARACTER_BY_ID[player.characterId];
    const factionZh = player.faction === 'wolf' ? '狼族' : '羊族';
    this.playerNameEl.textContent = `${charMeta ? charMeta.nameZh : player.name} · ${factionZh}`;

    const hpPct = Math.max(0, Math.min(100, (player.hp / Math.max(1, player.maxHp)) * 100));
    const shieldPct = Math.max(
      0,
      Math.min(100, (player.shield / Math.max(1, player.maxShield)) * 100),
    );

    if (hpPct < this.lastHpPct) {
      this.hpTrail.style.width = `${this.lastHpPct.toFixed(1)}%`;
    }
    this.hpFill.style.width = `${hpPct.toFixed(1)}%`;
    this.hpTrail.style.width = `${hpPct.toFixed(1)}%`;
    this.hpFill.classList.toggle('w10-low', hpPct <= 30);
    this.hpText.textContent = `${Math.round(player.hp)} / ${Math.round(player.maxHp)}`;
    this.lastHpPct = hpPct;

    if (shieldPct < this.lastShieldPct) {
      this.shieldTrail.style.width = `${this.lastShieldPct.toFixed(1)}%`;
    }
    this.shieldFill.style.width = `${shieldPct.toFixed(1)}%`;
    this.shieldTrail.style.width = `${shieldPct.toFixed(1)}%`;
    this.shieldText.textContent = `${Math.round(player.shield)} / ${Math.round(player.maxShield)}`;
    this.lastShieldPct = shieldPct;

    // Materials
    for (const mat of ['wood', 'stone', 'metal'] as const) {
      const pair = this.matChips.get(mat);
      if (pair) {
        pair.val.textContent = ctx.sandboxSettings.infiniteMaterials
          ? '∞'
          : String(Math.floor(player.materials[mat] ?? 0));
      }
    }

    // Build mode indicator
    this.buildRow.classList.toggle('w10-build-active', player.isBuildingMode);

    // Vehicle Speedometer
    const inVeh = player.inVehicleId !== null;
    this.vehiclePill.classList.toggle('w10-visible', inVeh);
    if (inVeh) {
      const speedMs = Math.hypot(player.velocity.x, player.velocity.z);
      const kmh = Math.round(speedMs * 3.6);
      this.vehicleSpeedEl.textContent = `${kmh} km/h`;
    }

    // Status pills
    const tags: string[] = [];
    if (player.isBuildingMode) tags.push('🔨 建造模式');
    if (player.isGliding) tags.push('🪂 滑翔伞展开');
    if (player.isAiming) tags.push('🎯 精确瞄准');
    if (ctx.sandboxSettings.godMode) tags.push('✨ 无敌模式');
    if (ctx.sandboxSettings.infiniteAmmo) tags.push('∞ 无限弹药');
    this.statusTagsEl.innerHTML = tags
      .map((t) => `<span class="w10-tag-badge">${t}</span>`)
      .join('');

    // Sync active weapon into active slot
    const activeSlot = Math.max(0, Math.min(5, player.activeSlot));
    const currentSlot = this.hotbarData[activeSlot];
    if (player.activeWeaponId && (!currentSlot || currentSlot.weaponId !== player.activeWeaponId)) {
      const def = ctx.services.weapons?.getWeaponDef(player.activeWeaponId);
      const cat = WEAPON_CATALOG_BY_ID[player.activeWeaponId];
      const mag = def?.magSize ?? cat?.magSize ?? 0;
      this.hotbarData[activeSlot] = {
        weaponId: player.activeWeaponId,
        rarity: def?.rarity ?? cat?.defaultRarity ?? 'rare',
        ammoText: ctx.sandboxSettings.infiniteAmmo ? '∞' : mag > 0 ? String(mag) : '∞',
      };
    }

    this.renderHotbar(activeSlot, ctx.sandboxSettings.infiniteAmmo);
  }

  private renderHotbar(activeSlot: number, infiniteAmmo = false): void {
    for (let i = 0; i < this.weaponSlots.length; i++) {
      const ui = this.weaponSlots[i];
      const data = this.hotbarData[i];
      if (!ui || !data) continue;

      const isActive = i === activeSlot;
      ui.root.classList.toggle('w10-active', isActive);

      if (data.weaponId) {
        const cat = WEAPON_CATALOG_BY_ID[data.weaponId];
        const rarityStyle = RARITY_COLORS[data.rarity];
        ui.root.style.borderColor = isActive ? '#facc15' : rarityStyle.border;
        ui.root.style.background = rarityStyle.bg;
        ui.icon.textContent = cat ? cat.icon : '🔫';
        ui.name.textContent = cat ? cat.nameZh : data.weaponId;
        ui.ammo.textContent = infiniteAmmo ? '∞' : data.ammoText;
      } else {
        ui.root.style.borderColor = isActive ? '#facc15' : 'rgba(148, 163, 184, 0.25)';
        ui.root.style.background = 'rgba(15, 23, 42, 0.65)';
        ui.icon.textContent = '·';
        ui.name.textContent = '空槽位';
        ui.ammo.textContent = '';
      }
    }
  }

  private syncBuildSelection(): void {
    for (const [kind, el] of this.buildSlotEls.entries()) {
      el.classList.toggle('w10-selected', kind === this.selectedBuildKind);
    }
    for (const [mat, pair] of this.matChips.entries()) {
      pair.chip.classList.toggle('w10-active', mat === this.selectedMaterial);
    }
  }

  private getLocalPlayer(ctx: IWorldContext): CombatantState | undefined {
    const pid = ctx.services.player?.getPlayerId();
    if (pid) {
      const found = ctx.combatants.get(pid);
      if (found) return found;
    }
    for (const c of ctx.combatants.values()) {
      if (c.isPlayer) return c;
    }
    return undefined;
  }
}
