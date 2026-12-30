import { describe, expect, it } from 'vitest';
import {
  CHARACTER_ROSTER,
  POI_BY_ID,
  POI_ZONES,
  sampleBiome,
  sampleTerrainHeight,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';

describe('Frozen Contracts & Core Engine', () => {
  it('guarantees non-overlapping POI reservedBounds across Goat Village, Wolf Castle, and landmarks', () => {
    for (let i = 0; i < POI_ZONES.length; i++) {
      for (let j = i + 1; j < POI_ZONES.length; j++) {
        const a = POI_ZONES[i]!.reservedBounds;
        const b = POI_ZONES[j]!.reservedBounds;
        const overlapsX = a.minX < b.maxX && a.maxX > b.minX;
        const overlapsZ = a.minZ < b.maxZ && a.maxZ > b.minZ;
        expect(
          overlapsX && overlapsZ,
          `POI ${POI_ZONES[i]!.id} overlaps ${POI_ZONES[j]!.id}`,
        ).toBe(false);
      }
    }
  });

  it('flattens Goat Village and Wolf Castle plateaus to exact deterministic elevations', () => {
    const gv = POI_BY_ID.goat_village;
    expect(sampleTerrainHeight(gv.center.x, gv.center.z)).toBeCloseTo(gv.targetElevation, 5);
    expect(sampleBiome(gv.center.x, gv.center.z)).toBe('village_plateau');

    const wc = POI_BY_ID.wolf_castle;
    expect(sampleTerrainHeight(wc.center.x, wc.center.z)).toBeCloseTo(wc.targetElevation, 5);
    expect(sampleBiome(wc.center.x, wc.center.z)).toBe('wolf_crag');
  });

  it('contains all 9 iconic Sheep & Wolf characters', () => {
    expect(CHARACTER_ROSTER.length).toBe(9);
  });

  it('CollisionRegistry supports AABB query, raycast, and destructible damage', () => {
    const reg = new CollisionRegistry();
    reg.register({
      id: 'wall-1',
      tag: 'building_player',
      destructible: true,
      hp: 100,
      maxHp: 100,
      material: 'wood',
      ownerWindow: 'w06',
      aabb: { minX: -2, maxX: 2, minY: 0, maxY: 3.6, minZ: 4, maxZ: 4.5 },
    });

    const hit = reg.raycast({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }, 20);
    expect(hit).not.toBeNull();
    expect(hit?.collider.id).toBe('wall-1');
    expect(hit?.distance).toBeCloseTo(4, 3);

    const dmg = reg.damageCollider('wall-1', 120);
    expect(dmg.destroyed).toBe(true);
    expect(reg.get('wall-1')).toBeUndefined();
  });

  it('EventBus delivers typed events and isolates listener errors', () => {
    const bus = new EventBus();
    let count = 0;
    bus.on('hud:toast', () => {
      throw new Error('simulated listener error');
    });
    bus.on('hud:toast', (p) => {
      if (p.text === 'ok') count++;
    });
    bus.emit('hud:toast', { text: 'ok' });
    expect(count).toBe(1);
  });
});
