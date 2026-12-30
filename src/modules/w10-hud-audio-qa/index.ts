import type {
  IAudioService,
  IGameModule,
  IHudService,
  IWorldContext,
} from '@contracts/index';

/**
 * WINDOW 10 — HUD, Menus, Minimap, Procedural Web Audio & QA Overlay
 * Exclusive write zone: src/modules/w10-hud-audio-qa/**
 */
export function createW10HudAudioQaModule(): IGameModule {
  let statusEl: HTMLDivElement | null = null;
  let frameAcc = 0;
  let frameCount = 0;
  let currentFps = 60;

  return {
    windowId: 'w10',
    name: 'HUD, Procedural Audio & QA',
    init(ctx: IWorldContext) {
      const audioService: IAudioService = {
        unlock() {
          // W10 Codex agent will unlock Web AudioContext here
        },
        setMuted(_muted: boolean) {},
        setMasterVolume(_vol: number) {},
      };
      ctx.services.audio = audioService;

      const hudService: IHudService = {
        showMenu(_visible: boolean) {},
        toggleMap() {},
        toggleSandboxPanel() {},
      };
      ctx.services.hud = hudService;

      const container = document.createElement('div');
      container.id = 'w10-baseline-hud';
      container.style.cssText =
        'position:fixed;inset:0;pointer-events:none;font-family:inherit;color:#fff;';

      const crosshair = document.createElement('div');
      crosshair.style.cssText =
        'position:fixed;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border:2px solid rgba(255,255,255,0.85);border-radius:50%;';
      container.appendChild(crosshair);

      statusEl = document.createElement('div');
      statusEl.style.cssText =
        'position:fixed;left:16px;top:16px;background:rgba(15,23,42,0.72);padding:10px 14px;border-radius:10px;font-size:13px;line-height:1.5;backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.16);';
      statusEl.textContent = '青青草原大乱斗 · Baseline Ready (Click to Lock Mouse | WASD Move | Space Jump/Glide | Q Build)';
      container.appendChild(statusEl);

      ctx.hudRoot.appendChild(container);
    },
    update(ctx: IWorldContext, dt: number) {
      frameAcc += dt;
      frameCount++;
      if (frameAcc >= 0.5) {
        currentFps = Math.round(frameCount / frameAcc);
        frameAcc = 0;
        frameCount = 0;
        ctx.events.emit('debug:metrics', {
          fps: currentFps,
          drawCalls: ctx.renderer.info.render.calls,
          triangles: ctx.renderer.info.render.triangles,
          entities: ctx.combatants.size,
        });
      }

      if (statusEl) {
        const pid = ctx.services.player?.getPlayerId();
        const p = pid ? ctx.combatants.get(pid) : undefined;
        const mode = ctx.services.modes?.getSnapshot().mode ?? 'sandbox';
        if (p) {
          statusEl.textContent =
            `青青草原大乱斗 [${mode.toUpperCase()}] | FPS ${currentFps} | HP ${Math.round(p.hp)} | 护盾 ${Math.round(p.shield)} | ${p.isBuildingMode ? '建造模式(Z/X/C/V)' : '战斗模式(Q切建造)'} | 坐标 (${Math.round(p.position.x)}, ${Math.round(p.position.y)}, ${Math.round(p.position.z)})`;
        }
      }
    },
  };
}
