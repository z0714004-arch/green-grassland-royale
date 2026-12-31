import * as THREE from 'three';
import {
  CHARACTER_BY_ID,
  POI_BY_ID,
  sampleTerrainHeight,
  type CharacterId,
  type CombatantState,
  type GameModeId,
  type IModeService,
  type IWorldContext,
  type MatchPhase,
  type MatchSnapshot,
  type NetDeltaPacket,
  type SandboxSettings,
  type Vec3,
} from '@contracts/index';
import { AirshipBus, type AirshipState } from './airshipBus';
import {
  createNetDeltaPacket,
  encodeNetDeltaBinary,
  type INetTransport,
} from './netProtocol';
import { SandboxDirector } from './sandboxDirector';
import { StormSystem, type StormPhaseSpec } from './stormSystem';
import {
  SupplyDropManager,
  type SupplyDropInstance,
} from './supplyDrops';
import {
  TDM_TARGET_SCORE,
  TdmController,
  type CaptureBeaconState,
} from './tdmControl';

export interface ModeDirectorOptions {
  readonly seed?: number;
  readonly stormPhases?: readonly StormPhaseSpec[];
  readonly supplyDropIntervalSec?: number;
  readonly autoStartSandbox?: boolean;
}

const SNAPSHOT_EMIT_INTERVAL_SEC = 0.25;

/**
 * Central Game Mode Director for Window 09.
 * Orchestrates Battle Royale (Airship Bus + 5-Phase Storm + Parachute Supply Drops),
 * TDM (Sheep vs Wolf 3 Capture Beacons to 30 pts + 4s Respawn),
 * Creative Sandbox (All SandboxCommand variants + continuous rules),
 * and NetDeltaPacket serialization.
 */
export class ModeDirector implements IModeService {
  readonly rootGroup: THREE.Group;
  readonly airship: AirshipBus;
  readonly storm: StormSystem;
  readonly supplyDrops: SupplyDropManager;
  readonly tdm: TdmController;
  readonly sandbox: SandboxDirector;

  private ctx: IWorldContext | null = null;
  private readonly unsubscribers: Array<() => void> = [];
  private transport: INetTransport | null = null;

  private mode: GameModeId = 'sandbox';
  private phase: MatchPhase = 'menu';
  private elapsedSec = 0;
  private aliveCount = 1;
  private totalCombatants = 1;
  private winnerLabel: string | undefined = undefined;
  private matchHadOpponents = false;
  private snapshotEmitAcc = 0;
  private netTick = 0;

  constructor(options: ModeDirectorOptions = {}) {
    const seed = options.seed ?? 20260909;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'w09-modes-rules-root';

    this.airship = new AirshipBus(seed + 1);
    this.storm = new StormSystem(seed + 2, options.stormPhases);
    this.supplyDrops = new SupplyDropManager(
      seed + 3,
      options.supplyDropIntervalSec,
    );
    this.tdm = new TdmController();
    this.sandbox = new SandboxDirector();

    this.rootGroup.add(
      this.airship.group,
      this.storm.group,
      this.supplyDrops.group,
      this.tdm.group,
    );
  }

  init(ctx: IWorldContext, autoStartSandbox = true): void {
    this.ctx = ctx;
    ctx.scene.add(this.rootGroup);
    ctx.services.modes = this;

    this.unsubscribers.push(
      ctx.events.on('sandbox:command', (cmd) => {
        this.sandbox.handleCommand(ctx, cmd);
        this.emitSnapshot(ctx);
      }),
    );

    this.unsubscribers.push(
      ctx.events.on('combat:eliminated', (ev) => {
        if (this.mode === 'tdm' && this.phase === 'active') {
          this.tdm.onCombatantEliminated(ctx, ev.victimId, ev.killerId);
          this.checkTdmEnd(ctx);
          this.emitSnapshot(ctx);
        } else if (
          this.mode === 'battle_royale' &&
          (this.phase === 'active' || this.phase === 'airship_drop')
        ) {
          this.syncCombatantCounts(ctx);
          this.checkBattleRoyaleEnd(ctx);
          this.emitSnapshot(ctx);
        }
      }),
    );

    this.unsubscribers.push(
      ctx.events.on('combat:damage', (ev) => {
        if (this.mode === 'tdm' && this.phase === 'active') {
          this.tdm.onCombatDamage(ctx, ev.targetId, ev.amount);
        }
        const target = ctx.combatants.get(ev.targetId);
        if (target?.isPlayer && ctx.sandboxSettings.godMode) {
          target.alive = true;
          target.hp = target.maxHp;
        }
      }),
    );

    if (autoStartSandbox) {
      this.startMode('sandbox', 'xiyangyang');
    } else {
      this.phase = 'menu';
      this.syncCombatantCounts(ctx);
      this.emitSnapshot(ctx);
    }
  }

