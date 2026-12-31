import * as THREE from 'three';
import {
  WATER_LEVEL,
  WORLD_SIZE,
  distanceToRiver,
  riverCenterZAtX,
  sampleTerrainHeight,
  type IWorldContext,
} from '@contracts/index';
import { SeededRandom } from '@core/index';
import {
  createProceduralCanvasTexture,
  isInsideAnyPOIFlatRadius,
  mergeBufferGeometries,
  tintGeometry,
} from './geometryUtils';

export interface WaterSystemHandle {
  readonly group: THREE.Group;
  readonly waterfallOrigin: Readonly<{ x: number; y: number; z: number }>;
  update(elapsedTime: number, dt: number): void;
  dispose(): void;
}

const SPRAY_PARTICLE_COUNT = 120;

/**
 * Builds the animated Qingqing River water plane, riverbank foam shimmer,
 * shallow stepping/wading stones, and the dramatic NE Perimeter Cliff Waterfall
 * with sculpted rock ledges, flowing cascade sheets, plunge pool foam, and mist spray.
 */
export function buildWaterSystem(ctx: IWorldContext): WaterSystemHandle {
  const group = new THREE.Group();
  group.name = 'w01-water-system';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  // 1. Animated Stylized Water Texture (bright turquoise waves + cartoon foam streaks)
  const waterTex = createProceduralCanvasTexture(
    256,
    256,
    (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#27b6f5');
      grad.addColorStop(0.5, '#38ccf8');
      grad.addColorStop(1, '#1ea8e8');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      // Stylized wave ripples
      c.strokeStyle = 'rgba(255,255,255,0.34)';
      c.lineWidth = 3;
      for (let row = 0; row < 12; row++) {
        const y = (row + 0.5) * (h / 12);
        c.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const wy = y + Math.sin((x / w) * Math.PI * 4 + row * 1.1) * 4;
          if (x === 0) c.moveTo(x, wy);
          else c.lineTo(x, wy);
        }
        c.stroke();
      }

      // Soft bright foam glints
      c.fillStyle = 'rgba(230,250,255,0.28)';
      for (let i = 0; i < 45; i++) {
        const x = (i * 47) % w;
        const y = (i * 71) % h;
        c.beginPath();
        c.ellipse(x, y, 10 + (i % 8), 3, 0.25, 0, Math.PI * 2);
        c.fill();
      }
    },
    { repeatX: 28, repeatY: 28 },
  );
  if (waterTex) disposableTex.push(waterTex);

  // Subdivided water surface so vertex colors highlight shallow foam near banks
  const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 96, 96);
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.getAttribute('position') as THREE.BufferAttribute;
  const wColors = new Float32Array(wPos.count * 3);
  const deepCol = new THREE.Color(0x1da8e8);
  const midCol = new THREE.Color(0x38cef8);
  const foamCol = new THREE.Color(0xdcf6ff);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < wPos.count; i++) {
    const x = wPos.getX(i);
    const z = wPos.getZ(i);
    const terrainY = sampleTerrainHeight(x, z);
    const depth = WATER_LEVEL - terrainY;
    if (depth < 0.85) {
      // Shallow edge foam band right where water meets sand
      const t = Math.max(0, Math.min(1, (0.85 - depth) / 0.85));
      tmpCol.copy(midCol).lerp(foamCol, t * 0.88);
    } else if (depth < 2.2) {
      const t = (depth - 0.85) / 1.35;
      tmpCol.copy(midCol).lerp(deepCol, t * 0.65);
    } else {
      tmpCol.copy(deepCol);
    }
    wColors[i * 3] = tmpCol.r;
    wColors[i * 3 + 1] = tmpCol.g;
    wColors[i * 3 + 2] = tmpCol.b;
  }
  waterGeo.setAttribute('color', new THREE.BufferAttribute(wColors, 3));

  const waterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.84,
  });
  if (waterTex) waterMat.map = waterTex;
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.name = 'w01-qingqing-river';
  waterMesh.receiveShadow = true;
  group.add(waterMesh);
  disposableGeos.push(waterGeo);
  disposableMats.push(waterMat);

  // 2. Shallow Riverbank Wading / Stepping Stones (1 InstancedMesh)
  const rng = new SeededRandom(10102);
  const stonePositions: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    ry: number;
    shade: number;
  }> = [];

  for (let i = 0; i < 160; i++) {
    const rx = rng.range(-430, 435);
    const rzCenter = riverCenterZAtX(rx);
    const side = rng.next() < 0.5 ? -1 : 1;
    const offset = side * rng.range(11, 20);
    const z = rzCenter + offset;
    if (isInsideAnyPOIFlatRadius(rx, z, 4)) continue;
    const y = sampleTerrainHeight(rx, z);
    if (y < WATER_LEVEL - 2.4 || y > WATER_LEVEL + 1.4) continue;
    if (distanceToRiver(rx, z) > 22) continue;

    stonePositions.push({
      x: rx,
      y: y + 0.18,
      z,
      sx: rng.range(0.75, 1.8),
      sy: rng.range(0.32, 0.72),
      sz: rng.range(0.68, 1.55),
      ry: rng.range(0, Math.PI * 2),
      shade: rng.range(0.78, 1.05),
    });
  }

  if (stonePositions.length > 0) {
    const stoneGeo = new THREE.DodecahedronGeometry(0.85, 0);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xa8a29e,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true,
    });
    const stoneInst = new THREE.InstancedMesh(
      stoneGeo,
      stoneMat,
      stonePositions.length,
    );
    stoneInst.name = 'w01-river-wading-stones';
    stoneInst.castShadow = false;
    stoneInst.receiveShadow = true;

    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const euler = new THREE.Euler();
    const col = new THREE.Color();

    for (let i = 0; i < stonePositions.length; i++) {
      const s = stonePositions[i]!;
      pos.set(s.x, s.y, s.z);
      euler.set(0, s.ry, 0);
      quat.setFromEuler(euler);
      scale.set(s.sx, s.sy, s.sz);
      m.compose(pos, quat, scale);
      stoneInst.setMatrixAt(i, m);
      col.setRGB(0.62 * s.shade, 0.61 * s.shade, 0.58 * s.shade);
      stoneInst.setColorAt(i, col);
    }
    stoneInst.instanceMatrix.needsUpdate = true;
    if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
    group.add(stoneInst);
    disposableGeos.push(stoneGeo);
    disposableMats.push(stoneMat);
  }

  // 3. Dramatic NE Perimeter Cliff Waterfall feeding Qingqing River
  const wfX = 456;
  const wfZ = riverCenterZAtX(wfX); // ~ -401
  const wfTopY = 30.5;
  const wfBaseY = WATER_LEVEL;
  const wfHeight = wfTopY - wfBaseY;

  // Direction facing downstream (SW, roughly toward river center)
  const downX = 420 - wfX;
  const downZ = riverCenterZAtX(420) - wfZ;
  const downYaw = Math.atan2(downX, downZ);

  const wfGroup = new THREE.Group();
  wfGroup.name = 'w01-cliff-waterfall';
  wfGroup.position.set(wfX, 0, wfZ);
  wfGroup.rotation.y = downYaw;

  // Sculpted cliff headwall & flanking rock crags (merged into 1 draw call)
  const cliffParts: THREE.BufferGeometry[] = [];
  const addRock = (
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
    hex: number,
  ) => {
    const r = new THREE.DodecahedronGeometry(1, 1);
    r.scale(sx, sy, sz);
    r.translate(rx, ry, rz);
    tintGeometry(r, hex);
    cliffParts.push(r);
  };
  // Back headwall
  addRock(0, wfTopY * 0.48, -9, 24, wfHeight * 0.65, 11, 0x6e6964);
  // Left & right cliff buttresses framing the water sheet
  addRock(-15, wfTopY * 0.52, -2, 11, wfHeight * 0.62, 10, 0x7c766f);
  addRock(15, wfTopY * 0.5, -1, 11.5, wfHeight * 0.6, 9.5, 0x756f68);
  // Upper moss ledge cap
  addRock(-11, wfTopY + 1.5, -4, 9, 3.2, 8, 0x4b9445);
  addRock(11, wfTopY + 1.2, -4, 9.5, 3.0, 8, 0x4b9445);
  // Plunge boulders at base
  addRock(-9.5, wfBaseY + 1.2, 6, 4.2, 2.8, 3.6, 0x68635e);
  addRock(9.8, wfBaseY + 1.0, 6.5, 3.8, 2.4, 3.5, 0x68635e);

  const cliffGeo = mergeBufferGeometries(cliffParts);
  const cliffMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.03,
    flatShading: true,
  });
  const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
  cliffMesh.castShadow = true;
  cliffMesh.receiveShadow = true;
  wfGroup.add(cliffMesh);
  disposableGeos.push(cliffGeo);
  disposableMats.push(cliffMat);

  // Flowing animated waterfall curtain texture
  const cascadeTex = createProceduralCanvasTexture(
    128,
    256,
    (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(220,248,255,0.65)');
      grad.addColorStop(0.2, 'rgba(56,204,248,0.92)');
      grad.addColorStop(0.5, 'rgba(125,230,255,0.95)');
      grad.addColorStop(0.8, 'rgba(56,204,248,0.92)');
      grad.addColorStop(1, 'rgba(220,248,255,0.65)');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      c.fillStyle = 'rgba(255,255,255,0.52)';
      for (let i = 0; i < 38; i++) {
        const sx = (i * 19) % w;
        const sy = (i * 41) % h;
        c.fillRect(sx, sy, 4 + (i % 4), 24 + (i % 28));
      }
    },
    { repeatX: 2, repeatY: 2 },
  );
  if (cascadeTex) disposableTex.push(cascadeTex);

  // Curved falling sheet + upper lip + plunge foam ring (merged cascade mesh)
  const cascadeGeo = new THREE.PlaneGeometry(18, wfHeight + 2, 10, 16);
  const cPos = cascadeGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const yLocal = cPos.getY(i);
    const normY = (yLocal + (wfHeight + 2) * 0.5) / (wfHeight + 2); // 0 bottom, 1 top
    // Parabolic forward plunge arc
    const forwardZ = (1 - normY * normY) * 5.2;
    cPos.setZ(i, forwardZ);
  }
  cascadeGeo.computeVertexNormals();
  const cascadeMat = new THREE.MeshStandardMaterial({
    color: 0xb8f0ff,
    emissive: new THREE.Color(0x2299cc),
    emissiveIntensity: 0.28,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  if (cascadeTex) cascadeMat.map = cascadeTex;
  const cascadeMesh = new THREE.Mesh(cascadeGeo, cascadeMat);
  cascadeMesh.position.set(0, wfBaseY + wfHeight * 0.5, 0.2);
  wfGroup.add(cascadeMesh);
  disposableGeos.push(cascadeGeo);
  disposableMats.push(cascadeMat);

  // Animated foam spray particles rising from plunge pool (1 Points draw call)
  const sprayPositions = new Float32Array(SPRAY_PARTICLE_COUNT * 3);
  const spraySeeds = new Float32Array(SPRAY_PARTICLE_COUNT * 3); // [xOff, phase, speed]
  for (let i = 0; i < SPRAY_PARTICLE_COUNT; i++) {
    spraySeeds[i * 3] = rng.range(-10.5, 10.5);
    spraySeeds[i * 3 + 1] = rng.range(0, 1);
    spraySeeds[i * 3 + 2] = rng.range(0.45, 1.05);
    sprayPositions[i * 3] = spraySeeds[i * 3]!;
    sprayPositions[i * 3 + 1] = wfBaseY + 1;
    sprayPositions[i * 3 + 2] = 5.5;
  }
  const sprayGeo = new THREE.BufferGeometry();
  const sprayAttr = new THREE.BufferAttribute(sprayPositions, 3);
  sprayGeo.setAttribute('position', sprayAttr);
  const sprayMat = new THREE.PointsMaterial({
    color: 0xf0fbff,
    size: 2.8,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.name = 'w01-waterfall-spray';
  wfGroup.add(sprayPoints);
  disposableGeos.push(sprayGeo);
  disposableMats.push(sprayMat);

  group.add(wfGroup);
  ctx.scene.add(group);

  return {
    group,
    waterfallOrigin: { x: wfX, y: wfTopY, z: wfZ },
    update(elapsedTime: number, dt: number) {
      // Smooth downstream river UV scroll + subtle vertical wave bob
      if (waterTex) {
        waterTex.offset.x = (elapsedTime * 0.085) % 1;
        waterTex.offset.y = -(elapsedTime * 0.062) % 1;
      }
      waterMesh.position.y = WATER_LEVEL + Math.sin(elapsedTime * 1.45) * 0.07;

      // Rapid downward cascade scroll
      if (cascadeTex) {
        cascadeTex.offset.y = (elapsedTime * 0.95) % 1;
      }

      // Update waterfall mist spray (0 allocations)
      for (let i = 0; i < SPRAY_PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const speed = spraySeeds[i3 + 2]!;
        let phase = spraySeeds[i3 + 1]! + dt * speed;
        if (phase >= 1) phase -= 1;
        spraySeeds[i3 + 1] = phase;

        const baseX = spraySeeds[i3]!;
        sprayPositions[i3] =
          baseX + Math.sin(elapsedTime * 2.1 + i) * (1.2 + phase * 2.6);
        sprayPositions[i3 + 1] = wfBaseY + 0.4 + phase * 8.5;
        sprayPositions[i3 + 2] = 5.0 + phase * 7.8;
      }
      sprayAttr.needsUpdate = true;
    },
    dispose() {
      ctx.scene.remove(group);
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTex) t.dispose();
    },
  };
}
