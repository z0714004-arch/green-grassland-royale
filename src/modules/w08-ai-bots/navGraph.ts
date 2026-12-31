import {
  GOAT_VILLAGE_SITES,
  POI_ZONES,
  WOLF_CASTLE_SITES,
  WORLD_HALF,
  distanceToRiver,
  riverCenterZAtX,
  sampleTerrainHeight,
  type ICollisionRegistry,
  type POIId,
  type RaycastHit,
  type StormState,
  type Vec3,
} from '@contracts/index';
import type { SeededRandom } from '@core/index';
import type { BotBrain, NavNode, ObstacleAvoidanceResult } from './aiTypes';

const NON_SOLID_TAGS = new Set(['character', 'trigger', 'water', 'terrain']);

/**
 * Casts a ray that ignores non-solid colliders (character/trigger/water/terrain)
 * so LOS and obstacle avoidance only react to static/player buildings, props, and vehicles.
 */
export function raycastSolid(
  collisions: ICollisionRegistry,
  origin: Vec3,
  direction: Vec3,
  maxDistance: number,
  extraIgnoreIds?: Set<string>,
): RaycastHit | null {
  let ignore = extraIgnoreIds;
  for (let hop = 0; hop < 4; hop++) {
    const hit = collisions.raycast(origin, direction, maxDistance, ignore);
    if (!hit) return null;
    if (!NON_SOLID_TAGS.has(hit.collider.tag)) {
      return hit;
    }
    if (!ignore) {
      ignore = new Set<string>();
    } else if (ignore === extraIgnoreIds) {
      ignore = new Set<string>(extraIgnoreIds);
    }
    ignore.add(hit.collider.id);
  }
  return null;
}

interface RawNodeDef {
  id: string;
  x: number;
  z: number;
  poiId?: POIId;
  kind: NavNode['kind'];
}

export class GrasslandNavGraph {
  readonly nodes: NavNode[] = [];
  private readonly indexById = new Map<string, number>();

  constructor() {
    this.buildGraph();
  }

  private addNode(def: RawNodeDef): number {
    const index = this.nodes.length;
    const node: NavNode = {
      id: def.id,
      index,
      x: def.x,
      y: sampleTerrainHeight(def.x, def.z),
      z: def.z,
      poiId: def.poiId,
      kind: def.kind,
      neighbors: [],
    };
    this.nodes.push(node);
    this.indexById.set(def.id, index);
    return index;
  }

  private linkById(aId: string, bId: string): void {
    const a = this.indexById.get(aId);
    const b = this.indexById.get(bId);
    if (a === undefined || b === undefined || a === b) return;
    const nodeA = this.nodes[a]!;
    const nodeB = this.nodes[b]!;
    if (!nodeA.neighbors.includes(b)) nodeA.neighbors.push(b);
    if (!nodeB.neighbors.includes(a)) nodeB.neighbors.push(a);
  }

