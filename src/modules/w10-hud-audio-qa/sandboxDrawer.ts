import {
  CHARACTER_ROSTER,
  POI_ZONES,
  type CharacterId,
  type Faction,
  type IWorldContext,
  type SandboxCommand,
  type SandboxSettings,
  type WeaponRarity,
} from '@contracts/index';
import {
  PREFAB_OPTIONS,
  RARITY_COLORS,
  VEHICLE_OPTIONS,
  WEAPON_CATALOG,
  formatHourOfDay,
  safeExitPointerLock,
} from './catalog';

export interface SandboxDrawerCallbacks {
  onCommand: (cmd: SandboxCommand) => void;
  onUiClick: () => void;
}

const RARITIES: readonly WeaponRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export class SandboxDrawerController {
  readonly drawerEl: HTMLElement;

  private open = false;
  private selectedRarity: WeaponRarity = 'legendary';
  private selectedBotChar: CharacterId = 'huitailang';
  private selectedBotFaction: Faction = 'wolf';

  private readonly rarityBtns = new Map<WeaponRarity, HTMLButtonElement>();
  private readonly toggleButtons = new Map<
    'godMode' | 'infiniteMaterials' | 'infiniteAmmo' | 'botAutoRespawn',
    HTMLButtonElement
  >();
  private readonly gravityInput: HTMLInputElement;
  private readonly gravityVal: HTMLSpanElement;
  private readonly timeInput: HTMLInputElement;
  private readonly timeVal: HTMLSpanElement;
  private readonly blueprintArea: HTMLTextAreaElement;

  private readonly ctx: IWorldContext;
  private readonly callbacks: SandboxDrawerCallbacks;

  constructor(root: HTMLElement, ctx: IWorldContext, callbacks: SandboxDrawerCallbacks) {
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.drawerEl = document.createElement('aside');
    this.drawerEl.id = 'w10-sandbox-drawer';
    this.drawerEl.className = 'w10-sandbox-drawer';
    this.drawerEl.setAttribute('data-testid', 'w10-sandbox-drawer');

    // Header
    const header = document.createElement('div');
    header.className = 'w10-drawer-header';
    const title = document.createElement('div');
    title.innerHTML =
      '<strong style="font-size:15px;color:#e9d5ff;">🧰 自由沙盒创意工具箱</strong>' +
      '<div style="font-size:11px;color:#cbd5e1;">Sandbox Creative Toolbox · 按 [B] 收起</div>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'w10-btn';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.setOpen(false));
    header.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'w10-drawer-body';

    // ===== Section 1: 8 POI Teleports =====
    const poiSection = this.makeSection('📍 一键传送 (8大草原地标)');
    const poiGrid = document.createElement('div');
    poiGrid.className = 'w10-pill-grid';
    for (const poi of POI_ZONES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-mini-btn';
      btn.setAttribute('data-cmd', 'teleport_poi');
      btn.setAttribute('data-poi-id', poi.id);
      btn.textContent = poi.nameZh;
      btn.addEventListener('click', () => {
        this.emitCommand({ type: 'teleport_poi', poiId: poi.id });
      });
      poiGrid.appendChild(btn);
    }
    poiSection.appendChild(poiGrid);
    body.appendChild(poiSection);

    // ===== Section 2: 9 Character Instant Swap =====
    const charSection = this.makeSection('🎭 角色瞬间变身 (9位角色)');
    const charGrid = document.createElement('div');
    charGrid.className = 'w10-pill-grid';
    for (const ch of CHARACTER_ROSTER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-mini-btn';
      btn.setAttribute('data-cmd', 'switch_character');
      btn.setAttribute('data-character-id', ch.id);
      btn.style.borderLeft = `3px solid ${ch.signatureColor}`;
      btn.textContent = ch.nameZh;
      btn.addEventListener('click', () => {
        this.emitCommand({ type: 'switch_character', characterId: ch.id });
      });
      charGrid.appendChild(btn);
    }
    charSection.appendChild(charGrid);
    body.appendChild(charSection);

    // ===== Section 3: 14 Weapons & Gadgets + Rarity Picker =====
    const weaponSection = this.makeSection('🔫 全武器与道具库 (14种)');
    const rarityRow = document.createElement('div');
    rarityRow.className = 'w10-pill-grid';
    rarityRow.style.marginBottom = '8px';
    for (const r of RARITIES) {
      const rBtn = document.createElement('button');
      rBtn.type = 'button';
      rBtn.className = 'w10-mini-btn';
      rBtn.setAttribute('data-rarity', r);
      rBtn.style.borderColor = RARITY_COLORS[r].border;
      rBtn.textContent = RARITY_COLORS[r].labelZh;
      rBtn.addEventListener('click', () => {
        this.callbacks.onUiClick();
        this.selectRarity(r);
      });
      this.rarityBtns.set(r, rBtn);
      rarityRow.appendChild(rBtn);
    }

    const weaponGrid = document.createElement('div');
    weaponGrid.className = 'w10-pill-grid';
    for (const w of WEAPON_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-mini-btn';
      btn.setAttribute('data-cmd', 'spawn_weapon');
      btn.setAttribute('data-weapon-id', w.id);
      btn.textContent = `${w.icon} ${w.nameZh}`;
      btn.addEventListener('click', () => {
        this.emitCommand({
          type: 'spawn_weapon',
          weaponId: w.id,
          rarity: this.selectedRarity,
        });
      });
      weaponGrid.appendChild(btn);
    }
    weaponSection.append(rarityRow, weaponGrid);
    body.appendChild(weaponSection);

    // ===== Section 4: 2 Drivable Vehicles =====
    const vehSection = this.makeSection('🚙 载具生成 (2款经典座驾)');
    const vehGrid = document.createElement('div');
    vehGrid.className = 'w10-pill-grid';
    for (const v of VEHICLE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-btn';
      btn.style.flex = '1';
      btn.style.borderColor = v.accent;
      btn.setAttribute('data-cmd', 'spawn_vehicle');
      btn.setAttribute('data-vehicle-kind', v.kind);
      btn.textContent = `${v.icon} ${v.nameZh}`;
      btn.addEventListener('click', () => {
        this.emitCommand({ type: 'spawn_vehicle', kind: v.kind });
      });
      vehGrid.appendChild(btn);
    }
    vehSection.appendChild(vehGrid);
    body.appendChild(vehSection);

    // ===== Section 5: AI Squad Spawner & Clear =====
    const aiSection = this.makeSection('🤖 AI 战队生成器');
    const aiSelectRow = document.createElement('div');
    aiSelectRow.style.display = 'flex';
    aiSelectRow.style.gap = '6px';
    aiSelectRow.style.marginBottom = '8px';

    const botCharSelect = document.createElement('select');
    botCharSelect.style.cssText =
      'flex:1;padding:6px;border-radius:7px;background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,0.2);font-size:12px;';
    botCharSelect.setAttribute('data-field', 'bot-character');
    for (const ch of CHARACTER_ROSTER) {
      const opt = document.createElement('option');
      opt.value = ch.id;
      opt.textContent = `${ch.nameZh} (${ch.faction === 'wolf' ? '狼' : '羊'})`;
      botCharSelect.appendChild(opt);
    }
    botCharSelect.value = this.selectedBotChar;
    botCharSelect.addEventListener('change', () => {
      this.selectedBotChar = botCharSelect.value as CharacterId;
    });

    const botFactionSelect = document.createElement('select');
    botFactionSelect.style.cssText =
      'width:96px;padding:6px;border-radius:7px;background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,0.2);font-size:12px;';
    botFactionSelect.setAttribute('data-field', 'bot-faction');
    botFactionSelect.innerHTML =
      '<option value="wolf">🐺 狼族</option><option value="sheep">🐑 羊族</option>';
    botFactionSelect.value = this.selectedBotFaction;
    botFactionSelect.addEventListener('change', () => {
      this.selectedBotFaction = botFactionSelect.value as Faction;
    });
    aiSelectRow.append(botCharSelect, botFactionSelect);

    const aiBtnRow = document.createElement('div');
    aiBtnRow.className = 'w10-pill-grid';

    const spawn1Btn = document.createElement('button');
    spawn1Btn.type = 'button';
    spawn1Btn.className = 'w10-btn w10-btn-cyan';
    spawn1Btn.style.flex = '1';
    spawn1Btn.setAttribute('data-cmd', 'spawn_bot_1');
    spawn1Btn.textContent = '+ 生成 1 名 AI';
    spawn1Btn.addEventListener('click', () => {
      this.emitCommand({
        type: 'spawn_bot',
        characterId: this.selectedBotChar,
        faction: this.selectedBotFaction,
        count: 1,
      });
    });

    const spawn5Btn = document.createElement('button');
    spawn5Btn.type = 'button';
    spawn5Btn.className = 'w10-btn w10-btn-primary';
    spawn5Btn.style.flex = '1';
    spawn5Btn.setAttribute('data-cmd', 'spawn_bot_5');
    spawn5Btn.textContent = '+ 生成 5 人小队';
    spawn5Btn.addEventListener('click', () => {
      this.emitCommand({
        type: 'spawn_bot',
        characterId: this.selectedBotChar,
        faction: this.selectedBotFaction,
        count: 5,
      });
    });

    const clearBotsBtn = document.createElement('button');
    clearBotsBtn.type = 'button';
    clearBotsBtn.className = 'w10-btn w10-btn-danger';
    clearBotsBtn.setAttribute('data-cmd', 'clear_bots');
    clearBotsBtn.textContent = '🗑 清空 AI';
    clearBotsBtn.addEventListener('click', () => {
      this.emitCommand({ type: 'clear_bots' });
    });

    aiBtnRow.append(spawn1Btn, spawn5Btn, clearBotsBtn);
    aiSection.append(aiSelectRow, aiBtnRow);
    body.appendChild(aiSection);

    // ===== Section 6: 3 Building Prefabs & Blueprint JSON =====
    const buildSection = this.makeSection('🏗️ 建筑预制体与 JSON 蓝图');
    const prefabRow = document.createElement('div');
    prefabRow.className = 'w10-pill-grid';
    for (const pf of PREFAB_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-mini-btn';
      btn.style.flex = '1';
      btn.setAttribute('data-cmd', 'spawn_prefab');
      btn.setAttribute('data-prefab-id', pf.id);
      btn.textContent = `${pf.icon} ${pf.nameZh}`;
      btn.title = pf.desc;
      btn.addEventListener('click', () => {
        this.emitCommand({ type: 'spawn_prefab', prefabId: pf.id });
      });
      prefabRow.appendChild(btn);
    }

    this.blueprintArea = document.createElement('textarea');
    this.blueprintArea.className = 'w10-blueprint-textarea';
    this.blueprintArea.placeholder = '点击“导出蓝图”生成当前建筑 JSON，或粘贴蓝图 JSON 后点击“导入蓝图”...';
    this.blueprintArea.setAttribute('data-field', 'blueprint-json');

    const bpBtnRow = document.createElement('div');
    bpBtnRow.style.display = 'flex';
    bpBtnRow.style.gap = '6px';
    bpBtnRow.style.marginTop = '6px';

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'w10-btn';
    exportBtn.style.flex = '1';
    exportBtn.setAttribute('data-cmd', 'export_builds');
    exportBtn.textContent = '📤 导出蓝图 JSON';
    exportBtn.addEventListener('click', () => {
      const exported = this.ctx.services.building?.exportBlueprintJson();
      if (exported !== undefined) {
        this.blueprintArea.value = exported;
      }
      this.emitCommand({ type: 'export_builds' });
    });

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'w10-btn w10-btn-cyan';
    importBtn.style.flex = '1';
    importBtn.setAttribute('data-cmd', 'import_builds');
    importBtn.textContent = '📥 导入蓝图 JSON';
    importBtn.addEventListener('click', () => {
      this.emitCommand({
        type: 'import_builds',
        json: this.blueprintArea.value.trim() || '[]',
      });
    });

    bpBtnRow.append(exportBtn, importBtn);
    buildSection.append(prefabRow, this.blueprintArea, bpBtnRow);
    body.appendChild(buildSection);

    // ===== Section 7: World Rules, God Mode, Gravity & Time-of-Day =====
    const rulesSection = this.makeSection('⚙️ 世界物理与规则开关');
    const toggleGrid = document.createElement('div');
    toggleGrid.className = 'w10-toggle-grid';

    const toggles: Array<{
      key: 'godMode' | 'infiniteMaterials' | 'infiniteAmmo' | 'botAutoRespawn';
      label: string;
    }> = [
      { key: 'godMode', label: '✨ 无敌模式' },
      { key: 'infiniteMaterials', label: '🪵 无限材料' },
      { key: 'infiniteAmmo', label: '∞ 无限弹药' },
      { key: 'botAutoRespawn', label: '♻️ AI 自动复活' },
    ];

    for (const t of toggles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-toggle-chip';
      btn.setAttribute('data-setting-toggle', t.key);
      btn.textContent = `${t.label}: OFF`;
      btn.addEventListener('click', () => {
        const nextVal = !this.ctx.sandboxSettings[t.key];
        this.ctx.sandboxSettings[t.key] = nextVal;
        this.syncSettingsUi(this.ctx.sandboxSettings);
        this.emitCommand({ type: 'update_settings', patch: { [t.key]: nextVal } });
      });
      this.toggleButtons.set(t.key, btn);
      toggleGrid.appendChild(btn);
    }

    const gravRow = document.createElement('div');
    gravRow.className = 'w10-slider-row';
    this.gravityInput = document.createElement('input');
    this.gravityInput.type = 'range';
    this.gravityInput.min = '0.25';
    this.gravityInput.max = '2.0';
    this.gravityInput.step = '0.05';
    this.gravityInput.value = String(ctx.sandboxSettings.gravityScale);
    this.gravityInput.setAttribute('data-setting-slider', 'gravityScale');
    this.gravityVal = document.createElement('span');
    this.gravityVal.textContent = `${ctx.sandboxSettings.gravityScale.toFixed(2)}x`;
    this.gravityInput.addEventListener('input', () => {
      const v = Number(this.gravityInput.value);
      this.ctx.sandboxSettings.gravityScale = v;
      this.gravityVal.textContent = `${v.toFixed(2)}x`;
      this.emitCommand({ type: 'update_settings', patch: { gravityScale: v } });
    });
    gravRow.append(document.createTextNode('重力倍率'), this.gravityInput, this.gravityVal);

    const timeRow = document.createElement('div');
    timeRow.className = 'w10-slider-row';
    this.timeInput = document.createElement('input');
    this.timeInput.type = 'range';
    this.timeInput.min = '0';
    this.timeInput.max = '24';
    this.timeInput.step = '0.5';
    this.timeInput.value = String(ctx.sandboxSettings.timeOfDayHours);
    this.timeInput.setAttribute('data-setting-slider', 'timeOfDayHours');
    this.timeVal = document.createElement('span');
    this.timeVal.textContent = formatHourOfDay(ctx.sandboxSettings.timeOfDayHours);
    this.timeInput.addEventListener('input', () => {
      const h = Number(this.timeInput.value);
      this.ctx.sandboxSettings.timeOfDayHours = h;
      this.timeVal.textContent = formatHourOfDay(h);
      this.ctx.services.terrain?.setTimeOfDay(h);
      this.emitCommand({ type: 'update_settings', patch: { timeOfDayHours: h } });
    });
    timeRow.append(document.createTextNode('昼夜时间'), this.timeInput, this.timeVal);

    rulesSection.append(toggleGrid, gravRow, timeRow);
    body.appendChild(rulesSection);

    this.drawerEl.append(header, body);
    root.appendChild(this.drawerEl);

    this.selectRarity(this.selectedRarity);
    this.syncSettingsUi(ctx.sandboxSettings);
  }

  private makeSection(heading: string): HTMLDivElement {
    const sec = document.createElement('div');
    sec.className = 'w10-drawer-section';
    const title = document.createElement('div');
    title.className = 'w10-section-title';
    title.textContent = heading;
    sec.appendChild(title);
    return sec;
  }

  private emitCommand(cmd: SandboxCommand): void {
    this.callbacks.onUiClick();
    this.callbacks.onCommand(cmd);
  }

  selectRarity(rarity: WeaponRarity): void {
    this.selectedRarity = rarity;
    for (const [r, btn] of this.rarityBtns.entries()) {
      btn.classList.toggle('w10-active', r === rarity);
    }
  }

  syncSettingsUi(settings: SandboxSettings): void {
    const labels: Record<'godMode' | 'infiniteMaterials' | 'infiniteAmmo' | 'botAutoRespawn', string> = {
      godMode: '✨ 无敌模式',
      infiniteMaterials: '🪵 无限材料',
      infiniteAmmo: '∞ 无限弹药',
      botAutoRespawn: '♻️ AI 自动复活',
    };
    for (const [key, btn] of this.toggleButtons.entries()) {
      const on = Boolean(settings[key]);
      btn.classList.toggle('w10-on', on);
      btn.textContent = `${labels[key]}: ${on ? 'ON' : 'OFF'}`;
    }
    this.gravityInput.value = String(settings.gravityScale);
    this.gravityVal.textContent = `${settings.gravityScale.toFixed(2)}x`;
    this.timeInput.value = String(settings.timeOfDayHours);
    this.timeVal.textContent = formatHourOfDay(settings.timeOfDayHours);
  }

  setOpen(open: boolean): void {
    this.open = open;
    this.drawerEl.classList.toggle('w10-open', open);
    this.drawerEl.classList.toggle('w10-interactive', open);
    if (open) {
      safeExitPointerLock();
      this.syncSettingsUi(this.ctx.sandboxSettings);
    } else if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      this.drawerEl.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
  }

  toggle(): boolean {
    this.setOpen(!this.open);
    return this.open;
  }

  isOpen(): boolean {
    return this.open;
  }
}
