import * as THREE from 'three';
import {
  WATER_LEVEL,
  WORLD_SIZE,
  sampleBiome,
  sampleTerrainHeight,
  type IGameModule,
  type ITerrainService,
  type IWorldContext,
} from '@contracts/index';

/**
 * WINDOW 01 — World Terrain, River, Biome Props & Day/Night Atmosphere
 * Exclusive write zone: src/modules/w01-world-terrain/**
 */
export function createW01WorldTerrainModule(): IGameModule {
  let sunLight: THREE.DirectionalLight | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;

  return {
    windowId: 'w01',
    name: 'World Terrain & Atmosphere',
    init(ctx: IWorldContext) {
      hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x4d8b31, 0.78);
      ctx.scene.add(hemiLight);

      sunLight = new THREE.DirectionalLight(0xfff5db, 1.35);
      sunLight.position.set(160, 220, 110);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.left = -260;
      sunLight.shadow.camera.right = 260;
      sunLight.shadow.camera.top = 260;
      sunLight.shadow.camera.bottom = -260;
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 700;
      ctx.scene.add(sunLight);

      // Baseline stylized terrain mesh driven strictly by frozen sampleTerrainHeight(x, z)
      const segments = 128;
      const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);
      const color = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const y = sampleTerrainHeight(x, z);
        pos.setY(i, y);

        const biome = sampleBiome(x, z);
        if (biome === 'river') color.setHex(0xc8b588);
        else if (biome === 'wolf_crag') color.setHex(0x52525b);
        else if (biome === 'cliff') color.setHex(0x78716c);
        else if (biome === 'forest') color.setHex(0x3f8f3b);
        else if (biome === 'village_plateau') color.setHex(0x69c44b);
        else color.setHex(0x59b842);

        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
      });
      const terrainMesh = new THREE.Mesh(geo, terrainMat);
      terrainMesh.name = 'w01-baseline-terrain';
      terrainMesh.receiveShadow = true;
      ctx.scene.add(terrainMesh);

      // Baseline river plane
      const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.78,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = WATER_LEVEL;
      waterMesh.name = 'w01-baseline-water';
      ctx.scene.add(waterMesh);

      const service: ITerrainService = {
        getHeight(x: number, z: number) {
          return sampleTerrainHeight(x, z);
        },
        setTimeOfDay(hours: number) {
          const normalized = ((hours % 24) + 24) % 24;
          const angle = ((normalized - 6) / 12) * Math.PI;
          const sunY = Math.sin(angle) * 260;
          const sunX = Math.cos(angle) * 260;
          if (sunLight) {
            sunLight.position.set(sunX, Math.max(25, sunY), 100);
            sunLight.intensity = Math.max(0.25, Math.sin(Math.max(0, angle)) * 1.4);
          }
          if (hemiLight) {
            hemiLight.intensity = Math.max(0.3, Math.sin(Math.max(0, angle)) * 0.85);
          }
        },
      };
      ctx.services.terrain = service;
    },
    update(_ctx: IWorldContext, _dt: number) {
      // W01 Codex agent will expand dynamic clouds, wind sway, water shimmer & LOD updates here.
    },
  };
}
