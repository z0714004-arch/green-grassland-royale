import * as THREE from 'three';
import { getStylizedMaterial } from '@core/index';

export type VehicleKind = 'sheep_buggy' | 'wolf_steam_car';

export interface VehicleVisualRig {
  readonly kind: VehicleKind;
  readonly root: THREE.Group;
  readonly bodyGroup: THREE.Group;
  readonly wheelMeshes: THREE.Object3D[];
  readonly frontWheelPivots: THREE.Group[];
  readonly boostFlames: THREE.Mesh[];
  readonly seatOffset: { x: number; y: number; z: number };
  dispose(): void;
}

function buildWheelMesh(
  radius: number,
  width: number,
  rimMat: THREE.Material,
  spiked: boolean,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const wheelGroup = new THREE.Group();
  const tireMat = getStylizedMaterial('w05-veh-tire', { color: 0x1e293b, roughness: 0.9, metalness: 0.05 });
  const hubMat = getStylizedMaterial('w05-veh-hub', { color: 0xe2e8f0, roughness: 0.35, metalness: 0.75 });

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tireGeo.rotateZ(Math.PI / 2);
  geometries.push(tireGeo);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.03, 12);
  rimGeo.rotateZ(Math.PI / 2);
  geometries.push(rimGeo);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  // Spokes / visual spin indicator bar so wheel spin is unmistakably visible
  const spokeGeo = new THREE.BoxGeometry(width + 0.06, radius * 0.96, radius * 0.16);
  geometries.push(spokeGeo);
  const spoke = new THREE.Mesh(spokeGeo, hubMat);
  wheelGroup.add(spoke);

  if (spiked) {
    const spikeGeo = new THREE.ConeGeometry(radius * 0.18, 0.32, 6);
    spikeGeo.rotateZ(-Math.PI / 2);
    geometries.push(spikeGeo);
    const spikeL = new THREE.Mesh(spikeGeo, hubMat);
    spikeL.position.x = width * 0.5 + 0.14;
    wheelGroup.add(spikeL);

    const spikeR = new THREE.Mesh(spikeGeo, hubMat);
    spikeR.rotation.y = Math.PI;
    spikeR.position.x = -width * 0.5 - 0.14;
    wheelGroup.add(spikeR);
  }

  return wheelGroup;
}

/**
 * 羊村装甲越野车 (Sheep Armored Off-Road Buggy)
 * White-blue armored chassis, yellow trim, roll cage, curved sheep-horn bumper, headlights, rear boost thrusters.
 */