  private buildGraph(): void {
    // 1. All 8 canonical POI centers
    for (const poi of POI_ZONES) {
      this.addNode({
        id: `poi:${poi.id}`,
        x: poi.center.x,
        z: poi.center.z,
        poiId: poi.id,
        kind: poi.id === 'cliff_observatory' ? 'highground' : 'poi',
      });
    }

    // 2. Goat Village internal navigation hubs (prevents bots snagging on village walls)
    this.addNode({
      id: 'gv:gate',
      x: GOAT_VILLAGE_SITES.mainGate.x,
      z: GOAT_VILLAGE_SITES.mainGate.z,
      poiId: 'goat_village',
      kind: 'subsite',
    });
    this.addNode({
      id: 'gv:gate_outside',
      x: GOAT_VILLAGE_SITES.mainGate.x + 26,
      z: GOAT_VILLAGE_SITES.mainGate.z + 10,
      poiId: 'goat_village',
      kind: 'meadow',
    });
    this.addNode({
      id: 'gv:lab',
      x: GOAT_VILLAGE_SITES.slowyLab.x,
      z: GOAT_VILLAGE_SITES.slowyLab.z,
      poiId: 'goat_village',
      kind: 'subsite',
    });
    this.addNode({
      id: 'gv:school',
      x: GOAT_VILLAGE_SITES.school.x,
      z: GOAT_VILLAGE_SITES.school.z,
      poiId: 'goat_village',
      kind: 'subsite',
    });
    this.addNode({
      id: 'gv:south_exit',
      x: -175,
      z: -32,
      poiId: 'goat_village',
      kind: 'meadow',
    });

    // 3. Wolf Castle navigation hubs
    this.addNode({
      id: 'wc:drawbridge',
      x: WOLF_CASTLE_SITES.drawbridge.x,
      z: WOLF_CASTLE_SITES.drawbridge.z,
      poiId: 'wolf_castle',
      kind: 'subsite',
    });
    this.addNode({
      id: 'wc:approach_west',
      x: 128,
      z: 132,
      poiId: 'wolf_castle',
      kind: 'meadow',
    });
    this.addNode({
      id: 'wc:courtyard',
      x: WOLF_CASTLE_SITES.courtyard.x,
      z: WOLF_CASTLE_SITES.courtyard.z,
      poiId: 'wolf_castle',
      kind: 'subsite',
    });
    this.addNode({
      id: 'wc:tunnel_exit',
      x: WOLF_CASTLE_SITES.secretTunnelExit.x,
      z: WOLF_CASTLE_SITES.secretTunnelExit.z,
      poiId: 'wolf_castle',
      kind: 'subsite',
    });

    // 4. River Bridges & Crossings along Qingqing River
    const bridgeXs = [-130, 30, 145];
    for (let i = 0; i < bridgeXs.length; i++) {
      const bx = bridgeXs[i]!;
      const bz = riverCenterZAtX(bx);
      const tag = i === 0 ? 'west' : i === 1 ? 'market' : 'east';
      this.addNode({
        id: `bridge:${tag}:mid`,
        x: bx,
        z: bz,
        poiId: i === 1 ? 'river_market' : undefined,
        kind: 'bridge',
      });
      this.addNode({
        id: `bridge:${tag}:north`,
        x: bx - 18,
        z: bz - 28,
        kind: 'meadow',
      });
      this.addNode({
        id: `bridge:${tag}:south`,
        x: bx + 18,
        z: bz + 28,
        kind: 'meadow',
      });
      this.linkById(`bridge:${tag}:north`, `bridge:${tag}:mid`);
      this.linkById(`bridge:${tag}:mid`, `bridge:${tag}:south`);
    }

    // 5. Open Meadow & Ridge Transit Waypoints
    const meadowNodes: RawNodeDef[] = [
      { id: 'meadow:nw_cross', x: -95, z: -185, kind: 'meadow' },
      { id: 'meadow:north_ridge', x: 75, z: -220, kind: 'highground' },
      { id: 'meadow:mid_north', x: 35, z: -120, kind: 'meadow' },
      { id: 'meadow:mid_west', x: -135, z: 35, kind: 'meadow' },
      { id: 'meadow:sw_path', x: -140, z: 155, kind: 'meadow' },
      { id: 'meadow:south_mid', x: -45, z: 175, kind: 'meadow' },
      { id: 'meadow:se_valley', x: 110, z: 75, kind: 'meadow' },
      { id: 'meadow:east_forest', x: 205, z: -45, kind: 'meadow' },
    ];
    for (const def of meadowNodes) {
      this.addNode(def);
    }

    // 6. Curated Topological Edges connecting all 8 POIs, bridges, and meadow routes
    const edges: ReadonlyArray<readonly [string, string]> = [
      // Goat Village internal & exits
      ['poi:goat_village', 'gv:gate'],
      ['poi:goat_village', 'gv:lab'],
      ['poi:goat_village', 'gv:school'],
      ['poi:goat_village', 'gv:south_exit'],
      ['gv:gate', 'gv:gate_outside'],
      ['gv:lab', 'meadow:nw_cross'],
      ['gv:gate_outside', 'meadow:mid_north'],
      ['gv:gate_outside', 'poi:central_meadow'],
      ['gv:gate_outside', 'bridge:market:north'],
      ['gv:south_exit', 'meadow:mid_west'],
      ['gv:south_exit', 'poi:central_meadow'],

      // North corridor: Goat Village <-> Cliff Observatory <-> Mushroom Camp
      ['meadow:nw_cross', 'poi:cliff_observatory'],
      ['poi:cliff_observatory', 'meadow:north_ridge'],
      ['meadow:north_ridge', 'poi:mushroom_camp'],
      ['meadow:mid_north', 'poi:cliff_observatory'],
      ['meadow:mid_north', 'poi:mushroom_camp'],
      ['meadow:mid_north', 'bridge:market:north'],

      // Central Meadow & River Market & West Bridge
      ['poi:central_meadow', 'bridge:market:north'],
      ['poi:central_meadow', 'bridge:market:south'],
      ['poi:central_meadow', 'poi:river_market'],
      ['poi:central_meadow', 'meadow:mid_west'],
      ['poi:central_meadow', 'meadow:south_mid'],
      ['poi:river_market', 'bridge:market:mid'],
      ['poi:river_market', 'bridge:market:north'],
      ['poi:river_market', 'bridge:market:south'],
      ['meadow:mid_west', 'bridge:west:north'],
      ['bridge:west:south', 'meadow:sw_path'],
      ['meadow:mid_west', 'poi:windmill_farm'],
      ['poi:windmill_farm', 'meadow:sw_path'],
      ['meadow:sw_path', 'meadow:south_mid'],

      // South corridor: Windmill Farm <-> Wolf Outpost <-> Wolf Castle
      ['meadow:south_mid', 'poi:wolf_outpost'],
      ['poi:wolf_outpost', 'wc:tunnel_exit'],
      ['poi:wolf_outpost', 'wc:approach_west'],
      ['bridge:market:south', 'meadow:se_valley'],
      ['meadow:se_valley', 'wc:approach_west'],
      ['meadow:se_valley', 'poi:wolf_outpost'],
      ['meadow:se_valley', 'bridge:east:south'],

      // East corridor: Mushroom Camp <-> East Bridge <-> Wolf Castle
      ['poi:mushroom_camp', 'meadow:east_forest'],
      ['meadow:east_forest', 'bridge:east:north'],
      ['bridge:east:south', 'wc:approach_west'],
      ['meadow:east_forest', 'wc:approach_west'],

      // Wolf Castle internal
      ['wc:approach_west', 'wc:drawbridge'],
      ['wc:drawbridge', 'wc:courtyard'],
      ['wc:courtyard', 'poi:wolf_castle'],
      ['wc:tunnel_exit', 'wc:courtyard'],
      ['wc:tunnel_exit', 'wc:drawbridge'],
    ];

    for (const [a, b] of edges) {
      this.linkById(a, b);
    }
  }

