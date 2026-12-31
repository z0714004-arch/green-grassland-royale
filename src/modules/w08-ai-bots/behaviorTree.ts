import {
  POI_BY_ID,
  POI_ZONES,
  sampleTerrainHeight,
  type CombatantState,
  type IWorldContext,
  type LootAnchor,
  type POIId,
  type StormState,
  type Vec3,
  type WeaponId,
  type WeaponRarity,
} from '@contracts/index';
import type { SeededRandom } from '@core/index';
import type { AIGlobalState, BotBrain } from './aiTypes';
import type { GrasslandNavGraph } from './navGraph';
import { isHostileTarget } from './perception';
import { getLootWeaponScore, selectBestWeaponForDistance } from './personalities';
import { executePanicBuild, executeRampRush, hasMaterialsToBuild } from './tacticalBuilder';

const DEG2RAD = Math.PI / 180;

const LOOT_POOL: readonly WeaponId[] = [
  'grassland_ar',
  'wool_pump_shotgun',
  'breeze_smg',
  'bell_sniper',
  'radish_rpg',
  'wolf_minigun',
  'bubble_freeze_gun',
  'wind_shock_grenade',
];

const RARITIES: readonly WeaponRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

function setMoveToward(brain: BotBrain, from: Vec3, to: Vec3, speed: number): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) {
    brain.moveDirX = 0;
    brain.moveDirZ = 0;
    brain.desiredSpeed = 0;
    return dist;
  }
  brain.moveDirX = dx / dist;
  brain.moveDirZ = dz / dist;
  brain.desiredSpeed = speed;
  brain.desiredYaw = Math.atan2(brain.moveDirX, brain.moveDirZ);
  return dist;
}

function followPath(
  navGraph: GrasslandNavGraph,
  brain: BotBrain,
  botPos: Vec3,
  targetPos: Vec3,
  speed: number,
): boolean {
  const needsReplan =
    brain.path.length === 0 ||
    brain.pathIndex >= brain.path.length ||
    !brain.goalPos ||
    Math.hypot(brain.goalPos.x - targetPos.x, brain.goalPos.z - targetPos.z) > 18;

  if (needsReplan) {
    brain.goalPos = { ...targetPos };
    brain.path = navGraph.findPath(botPos, targetPos);
    brain.pathIndex = 0;
  }

  while (brain.pathIndex < brain.path.length) {
    const wp = brain.path[brain.pathIndex]!;
    const d = Math.hypot(wp.x - botPos.x, wp.z - botPos.z);
    if (d < 4.5 && brain.pathIndex < brain.path.length - 1) {
      brain.pathIndex++;
      continue;
    }
    setMoveToward(brain, botPos, wp, speed);
    return d < 4.5;
  }

  return setMoveToward(brain, botPos, targetPos, speed) < 4.5;
}

function getEffectiveStorm(ctx: IWorldContext, aiState: AIGlobalState): StormState {
  return aiState.storm ?? ctx.services.modes?.getSnapshot()?.storm;
}

