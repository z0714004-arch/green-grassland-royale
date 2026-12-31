import type {
  CombatantState,
  DamagePayload,
  GameEventMap,
  GameModeId,
  IWorldContext,
  Vec3,
} from '@contracts/index';
import type { BotBrain, PerceivedThreat } from './aiTypes';
import { raycastSolid } from './navGraph';

const THREAT_MEMORY_SEC = 10.0;
const PROXIMITY_SENSE_RANGE = 11.0;

/**
 * Strict mode-aware hostility rules.
 * - TDM: ZERO friendly-fire — same faction is NEVER hostile.
 * - Battle Royale: Free-for-all — every other alive combatant is hostile.
 * - Sandbox: Opposing factions (sheep vs wolf) are hostile; same faction are allies.
 */
export function isHostileTarget(
  observer: CombatantState,
  candidate: CombatantState,
  mode: GameModeId,
): boolean {
  if (observer.id === candidate.id) return false;
  if (!candidate.alive) return false;

  if (mode === 'tdm') {
    if (observer.faction === 'neutral' || candidate.faction === 'neutral') return false;
    return observer.faction !== candidate.faction;
  }

  if (mode === 'battle_royale') {
    return true;
  }

  // Sandbox: opposing sheep/wolf factions fight each other; neutral targets remain non-hostile
  if (observer.faction === 'neutral' || candidate.faction === 'neutral') return false;
  return observer.faction !== candidate.faction;
}

/**
 * Sightline cone + occlusion raycast perception update for a single bot.
 */
export function updateBotPerception(
  ctx: IWorldContext,
  brain: BotBrain,
  bot: CombatantState,
  mode: GameModeId,
  now: number,
): void {
  const { profile } = brain;
  const forwardX = Math.sin(bot.yaw);
  const forwardZ = Math.cos(bot.yaw);
  const eyeOrigin: Vec3 = {
    x: bot.position.x,
    y: bot.position.y + 1.55,
    z: bot.position.z,
  };

  // Prune stale, dead, or non-hostile threats
  for (const [id, threat] of brain.threats) {
    const c = ctx.combatants.get(id);
    const mostRecent = Math.max(threat.lastSeenAt, threat.lastHeardAt, threat.lastDamagedAt);
    if (!c || !isHostileTarget(bot, c, mode) || now - mostRecent > THREAT_MEMORY_SEC) {
      brain.threats.delete(id);
    } else {
      threat.hasLineOfSight = false;
    }
  }

  for (const candidate of ctx.combatants.values()) {
    if (!isHostileTarget(bot, candidate, mode)) continue;

    const dx = candidate.position.x - bot.position.x;
    const dy = candidate.position.y + 1.25 - eyeOrigin.y;
    const dz = candidate.position.z - bot.position.z;
    const horizDist = Math.hypot(dx, dz);
    const dist = Math.hypot(dx, dy, dz);

    if (dist > profile.sightRange) continue;

    let inCone = dist <= PROXIMITY_SENSE_RANGE;
    if (!inCone && horizDist > 0.001) {
      const dot = (dx * forwardX + dz * forwardZ) / horizDist;
      inCone = dot >= profile.fovHalfCos;
    }

    const existing = brain.threats.get(candidate.id);
    // Keep checking LOS on recently heard/damaged threats even if turning toward them
    const recentlyAlerted =
      existing !== undefined &&
      now - Math.max(existing.lastHeardAt, existing.lastDamagedAt) < 3.5;

    if (!inCone && !recentlyAlerted) continue;

    // Occlusion check against solid world/player structures
    const rayDir: Vec3 = {
      x: dx / (dist || 1),
      y: dy / (dist || 1),
      z: dz / (dist || 1),
    };
    const hit = raycastSolid(ctx.collisions, eyeOrigin, rayDir, Math.max(0.5, dist - 0.65));
    const hasLOS = hit === null;

    if (hasLOS || existing) {
      const record: PerceivedThreat = existing ?? {
        combatantId: candidate.id,
        position: { ...candidate.position },
        velocity: { ...candidate.velocity },
        lastSeenAt: -999,
        lastHeardAt: -999,
        lastDamagedAt: -999,
        distance: dist,
        hasLineOfSight: hasLOS,
        threatScore: 0,
      };
      record.distance = dist;
      record.hasLineOfSight = hasLOS;
      if (hasLOS) {
        record.position.x = candidate.position.x;
        record.position.y = candidate.position.y;
        record.position.z = candidate.position.z;
        record.velocity.x = candidate.velocity.x;
        record.velocity.y = candidate.velocity.y;
        record.velocity.z = candidate.velocity.z;
        record.lastSeenAt = now;
      }
      brain.threats.set(candidate.id, record);
    }
  }

  // Score all known threats and pick primary combat target
  let bestTargetId: string | null = null;
  let bestScore = -Infinity;

  for (const [id, threat] of brain.threats) {
    const candidate = ctx.combatants.get(id);
    if (!candidate || !isHostileTarget(bot, candidate, mode)) continue;

    const dist = Math.hypot(
      candidate.position.x - bot.position.x,
      candidate.position.z - bot.position.z,
    );
    threat.distance = dist;

    let score = Math.max(0, 1 - dist / profile.sightRange) * 45;
    if (threat.hasLineOfSight) score += 55;
    if (now - threat.lastDamagedAt < 5.0) score += 65;
    if (now - threat.lastHeardAt < 3.0) score += 18;
    // Focus-fire bonus on wounded targets
    const totalVital = candidate.hp + candidate.shield;
    if (totalVital < 60) score += 15;
    // Stickiness bonus prevents jittery target switching
    if (id === brain.targetId) score += 12;

    threat.threatScore = score;
    if (score > bestScore) {
      bestScore = score;
      bestTargetId = id;
    }
  }

  brain.targetId = bestTargetId;
}