  getNodeById(id: string): NavNode | undefined {
    const idx = this.indexById.get(id);
    return idx !== undefined ? this.nodes[idx] : undefined;
  }

  findNearestNode(pos: Vec3): NavNode {
    let best = this.nodes[0]!;
    let bestDistSq = Infinity;
    for (const node of this.nodes) {
      const dx = node.x - pos.x;
      const dz = node.z - pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = node;
      }
    }
    return best;
  }

  findSafeZoneNode(storm: StormState, preferredPos?: Vec3): NavNode {
    const safeR = Math.max(24, Math.min(storm.currentRadius, storm.nextRadius) * 0.78);
    const cx = storm.nextCenter.x;
    const cz = storm.nextCenter.z;

    let best: NavNode | null = null;
    let bestScore = Infinity;

    for (const node of this.nodes) {
      const distToSafe = Math.hypot(node.x - cx, node.z - cz);
      if (distToSafe > safeR) continue;
      const distToPref = preferredPos
        ? Math.hypot(node.x - preferredPos.x, node.z - preferredPos.z)
        : 0;
      const score = distToSafe * 0.65 + distToPref * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
    }

    if (best) return best;
    return this.findNearestNode(storm.nextCenter);
  }

  /**
   * A* pathfinding across the Grassland waypoint graph.
   */
  findPath(from: Vec3, to: Vec3): Vec3[] {
    const directDist = Math.hypot(to.x - from.x, to.z - from.z);
    if (directDist < 34) {
      return [{ x: to.x, y: sampleTerrainHeight(to.x, to.z), z: to.z }];
    }

    const startNode = this.findNearestNode(from);
    const goalNode = this.findNearestNode(to);
    if (startNode.index === goalNode.index) {
      return [{ x: to.x, y: sampleTerrainHeight(to.x, to.z), z: to.z }];
    }

    const nCount = this.nodes.length;
    const gScore = new Float32Array(nCount).fill(Infinity);
    const fScore = new Float32Array(nCount).fill(Infinity);
    const cameFrom = new Int32Array(nCount).fill(-1);
    const closed = new Uint8Array(nCount);
    const open: number[] = [startNode.index];

    gScore[startNode.index] = 0;
    fScore[startNode.index] = Math.hypot(goalNode.x - startNode.x, goalNode.z - startNode.z);

    let found = false;
    while (open.length > 0) {
      // Pick lowest fScore node from open set (small graph <= 50 nodes, linear scan is ultra fast)
      let bestOpenIdx = 0;
      let current = open[0]!;
      let bestF = fScore[current]!;
      for (let i = 1; i < open.length; i++) {
        const candidate = open[i]!;
        const f = fScore[candidate]!;
        if (f < bestF) {
          bestF = f;
          bestOpenIdx = i;
          current = candidate;
        }
      }

      if (current === goalNode.index) {
        found = true;
        break;
      }

      open.splice(bestOpenIdx, 1);
      closed[current] = 1;

      const curNode = this.nodes[current]!;
      const curG = gScore[current]!;

      for (const nbIdx of curNode.neighbors) {
        if (closed[nbIdx]) continue;
        const nb = this.nodes[nbIdx]!;
        const stepDist = Math.hypot(nb.x - curNode.x, nb.z - curNode.z);
        // Penalize deep water non-bridge transitions slightly
        const riverPenalty = nb.kind !== 'bridge' && distanceToRiver(nb.x, nb.z) < 12 ? 35 : 0;
        const tentativeG = curG + stepDist + riverPenalty;
        if (tentativeG < gScore[nbIdx]!) {
          cameFrom[nbIdx] = current;
          gScore[nbIdx] = tentativeG;
          fScore[nbIdx] = tentativeG + Math.hypot(goalNode.x - nb.x, goalNode.z - nb.z);
          if (!open.includes(nbIdx)) {
            open.push(nbIdx);
          }
        }
      }
    }

    const waypoints: Vec3[] = [];
    if (found) {
      const chain: NavNode[] = [];
      let cur = goalNode.index;
      while (cur !== -1) {
        chain.push(this.nodes[cur]!);
        cur = cameFrom[cur]!;
      }
      chain.reverse();
      // Skip first node if we are already very close to it or moving away from it
      const startIdx =
        chain.length > 1 && Math.hypot(chain[0]!.x - from.x, chain[0]!.z - from.z) < 16 ? 1 : 0;
      for (let i = startIdx; i < chain.length; i++) {
        const node = chain[i]!;
        waypoints.push({ x: node.x, y: node.y, z: node.z });
      }
    }

    const finalTarget: Vec3 = { x: to.x, y: sampleTerrainHeight(to.x, to.z), z: to.z };
    const last = waypoints[waypoints.length - 1];
    if (!last || Math.hypot(last.x - finalTarget.x, last.z - finalTarget.z) > 6) {
      waypoints.push(finalTarget);
    }
    return waypoints;
  }
}

