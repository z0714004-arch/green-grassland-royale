import type {
  CharacterAnimState,
  CombatantState,
  GameModeId,
  IWorldContext,
  MatchPhase,
  MatchSnapshot,
  NetDeltaPacket,
  WeaponId,
} from '@contracts/index';

export const NET_PROTOCOL_MAGIC = 0x47475231; // "GGR1"
export const NET_PROTOCOL_VERSION = 1;

const MODE_TABLE: readonly GameModeId[] = ['battle_royale', 'tdm', 'sandbox'];
const PHASE_TABLE: readonly MatchPhase[] = [
  'menu',
  'airship_drop',
  'active',
  'victory',
  'defeat',
];
const ANIM_TABLE: readonly CharacterAnimState[] = [
  'idle',
  'walk',
  'run',
  'sprint',
  'jump',
  'fall',
  'glide',
  'crouch',
  'slide',
  'aim',
  'shoot',
  'reload',
  'harvest',
  'build',
  'emote',
  'knocked',
  'victory',
];
const WEAPON_TABLE: readonly WeaponId[] = [
  'harvest_pan',
  'grassland_ar',
  'wool_pump_shotgun',
  'breeze_smg',
  'bell_sniper',
  'radish_rpg',
  'wolf_minigun',
  'bubble_freeze_gun',
  'wind_shock_grenade',
  'gravity_bomb',
  'grapple_launcher',
  'grass_medkit',
  'clover_shield_potion',
  'grass_cake',
];

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Builds a deterministic, sorted, quantized NetDeltaPacket from match state & combatants.
 */
export function createNetDeltaPacket(
  tick: number,
  match: MatchSnapshot,
  combatants: Iterable<CombatantState>,
  timestampMs = Date.now(),
): NetDeltaPacket {
  const sorted = [...combatants].sort((a, b) => a.id.localeCompare(b.id));
  return {
    tick,
    timestampMs,
    match: {
      mode: match.mode,
      phase: match.phase,
      elapsedSec: round2(match.elapsedSec),
      aliveCount: match.aliveCount,
      totalCombatants: match.totalCombatants,
      sheepScore: match.sheepScore,
      wolfScore: match.wolfScore,
      winnerLabel: match.winnerLabel,
      storm: {
        phase: match.storm.phase,
        currentCenter: {
          x: round2(match.storm.currentCenter.x),
          y: round2(match.storm.currentCenter.y),
          z: round2(match.storm.currentCenter.z),
        },
        currentRadius: round2(match.storm.currentRadius),
        nextCenter: {
          x: round2(match.storm.nextCenter.x),
          y: round2(match.storm.nextCenter.y),
          z: round2(match.storm.nextCenter.z),
        },
        nextRadius: round2(match.storm.nextRadius),
        shrinking: match.storm.shrinking,
        timeRemainingSec: round2(match.storm.timeRemainingSec),
        damagePerSec: match.storm.damagePerSec,
      },
    },
    combatants: sorted.map((c) => ({
      id: c.id,
      x: round2(c.position.x),
      y: round2(c.position.y),
      z: round2(c.position.z),
      yaw: round3(c.yaw),
      hp: Math.round(c.hp),
      shield: Math.round(c.shield),
      anim: c.animState,
      weapon: c.activeWeaponId,
    })),
  };
}

/**
 * Compact JSON wire serializer/decoder with validation.
 */
export function encodeNetDeltaJson(packet: NetDeltaPacket): string {
  return JSON.stringify(packet);
}

export function decodeNetDeltaJson(raw: string): NetDeltaPacket {
  const parsed = JSON.parse(raw) as Partial<NetDeltaPacket>;
  if (
    typeof parsed.tick !== 'number' ||
    typeof parsed.timestampMs !== 'number' ||
    !parsed.match ||
    !Array.isArray(parsed.combatants)
  ) {
    throw new Error('Invalid NetDeltaPacket JSON payload');
  }
  return parsed as NetDeltaPacket;
}