function attemptFireAtTarget(
  ctx: IWorldContext,
  aiState: AIGlobalState,
  brain: BotBrain,
  bot: CombatantState,
  target: CombatantState,
  distance: number,
  rng: SeededRandom,
): void {
  // Final safety check: NEVER fire at non-hostile target (zero TDM friendly fire)
  if (!isHostileTarget(bot, target, aiState.mode)) return;

  const chosenWeapon = selectBestWeaponForDistance(brain, distance);
  if (bot.activeWeaponId !== chosenWeapon) {
    bot.activeWeaponId = chosenWeapon;
    ctx.services.weapons?.giveWeapon(bot.id, chosenWeapon);
  }

  const weaponDef = ctx.services.weapons?.getWeaponDef(bot.activeWeaponId);
  const maxRange = weaponDef ? weaponDef.range : 160;
  if (distance > maxRange) return;

  // Compute human-like velocity lead + angular jitter
  const projSpeed = weaponDef?.projectileSpeed ?? 180;
  const travelSec = Math.min(1.2, distance / Math.max(20, projSpeed)) * brain.profile.aimLeadFactor;

  const aimX = target.position.x + target.velocity.x * travelSec;
  const aimY = target.position.y + 1.25 + target.velocity.y * travelSec * 0.25;
  const aimZ = target.position.z + target.velocity.z * travelSec;

  const eyeOrigin: Vec3 = {
    x: bot.position.x,
    y: bot.position.y + 1.55,
    z: bot.position.z,
  };

  let dx = aimX - eyeOrigin.x;
  let dy = aimY - eyeOrigin.y;
  let dz = aimZ - eyeOrigin.z;
  const baseYaw = Math.atan2(dx, dz);
  const horiz = Math.hypot(dx, dz) || 1;
  const basePitch = Math.atan2(dy, horiz);

  brain.desiredYaw = baseYaw;
  brain.desiredPitch = basePitch;

  if (!brain.burstActive || brain.fireCooldown > 0) return;

  // Apply realistic spread jitter based on personality skill & movement
  const jitterRad = brain.profile.aimJitterDeg * DEG2RAD * (bot.isAiming ? 0.65 : 1.0);
  const yawErr = rng.range(-jitterRad, jitterRad);
  const pitchErr = rng.range(-jitterRad * 0.7, jitterRad * 0.7);

  const finalYaw = baseYaw + yawErr;
  const finalPitch = basePitch + pitchErr;
  const cosP = Math.cos(finalPitch);
  dx = Math.sin(finalYaw) * cosP;
  dy = Math.sin(finalPitch);
  dz = Math.cos(finalYaw) * cosP;

  // In TDM, avoid firing directly through a close same-faction teammate blocking the line of fire
  if (aiState.mode === 'tdm') {
    for (const ally of ctx.combatants.values()) {
      if (!ally.alive || ally.id === bot.id || ally.faction !== bot.faction) continue;
      const adx = ally.position.x - bot.position.x;
      const adz = ally.position.z - bot.position.z;
      const aDist = Math.hypot(adx, adz);
      if (aDist < 0.5 || aDist >= distance - 1.5) continue;
      const dot = (adx * dx + adz * dz) / aDist;
      if (dot > 0.96) return;
    }
  }

  const fired = ctx.services.weapons?.fireWeapon(bot.id, eyeOrigin, { x: dx, y: dy, z: dz });
  if (fired) {
    brain.shootFlashTimer = 0.22;
    const rate = weaponDef ? Math.max(0.4, weaponDef.fireRatePerSec) : 5.0;
    brain.fireCooldown = Math.max(0.11, 1 / rate);
    aiState.metrics.totalShotsFired += 1;
  }
}

