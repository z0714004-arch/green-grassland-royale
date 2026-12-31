import { describe, expect, it } from 'vitest';
import {
  AIRSHIP_AUTO_GLIDER_ALTITUDE,
  AIRSHIP_CRUISE_Y,
  ModeDirector,
  STORM_PHASE_SPECS,
  StormSystem,
  SUPPLY_DROP_INTERVAL_SEC,
  createW09ModesRulesModule,
} from '@modules/w09-modes-rules/index';
import { createCombatant, createMockWorldContext } from './testUtils';

describe('W09 Battle Royale: Airship Bus, 5-Phase Storm, Supply Drops & Match End', () => {
  it('launches Battle Royale in airship_drop at y=145, ejects on Space, and auto-deploys glider below y=45', () => {
    const { ctx, input, player } = createMockWorldContext();
    const director = new ModeDirector({ seed: 1234 });
    director.init(ctx, false);

    expect(director.getSnapshot().phase).toBe('menu');

    const startEvents: string[] = [];
    const gliderEvents: boolean[] = [];
    ctx.events.on('match:start', (e) => startEvents.push(e.mode));
    ctx.events.on('player:gliderToggled', (e) => gliderEvents.push(e.active));

    director.startMode('battle_royale', 'xiyangyang');
    expect(startEvents).toEqual(['battle_royale']);
    expect(director.getSnapshot().phase).toBe('airship_drop');
    expect(director.airship.group.visible).toBe(true);
    expect(director.storm.group.visible).toBe(true);

    // Ride airship for 2 seconds -> altitude stays near y=145 and position moves linearly
    const startX = director.getAirshipState().position.x;
    director.update(ctx, 1.0);
    input.endFrame();
    director.update(ctx, 1.0);
    input.endFrame();

    const ridingState = director.getAirshipState();
    expect(ridingState.active).toBe(true);
    expect(ridingState.playerEjected).toBe(false);
    expect(ridingState.position.y).toBeCloseTo(AIRSHIP_CRUISE_Y, 0);
    expect(ridingState.position.x).not.toBeCloseTo(startX, 1);
    expect(player.position.y).toBeGreaterThan(135);

    // Press Space to eject from 慢羊羊飞艇
    input.pressKey('Space');
    director.update(ctx, 0.05);
    input.endFrame();

    expect(director.getSnapshot().phase).toBe('active');
    expect(director.getAirshipState().playerEjected).toBe(true);
    expect(player.isGliding).toBe(false);

    // Simulate player falling below y=45 -> auto-glider triggers
    player.position.x = 0;
    player.position.z = 0;
    player.position.y = AIRSHIP_AUTO_GLIDER_ALTITUDE - 2;
    director.update(ctx, 0.1);

    expect(player.isGliding).toBe(true);
    expect(gliderEvents).toEqual([true]);

    director.dispose();
  });

  it('shrinks the 5-phase storm strictly monotonically from 520m to 0m and damages combatants outside radius', () => {
    const { ctx, player } = createMockWorldContext();
    const storm = new StormSystem(999, STORM_PHASE_SPECS);
    storm.reset(999, true);

    const damageEvents: Array<{ targetId: string; amount: number }> = [];
    const stormAudio: string[] = [];
    ctx.events.on('combat:damage', (ev) =>
      damageEvents.push({ targetId: ev.targetId, amount: ev.amount }),
    );
    ctx.events.on('audio:play', (ev) => {
      if (ev.id === 'storm_warning') stormAudio.push(ev.id);
    });

    // Place a bot far outside the initial 520m circle and player inside
    const outsideBot = createCombatant('bot-storm-victim', {
      isPlayer: false,
      position: { x: 600, y: 10, z: 0 },
      hp: 100,
    });
    ctx.combatants.set(outsideBot.id, outsideBot);
    player.position = { x: 0, y: 10, z: 0 };
    player.hp = 100;

    let prevRadius = storm.getState().currentRadius;
    expect(prevRadius).toBe(520);
    const seenPhases = new Set<number>([storm.getState().phase]);

    // Step 1 second at a time through all 5 phases (total schedule = 230s; run 240s)
    for (let sec = 0; sec < 240; sec++) {
      storm.update(ctx, 1.0, true);
      const st = storm.getState();
      expect(st.currentRadius).toBeLessThanOrEqual(prevRadius + 1e-6);
      prevRadius = st.currentRadius;
      seenPhases.add(st.phase);
    }

    // All 5 phases visited and final radius reached 0m
    expect([...seenPhases].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(storm.getState().currentRadius).toBe(0);
    expect(outsideBot.alive).toBe(false);
    expect(outsideBot.hp).toBe(0);
    expect(outsideBot.eliminatedBy).toBe('storm');
    expect(damageEvents.length).toBeGreaterThan(0);
    expect(stormAudio.length).toBeGreaterThan(0);

    // Verify godMode protects local player from storm damage
    const godStorm = new StormSystem(42);
    godStorm.reset(42, true);
    player.alive = true;
    player.hp = 100;
    player.position = { x: 700, y: 10, z: 0 };
    ctx.sandboxSettings.godMode = true;
    godStorm.update(ctx, 2.0, true);
    expect(player.hp).toBe(100);
    expect(player.alive).toBe(true);

    storm.dispose();
    godStorm.dispose();
  });

  it('spawns timed parachute supply drops, emits supply:drop on landing, and rewards player on pickup', () => {
    const { ctx, player, spies } = createMockWorldContext();
    const director = new ModeDirector({ seed: 777 });
    director.init(ctx, false);
    director.startMode('battle_royale', 'xiyangyang');
    director.ejectFromAirship();

    const supplyEvents: Array<{ id: string; x: number; z: number }> = [];
    const chestEvents: string[] = [];
    ctx.events.on('supply:drop', (e) =>
      supplyEvents.push({ id: e.id, x: e.position.x, z: e.position.z }),
    );
    ctx.events.on('chest:opened', (e) => chestEvents.push(e.chestId));

    // Advance by 45s to trigger scheduled BR supply drop
    director.update(ctx, SUPPLY_DROP_INTERVAL_SEC + 0.1);
    expect(director.getSupplyDrops().length).toBe(1);
    const drop = director.getSupplyDrops()[0]!;
    expect(drop.landed).toBe(false);

    // Step descent until touchdown (~120m / 14m/s ≈ 8.6s)
    for (let i = 0; i < 20; i++) {
      director.update(ctx, 0.5);
    }
    expect(drop.landed).toBe(true);
    expect(supplyEvents.length).toBe(1);
    expect(ctx.lootAnchors.some((a) => a.id === drop.id && a.tier === 'supply')).toBe(true);
    expect(spies.worldLootSpawns.length).toBeGreaterThanOrEqual(1);

    // Walk player right onto the supply crate to claim legendary reward
    player.shield = 10;
    const prevWood = player.materials.wood;
    player.position = { ...drop.position };
    director.update(ctx, 0.1);

    expect(drop.opened).toBe(true);
    expect(chestEvents).toContain(drop.id);
    expect(player.shield).toBe(60);
    expect(player.materials.wood).toBe(prevWood + 150);

    director.dispose();
  });

  it('resolves Victory Royale when only player survives and Defeat when player is eliminated', () => {
    const { ctx, player } = createMockWorldContext();
    const director = new ModeDirector({ seed: 303 });
    director.init(ctx, false);

    const endEvents: Array<{ victory: boolean; winnerLabel: string; kills: number }> = [];
    const audioEvents: string[] = [];
    ctx.events.on('match:end', (e) => endEvents.push(e));
    ctx.events.on('audio:play', (e) => audioEvents.push(e.id));

    // Case 1: Victory Royale
    director.startMode('battle_royale', 'xiyangyang');
    director.ejectFromAirship();
    player.kills = 4;

    // Eliminate all bots
    for (const c of ctx.combatants.values()) {
      if (!c.isPlayer) {
        c.alive = false;
        c.hp = 0;
      }
    }
    director.update(ctx, 0.1);

    expect(director.getSnapshot().phase).toBe('victory');
    expect(endEvents[0]?.victory).toBe(true);
    expect(endEvents[0]?.kills).toBe(4);
    expect(audioEvents).toContain('victory_fanfare');

    // Case 2: Defeat when player eliminated
    director.startMode('battle_royale', 'xiyangyang');
    director.ejectFromAirship();
    player.alive = false;
    player.hp = 0;
    player.eliminatedBy = 'bot-1';
    ctx.events.emit('combat:eliminated', {
      victimId: player.id,
      victimName: player.name,
      killerId: 'bot-1',
      killerName: '灰太狼',
      weaponId: 'grassland_ar',
      isHeadshot: false,
    });

    expect(director.getSnapshot().phase).toBe('defeat');
    expect(endEvents[1]?.victory).toBe(false);

    director.dispose();
  });

  it('auto-ejects player when airship reaches end of flight corridor and supports returning to menu phase', () => {
    const { ctx } = createMockWorldContext();
    const director = new ModeDirector({ seed: 404 });
    director.init(ctx, false);
    director.startMode('battle_royale', 'xiyangyang');

    // Advance past entire 34s airship corridor without pressing Space
    for (let i = 0; i < 40; i++) {
      director.update(ctx, 1.0);
    }
    expect(director.getAirshipState().playerEjected).toBe(true);
    expect(director.getSnapshot().phase).toBe('active');

    director.setMenuPhase();
    expect(director.getSnapshot().phase).toBe('menu');
    expect(director.airship.group.visible).toBe(false);
    expect(director.storm.group.visible).toBe(false);

    director.dispose();
  });

  it('boots W09 IGameModule cleanly into playable sandbox baseline', () => {
    const { ctx } = createMockWorldContext();
    const mod = createW09ModesRulesModule();
    mod.init(ctx);
    expect(ctx.services.modes).toBeDefined();
    expect(ctx.services.modes?.getSnapshot().mode).toBe('sandbox');
    expect(ctx.services.modes?.getSnapshot().phase).toBe('active');
    mod.update(ctx, 0.016);
    mod.dispose?.();
  });
});
