import {
  WATER_LEVEL,
  WORLD_HALF,
  sampleTerrainHeight,
  type CharacterAnimState,
  type CombatantState,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import type { SeededRandom } from '@core/index';
import type { AIGlobalState, BotBrain } from './aiTypes';
import { evaluateBotBehavior } from './behaviorTree';
import {
  computeObstacleAvoidance,
  updateStuckRecovery,
  type GrasslandNavGraph,
} from './navGraph';
import { updateBotPerception } from './perception';

const THINK_BUDGET_PER_FRAME = 6;
const MAX_URGENT_REFLEXES_PER_FRAME = 12;
const BOT_RADIUS = 0.52;
const BOT_HEIGHT = 1.95;
const WORLD_CLAMP = WORLD_HALF - 18;
const SOLID_BLOCK_TAGS = new Set([
  'building_static',
  'building_player',
  'destructible_prop',
  'vehicle',
]);

function shortestAngleDelta(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function resolveHorizontalCollisions(
  ctx: IWorldContext,
  pos: Vec3,
  nextX: number,
  nextZ: number,
): { x: number; z: number; collided: boolean } {
  const query = ctx.collisions.queryAABB({
    minX: nextX - BOT_RADIUS,
    maxX: nextX + BOT_RADIUS,
    minY: pos.y + 0.35,
    maxY: pos.y + BOT_HEIGHT,
    minZ: nextZ - BOT_RADIUS,
    maxZ: nextZ + BOT_RADIUS,
  });

  if (query.length === 0) {
    return { x: nextX, z: nextZ, collided: false };
  }

  let rx = nextX;
  let rz = nextZ;
  let collided = false;

  for (const col of query) {
    if (!SOLID_BLOCK_TAGS.has(col.tag)) continue;
    const box = col.aabb;
    // Allow stepping over very low steps/curbs
    if (box.maxY <= pos.y + 0.48) continue;

    // Closest point on AABB to bot center
    const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < BOT_RADIUS * BOT_RADIUS) {
      collided = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = BOT_RADIUS - dist + 0.02;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        // Center is inside box: push out along previous position direction
        const bx = pos.x - rx;
        const bz = pos.z - rz;
        const bLen = Math.hypot(bx, bz) || 1;
        rx = pos.x + (bx / bLen) * 0.05;
        rz = pos.z + (bz / bLen) * 0.05;
      }
    }
  }

  return { x: rx, z: rz, collided };
}

function chooseAnimState(brain: BotBrain, bot: CombatantState, horizSpeed: number): CharacterAnimState {
  if (!bot.alive) return 'knocked';
  if (bot.isGliding) return 'glide';
  if (!brain.grounded) return bot.velocity.y > 0.5 ? 'jump' : 'fall';
  if (brain.buildFlashTimer > 0) return 'build';
  if (brain.shootFlashTimer > 0) return 'shoot';
  if (brain.crouching) return 'crouch';
  if (horizSpeed > brain.profile.runSpeed * 1.06) return 'sprint';
  if (horizSpeed > 4.2) return 'run';
  if (horizSpeed > 0.45) return 'walk';
  return bot.isAiming ? 'aim' : 'idle';
}

export interface RespawnCallback {
  (characterId: BotBrain['characterId'], faction: 'sheep' | 'wolf', position: Vec3): string;
}

/**
 * Staggered AI Think Scheduler & Smooth 60-FPS Locomotion Integrator.
 * - Thinks 4–6 bots per frame in round-robin order + immediate urgent damage reflexes.
 * - Smoothly updates movement, obstacle avoidance, stuck recovery, gravity, and rig transforms every frame.
 */