/**
 * Local raycast obstacle avoidance + low-obstacle auto-jump detection.
 * Prevents bots from snagging on Goat Village fences, Wolf Castle rocks, or player walls.
 */
export function computeObstacleAvoidance(
  collisions: ICollisionRegistry,
  pos: Vec3,
  desiredDirX: number,
  desiredDirZ: number,
  avoidYawOffset: number,
): ObstacleAvoidanceResult {
  const len = Math.hypot(desiredDirX, desiredDirZ);
  if (len < 1e-4) {
    return { steerX: 0, steerZ: 0, blockedAhead: false, shouldJump: false };
  }

  let dirX = desiredDirX / len;
  let dirZ = desiredDirZ / len;

  // Apply active stuck-recovery yaw deflection if any
  if (Math.abs(avoidYawOffset) > 0.01) {
    const cosA = Math.cos(avoidYawOffset);
    const sinA = Math.sin(avoidYawOffset);
    const rx = dirX * cosA + dirZ * sinA;
    const rz = -dirX * sinA + dirZ * cosA;
    dirX = rx;
    dirZ = rz;
  }

  const kneeOrigin: Vec3 = { x: pos.x, y: pos.y + 0.85, z: pos.z };
  const headOrigin: Vec3 = { x: pos.x, y: pos.y + 2.05, z: pos.z };
  const forwardDir: Vec3 = { x: dirX, y: 0, z: dirZ };

  const centerHit = raycastSolid(collisions, kneeOrigin, forwardDir, 3.0);
  if (!centerHit) {
    // Also check steep terrain step ahead
    const aheadX = Math.max(-WORLD_HALF + 12, Math.min(WORLD_HALF - 12, pos.x + dirX * 2.0));
    const aheadZ = Math.max(-WORLD_HALF + 12, Math.min(WORLD_HALF - 12, pos.z + dirZ * 2.0));
    const aheadY = sampleTerrainHeight(aheadX, aheadZ);
    const stepUp = aheadY - pos.y;
    const shouldJump = stepUp > 0.85 && stepUp < 2.4;
    return { steerX: dirX, steerZ: dirZ, blockedAhead: false, shouldJump };
  }

  // Check if obstacle is low enough to vault/jump over (fences, crates, low ledges)
  const highHit = raycastSolid(collisions, headOrigin, forwardDir, 3.0);
  const obstacleHeight = centerHit.collider.aabb.maxY - pos.y;
  if (!highHit && obstacleHeight > 0.25 && obstacleHeight <= 1.85) {
    return { steerX: dirX, steerZ: dirZ, blockedAhead: false, shouldJump: true };
  }

  // Probe left (+42 deg) and right (-42 deg) feelers to steer around wall/rock
  const angle = 0.74;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const leftDir: Vec3 = {
    x: dirX * cos + dirZ * sin,
    y: 0,
    z: -dirX * sin + dirZ * cos,
  };
  const rightDir: Vec3 = {
    x: dirX * cos - dirZ * sin,
    y: 0,
    z: dirX * sin + dirZ * cos,
  };

  const leftHit = raycastSolid(collisions, kneeOrigin, leftDir, 3.6);
  const rightHit = raycastSolid(collisions, kneeOrigin, rightDir, 3.6);

  const leftClear = leftHit ? leftHit.distance : 99;
  const rightClear = rightHit ? rightHit.distance : 99;

  if (leftClear > rightClear && leftClear > 1.2) {
    return { steerX: leftDir.x, steerZ: leftDir.z, blockedAhead: true, shouldJump: false };
  }
  if (rightClear >= leftClear && rightClear > 1.2) {
    return { steerX: rightDir.x, steerZ: rightDir.z, blockedAhead: true, shouldJump: false };
  }

  // Both forward diagonals are blocked: slide along wall normal + jump!
  const nx = centerHit.normal.x;
  const nz = centerHit.normal.z;
  const tangentX = -nz;
  const tangentZ = nx;
  const tLen = Math.hypot(tangentX, tangentZ);
  if (tLen > 0.1) {
    return {
      steerX: tangentX / tLen,
      steerZ: tangentZ / tLen,
      blockedAhead: true,
      shouldJump: true,
    };
  }

  return { steerX: -dirX, steerZ: -dirZ, blockedAhead: true, shouldJump: true };
}

