import {
  BUILD_GRID_HEIGHT,
  BUILD_GRID_SIZE,
  type AABB,
  type BuildPieceState,
} from '@contracts/index';
import { computePieceOuterAABB, getPieceWorldTransform } from './gridMath';

export const COLLAPSE_HOP_DELAY_SEC = 0.12;
const CONTACT_TOLERANCE = 0.22;
const MIN_SHARED_SPAN = 0.5;

function sampleRampSlopeY(
  ramp: Pick<BuildPieceState, 'gridX' | 'gridY' | 'gridZ' | 'rotationQuarter'>,
  worldX: number,
  worldZ: number,
): number {
  const { center, baseY } = getPieceWorldTransform(
    'ramp',
    ramp.gridX,
    ramp.gridY,
    ramp.gridZ,
    ramp.rotationQuarter,
  );
  const half = BUILD_GRID_SIZE / 2;
  const dx = worldX - center.x;
  const dz = worldZ - center.z;
  // Local forward (-Z) is the high edge; local +Z is the low edge.
  // Project (dx, dz) onto world forward (-sin(rotY), -cos(rotY)):
  let forwardProj = 0;
  if (ramp.rotationQuarter === 0) forwardProj = -dz;
  else if (ramp.rotationQuarter === 1) forwardProj = -dx;
  else if (ramp.rotationQuarter === 2) forwardProj = dz;
  else forwardProj = dx;

  const t = Math.max(0, Math.min(1, (forwardProj + half) / BUILD_GRID_SIZE));
  return baseY + t * BUILD_GRID_HEIGHT;
}

function rampContactsBox(
  ramp: Pick<BuildPieceState, 'gridX' | 'gridY' | 'gridZ' | 'rotationQuarter'>,
  otherBox: AABB,
  rampBox: AABB,
): boolean {
  // Find clamped contact midpoint between rampBox and otherBox
  const cx = Math.max(rampBox.minX, Math.min(rampBox.maxX, (otherBox.minX + otherBox.maxX) * 0.5));
  const cz = Math.max(rampBox.minZ, Math.min(rampBox.maxZ, (otherBox.minZ + otherBox.maxZ) * 0.5));
  const slopeY = sampleRampSlopeY(ramp, cx, cz);

  // Side edges of a ramp span diagonally along its stringers, so walls on side edges always connect
  const half = BUILD_GRID_SIZE / 2;
  const { center } = getPieceWorldTransform(
    'ramp',
    ramp.gridX,
    ramp.gridY,
    ramp.gridZ,
    ramp.rotationQuarter,
  );
  const sideDist =
    ramp.rotationQuarter === 0 || ramp.rotationQuarter === 2
      ? Math.abs(cx - center.x)
      : Math.abs(cz - center.z);
  if (sideDist >= half - 0.35 && otherBox.maxY - otherBox.minY >= 1.5) {
    return true;
  }

  return slopeY >= otherBox.minY - 0.65 && slopeY <= otherBox.maxY + 0.65;
}

/**
 * Determines whether two build pieces physically touch along a shared 1D edge or 2D face.
 * Rejects kitty-corner 0D point-only touches and false vertical ramp overhangs.
 */
export function arePiecesConnected(a: BuildPieceState, b: BuildPieceState): boolean {
  if (a.id === b.id) return false;
  // Fast grid Manhattan prune
  if (
    Math.abs(a.gridX - b.gridX) > 2 ||
    Math.abs(a.gridY - b.gridY) > 2 ||
    Math.abs(a.gridZ - b.gridZ) > 2
  ) {
    return false;
  }

  const boxA = computePieceOuterAABB(a);
  const boxB = computePieceOuterAABB(b);

  const overlapX = Math.min(boxA.maxX, boxB.maxX) - Math.max(boxA.minX, boxB.minX);
  const overlapY = Math.min(boxA.maxY, boxB.maxY) - Math.max(boxA.minY, boxB.minY);
  const overlapZ = Math.min(boxA.maxZ, boxB.maxZ) - Math.max(boxA.minZ, boxB.minZ);

  if (
    overlapX < -CONTACT_TOLERANCE ||
    overlapY < -CONTACT_TOLERANCE ||
    overlapZ < -CONTACT_TOLERANCE
  ) {
    return false;
  }

  const maxOverlap = Math.max(overlapX, overlapY, overlapZ);
  if (maxOverlap < MIN_SHARED_SPAN) {
    return false;
  }

  if (a.kind === 'ramp' && b.kind !== 'ramp') {
    return rampContactsBox(a, boxB, boxA);
  }
  if (b.kind === 'ramp' && a.kind !== 'ramp') {
    return rampContactsBox(b, boxA, boxB);
  }

  return true;
}

export interface PendingCollapseEntry {
  pieceId: string;
  remainingSec: number;
  hopDistance: number;
}

/**
 * Maintains structural adjacency between build pieces and computes BFS support reachability
 * from grounded anchors. Disconnected floating islands cascade-collapse hop-by-hop (0.12s/hop).
 */
