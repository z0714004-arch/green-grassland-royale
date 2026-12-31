import {
  CHARACTER_ROSTER,
  type CharacterId,
  type GameModeId,
  type IWorldContext,
} from '@contracts/index';
import {
  CONTROLS_CHEATSHEET,
  GAME_MODES,
  formatClockTime,
  safeExitPointerLock,
} from './catalog';

export interface MainMenuCallbacks {
  onStartMatch: (mode: GameModeId, characterId: CharacterId) => void;
  onResume: () => void;
  onVolumeChange: (volume: number) => void;
  onMuteToggle: (muted: boolean) => void;
  onBgmToggle: (enabled: boolean) => void;
  onSensitivityChange: (sensitivity: number) => void;
  onUiClick: () => void;
}

export class MainMenuController {
  readonly menuBackdrop: HTMLDivElement;
  readonly matchEndBackdrop: HTMLDivElement;
  readonly scoreboardBackdrop: HTMLDivElement;

  private selectedMode: GameModeId = 'battle_royale';
  private selectedCharacter: CharacterId = 'xiyangyang';
  private menuOpen = false;
  private matchEndOpen = false;
  private scoreboardOpen = false;
  private hasActiveMatch = false;

  private volume = 0.75;
  private muted = false;
  private bgmEnabled = false;
  private sensitivity = 1.0;

  private readonly modeButtons = new Map<GameModeId, HTMLButtonElement>();
  private readonly charButtons = new Map<CharacterId, HTMLButtonElement>();
  private readonly resumeBtn: HTMLButtonElement;
  private readonly volumeInput: HTMLInputElement;
  private readonly volumeLabel: HTMLSpanElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly bgmBtn: HTMLButtonElement;
  private readonly sensInput: HTMLInputElement;
  private readonly sensLabel: HTMLSpanElement;

  private readonly endCard: HTMLDivElement;
  private readonly endTitle: HTMLDivElement;
  private readonly endSubtitle: HTMLDivElement;
  private readonly endKillsVal: HTMLDivElement;
  private readonly endTimeVal: HTMLDivElement;
  private readonly endModeVal: HTMLDivElement;

  private readonly scoreTableBody: HTMLTableSectionElement;
  private readonly callbacks: MainMenuCallbacks;