/**
 * Monitors horizontal progress when a bot intends to move.
 * If stuck against a wall or prop for >= 0.55s, triggers jump + lateral steering detour
 * so recovery reliably occurs well within 1.5s.
 */
export function updateStuckRecovery(
  brain: BotBrain,
  pos: Vec3,
  dt: number,
  rng: SeededRandom,
): boolean {
  if (brain.avoidTimer > 0) {
    brain.avoidTimer = Math.max(0, brain.avoidTimer - dt);
    if (brain.avoidTimer === 0) {
      brain.avoidYawOffset = 0;
    }
  }

  const wantsToMove =
    brain.desiredSpeed > 1.2 &&
    !brain.crouching &&
    brain.state !== 'heal_cover' &&
    brain.state !== 'glide_drop';

  if (!wantsToMove) {
    brain.stuckTimer = 0;
    brain.lastProgressPos.x = pos.x;
    brain.lastProgressPos.y = pos.y;
    brain.lastProgressPos.z = pos.z;
    return false;
  }

  const moved = Math.hypot(pos.x - brain.lastProgressPos.x, pos.z - brain.lastProgressPos.z);
  if (moved >= 0.6) {
    brain.stuckTimer = 0;
    brain.lastProgressPos.x = pos.x;
    brain.lastProgressPos.y = pos.y;
    brain.lastProgressPos.z = pos.z;
    return false;
  }

  brain.stuckTimer += dt;
  if (brain.stuckTimer >= 0.55) {
    brain.stuckTimer = 0;
    brain.stuckRecoveryCount += 1;
    const sign = brain.stuckRecoveryCount % 2 === 0 ? 1 : -1;
    brain.avoidYawOffset = sign * rng.range(Math.PI * 0.48, Math.PI * 0.85);
    brain.avoidTimer = 0.85;
    // Drop current blocked waypoint if more remain so bot smoothly routes around
    if (brain.path.length > 0 && brain.pathIndex < brain.path.length - 1) {
      brain.pathIndex += 1;
    }
    brain.lastProgressPos.x = pos.x;
    brain.lastProgressPos.y = pos.y;
    brain.lastProgressPos.z = pos.z;
    return true;
  }

  return false;
}