  attachTransport(transport: INetTransport | null): void {
    this.transport = transport;
  }

  setMenuPhase(): void {
    this.phase = 'menu';
    this.airship.stop();
    this.storm.setVisible(false);
    this.supplyDrops.reset();
    this.tdm.setVisible(false);
    if (this.ctx) {
      this.emitSnapshot(this.ctx);
    }
  }

  startMode(mode: GameModeId, playerCharacter: CharacterId): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.mode = mode;
    this.elapsedSec = 0;
    this.winnerLabel = undefined;
    this.snapshotEmitAcc = 0;
    this.matchHadOpponents = false;

    // Reset all subsystem states
    this.airship.stop();
    this.supplyDrops.reset();
    this.sandbox.reset();

    // Configure player character & reset vitals
    ctx.services.player?.setCharacter(playerCharacter);
    const player = this.getLocalPlayer(ctx);
    const charDesc = CHARACTER_BY_ID[playerCharacter];
    if (player) {
      player.characterId = playerCharacter;
      if (charDesc) {
        player.faction = charDesc.faction;
        player.name = `${charDesc.nameZh} (玩家)`;
      }
      player.alive = true;
      player.hp = player.maxHp;
      player.shield = mode === 'sandbox' ? player.maxShield : 50;
      player.kills = 0;
      player.eliminatedBy = undefined;
      player.animState = 'idle';
      player.isGliding = false;
      player.velocity.x = 0;
      player.velocity.y = 0;
      player.velocity.z = 0;
      if (mode === 'sandbox') {
        player.materials.wood = 999;
        player.materials.stone = 999;
        player.materials.metal = 999;
      } else {
        player.materials.wood = 200;
        player.materials.stone = 150;
        player.materials.metal = 100;
      }
    }

    // Apply default mode rules to sandboxSettings
    ctx.sandboxSettings.infiniteMaterials = mode === 'sandbox';
    ctx.sandboxSettings.infiniteAmmo = mode === 'sandbox';
    ctx.sandboxSettings.godMode = false;
    ctx.sandboxSettings.gravityScale = 1.0;
    ctx.sandboxSettings.botAutoRespawn = mode !== 'battle_royale';

    // Spawn bots appropriate for each mode
    const botCount = mode === 'battle_royale' ? 16 : mode === 'tdm' ? 12 : 6;
    ctx.services.ai?.spawnBotsForMatch(mode, botCount);

    if (mode === 'battle_royale') {
      this.phase = 'airship_drop';
      this.tdm.reset(false);
      this.storm.reset(undefined, true);
      this.airship.startFlight(ctx);
      ctx.events.emit('hud:toast', {
        text: '慢羊羊天空飞艇已起飞！按 [Space] 随时跳伞降落青青草原！',
        tone: 'info',
      });
    } else if (mode === 'tdm') {
      this.phase = 'active';
      this.storm.reset(undefined, false);
      this.tdm.reset(true);
      const faction = player?.faction === 'wolf' ? 'wolf' : 'sheep';
      const spawnPos = this.tdm.getSpawnPointForFaction(faction, 0);
      this.teleportPlayer(ctx, player, spawnPos);
      ctx.events.emit('hud:toast', {
        text: `羊狼大作战开始！率先获得 ${TDM_TARGET_SCORE} 分（击杀+占领3座信标）获胜！`,
        tone: 'info',
      });
    } else {
      this.phase = 'active';
      this.storm.reset(undefined, false);
      this.tdm.reset(false);
      const spawnPoi = POI_BY_ID.goat_village.center;
      const spawnPos: Vec3 = {
        x: spawnPoi.x,
        y: sampleTerrainHeight(spawnPoi.x, spawnPoi.z) + 0.5,
        z: spawnPoi.z + 12,
      };
      this.teleportPlayer(ctx, player, spawnPos);
      ctx.events.emit('hud:toast', {
        text: '无限自由沙盒已开启！无限材料与弹药，按 [B] 打开创造工具箱！',
        tone: 'success',
      });
    }

