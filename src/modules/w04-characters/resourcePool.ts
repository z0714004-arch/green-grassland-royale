import * as THREE from 'three';
import { getStylizedMaterial, type StylizedMatOptions } from '@core/index';

/**
 * Shared geometry & material cache for Window 04 (Characters).
 * Ensures 30+ simultaneous character rigs reuse BufferGeometries, CanvasTextures,
 * and static stylized materials with zero redundant GPU allocations.
 */
const geometryCache = new Map<string, THREE.BufferGeometry>();

export function getSharedGeometry(
  key: string,
  factory: () => THREE.BufferGeometry,
): THREE.BufferGeometry {
  const existing = geometryCache.get(key);
  if (existing) return existing;
  const geom = factory();
  geometryCache.set(key, geom);
  return geom;
}

export function getW04Material(
  key: string,
  options: StylizedMatOptions,
): THREE.MeshStandardMaterial {
  return getStylizedMaterial(`w04-${key}`, options);
}

/**
 * Per-instance material tracker for materials that need independent runtime
 * animation (such as hit-flash emissive tint, shield shimmer, or Slowy's
 * wisdom-grass glow) without mutating shared module-level materials.
 */
export interface InstanceMaterialTracker {
  readonly disposableMaterials: THREE.MeshStandardMaterial[];
  readonly flashMaterials: THREE.MeshStandardMaterial[];
  createFlashMaterial(options: {
    color: string | number;
    roughness?: number;
    metalness?: number;
    map?: THREE.Texture | null;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    emissive?: string | number;
    emissiveIntensity?: number;
  }): THREE.MeshStandardMaterial;
  createAnimatedMaterial(options: {
    color: string | number;
    roughness?: number;
    metalness?: number;
    emissive?: string | number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
  }): THREE.MeshStandardMaterial;
  disposeAll(): void;
}

export function createInstanceMaterialTracker(): InstanceMaterialTracker {
  const disposableMaterials: THREE.MeshStandardMaterial[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  return {
    disposableMaterials,
    flashMaterials,
    createFlashMaterial(options) {
      const mat = new THREE.MeshStandardMaterial({
        color: options.color,
        roughness: options.roughness ?? 0.72,
        metalness: options.metalness ?? 0.04,
        map: options.map ?? null,
        transparent: options.transparent ?? false,
        opacity: options.opacity ?? 1,
        side: options.side ?? THREE.FrontSide,
        emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
        emissiveIntensity: options.emissiveIntensity ?? 0,
      });
      disposableMaterials.push(mat);
      flashMaterials.push(mat);
      return mat;
    },
    createAnimatedMaterial(options) {
      const mat = new THREE.MeshStandardMaterial({
        color: options.color,
        roughness: options.roughness ?? 0.55,
        metalness: options.metalness ?? 0.08,
        emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
        emissiveIntensity: options.emissiveIntensity ?? 0,
        transparent: options.transparent ?? false,
        opacity: options.opacity ?? 1,
        side: options.side ?? THREE.FrontSide,
      });
      disposableMaterials.push(mat);
      return mat;
    },
    disposeAll() {
      for (let i = 0; i < disposableMaterials.length; i++) {
        disposableMaterials[i]!.dispose();
      }
      disposableMaterials.length = 0;
      flashMaterials.length = 0;
    },
  };
}

/** Diagnostic count for tests & performance reports. */
export function getSharedGeometryCount(): number {
  return geometryCache.size;
}