export function createSheepBuggyModel(): VehicleVisualRig {
  const geometries: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'w05-sheep-buggy';

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const whiteArmor = getStylizedMaterial('w05-sheep-white', { color: 0xf8fafc, roughness: 0.45, metalness: 0.12 });
  const skyBlue = getStylizedMaterial('w05-sheep-blue', { color: 0x0ea5e9, roughness: 0.4, metalness: 0.2 });
  const yellowAccent = getStylizedMaterial('w05-sheep-yellow', { color: 0xfacc15, roughness: 0.45, metalness: 0.2 });
  const hornMat = getStylizedMaterial('w05-sheep-horn', { color: 0xfef3c7, roughness: 0.55, metalness: 0.08 });
  const darkMetal = getStylizedMaterial('w05-dark-metal', { color: 0x334155, roughness: 0.5, metalness: 0.65 });
  const glassMat = getStylizedMaterial('w05-windshield', {
    color: 0x7dd3fc,
    roughness: 0.15,
    metalness: 0.3,
    transparent: true,
    opacity: 0.72,
  });
  const headlightMat = getStylizedMaterial('w05-headlight', {
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.2,
  });
  const taillightMat = getStylizedMaterial('w05-taillight', {
    color: 0xfca5a5,
    emissive: 0xef4444,
    emissiveIntensity: 1.0,
  });
  const flameMat = getStylizedMaterial('w05-sheep-boost-flame', {
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.6,
    transparent: true,
    opacity: 0.88,
  });

  // Main armored chassis (forward = -Z)
  const chassisGeo = new THREE.BoxGeometry(2.1, 0.72, 3.8);
  geometries.push(chassisGeo);
  const chassis = new THREE.Mesh(chassisGeo, whiteArmor);
  chassis.position.set(0, 0.82, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Sloped front hood
  const hoodGeo = new THREE.BoxGeometry(1.75, 0.42, 1.35);
  geometries.push(hoodGeo);
  const hood = new THREE.Mesh(hoodGeo, skyBlue);
  hood.position.set(0, 1.24, -1.05);
  hood.rotation.x = 0.16;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Yellow lightning center stripe
  const stripeGeo = new THREE.BoxGeometry(0.36, 0.08, 3.72);
  geometries.push(stripeGeo);
  const stripe = new THREE.Mesh(stripeGeo, yellowAccent);
  stripe.position.set(0, 1.22, 0.02);
  bodyGroup.add(stripe);

  // Wheel arches / side fenders
  const fenderGeo = new THREE.BoxGeometry(0.38, 0.34, 3.3);
  geometries.push(fenderGeo);
  for (const sx of [-1.12, 1.12]) {
    const fender = new THREE.Mesh(fenderGeo, skyBlue);
    fender.position.set(sx, 0.96, 0);
    fender.castShadow = true;
    bodyGroup.add(fender);
  }

  // Windshield visor
  const glassGeo = new THREE.BoxGeometry(1.66, 0.62, 0.12);
  geometries.push(glassGeo);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.set(0, 1.56, -0.58);
  glass.rotation.x = -0.35;
  bodyGroup.add(glass);

  // Tubular roll cage
  const barGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.15, 8);
  const roofBarGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.75, 8);
  roofBarGeo.rotateZ(Math.PI / 2);
  const sideRailGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 8);
  sideRailGeo.rotateX(Math.PI / 2);
  geometries.push(barGeo, roofBarGeo, sideRailGeo);

  for (const sx of [-0.82, 0.82]) {
    for (const sz of [-0.55, 1.15]) {
      const post = new THREE.Mesh(barGeo, yellowAccent);
      post.position.set(sx, 1.62, sz);
      bodyGroup.add(post);
    }
    const sideRail = new THREE.Mesh(sideRailGeo, yellowAccent);
    sideRail.position.set(sx, 2.16, 0.3);
    bodyGroup.add(sideRail);
  }
  for (const sz of [-0.55, 1.15]) {
    const cross = new THREE.Mesh(roofBarGeo, yellowAccent);
    cross.position.set(0, 2.16, sz);
    bodyGroup.add(cross);
  }

  // Iconic Sheep-Horn front bullbar!
  const bumperGeo = new THREE.BoxGeometry(2.0, 0.24, 0.28);
  const hornGeo = new THREE.TorusGeometry(0.46, 0.12, 8, 16, Math.PI * 1.25);
  geometries.push(bumperGeo, hornGeo);
  const bumper = new THREE.Mesh(bumperGeo, darkMetal);
  bumper.position.set(0, 0.72, -1.98);
  bodyGroup.add(bumper);

  for (const sx of [-0.72, 0.72]) {
    const horn = new THREE.Mesh(hornGeo, hornMat);
    horn.position.set(sx, 1.05, -2.02);
    horn.rotation.y = sx < 0 ? 0.35 : Math.PI - 0.35;
    horn.rotation.z = sx < 0 ? 0.4 : -0.4;
    horn.castShadow = true;
    bodyGroup.add(horn);
  }

  // Headlights & Taillights
  const lightGeo = new THREE.SphereGeometry(0.18, 10, 8);
  geometries.push(lightGeo);
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(lightGeo, headlightMat);
    hl.position.set(sx, 0.98, -1.92);
    bodyGroup.add(hl);

    const tl = new THREE.Mesh(lightGeo, taillightMat);
    tl.position.set(sx, 0.96, 1.92);
    bodyGroup.add(tl);
  }

  // Rear turbo wing
  const wingGeo = new THREE.BoxGeometry(1.9, 0.1, 0.45);
  geometries.push(wingGeo);
  const wing = new THREE.Mesh(wingGeo, skyBlue);
  wing.position.set(0, 1.72, 1.72);
  wing.rotation.x = 0.2;
  bodyGroup.add(wing);

  // Rear dual boost thrusters & animated flames
  const nozzleGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.46, 10);
  nozzleGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.22, 1.25, 8);
  flameGeo.rotateX(Math.PI / 2);
  geometries.push(nozzleGeo, flameGeo);

  const boostFlames: THREE.Mesh[] = [];
  for (const sx of [-0.46, 0.46]) {
    const nozzle = new THREE.Mesh(nozzleGeo, darkMetal);
    nozzle.position.set(sx, 0.85, 2.02);
    bodyGroup.add(nozzle);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, 0.85, 2.75);
    flame.visible = false;
    bodyGroup.add(flame);
    boostFlames.push(flame);
  }

  // 4 Articulated Off-Road Wheels
  const wheelMeshes: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelPositions: Array<{ x: number; y: number; z: number; front: boolean }> = [
    { x: -1.24, y: 0.56, z: -1.32, front: true },
    { x: 1.24, y: 0.56, z: -1.32, front: true },
    { x: -1.26, y: 0.62, z: 1.32, front: false },
    { x: 1.26, y: 0.62, z: 1.32, front: false },
  ];

  for (const wp of wheelPositions) {
    const radius = wp.front ? 0.54 : 0.6;
    const wheel = buildWheelMesh(radius, 0.42, skyBlue, false, geometries);
    if (wp.front) {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, wp.y, wp.z);
      pivot.add(wheel);
      root.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheel.position.set(wp.x, wp.y, wp.z);
      root.add(wheel);
    }
    wheelMeshes.push(wheel);
  }

  return {
    kind: 'sheep_buggy',
    root,
    bodyGroup,
    wheelMeshes,
    frontWheelPivots,
    boostFlames,
    seatOffset: { x: 0, y: 0.86, z: 0.15 },
    dispose() {
      for (const g of geometries) g.dispose();
    },
  };
}

