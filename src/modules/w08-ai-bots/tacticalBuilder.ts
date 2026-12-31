import {
  BUILD_GRID_SIZE,
  sampleTerrainHeight,
  type BuildMaterial,
  type BuildPieceKind,
  type CombatantState,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import type { AIGlobalState, BotBrain } from './aiTypes';

const PIECE_MAT_COST = 10;

export function getTotalMaterials(bot: CombatantState): number {
  return (
    Math.max(0, bot.materials.wood) +
    Math.max(0, bot.materials.stone) +
    Math.max(0, bot.materials.metal)
  );
}

export function pickBuildMaterial(
  bot: CombatantState,
  preferred: BuildMaterial,
  infiniteMaterials: boolean,
): BuildMaterial | null {
  if (infiniteMaterials) return preferred;
  if (bot.materials[preferred] > 0) return preferred;
  if (bot.materials.wood > 0) return 'wood';
  if (bot.materials.stone > 0) return 'stone';
  if (bot.materials.metal > 0) return 'metal';
  return null;
}

export function hasMaterialsToBuild(bot: CombatantState, infiniteMaterials: boolean): boolean {
  return infiniteMaterials || getTotalMaterials(bot) > 0;
}

function tryPlaceBotPiece(
  ctx: IWorldContext,
  brain: BotBrain,
  bot: CombatantState,
  kind: BuildPieceKind,
  preferredMat: BuildMaterial,
  worldPos: Vec3,
  yaw: number,
): boolean {
  const building = ctx.services.building;
  if (!building) return false;

  const infinite = ctx.sandboxSettings.infiniteMaterials;
  const mat = pickBuildMaterial(bot, preferredMat, infinite);
  if (!mat) return false;

  const placed = building.placePiece(bot.id, kind, mat, worldPos, yaw);
  if (!placed) return false;

  if (!infinite) {
    bot.materials[mat] = Math.max(0, bot.materials[mat] - Math.min(bot.materials[mat], PIECE_MAT_COST));
  }
  bot.isBuildingMode = true;
  brain.buildFlashTimer = 0.45;
  return true;
}

/**
 * Reactive Fortnite Panic-Building!
 * Immediately places protective Wall(s) and optional Ramp facing the threat
 * according to the bot's character personality pattern.
 */
export function executePanicBuild(
  ctx: IWorldContext,
  aiState: AIGlobalState,
  brain: BotBrain,
  bot: CombatantState,
  threatPos: Vec3,
): number {
  if (!ctx.services.building) return 0;
  if (!hasMaterialsToBuild(bot, ctx.sandboxSettings.infiniteMaterials)) return 0;

  const dx = threatPos.x - bot.position.x;
  const dz = threatPos.z - bot.position.z;
  const dist = Math.hypot(dx, dz);
  const dirX = dist > 0.05 ? dx / dist : Math.sin(bot.yaw);
  const dirZ = dist > 0.05 ? dz / dist : Math.cos(bot.yaw);
  const threatYaw = Math.atan2(dirX, dirZ);

  const prefMat = brain.profile.preferredMaterial;
  const pattern = brain.profile.panicBuildPattern;
  let placedCount = 0;

  // 1. Primary protective front wall directly between bot and attacker
  const wallDist = BUILD_GRID_SIZE * 0.8;
  const frontX = bot.position.x + dirX * wallDist;
  const frontZ = bot.position.z + dirZ * wallDist;
  const frontY = Math.max(bot.position.y, sampleTerrainHeight(frontX, frontZ));

  if (
    tryPlaceBotPiece(
      ctx,
      brain,
      bot,
      'wall',
      prefMat,
      { x: frontX, y: frontY, z: frontZ },
      threatYaw,
    )
  ) {
    placedCount++;
  }

  // 2. Pattern-specific follow-up pieces (Ramp for high ground, flank walls for 1x1 bunker)
  if (pattern === 'wall_ramp' || pattern === 'ramp_rush') {
    const rampX = bot.position.x + dirX * 1.1;
    const rampZ = bot.position.z + dirZ * 1.1;
    const rampY = Math.max(bot.position.y, sampleTerrainHeight(rampX, rampZ));
    if (
      tryPlaceBotPiece(
        ctx,
        brain,
        bot,
        'ramp',
        prefMat,
        { x: rampX, y: rampY, z: rampZ },
        threatYaw,
      )
    ) {
      placedCount++;
    }
  } else if (pattern === 'bunker_1x1') {
    // Trapper (慢羊羊 / 灰太狼) fortifies left & right flanks + interior ramp
    const sideX = -dirZ;
    const sideZ = dirX;
    const sideOffset = BUILD_GRID_SIZE * 0.72;

    const leftX = bot.position.x + sideX * sideOffset;
    const leftZ = bot.position.z + sideZ * sideOffset;
    if (
      tryPlaceBotPiece(
        ctx,
        brain,
        bot,
        'wall',
        prefMat,
        { x: leftX, y: Math.max(bot.position.y, sampleTerrainHeight(leftX, leftZ)), z: leftZ },
        threatYaw + Math.PI / 2,
      )
    ) {
      placedCount++;
    }

    const rightX = bot.position.x - sideX * sideOffset;
    const rightZ = bot.position.z - sideZ * sideOffset;
    if (
      tryPlaceBotPiece(
        ctx,
        brain,
        bot,
        'wall',
        prefMat,
        { x: rightX, y: Math.max(bot.position.y, sampleTerrainHeight(rightX, rightZ)), z: rightZ },
        threatYaw - Math.PI / 2,
      )
    ) {
      placedCount++;
    }

    const rampX = bot.position.x + dirX * 0.8;
    const rampZ = bot.position.z + dirZ * 0.8;
    if (
      tryPlaceBotPiece(
        ctx,
        brain,
        bot,
        'ramp',
        prefMat,
        { x: rampX, y: Math.max(bot.position.y, sampleTerrainHeight(rampX, rampZ)), z: rampZ },
        threatYaw,
      )
    ) {
      placedCount++;
    }
  }

  if (placedCount > 0) {
    brain.panicBuildPending = false;
    brain.panicBuildCooldown = pattern === 'bunker_1x1' ? 3.8 : 2.4;
    aiState.metrics.totalPanicBuilds += placedCount;
  }

  return placedCount;
}

/**
 * Aggressive ramp-rush push (signature move of 沸羊羊 / rusher archetype).
 */
export function executeRampRush(
  ctx: IWorldContext,
  aiState: AIGlobalState,
  brain: BotBrain,
  bot: CombatantState,
  targetPos: Vec3,
): number {
  if (!ctx.services.building) return 0;
  if (!ctx.sandboxSettings.infiniteMaterials && getTotalMaterials(bot) < PIECE_MAT_COST * 2) {
    return 0;
  }

  const dx = targetPos.x - bot.position.x;
  const dz = targetPos.z - bot.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 6 || dist > 42) return 0;

  const dirX = dx / dist;
  const dirZ = dz / dist;
  const yaw = Math.atan2(dirX, dirZ);

  let placed = 0;
  const rampX = bot.position.x + dirX * (BUILD_GRID_SIZE * 0.65);
  const rampZ = bot.position.z + dirZ * (BUILD_GRID_SIZE * 0.65);
  const rampY = Math.max(bot.position.y, sampleTerrainHeight(rampX, rampZ));

  if (
    tryPlaceBotPiece(
      ctx,
      brain,
      bot,
      'ramp',
      brain.profile.preferredMaterial,
      { x: rampX, y: rampY, z: rampZ },
      yaw,
    )
  ) {
    placed++;
  }

  const shieldX = bot.position.x + dirX * (BUILD_GRID_SIZE * 1.15);
  const shieldZ = bot.position.z + dirZ * (BUILD_GRID_SIZE * 1.15);
  const shieldY = Math.max(bot.position.y, sampleTerrainHeight(shieldX, shieldZ));
  if (
    tryPlaceBotPiece(
      ctx,
      brain,
      bot,
      'wall',
      brain.profile.preferredMaterial,
      { x: shieldX, y: shieldY, z: shieldZ },
      yaw,
    )
  ) {
    placed++;
  }

  if (placed > 0) {
    brain.rampRushCooldown = 4.5;
    aiState.metrics.totalPanicBuilds += placed;
  }
  return placed;
}