export class StructuralSupportGraph {
  private readonly adjacency = new Map<string, Set<string>>();
  private readonly pendingCollapse = new Map<string, PendingCollapseEntry>();

  addPiece(piece: BuildPieceState, allPieces: ReadonlyMap<string, BuildPieceState>): void {
    let myNeighbors = this.adjacency.get(piece.id);
    if (!myNeighbors) {
      myNeighbors = new Set<string>();
      this.adjacency.set(piece.id, myNeighbors);
    }

    for (const [otherId, other] of allPieces) {
      if (otherId === piece.id) continue;
      if (arePiecesConnected(piece, other)) {
        myNeighbors.add(otherId);
        let otherSet = this.adjacency.get(otherId);
        if (!otherSet) {
          otherSet = new Set<string>();
          this.adjacency.set(otherId, otherSet);
        }
        otherSet.add(piece.id);
      }
    }

    // If newly placed piece rescues any pending collapse island, re-validate support
    if (this.pendingCollapse.size > 0) {
      const supported = this.findSupportedPieceIds(allPieces);
      for (const id of supported) {
        this.pendingCollapse.delete(id);
      }
    }
  }

  /**
   * Removes a destroyed piece from the graph, runs BFS from grounded pieces, and queues
   * all newly disconnected pieces for cascading collapse ordered by hop distance.
   */
  removePieceAndQueueCollapse(
    removedId: string,
    remainingPieces: ReadonlyMap<string, BuildPieceState>,
  ): PendingCollapseEntry[] {
    this.pendingCollapse.delete(removedId);

    const formerNeighbors = [...(this.adjacency.get(removedId) ?? [])];
    for (const nb of formerNeighbors) {
      this.adjacency.get(nb)?.delete(removedId);
    }
    this.adjacency.delete(removedId);

    const supported = this.findSupportedPieceIds(remainingPieces);

    // Find unsupported pieces and compute hop distance from the break point via BFS
    const unsupported = new Set<string>();
    for (const id of remainingPieces.keys()) {
      if (!supported.has(id)) {
        unsupported.add(id);
      }
    }

    if (unsupported.size === 0) {
      return [];
    }

    const hopMap = new Map<string, number>();
    const queue: string[] = [];

    for (const nb of formerNeighbors) {
      if (unsupported.has(nb) && !hopMap.has(nb)) {
        hopMap.set(nb, 1);
        queue.push(nb);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++]!;
      const currHop = hopMap.get(curr) ?? 1;
      const neighbors = this.adjacency.get(curr);
      if (!neighbors) continue;
      for (const next of neighbors) {
        if (unsupported.has(next) && !hopMap.has(next)) {
          hopMap.set(next, currHop + 1);
          queue.push(next);
        }
      }
    }

    const newlyQueued: PendingCollapseEntry[] = [];
    for (const id of unsupported) {
      const hop = hopMap.get(id) ?? 1;
      const delay = hop * COLLAPSE_HOP_DELAY_SEC;
      const existing = this.pendingCollapse.get(id);
      if (!existing || delay < existing.remainingSec) {
        const entry: PendingCollapseEntry = {
          pieceId: id,
          remainingSec: delay,
          hopDistance: hop,
        };
        this.pendingCollapse.set(id, entry);
        newlyQueued.push(entry);
      }
    }

    return newlyQueued;
  }

  /**
   * Runs BFS from every grounded anchor piece and returns the set of all supported piece IDs.
   */
  findSupportedPieceIds(pieces: ReadonlyMap<string, BuildPieceState>): Set<string> {
    const visited = new Set<string>();
    const queue: string[] = [];

    for (const [id, piece] of pieces) {
      if (piece.isGrounded) {
        visited.add(id);
        queue.push(id);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++]!;
      const neighbors = this.adjacency.get(curr);
      if (!neighbors) continue;
      for (const next of neighbors) {
        if (!visited.has(next) && pieces.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    return visited;
  }

  /**
   * Advances collapse timers by dt and returns piece IDs ready to crumble this frame.
   */
  stepCollapseQueue(dt: number): string[] {
    const ready: string[] = [];
    for (const [id, entry] of this.pendingCollapse) {
      entry.remainingSec -= dt;
      if (entry.remainingSec <= 1e-6) {
        ready.push(id);
      }
    }
    for (const id of ready) {
      this.pendingCollapse.delete(id);
      const neighbors = this.adjacency.get(id);
      if (neighbors) {
        for (const nb of neighbors) {
          this.adjacency.get(nb)?.delete(id);
        }
      }
      this.adjacency.delete(id);
    }
    return ready;
  }

  getNeighbors(pieceId: string): ReadonlySet<string> {
    return this.adjacency.get(pieceId) ?? new Set<string>();
  }

  getPendingCollapseCount(): number {
    return this.pendingCollapse.size;
  }

  isPendingCollapse(pieceId: string): boolean {
    return this.pendingCollapse.has(pieceId);
  }

  clear(): void {
    this.adjacency.clear();
    this.pendingCollapse.clear();
  }
}
