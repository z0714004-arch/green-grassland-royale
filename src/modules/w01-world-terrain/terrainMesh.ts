import * as THREE from 'three';
import {
  WATER_LEVEL,
  WORLD_HALF,
  WORLD_SIZE,
  distanceToRiver,
  sampleBiome,
  sampleTerrainHeight,
  sampleTerrainNormal,
  type IWorldContext,
} from '@contracts/index';
import { createProceduralCanvasTexture, smoothstep } from './geometryUtils';
import { sampleRoadProximity } from './roadsAndBridges';

export interface TerrainSystemHandle {
  readonly group: THREE.Group;
  readonly chunks: readonly THREE.Mesh[];
  readonly totalResolution: number;
  dispose(): void;
}

/**
 * Deterministic lightweight 2D value noise for painterly stylized biome tinting.
 */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function fbmTint(x: number, z: number): number {
  const n1 =
    Math.sin(x * 0.031 + 0.4) * Math.cos(z * 0.029 - 0.8) * 0.5 + 0.5;
  const n2 = Math.sin((x - z) * 0.065) * 0.5 + 0.5;
  const n3 = hash2(Math.floor(x * 0.18), Math.floor(z * 0.18));
  return n1 * 0.5 + n2 * 0.32 + n3 * 0.18;
}

/**
 * Builds the 1000m x 1000m high-resolution stylized multi-biome terrain
 * using 2x2 seamless chunks (each 112x112 => 224x224 total grid, ~4.46m spacing,
 * only 4 draw calls!) with exact frozen sampleTerrainHeight(x, z) vertex heights,
 * analytical sampleTerrainNormal(x, z) normals (0 seams across chunk boundaries),
 * painterly biome vertex colors, and zero-z-fighting road blending.
 */