/**
 * Compact binary serializer (magic GGR1 + version + packed floats/enums)
 * that round-trips NetDeltaPacket with zero data loss.
 */
export function encodeNetDeltaBinary(packet: NetDeltaPacket): Uint8Array {
  const winnerBytes = packet.match.winnerLabel
    ? textEncoder.encode(packet.match.winnerLabel)
    : new Uint8Array(0);
  const idByteArrays = packet.combatants.map((c) => textEncoder.encode(c.id));

  let combatantBytes = 0;
  for (const idBytes of idByteArrays) {
    // 2 (idLen) + idBytes + 4*4 (x,y,z,yaw) + 2*2 (hp,shield) + 1 (anim) + 1 (weapon)
    combatantBytes += 2 + idBytes.length + 16 + 4 + 2;
  }

  // Header (6) + tick/ts (12) + match core (24) + storm (42) + winnerLen (2) + winner + count (2) + combatants
  const totalBytes = 6 + 12 + 24 + 42 + 2 + winnerBytes.length + 2 + combatantBytes;
  const buf = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);
  let offset = 0;

  // Header
  view.setUint32(offset, NET_PROTOCOL_MAGIC, false);
  offset += 4;
  view.setUint8(offset++, NET_PROTOCOL_VERSION);
  view.setUint8(offset++, 0); // reserved flags

  // Tick & timestamp
  view.setUint32(offset, packet.tick >>> 0, false);
  offset += 4;
  view.setFloat64(offset, packet.timestampMs, false);
  offset += 8;

  // Match header
  const modeIdx = Math.max(0, MODE_TABLE.indexOf(packet.match.mode));
  const phaseIdx = Math.max(0, PHASE_TABLE.indexOf(packet.match.phase));
  view.setUint8(offset++, modeIdx);
  view.setUint8(offset++, phaseIdx);
  view.setUint16(offset, packet.match.aliveCount, false);
  offset += 2;
  view.setUint16(offset, packet.match.totalCombatants, false);
  offset += 2;
  view.setUint16(offset, packet.match.sheepScore, false);
  offset += 2;
  view.setUint16(offset, packet.match.wolfScore, false);
  offset += 2;
  view.setFloat64(offset, packet.match.elapsedSec, false);
  offset += 8;
  // 6 bytes padding for alignment clarity -> actually write storm directly (adjust calc if needed)
  view.setUint16(offset, 0, false);
  offset += 2;
  view.setUint32(offset, 0, false);
  offset += 4;

  // Storm (42 bytes: 1 phase + 1 shrinking + 10*4 floats)
  const s = packet.match.storm;
  view.setUint8(offset++, s.phase);
  view.setUint8(offset++, s.shrinking ? 1 : 0);
  view.setFloat32(offset, s.currentCenter.x, false);
  offset += 4;
  view.setFloat32(offset, s.currentCenter.y, false);
  offset += 4;
  view.setFloat32(offset, s.currentCenter.z, false);
  offset += 4;
  view.setFloat32(offset, s.currentRadius, false);
  offset += 4;
  view.setFloat32(offset, s.nextCenter.x, false);
  offset += 4;
  view.setFloat32(offset, s.nextCenter.y, false);
  offset += 4;
  view.setFloat32(offset, s.nextCenter.z, false);
  offset += 4;
  view.setFloat32(offset, s.nextRadius, false);
  offset += 4;
  view.setFloat32(offset, s.timeRemainingSec, false);
  offset += 4;
  view.setFloat32(offset, s.damagePerSec, false);
  offset += 4;

  // Optional winnerLabel
  view.setUint16(offset, winnerBytes.length, false);
  offset += 2;
  if (winnerBytes.length > 0) {
    out.set(winnerBytes, offset);
    offset += winnerBytes.length;
  }

  // Combatants
  view.setUint16(offset, packet.combatants.length, false);
  offset += 2;
  for (let i = 0; i < packet.combatants.length; i++) {
    const c = packet.combatants[i]!;
    const idBytes = idByteArrays[i]!;
    view.setUint16(offset, idBytes.length, false);
    offset += 2;
    out.set(idBytes, offset);
    offset += idBytes.length;

    view.setFloat32(offset, c.x, false);
    offset += 4;
    view.setFloat32(offset, c.y, false);
    offset += 4;
    view.setFloat32(offset, c.z, false);
    offset += 4;
    view.setFloat32(offset, c.yaw, false);
    offset += 4;
    view.setInt16(offset, Math.round(c.hp), false);
    offset += 2;
    view.setInt16(offset, Math.round(c.shield), false);
    offset += 2;
    view.setUint8(offset++, Math.max(0, ANIM_TABLE.indexOf(c.anim)));
    view.setUint8(offset++, Math.max(0, WEAPON_TABLE.indexOf(c.weapon)));
  }

  return out;
}

