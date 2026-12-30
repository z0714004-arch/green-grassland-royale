import * as THREE from 'three';

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

export interface StylizedMatOptions {
  color: string | number;
  roughness?: number;
  metalness?: number;
  emissive?: string | number;
  emissiveIntensity?: number;
  flatShading?: boolean;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

/**
 * Shared stylized cartoon-PBR material cache to keep visual language unified
 * and minimize shader compilations across all 10 parallel modules.
 */
export function getStylizedMaterial(
  key: string,
  options: StylizedMatOptions,
): THREE.MeshStandardMaterial {
  const existing = materialCache.get(key);
  if (existing) return existing;

  const mat = new THREE.MeshStandardMaterial({
    color: options.color,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.06,
    emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    flatShading: options.flatShading ?? false,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
  });
  materialCache.set(key, mat);
  return mat;
}

export function createStripedCanvasTexture(
  baseHex: string,
  accentHex: string,
  stripes = 8,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = accentHex;
  const step = 128 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillRect(0, i * step, 128, Math.max(2, step * 0.22));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