/**
 * Gunfire hearing: alerts nearby bots when a hostile combatant fires a weapon.
 */
export function handleWeaponFiredPerception(
  ctx: IWorldContext,
  brains: Map<string, BotBrain>,
  mode: GameModeId,
  payload: GameEventMap['weapon:fired'],
  now: number,
): void {
  const shooter = ctx.combatants.get(payload.shooterId);
  if (!shooter || !shooter.alive) return;

  for (const brain of brains.values()) {
    const bot = ctx.combatants.get(brain.id);
    if (!bot || !bot.alive) continue;
    if (!isHostileTarget(bot, shooter, mode)) continue;

    const dist = Math.hypot(
      payload.origin.x - bot.position.x,
      payload.origin.z - bot.position.z,
    );
    if (dist > brain.profile.hearingRange) continue;

    const existing = brain.threats.get(shooter.id);
    if (existing) {
      existing.position.x = shooter.position.x;
      existing.position.y = shooter.position.y;
      existing.position.z = shooter.position.z;
      existing.velocity.x = shooter.velocity.x;
      existing.velocity.y = shooter.velocity.y;
      existing.velocity.z = shooter.velocity.z;
      existing.distance = dist;
      existing.lastHeardAt = now;
    } else {
      brain.threats.set(shooter.id, {
        combatantId: shooter.id,
        position: { ...shooter.position },
        velocity: { ...shooter.velocity },
        lastSeenAt: -999,
        lastHeardAt: now,
        lastDamagedAt: -999,
        distance: dist,
        hasLineOfSight: false,
        threatScore: 30,
      });
    }

    // Wake up idle/patrolling bots promptly if gunfire is close
    if (dist < 42 && !brain.targetId) {
      brain.urgentReflex = true;
    }
  }
}

/**
 * Damage reflex: when a bot takes damage, immediately turns toward the attacker,
 * logs a high-priority threat, and flags reactive Fortnite panic-building!
 */
export function handleCombatDamageReflex(
  ctx: IWorldContext,
  brains: Map<string, BotBrain>,
  mode: GameModeId,
  payload: DamagePayload,
  now: number,
): void {
  const brain = brains.get(payload.targetId);
  if (!brain) return;
  const bot = ctx.combatants.get(brain.id);
  if (!bot || !bot.alive) return;

  ctx.services.characters?.getRig(brain.id)?.triggerHitFlash();

  const attacker = ctx.combatants.get(payload.sourceId);

  // Guard TDM friendly-fire: never aggro onto a same-faction teammate
  if (attacker && !isHostileTarget(bot, attacker, mode)) {
    return;
  }

  brain.lastDamagedAt = now;
  brain.lastAttackerId = payload.sourceId;
  brain.panicBuildPending = true;
  brain.urgentReflex = true;
  brain.crouching = false;

  // Determine attacker position (fallback to hitPoint offset if attacker not registered in test)
  let threatPos: Vec3;
  if (attacker) {
    threatPos = { ...attacker.position };
    const dist = Math.hypot(
      attacker.position.x - bot.position.x,
      attacker.position.z - bot.position.z,
    );
    const existing = brain.threats.get(attacker.id);
    if (existing) {
      existing.position.x = attacker.position.x;
      existing.position.y = attacker.position.y;
      existing.position.z = attacker.position.z;
      existing.velocity.x = attacker.velocity.x;
      existing.velocity.y = attacker.velocity.y;
      existing.velocity.z = attacker.velocity.z;
      existing.distance = dist;
      existing.lastDamagedAt = now;
      existing.threatScore = 150;
    } else {
      brain.threats.set(attacker.id, {
        combatantId: attacker.id,
        position: { ...attacker.position },
        velocity: { ...attacker.velocity },
        lastSeenAt: -999,
        lastHeardAt: now,
        lastDamagedAt: now,
        distance: dist,
        hasLineOfSight: false,
        threatScore: 150,
      });
    }
    brain.targetId = attacker.id;
  } else {
    const dx = payload.hitPoint.x - bot.position.x;
    const dz = payload.hitPoint.z - bot.position.z;
    if (Math.hypot(dx, dz) > 0.2) {
      threatPos = {
        x: bot.position.x + dx * 6,
        y: payload.hitPoint.y,
        z: bot.position.z + dz * 6,
      };
    } else {
      threatPos = {
        x: bot.position.x + Math.sin(bot.yaw) * 12,
        y: bot.position.y,
        z: bot.position.z + Math.cos(bot.yaw) * 12,
      };
    }
  }

  brain.lastAttackerPos = threatPos;

  // Instant reflex turn toward threat
  const turnDx = threatPos.x - bot.position.x;
  const turnDz = threatPos.z - bot.position.z;
  if (Math.hypot(turnDx, turnDz) > 0.1) {
    brain.desiredYaw = Math.atan2(turnDx, turnDz);
  }
}