export function decodeNetDeltaBinary(bytes: Uint8Array): NetDeltaPacket {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;

  const magic = view.getUint32(offset, false);
  offset += 4;
  if (magic !== NET_PROTOCOL_MAGIC) {
    throw new Error(`Invalid net packet magic: 0x${magic.toString(16)}`);
  }
  const version = view.getUint8(offset++);
  if (version !== NET_PROTOCOL_VERSION) {
    throw new Error(`Unsupported net protocol version: ${version}`);
  }
  offset++; // flags

  const tick = view.getUint32(offset, false);
  offset += 4;
  const timestampMs = view.getFloat64(offset, false);
  offset += 8;

  const mode = MODE_TABLE[view.getUint8(offset++)] ?? 'sandbox';
  const phase = PHASE_TABLE[view.getUint8(offset++)] ?? 'active';
  const aliveCount = view.getUint16(offset, false);
  offset += 2;
  const totalCombatants = view.getUint16(offset, false);
  offset += 2;
  const sheepScore = view.getUint16(offset, false);
  offset += 2;
  const wolfScore = view.getUint16(offset, false);
  offset += 2;
  const elapsedSec = view.getFloat64(offset, false);
  offset += 8;
  offset += 6; // reserved

  const stormPhase = view.getUint8(offset++);
  const shrinking = view.getUint8(offset++) === 1;
  const cx = round2(view.getFloat32(offset, false));
  offset += 4;
  const cy = round2(view.getFloat32(offset, false));
  offset += 4;
  const cz = round2(view.getFloat32(offset, false));
  offset += 4;
  const currentRadius = round2(view.getFloat32(offset, false));
  offset += 4;
  const nx = round2(view.getFloat32(offset, false));
  offset += 4;
  const ny = round2(view.getFloat32(offset, false));
  offset += 4;
  const nz = round2(view.getFloat32(offset, false));
  offset += 4;
  const nextRadius = round2(view.getFloat32(offset, false));
  offset += 4;
  const timeRemainingSec = round2(view.getFloat32(offset, false));
  offset += 4;
  const damagePerSec = round2(view.getFloat32(offset, false));
  offset += 4;

  const winnerLen = view.getUint16(offset, false);
  offset += 2;
  let winnerLabel: string | undefined;
  if (winnerLen > 0) {
    winnerLabel = textDecoder.decode(bytes.subarray(offset, offset + winnerLen));
    offset += winnerLen;
  }

  const count = view.getUint16(offset, false);
  offset += 2;
  const combatants: NetDeltaPacket['combatants'] = [];
  for (let i = 0; i < count; i++) {
    const idLen = view.getUint16(offset, false);
    offset += 2;
    const id = textDecoder.decode(bytes.subarray(offset, offset + idLen));
    offset += idLen;

    const x = round2(view.getFloat32(offset, false));
    offset += 4;
    const y = round2(view.getFloat32(offset, false));
    offset += 4;
    const z = round2(view.getFloat32(offset, false));
    offset += 4;
    const yaw = round3(view.getFloat32(offset, false));
    offset += 4;
    const hp = view.getInt16(offset, false);
    offset += 2;
    const shield = view.getInt16(offset, false);
    offset += 2;
    const anim = ANIM_TABLE[view.getUint8(offset++)] ?? 'idle';
    const weapon = WEAPON_TABLE[view.getUint8(offset++)] ?? 'grassland_ar';

    combatants.push({ id, x, y, z, yaw, hp, shield, anim, weapon });
  }

  return {
    tick,
    timestampMs,
    match: {
      mode,
      phase,
      elapsedSec,
      aliveCount,
      totalCombatants,
      sheepScore,
      wolfScore,
      winnerLabel,
      storm: {
        phase: stormPhase,
        currentCenter: { x: cx, y: cy, z: cz },
        currentRadius,
        nextCenter: { x: nx, y: ny, z: nz },
        nextRadius,
        shrinking,
        timeRemainingSec,
        damagePerSec,
      },
    },
    combatants,
  };
}