/**
 * 灰太狼蒸汽飞车 (Wolffy Gothic Steam Roadster)
 * Dark-steel armor, pressurized copper boiler, puffing smokestack, spiked hubcaps, glowing purple nitro pipes.
 */
export function createWolfSteamCarModel(): VehicleVisualRig {
  const geometries: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'w05-wolf-steam-car';

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const darkSteel = getStylizedMaterial('w05-wolf-steel', { color: 0x334155, roughness: 0.42, metalness: 0.72 });
  const crimsonArmor = getStylizedMaterial('w05-wolf-crimson', { color: 0x991b1b, roughness: 0.52, metalness: 0.35 });
  const copperMat = getStylizedMaterial('w05-wolf-copper', { color: 0xb45309, roughness: 0.32, metalness: 0.82 });
  const brassMat = getStylizedMaterial('w05-wolf-brass', { color: 0xd97706, roughness: 0.3, metalness: 0.85 });
  const nitroPurple = getStylizedMaterial('w05-wolf-nitro', {
    color: 0xc084fc,
    emissive: 0x9333ea,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const fangMat = getStylizedMaterial('w05-wolf-fang', { color: 0xf1f5f9, roughness: 0.35, metalness: 0.5 });
  const eyeLightMat = getStylizedMaterial('w05-wolf-headlight', {
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
  });
  const flameMat = getStylizedMaterial('w05-wolf-boost-flame', {
    color: 0xd946ef,
    emissive: 0xa855f7,
    emissiveIntensity: 1.7,
    transparent: true,
    opacity: 0.9,
  });

  // Gothic armored hull
  const hullGeo = new THREE.BoxGeometry(2.2, 0.78, 4.35);
  geometries.push(hullGeo);
  const hull = new THREE.Mesh(hullGeo, darkSteel);
  hull.position.set(0, 0.88, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // Crimson side armor skirts
  const skirtGeo = new THREE.BoxGeometry(0.24, 0.5, 3.85);
  geometries.push(skirtGeo);
  for (const sx of [-1.14, 1.14]) {
    const skirt = new THREE.Mesh(skirtGeo, crimsonArmor);
    skirt.position.set(sx, 0.95, 0.05);
    skirt.castShadow = true;
    bodyGroup.add(skirt);
  }

  // Giant horizontal copper steam boiler on nose
  const boilerGeo = new THREE.CylinderGeometry(0.58, 0.58, 1.75, 16);
  boilerGeo.rotateX(Math.PI / 2);
  geometries.push(boilerGeo);
  const boiler = new THREE.Mesh(boilerGeo, copperMat);
  boiler.position.set(0, 1.48, -1.05);
  boiler.castShadow = true;
  bodyGroup.add(boiler);

  // Brass boiler pressure bands
  const bandGeo = new THREE.TorusGeometry(0.6, 0.06, 8, 18);
  geometries.push(bandGeo);
  for (const bz of [-1.62, -1.05, -0.48]) {
    const band = new THREE.Mesh(bandGeo, brassMat);
    band.position.set(0, 1.48, bz);
    bodyGroup.add(band);
  }

  // Smokestack chimney with flared crown
  const stackGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.35, 10);
  const crownGeo = new THREE.CylinderGeometry(0.28, 0.16, 0.25, 10);
  geometries.push(stackGeo, crownGeo);
  const stack = new THREE.Mesh(stackGeo, darkSteel);
  stack.position.set(0.68, 2.02, -0.95);
  stack.rotation.z = -0.18;
  stack.castShadow = true;
  bodyGroup.add(stack);

  const crown = new THREE.Mesh(crownGeo, brassMat);
  crown.position.set(0.8, 2.68, -0.95);
  crown.rotation.z = -0.18;
  bodyGroup.add(crown);

  // Wolf-fang jagged front grille
  const fangGeo = new THREE.ConeGeometry(0.12, 0.42, 6);
  fangGeo.rotateX(-Math.PI / 2);
  geometries.push(fangGeo);
  for (let i = -2; i <= 2; i++) {
    const fang = new THREE.Mesh(fangGeo, fangMat);
    fang.position.set(i * 0.34, 0.72, -2.32);
    bodyGroup.add(fang);
  }

  // Glowing amber wolf-eye headlights
  const eyeGeo = new THREE.SphereGeometry(0.2, 10, 8);
  geometries.push(eyeGeo);
  for (const sx of [-0.74, 0.74]) {
    const eye = new THREE.Mesh(eyeGeo, eyeLightMat);
    eye.position.set(sx, 1.15, -2.14);
    bodyGroup.add(eye);
  }

  // Glowing purple alchemy nitro pipes along both flanks
  const pipeGeo = new THREE.CylinderGeometry(0.13, 0.13, 2.65, 10);
  pipeGeo.rotateX(Math.PI / 2);
  geometries.push(pipeGeo);
  for (const sx of [-1.22, 1.22]) {
    const pipe = new THREE.Mesh(pipeGeo, nitroPurple);
    pipe.position.set(sx, 1.25, 0.28);
    bodyGroup.add(pipe);
  }

  // Rear gothic tail fins & armored headrest
  const finGeo = new THREE.BoxGeometry(0.14, 0.85, 1.15);
  geometries.push(finGeo);
  for (const sx of [-0.98, 0.98]) {
    const fin = new THREE.Mesh(finGeo, crimsonArmor);
    fin.position.set(sx, 1.56, 1.48);
    fin.rotation.x = 0.28;
    bodyGroup.add(fin);
  }

  // Rear dual nitro exhaust cannons + purple boost flames
  const cannonGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.65, 10);
  cannonGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.28, 1.55, 8);
  flameGeo.rotateX(Math.PI / 2);
  geometries.push(cannonGeo, flameGeo);

  const boostFlames: THREE.Mesh[] = [];
  for (const sx of [-0.52, 0.52]) {
    const cannon = new THREE.Mesh(cannonGeo, brassMat);
    cannon.position.set(sx, 0.95, 2.32);
    bodyGroup.add(cannon);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, 0.95, 3.22);
    flame.visible = false;
    bodyGroup.add(flame);
    boostFlames.push(flame);
  }

  // 4 Oversized Spiked Wheels
  const wheelMeshes: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelPositions: Array<{ x: number; y: number; z: number; front: boolean }> = [
    { x: -1.36, y: 0.6, z: -1.48, front: true },
    { x: 1.36, y: 0.6, z: -1.48, front: true },
    { x: -1.4, y: 0.7, z: 1.45, front: false },
    { x: 1.4, y: 0.7, z: 1.45, front: false },
  ];

  for (const wp of wheelPositions) {
    const radius = wp.front ? 0.58 : 0.68;
    const wheel = buildWheelMesh(radius, 0.48, crimsonArmor, true, geometries);
    if (wp.front) {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, wp.y, wp.z);
      pivot.add(wheel);
      root.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheel.position.set(wp.x, wp.y, wp.z);
      root.add(wheel);
    }
    wheelMeshes.push(wheel);
  }

  return {
    kind: 'wolf_steam_car',
    root,
    bodyGroup,
    wheelMeshes,
    frontWheelPivots,
    boostFlames,
    seatOffset: { x: 0, y: 0.95, z: 0.42 },
    dispose() {
      for (const g of geometries) g.dispose();
    },
  };
}

export function createVehicleVisual(kind: VehicleKind): VehicleVisualRig {
  return kind === 'wolf_steam_car' ? createWolfSteamCarModel() : createSheepBuggyModel();
}
