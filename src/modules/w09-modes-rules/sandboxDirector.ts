import {
  CHARACTER_BY_ID,
  GOAT_VILLAGE_SITES,
  POI_BY_ID,
  WOLF_CASTLE_SITES,
  sampleTerrainHeight,
  type CombatantState,
  type IWorldContext,
  type POIId,
  type SandboxCommand,
  type Vec3,
} from '@contracts/index';

export const MIN_GRAVITY_SCALE = 0.2;
export const MAX_GRAVITY_SCALE = 2.0;
const SANDBOX_BOT_RESPAWN_DELAY_SEC = 3.5;

const PREFAB_LABEL_ZH: Record<'tower_1x1' | 'ramp_rush' | 'mini_fort', string> = {
  tower_1x1: '1×1 堡垒塔',
  ramp_rush: '斜坡推进阵',
  mini_fort: '迷你青青城堡',
};

/**
 * 无限自由沙盒 (Creative Sandbox Director)
 * Executes ALL SandboxCommand variants cleanly and enforces continuous sandbox rules
 * (infinite materials, god mode, gravity slider, time of day, bot auto-respawn).
 */
export class SandboxDirector {
  private lastExportedBlueprintJson = '[]';
  private readonly botRespawnTimers = new Map<string, number>();

  getLastExportedBlueprintJson(): string {
    return this.lastExportedBlueprintJson;
  }

  reset(): void {
    this.botRespawnTimers.clear();
  }