function findNearestFriendlyAlly(
  ctx: IWorldContext,
  bot: CombatantState,
  maxDist: number,
): CombatantState | null {
  let best: CombatantState | null = null;
  let bestDist = maxDist;
  for (const c of ctx.combatants.values()) {
    if (!c.alive || c.id === bot.id || c.faction !== bot.faction) continue;
    const d = Math.hypot(c.position.x - bot.position.x, c.position.z - bot.position.z);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

function findBestLootAnchor(
  ctx: IWorldContext,
  aiState: AIGlobalState,
  brain: BotBrain,
  bot: CombatantState,
  storm: StormState,
): { id: string; position: Vec3; tier: LootAnchor['tier'] } | null {
  let best: { id: string; position: Vec3; tier: LootAnchor['tier'] } | null = null;
  let bestScore = -Infinity;

  // Check supply drops first (high value!)
  for (const drop of aiState.supplyDrops) {
    if (brain.lootedAnchorIds.has(drop.id)) continue;
    const d = Math.hypot(drop.position.x - bot.position.x, drop.position.z - bot.position.z);
    if (d > 190) continue;
    const dStorm = Math.hypot(
      drop.position.x - storm.currentCenter.x,
      drop.position.z - storm.currentCenter.z,
    );
    if (dStorm > storm.currentRadius - 12) continue;
    const score = 200 - d;
    if (score > bestScore) {
      bestScore = score;
      best = { id: drop.id, position: drop.position, tier: 'supply' };
    }
  }

  for (const anchor of ctx.lootAnchors) {
    if (anchor.tier === 'vehicle') continue;
    if (brain.lootedAnchorIds.has(anchor.id)) continue;
    const d = Math.hypot(anchor.position.x - bot.position.x, anchor.position.z - bot.position.z);
    if (d > 135) continue;
    const dStorm = Math.hypot(
      anchor.position.x - storm.currentCenter.x,
      anchor.position.z - storm.currentCenter.z,
    );
    if (dStorm > storm.currentRadius - 10) continue;
    const tierBonus = anchor.tier === 'supply' ? 75 : anchor.tier === 'chest' ? 35 : 0;
    const score = tierBonus - d;
    if (score > bestScore) {
      bestScore = score;
      best = anchor;
    }
  }

  return best;
}

function collectLootAnchor(
  ctx: IWorldContext,
  aiState: AIGlobalState,
  brain: BotBrain,
  bot: CombatantState,
  anchor: { id: string; position: Vec3; tier: LootAnchor['tier'] },
  rng: SeededRandom,
): void {
  brain.lootedAnchorIds.add(anchor.id);
  brain.targetLootId = null;

  // Pick a fitting upgrade weapon for this personality
  const candidate = rng.pick(LOOT_POOL);
  const score = getLootWeaponScore(brain.profile, candidate);
  if (score >= 6 && !brain.weapons.includes(candidate)) {
    brain.weapons.push(candidate);
    const rarity = anchor.tier === 'supply' ? 'legendary' : anchor.tier === 'chest' ? rng.pick(RARITIES.slice(2)) : rng.pick(RARITIES.slice(0, 3));
    ctx.services.weapons?.giveWeapon(bot.id, candidate, rarity);
    bot.activeWeaponId = candidate;
  }

  // Replenish materials, shield, and healing consumables
  const matGain = anchor.tier === 'supply' ? 120 : anchor.tier === 'chest' ? 60 : 30;
  bot.materials.wood = Math.min(999, bot.materials.wood + matGain);
  bot.materials.stone = Math.min(999, bot.materials.stone + Math.floor(matGain * 0.6));
  bot.materials.metal = Math.min(999, bot.materials.metal + Math.floor(matGain * 0.3));
  if (anchor.tier === 'chest' || anchor.tier === 'supply') {
    brain.shields = Math.min(3, brain.shields + 1);
    brain.medkits = Math.min(2, brain.medkits + 1);
    ctx.events.emit('chest:opened', {
      combatantId: bot.id,
      chestId: anchor.id,
      position: anchor.position,
    });
  }
  ctx.events.emit('loot:picked', {
    combatantId: bot.id,
    weaponId: bot.activeWeaponId,
    position: anchor.position,
  });
  aiState.metrics.totalLootPickups += 1;
}

function pickTdmObjectivePos(bot: CombatantState, rng: SeededRandom): Vec3 {
  if (bot.faction === 'sheep') {
    // Sheep squad pushes from Goat Village across River Market / Central Meadow toward Wolf Castle
    const targets: readonly POIId[] = ['river_market', 'central_meadow', 'wolf_outpost', 'wolf_castle'];
    const poi = POI_BY_ID[rng.pick(targets)];
    return {
      x: poi.center.x + rng.range(-18, 18),
      y: poi.center.y,
      z: poi.center.z + rng.range(-18, 18),
    };
  }
  // Wolf pack assaults from Wolf Castle across River Market / Central Meadow toward Goat Village
  const targets: readonly POIId[] = ['river_market', 'central_meadow', 'goat_village', 'windmill_farm'];
  const poi = POI_BY_ID[rng.pick(targets)];
  return {
    x: poi.center.x + rng.range(-18, 18),
    y: poi.center.y,
    z: poi.center.z + rng.range(-18, 18),
  };
}

function pickPatrolDestination(storm: StormState, rng: SeededRandom): { pos: Vec3; poiId: POIId } {
  const safePois = POI_ZONES.filter((p) => {
    const d = Math.hypot(p.center.x - storm.currentCenter.x, p.center.z - storm.currentCenter.z);
    return d <= Math.max(45, storm.currentRadius - 25);
  });
  const pool = safePois.length > 0 ? safePois : POI_ZONES;
  const poi = rng.pick(pool);
  const ox = rng.range(-poi.flatRadius * 0.55, poi.flatRadius * 0.55);
  const oz = rng.range(-poi.flatRadius * 0.55, poi.flatRadius * 0.55);
  const tx = poi.center.x + ox;
  const tz = poi.center.z + oz;
  return {
    poiId: poi.id,
    pos: { x: tx, y: sampleTerrainHeight(tx, tz), z: tz },
  };
}

/**
 * Evaluates a single bot's full hierarchical tactical behavior tree.
 */
export function evaluateBotBehavior(
  ctx: IWorldContext,
  aiState: AIGlobalState,
  navGraph: GrasslandNavGraph,
  brain: BotBrain,
  bot: CombatantState,
  thinkDt: number,
  rng: SeededRandom,
): void {
  const now = ctx.elapsedTime;
  const storm = getEffectiveStorm(ctx, aiState);
  const { profile } = brain;

  brain.stateTimer += thinkDt;
  brain.crouching = false;
  bot.isAiming = false;
  brain.stormInwardBoost = false;

  // Update burst fire cadence
  brain.burstTimer -= thinkDt;
  if (brain.burstTimer <= 0) {
    brain.burstActive = !brain.burstActive;
    brain.burstTimer = brain.burstActive
      ? profile.burstLengthSec * rng.range(0.8, 1.25)
      : profile.burstPauseSec * rng.range(0.75, 1.2);
  }

  // Update strafe alternation timer
  brain.strafeTimer -= thinkDt;
  if (brain.strafeTimer <= 0) {
    brain.strafeDir = rng.next() < 0.5 ? -1 : 1;
    brain.strafeTimer = Math.max(0.35, (1 / Math.max(0.25, profile.strafeFrequency)) * rng.range(0.7, 1.4));
  }

  // -------------------------------------------------------------------------
  // PRIORITY 1: Battle Royale Glider Drop
  // -------------------------------------------------------------------------
  if (bot.isGliding) {
    brain.state = 'glide_drop';
    const groundY = sampleTerrainHeight(bot.position.x, bot.position.z);
    if (bot.position.y <= groundY + 1.4) {
      bot.isGliding = false;
      ctx.services.characters?.getRig(bot.id)?.setGliderVisible(false);
    } else {
      const target = brain.dropTarget ?? storm.currentCenter;
      setMoveToward(brain, bot.position, target, 14.5);
      return;
    }
  }

  // Resolve primary target if still valid and hostile
  let target: CombatantState | null = null;
  if (brain.targetId) {
    const c = ctx.combatants.get(brain.targetId);
    if (c && isHostileTarget(bot, c, aiState.mode)) {
      target = c;
    } else {
      brain.targetId = null;
    }
  }
  const targetThreat = target ? brain.threats.get(target.id) : undefined;

  // -------------------------------------------------------------------------
  // PRIORITY 2: Reactive Fortnite Panic-Building when shot at!
  // -------------------------------------------------------------------------
  if (
    brain.panicBuildPending &&
    brain.panicBuildCooldown <= 0 &&
    hasMaterialsToBuild(bot, ctx.sandboxSettings.infiniteMaterials)
  ) {
    const threatPos: Vec3 =
      target?.position ??
      brain.lastAttackerPos ?? {
        x: bot.position.x + Math.sin(bot.yaw) * 14,
        y: bot.position.y,
        z: bot.position.z + Math.cos(bot.yaw) * 14,
      };
    const placed = executePanicBuild(ctx, aiState, brain, bot, threatPos);
    if (placed > 0) {
      brain.state = 'panic_build';
      brain.stateTimer = 0;
    }
  }

  // -------------------------------------------------------------------------
  // PRIORITY 3: Storm Ring Inward Rotation (Battle Royale / Active Storm)
  // -------------------------------------------------------------------------
  const distToCurrentStorm = Math.hypot(
    bot.position.x - storm.currentCenter.x,
    bot.position.z - storm.currentCenter.z,
  );
  const distToNextStorm = Math.hypot(
    bot.position.x - storm.nextCenter.x,
    bot.position.z - storm.nextCenter.z,
  );
  const outsideCurrentRing = distToCurrentStorm > Math.max(8, storm.currentRadius - 10);
  const mustRotateNext =
    storm.shrinking &&
    distToNextStorm > Math.max(12, storm.nextRadius - 10) &&
    (!target || (targetThreat?.distance ?? 999) > 22);

  if (outsideCurrentRing || mustRotateNext) {
    brain.state = 'storm_rotate';
    brain.stormInwardBoost = true;
    const inwardTarget = outsideCurrentRing ? storm.currentCenter : storm.nextCenter;

    if (outsideCurrentRing) {
      // Sprint directly inward toward currentCenter so bot escapes storm damage immediately
      setMoveToward(brain, bot.position, inwardTarget, profile.sprintSpeed);
    } else {
      const safeNode = navGraph.findSafeZoneNode(storm, bot.position);
      followPath(navGraph, brain, bot.position, safeNode, profile.sprintSpeed);
    }

    // Opportunistic hip-fire while running if enemy is directly in close view
    if (target && targetThreat && targetThreat.hasLineOfSight && targetThreat.distance < 34) {
      attemptFireAtTarget(ctx, aiState, brain, bot, target, targetThreat.distance, rng);
    }
    return;
  }

  // -------------------------------------------------------------------------
  // PRIORITY 4: Heal / Drink Shield Potion Behind Cover
  // -------------------------------------------------------------------------
  const needsHp = bot.hp < profile.healHpThreshold && brain.medkits > 0;
  const needsShield =
    bot.shield < bot.maxShield * 0.55 &&
    bot.hp + bot.shield < profile.healHpThreshold + 45 &&
    brain.shields > 0;
  const enemyTooClose = targetThreat !== undefined && targetThreat.distance < 13 && targetThreat.hasLineOfSight;

  if (brain.healTimer > 0) {
    brain.state = 'heal_cover';
    brain.crouching = true;
    brain.desiredSpeed = 0;
    brain.moveDirX = 0;
    brain.moveDirZ = 0;
    brain.healTimer -= thinkDt;

    if (enemyTooClose) {
      // Abort heal if enemy pushes right into our face
      brain.healTimer = 0;
      brain.healKind = null;
    } else if (brain.healTimer <= 0) {
      if (brain.healKind === 'medkit') {
        bot.hp = bot.maxHp;
        brain.medkits = Math.max(0, brain.medkits - 1);
      } else if (brain.healKind === 'shield') {
        bot.shield = Math.min(bot.maxShield, bot.shield + 50);
        brain.shields = Math.max(0, brain.shields - 1);
      }
      brain.healKind = null;
      return;
    } else {
      return;
    }
  } else if ((needsHp || needsShield) && !enemyTooClose) {
    // Drop defensive wall first if we recently took damage and have mats
    if (
      now - brain.lastDamagedAt < 4.5 &&
      brain.panicBuildCooldown <= 0 &&
      hasMaterialsToBuild(bot, ctx.sandboxSettings.infiniteMaterials)
    ) {
      const threatPos = target?.position ?? brain.lastAttackerPos ?? storm.currentCenter;
      executePanicBuild(ctx, aiState, brain, bot, threatPos);
    }
    brain.state = 'heal_cover';
    brain.healKind = needsHp ? 'medkit' : 'shield';
    brain.healTimer = needsHp ? 2.2 : 1.6;
    brain.crouching = true;
    brain.desiredSpeed = 0;
    brain.moveDirX = 0;
    brain.moveDirZ = 0;
    ctx.events.emit('audio:play', { id: 'shield_drink', position: bot.position, volume: 0.45 });
    return;
  }

  // -------------------------------------------------------------------------
  // PRIORITY 5: Active Combat Engagement (Personality-Driven!)
  // -------------------------------------------------------------------------
  if (target) {
    const dx = target.position.x - bot.position.x;
    const dz = target.position.z - bot.position.z;
    const dist = Math.hypot(dx, dz);
    const hasLOS = targetThreat?.hasLineOfSight ?? false;

    // Proactive open-field panic build or rusher ramp-rush
    if (
      hasLOS &&
      dist > 10 &&
      dist < 62 &&
      brain.panicBuildCooldown <= 0 &&
      hasMaterialsToBuild(bot, ctx.sandboxSettings.infiniteMaterials)
    ) {
      if (profile.archetype === 'rusher' && brain.rampRushCooldown <= 0 && dist < 34) {
        executeRampRush(ctx, aiState, brain, bot, target.position);
        brain.state = 'ramp_rush';
      } else if (rng.next() < profile.panicBuildChance * 0.14) {
        executePanicBuild(ctx, aiState, brain, bot, target.position);
      }
    }

    brain.state = profile.archetype === 'rusher' && dist > 10 ? 'ramp_rush' : 'combat_engage';

    if (!hasLOS) {
      // Advance via waypoint graph toward last known position to re-acquire LOS
      const lastPos = targetThreat?.position ?? target.position;
      followPath(navGraph, brain, bot.position, lastPos, profile.sprintSpeed);
      return;
    }

    const dirX = dx / (dist || 1);
    const dirZ = dz / (dist || 1);
    const strafeX = -dirZ * brain.strafeDir;
    const strafeZ = dirX * brain.strafeDir;

    // Distance & archetype-specific combat movement
    if (profile.crouchAmbush && dist >= profile.optimalRangeMin && dist <= profile.optimalRangeMax) {
      // Camper (懒羊羊): crouches & ambushes with high accuracy!
      brain.crouching = true;
      bot.isAiming = true;
      brain.moveDirX = strafeX * 0.2;
      brain.moveDirZ = strafeZ * 0.2;
      brain.desiredSpeed = 1.1;
    } else if (dist > profile.optimalRangeMax) {
      // Close distance while weaving slightly
      brain.moveDirX = dirX * 0.85 + strafeX * 0.3;
      brain.moveDirZ = dirZ * 0.85 + strafeZ * 0.3;
      brain.desiredSpeed =
        profile.aggression > 0.8 ? profile.sprintSpeed : profile.runSpeed;
    } else if (dist < profile.optimalRangeMin) {
      // Backpedal + strafe to keep optimal range
      brain.moveDirX = -dirX * 0.6 + strafeX * 0.8;
      brain.moveDirZ = -dirZ * 0.6 + strafeZ * 0.8;
      brain.desiredSpeed = profile.runSpeed * 0.9;
    } else {
      // Sweet spot: strafe! Support archetype biases subtly toward nearest TDM ally
      let mx = strafeX;
      let mz = strafeZ;
      if (aiState.mode === 'tdm' && profile.squadCohesion >= 0.7) {
        const ally = findNearestFriendlyAlly(ctx, bot, 48);
        if (ally) {
          const adx = ally.position.x - bot.position.x;
          const adz = ally.position.z - bot.position.z;
          const ad = Math.hypot(adx, adz);
          if (ad > 16) {
            mx += (adx / ad) * 0.55;
            mz += (adz / ad) * 0.55;
          }
        }
      }
      const mLen = Math.hypot(mx, mz) || 1;
      brain.moveDirX = mx / mLen;
      brain.moveDirZ = mz / mLen;
      brain.desiredSpeed = profile.runSpeed * 0.82;
      bot.isAiming = dist > 26;
    }

    // Agile combat jumping (skirmisher / rusher jump-shot feel)
    if (
      brain.grounded &&
      brain.jumpCooldown <= 0 &&
      dist < 32 &&
      !brain.crouching &&
      rng.next() < profile.jumpProbability * 0.25
    ) {
      bot.velocity.y = 9.4;
      brain.grounded = false;
      brain.jumpCooldown = 1.6;
    }

    attemptFireAtTarget(ctx, aiState, brain, bot, target, dist, rng);
    return;
  }

  // -------------------------------------------------------------------------
  // PRIORITY 6: Loot Seeking (Battle Royale & under-geared bots)
  // -------------------------------------------------------------------------
  const wantsLoot =
    (aiState.mode === 'battle_royale' && (brain.weapons.length < 4 || brain.shields < 2)) ||
    bot.materials.wood < 60;

  if (wantsLoot) {
    const lootAnchor = findBestLootAnchor(ctx, aiState, brain, bot, storm);
    if (lootAnchor) {
      brain.state = 'loot_seek';
      brain.targetLootId = lootAnchor.id;
      const distToLoot = Math.hypot(
        lootAnchor.position.x - bot.position.x,
        lootAnchor.position.z - bot.position.z,
      );
      if (distToLoot <= 3.8) {
        collectLootAnchor(ctx, aiState, brain, bot, lootAnchor, rng);
      } else {
        followPath(navGraph, brain, bot.position, lootAnchor.position, profile.sprintSpeed * 0.92);
      }
      return;
    }
  }

  // -------------------------------------------------------------------------
  // PRIORITY 7: TDM Team Objective & Support Squad Escort
  // -------------------------------------------------------------------------
  if (aiState.mode === 'tdm') {
    brain.state = 'tdm_objective';

    // Support characters (美羊羊 / 暖羊羊) stick near faction teammates
    if (profile.squadCohesion >= 0.7) {
      const ally = findNearestFriendlyAlly(ctx, bot, 75);
      if (ally) {
        const dAlly = Math.hypot(ally.position.x - bot.position.x, ally.position.z - bot.position.z);
        if (dAlly > 14) {
          followPath(navGraph, brain, bot.position, ally.position, profile.runSpeed);
          return;
        }
      }
    }

    if (
      !brain.goalPos ||
      Math.hypot(brain.goalPos.x - bot.position.x, brain.goalPos.z - bot.position.z) < 8 ||
      brain.stateTimer > 22
    ) {
      brain.goalPos = pickTdmObjectivePos(bot, rng);
      brain.path = navGraph.findPath(bot.position, brain.goalPos);
      brain.pathIndex = 0;
      brain.stateTimer = 0;
    }
    followPath(navGraph, brain, bot.position, brain.goalPos, profile.runSpeed * 1.05);
    return;
  }

  // -------------------------------------------------------------------------
  // PRIORITY 8: Free-Roam POI Patrol
  // -------------------------------------------------------------------------
  brain.state = 'patrol';
  const arrivedAtGoal =
    !brain.goalPos ||
    Math.hypot(brain.goalPos.x - bot.position.x, brain.goalPos.z - bot.position.z) < 7.5 ||
    brain.stateTimer > 25;

  if (arrivedAtGoal) {
    const next = pickPatrolDestination(storm, rng);
    brain.goalPoiId = next.poiId;
    brain.goalPos = next.pos;
    brain.path = navGraph.findPath(bot.position, next.pos);
    brain.pathIndex = 0;
    brain.stateTimer = 0;
  }

  if (brain.goalPos) {
    followPath(navGraph, brain, bot.position, brain.goalPos, profile.runSpeed * 0.88);
  }
}
