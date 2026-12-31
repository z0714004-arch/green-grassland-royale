import * as THREE from 'three';
import type { BuildMaterial, Vec3 } from '@contracts/index';
import { MATERIAL_SPECS } from './gridMath';

interface DebrisParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  age: number;
  maxAge: number;
}

const MAX_DEBRIS_PARTICLES = 160;

/**
 * Lightweight pooled debris burst system for build placement, hit chips, harvesting & collapse.
 * Reuses shared geometry and per-material StandardMaterials to stay within 60 FPS budget.
 */
export class DebrisSystem {
  private readonly group: THREE.Group;
  private readonly particles: DebrisParticle[] = [];
  private readonly sharedGeo = new THREE.BoxGeometry(0.28, 0.18, 0.36);
  private readonly mats: Record<BuildMaterial, THREE.MeshStandardMaterial>;
  private seed = 1337;

  constructor(parent: THREE.Object3D) {
    this.group = new THREE.Group();
    this.group.name = 'w06-debris-root';
    parent.add(this.group);

    this.mats = {
      wood: new THREE.MeshStandardMaterial({
        color: MATERIAL_SPECS.wood.baseColor,
        roughness: 0.85,
      }),
      stone: new THREE.MeshStandardMaterial({
        color: MATERIAL_SPECS.stone.baseColor,
        roughness: 0.9,
      }),
      metal: new THREE.MeshStandardMaterial({
        color: MATERIAL_SPECS.metal.baseColor,
        roughness: 0.35,
        metalness: 0.72,
      }),
    };
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 0xffffffff;
  }

  spawnBurst(
    center: Vec3,
    material: BuildMaterial,
    count = 10,
    speed = 6.5,
    lifetimeSec = 0.65,
  ): void {
    const mat = this.mats[material];
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_DEBRIS_PARTICLES) {
        const oldest = this.particles.shift();
        if (oldest) {
          this.group.remove(oldest.mesh);
        }
      }

      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      const scale = 0.55 + this.rand() * 0.9;
      mesh.scale.set(scale, scale * 0.75, scale * 1.15);
      mesh.position.set(
        center.x + (this.rand() - 0.5) * 1.4,
        center.y + (this.rand() - 0.5) * 1.2,
        center.z + (this.rand() - 0.5) * 1.4,
      );

      const angle = this.rand() * Math.PI * 2;
      const horiz = (0.35 + this.rand() * 0.65) * speed;
      const vy = (0.3 + this.rand() * 0.85) * speed;

      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * horiz,
        vy,
        vz: Math.sin(angle) * horiz,
        rx: (this.rand() - 0.5) * 11,
        ry: (this.rand() - 0.5) * 11,
        rz: (this.rand() - 0.5) * 11,
        age: 0,
        maxAge: lifetimeSec * (0.75 + this.rand() * 0.45),
      });
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }

      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;

      const remain = 1 - p.age / p.maxAge;
      const s = Math.max(0.01, remain);
      p.mesh.scale.setScalar(s);
    }
  }

  getActiveCount(): number {
    return this.particles.length;
  }

  dispose(): void {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
    }
    this.particles.length = 0;
    this.sharedGeo.dispose();
    this.mats.wood.dispose();
    this.mats.stone.dispose();
    this.mats.metal.dispose();
    this.group.parent?.remove(this.group);
  }
}