export function stepAIScheduler(
  ctx: IWorldContext,
  aiState: AIGlobalState,
  navGraph: GrasslandNavGraph,
  dt: number,
  rng: SeededRandom,
  respawnBot: RespawnCallback,
): void {
  const startMs = typeof performance !== 'undefined' ? performance.now() : 0;
  const now = ctx.elapsedTime;
  const clampedDt = Math.min(0.1, Math.max(0.001, dt));

  // 1. Process TDM & Sandbox auto-respawn queue
  for (let i = aiState.respawnQueue.length - 1; i >= 0; i--) {
    const entry = aiState.respawnQueue[i]!;
    if (entry.mode !== aiState.mode) {
      aiState.respawnQueue.splice(i, 1);
      continue;
    }
    if (entry.mode === 'sandbox' && !ctx.sandboxSettings.botAutoRespawn) {
      continue;
    }
    if (now >= entry.respawnAt) {
      aiState.respawnQueue.splice(i, 1);
      respawnBot(entry.characterId, entry.faction, entry.position);
    }
  }

  // 2. Staggered AI thinking: urgent reflexes first, then round-robin budget
  let thinksThisFrame = 0;
  const thoughtIds = new Set<string>();

  for (const brain of aiState.brains.values()) {
    if (!brain.urgentReflex) continue;
    if (thinksThisFrame >= MAX_URGENT_REFLEXES_PER_FRAME) break;
    const bot = ctx.combatants.get(brain.id);
    if (!bot || !bot.alive) {
      brain.urgentReflex = false;
      continue;
    }
    const thinkDt = Math.max(clampedDt, now - brain.lastThinkAt);
    brain.urgentReflex = false;
    brain.lastThinkAt = now;
    updateBotPerception(ctx, brain, bot, aiState.mode, now);
    evaluateBotBehavior(ctx, aiState, navGraph, brain, bot, thinkDt, rng);
    thoughtIds.add(brain.id);
    thinksThisFrame++;
  }

  const totalOrder = aiState.botOrder.length;
  if (totalOrder > 0) {
    const regularBudget = Math.min(totalOrder, THINK_BUDGET_PER_FRAME);
    let checked = 0;
    let regularThinks = 0;
    while (regularThinks < regularBudget && checked < totalOrder) {
      if (aiState.thinkCursor >= totalOrder) {
        aiState.thinkCursor = 0;
      }
      const id = aiState.botOrder[aiState.thinkCursor]!;
      aiState.thinkCursor = (aiState.thinkCursor + 1) % totalOrder;
      checked++;

      if (thoughtIds.has(id)) continue;
      const brain = aiState.brains.get(id);
      const bot = ctx.combatants.get(id);
      if (!brain || !bot || !bot.alive) continue;

      const thinkDt = Math.max(clampedDt, now - brain.lastThinkAt);
      brain.lastThinkAt = now;
      updateBotPerception(ctx, brain, bot, aiState.mode, now);
      evaluateBotBehavior(ctx, aiState, navGraph, brain, bot, thinkDt, rng);
      thoughtIds.add(id);
      regularThinks++;
      thinksThisFrame++;
    }
  }

  // 3. Per-frame smooth physics, obstacle avoidance, stuck recovery, and rig sync
  let aliveBots = 0;
  const gravityScale = ctx.sandboxSettings.gravityScale || 1.0;

  for (const brain of aiState.brains.values()) {
    const bot = ctx.combatants.get(brain.id);
    if (!bot) continue;

    if (!bot.alive) {
      bot.animState = 'knocked';
      const rig = ctx.services.characters?.getRig(bot.id);
      if (rig) {
        rig.setAnimState('knocked', 0);
        rig.setGliderVisible(false);
      }
      // Catch deaths that happened via direct hp mutation without combat:eliminated event
      if (!brain.respawnScheduled) {
        if (aiState.mode === 'tdm' || (aiState.mode === 'sandbox' && ctx.sandboxSettings.botAutoRespawn)) {
          brain.respawnScheduled = true;
          aiState.respawnQueue.push({
            characterId: brain.characterId,
            faction: brain.faction,
            position: { ...brain.spawnHome },
            respawnAt: now + (aiState.mode === 'tdm' ? 5.0 : 4.0),
            mode: aiState.mode,
          });
        }
      }
      continue;
    }

    aliveBots++;

    // Tick cooldown timers
    if (brain.jumpCooldown > 0) brain.jumpCooldown = Math.max(0, brain.jumpCooldown - clampedDt);
    if (brain.fireCooldown > 0) brain.fireCooldown = Math.max(0, brain.fireCooldown - clampedDt);
    if (brain.panicBuildCooldown > 0) {
      brain.panicBuildCooldown = Math.max(0, brain.panicBuildCooldown - clampedDt);
    }
    if (brain.rampRushCooldown > 0) {
      brain.rampRushCooldown = Math.max(0, brain.rampRushCooldown - clampedDt);
    }
    if (brain.buildFlashTimer > 0) {
      brain.buildFlashTimer = Math.max(0, brain.buildFlashTimer - clampedDt);
      if (brain.buildFlashTimer === 0) bot.isBuildingMode = false;
    }
    if (brain.shootFlashTimer > 0) {
      brain.shootFlashTimer = Math.max(0, brain.shootFlashTimer - clampedDt);
    }

    // Stuck recovery check
    const recoveredFromStuck = updateStuckRecovery(brain, bot.position, clampedDt, rng);
    if (recoveredFromStuck) {
      aiState.metrics.totalStuckRecoveries += 1;
      if (brain.grounded && brain.jumpCooldown <= 0) {
        bot.velocity.y = 9.8;
        brain.grounded = false;
        brain.jumpCooldown = 0.9;
      }
    }

    // Local obstacle avoidance & low-wall auto-jump
    let steerX = brain.moveDirX;
    let steerZ = brain.moveDirZ;
    let targetSpeed = brain.desiredSpeed;

    if (!bot.isGliding && targetSpeed > 0.2) {
      const avoid = computeObstacleAvoidance(
        ctx.collisions,
        bot.position,
        steerX,
        steerZ,
        brain.avoidYawOffset,
      );
      steerX = avoid.steerX;
      steerZ = avoid.steerZ;

      if (avoid.shouldJump && brain.grounded && brain.jumpCooldown <= 0) {
        bot.velocity.y = 9.8;
        brain.grounded = false;
        brain.jumpCooldown = 0.9;
      }
      if (avoid.blockedAhead && brain.state !== 'combat_engage') {
        brain.desiredYaw = Math.atan2(steerX, steerZ);
      }
    }

    // Water wading slowdown (never drown/freeze in river)
    const groundY = sampleTerrainHeight(bot.position.x, bot.position.z);
    if (!bot.isGliding && groundY < WATER_LEVEL) {
      targetSpeed *= 0.72;
    }

    // Smooth horizontal velocity acceleration
    const desiredVx = steerX * targetSpeed;
    const desiredVz = steerZ * targetSpeed;
    const accel = Math.min(1, clampedDt * (brain.grounded ? 10.5 : 4.2));
    bot.velocity.x += (desiredVx - bot.velocity.x) * accel;
    bot.velocity.z += (desiredVz - bot.velocity.z) * accel;

    // Vertical physics: smooth glider descent vs gravity
    if (bot.isGliding) {
      bot.velocity.y = -6.2 * gravityScale;
    } else {
      const gravity = -26 * gravityScale;
      bot.velocity.y = Math.max(-44, bot.velocity.y + gravity * clampedDt);
    }

    // Integrate position with horizontal solid collision resolution
    const rawNextX = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, bot.position.x + bot.velocity.x * clampedDt));
    const rawNextZ = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, bot.position.z + bot.velocity.z * clampedDt));

    if (!bot.isGliding) {
      const resolved = resolveHorizontalCollisions(ctx, bot.position, rawNextX, rawNextZ);
      bot.position.x = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, resolved.x));
      bot.position.z = Math.max(-WORLD_CLAMP, Math.min(WORLD_CLAMP, resolved.z));
      if (resolved.collided && brain.grounded && brain.jumpCooldown <= 0 && brain.stuckTimer > 0.25) {
        bot.velocity.y = 9.6;
        brain.grounded = false;
        brain.jumpCooldown = 0.9;
      }
    } else {
      bot.position.x = rawNextX;
      bot.position.z = rawNextZ;
    }

    bot.position.y += bot.velocity.y * clampedDt;

    // Terrain & river floor clamping
    const newGroundY = Math.max(WATER_LEVEL - 0.85, sampleTerrainHeight(bot.position.x, bot.position.z));
    if (bot.position.y <= newGroundY) {
      bot.position.y = newGroundY;
      bot.velocity.y = 0;
      brain.grounded = true;
      if (bot.isGliding) {
        bot.isGliding = false;
        ctx.services.characters?.getRig(bot.id)?.setGliderVisible(false);
      }
    } else if (bot.position.y > newGroundY + 0.35) {
      brain.grounded = false;
    }

    // Smooth yaw & pitch rotation
    const turnSpeed = brain.state === 'combat_engage' || brain.state === 'panic_build' ? 14 : 8.5;
    const yawDelta = shortestAngleDelta(bot.yaw, brain.desiredYaw);
    bot.yaw += yawDelta * Math.min(1, clampedDt * turnSpeed);
    bot.pitch += (brain.desiredPitch - bot.pitch) * Math.min(1, clampedDt * 10);

    // Sync animation state & character rig
    const horizSpeed = Math.hypot(bot.velocity.x, bot.velocity.z);
    bot.animState = chooseAnimState(brain, bot, horizSpeed);
    const speedRatio = Math.min(1.4, horizSpeed / Math.max(1, brain.profile.runSpeed));

    const rig = ctx.services.characters?.getRig(bot.id);
    if (rig) {
      rig.root.position.set(bot.position.x, bot.position.y, bot.position.z);
      rig.root.rotation.y = bot.yaw;
      rig.setAnimState(bot.animState, speedRatio);
      rig.setGliderVisible(bot.isGliding);
    }
  }

  aiState.metrics.activeBots = aiState.brains.size;
  aiState.metrics.aliveBots = aliveBots;
  aiState.metrics.thinksThisFrame = thinksThisFrame;
  aiState.metrics.totalThinks += thinksThisFrame;
  aiState.metrics.lastUpdateMs =
    typeof performance !== 'undefined' ? performance.now() - startMs : 0;
}
