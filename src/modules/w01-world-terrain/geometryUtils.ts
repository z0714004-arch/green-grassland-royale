import * as THREE from 'three';
import { POI_ZONES, type POIZone } from '@contracts/index';

/**
 * Merges an array of BufferGeometries (converting indexed -> non-indexed if needed)
 * into a single BufferGeometry to keep draw calls tightly budgeted.
 * Preserves position, normal, uv, and optional vertex color attributes.
 */
export function mergeBufferGeometries(
  geometries: readonly THREE.BufferGeometry[],
): THREE.BufferGeometry {
  if (geometries.length === 0) {
    return new THREE.BufferGeometry();
  }

  const normalized: THREE.BufferGeometry[] = [];
  let totalVerts = 0;
  let hasUv = true;
  let hasColor = false;

  for (const src of geometries) {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    if (!pos || pos.count === 0) {
      g.dispose();
      continue;
    }
    if (!g.getAttribute('uv')) {
      hasUv = false;
    }
    if (g.getAttribute('color')) {
      hasColor = true;
    }
    totalVerts += pos.count;
    normalized.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;

  let offset = 0;
  for (const g of normalized) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const norm = g.getAttribute('normal') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const col = g.getAttribute('color') as THREE.BufferAttribute | undefined;

    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);

      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);

      if (uvs && uv) {
        const i2 = (offset + i) * 2;
        uvs[i2] = uv.getX(i);
        uvs[i2 + 1] = uv.getY(i);
      }

      if (colors) {
        if (col) {
          colors[i3] = col.getX(i);
          colors[i3 + 1] = col.getY(i);
          colors[i3 + 2] = col.getZ(i);
        } else {
          colors[i3] = 1;
          colors[i3 + 1] = 1;
          colors[i3 + 2] = 1;
        }
      }
    }

    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/**
 * Stamps uniform vertex colors onto a BufferGeometry so multi-colored sub-parts
 * can be merged into a single draw call.
 */
export function tintGeometry(
  geo: THREE.BufferGeometry,
  hexOrColor: number | string | THREE.Color,
): THREE.BufferGeometry {
  const col =
    hexOrColor instanceof THREE.Color ? hexOrColor : new THREE.Color(hexOrColor);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/**
 * Safely creates a procedural CanvasTexture; returns null cleanly in headless/jsdom
 * environments where 2D canvas context is unavailable.
 */
export function createProceduralCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options?: {
    repeatX?: number;
    repeatY?: number;
    wrap?: THREE.Wrapping;
    srgb?: boolean;
  },
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return null;
  }
  let canvas: HTMLCanvasElement;
  try {
    canvas = document.createElement('canvas');
  } catch {
    return null;
  }
  canvas.width = width;
  canvas.height = height;
  let ctx2d: CanvasRenderingContext2D | null = null;
  try {
    ctx2d = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx2d) return null;

  draw(ctx2d, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  const wrap = options?.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (options?.repeatX !== undefined || options?.repeatY !== undefined) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  if (options?.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Checks whether (x, z) falls inside ANY POI's flatRadius (+ optional safety margin).
 */
export function isInsideAnyPOIFlatRadius(
  x: number,
  z: number,
  margin = 0,
): boolean {
  for (const poi of POI_ZONES) {
    const dx = x - poi.center.x;
    const dz = z - poi.center.z;
    const r = poi.flatRadius + margin;
    if (dx * dx + dz * dz <= r * r) {
      return true;
    }
  }
  return false;
}

/**
 * Returns the nearest POI zone and signed distance from its flatRadius boundary
 * (negative means strictly inside flatRadius).
 */
export function nearestPOIFlatMargin(
  x: number,
  z: number,
): { poi: POIZone; margin: number } {
  let bestPoi = POI_ZONES[0]!;
  let bestMargin = Infinity;
  for (const poi of POI_ZONES) {
    const dist = Math.hypot(x - poi.center.x, z - poi.center.z);
    const margin = dist - poi.flatRadius;
    if (margin < bestMargin) {
      bestMargin = margin;
      bestPoi = poi;
    }
  }
  return { poi: bestPoi, margin: bestMargin };
}

/**
 * Checks whether (x, z) lies inside Goat Village or Wolf Castle reservedBounds.
 */
export function isInsideMajorPOIReservedBounds(
  x: number,
  z: number,
  margin = 0,
): boolean {
  for (const poi of POI_ZONES) {
    if (poi.id !== 'goat_village' && poi.id !== 'wolf_castle') continue;
    const b = poi.reservedBounds;
    if (
      x >= b.minX - margin &&
      x <= b.maxX + margin &&
      z >= b.minZ - margin &&
      z <= b.maxZ + margin
    ) {
      return true;
    }
  }
  return false;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
