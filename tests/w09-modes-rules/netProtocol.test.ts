import { describe, expect, it } from 'vitest';
import type { NetDeltaPacket } from '@contracts/index';
import {
  LoopbackNetTransport,
  ModeDirector,
  NetInputQueue,
  SnapshotInterpolationBuffer,
  applyDeltaPatch,
  applyNetDelta,
  computeDeltaPatch,
  createNetDeltaPacket,
  decodeNetDeltaBinary,
  decodeNetDeltaJson,
  encodeNetDeltaBinary,
  encodeNetDeltaJson,
} from '@modules/w09-modes-rules/index';
import { createCombatant, createMockWorldContext } from './testUtils';

describe('W09 Net Protocol: Snapshot/Delta Codec, Input Queue, Interpolation & Transport', () => {
  const samplePacket: NetDeltaPacket = {
    tick: 42,
    timestampMs: 1735689600123,
    match: {
      mode: 'battle_royale',
      phase: 'active',
      elapsedSec: 128.45,
      aliveCount: 7,
      totalCombatants: 17,
      sheepScore: 14,
      wolfScore: 9,
      winnerLabel: '喜羊羊 (玩家)',
      storm: {
        phase: 3,
        currentCenter: { x: -42.5, y: 0, z: 31.25 },
        currentRadius: 148.75,
        nextCenter: { x: -18.2, y: 0, z: 12.6 },
        nextRadius: 85,
        shrinking: true,
        timeRemainingSec: 14.3,
        damagePerSec: 5,
      },
    },
    combatants: [
      {
        id: 'bot-2',
        x: 112.34,
        y: 22.1,
        z: 165.89,
        yaw: -1.571,
        hp: 76,
        shield: 25,
        anim: 'shoot',
        weapon: 'radish_rpg',
      },
      {
        id: 'player-local',
        x: -170.55,
        y: 8.0,
        z: -110.25,
        yaw: 0.785,
        hp: 100,
        shield: 80,
        anim: 'sprint',
        weapon: 'wool_pump_shotgun',
      },
    ],
  };

  it('round-trips NetDeltaPacket via JSON and Binary GGR1 with zero data loss', () => {
    const json = encodeNetDeltaJson(samplePacket);
    const fromJson = decodeNetDeltaJson(json);
    expect(fromJson).toEqual(samplePacket);

    const binary = encodeNetDeltaBinary(samplePacket);
    expect(binary.byteLength).toBeLessThan(json.length);
    const fromBin = decodeNetDeltaBinary(binary);
    expect(fromBin).toEqual(samplePacket);

    // Invalid binary magic throws cleanly
    const corrupt = new Uint8Array(binary);
    corrupt[0] = 0xff;
    expect(() => decodeNetDeltaBinary(corrupt)).toThrow(/Invalid net packet magic/);
  });

  it('computes and applies delta patches accurately (changed + removed combatants)', () => {
    const nextPacket: NetDeltaPacket = {
      ...samplePacket,
      tick: 43,
      timestampMs: samplePacket.timestampMs + 50,
      combatants: [
        // player-local moved; bot-2 removed; bot-9 added
        {
          ...samplePacket.combatants[1]!,
          x: -168.12,
          hp: 92,
        },
        {
          id: 'bot-9',
          x: 12.5,
          y: 4.0,
          z: -8.25,
          yaw: 2.1,
          hp: 100,
          shield: 50,
          anim: 'run',
          weapon: 'bell_sniper',
        },
      ],
    };

    const patch = computeDeltaPatch(samplePacket, nextPacket);
    expect(patch.removedIds).toEqual(['bot-2']);
    expect(patch.changedCombatants.map((c) => c.id)).toEqual(['player-local', 'bot-9']);

    const reconstructed = applyDeltaPatch(samplePacket, patch);
    // Order normalized alphabetically by id
    expect(reconstructed.tick).toBe(43);
    expect(reconstructed.combatants).toEqual(
      [...nextPacket.combatants].sort((a, b) => a.id.localeCompare(b.id)),
    );
  });

  it('applies incoming NetDeltaPacket to WorldContext combatants and respects skipLocalPlayer', () => {
    const { ctx, player } = createMockWorldContext();
    player.position = { x: 1, y: 2, z: 3 };

    applyNetDelta(ctx, samplePacket, true);
    // Local player preserved when skipLocalPlayer=true
    expect(player.position.x).toBe(1);
    // Remote combatant created accurately
    const remote = ctx.combatants.get('bot-2');
    expect(remote).toBeDefined();
    expect(remote?.hp).toBe(76);
    expect(remote?.activeWeaponId).toBe('radish_rpg');
    expect(remote?.animState).toBe('shoot');

    // Now apply with skipLocalPlayer=false
    applyNetDelta(ctx, samplePacket, false);
    expect(player.position.x).toBe(-170.55);
    expect(player.activeWeaponId).toBe('wool_pump_shotgun');
  });

  it('buffers & reconciles input commands and interpolates snapshots smoothly', () => {
    const queue = new NetInputQueue(64);
    const c1 = queue.enqueue({ timestampMs: 100, dt: 0.016, moveX: 1, moveZ: 0, yaw: 0, pitch: 0, actions: 1 });
    const c2 = queue.enqueue({ timestampMs: 116, dt: 0.016, moveX: 1, moveZ: 0, yaw: 0.1, pitch: 0, actions: 0 });
    const c3 = queue.enqueue({ timestampMs: 132, dt: 0.016, moveX: 0, moveZ: 1, yaw: 0.2, pitch: 0, actions: 4 });
    expect(c1.seq).toBe(1);
    expect(c3.seq).toBe(3);

    queue.acknowledge(c2.seq);
    expect(queue.getUnacked().map((c) => c.seq)).toEqual([3]);

    const interp = new SnapshotInterpolationBuffer(8);
    const t0 = createNetDeltaPacket(
      1,
      samplePacket.match,
      [createCombatant('p1', { position: { x: 0, y: 10, z: 0 }, yaw: 0 })],
      1000,
    );
    const t1 = createNetDeltaPacket(
      2,
      samplePacket.match,
      [createCombatant('p1', { position: { x: 10, y: 20, z: -10 }, yaw: 1.0 })],
      1100,
    );
    interp.push(t0);
    interp.push(t1);

    const mid = interp.sample(1050);
    expect(mid).not.toBeNull();
    expect(mid?.combatants[0]?.x).toBeCloseTo(5, 2);
    expect(mid?.combatants[0]?.y).toBeCloseTo(15, 2);
    expect(mid?.combatants[0]?.z).toBeCloseTo(-5, 2);
    expect(mid?.combatants[0]?.yaw).toBeCloseTo(0.5, 2);
  });

  it('streams binary packets over LoopbackNetTransport attached to ModeDirector', () => {
    const { ctx } = createMockWorldContext();
    const director = new ModeDirector({ seed: 101 });
    director.init(ctx, true);

    const [clientTx, serverRx] = LoopbackNetTransport.createPair();
    clientTx.connect('wss://loopback.local');
    serverRx.connect('wss://loopback.local');

    const received: NetDeltaPacket[] = [];
    serverRx.onMessage((payload) => {
      if (payload instanceof Uint8Array) {
        received.push(decodeNetDeltaBinary(payload));
      }
    });

    director.attachTransport(clientTx);
    director.update(ctx, 0.3);

    expect(received.length).toBe(1);
    expect(received[0]?.match.mode).toBe('sandbox');
    expect(received[0]?.combatants.some((c) => c.id === 'player-local')).toBe(true);

    director.dispose();
  });
});