    this.syncCombatantCounts(ctx);
    ctx.events.emit('match:start', { mode, playerCharacter });
    ctx.events.emit('storm:updated', this.storm.getState());
    this.emitSnapshot(ctx);
  }

  ejectFromAirship(): boolean {
    if (!this.ctx || this.mode !== 'battle_royale' || this.phase !== 'airship_drop') {
      return false;
    }
    const ejected = this.airship.ejectPlayer(this.ctx);
    if (ejected) {
      this.phase = 'active';
      this.emitSnapshot(this.ctx);
    }
    return ejected;
  }

  triggerSupplyDrop(explicitTarget?: Vec3): SupplyDropInstance | null {
    if (!this.ctx) return null;
    return this.supplyDrops.spawnSupplyDrop(
      this.ctx,
      this.storm.getState(),
      explicitTarget,
    );
  }

  update(ctx: IWorldContext, dt: number): void {
    if (this.phase === 'menu') return;

    this.elapsedSec += dt;
    this.syncCombatantCounts(ctx);

    // Sandbox continuous rules (godMode/infiniteMaterials/botAutoRespawn)
    this.sandbox.update(ctx, dt, this.mode === 'sandbox');

    if (this.mode === 'battle_royale') {
      if (this.phase === 'airship_drop' || this.phase === 'active') {
        const { ejectedThisFrame } = this.airship.update(ctx, dt);
        if (ejectedThisFrame && this.phase === 'airship_drop') {
          this.phase = 'active';
          this.emitSnapshot(ctx);
        }
      }

      if (this.phase === 'active') {
        this.storm.update(ctx, dt, true);
        this.supplyDrops.update(ctx, dt, true, this.storm.getState());
        this.syncCombatantCounts(ctx);
        this.checkBattleRoyaleEnd(ctx);
      }
    } else if (this.mode === 'tdm' && this.phase === 'active') {
      this.tdm.update(ctx, dt, true);
      this.checkTdmEnd(ctx);
    }

    // Periodic snapshot broadcast (4 Hz) + optional network transport push
    this.snapshotEmitAcc += dt;
    if (this.snapshotEmitAcc >= SNAPSHOT_EMIT_INTERVAL_SEC) {
      this.snapshotEmitAcc = 0;
      this.emitSnapshot(ctx);
      if (this.transport && this.transport.getState() === 'connected') {
        const packet = this.serializeNetDelta();
        this.transport.send(encodeNetDeltaBinary(packet));
      }
    }
  }

  getSnapshot(): MatchSnapshot {
    const scores = this.tdm.getScores();
    return {
      mode: this.mode,
      phase: this.phase,
      elapsedSec: this.elapsedSec,
      aliveCount: this.aliveCount,
      totalCombatants: this.totalCombatants,
      sheepScore: scores.sheepScore,
      wolfScore: scores.wolfScore,
      storm: this.storm.getState(),
      winnerLabel: this.winnerLabel,
    };
  }

  getSandboxSettings(): SandboxSettings {
    if (!this.ctx) {
      return {
        infiniteMaterials: false,
        infiniteAmmo: false,
        godMode: false,
        gravityScale: 1,
        timeOfDayHours: 10.5,
        botAutoRespawn: true,
      };
    }
    return this.ctx.sandboxSettings;
  }

  serializeNetDelta(): NetDeltaPacket {
    const combatants = this.ctx ? this.ctx.combatants.values() : [];
    return createNetDeltaPacket(
      this.netTick++,
      this.getSnapshot(),
      combatants,
      Date.now(),
    );
  }

  getAirshipState(): AirshipState {
    return this.airship.getState();
  }

  getTdmBeaconStates(): CaptureBeaconState[] {
    return this.tdm.getBeaconStates();
  }

  getSupplyDrops(): readonly SupplyDropInstance[] {
    return this.supplyDrops.getDrops();
  }

  getLastExportedBlueprintJson(): string {
    return this.sandbox.getLastExportedBlueprintJson();
  }

  private syncCombatantCounts(ctx: IWorldContext): void {
    let alive = 0;
    let nonPlayers = 0;
    for (const c of ctx.combatants.values()) {
      if (c.alive) alive++;
      if (!c.isPlayer) nonPlayers++;
    }
    this.aliveCount = alive;
    this.totalCombatants = ctx.combatants.size;
    if (nonPlayers > 0) {
      this.matchHadOpponents = true;
    }
  }

  private checkBattleRoyaleEnd(ctx: IWorldContext): void {
    if (this.phase !== 'active') return;
    const player = this.getLocalPlayer(ctx);
    if (!player) return;

    if (!player.alive) {
      let winnerName = '青青草原对手';
      if (player.eliminatedBy === 'storm') {
        winnerName = '青青风暴圈';
      } else if (player.eliminatedBy) {
        winnerName = ctx.combatants.get(player.eliminatedBy)?.name ?? player.eliminatedBy;
      } else {
        for (const c of ctx.combatants.values()) {
          if (c.alive && !c.isPlayer) {
            winnerName = c.name;
            break;
          }
        }
      }
      this.resolveMatchEnd(ctx, false, winnerName, player.kills);
      return;
    }

    if (this.matchHadOpponents && this.aliveCount === 1) {
      player.animState = 'victory';
      this.resolveMatchEnd(ctx, true, player.name, player.kills);
    }
  }

  private checkTdmEnd(ctx: IWorldContext): void {
    if (this.phase !== 'active') return;
    const winnerFaction = this.tdm.getWinnerFaction();
    if (!winnerFaction) return;

    const player = this.getLocalPlayer(ctx);
    const victory = player ? player.faction === winnerFaction : winnerFaction === 'sheep';
    const winnerLabel =
      winnerFaction === 'sheep'
        ? '羊族 (Goat Village)'
        : '狼族 (Wolf Castle)';
    if (victory && player) {
      player.animState = 'victory';
    }
    this.resolveMatchEnd(ctx, victory, winnerLabel, player?.kills ?? 0);
  }

  private resolveMatchEnd(
    ctx: IWorldContext,
    victory: boolean,
    winnerLabel: string,
    kills: number,
  ): void {
    this.phase = victory ? 'victory' : 'defeat';
    this.winnerLabel = winnerLabel;

    ctx.events.emit('match:end', { victory, winnerLabel, kills });
    if (victory) {
      ctx.events.emit('audio:play', { id: 'victory_fanfare', volume: 0.9 });
      ctx.events.emit('hud:toast', {
        text: `胜利！Victory Royale — 胜者：${winnerLabel}（淘汰 ${kills}）！`,
        tone: 'success',
      });
    } else {
      ctx.events.emit('hud:toast', {
        text: `对局结束！胜者：${winnerLabel}（本局淘汰 ${kills}）`,
        tone: 'danger',
      });
    }
    this.emitSnapshot(ctx);
  }

  private emitSnapshot(ctx: IWorldContext): void {
    ctx.events.emit('match:snapshot', this.getSnapshot());
  }

  private getLocalPlayer(ctx: IWorldContext): CombatantState | undefined {
    const pid = ctx.services.player?.getPlayerId();
    if (pid) {
      const found = ctx.combatants.get(pid);
      if (found) return found;
    }
    for (const c of ctx.combatants.values()) {
      if (c.isPlayer) return c;
    }
    return undefined;
  }

  private teleportPlayer(
    ctx: IWorldContext,
    player: CombatantState | undefined,
    pos: Vec3,
  ): void {
    ctx.services.player?.teleport(pos);
    if (player) {
      player.position.x = pos.x;
      player.position.y = pos.y;
      player.position.z = pos.z;
      player.velocity.x = 0;
      player.velocity.y = 0;
      player.velocity.z = 0;
    }
  }

  dispose(): void {
    for (const off of this.unsubscribers) off();
    this.unsubscribers.length = 0;
    this.transport?.disconnect();
    this.transport = null;
    this.airship.dispose();
    this.storm.dispose();
    this.supplyDrops.dispose();
    this.tdm.dispose();
    if (this.ctx) {
      this.ctx.scene.remove(this.rootGroup);
      this.ctx = null;
    }
  }
}
