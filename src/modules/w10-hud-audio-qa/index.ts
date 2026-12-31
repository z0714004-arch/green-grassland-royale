import type {
  IGameModule,
  IHudService,
  IWorldContext,
} from '@contracts/index';
import { ProceduralAudioEngine } from './audioEngine';
import { isTypingTarget } from './catalog';
import { CombatHudController } from './combatHud';
import { MainMenuController } from './mainMenu';
import { TacticalMapController } from './minimap';
import { QaOverlayController } from './qaOverlay';
import { SandboxDrawerController } from './sandboxDrawer';
import { injectW10Styles, removeW10Styles } from './styles';

export { ProceduralAudioEngine, ALL_AUDIO_EVENT_IDS } from './audioEngine';
export { TacticalMapController, worldToMapNorm, mapNormToWorld } from './minimap';
export { SandboxDrawerController } from './sandboxDrawer';
export { CombatHudController } from './combatHud';
export { MainMenuController } from './mainMenu';
export { QaOverlayController } from './qaOverlay';

/**
 * WINDOW 10 — Stylized HUD, Menus, Tactical Map, Sandbox Drawer, Procedural Web Audio & QA Overlay
 * Exclusive write zone: src/modules/w10-hud-audio-qa/**
 */
export function createW10HudAudioQaModule(): IGameModule {
  let rootEl: HTMLDivElement | null = null;
  let audio: ProceduralAudioEngine | null = null;
  let menu: MainMenuController | null = null;
  let combatHud: CombatHudController | null = null;
  let tacticalMap: TacticalMapController | null = null;
  let sandboxDrawer: SandboxDrawerController | null = null;
  let qaOverlay: QaOverlayController | null = null;
  let unsubs: Array<() => void> = [];
  let keydownPreventListener: ((e: KeyboardEvent) => void) | null = null;

  return {
    windowId: 'w10',
    name: 'HUD, Procedural Audio & QA',

    init(ctx: IWorldContext) {
      injectW10Styles();

      rootEl = document.createElement('div');
      rootEl.id = 'w10-hud-root';
      rootEl.setAttribute('data-testid', 'w10-hud-root');
      ctx.hudRoot.appendChild(rootEl);

      // 1. Procedural Web Audio Engine
      audio = new ProceduralAudioEngine();
      ctx.services.audio = audio;

      // 2. Live Combat HUD
      combatHud = new CombatHudController(rootEl);

      // 3. Tactical Minimap + M-key Fullscreen Map
      tacticalMap = new TacticalMapController(combatHud.minimapMount, rootEl, {
        onPingPlaced: (ping) => {
          audio?.play('ui_click');
          ctx.events.emit('hud:toast', {
            text: `📍 战术标记：${ping.label}`,
            tone: 'info',
          });
        },
      });

      // 4. B-key Sandbox Creative Toolbox Drawer
      sandboxDrawer = new SandboxDrawerController(rootEl, ctx, {
        onUiClick: () => audio?.play('ui_click'),
        onCommand: (cmd) => {
          ctx.events.emit('sandbox:command', cmd);
          if (cmd.type === 'spawn_weapon') {
            combatHud?.recordPickedWeapon(cmd.weaponId, cmd.rarity);
          }
        },
      });

      // 5. Main / Pause Menu, Victory/Defeat Screen & Tab Scoreboard
      menu = new MainMenuController(rootEl, {
        onUiClick: () => audio?.play('ui_click'),
        onStartMatch: (mode, characterId) => {
          audio?.unlock();
          ctx.services.modes?.startMode(mode, characterId);
          ctx.events.emit('match:start', { mode, playerCharacter: characterId });
          ctx.input.requestPointerLock();
        },
        onResume: () => {
          audio?.unlock();
          ctx.input.requestPointerLock();
        },
        onVolumeChange: (vol) => {
          audio?.setMasterVolume(vol);
        },
        onMuteToggle: (muted) => {
          audio?.setMuted(muted);
        },
        onBgmToggle: (enabled) => {
          audio?.unlock();
          audio?.setBgmEnabled(enabled);
        },
        onSensitivityChange: (sens) => {
          if (rootEl) {
            rootEl.dataset.mouseSensitivity = sens.toFixed(2);
          }
        },
      });

      // 6. QA Overlay (F3 Perf Monitor + F4 Photo Mode)
      qaOverlay = new QaOverlayController(rootEl);

      // Register IHudService
      const hudService: IHudService = {
        showMenu(visible: boolean) {
          if (visible) {
            tacticalMap?.setFullscreenOpen(false);
            sandboxDrawer?.setOpen(false);
          }
          menu?.setMenuVisible(visible);
        },
        toggleMap() {
          if (tacticalMap) {
            const nowOpen = tacticalMap.toggleFullscreen();
            if (nowOpen) {
              menu?.setMenuVisible(false);
              sandboxDrawer?.setOpen(false);
            }
          }
        },
        toggleSandboxPanel() {
          if (sandboxDrawer) {
            const nowOpen = sandboxDrawer.toggle();
            if (nowOpen) {
              menu?.setMenuVisible(false);
              tacticalMap?.setFullscreenOpen(false);
            }
          }
        },
      };
      ctx.services.hud = hudService;

      // Prevent default browser search/focus steals on F3/F4/Tab
      keydownPreventListener = (e: KeyboardEvent) => {
        if (isTypingTarget(document.activeElement)) return;
        if (e.code === 'F3' || e.code === 'F4' || e.code === 'Tab') {
          e.preventDefault();
        }
      };
      window.addEventListener('keydown', keydownPreventListener);

      // Subscribe to typed EventBus channels
      unsubs = [
        ctx.events.on('audio:play', (payload) => {
          const listenerPosition = ctx.camera?.position
            ? { x: ctx.camera.position.x, y: ctx.camera.position.y, z: ctx.camera.position.z }
            : undefined;
          audio?.play(payload.id, {
            volume: payload.volume,
            pitch: payload.pitch,
            position: payload.position,
            listenerPosition,
          });
          if (payload.id === 'hitmarker') {
            combatHud?.triggerHitmarker(false);
          } else if (payload.id === 'headshot') {
            combatHud?.triggerHitmarker(true);
          }
        }),

        ctx.events.on('weapon:fired', (payload) => {
          const pid = ctx.services.player?.getPlayerId();
          const isLocal =
            payload.shooterId === pid ||
            ctx.combatants.get(payload.shooterId)?.isPlayer === true;
          combatHud?.triggerWeaponFire(isLocal);
        }),

        ctx.events.on('combat:damage', (payload) => {
          combatHud?.handleCombatDamage(payload, ctx);
        }),

        ctx.events.on('combat:eliminated', (payload) => {
          combatHud?.pushKillfeed({
            killerName: payload.killerName,
            victimName: payload.victimName,
            weaponId: payload.weaponId,
            isHeadshot: payload.isHeadshot,
          });
        }),

        ctx.events.on('hud:toast', (payload) => {
          combatHud?.pushToast(payload.text, payload.tone ?? 'info');
        }),

        ctx.events.on('match:snapshot', (snapshot) => {
          combatHud?.updateSnapshot(snapshot);
          tacticalMap?.updateStorm(snapshot.storm);
        }),

        ctx.events.on('storm:updated', (storm) => {
          combatHud?.updateStorm(storm);
          tacticalMap?.updateStorm(storm);
        }),

        ctx.events.on('supply:drop', (payload) => {
          tacticalMap?.addSupplyDrop(payload.id, payload.position);
          combatHud?.pushToast('📦 空投补给箱已降落青青草原！', 'warn');
        }),

        ctx.events.on('loot:picked', (payload) => {
          const pid = ctx.services.player?.getPlayerId();
          if (payload.combatantId === pid || ctx.combatants.get(payload.combatantId)?.isPlayer) {
            combatHud?.recordPickedWeapon(payload.weaponId);
          }
        }),

        ctx.events.on('harvest:gained', (payload) => {
          const pid = ctx.services.player?.getPlayerId();
          if (payload.combatantId === pid || ctx.combatants.get(payload.combatantId)?.isPlayer) {
            combatHud?.pushToast(`+${payload.amount} ${payload.material.toUpperCase()}`, 'success');
          }
        }),

        ctx.events.on('match:end', (payload) => {
          const snap = ctx.services.modes?.getSnapshot();
          menu?.showMatchEnd({
            victory: payload.victory,
            winnerLabel: payload.winnerLabel,
            kills: payload.kills,
            elapsedSec: snap?.elapsedSec ?? ctx.elapsedTime,
            mode: snap?.mode ?? menu.getSelectedMode(),
          });
          if (payload.victory) {
            audio?.play('victory_fanfare');
          }
        }),

        ctx.events.on('sandbox:command', (cmd) => {
          if (cmd.type === 'update_settings') {
            sandboxDrawer?.syncSettingsUi(ctx.sandboxSettings);
          }
        }),
      ];

      // Subtle welcome toast on startup (menu stays closed by default unless opened via Esc or hud.showMenu)
      combatHud.pushToast('青青草原大乱斗 · [Esc] 菜单 | [M] 地图 | [B] 沙盒工具 | [F3] 性能', 'info');
    },

    update(ctx: IWorldContext, dt: number) {
      const typing = isTypingTarget(document.activeElement);

      // W10 reserved keybinds
      if (ctx.input.wasPressed('Escape')) {
        if (tacticalMap?.isFullscreenOpen()) {
          tacticalMap.setFullscreenOpen(false);
        } else if (sandboxDrawer?.isOpen()) {
          sandboxDrawer.setOpen(false);
        } else if (menu?.isMatchEndVisible()) {
          menu.setMatchEndVisible(false);
        } else {
          menu?.toggleMenu();
        }
      }

      if (!typing) {
        if (ctx.input.wasPressed('KeyM')) {
          ctx.services.hud?.toggleMap();
        }
        if (ctx.input.wasPressed('KeyB')) {
          ctx.services.hud?.toggleSandboxPanel();
        }
        if (ctx.input.wasPressed('F3')) {
          qaOverlay?.togglePerfPanel();
        }
        if (ctx.input.wasPressed('F4')) {
          qaOverlay?.togglePhotoMode(ctx);
        }
      }

      // Tab scoreboard (hold Tab to view live standings)
      const tabDown = !typing && ctx.input.isDown('Tab');
      if (menu) {
        if (tabDown && !menu.isScoreboardVisible()) {
          menu.setScoreboardVisible(true, ctx);
        } else if (!tabDown && menu.isScoreboardVisible()) {
          menu.setScoreboardVisible(false);
        } else if (tabDown) {
          menu.refreshScoreboard(ctx);
        }
      }

      audio?.update(dt);
      combatHud?.update(ctx, dt);
      tacticalMap?.update(ctx, dt);

      const audioLabel = audio
        ? audio.isMuted()
          ? 'MUTED'
          : `${Math.round(audio.getMasterVolume() * 100)}%${audio.isBgmEnabled() ? ' +BGM' : ''}`
        : 'N/A';
      qaOverlay?.update(ctx, dt, audioLabel);
    },

    dispose() {
      for (const off of unsubs) {
        off();
      }
      unsubs = [];

      if (keydownPreventListener) {
        window.removeEventListener('keydown', keydownPreventListener);
        keydownPreventListener = null;
      }

      audio?.dispose();
      audio = null;

      rootEl?.remove();
      rootEl = null;
      removeW10Styles();

      menu = null;
      combatHud = null;
      tacticalMap = null;
      sandboxDrawer = null;
      qaOverlay = null;
    },
  };
}