  /**
   * Executes any SandboxCommand dispatched via `sandbox:command` event bus.
   */
  handleCommand(ctx: IWorldContext, cmd: SandboxCommand): void {
    const player = this.getLocalPlayer(ctx);

    switch (cmd.type) {
      case 'spawn_weapon': {
        const rarity = cmd.rarity ?? 'legendary';
        const dropPos = this.getPointInFrontOfPlayer(player, 3.2);
        if (player) {
          ctx.services.weapons?.giveWeapon(player.id, cmd.weaponId, rarity);
        }
        ctx.services.weapons?.spawnWorldLoot(cmd.weaponId, rarity, dropPos);
        ctx.events.emit('audio:play', { id: 'chest_open', position: dropPos });
        ctx.events.emit('hud:toast', {
          text: `已生成武器【${cmd.weaponId}】(${rarity})`,
          tone: 'success',
        });
        break;
      }

      case 'spawn_vehicle': {
        const spawnPos = this.getPointInFrontOfPlayer(player, 6.5);
        spawnPos.y += 0.6;
        ctx.services.player?.spawnVehicle(cmd.kind, spawnPos);
        const label = cmd.kind === 'sheep_buggy' ? '喜羊羊越野车' : '灰太狼蒸汽战车';
        ctx.events.emit('audio:play', { id: 'launch_pad', position: spawnPos });
        ctx.events.emit('hud:toast', {
          text: `已在前方召唤载具【${label}】！`,
          tone: 'success',
        });
        break;
      }

      case 'spawn_bot': {
        const count = Math.max(1, Math.min(20, Math.floor(cmd.count ?? 1)));
        const faction = cmd.faction === 'wolf' ? 'wolf' : 'sheep';
        const charDesc = CHARACTER_BY_ID[cmd.characterId];
        for (let i = 0; i < count; i++) {
          const spreadAngle =
            (player?.yaw ?? 0) + ((i - (count - 1) / 2) * 0.28);
          const dist = 10 + (i % 3) * 3.5;
          const baseX = player ? player.position.x : -170;
          const baseZ = player ? player.position.z : -110;
          const x = Math.max(-470, Math.min(470, baseX - Math.sin(spreadAngle) * dist));
          const z = Math.max(-470, Math.min(470, baseZ - Math.cos(spreadAngle) * dist));
          const pos: Vec3 = { x, y: sampleTerrainHeight(x, z), z };
          ctx.services.ai?.spawnCustomBot(cmd.characterId, faction, pos);
        }
        ctx.events.emit('hud:toast', {
          text: `已召唤 ${count} 名 AI 角色【${charDesc?.nameZh ?? cmd.characterId}】(${faction === 'wolf' ? '狼族' : '羊族'})`,
          tone: 'info',
        });
        break;
      }

      case 'clear_bots': {
        ctx.services.ai?.clearBots();
        this.botRespawnTimers.clear();
        // Also remove any non-player combatants remaining if AI service is absent in tests
        for (const [id, c] of [...ctx.combatants.entries()]) {
          if (!c.isPlayer) {
            ctx.combatants.delete(id);
            ctx.services.characters?.removeRig(id);
          }
        }
        ctx.events.emit('hud:toast', {
          text: '已清空所有 AI 机器人！',
          tone: 'info',
        });
        break;
      }

      case 'teleport_poi': {
        const poi = POI_BY_ID[cmd.poiId as POIId];
        if (!poi) {
          ctx.events.emit('hud:toast', {
            text: `未找到地标：${cmd.poiId}`,
            tone: 'warn',
          });
          return;
        }
        // Use open sunlit courtyards for enclosed architectural POIs so player never lands inside walls
        const landing =
          poi.id === 'wolf_castle'
            ? { x: WOLF_CASTLE_SITES.courtyard.x, z: WOLF_CASTLE_SITES.courtyard.z }
            : poi.id === 'goat_village'
              ? { x: GOAT_VILLAGE_SITES.centralPlaza.x, z: GOAT_VILLAGE_SITES.centralPlaza.z + 12 }
              : { x: poi.center.x, z: poi.center.z };
        const dest: Vec3 = {
          x: landing.x,
          y: sampleTerrainHeight(landing.x, landing.z) + 1.0,
          z: landing.z,
        };
        ctx.services.player?.teleport(dest);
        if (player) {
          player.position.x = dest.x;
          player.position.y = dest.y;
          player.position.z = dest.z;
          player.velocity.x = 0;
          player.velocity.y = 0;
          player.velocity.z = 0;
        }
        ctx.events.emit('audio:play', { id: 'launch_pad', position: dest });
        ctx.events.emit('hud:toast', {
          text: `已传送至【${poi.nameZh} (${poi.nameEn})】！`,
          tone: 'success',
        });
        break;
      }

      case 'switch_character': {
        ctx.services.player?.setCharacter(cmd.characterId);
        const desc = CHARACTER_BY_ID[cmd.characterId];
        if (player && desc) {
          player.characterId = cmd.characterId;
          player.faction = desc.faction;
          player.name = `${desc.nameZh} (玩家)`;
        }
        ctx.events.emit('hud:toast', {
          text: `已切换角色外观为【${desc?.nameZh ?? cmd.characterId}】！`,
          tone: 'success',
        });
        break;
      }

      case 'spawn_prefab': {
        const origin = this.getPointInFrontOfPlayer(player, 7.0);
        const ownerId = player?.id ?? 'player-local';
        const yaw = player?.yaw ?? 0;
        const placed =
          ctx.services.building?.spawnPrefab(ownerId, cmd.prefabId, origin, yaw) ?? 0;
        ctx.events.emit('audio:play', { id: 'build_place', position: origin });
        ctx.events.emit('hud:toast', {
          text: `已一键生成【${PREFAB_LABEL_ZH[cmd.prefabId]}】（${placed} 块建筑组件）！`,
          tone: 'success',
        });
        break;
      }

      case 'update_settings': {
        const patch = cmd.patch;
        const changes: string[] = [];

        if (patch.gravityScale !== undefined && Number.isFinite(patch.gravityScale)) {
          const clamped = Math.max(
            MIN_GRAVITY_SCALE,
            Math.min(MAX_GRAVITY_SCALE, patch.gravityScale),
          );
          ctx.sandboxSettings.gravityScale = clamped;
          changes.push(`重力 ${clamped.toFixed(2)}x`);
        }

        if (patch.timeOfDayHours !== undefined && Number.isFinite(patch.timeOfDayHours)) {
          const normalized = ((patch.timeOfDayHours % 24) + 24) % 24;
          ctx.sandboxSettings.timeOfDayHours = normalized;
          ctx.services.terrain?.setTimeOfDay(normalized);
          changes.push(`时间 ${normalized.toFixed(1)}h`);
        }

        if (patch.infiniteMaterials !== undefined) {
          ctx.sandboxSettings.infiniteMaterials = patch.infiniteMaterials;
          if (patch.infiniteMaterials && player) {
            this.topUpMaterials(player);
          }
          changes.push(`无限材料:${patch.infiniteMaterials ? '开' : '关'}`);
        }

        if (patch.infiniteAmmo !== undefined) {
          ctx.sandboxSettings.infiniteAmmo = patch.infiniteAmmo;
          changes.push(`无限弹药:${patch.infiniteAmmo ? '开' : '关'}`);
        }

        if (patch.godMode !== undefined) {
          ctx.sandboxSettings.godMode = patch.godMode;
          if (patch.godMode && player) {
            player.alive = true;
            player.hp = player.maxHp;
            player.shield = player.maxShield;
          }
          changes.push(`无敌模式:${patch.godMode ? '开' : '关'}`);
        }

        if (patch.botAutoRespawn !== undefined) {
          ctx.sandboxSettings.botAutoRespawn = patch.botAutoRespawn;
          changes.push(`机器人自动复活:${patch.botAutoRespawn ? '开' : '关'}`);
        }

        if (changes.length > 0) {
          ctx.events.emit('hud:toast', {
            text: `沙盒规则已更新：${changes.join(' · ')}`,
            tone: 'info',
          });
        }
        break;
      }

      case 'export_builds': {
        const json = ctx.services.building?.exportBlueprintJson() ?? '[]';
        this.lastExportedBlueprintJson = json;
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(json).catch(() => {
            // Clipboard write may fail without user gesture; ignore safely
          });
        }
        const pieceCount = ctx.services.building?.getAllPieces().length ?? 0;
        ctx.events.emit('hud:toast', {
          text: `已导出建筑蓝图 JSON（${pieceCount} 块组件，${json.length} 字节）！`,
          tone: 'success',
        });
        break;
      }

      case 'import_builds': {
        try {
          JSON.parse(cmd.json);
        } catch {
          ctx.events.emit('hud:toast', {
            text: '建筑蓝图 JSON 格式无效，导入失败！',
            tone: 'danger',
          });
          return;
        }
        const origin = this.getPointInFrontOfPlayer(player, 7.0);
        const ownerId = player?.id ?? 'player-local';
        const imported =
          ctx.services.building?.importBlueprintJson(ownerId, cmd.json, origin) ?? 0;
        ctx.events.emit('audio:play', { id: 'build_place', position: origin });
        ctx.events.emit('hud:toast', {
          text: `已导入建筑蓝图（共放置 ${imported} 块组件）！`,
          tone: 'success',
        });
        break;
      }
    }
  }

  /**
   * Enforces continuous sandbox rules (godMode, infiniteMaterials, botAutoRespawn).
   */
  update(ctx: IWorldContext, dt: number, isSandboxMode: boolean): void {
    const player = this.getLocalPlayer(ctx);
    if (player) {
      if (ctx.sandboxSettings.infiniteMaterials) {
        this.topUpMaterials(player);
      }
      if (ctx.sandboxSettings.godMode) {
        player.alive = true;
        player.hp = player.maxHp;
        player.shield = Math.max(player.shield, player.maxShield);
      }
    }

    if (!isSandboxMode || !ctx.sandboxSettings.botAutoRespawn) {
      return;
    }

    // Auto-respawn eliminated bots in Creative Sandbox
    for (const c of ctx.combatants.values()) {
      if (c.isPlayer) continue;
      if (!c.alive) {
        const remaining =
          (this.botRespawnTimers.get(c.id) ?? SANDBOX_BOT_RESPAWN_DELAY_SEC) - dt;
        if (remaining <= 0) {
          this.botRespawnTimers.delete(c.id);
          c.alive = true;
          c.hp = c.maxHp;
          c.shield = 25;
          c.eliminatedBy = undefined;
          c.animState = 'idle';
          c.position.y = sampleTerrainHeight(c.position.x, c.position.z);
          const rig = ctx.services.characters?.getRig(c.id);
          rig?.root.position.set(c.position.x, c.position.y, c.position.z);
        } else {
          this.botRespawnTimers.set(c.id, remaining);
        }
      } else {
        this.botRespawnTimers.delete(c.id);
      }
    }
  }

  private topUpMaterials(player: CombatantState): void {
    player.materials.wood = Math.max(player.materials.wood, 999);
    player.materials.stone = Math.max(player.materials.stone, 999);
    player.materials.metal = Math.max(player.materials.metal, 999);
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

  private getPointInFrontOfPlayer(
    player: CombatantState | undefined,
    distance: number,
  ): Vec3 {
    const baseX = player ? player.position.x : POI_BY_ID.goat_village.center.x;
    const baseZ = player ? player.position.z : POI_BY_ID.goat_village.center.z;
    const yaw = player ? player.yaw : 0;
    const x = Math.max(-470, Math.min(470, baseX - Math.sin(yaw) * distance));
    const z = Math.max(-470, Math.min(470, baseZ - Math.cos(yaw) * distance));
    return { x, y: sampleTerrainHeight(x, z), z };
  }
}
