import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHARACTER_ROSTER,
  POI_ZONES,
  type SandboxCommand,
} from '@contracts/index';
import {
  ALL_AUDIO_EVENT_IDS,
  ProceduralAudioEngine,
  createW10HudAudioQaModule,
} from '@modules/w10-hud-audio-qa/index';
import { createTestContext } from './testHelpers';

describe('W10 Sandbox Creative Toolbox Drawer (B-key)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.head.innerHTML = '';
  });

  it('opens with B key and emits every single SandboxCommand payload accurately', () => {
    const { ctx, hudRoot, input } = createTestContext();
    const mod = createW10HudAudioQaModule();
    mod.init(ctx);

    const emitted: SandboxCommand[] = [];
    ctx.events.on('sandbox:command', (cmd) => emitted.push(cmd));

    // Open Sandbox Drawer with B
    input.press('KeyB');
    mod.update(ctx, 0.016);
    input.clearFrame();

    const drawer = hudRoot.querySelector('#w10-sandbox-drawer')!;
    expect(drawer.classList.contains('w10-open')).toBe(true);

    // Verify all 8 POIs, 9 Characters, 14 Weapons, 2 Vehicles, 3 Prefabs are rendered
    expect(drawer.querySelectorAll('[data-cmd="teleport_poi"]').length).toBe(POI_ZONES.length);
    expect(drawer.querySelectorAll('[data-cmd="switch_character"]').length).toBe(CHARACTER_ROSTER.length);
    expect(drawer.querySelectorAll('[data-cmd="spawn_weapon"]').length).toBe(14);
    expect(drawer.querySelectorAll('[data-cmd="spawn_vehicle"]').length).toBe(2);
    expect(drawer.querySelectorAll('[data-cmd="spawn_prefab"]').length).toBe(3);

    // 1. Teleport POI
    (drawer.querySelector('[data-poi-id="wolf_castle"]') as HTMLButtonElement).click();
    // 2. Switch Character
    (drawer.querySelector('[data-character-id="hongtailang"]') as HTMLButtonElement).click();
    // 3. Spawn Weapon with custom rarity
    (drawer.querySelector('[data-rarity="epic"]') as HTMLButtonElement).click();
    (drawer.querySelector('[data-weapon-id="radish_rpg"]') as HTMLButtonElement).click();
    // 4. Spawn Vehicle
    (drawer.querySelector('[data-vehicle-kind="wolf_steam_car"]') as HTMLButtonElement).click();
    // 5. Spawn AI squad (5 bots) + Clear bots
    (drawer.querySelector('[data-cmd="spawn_bot_5"]') as HTMLButtonElement).click();
    (drawer.querySelector('[data-cmd="clear_bots"]') as HTMLButtonElement).click();
    // 6. Spawn Prefab
    (drawer.querySelector('[data-prefab-id="mini_fort"]') as HTMLButtonElement).click();
    // 7. Export & Import Blueprint JSON
    (drawer.querySelector('[data-cmd="export_builds"]') as HTMLButtonElement).click();
    const bpArea = drawer.querySelector('[data-field="blueprint-json"]') as HTMLTextAreaElement;
    expect(bpArea.value).toBe('[{"kind":"wall","material":"wood"}]');
    (drawer.querySelector('[data-cmd="import_builds"]') as HTMLButtonElement).click();
    // 8. Settings toggle (godMode) + Gravity & Time sliders
    (drawer.querySelector('[data-setting-toggle="godMode"]') as HTMLButtonElement).click();
    const gravInput = drawer.querySelector('[data-setting-slider="gravityScale"]') as HTMLInputElement;
    gravInput.value = '0.5';
    gravInput.dispatchEvent(new Event('input', { bubbles: true }));
    const timeInput = drawer.querySelector('[data-setting-slider="timeOfDayHours"]') as HTMLInputElement;
    timeInput.value = '18.5';
    timeInput.dispatchEvent(new Event('input', { bubbles: true }));

    expect(emitted).toEqual([
      { type: 'teleport_poi', poiId: 'wolf_castle' },
      { type: 'switch_character', characterId: 'hongtailang' },
      { type: 'spawn_weapon', weaponId: 'radish_rpg', rarity: 'epic' },
      { type: 'spawn_vehicle', kind: 'wolf_steam_car' },
      { type: 'spawn_bot', characterId: 'huitailang', faction: 'wolf', count: 5 },
      { type: 'clear_bots' },
      { type: 'spawn_prefab', prefabId: 'mini_fort' },
      { type: 'export_builds' },
      { type: 'import_builds', json: '[{"kind":"wall","material":"wood"}]' },
      { type: 'update_settings', patch: { godMode: true } },
      { type: 'update_settings', patch: { gravityScale: 0.5 } },
      { type: 'update_settings', patch: { timeOfDayHours: 18.5 } },
    ]);

    mod.dispose?.();
  });
});