/**
 * Delta compression between consecutive NetDeltaPackets.
 */
export interface NetCompressedDelta {
  readonly baseTick: number;
  readonly tick: number;
  readonly timestampMs: number;
  readonly match: MatchSnapshot;
  readonly changedCombatants: NetDeltaPacket['combatants'];
  readonly removedIds: string[];
}

export function computeDeltaPatch(
  prev: NetDeltaPacket,
  next: NetDeltaPacket,
): NetCompressedDelta {
  const prevMap = new Map(prev.combatants.map((c) => [c.id, c]));
  const nextIds = new Set<string>();
  const changedCombatants: NetDeltaPacket['combatants'] = [];

  for (const c of next.combatants) {
    nextIds.add(c.id);
    const old = prevMap.get(c.id);
    if (
      !old ||
      old.x !== c.x ||
      old.y !== c.y ||
      old.z !== c.z ||
      old.yaw !== c.yaw ||
      old.hp !== c.hp ||
      old.shield !== c.shield ||
      old.anim !== c.anim ||
      old.weapon !== c.weapon
    ) {
      changedCombatants.push({ ...c });
    }
  }

  const removedIds: string[] = [];
  for (const old of prev.combatants) {
    if (!nextIds.has(old.id)) {
      removedIds.push(old.id);
    }
  }

  return {
    baseTick: prev.tick,
    tick: next.tick,
    timestampMs: next.timestampMs,
    match: next.match,
    changedCombatants,
    removedIds,
  };
}

