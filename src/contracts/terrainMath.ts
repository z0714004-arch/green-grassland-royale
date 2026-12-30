import type { BiomeId, Vec3 } from './types';
import { POI_ZONES, WATER_LEVEL, WORLD_HALF } from './worldAtlas';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic centerline Z of Qingqing River for a given X.
 * Separates Goat Village (NW) from Wolf Castle (SE).
 */
export function riverCenterZAtX(x: number): number {
  return -0.78 * x + 36 * Math.sin(x * 0.011) + 18 * Math.cos(x * 0.023);
}

export function distanceToRiver(x: number, z: number): number {
  const rz = riverCenterZAtX(x);
  return Math.abs(z - rz) * 0.78;
}

export function isInRiver(x: number, z: number): boolean {
  return distanceToRiver(x, z) < 16;
}

function baseHills(x: number, z: number): number {
  const broad =
    Math.sin(x * 0.009) * Math.cos(z * 0.008) * 11 +
    Math.sin((x + z) * 0.0055) * 7.5;
  const medium =
    Math.sin(x * 0.027 + 1.2) * Math.sin(z * 0.025 - 0.7) * 3.2;
  const detail = Math.cos(x * 0.075) * Math.sin(z * 0.071) * 0.75;

  // Raise Wolf Crag quadrant (SE) naturally higher & craggier
  const wolfFactor = smoothstep(40, 260, x) * smoothstep(20, 220, z);
  const crag = wolfFactor * (10 + Math.abs(Math.sin(x * 0.05) * Math.cos(z * 0.05)) * 6);

  // Island rim rises slightly into natural boundary ridges near +-460..500
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const rim = smoothstep(WORLD_HALF - 75, WORLD_HALF - 10, edgeDist) * 28;

  return 5.5 + broad + medium + detail + crag + rim;
}

/**
 * Deterministic terrain elevation at any world (x, z).
 * FROZEN contract: W01 renders it; W02/W03 place landmarks on it; W05/W06/W08 query it.
 */
export function sampleTerrainHeight(x: number, z: number): number {
  let h = baseHills(x, z);

  // Carve Qingqing River channel (except slightly raised ford near river_market)
  const riverDist = distanceToRiver(x, z);
  if (riverDist < 34) {
    const riverBlend = 1 - smoothstep(10, 34, riverDist);
    const riverbedY = WATER_LEVEL - 2.6;
    h = h * (1 - riverBlend) + riverbedY * riverBlend;
  }

  // Flatten and blend every POI plateau deterministically
  for (const poi of POI_ZONES) {
    const dx = x - poi.center.x;
    const dz = z - poi.center.z;
    const dist = Math.hypot(dx, dz);
    if (dist < poi.blendRadius) {
      if (dist <= poi.flatRadius) {
        // Keep river carving visible inside river_market if directly on river
        if (poi.id === 'river_market' && riverDist < 14) {
          h = Math.min(h, poi.targetElevation);
        } else {
          return poi.targetElevation;
        }
      } else {
        const t = 1 - smoothstep(poi.flatRadius, poi.blendRadius, dist);
        h = h * (1 - t) + poi.targetElevation * t;
      }
    }
  }

  return h;
}

export function sampleTerrainNormal(x: number, z: number, eps = 0.75): Vec3 {
  const hL = sampleTerrainHeight(x - eps, z);
  const hR = sampleTerrainHeight(x + eps, z);
  const hD = sampleTerrainHeight(x, z - eps);
  const hU = sampleTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function sampleBiome(x: number, z: number): BiomeId {
  if (distanceToRiver(x, z) < 18) return 'river';
  for (const poi of POI_ZONES) {
    if (Math.hypot(x - poi.center.x, z - poi.center.z) <= poi.blendRadius * 0.85) {
      return poi.biome;
    }
  }
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > WORLD_HALF - 75) return 'cliff';
  if (x > 90 && z > 60) return 'wolf_crag';
  if (x > 70 && z < -80) return 'forest';
  return 'meadow';
}
