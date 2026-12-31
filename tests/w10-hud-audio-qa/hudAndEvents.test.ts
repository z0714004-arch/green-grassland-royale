import { afterEach, describe, expect, it } from 'vitest';
import {
  CHARACTER_ROSTER,
  POI_ZONES,
  type MatchSnapshot,
} from '@contracts/index';
import {
  createW10HudAudioQaModule,
  mapNormToWorld,
  worldToMapNorm,
} from '@modules/w10-hud-audio-qa/index';
import { createTestContext } from './testHelpers';

describe('W10 HUD, Main Menu, Tactical Map & QA Overlay', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.head.innerHTML = '';
  });

  it('mounts cleanly in jsdom, injects scoped CSS, registers services, and cleans up on dispose', () => {
    const { ctx, hudRoot } = createTestContext();
    const mod = createW10HudAudioQaModule();

    expect(() => mod.init(ctx)).not.toThrow();
    expect(ctx.services.hud).toBeDefined();
    expect(ctx.services.audio).toBeDefined();
    expect(hudRoot.querySelector('#w10-hud-root')).not.toBeNull();
    expect(document.getElementById('w10-hud-styles')).not.toBeNull();

    // Main menu must be closed and non-blocking initially
    const menu = hudRoot.querySelector('#w10-main-menu')!;
    expect(menu.classList.contains('w10-open')).toBe(false);
    expect(menu.classList.contains('w10-interactive')).toBe(false);

    mod.dispose?.();
    expect(hudRoot.querySelector('#w10-hud-root')).toBeNull();
    expect(document.getElementById('w10-hud-styles')).toBeNull();
  });

  it('toggles Main Menu via Esc, lists all 9 characters & 3 modes, and emits match:start', () => {
    const { ctx, hudRoot, input } = createTestContext();
    const mod = createW10HudAudioQaModule();
    mod.init(ctx);

    const starts: Array<{ mode: string; playerCharacter: string }> = [];
    ctx.events.on('match:start', (p) => starts.push(p));

    // Toggle open with Escape
    input.press('Escape');
    mod.update(ctx, 0.016);
    input.clearFrame();

    const menu = hudRoot.querySelector('#w10-main-menu')!;
    expect(menu.classList.contains('w10-open')).toBe(true);
    expect(menu.querySelectorAll('[data-character-id]').length).toBe(CHARACTER_ROSTER.length);
    expect(menu.querySelectorAll('[data-mode-id]').length).toBe(3);

    // Select TDM + Wolf character (huitailang) and start
    (menu.querySelector('[data-mode-id="tdm"]') as HTMLButtonElement).click();
    (menu.querySelector('[data-character-id="huitailang"]') as HTMLButtonElement).click();
    (menu.querySelector('[data-action="start-match"]') as HTMLButtonElement).click();

    expect(starts).toEqual([{ mode: 'tdm', playerCharacter: 'huitailang' }]);
    expect(menu.classList.contains('w10-open')).toBe(false);
    mod.dispose?.();
  });

  it('updates Combat HUD vitals, materials, killfeed, hitmarker, damage arc, toasts, and match:end', () => {
    const { ctx, hudRoot, player } = createTestContext();
    const mod = createW10HudAudioQaModule();
    mod.init(ctx);

    // Add an attacker combatant for directional damage arc math
    ctx.combatants.set('bot-wolf-1', {
      ...player,
      id: 'bot-wolf-1',
      name: '灰太狼',
      isPlayer: false,
      characterId: 'huitailang',
      faction: 'wolf',
      position: { x: -160, y: 8, z: -110 },
    });

    const snapshot: MatchSnapshot = {
      mode: 'tdm',
      phase: 'active',
      elapsedSec: 95,
      aliveCount: 12,
      totalCombatants: 16,
      sheepScore: 14,
      wolfScore: 11,
      storm: {
        phase: 2,
        currentCenter: { x: 0, y: 0, z: 0 },
        currentRadius: 320,
        nextCenter: { x: 40, y: 0, z: -30 },
        nextRadius: 180,
        shrinking: true,
        timeRemainingSec: 42,
        damagePerSec: 2,
      },
    };
    ctx.events.emit('match:snapshot', snapshot);
    mod.update(ctx, 0.016);

    expect(hudRoot.querySelector('[data-testid="w10-hp-text"]')?.textContent).toBe('100 / 100');
    expect(hudRoot.querySelector('[data-testid="w10-shield-text"]')?.textContent).toBe('50 / 100');
    expect(hudRoot.querySelector('[data-testid="w10-mat-wood"]')?.textContent).toBe('150');
    expect(hudRoot.querySelector('[data-testid="w10-alive-count"]')?.textContent).toBe('12');
    expect(hudRoot.querySelector('[data-testid="w10-tdm-bar"]')?.classList.contains('w10-visible')).toBe(true);

    // Outgoing headshot damage triggers gold hitmarker & damage pop
    ctx.events.emit('combat:damage', {
      sourceId: player.id,
      targetId: 'bot-wolf-1',
      amount: 88,
      weaponId: 'bell_sniper',
      isHeadshot: true,
      hitPoint: { x: -160, y: 9.5, z: -110 },
    });
    const hm = hudRoot.querySelector('[data-testid="w10-hitmarker"]')!;
    expect(hm.classList.contains('w10-active')).toBe(true);
    expect(hm.classList.contains('w10-headshot')).toBe(true);

    // Incoming damage activates directional red arc
    ctx.events.emit('combat:damage', {
      sourceId: 'bot-wolf-1',
      targetId: player.id,
      amount: 24,
      weaponId: 'grassland_ar',
      isHeadshot: false,
      hitPoint: { x: -170, y: 9, z: -110 },
    });
    const arc = hudRoot.querySelector('[data-testid="w10-dmg-arc"]')!;
    expect(arc.classList.contains('w10-active')).toBe(true);

    // Killfeed updates on combat:eliminated
    ctx.events.emit('combat:eliminated', {
      victimId: 'bot-wolf-1',
      victimName: '灰太狼',
      killerId: player.id,
      killerName: '喜羊羊',
      weaponId: 'harvest_pan',
      isHeadshot: true,
    });
    const kfText = hudRoot.querySelector('[data-testid="w10-killfeed"]')?.textContent ?? '';
    expect(kfText).toContain('喜羊羊');
    expect(kfText).toContain('灰太狼');
    expect(kfText).toContain('平底锅');

    // Toast banner
    ctx.events.emit('hud:toast', { text: '测试通知横幅', tone: 'success' });
    const toastStack = hudRoot.querySelector('[data-testid="w10-toast-stack"]')!;
    expect(toastStack.textContent).toContain('测试通知横幅');

    // Match end Victory overlay
    ctx.events.emit('match:end', {
      victory: true,
      winnerLabel: '喜羊羊',
      kills: 7,
    });
    const matchEnd = hudRoot.querySelector('#w10-match-end')!;
    expect(matchEnd.classList.contains('w10-open')).toBe(true);
    expect(matchEnd.textContent).toContain('大吉大利，青青草原第一');
    expect(matchEnd.textContent).toContain('7');

    mod.dispose?.();
  });

  it('opens M-key Fullscreen Tactical Map, places tactical pings, and converts coordinates accurately', () => {
    const { ctx, hudRoot, input } = createTestContext();
    const mod = createW10HudAudioQaModule();
    mod.init(ctx);

    const norm = worldToMapNorm(-170, -110);
    const back = mapNormToWorld(norm.nx, norm.nz);
    expect(back.x).toBeCloseTo(-170, 4);
    expect(back.z).toBeCloseTo(-110, 4);
    expect(POI_ZONES.length).toBe(8);

    // Open fullscreen map with M
    input.press('KeyM');
    mod.update(ctx, 0.016);
    input.clearFrame();

    const fullmap = hudRoot.querySelector('#w10-fullmap')!;
    expect(fullmap.classList.contains('w10-open')).toBe(true);

    // Click on canvas to place a tactical Ping
    const toasts: string[] = [];
    ctx.events.on('hud:toast', (p) => toasts.push(p.text));
    const canvas = hudRoot.querySelector('[data-testid="w10-fullmap-canvas"]') as HTMLCanvasElement;
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 200, clientY: 200 }));

    const pingLabel = hudRoot.querySelector('[data-testid="w10-map-ping-label"]')?.textContent ?? '';
    expect(pingLabel).toContain('📍');
    expect(toasts.some((t) => t.includes('战术标记'))).toBe(true);

    // Supply drop event updates toast stack cleanly
    ctx.events.emit('supply:drop', { id: 'drop-1', position: { x: 20, y: 12, z: -15 } });
    const toastText = hudRoot.querySelector('[data-testid="w10-toast-stack"]')?.textContent ?? '';
    expect(toastText).toContain('空投');

    mod.dispose?.();
  });

  it('toggles F3 QA Perf Monitor (with debug:metrics emission) and F4 Photo Mode free-cam', () => {
    const { ctx, hudRoot, input } = createTestContext();
    const mod = createW10HudAudioQaModule();
    mod.init(ctx);

    const metrics: Array<{ fps: number; drawCalls: number; triangles: number; entities: number }> = [];
    ctx.events.on('debug:metrics', (m) => metrics.push(m));

    // Toggle F3 Perf Monitor
    input.press('F3');
    mod.update(ctx, 0.55);
    input.clearFrame();

    const qaPanel = hudRoot.querySelector('[data-testid="w10-qa-panel"]')!;
    expect(qaPanel.classList.contains('w10-open')).toBe(true);
    expect(metrics.length).toBeGreaterThanOrEqual(1);
    expect(metrics[0]!.drawCalls).toBe(42);
    expect(metrics[0]!.triangles).toBe(12345);

    // Toggle F4 Photo Mode
    const origZ = ctx.camera.position.z;
    input.press('F4');
    mod.update(ctx, 0.016);
    input.clearFrame();

    const rootEl = hudRoot.querySelector('#w10-hud-root')!;
    expect(rootEl.classList.contains('w10-photo-mode')).toBe(true);

    // Free-cam forward movement
    input.setDown('KeyW', true);
    mod.update(ctx, 0.2);
    input.setDown('KeyW', false);
    expect(ctx.camera.position.z).not.toBe(origZ);

    // Exit F4 Photo Mode restores camera
    input.press('F4');
    mod.update(ctx, 0.016);
    input.clearFrame();
    expect(rootEl.classList.contains('w10-photo-mode')).toBe(false);
    expect(ctx.camera.position.z).toBeCloseTo(origZ, 4);

    mod.dispose?.();
  });

  it('handles Tab scoreboard, vehicle speedometer, defeat Play Again, audio:play hitmarker, and input-focus guard', () => {
    const { ctx, hudRoot, input, player } = createTestContext();
    const mod = createW10HudAudioQaModule();
    mod.init(ctx);

    // Vehicle speedometer display
    player.inVehicleId = 'veh-buggy-1';
    player.velocity = { x: 10, y: 0, z: 0 }; // 36 km/h
    mod.update(ctx, 0.016);
    expect(hudRoot.textContent).toContain('36 km/h');

    // Hold Tab shows live scoreboard
    input.setDown('Tab', true);
    mod.update(ctx, 0.016);
    const sb = hudRoot.querySelector('#w10-scoreboard')!;
    expect(sb.classList.contains('w10-open')).toBe(true);
    expect(sb.textContent).toContain('喜羊羊');
    input.setDown('Tab', false);
    mod.update(ctx, 0.016);
    expect(sb.classList.contains('w10-open')).toBe(false);

    // audio:play hitmarker & headshot events activate crosshair feedback
    ctx.events.emit('audio:play', { id: 'headshot' });
    const hm = hudRoot.querySelector('[data-testid="w10-hitmarker"]')!;
    expect(hm.classList.contains('w10-active')).toBe(true);
    expect(hm.classList.contains('w10-headshot')).toBe(true);

    // Typing inside Blueprint textarea must NOT trigger M-key fullscreen map
    ctx.services.hud?.toggleSandboxPanel();
    const textarea = hudRoot.querySelector('[data-field="blueprint-json"]') as HTMLTextAreaElement;
    textarea.focus();
    input.press('KeyM');
    mod.update(ctx, 0.016);
    input.clearFrame();
    expect(hudRoot.querySelector('#w10-fullmap')!.classList.contains('w10-open')).toBe(false);
    textarea.blur();

    // Defeat overlay + Play Again emits match:start
    const starts: Array<{ mode: string; playerCharacter: string }> = [];
    ctx.events.on('match:start', (p) => starts.push(p));
    ctx.events.emit('match:end', { victory: false, winnerLabel: '灰太狼', kills: 3 });
    const matchEnd = hudRoot.querySelector('#w10-match-end')!;
    expect(matchEnd.classList.contains('w10-open')).toBe(true);
    expect(matchEnd.textContent).toContain('下次一定回来');
    (matchEnd.querySelector('[data-action="play-again"]') as HTMLButtonElement).click();
    expect(starts.length).toBe(1);
    expect(matchEnd.classList.contains('w10-open')).toBe(false);

    mod.dispose?.();
  });
});
