import type {
  AABB,
  ColliderEntry,
  ICollisionRegistry,
  RaycastHit,
  Vec3,
} from '@contracts/index';

const CELL_SIZE = 16;

function aabbIntersects(a: AABB, b: AABB): boolean {
  return (
    a.minX <= b.maxX &&
    a.maxX >= b.minX &&
    a.minY <= b.maxY &&
    a.maxY >= b.minY &&
    a.minZ <= b.maxZ &&
    a.maxZ >= b.minZ
  );
}

function raycastAABB(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  box: AABB,
): { dist: number; normal: Vec3 } | null {
  let tmin = 0;
  let tmax = maxDist;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  const axes: Array<['x' | 'y' | 'z', number, number]> = [
    ['x', box.minX, box.maxX],
    ['y', box.minY, box.maxY],
    ['z', box.minZ, box.maxZ],
  ];

  for (const [axis, bmin, bmax] of axes) {
    const o = origin[axis];
    const d = dir[axis];
    if (Math.abs(d) < 1e-8) {
      if (o < bmin || o > bmax) return null;
      continue;
    }
    const invD = 1 / d;
    let t1 = (bmin - o) * invD;
    let t2 = (bmax - o) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = axis === 'x' ? sign : 0;
      ny = axis === 'y' ? sign : 0;
      nz = axis === 'z' ? sign : 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (tmin < 0 || tmin > maxDist) return null;
  return { dist: tmin, normal: { x: nx, y: ny, z: nz } };
}

export class CollisionRegistry implements ICollisionRegistry {
  private readonly entries = new Map<string, ColliderEntry>();
  private readonly grid = new Map<string, Set<string>>();
  private readonly entryCells = new Map<string, string[]>();

  private cellsForAABB(aabb: AABB): string[] {
    const minCX = Math.floor(aabb.minX / CELL_SIZE);
    const maxCX = Math.floor(aabb.maxX / CELL_SIZE);
    const minCZ = Math.floor(aabb.minZ / CELL_SIZE);
    const maxCZ = Math.floor(aabb.maxZ / CELL_SIZE);
    const keys: string[] = [];
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        keys.push(`${cx},${cz}`);
      }
    }
    return keys;
  }

  register(entry: ColliderEntry): void {
    if (this.entries.has(entry.id)) {
      this.unregister(entry.id);
    }
    this.entries.set(entry.id, entry);
    const cells = this.cellsForAABB(entry.aabb);
    this.entryCells.set(entry.id, cells);
    for (const key of cells) {
      let bucket = this.grid.get(key);
      if (!bucket) {
        bucket = new Set();
        this.grid.set(key, bucket);
      }
      bucket.add(entry.id);
    }
  }

  unregister(id: string): void {
    this.entries.delete(id);
    const cells = this.entryCells.get(id);
    if (cells) {
      for (const key of cells) {
        const bucket = this.grid.get(key);
        bucket?.delete(id);
        if (bucket && bucket.size === 0) {
          this.grid.delete(key);
        }
      }
      this.entryCells.delete(id);
    }
  }

  get(id: string): ColliderEntry | undefined {
    return this.entries.get(id);
  }

  damageCollider(id: string, amount: number): { destroyed: boolean; remainingHp: number } {
    const entry = this.entries.get(id);
    if (!entry || !entry.destructible || entry.hp === undefined) {
      return { destroyed: false, remainingHp: entry?.hp ?? Infinity };
    }
    entry.hp = Math.max(0, entry.hp - Math.max(0, amount));
    if (entry.hp <= 0) {
      this.unregister(id);
      return { destroyed: true, remainingHp: 0 };
    }
    return { destroyed: false, remainingHp: entry.hp };
  }

  queryAABB(bounds: AABB): ColliderEntry[] {
    const seen = new Set<string>();
    const results: ColliderEntry[] = [];
    for (const key of this.cellsForAABB(bounds)) {
      const bucket = this.grid.get(key);
      if (!bucket) continue;
      for (const id of bucket) {
        if (seen.has(id)) continue;
        seen.add(id);
        const entry = this.entries.get(id);
        if (entry && aabbIntersects(bounds, entry.aabb)) {
          results.push(entry);
        }
      }
    }
    return results;
  }

  raycast(
    origin: Vec3,
    direction: Vec3,
    maxDistance: number,
    ignoreIds?: Set<string>,
  ): RaycastHit | null {
    const len = Math.hypot(direction.x, direction.y, direction.z) || 1;
    const dir: Vec3 = { x: direction.x / len, y: direction.y / len, z: direction.z / len };
    const endX = origin.x + dir.x * maxDistance;
    const endY = origin.y + dir.y * maxDistance;
    const endZ = origin.z + dir.z * maxDistance;
    const rayBounds: AABB = {
      minX: Math.min(origin.x, endX) - 1,
      maxX: Math.max(origin.x, endX) + 1,
      minY: Math.min(origin.y, endY) - 1,
      maxY: Math.max(origin.y, endY) + 1,
      minZ: Math.min(origin.z, endZ) - 1,
      maxZ: Math.max(origin.z, endZ) + 1,
    };

    const candidates = this.queryAABB(rayBounds);
    let best: RaycastHit | null = null;
    for (const collider of candidates) {
      if (ignoreIds?.has(collider.id)) continue;
      const hit = raycastAABB(origin, dir, best ? best.distance : maxDistance, collider.aabb);
      if (hit) {
        best = {
          collider,
          distance: hit.dist,
          normal: hit.normal,
          point: {
            x: origin.x + dir.x * hit.dist,
            y: origin.y + dir.y * hit.dist,
            z: origin.z + dir.z * hit.dist,
          },
        };
      }
    }
    return best;
  }

  getAll(): readonly ColliderEntry[] {
    return [...this.entries.values()];
  }
}
