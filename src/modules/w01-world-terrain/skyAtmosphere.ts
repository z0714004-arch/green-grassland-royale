import * as THREE from 'three';
import { WORLD_HALF, type IWorldContext } from '@contracts/index';
import { SeededRandom } from '@core/index';
import { clamp, lerp, mergeBufferGeometries } from './geometryUtils';

export interface SkyAtmosphereHandle {
  readonly group: THREE.Group;
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly cloudCount: number;
  getTimeOfDay(): number;
  setTimeOfDay(hours: number): void;
  update(ctx: IWorldContext, elapsedTime: number, dt: number): void;
  dispose(): void;
}

interface CloudInstance {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  yaw: number;
  speed: number;
  bobPhase: number;
}

function buildStylizedCloudGeometry(): THREE.BufferGeometry {
  const puffs: THREE.BufferGeometry[] = [];
  const specs: ReadonlyArray<[number, number, number, number, number, number]> = [
    [0, 0.3, 0, 5.2, 3.3, 4.0],
    [-4.2, -0.35, 0.5, 3.8, 2.5, 3.3],
    [4.4, -0.25, -0.4, 4.0, 2.7, 3.4],
    [-1.8, 1.35, -0.8, 3.6, 2.5, 3.2],
    [2.1, 1.15, 0.9, 3.3, 2.3, 3.0],
    [0.1, -0.7, 1.6, 4.4, 1.9, 2.8],
  ];
  for (const [x, y, z, sx, sy, sz] of specs) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    puffs.push(g);
  }
  return mergeBufferGeometries(puffs);
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlowColor;
  uniform float uStarIntensity;

  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;
    vec3 col;
    if (h >= 0.0) {
      float tMid = smoothstep(0.0, 0.28, h);
      float tTop = smoothstep(0.24, 0.88, h);
      col = mix(uHorizonColor, uMidColor, tMid);
      col = mix(col, uZenithColor, tTop);
    } else {
      col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.35, h));
    }

    // Soft atmospheric sun halo
    float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
    float halo = pow(sunDot, 10.0) * 0.32 + pow(sunDot, 64.0) * 0.45;
    col += uSunGlowColor * halo;

    // Stylized starry night sky
    if (uStarIntensity > 0.01 && h > 0.06) {
      vec3 cell = floor(dir * 190.0);
      float starRand = hash31(cell);
      if (starRand > 0.992) {
        float brightness = smoothstep(0.992, 1.0, starRand) * uStarIntensity * smoothstep(0.06, 0.3, h);
        col += vec3(0.92, 0.96, 1.0) * brightness * 1.15;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface SkyPalette {
  zenith: THREE.Color;
  mid: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  sunGlow: THREE.Color;
  cloudColor: THREE.Color;
}

const PALETTE_NIGHT: SkyPalette = {
  zenith: new THREE.Color(0x0b1126),
  mid: new THREE.Color(0x162447),
  horizon: new THREE.Color(0x233863),
  ground: new THREE.Color(0x111827),
  fog: new THREE.Color(0x1b2b4a),
  sunColor: new THREE.Color(0x9ec5ff),
  sunGlow: new THREE.Color(0x4b74b8),
  cloudColor: new THREE.Color(0x64789c),
};

const PALETTE_DAWN: SkyPalette = {
  zenith: new THREE.Color(0x2b6cb0),
  mid: new THREE.Color(0x7fb5e6),
  horizon: new THREE.Color(0xffb480),
  ground: new THREE.Color(0x526b4a),
  fog: new THREE.Color(0xf5bfa0),
  sunColor: new THREE.Color(0xffc98b),
  sunGlow: new THREE.Color(0xff9b54),
  cloudColor: new THREE.Color(0xffe4cc),
};

const PALETTE_DAY: SkyPalette = {
  zenith: new THREE.Color(0x1d8cf8),
  mid: new THREE.Color(0x5ec2ff),
  horizon: new THREE.Color(0xbce7ff),
  ground: new THREE.Color(0x599e42),
  fog: new THREE.Color(0x9ad8ff),
  sunColor: new THREE.Color(0xfff5db),
  sunGlow: new THREE.Color(0xfff0b8),
  cloudColor: new THREE.Color(0xffffff),
};

const PALETTE_SUNSET: SkyPalette = {
  zenith: new THREE.Color(0x2d3273),
  mid: new THREE.Color(0xb85b8a),
  horizon: new THREE.Color(0xff9452),
  ground: new THREE.Color(0x4b3f44),
  fog: new THREE.Color(0xe3906e),
  sunColor: new THREE.Color(0xffae66),
  sunGlow: new THREE.Color(0xff773d),
  cloudColor: new THREE.Color(0xffcfb8),
};

/**
 * Builds the stylized gradient Sky Dome, dynamic Sun & Moon discs,
 * 42 drifting 3D puff-clouds (1 InstancedMesh), and dynamic day/night
 * Hemisphere + Directional lighting with a player-following shadow frustum.
 */
export function buildSkyAtmosphere(ctx: IWorldContext): SkyAtmosphereHandle {
  const group = new THREE.Group();
  group.name = 'w01-sky-atmosphere';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // 1. Hemisphere + Directional Sun/Moon Lights
  const hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x4d8b31, 0.82);
  hemiLight.name = 'w01-hemi-light';
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff5db, 1.38);
  sunLight.name = 'w01-sun-light';
  sunLight.position.set(160, 220, 110);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const shadowHalfExtent = 135;
  sunLight.shadow.camera.left = -shadowHalfExtent;
  sunLight.shadow.camera.right = shadowHalfExtent;
  sunLight.shadow.camera.top = shadowHalfExtent;
  sunLight.shadow.camera.bottom = -shadowHalfExtent;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 680;
  sunLight.shadow.bias = -0.0005;
  group.add(sunLight);
  group.add(sunLight.target);

  // 2. Custom Gradient Sky Dome (1 draw call)
  const skyUniforms = {
    uZenithColor: { value: PALETTE_DAY.zenith.clone() },
    uMidColor: { value: PALETTE_DAY.mid.clone() },
    uHorizonColor: { value: PALETTE_DAY.horizon.clone() },
    uGroundColor: { value: PALETTE_DAY.ground.clone() },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uSunGlowColor: { value: PALETTE_DAY.sunGlow.clone() },
    uStarIntensity: { value: 0.0 },
  };
  const skyGeo = new THREE.SphereGeometry(920, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'w01-sky-dome';
  group.add(skyDome);
  disposableGeos.push(skyGeo);
  disposableMats.push(skyMat);

  // 3. Stylized Sun & Moon Discs (2 draw calls)
  const sunGeo = new THREE.SphereGeometry(26, 16, 12);
  const sunMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    fog: false,
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.name = 'w01-sun-disc';
  group.add(sunMesh);
  disposableGeos.push(sunGeo);
  disposableMats.push(sunMat);

  const moonGeo = new THREE.SphereGeometry(18, 16, 12);
  const moonMat = new THREE.MeshBasicMaterial({
    color: 0xe2efff,
    fog: false,
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.name = 'w01-moon-disc';
  group.add(moonMesh);
  disposableGeos.push(moonGeo);
  disposableMats.push(moonMat);

  // 4. 42 Fluffy Cartoon 3D Puff-Clouds (1 InstancedMesh draw call!)
  const rng = new SeededRandom(44042);
  const cloudCount = 42;
  const clouds: CloudInstance[] = [];
  for (let i = 0; i < cloudCount; i++) {
    clouds.push({
      x: rng.range(-WORLD_HALF * 1.15, WORLD_HALF * 1.15),
      y: rng.range(118, 182),
      z: rng.range(-WORLD_HALF * 1.15, WORLD_HALF * 1.15),
      scaleX: rng.range(1.6, 3.8),
      scaleY: rng.range(1.2, 2.2),
      scaleZ: rng.range(1.5, 3.2),
      yaw: rng.range(0, Math.PI * 2),
      speed: rng.range(2.2, 5.4),
      bobPhase: rng.range(0, Math.PI * 2),
    });
  }

  const cloudGeo = buildStylizedCloudGeometry();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0x94b8d8),
    emissiveIntensity: 0.25,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
    fog: false,
  });
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  cloudInst.name = 'w01-drifting-clouds';
  cloudInst.castShadow = false;
  cloudInst.receiveShadow = false;
  group.add(cloudInst);
  disposableGeos.push(cloudGeo);
  disposableMats.push(cloudMat);

  ctx.scene.add(group);

  // Pre-allocated scratch objects for zero-GC update loops
  let currentHours = ctx.sandboxSettings.timeOfDayHours ?? 10.5;
  const sunOffsetDir = new THREE.Vector3(0.45, 0.78, 0.35).normalize();
  const tmpFogColor = new THREE.Color();
  const tmpCloudColor = new THREE.Color();
  const cloudMat4 = new THREE.Matrix4();
  const cloudPos = new THREE.Vector3();
  const cloudQuat = new THREE.Quaternion();
  const cloudScale = new THREE.Vector3();
  const cloudEuler = new THREE.Euler();

  const blendPalettes = (a: SkyPalette, b: SkyPalette, t: number) => {
    const k = clamp(t, 0, 1);
    skyUniforms.uZenithColor.value.copy(a.zenith).lerp(b.zenith, k);
    skyUniforms.uMidColor.value.copy(a.mid).lerp(b.mid, k);
    skyUniforms.uHorizonColor.value.copy(a.horizon).lerp(b.horizon, k);
    skyUniforms.uGroundColor.value.copy(a.ground).lerp(b.ground, k);
    skyUniforms.uSunGlowColor.value.copy(a.sunGlow).lerp(b.sunGlow, k);
    tmpFogColor.copy(a.fog).lerp(b.fog, k);
    sunLight.color.copy(a.sunColor).lerp(b.sunColor, k);
    tmpCloudColor.copy(a.cloudColor).lerp(b.cloudColor, k);
    cloudMat.color.copy(tmpCloudColor);
  };

  const applyTimeOfDay = (hours: number) => {
    const h = ((hours % 24) + 24) % 24;
    currentHours = h;

    // Sun angle: 6h sunrise (0), 12h zenith (PI/2), 18h sunset (PI), 0h nadir (-PI/2)
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const sunSin = Math.sin(sunAngle);
    const sunCos = Math.cos(sunAngle);

    // Sun & Moon positions on the sky sphere (radius 760)
    const orbitR = 760;
    const sunX = sunCos * orbitR;
    const sunY = sunSin * orbitR;
    const sunZ = 180;
    sunMesh.position.set(sunX, sunY, sunZ);
    sunMesh.visible = sunY > -60;

    const moonX = -sunCos * orbitR;
    const moonY = -sunSin * orbitR;
    const moonZ = -160;
    moonMesh.position.set(moonX, moonY, moonZ);
    moonMesh.visible = moonY > -60;

    // Direction for sky shader sun halo
    skyUniforms.uSunDir.value.set(sunX, sunY, sunZ).normalize();

    // Active shadow-casting directional light follows Sun during day, Moon at night
    const isDay = sunSin >= -0.05;
    if (isDay) {
      sunOffsetDir.set(sunCos, Math.max(0.22, sunSin), 0.36).normalize();
    } else {
      sunOffsetDir.set(-sunCos, Math.max(0.25, -sunSin), -0.32).normalize();
    }

    // Smooth palette transitions across full 24h cycle
    if (h < 5) {
      blendPalettes(PALETTE_NIGHT, PALETTE_NIGHT, 0);
    } else if (h < 7.5) {
      blendPalettes(PALETTE_NIGHT, PALETTE_DAWN, (h - 5) / 2.5);
    } else if (h < 10) {
      blendPalettes(PALETTE_DAWN, PALETTE_DAY, (h - 7.5) / 2.5);
    } else if (h < 16.5) {
      blendPalettes(PALETTE_DAY, PALETTE_DAY, 0);
    } else if (h < 19) {
      blendPalettes(PALETTE_DAY, PALETTE_SUNSET, (h - 16.5) / 2.5);
    } else if (h < 21.2) {
      blendPalettes(PALETTE_SUNSET, PALETTE_NIGHT, (h - 19) / 2.2);
    } else {
      blendPalettes(PALETTE_NIGHT, PALETTE_NIGHT, 0);
    }

    // Stars fade in during dusk/night
    const dayAmount = clamp((sunSin + 0.12) / 0.55, 0, 1);
    skyUniforms.uStarIntensity.value = clamp(1 - dayAmount * 1.4, 0, 1);

    // Directional & Hemisphere intensities
    const sunElev = Math.max(0, sunSin);
    sunLight.intensity = isDay
      ? lerp(0.45, 1.48, Math.pow(sunElev, 0.65))
      : lerp(0.28, 0.48, Math.max(0, -sunSin));
    hemiLight.intensity = lerp(0.32, 0.88, dayAmount);
    hemiLight.color.copy(skyUniforms.uMidColor.value);
    hemiLight.groundColor.copy(skyUniforms.uGroundColor.value);

    // Sync scene background & atmospheric fog
    if (ctx.scene.background instanceof THREE.Color) {
      ctx.scene.background.copy(skyUniforms.uMidColor.value);
    } else {
      ctx.scene.background = skyUniforms.uMidColor.value.clone();
    }
    if (ctx.scene.fog instanceof THREE.FogExp2) {
      ctx.scene.fog.color.copy(tmpFogColor);
      ctx.scene.fog.density = lerp(0.0018, 0.0011, dayAmount);
    }

    // Update immediate sunLight position around current target
    sunLight.position
      .copy(sunLight.target.position)
      .addScaledVector(sunOffsetDir, 280);
  };

  // Initialize clouds & time-of-day immediately
  const updateClouds = (elapsedTime: number, dt: number) => {
    const wrapLimit = WORLD_HALF * 1.2;
    for (let i = 0; i < cloudCount; i++) {
      const c = clouds[i]!;
      c.x += c.speed * dt;
      if (c.x > wrapLimit) {
        c.x = -wrapLimit;
      }
      const bobY = c.y + Math.sin(elapsedTime * 0.35 + c.bobPhase) * 1.3;
      cloudPos.set(c.x, bobY, c.z);
      cloudEuler.set(0, c.yaw, 0);
      cloudQuat.setFromEuler(cloudEuler);
      cloudScale.set(c.scaleX, c.scaleY, c.scaleZ);
      cloudMat4.compose(cloudPos, cloudQuat, cloudScale);
      cloudInst.setMatrixAt(i, cloudMat4);
    }
    cloudInst.instanceMatrix.needsUpdate = true;
  };

  applyTimeOfDay(currentHours);
  updateClouds(0, 0);

  return {
    group,
    sunLight,
    hemiLight,
    cloudCount,
    getTimeOfDay() {
      return currentHours;
    },
    setTimeOfDay(hours: number) {
      applyTimeOfDay(hours);
    },
    update(updateCtx: IWorldContext, elapsedTime: number, dt: number) {
      // Sync if sandboxSettings.timeOfDayHours was modified externally
      const targetHours = updateCtx.sandboxSettings.timeOfDayHours;
      if (Math.abs(targetHours - currentHours) > 0.001) {
        applyTimeOfDay(targetHours);
      }

      // Player-following shadow frustum (snapped to texel grid to avoid shadow shimmer)
      let focusX = updateCtx.camera.position.x;
      let focusY = updateCtx.camera.position.y;
      let focusZ = updateCtx.camera.position.z;
      const localPlayer = updateCtx.combatants.get('player-local');
      if (localPlayer) {
        focusX = localPlayer.position.x;
        focusY = localPlayer.position.y;
        focusZ = localPlayer.position.z;
      }

      const texelSnap = (shadowHalfExtent * 2) / 256;
      const snappedX = Math.round(focusX / texelSnap) * texelSnap;
      const snappedZ = Math.round(focusZ / texelSnap) * texelSnap;
      sunLight.target.position.set(snappedX, clamp(focusY, -5, 60), snappedZ);
      sunLight.target.updateMatrixWorld();
      sunLight.position
        .copy(sunLight.target.position)
        .addScaledVector(sunOffsetDir, 280);

      // Keep sky dome centered on camera so horizon never clips
      skyDome.position.set(focusX, 0, focusZ);

      updateClouds(elapsedTime, dt);
    },
    dispose() {
      ctx.scene.remove(group);
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