export function applyDeltaPatch(
  base: NetDeltaPacket,
  delta: NetCompressedDelta,
): NetDeltaPacket {
  const map = new Map(base.combatants.map((c) => [c.id, { ...c }]));
  for (const removed of delta.removedIds) {
    map.delete(removed);
  }
  for (const changed of delta.changedCombatants) {
    map.set(changed.id, { ...changed });
  }
  const combatants = [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
  return {
    tick: delta.tick,
    timestampMs: delta.timestampMs,
    match: delta.match,
    combatants,
  };
}

/**
 * Applies an incoming authoritative NetDeltaPacket to local world combatants.
 */
export function applyNetDelta(
  ctx: IWorldContext,
  packet: NetDeltaPacket,
  skipLocalPlayer = false,
): void {
  const localPlayerId = ctx.services.player?.getPlayerId();

  for (const entry of packet.combatants) {
    if (skipLocalPlayer && entry.id === localPlayerId) continue;

    const existing = ctx.combatants.get(entry.id);
    if (existing) {
      existing.position.x = entry.x;
      existing.position.y = entry.y;
      existing.position.z = entry.z;
      existing.yaw = entry.yaw;
      existing.hp = entry.hp;
      existing.shield = entry.shield;
      existing.alive = entry.hp > 0;
      existing.animState = entry.anim;
      existing.activeWeaponId = entry.weapon;
    } else {
      ctx.combatants.set(entry.id, {
        id: entry.id,
        name: entry.id,
        isPlayer: entry.id === localPlayerId,
        characterId: 'xiyangyang',
        faction: 'sheep',
        alive: entry.hp > 0,
        hp: entry.hp,
        maxHp: 100,
        shield: entry.shield,
        maxShield: 100,
        position: { x: entry.x, y: entry.y, z: entry.z },
        velocity: { x: 0, y: 0, z: 0 },
        yaw: entry.yaw,
        pitch: 0,
        animState: entry.anim,
        activeSlot: 0,
        activeWeaponId: entry.weapon,
        isAiming: false,
        isGliding: entry.anim === 'glide',
        isBuildingMode: entry.anim === 'build',
        inVehicleId: null,
        materials: { wood: 0, stone: 0, metal: 0 },
        kills: 0,
      });
    }
  }
}

/**
 * Client input command queue with sequence numbers for future online prediction/reconciliation.
 */
export interface NetInputCommand {
  readonly seq: number;
  readonly timestampMs: number;
  readonly dt: number;
  readonly moveX: number;
  readonly moveZ: number;
  readonly yaw: number;
  readonly pitch: number;
  /** Bitmask: 1=jump, 2=sprint, 4=fire, 8=aim, 16=build, 32=interact */
  readonly actions: number;
}

export class NetInputQueue {
  private nextSeq = 1;
  private readonly pending: NetInputCommand[] = [];
  private readonly maxSize: number;

  constructor(maxSize = 128) {
    this.maxSize = maxSize;
  }

  enqueue(input: Omit<NetInputCommand, 'seq'>): NetInputCommand {
    const cmd: NetInputCommand = { ...input, seq: this.nextSeq++ };
    this.pending.push(cmd);
    if (this.pending.length > this.maxSize) {
      this.pending.shift();
    }
    return cmd;
  }

  acknowledge(ackSeq: number): void {
    while (this.pending.length > 0 && this.pending[0]!.seq <= ackSeq) {
      this.pending.shift();
    }
  }

  getUnacked(): readonly NetInputCommand[] {
    return this.pending;
  }

  clear(): void {
    this.pending.length = 0;
  }
}

/**
 * Snapshot interpolation buffer for smooth remote combatant rendering.
 */
export class SnapshotInterpolationBuffer {
  private readonly snapshots: NetDeltaPacket[] = [];
  private readonly maxSnapshots: number;

  constructor(maxSnapshots = 32) {
    this.maxSnapshots = maxSnapshots;
  }

  push(packet: NetDeltaPacket): void {
    this.snapshots.push(packet);
    this.snapshots.sort((a, b) => a.timestampMs - b.timestampMs);
    if (this.snapshots.length > this.maxSnapshots) {
      this.snapshots.shift();
    }
  }

  sample(renderTimeMs: number): NetDeltaPacket | null {
    if (this.snapshots.length === 0) return null;
    if (this.snapshots.length === 1 || renderTimeMs <= this.snapshots[0]!.timestampMs) {
      return this.snapshots[0]!;
    }
    const last = this.snapshots[this.snapshots.length - 1]!;
    if (renderTimeMs >= last.timestampMs) {
      return last;
    }

    let before = this.snapshots[0]!;
    let after = last;
    for (let i = 0; i < this.snapshots.length - 1; i++) {
      const a = this.snapshots[i]!;
      const b = this.snapshots[i + 1]!;
      if (renderTimeMs >= a.timestampMs && renderTimeMs <= b.timestampMs) {
        before = a;
        after = b;
        break;
      }
    }

    const span = Math.max(1, after.timestampMs - before.timestampMs);
    const alpha = Math.max(0, Math.min(1, (renderTimeMs - before.timestampMs) / span));
    const beforeMap = new Map(before.combatants.map((c) => [c.id, c]));

    return {
      tick: after.tick,
      timestampMs: renderTimeMs,
      match: after.match,
      combatants: after.combatants.map((target) => {
        const prev = beforeMap.get(target.id);
        if (!prev) return { ...target };
        return {
          ...target,
          x: round2(prev.x + (target.x - prev.x) * alpha),
          y: round2(prev.y + (target.y - prev.y) * alpha),
          z: round2(prev.z + (target.z - prev.z) * alpha),
          yaw: round3(lerpAngle(prev.yaw, target.yaw, alpha)),
        };
      }),
    };
  }

  clear(): void {
    this.snapshots.length = 0;
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export type NetTransportState = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface INetTransport {
  connect(url: string): void;
  disconnect(): void;
  send(payload: Uint8Array | string): boolean;
  onMessage(handler: (payload: Uint8Array | string) => void): () => void;
  onStateChange(handler: (state: NetTransportState) => void): () => void;
  getState(): NetTransportState;
}

/**
 * Future-ready browser/Node WebSocket transport adapter cleanly decoupled from local play.
 */
export class WebSocketNetTransport implements INetTransport {
  private ws: WebSocket | null = null;
  private state: NetTransportState = 'disconnected';
  private readonly msgHandlers = new Set<(payload: Uint8Array | string) => void>();
  private readonly stateHandlers = new Set<(state: NetTransportState) => void>();

  connect(url: string): void {
    this.disconnect();
    if (typeof WebSocket === 'undefined') {
      this.setState('error');
      return;
    }
    this.setState('connecting');
    try {
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => this.setState('connected');
      ws.onclose = () => this.setState('disconnected');
      ws.onerror = () => this.setState('error');
      ws.onmessage = (ev: MessageEvent) => {
        const payload =
          ev.data instanceof ArrayBuffer
            ? new Uint8Array(ev.data)
            : typeof ev.data === 'string'
              ? ev.data
              : null;
        if (payload !== null) {
          for (const h of this.msgHandlers) h(payload);
        }
      };
      this.ws = ws;
    } catch {
      this.setState('error');
    }
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.setState('disconnected');
  }

  send(payload: Uint8Array | string): boolean {
    if (!this.ws || this.state !== 'connected') return false;
    try {
      this.ws.send(payload);
      return true;
    } catch {
      return false;
    }
  }

  onMessage(handler: (payload: Uint8Array | string) => void): () => void {
    this.msgHandlers.add(handler);
    return () => this.msgHandlers.delete(handler);
  }

  onStateChange(handler: (state: NetTransportState) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  getState(): NetTransportState {
    return this.state;
  }

  private setState(next: NetTransportState): void {
    if (this.state === next) return;
    this.state = next;
    for (const h of this.stateHandlers) h(next);
  }
}

/**
 * In-memory loopback transport for deterministic multiplayer protocol tests.
 */
export class LoopbackNetTransport implements INetTransport {
  private state: NetTransportState = 'disconnected';
  private peer: LoopbackNetTransport | null = null;
  private readonly msgHandlers = new Set<(payload: Uint8Array | string) => void>();
  private readonly stateHandlers = new Set<(state: NetTransportState) => void>();

  static createPair(): [LoopbackNetTransport, LoopbackNetTransport] {
    const a = new LoopbackNetTransport();
    const b = new LoopbackNetTransport();
    a.peer = b;
    b.peer = a;
    return [a, b];
  }

  connect(_url: string): void {
    this.setState('connected');
  }

  disconnect(): void {
    this.setState('disconnected');
  }

  send(payload: Uint8Array | string): boolean {
    if (this.state !== 'connected' || !this.peer || this.peer.state !== 'connected') {
      return false;
    }
    const copy = payload instanceof Uint8Array ? new Uint8Array(payload) : payload;
    for (const h of this.peer.msgHandlers) h(copy);
    return true;
  }

  onMessage(handler: (payload: Uint8Array | string) => void): () => void {
    this.msgHandlers.add(handler);
    return () => this.msgHandlers.delete(handler);
  }

  onStateChange(handler: (state: NetTransportState) => void): () => void {
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  getState(): NetTransportState {
    return this.state;
  }

  private setState(next: NetTransportState): void {
    if (this.state === next) return;
    this.state = next;
    for (const h of this.stateHandlers) h(next);
  }
}
