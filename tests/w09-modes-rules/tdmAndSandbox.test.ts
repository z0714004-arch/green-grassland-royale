import { describe, expect, it } from 'vitest';
import { WOLF_CASTLE_SITES, sampleTerrainHeight } from '@contracts/index';
import {
  MAX_GRAVITY_SCALE,
  MIN_GRAVITY_SCALE,
  ModeDirector,
  TDM_BEACON_SPECS,
  TDM_RESPAWN_DELAY_SEC,
  TDM_TARGET_SCORE,
} from '@modules/w09-modes-rules/index';
import { createCombatant, createMockWorldContext } from './testUtils';

describe('W09 TDM (羊族 vs 狼族) & Creative Sandbox Director', () => {
  it('tracks TDM kill + capture beacon scores to 30, respawns after 4s with invulnerability, and resolves victory', () => {
    const { ctx, player } = createMockWorldContext();
    const director = new ModeDirector({ seed: 555 });
    director.init(ctx, false);

    const endEvents: Array<{ victory: boolean; winnerLabel: string }> = [];
    ctx.events.on('match:end', (e) => endEvents.push(e));

    director.startMode('tdm', 'xiyangyang');
    expect(director.getSnapshot().mode).toBe('tdm');
    expect(director.getSnapshot().phase).toBe('active');
    expect(director.tdm.group.visible).toBe(true);
    expect(director.getTdmBeaconStates().length).toBe(3);

    // Clear default bots so we control positions precisely
    ctx.services.ai?.clearBots();
    const wolfBot = createCombatant('bot-wolf-1', {
      isPlayer: false,
      characterId: 'huitailang',
      faction: 'wolf',
      position: { x: 250, y: 20, z: 250 },
    });
    ctx.combatants.set(wolfBot.id, wolfBot);

    // Stand player on Beacon 0 (羊村大门信标) to capture for Sheep
    const beacon0 = TDM_BEACON_SPECS[0]!;
    player.position = { ...beacon0.position };

    // Progress capture (+0.25/sec -> 4s to reach +1.0)
    for (let i = 0; i < 5; i++) {
      director.update(ctx, 1.0);
    }
    expect(director.getTdmBeaconStates()[0]?.owner).toBe('sheep');

    // Hold beacon for 8 more seconds -> earns +1 beacon tick point
    for (let i = 0; i < 8; i++) {
      director.update(ctx, 1.0);
    }
    expect(director.getSnapshot().sheepScore).toBeGreaterThanOrEqual(1);

    // Test elimination scoring + 4s respawn + spawn invulnerability
    wolfBot.alive = false;
    wolfBot.hp = 0;
    const scoreBeforeKill = director.getSnapshot().sheepScore;
    ctx.events.emit('combat:eliminated', {
      victimId: wolfBot.id,
      victimName: wolfBot.name,
      killerId: player.id,
      killerName: player.name,
      weaponId: 'grassland_ar',
      isHeadshot: true,
    });
    expect(director.getSnapshot().sheepScore).toBe(scoreBeforeKill + 1);

    // After 2s wolf is still dead; after 4.1s wolf respawns with spawn invulnerability
    director.update(ctx, 2.0);
    expect(wolfBot.alive).toBe(false);
    director.update(ctx, TDM_RESPAWN_DELAY_SEC - 1.5);
    expect(wolfBot.alive).toBe(true);
    expect(director.tdm.isSpawnInvulnerable(wolfBot.id)).toBe(true);

    // Damage during spawn invulnerability is negated
    wolfBot.hp = 60;
    ctx.events.emit('combat:damage', {
      sourceId: player.id,
      targetId: wolfBot.id,
      amount: 40,
      weaponId: 'grassland_ar',
      isHeadshot: false,
      hitPoint: { ...wolfBot.position },
    });
    expect(wolfBot.hp).toBe(100);

    // Push sheep score to TDM_TARGET_SCORE (30) via eliminations -> Victory!
    while (director.getSnapshot().sheepScore < TDM_TARGET_SCORE) {
      ctx.events.emit('combat:eliminated', {
        victimId: wolfBot.id,
        victimName: wolfBot.name,
        killerId: player.id,
        killerName: player.name,
        weaponId: 'grassland_ar',
        isHeadshot: false,
      });
    }

    expect(director.getSnapshot().sheepScore).toBe(TDM_TARGET_SCORE);
    expect(director.getSnapshot().phase).toBe('victory');
    expect(endEvents[0]?.victory).toBe(true);
    expect(endEvents[0]?.winnerLabel).toContain('羊族');

    director.dispose();
  });

  it('pauses TDM beacon capture while contested and resolves defeat when enemy faction reaches 30', () => {
    const { ctx, player } = createMockWorldContext();
    const director = new ModeDirector({ seed: 606 });
    director.init(ctx, false);
    director.startMode('tdm', 'xiyangyang');
    ctx.services.ai?.clearBots();

    const wolfBot = createCombatant('bot-wolf-contest', {
      isPlayer: false,
      characterId: 'huitailang',
      faction: 'wolf',
      position: { ...TDM_BEACON_SPECS[1]!.position },
    });
    ctx.combatants.set(wolfBot.id, wolfBot);
    player.position = { ...TDM_BEACON_SPECS[1]!.position };

    // Both Sheep & Wolf inside beacon 1 -> contested, progress stays 0
    director.update(ctx, 2.0);
    const beacon1 = director.getTdmBeaconStates()[1]!;
    expect(beacon1.contested).toBe(true);
    expect(beacon1.progress).toBe(0);

    // Move player away -> Wolf captures beacon 1
    player.position = { x: -200, y: 8, z: -200 };
    for (let i = 0; i < 5; i++) {
      director.update(ctx, 1.0);
    }
    expect(director.getTdmBeaconStates()[1]?.owner).toBe('wolf');

    // Push wolf score to 30 -> defeat for sheep player
    while (director.getSnapshot().wolfScore < TDM_TARGET_SCORE) {
      ctx.events.emit('combat:eliminated', {
        victimId: player.id,
        victimName: player.name,
        killerId: wolfBot.id,
        killerName: wolfBot.name,
        weaponId: 'wolf_minigun',
        isHeadshot: false,
      });
    }
    expect(director.getSnapshot().phase).toBe('defeat');
    expect(director.getSnapshot().winnerLabel).toContain('狼族');

    director.dispose();
  });

  it('auto-respawns eliminated bots in Creative Sandbox when botAutoRespawn is enabled', () => {
    const { ctx } = createMockWorldContext();
    const director = new ModeDirector({ seed: 707 });
    director.init(ctx, true);

    const bot = [...ctx.combatants.values()].find((c) => !c.isPlayer)!;
    expect(bot).toBeDefined();
    bot.alive = false;
    bot.hp = 0;

    director.update(ctx, 2.0);
    expect(bot.alive).toBe(false);
    director.update(ctx, 2.0);
    expect(bot.alive).toBe(true);
    expect(bot.hp).toBe(bot.maxHp);

    director.dispose();
  });

  it('executes ALL SandboxCommand variants cleanly (settings, teleport, spawn, character, prefabs, blueprints)', () => {
    const { ctx, player, spies } = createMockWorldContext();
    const director = new ModeDirector({ seed: 888 });
    director.init(ctx, true);

    expect(director.getSnapshot().mode).toBe('sandbox');
    expect(ctx.sandboxSettings.infiniteMaterials).toBe(true);
    expect(ctx.sandboxSettings.infiniteAmmo).toBe(true);

    // 1. update_settings (gravity clamped 0.2..2.0, time of day, godMode, infiniteAmmo)
    ctx.events.emit('sandbox:command', {
      type: 'update_settings',
      patch: {
        gravityScale: 0.05, // should clamp to 0.2
        timeOfDayHours: 19.5,
        godMode: true,
        infiniteAmmo: true,
        infiniteMaterials: true,
      },
    });
    expect(ctx.sandboxSettings.gravityScale).toBe(MIN_GRAVITY_SCALE);
    expect(ctx.sandboxSettings.timeOfDayHours).toBe(19.5);
    expect(ctx.sandboxSettings.godMode).toBe(true);
    expect(spies.timeOfDayCalls).toContain(19.5);

    ctx.events.emit('sandbox:command', {
      type: 'update_settings',
      patch: { gravityScale: 5.0 }, // should clamp to 2.0
    });
    expect(ctx.sandboxSettings.gravityScale).toBe(MAX_GRAVITY_SCALE);

    // 2. teleport_poi
    ctx.events.emit('sandbox:command', {
      type: 'teleport_poi',
      poiId: 'wolf_castle',
    });
    const wc = WOLF_CASTLE_SITES.courtyard;
    expect(player.position.x).toBeCloseTo(wc.x, 3);
    expect(player.position.z).toBeCloseTo(wc.z, 3);
    expect(player.position.y).toBeCloseTo(sampleTerrainHeight(wc.x, wc.z) + 1.0, 3);

    // 3. switch_character
    ctx.events.emit('sandbox:command', {
      type: 'switch_character',
      characterId: 'huitailang',
    });
    expect(player.characterId).toBe('huitailang');
    expect(player.faction).toBe('wolf');
    expect(spies.characterChanges).toContain('huitailang');

    // 4. spawn_weapon
    ctx.events.emit('sandbox:command', {
      type: 'spawn_weapon',
      weaponId: 'radish_rpg',
      rarity: 'legendary',
    });
    expect(spies.givenWeapons.some((w) => w.weaponId === 'radish_rpg')).toBe(true);
    expect(spies.worldLootSpawns.some((w) => w.weaponId === 'radish_rpg')).toBe(true);

    // 5. spawn_vehicle
    ctx.events.emit('sandbox:command', {
      type: 'spawn_vehicle',
      kind: 'wolf_steam_car',
    });
    expect(spies.spawnedVehicles.some((v) => v.kind === 'wolf_steam_car')).toBe(true);

    // 6. clear_bots + spawn_bot
    ctx.events.emit('sandbox:command', { type: 'clear_bots' });
    expect(ctx.services.ai?.getBotCount()).toBe(0);

    ctx.events.emit('sandbox:command', {
      type: 'spawn_bot',
      characterId: 'hongtailang',
      faction: 'wolf',
      count: 3,
    });
    expect(ctx.services.ai?.getBotCount()).toBe(3);

    // 7. spawn_prefab
    ctx.events.emit('sandbox:command', {
      type: 'spawn_prefab',
      prefabId: 'mini_fort',
    });
    expect(spies.spawnedPrefabs.some((p) => p.prefabId === 'mini_fort')).toBe(true);

    // 8. export_builds & import_builds
    ctx.events.emit('sandbox:command', { type: 'export_builds' });
    const exported = director.getLastExportedBlueprintJson();
    expect(exported).toContain('wall');

    const customJson = '[{"kind":"ramp","material":"metal"}]';
    ctx.events.emit('sandbox:command', { type: 'import_builds', json: customJson });
    expect(spies.importedBlueprints.some((b) => b.json === customJson)).toBe(true);

    // Invalid JSON should emit danger toast and not crash
    const dangerToasts: string[] = [];
    ctx.events.on('hud:toast', (t) => {
      if (t.tone === 'danger') dangerToasts.push(t.text);
    });
    ctx.events.emit('sandbox:command', { type: 'import_builds', json: '{not-valid-json' });
    expect(dangerToasts.length).toBeGreaterThan(0);

    // Continuous sandbox enforcement: godMode keeps HP full & infiniteMaterials tops up to 999
    player.hp = 15;
    player.materials.wood = 20;
    director.update(ctx, 0.1);
    expect(player.hp).toBe(player.maxHp);
    expect(player.materials.wood).toBe(999);

    director.dispose();
  });
});