describe('W10 Procedural Web Audio Engine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as unknown as { AudioContext?: unknown }).AudioContext;
  });

  it('handles missing AudioContext gracefully across all 28 AudioEventIds and respects mute/volume', () => {
    delete (globalThis as unknown as { AudioContext?: unknown }).AudioContext;
    const engine = new ProceduralAudioEngine();
    expect(ALL_AUDIO_EVENT_IDS.length).toBe(28);

    engine.unlock();
    expect(engine.isUnlocked()).toBe(true);

    for (const id of ALL_AUDIO_EVENT_IDS) {
      expect(() => engine.play(id)).not.toThrow();
    }
    expect(engine.getPlayedCount()).toBe(28);
    expect(engine.getLastEventId()).toBe('victory_fanfare');

    // Mute suppresses playback
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    engine.play('weapon_pan_clang');
    expect(engine.getPlayedCount()).toBe(28);

    // Volume clamping & zero volume suppresses playback
    engine.setMuted(false);
    engine.setMasterVolume(-0.5);
    expect(engine.getMasterVolume()).toBe(0);
    engine.play('explosion');
    expect(engine.getPlayedCount()).toBe(28);

    engine.setMasterVolume(1.8);
    expect(engine.getMasterVolume()).toBe(1);
    engine.play('weapon_pan_clang');
    expect(engine.getPlayedCount()).toBe(29);
    expect(engine.getLastEventId()).toBe('weapon_pan_clang');

    // BGM toggles cleanly
    engine.setBgmEnabled(true);
    expect(engine.isBgmEnabled()).toBe(true);
    engine.setBgmEnabled(false);
    expect(engine.isBgmEnabled()).toBe(false);

    engine.dispose();
  });

  it('synthesizes Web Audio nodes for every AudioEventId when AudioContext is available', () => {
    const oscStarts = vi.fn();
    const bufStarts = vi.fn();
    const makeParam = () => ({
      value: 0,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    });

    class MockAudioContext {
      state = 'running';
      currentTime = 1.0;
      sampleRate = 44100;
      destination = {};
      resume = vi.fn().mockResolvedValue(undefined);
      close = vi.fn().mockResolvedValue(undefined);
      createGain = () => ({ gain: makeParam(), connect: vi.fn() });
      createOscillator = () => ({
        type: 'sine',
        frequency: makeParam(),
        connect: vi.fn(),
        start: oscStarts,
        stop: vi.fn(),
      });
      createBiquadFilter = () => ({
        type: 'lowpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect: vi.fn(),
      });
      createBuffer = (_ch: number, len: number) => ({
        getChannelData: () => new Float32Array(len),
      });
      createBufferSource = () => ({
        buffer: null,
        connect: vi.fn(),
        start: bufStarts,
        stop: vi.fn(),
      });
    }

    (globalThis as unknown as { AudioContext: unknown }).AudioContext = MockAudioContext;

    const engine = new ProceduralAudioEngine();
    for (const id of ALL_AUDIO_EVENT_IDS) {
      engine.play(id, {
        position: { x: 10, y: 0, z: 10 },
        listenerPosition: { x: 0, y: 0, z: 0 },
        pitch: 1.05,
        volume: 0.9,
      });
    }

    expect(oscStarts).toHaveBeenCalled();
    expect(bufStarts).toHaveBeenCalled();
    expect(engine.getPlayedCount()).toBe(28);
    engine.dispose();
  });
});