  constructor(root: HTMLElement, callbacks: MainMenuCallbacks) {
    this.callbacks = callbacks;

    // ===== 1. Main / Pause Menu Overlay =====
    this.menuBackdrop = document.createElement('div');
    this.menuBackdrop.id = 'w10-main-menu';
    this.menuBackdrop.className = 'w10-modal-backdrop';
    this.menuBackdrop.setAttribute('data-testid', 'w10-main-menu');

    const card = document.createElement('div');
    card.className = 'w10-menu-card w10-interactive';

    // Header
    const header = document.createElement('div');
    header.className = 'w10-menu-header';
    const titleWrap = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'w10-brand-title';
    title.textContent = '青青草原大乱斗';
    const sub = document.createElement('div');
    sub.className = 'w10-brand-sub';
    sub.textContent = 'GREEN GRASSLAND ROYALE · Fortnite-Style Stylized Arena';
    titleWrap.append(title, sub);

    const headerActions = document.createElement('div');
    headerActions.style.display = 'flex';
    headerActions.style.gap = '8px';

    this.resumeBtn = document.createElement('button');
    this.resumeBtn.type = 'button';
    this.resumeBtn.className = 'w10-btn w10-btn-cyan';
    this.resumeBtn.textContent = '继续游戏 (Esc)';
    this.resumeBtn.setAttribute('data-action', 'resume');
    this.resumeBtn.style.display = 'none';
    this.resumeBtn.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.setMenuVisible(false);
      this.callbacks.onResume();
    });

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'w10-btn w10-btn-primary';
    startBtn.textContent = '▶ 开始战斗 / START';
    startBtn.setAttribute('data-action', 'start-match');
    startBtn.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.hasActiveMatch = true;
      this.setMenuVisible(false);
      this.setMatchEndVisible(false);
      this.callbacks.onStartMatch(this.selectedMode, this.selectedCharacter);
    });

    headerActions.append(this.resumeBtn, startBtn);
    header.append(titleWrap, headerActions);
    card.appendChild(header);

    // Mode Selector
    const modeSection = document.createElement('div');
    const modeTitle = document.createElement('div');
    modeTitle.className = 'w10-section-title';
    modeTitle.textContent = '选择游戏模式 / Game Mode';
    const modeGrid = document.createElement('div');
    modeGrid.className = 'w10-mode-grid';

    for (const mode of GAME_MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-mode-card';
      btn.setAttribute('data-mode-id', mode.id);
      btn.innerHTML =
        `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">` +
        `<strong style="font-size:15px;">${mode.nameZh}</strong>` +
        `<span style="font-size:10px;font-weight:900;padding:2px 7px;border-radius:999px;background:${mode.accent}33;color:${mode.accent};">${mode.badge}</span>` +
        `</div>` +
        `<div style="font-size:11px;color:#cbd5e1;line-height:1.4;">${mode.description}</div>`;
      btn.addEventListener('click', () => {
        this.callbacks.onUiClick();
        this.selectMode(mode.id);
      });
      this.modeButtons.set(mode.id, btn);
      modeGrid.appendChild(btn);
    }
    modeSection.append(modeTitle, modeGrid);
    card.appendChild(modeSection);

    // 9-Character Selector
    const charSection = document.createElement('div');
    const charTitle = document.createElement('div');
    charTitle.className = 'w10-section-title';
    charTitle.textContent = '选择出战角色 (9位经典角色) / Select Character';
    const charGrid = document.createElement('div');
    charGrid.className = 'w10-char-grid';

    for (const ch of CHARACTER_ROSTER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w10-char-card';
      btn.setAttribute('data-character-id', ch.id);
      const factionClass = ch.faction === 'wolf' ? 'w10-faction-wolf' : 'w10-faction-sheep';
      const factionLabel = ch.faction === 'wolf' ? '狼族' : '羊族';
      btn.innerHTML =
        `<div class="w10-char-avatar" style="background:${ch.signatureColor};border-color:${ch.accentColor};">${ch.nameZh.slice(0, 1)}</div>` +
        `<div style="font-size:12px;font-weight:800;">${ch.nameZh}</div>` +
        `<div style="font-size:10px;color:#94a3b8;">${ch.nameEn}</div>` +
        `<span class="w10-faction-pill ${factionClass}">${factionLabel}</span>`;
      btn.addEventListener('click', () => {
        this.callbacks.onUiClick();
        this.selectCharacter(ch.id);
      });
      this.charButtons.set(ch.id, btn);
      charGrid.appendChild(btn);
    }
    charSection.append(charTitle, charGrid);
    card.appendChild(charSection);

    // Bottom: Audio/Sensitivity Settings + Controls Cheat Sheet
    const bottomRow = document.createElement('div');
    bottomRow.className = 'w10-menu-bottom';

    const settingsBox = document.createElement('div');
    settingsBox.className = 'w10-settings-box';
    const settingsTitle = document.createElement('div');
    settingsTitle.className = 'w10-section-title';
    settingsTitle.textContent = '音频与操控设置 / Audio & Controls';

    const volRow = document.createElement('div');
    volRow.className = 'w10-slider-row';
    const volText = document.createElement('span');
    volText.textContent = '主音量';
    this.volumeInput = document.createElement('input');
    this.volumeInput.type = 'range';
    this.volumeInput.min = '0';
    this.volumeInput.max = '100';
    this.volumeInput.value = String(Math.round(this.volume * 100));
    this.volumeInput.setAttribute('data-setting', 'volume');
    this.volumeLabel = document.createElement('span');
    this.volumeLabel.textContent = '75%';
    this.volumeInput.addEventListener('input', () => {
      const v = Number(this.volumeInput.value) / 100;
      this.volume = Math.max(0, Math.min(1, v));
      this.volumeLabel.textContent = `${Math.round(this.volume * 100)}%`;
      this.callbacks.onVolumeChange(this.volume);
    });
    volRow.append(volText, this.volumeInput, this.volumeLabel);

    const sensRow = document.createElement('div');
    sensRow.className = 'w10-slider-row';
    const sensText = document.createElement('span');
    sensText.textContent = '鼠标灵敏度';
    this.sensInput = document.createElement('input');
    this.sensInput.type = 'range';
    this.sensInput.min = '0.3';
    this.sensInput.max = '2.5';
    this.sensInput.step = '0.1';
    this.sensInput.value = this.sensitivity.toFixed(1);
    this.sensInput.setAttribute('data-setting', 'sensitivity');
    this.sensLabel = document.createElement('span');
    this.sensLabel.textContent = '1.0x';
    this.sensInput.addEventListener('input', () => {
      this.sensitivity = Number(this.sensInput.value);
      this.sensLabel.textContent = `${this.sensitivity.toFixed(1)}x`;
      this.callbacks.onSensitivityChange(this.sensitivity);
    });
    sensRow.append(sensText, this.sensInput, this.sensLabel);

    const audioBtnRow = document.createElement('div');
    audioBtnRow.style.display = 'flex';
    audioBtnRow.style.gap = '8px';
    audioBtnRow.style.marginTop = '8px';

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'w10-btn';
    this.muteBtn.style.flex = '1';
    this.muteBtn.setAttribute('data-action', 'toggle-mute');
    this.muteBtn.textContent = '🔊 声音：开启';
    this.muteBtn.addEventListener('click', () => {
      this.muted = !this.muted;
      this.muteBtn.textContent = this.muted ? '🔇 声音：已静音' : '🔊 声音：开启';
      this.callbacks.onMuteToggle(this.muted);
    });

    this.bgmBtn = document.createElement('button');
    this.bgmBtn.type = 'button';
    this.bgmBtn.className = 'w10-btn';
    this.bgmBtn.style.flex = '1';
    this.bgmBtn.setAttribute('data-action', 'toggle-bgm');
    this.bgmBtn.textContent = '🎵 草原BGM：关闭';
    this.bgmBtn.addEventListener('click', () => {
      this.bgmEnabled = !this.bgmEnabled;
      this.bgmBtn.textContent = this.bgmEnabled ? '🎵 草原BGM：播放中' : '🎵 草原BGM：关闭';
      this.callbacks.onBgmToggle(this.bgmEnabled);
    });

    audioBtnRow.append(this.muteBtn, this.bgmBtn);
    settingsBox.append(settingsTitle, volRow, sensRow, audioBtnRow);

    const controlsBox = document.createElement('div');
    controlsBox.className = 'w10-controls-box';
    const controlsTitle = document.createElement('div');
    controlsTitle.className = 'w10-section-title';
    controlsTitle.textContent = '快捷键速查表 / Keybinds';
    const controlsGrid = document.createElement('div');
    controlsGrid.className = 'w10-controls-grid';
    for (const item of CONTROLS_CHEATSHEET) {
      const row = document.createElement('div');
      row.innerHTML = `<span class="w10-ctrl-key">[${item.key}]</span><span>${item.action}</span>`;
      controlsGrid.appendChild(row);
    }
    controlsBox.append(controlsTitle, controlsGrid);

    bottomRow.append(settingsBox, controlsBox);
    card.appendChild(bottomRow);
    this.menuBackdrop.appendChild(card);

    // ===== 2. Victory / Defeat Summary Overlay =====
    this.matchEndBackdrop = document.createElement('div');
    this.matchEndBackdrop.id = 'w10-match-end';
    this.matchEndBackdrop.className = 'w10-modal-backdrop';
    this.matchEndBackdrop.setAttribute('data-testid', 'w10-match-end');

    this.endCard = document.createElement('div');
    this.endCard.className = 'w10-match-end-card w10-interactive';

    this.endTitle = document.createElement('div');
    this.endTitle.className = 'w10-match-end-title';
    this.endTitle.textContent = '大吉大利，青青草原第一！';

    this.endSubtitle = document.createElement('div');
    this.endSubtitle.style.fontSize = '14px';
    this.endSubtitle.style.color = '#cbd5e1';
    this.endSubtitle.textContent = 'VICTORY ROYALE';

    const statsGrid = document.createElement('div');
    statsGrid.className = 'w10-summary-stats';

    const makeStat = (label: string): { box: HTMLDivElement; val: HTMLDivElement } => {
      const box = document.createElement('div');
      box.className = 'w10-summary-stat';
      const lbl = document.createElement('div');
      lbl.style.fontSize = '11px';
      lbl.style.color = '#94a3b8';
      lbl.textContent = label;
      const val = document.createElement('div');
      val.style.fontSize = '22px';
      val.style.fontWeight = '900';
      val.style.color = '#facc15';
      val.textContent = '0';
      box.append(lbl, val);
      return { box, val };
    };

    const sKills = makeStat('本局淘汰');
    const sTime = makeStat('存活时间');
    const sMode = makeStat('对局模式');
    this.endKillsVal = sKills.val;
    this.endTimeVal = sTime.val;
    this.endModeVal = sMode.val;
    statsGrid.append(sKills.box, sTime.box, sMode.box);

    const endBtns = document.createElement('div');
    endBtns.style.display = 'flex';
    endBtns.style.gap = '10px';
    endBtns.style.justifyContent = 'center';
    endBtns.style.marginTop = '6px';

    const playAgainBtn = document.createElement('button');
    playAgainBtn.type = 'button';
    playAgainBtn.className = 'w10-btn w10-btn-primary';
    playAgainBtn.textContent = '再来一局 / Play Again';
    playAgainBtn.setAttribute('data-action', 'play-again');
    playAgainBtn.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.setMatchEndVisible(false);
      this.callbacks.onStartMatch(this.selectedMode, this.selectedCharacter);
    });

    const backMenuBtn = document.createElement('button');
    backMenuBtn.type = 'button';
    backMenuBtn.className = 'w10-btn';
    backMenuBtn.textContent = '返回主菜单 / Menu';
    backMenuBtn.setAttribute('data-action', 'back-to-menu');
    backMenuBtn.addEventListener('click', () => {
      this.callbacks.onUiClick();
      this.setMatchEndVisible(false);
      this.setMenuVisible(true);
    });

    endBtns.append(playAgainBtn, backMenuBtn);
    this.endCard.append(this.endTitle, this.endSubtitle, statsGrid, endBtns);
    this.matchEndBackdrop.appendChild(this.endCard);

    // ===== 3. Tab Scoreboard Overlay =====
    this.scoreboardBackdrop = document.createElement('div');
    this.scoreboardBackdrop.id = 'w10-scoreboard';
    this.scoreboardBackdrop.className = 'w10-modal-backdrop';
    this.scoreboardBackdrop.style.pointerEvents = 'none';

    const scoreCard = document.createElement('div');
    scoreCard.className = 'w10-scoreboard-card';
    const scoreTitle = document.createElement('div');
    scoreTitle.className = 'w10-section-title';
    scoreTitle.textContent = '青青草原战绩榜 / Match Scoreboard (Tab)';

    const table = document.createElement('table');
    table.className = 'w10-score-table';
    table.innerHTML =
      '<thead><tr><th>名称</th><th>阵营</th><th>淘汰</th><th>状态</th><th>生命/护盾</th></tr></thead>';
    this.scoreTableBody = document.createElement('tbody');
    table.appendChild(this.scoreTableBody);
    scoreCard.append(scoreTitle, table);
    this.scoreboardBackdrop.appendChild(scoreCard);

    root.append(this.menuBackdrop, this.matchEndBackdrop, this.scoreboardBackdrop);

    // Initial selection state
    this.selectMode(this.selectedMode);
    this.selectCharacter(this.selectedCharacter);
  }

  selectMode(mode: GameModeId): void {
    this.selectedMode = mode;
    for (const [id, btn] of this.modeButtons.entries()) {
      btn.classList.toggle('w10-selected', id === mode);
    }
  }

  selectCharacter(characterId: CharacterId): void {
    this.selectedCharacter = characterId;
    for (const [id, btn] of this.charButtons.entries()) {
      btn.classList.toggle('w10-selected', id === characterId);
    }
  }

  getSelectedMode(): GameModeId {
    return this.selectedMode;
  }

  getSelectedCharacter(): CharacterId {
    return this.selectedCharacter;
  }

  getSensitivity(): number {
    return this.sensitivity;
  }

  isMenuVisible(): boolean {
    return this.menuOpen;
  }

  isMatchEndVisible(): boolean {
    return this.matchEndOpen;
  }

  setMenuVisible(visible: boolean): void {
    this.menuOpen = visible;
    this.menuBackdrop.classList.toggle('w10-open', visible);
    this.menuBackdrop.classList.toggle('w10-interactive', visible);
    this.resumeBtn.style.display = this.hasActiveMatch ? 'inline-flex' : 'none';
    if (visible) {
      safeExitPointerLock();
    }
  }

  toggleMenu(): boolean {
    this.setMenuVisible(!this.menuOpen);
    return this.menuOpen;
  }

  showMatchEnd(payload: {
    victory: boolean;
    winnerLabel: string;
    kills: number;
    elapsedSec: number;
    mode: GameModeId;
  }): void {
    this.hasActiveMatch = true;
    this.endCard.classList.toggle('w10-defeat', !payload.victory);
    this.endTitle.textContent = payload.victory
      ? '🏆 大吉大利，青青草原第一！'
      : '💨 下次一定回来！';
    this.endSubtitle.textContent = payload.victory
      ? `VICTORY ROYALE · 胜者：${payload.winnerLabel}`
      : `ELIMINATED · 获胜方：${payload.winnerLabel}`;
    this.endKillsVal.textContent = String(payload.kills);
    this.endTimeVal.textContent = formatClockTime(payload.elapsedSec);
    const modeInfo = GAME_MODES.find((m) => m.id === payload.mode);
    this.endModeVal.textContent = modeInfo ? modeInfo.nameZh : payload.mode;
    this.setMatchEndVisible(true);
  }

  setMatchEndVisible(visible: boolean): void {
    this.matchEndOpen = visible;
    this.matchEndBackdrop.classList.toggle('w10-open', visible);
    this.matchEndBackdrop.classList.toggle('w10-interactive', visible);
    if (visible) {
      safeExitPointerLock();
    }
  }

  setScoreboardVisible(visible: boolean, ctx?: IWorldContext): void {
    this.scoreboardOpen = visible;
    this.scoreboardBackdrop.classList.toggle('w10-open', visible);
    if (visible && ctx) {
      this.refreshScoreboard(ctx);
    }
  }

  isScoreboardVisible(): boolean {
    return this.scoreboardOpen;
  }

  refreshScoreboard(ctx: IWorldContext): void {
    const sorted = [...ctx.combatants.values()].sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return b.kills - a.kills;
    });
    this.scoreTableBody.innerHTML = '';
    for (const c of sorted.slice(0, 16)) {
      const tr = document.createElement('tr');
      const factionLabel = c.faction === 'wolf' ? '狼族' : c.faction === 'sheep' ? '羊族' : '中立';
      const status = c.alive ? '🟢 存活' : '💀 已淘汰';
      const playerTag = c.isPlayer ? ' ★' : '';
      tr.innerHTML =
        `<td>${c.name}${playerTag}</td>` +
        `<td>${factionLabel}</td>` +
        `<td style="color:#facc15;font-weight:800;">${c.kills}</td>` +
        `<td>${status}</td>` +
        `<td>${Math.round(c.hp)} / ${Math.round(c.shield)}</td>`;
      this.scoreTableBody.appendChild(tr);
    }
  }

  syncExternalAudioState(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    this.volumeInput.value = String(Math.round(this.volume * 100));
    this.volumeLabel.textContent = `${Math.round(this.volume * 100)}%`;
    this.muteBtn.textContent = this.muted ? '🔇 声音：已静音' : '🔊 声音：开启';
  }
}