export function buildStylizedTerrain(ctx: IWorldContext): TerrainSystemHandle {
  const group = new THREE.Group();
  group.name = 'w01-stylized-terrain';

  const chunkCountPerAxis = 2;
  const chunkSegs = 112; // 2 * 112 = 224 x 224 effective grid
  const chunkSize = WORLD_SIZE / chunkCountPerAxis;

  // Crisp subtle cartoon grass/stone grain texture multiplied onto vertex colors
  const detailTex = createProceduralCanvasTexture(
    256,
    256,
    (c, w, h) => {
      c.fillStyle = '#f2f5ee';
      c.fillRect(0, 0, w, h);
      // Soft painterly blotches
      for (let i = 0; i < 240; i++) {
        const rx = (Math.sin(i * 19.3) * 0.5 + 0.5) * w;
        const ry = (Math.cos(i * 31.7) * 0.5 + 0.5) * h;
        const r = 6 + (i % 11);
        c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(20,40,15,0.07)';
        c.beginPath();
        c.arc(rx, ry, r, 0, Math.PI * 2);
        c.fill();
      }
      // Subtle grass blade strokes
      c.strokeStyle = 'rgba(255,255,255,0.08)';
      c.lineWidth = 1.4;
      for (let i = 0; i < 320; i++) {
        const sx = ((i * 53) % w);
        const sy = ((i * 97) % h);
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + 2, sy - 7);
        c.stroke();
      }
    },
    { repeatX: 36, repeatY: 36 },
  );

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  if (detailTex) {
    terrainMat.map = detailTex;
  }

  // Reusable palette colors (allocated once at init, 0 GC)
  const cMeadowRich = new THREE.Color(0x52c442);
  const cMeadowSun = new THREE.Color(0x7be053);
  const cVillageLawn = new THREE.Color(0x6fd956);
  const cForestLush = new THREE.Color(0x2f8f46);
  const cForestMoss = new THREE.Color(0x47a84d);
  const cRiverSand = new THREE.Color(0xdcc38c);
  const cRiverBed = new THREE.Color(0x8c7b5c);
  const cWolfSlate = new THREE.Color(0x4a4a57);
  const cWolfDark = new THREE.Color(0x343140);
  const cWolfAccent = new THREE.Color(0x5c3e59);
  const cCliffStone = new THREE.Color(0x827b75);
  const cCliffHigh = new THREE.Color(0xa69f96);
  const cRoadDirt = new THREE.Color(0xc59a63);
  const cRoadCobble = new THREE.Color(0xb6afa3);
  const cRoadWolf = new THREE.Color(0x685b59);
  const tmpColor = new THREE.Color();
  const roadColor = new THREE.Color();

  const chunks: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  for (let cz = 0; cz < chunkCountPerAxis; cz++) {
    for (let cx = 0; cx < chunkCountPerAxis; cx++) {
      const originX = -WORLD_HALF + cx * chunkSize + chunkSize * 0.5;
      const originZ = -WORLD_HALF + cz * chunkSize + chunkSize * 0.5;

      const geo = new THREE.PlaneGeometry(
        chunkSize,
        chunkSize,
        chunkSegs,
        chunkSegs,
      );
      geo.rotateX(-Math.PI / 2);

      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);

      for (let i = 0; i < pos.count; i++) {
        const localX = pos.getX(i);
        const localZ = pos.getZ(i);
        const worldX = localX + originX;
        const worldZ = localZ + originZ;

        // Exact height from frozen contract
        const y = sampleTerrainHeight(worldX, worldZ);
        pos.setY(i, y);

        // Analytical seamless normal across chunk borders
        const n = sampleTerrainNormal(worldX, worldZ, 0.9);
        norm.setXYZ(i, n.x, n.y, n.z);

        const biome = sampleBiome(worldX, worldZ);
        const tint = fbmTint(worldX, worldZ);
        const slopeFactor = 1 - Math.min(1, Math.max(0, n.y));
        const rDist = distanceToRiver(worldX, worldZ);

        // Base biome color
        if (biome === 'village_plateau') {
          tmpColor.copy(cVillageLawn).lerp(cMeadowSun, tint * 0.35);
        } else if (biome === 'forest') {
          tmpColor.copy(cForestLush).lerp(cForestMoss, tint * 0.65);
        } else if (biome === 'wolf_crag') {
          tmpColor.copy(cWolfSlate).lerp(cWolfDark, tint * 0.55);
          if (tint > 0.72) {
            tmpColor.lerp(cWolfAccent, (tint - 0.72) * 1.4);
          }
        } else if (biome === 'cliff') {
          tmpColor.copy(cCliffStone).lerp(cCliffHigh, smoothstep(14, 34, y) * 0.65);
        } else if (biome === 'river') {
          const bedBlend = smoothstep(WATER_LEVEL + 0.5, WATER_LEVEL - 2.2, y);
          tmpColor.copy(cRiverSand).lerp(cRiverBed, bedBlend);
        } else {
          // Lush meadow with sunlit highland variation
          const highBlend = smoothstep(6, 20, y) * 0.45 + tint * 0.45;
          tmpColor.copy(cMeadowRich).lerp(cMeadowSun, highBlend);
        }

        // Smooth sandy riverbank transition
        if (rDist < 26 && biome !== 'wolf_crag') {
          const bankT =
            (1 - smoothstep(12, 26, rDist)) *
            smoothstep(WATER_LEVEL + 3.2, WATER_LEVEL + 0.2, y);
          if (bankT > 0.01) {
            tmpColor.lerp(cRiverSand, bankT * 0.85);
          }
        }

        // Steep cliff faces show exposed rock
        if (slopeFactor > 0.16) {
          const rockT = smoothstep(0.16, 0.38, slopeFactor);
          tmpColor.lerp(
            biome === 'wolf_crag' ? cWolfDark : cCliffStone,
            rockT * 0.78,
          );
        }

        // Crisp stylized road bed painted directly onto terrain (zero z-fighting!)
        if (y > WATER_LEVEL + 0.3) {
          const road = sampleRoadProximity(worldX, worldZ);
          if (road.blend > 0.01) {
            if (road.surface === 'cobble') {
              roadColor.copy(cRoadCobble).lerp(cRoadDirt, tint * 0.28);
            } else if (road.surface === 'wolf_trail') {
              roadColor.copy(cRoadWolf).lerp(cWolfDark, tint * 0.35);
            } else {
              roadColor.copy(cRoadDirt).lerp(cRiverSand, tint * 0.25);
            }
            tmpColor.lerp(roadColor, road.blend * 0.92);
          }
        }

        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();

      const mesh = new THREE.Mesh(geo, terrainMat);
      mesh.position.set(originX, 0, originZ);
      mesh.name = `w01-terrain-chunk-${cx}-${cz}`;
      mesh.receiveShadow = true;
      group.add(mesh);
      chunks.push(mesh);
      geometries.push(geo);
    }
  }

  ctx.scene.add(group);

  return {
    group,
    chunks,
    totalResolution: chunkCountPerAxis * chunkSegs,
    dispose() {
      ctx.scene.remove(group);
      for (const g of geometries) g.dispose();
      terrainMat.dispose();
      detailTex?.dispose();
    },
  };
}
