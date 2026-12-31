import * as THREE from 'three';
import type { CharacterId } from '@contracts/index';
import { FACE_PALETTES, getCharacterFaceTexture } from './faceTextures';
import {
  getSharedGeometry,
  getW04Material,
  type InstanceMaterialTracker,
} from './resourcePool';
import { getSkeletonProportions, type CharacterSkeleton } from './rigSkeleton';

export type SheepCharacterId =
  | 'xiyangyang'
  | 'meiyangyang'
  | 'lanyangyang'
  | 'feiyangyang'
  | 'nuanyangyang'
  | 'manyangyang';

interface SheepPalette {
  woolColor: number;
  woolAltColor: number;
  hornColor: number;
  shoePrimary: number;
  shoeAccent: number;
  limbColor: number;
}

const SHEEP_PALETTES: Record<SheepCharacterId, SheepPalette> = {
  xiyangyang: {
    woolColor: 0xf8fafc,
    woolAltColor: 0xf1f5f9,
    hornColor: 0xfde68a,
    shoePrimary: 0xef4444,
    shoeAccent: 0xf8fafc,
    limbColor: 0xffe8d2,
  },
  meiyangyang: {
    woolColor: 0xfff8fb,
    woolAltColor: 0xfce7f3,
    hornColor: 0xf9a8d4,
    shoePrimary: 0xf472b6,
    shoeAccent: 0xfef2f8,
    limbColor: 0xffeae4,
  },
  lanyangyang: {
    woolColor: 0xfffdf2,
    woolAltColor: 0xfef9c3,
    hornColor: 0xfde047,
    shoePrimary: 0xfacc15,
    shoeAccent: 0xfefce8,
    limbColor: 0xffedd5,
  },
  feiyangyang: {
    woolColor: 0xf3e5d0,
    woolAltColor: 0xe6d2b5,
    hornColor: 0xd97706,
    shoePrimary: 0xea580c,
    shoeAccent: 0x38bdf8,
    limbColor: 0xc87d48,
  },
  nuanyangyang: {
    woolColor: 0xfff5f5,
    woolAltColor: 0xffe4e6,
    hornColor: 0xfda4af,
    shoePrimary: 0xfb7185,
    shoeAccent: 0xfef08a,
    limbColor: 0xffdfd3,
  },
  manyangyang: {
    woolColor: 0xf1f5f9,
    woolAltColor: 0xe2e8f0,
    hornColor: 0xd6d3d1,
    shoePrimary: 0x92400e,
    shoeAccent: 0xfef3c7,
    limbColor: 0xf5dfca,
  },
};

function addShadowMesh(
  parent: THREE.Object3D,
  geom: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildCurvedHorn(
  side: 1 | -1,
  hornMat: THREE.Material,
  keySuffix: string,
): THREE.Group {
  const horn = new THREE.Group();
  const baseGeom = getSharedGeometry(`sheep-horn-base-${keySuffix}`, () => new THREE.CylinderGeometry(0.042, 0.064, 0.14, 8));
  const midGeom = getSharedGeometry(`sheep-horn-mid-${keySuffix}`, () => new THREE.CylinderGeometry(0.032, 0.044, 0.12, 8));
  const tipGeom = getSharedGeometry(`sheep-horn-tip-${keySuffix}`, () => new THREE.ConeGeometry(0.032, 0.11, 8));

  const seg1 = addShadowMesh(horn, baseGeom, hornMat, 0, 0.06, 0);
  seg1.rotation.z = side * -0.45;
  seg1.rotation.x = -0.15;

  const seg2 = addShadowMesh(horn, midGeom, hornMat, side * 0.065, 0.14, -0.02);
  seg2.rotation.z = side * -1.05;
  seg2.rotation.x = -0.25;

  const seg3 = addShadowMesh(horn, tipGeom, hornMat, side * 0.135, 0.17, -0.05);
  seg3.rotation.z = side * -1.65;
  seg3.rotation.x = -0.3;

  return horn;
}

function buildPinkBow(mat: THREE.Material, knotMat: THREE.Material): THREE.Group {
  const bow = new THREE.Group();
  const loopGeom = getSharedGeometry('tibbie-bow-loop', () => new THREE.SphereGeometry(0.075, 10, 8));
  const knotGeom = getSharedGeometry('tibbie-bow-knot', () => new THREE.SphereGeometry(0.042, 8, 8));
  const tailGeom = getSharedGeometry('tibbie-bow-tail', () => new THREE.BoxGeometry(0.04, 0.12, 0.018));

  const leftLoop = addShadowMesh(bow, loopGeom, mat, -0.065, 0.01, 0);
  leftLoop.scale.set(1.2, 0.85, 0.55);
  leftLoop.rotation.z = 0.28;

  const rightLoop = addShadowMesh(bow, loopGeom, mat, 0.065, 0.01, 0);
  rightLoop.scale.set(1.2, 0.85, 0.55);
  rightLoop.rotation.z = -0.28;

  addShadowMesh(bow, knotGeom, knotMat, 0, 0.005, 0.015);

  const tailL = addShadowMesh(bow, tailGeom, mat, -0.035, -0.07, -0.005);
  tailL.rotation.z = -0.25;
  const tailR = addShadowMesh(bow, tailGeom, mat, 0.035, -0.07, -0.005);
  tailR.rotation.z = 0.25;

  return bow;
}

export function buildSheepCharacterModel(
  characterId: SheepCharacterId,
  skeleton: CharacterSkeleton,
  materials: InstanceMaterialTracker,
): void {
  const pal = SHEEP_PALETTES[characterId];
  const facePal = FACE_PALETTES[characterId];
  const props = getSkeletonProportions(characterId, 'sheep');
  const isChubby = characterId === 'lanyangyang';
  const isAthletic = characterId === 'feiyangyang';

  // Per-instance flashable wool + skin + face materials (textures stay shared!)
  const woolMat = materials.createFlashMaterial({
    color: pal.woolColor,
    roughness: 0.82,
    metalness: 0.02,
  });
  const woolAltMat = materials.createFlashMaterial({
    color: pal.woolAltColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const skinMat = materials.createFlashMaterial({
    color: pal.limbColor,
    roughness: 0.68,
    metalness: 0.02,
  });

  const faceTex = getCharacterFaceTexture(characterId);
  const faceMat = materials.createFlashMaterial({
    color: faceTex ? 0xffffff : facePal.skinHex,
    map: faceTex,
    roughness: 0.58,
    metalness: 0.02,
  });

  const hornMat = getW04Material(`sheep-horn-${characterId}`, {
    color: pal.hornColor,
    roughness: 0.42,
    metalness: 0.1,
  });
  const shoeMainMat = getW04Material(`sheep-shoe-main-${characterId}`, {
    color: pal.shoePrimary,
    roughness: 0.48,
    metalness: 0.08,
  });
  const shoeAccentMat = getW04Material(`sheep-shoe-acc-${characterId}`, {
    color: pal.shoeAccent,
    roughness: 0.55,
    metalness: 0.05,
  });
  const soleMat = getW04Material('shoe-sole-dark', {
    color: 0x1e293b,
    roughness: 0.85,
  });

  // 1. Fluffy Wool Torso Cluster (hips + spine + chest)
  const torsoRadius = isChubby ? 0.35 : isAthletic ? 0.32 : 0.3;
  const hipWoolGeom = getSharedGeometry(`sheep-hip-${isChubby ? 'chubby' : 'std'}`, () =>
    new THREE.SphereGeometry(torsoRadius * 0.96, 14, 12),
  );
  const hipMesh = addShadowMesh(skeleton.hips, hipWoolGeom, woolMat, 0, 0.06, 0);
  hipMesh.scale.set(isChubby ? 1.14 : 1.0, 0.84, isChubby ? 1.12 : 0.96);

  const chestWoolGeom = getSharedGeometry(`sheep-chest-${characterId}`, () =>
    new THREE.CapsuleGeometry(torsoRadius * 0.94, props.chestLen * 0.52, 8, 14),
  );
  const chestMesh = addShadowMesh(skeleton.chest, chestWoolGeom, woolMat, 0, props.chestLen * 0.38, 0);
  chestMesh.scale.set(isAthletic ? 1.16 : isChubby ? 1.14 : 1.02, 1.0, isChubby ? 1.1 : 0.94);

  // Decorative perimeter wool puffs around chest & collar for unmistakable fluffy sheep silhouette
  const puffGeom = getSharedGeometry('sheep-wool-puff', () => new THREE.SphereGeometry(0.14, 10, 8));
  const puffOffsets: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.24, 0.08, 0.14, 0.95],
    [-0.24, 0.08, 0.14, 0.95],
    [0.22, 0.12, -0.15, 0.92],
    [-0.22, 0.12, -0.15, 0.92],
    [0, 0.05, -0.24, 1.05],
    [0, 0.24, 0.18, 0.85],
    [0.18, 0.26, 0.08, 0.8],
    [-0.18, 0.26, 0.08, 0.8],
  ];
  for (let i = 0; i < puffOffsets.length; i++) {
    const [px, py, pz, ps] = puffOffsets[i]!;
    const p = addShadowMesh(
      skeleton.chest,
      puffGeom,
      i % 2 === 0 ? woolMat : woolAltMat,
      px * (isChubby ? 1.14 : 1.0),
      py,
      pz * (isChubby ? 1.12 : 1.0),
    );
    p.scale.setScalar(ps);
  }

  // Cute stubby cotton tail
  const tailGeom = getSharedGeometry('sheep-cotton-tail', () => new THREE.SphereGeometry(0.12, 10, 8));
  addShadowMesh(skeleton.tailBase, tailGeom, woolAltMat, 0, 0.02, -0.05);

  // 2. Neck & Head + Expressive Curved Face Plate
  const neckGeom = getSharedGeometry('sheep-neck', () => new THREE.CylinderGeometry(0.12, 0.15, 0.18, 10));
  addShadowMesh(skeleton.neck, neckGeom, skinMat, 0, 0.05, 0);

  const headR = props.headRadius;
  const headBaseGeom = getSharedGeometry(`sheep-head-${headR.toFixed(2)}`, () =>
    new THREE.SphereGeometry(headR, 18, 16),
  );
  const headMesh = addShadowMesh(skeleton.head, headBaseGeom, skinMat, 0, headR * 0.22, 0);
  headMesh.scale.set(1.04, 0.97, 0.98);

  // Curved front-facing face plate (+Z) so CanvasTexture is crisp and undistorted
  const facePlateGeom = getSharedGeometry(`sheep-face-plate-${headR.toFixed(2)}`, () =>
    new THREE.SphereGeometry(
      headR * 1.022,
      16,
      14,
      Math.PI * 0.22,
      Math.PI * 0.56,
      Math.PI * 0.25,
      Math.PI * 0.54,
    ),
  );
  const facePlate = new THREE.Mesh(facePlateGeom, faceMat);
  facePlate.position.set(0, headR * 0.22, 0.008);
  facePlate.scale.set(1.04, 0.97, 0.98);
  skeleton.head.add(facePlate);

  // Subtle 3D glossy eye spheres as backup depth for headless/close-up silhouettes when faceTex is null
  if (!faceTex) {
    const eyeGeom = getSharedGeometry('fallback-eye', () => new THREE.SphereGeometry(0.052, 8, 8));
    const eyeMat = getW04Material('fallback-eye-dark', { color: 0x0f172a, roughness: 0.2 });
    addShadowMesh(skeleton.head, eyeGeom, eyeMat, 0.12, headR * 0.3, headR * 0.88);
    addShadowMesh(skeleton.head, eyeGeom, eyeMat, -0.12, headR * 0.3, headR * 0.88);
  }

  // Fluffy wool hair cap crowning the back & top of head
  const hairPuffGeom = getSharedGeometry('sheep-hair-puff', () => new THREE.SphereGeometry(0.155, 10, 8));
  const hairCluster: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, headR + 0.03, 0.06, 1.1],
    [-0.17, headR - 0.02, 0.02, 0.96],
    [0.17, headR - 0.02, 0.02, 0.96],
    [-0.26, headR * 0.62, -0.1, 0.92],
    [0.26, headR * 0.62, -0.1, 0.92],
    [0, headR * 0.72, -0.26, 1.12],
    [-0.16, headR * 0.32, -0.27, 0.94],
    [0.16, headR * 0.32, -0.27, 0.94],
    [0, headR * 0.1, -0.28, 0.96],
  ];
  for (let i = 0; i < hairCluster.length; i++) {
    const [hx, hy, hz, hs] = hairCluster[i]!;
    const puff = addShadowMesh(skeleton.head, hairPuffGeom, i % 3 === 0 ? woolAltMat : woolMat, hx, hy, hz);
    puff.scale.setScalar(hs);
  }

  // Curved Sheep Horns (left & right)
  const leftHorn = buildCurvedHorn(1, hornMat, characterId);
  leftHorn.position.set(0.24, headR * 0.78, 0.02);
  skeleton.head.add(leftHorn);

  const rightHorn = buildCurvedHorn(-1, hornMat, characterId);
  rightHorn.position.set(-0.24, headR * 0.78, 0.02);
  skeleton.head.add(rightHorn);

  // Soft Sheep Ears mounted on ear bones for floppy bounce!
  const earGeom = getSharedGeometry('sheep-ear', () => new THREE.SphereGeometry(0.11, 10, 8));
  const innerEarMat = getW04Material('sheep-ear-inner', { color: 0xfbcfe8, roughness: 0.75 });
  const buildEar = (bone: THREE.Group, side: 1 | -1) => {
    const outer = addShadowMesh(bone, earGeom, skinMat, side * 0.08, -0.02, 0);
    outer.scale.set(1.25, 0.56, 0.42);
    outer.rotation.z = side * -0.32;
    const inner = addShadowMesh(bone, earGeom, innerEarMat, side * 0.08, -0.02, 0.022);
    inner.scale.set(0.85, 0.34, 0.2);
    inner.rotation.z = side * -0.32;
  };
  buildEar(skeleton.leftEarBone, 1);
  buildEar(skeleton.rightEarBone, -1);

  // 3. Arms & Hands
  const upperArmGeom = getSharedGeometry(`sheep-uarm-${props.upperArmLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(isAthletic ? 0.095 : 0.082, props.upperArmLen * 0.58, 6, 10),
  );
  const foreArmGeom = getSharedGeometry(`sheep-farm-${props.foreArmLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(isAthletic ? 0.084 : 0.072, props.foreArmLen * 0.56, 6, 10),
  );
  const handGeom = getSharedGeometry('sheep-hand', () => new THREE.SphereGeometry(0.086, 10, 8));
  const shoulderPuffGeom = getSharedGeometry('sheep-shoulder-puff', () => new THREE.SphereGeometry(0.125, 10, 8));

  addShadowMesh(skeleton.leftShoulder, shoulderPuffGeom, woolMat, 0.01, -0.01, 0);
  addShadowMesh(skeleton.rightShoulder, shoulderPuffGeom, woolMat, -0.01, -0.01, 0);

  addShadowMesh(skeleton.leftUpperArm, upperArmGeom, skinMat, 0, -props.upperArmLen * 0.5, 0);
  addShadowMesh(skeleton.leftForeArm, foreArmGeom, skinMat, 0, -props.foreArmLen * 0.5, 0);
  addShadowMesh(skeleton.leftHand, handGeom, skinMat, 0, -0.03, 0.02);

  addShadowMesh(skeleton.rightUpperArm, upperArmGeom, skinMat, 0, -props.upperArmLen * 0.5, 0);
  addShadowMesh(skeleton.rightForeArm, foreArmGeom, skinMat, 0, -props.foreArmLen * 0.5, 0);
  addShadowMesh(skeleton.rightHand, handGeom, skinMat, 0, -0.03, 0.02);

  // 4. Legs & Stylish Sheep Sneakers / Boots
  const thighGeom = getSharedGeometry(`sheep-thigh-${props.thighLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(isChubby ? 0.105 : 0.092, props.thighLen * 0.55, 6, 10),
  );
  const shinGeom = getSharedGeometry(`sheep-shin-${props.shinLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(0.08, props.shinLen * 0.56, 6, 10),
  );
  const shoeUpperGeom = getSharedGeometry('sheep-shoe-upper', () => new THREE.BoxGeometry(0.17, 0.12, 0.28));
  const shoeToeGeom = getSharedGeometry('sheep-shoe-toe', () => new THREE.SphereGeometry(0.088, 10, 8));
  const shoeSoleGeom = getSharedGeometry('sheep-shoe-sole', () => new THREE.BoxGeometry(0.185, 0.04, 0.31));
  const shoeStripeGeom = getSharedGeometry('sheep-shoe-stripe', () => new THREE.BoxGeometry(0.18, 0.035, 0.12));

  const buildLeg = (thigh: THREE.Group, shin: THREE.Group, foot: THREE.Group) => {
    addShadowMesh(thigh, thighGeom, skinMat, 0, -props.thighLen * 0.5, 0);
    addShadowMesh(shin, shinGeom, skinMat, 0, -props.shinLen * 0.5, 0);
    addShadowMesh(foot, shoeUpperGeom, shoeMainMat, 0, -0.04, 0.04);
    const toe = addShadowMesh(foot, shoeToeGeom, shoeAccentMat, 0, -0.05, 0.16);
    toe.scale.set(0.95, 0.72, 1.0);
    addShadowMesh(foot, shoeSoleGeom, soleMat, 0, -0.105, 0.05);
    addShadowMesh(foot, shoeStripeGeom, shoeAccentMat, 0, -0.03, 0.03);
  };
  buildLeg(skeleton.leftThigh, skeleton.leftShin, skeleton.leftFoot);
  buildLeg(skeleton.rightThigh, skeleton.rightShin, skeleton.rightFoot);

  // 5. Iconic Per-Character 3D Signatures!
  switch (characterId) {
    case 'xiyangyang': {
      // Iconic front swirl hair curl on crestBone
      const curlGeom = getSharedGeometry('weslie-curl', () => new THREE.TorusGeometry(0.095, 0.046, 8, 14, Math.PI * 1.45));
      const curl = addShadowMesh(skeleton.crestBone, curlGeom, woolMat, 0, 0.05, 0.17);
      curl.rotation.set(0.25, 0.2, 0.65);

      // Sky-blue neck ribbon + trailing ribbon tails + gleaming golden bell (铃铛)!
      const ribbonMat = getW04Material('weslie-ribbon-blue', { color: 0x0ea5e9, roughness: 0.42 });
      const bellMat = getW04Material('weslie-bell-gold', {
        color: 0xfacc15,
        roughness: 0.22,
        metalness: 0.72,
        emissive: 0xca8a04,
        emissiveIntensity: 0.18,
      });
      const collarGeom = getSharedGeometry('weslie-collar', () => new THREE.TorusGeometry(0.21, 0.042, 8, 18));
      const collar = addShadowMesh(skeleton.chest, collarGeom, ribbonMat, 0, props.chestLen - 0.01, 0.01);
      collar.rotation.x = Math.PI / 2;

      const tailRibbonGeom = getSharedGeometry('weslie-ribbon-tail', () => new THREE.BoxGeometry(0.055, 0.19, 0.02));
      const rTail1 = addShadowMesh(skeleton.chest, tailRibbonGeom, ribbonMat, -0.05, props.chestLen - 0.11, 0.22);
      rTail1.rotation.z = -0.28;
      const rTail2 = addShadowMesh(skeleton.chest, tailRibbonGeom, ribbonMat, 0.05, props.chestLen - 0.11, 0.22);
      rTail2.rotation.z = 0.28;

      const bellGeom = getSharedGeometry('weslie-bell', () => new THREE.SphereGeometry(0.095, 14, 12));
      addShadowMesh(skeleton.chest, bellGeom, bellMat, 0, props.chestLen - 0.08, 0.25);
      const bellSlitGeom = getSharedGeometry('weslie-bell-slit', () => new THREE.BoxGeometry(0.14, 0.022, 0.04));
      addShadowMesh(skeleton.chest, bellSlitGeom, soleMat, 0, props.chestLen - 0.11, 0.32);
      break;
    }

    case 'meiyangyang': {
      // Twin rosy-pink ribbon bows on her curved horns!
      const bowMat = getW04Material('tibbie-bow-pink', { color: 0xf43f5e, roughness: 0.45 });
      const bowKnotMat = getW04Material('tibbie-bow-knot', { color: 0xfb7185, roughness: 0.35 });
      const leftBow = buildPinkBow(bowMat, bowKnotMat);
      leftBow.position.set(0.27, headR * 0.88, 0.07);
      leftBow.rotation.set(-0.1, 0.25, -0.3);
      skeleton.head.add(leftBow);

      const rightBow = buildPinkBow(bowMat, bowKnotMat);
      rightBow.position.set(-0.27, headR * 0.88, 0.07);
      rightBow.rotation.set(-0.1, -0.25, 0.3);
      skeleton.head.add(rightBow);

      // Delicate wool cheek curls & pink knitted neck scarf
      const scarfMat = getW04Material('tibbie-scarf', { color: 0xf472b6, roughness: 0.65 });
      const scarfGeom = getSharedGeometry('tibbie-scarf-ring', () => new THREE.TorusGeometry(0.22, 0.055, 8, 18));
      const scarf = addShadowMesh(skeleton.chest, scarfGeom, scarfMat, 0, props.chestLen - 0.01, 0.02);
      scarf.rotation.x = Math.PI / 2;

      const scarfEndGeom = getSharedGeometry('tibbie-scarf-end', () => new THREE.BoxGeometry(0.11, 0.24, 0.04));
      const scarfEnd = addShadowMesh(skeleton.chest, scarfEndGeom, scarfMat, 0.11, props.chestLen - 0.14, 0.22);
      scarfEnd.rotation.z = 0.18;

      // Fluffy white boot cuffs
      const cuffGeom = getSharedGeometry('tibbie-boot-cuff', () => new THREE.TorusGeometry(0.095, 0.032, 8, 12));
      const lCuff = addShadowMesh(skeleton.leftFoot, cuffGeom, woolMat, 0, 0.03, 0.02);
      lCuff.rotation.x = Math.PI / 2;
      const rCuff = addShadowMesh(skeleton.rightFoot, cuffGeom, woolMat, 0, 0.03, 0.02);
      rCuff.rotation.x = Math.PI / 2;
      break;
    }

    case 'lanyangyang': {
      // Iconic 3-tier swirled soft-serve ice-cream tuft ("便便头") on crestBone!
      const swirl1 = getSharedGeometry('paddi-swirl-1', () => new THREE.TorusGeometry(0.15, 0.075, 10, 16));
      const swirl2 = getSharedGeometry('paddi-swirl-2', () => new THREE.TorusGeometry(0.1, 0.062, 10, 16));
      const swirlTip = getSharedGeometry('paddi-swirl-tip', () => new THREE.ConeGeometry(0.088, 0.18, 12));

      const s1 = addShadowMesh(skeleton.crestBone, swirl1, woolMat, 0, 0.04, 0.02);
      s1.rotation.x = Math.PI / 2;
      const s2 = addShadowMesh(skeleton.crestBone, swirl2, woolAltMat, 0, 0.14, 0.01);
      s2.rotation.x = Math.PI / 2;
      const tip = addShadowMesh(skeleton.crestBone, swirlTip, woolMat, 0, 0.27, -0.01);
      tip.rotation.z = 0.22;
      tip.rotation.x = -0.15;

      // Iconic bright yellow bib with star/clover emblem!
      const bibMat = getW04Material('paddi-bib-yellow', { color: 0xfacc15, roughness: 0.55 });
      const bibTrimMat = getW04Material('paddi-bib-trim', { color: 0xfef08a, roughness: 0.5 });
      const cloverMat = getW04Material('paddi-bib-clover', { color: 0x22c55e, roughness: 0.45 });

      const bibGeom = getSharedGeometry('paddi-bib', () => new THREE.CylinderGeometry(0.14, 0.24, 0.26, 12, 1, false, -0.9, 1.8));
      addShadowMesh(skeleton.chest, bibGeom, bibMat, 0, props.chestLen - 0.13, 0.17);

      const bibStrapGeom = getSharedGeometry('paddi-bib-strap', () => new THREE.TorusGeometry(0.22, 0.026, 6, 16));
      const strap = addShadowMesh(skeleton.chest, bibStrapGeom, bibTrimMat, 0, props.chestLen - 0.01, 0.01);
      strap.rotation.x = Math.PI / 2;

      const starGeom = getSharedGeometry('paddi-bib-emblem', () => new THREE.OctahedronGeometry(0.055, 0));
      const emblem = addShadowMesh(skeleton.chest, starGeom, cloverMat, 0, props.chestLen - 0.15, 0.36);
      emblem.scale.set(1, 1, 0.35);
      break;
    }

    case 'feiyangyang': {
      // Sky-blue forehead athletic sweatband + matching wristbands!
      const bandMat = getW04Material('sparky-sweatband', { color: 0x0ea5e9, roughness: 0.52 });
      const bandStripeMat = getW04Material('sparky-band-stripe', { color: 0xf8fafc, roughness: 0.45 });

      const headbandGeom = getSharedGeometry('sparky-headband', () => new THREE.TorusGeometry(headR * 0.96, 0.052, 8, 22));
      const headband = addShadowMesh(skeleton.head, headbandGeom, bandMat, 0, headR * 0.68, 0.02);
      headband.rotation.x = Math.PI / 2 + 0.12;

      const badgeGeom = getSharedGeometry('sparky-band-badge', () => new THREE.BoxGeometry(0.14, 0.05, 0.04));
      addShadowMesh(skeleton.head, badgeGeom, bandStripeMat, 0, headR * 0.66, headR * 0.96);

      // Wristbands on both forearms
      const wristGeom = getSharedGeometry('sparky-wristband', () => new THREE.CylinderGeometry(0.088, 0.088, 0.09, 10));
      addShadowMesh(skeleton.leftForeArm, wristGeom, bandMat, 0, -props.foreArmLen * 0.78, 0);
      addShadowMesh(skeleton.rightForeArm, wristGeom, bandMat, 0, -props.foreArmLen * 0.78, 0);

      // Sporty orange collar vest trim
      const vestTrimMat = getW04Material('sparky-vest-orange', { color: 0xea580c, roughness: 0.5 });
      const vestCollarGeom = getSharedGeometry('sparky-vest-collar', () => new THREE.TorusGeometry(0.24, 0.04, 8, 16));
      const vCollar = addShadowMesh(skeleton.chest, vestCollarGeom, vestTrimMat, 0, props.chestLen - 0.02, 0.02);
      vCollar.rotation.x = Math.PI / 2;
      break;
    }

    case 'nuanyangyang': {
      // Iconic red/pink heart shoulder-bag slung diagonally across chest + rosy wool hair bow!
      const bagMat = getW04Material('jonie-heart-bag', { color: 0xe11d48, roughness: 0.44 });
      const bagStrapMat = getW04Material('jonie-bag-strap', { color: 0xfde047, roughness: 0.45 });
      const hairBowMat = getW04Material('jonie-hair-bow', { color: 0xfb7185, roughness: 0.45 });

      const hairBow = buildPinkBow(hairBowMat, bagStrapMat);
      hairBow.position.set(0.18, headR + 0.05, 0.16);
      hairBow.rotation.set(-0.2, 0.2, -0.35);
      hairBow.scale.setScalar(1.15);
      skeleton.head.add(hairBow);

      // Diagonal crossbody strap
      const strapGeom = getSharedGeometry('jonie-cross-strap', () => new THREE.TorusGeometry(0.36, 0.024, 6, 20));
      const crossStrap = addShadowMesh(skeleton.chest, strapGeom, bagStrapMat, 0, 0.05, 0.02);
      crossStrap.rotation.set(0.18, 0.25, 0.72);

      // Sculpted 3D Heart Pouch on side-front hip
      const heartGroup = new THREE.Group();
      heartGroup.position.set(0.26, -0.02, 0.22);
      heartGroup.rotation.y = 0.45;
      const lobeGeom = getSharedGeometry('jonie-heart-lobe', () => new THREE.SphereGeometry(0.085, 10, 8));
      const tipGeom = getSharedGeometry('jonie-heart-tip', () => new THREE.ConeGeometry(0.115, 0.16, 10));
      addShadowMesh(heartGroup, lobeGeom, bagMat, -0.052, 0.04, 0);
      addShadowMesh(heartGroup, lobeGeom, bagMat, 0.052, 0.04, 0);
      const hTip = addShadowMesh(heartGroup, tipGeom, bagMat, 0, -0.06, 0);
      hTip.rotation.x = Math.PI;
      hTip.scale.set(1.1, 1, 0.65);
      const claspGeom = getSharedGeometry('jonie-heart-clasp', () => new THREE.SphereGeometry(0.026, 8, 8));
      addShadowMesh(heartGroup, claspGeom, bagStrapMat, 0, 0.02, 0.08);
      skeleton.hips.add(heartGroup);
      break;
    }

    case 'manyangyang': {
      // 3D Round Golden Spectacles (眼镜)
      const frameMat = getW04Material('slowy-glasses-gold', {
        color: 0xd97706,
        roughness: 0.25,
        metalness: 0.75,
      });
      const lensMat = getW04Material('slowy-glasses-lens', {
        color: 0xe0f2fe,
        roughness: 0.1,
        metalness: 0.15,
        transparent: true,
        opacity: 0.45,
      });
      const rimGeom = getSharedGeometry('slowy-glasses-rim', () => new THREE.TorusGeometry(0.095, 0.015, 8, 18));
      const lensGeom = getSharedGeometry('slowy-glasses-lens', () => new THREE.CircleGeometry(0.088, 16));
      const bridgeGeom = getSharedGeometry('slowy-glasses-bridge', () => new THREE.CylinderGeometry(0.012, 0.012, 0.08, 6));

      const leftRim = addShadowMesh(skeleton.head, rimGeom, frameMat, 0.125, headR * 0.26, headR * 0.99);
      const rightRim = addShadowMesh(skeleton.head, rimGeom, frameMat, -0.125, headR * 0.26, headR * 0.99);
      leftRim.rotation.y = 0.18;
      rightRim.rotation.y = -0.18;

      const leftLens = new THREE.Mesh(lensGeom, lensMat);
      leftLens.position.set(0.125, headR * 0.26, headR * 0.985);
      leftLens.rotation.y = 0.18;
      const rightLens = new THREE.Mesh(lensGeom, lensMat);
      rightLens.position.set(-0.125, headR * 0.26, headR * 0.985);
      rightLens.rotation.y = -0.18;
      skeleton.head.add(leftLens, rightLens);

      const bridge = addShadowMesh(skeleton.head, bridgeGeom, frameMat, 0, headR * 0.27, headR * 1.0);
      bridge.rotation.z = Math.PI / 2;

      // Bushy White Elder Beard & Mustache
      const beardGeom = getSharedGeometry('slowy-beard-puff', () => new THREE.SphereGeometry(0.115, 10, 8));
      addShadowMesh(skeleton.head, beardGeom, woolMat, 0, -0.12, headR * 0.78).scale.set(1.25, 1.35, 0.85);
      addShadowMesh(skeleton.head, beardGeom, woolAltMat, 0.11, -0.05, headR * 0.76).scale.set(0.85, 0.9, 0.75);
      addShadowMesh(skeleton.head, beardGeom, woolAltMat, -0.11, -0.05, headR * 0.76).scale.set(0.85, 0.9, 0.75);
      addShadowMesh(skeleton.head, beardGeom, woolMat, 0, -0.24, headR * 0.74).scale.set(0.75, 1.0, 0.65);

      // Iconic Sprouting Green 智慧草 (Wisdom Grass Leaf) on crestBone — sways & glows!
      const wisdomMat = materials.createAnimatedMaterial({
        color: 0x84cc16,
        emissive: 0x4d7c0f,
        emissiveIntensity: 0.2,
        roughness: 0.35,
      });
      skeleton.wisdomGlowMat = wisdomMat;

      const stemGeom = getSharedGeometry('slowy-wisdom-stem', () => new THREE.CylinderGeometry(0.016, 0.022, 0.24, 8));
      const leafGeom = getSharedGeometry('slowy-wisdom-leaf', () => new THREE.SphereGeometry(0.095, 10, 8));

      addShadowMesh(skeleton.crestBone, stemGeom, wisdomMat, 0, 0.12, 0);
      const leafL = addShadowMesh(skeleton.crestBone, leafGeom, wisdomMat, 0.085, 0.24, 0.02);
      leafL.scale.set(1.4, 0.42, 0.75);
      leafL.rotation.z = 0.42;
      const leafR = addShadowMesh(skeleton.crestBone, leafGeom, wisdomMat, -0.085, 0.22, -0.01);
      leafR.scale.set(1.25, 0.38, 0.68);
      leafR.rotation.z = -0.48;

      // Elder Village Chief Lab-Coat Vest with Golden Buttons
      const coatMat = getW04Material('slowy-lab-coat', { color: 0xf8fafc, roughness: 0.6 });
      const btnMat = getW04Material('slowy-coat-btn', { color: 0xf59e0b, roughness: 0.3, metalness: 0.6 });
      const coatGeom = getSharedGeometry('slowy-coat-panel', () => new THREE.BoxGeometry(0.14, 0.34, 0.05));
      const lPanel = addShadowMesh(skeleton.chest, coatGeom, coatMat, 0.16, 0.06, 0.25);
      lPanel.rotation.y = 0.32;
      const rPanel = addShadowMesh(skeleton.chest, coatGeom, coatMat, -0.16, 0.06, 0.25);
      rPanel.rotation.y = -0.32;
      const btnGeom = getSharedGeometry('slowy-coat-button', () => new THREE.SphereGeometry(0.022, 8, 8));
      addShadowMesh(skeleton.chest, btnGeom, btnMat, 0.12, 0.14, 0.29);
      addShadowMesh(skeleton.chest, btnGeom, btnMat, 0.12, 0.02, 0.29);
      break;
    }
  }
}

export function isSheepCharacter(id: CharacterId): id is SheepCharacterId {
  return (
    id === 'xiyangyang' ||
    id === 'meiyangyang' ||
    id === 'lanyangyang' ||
    id === 'feiyangyang' ||
    id === 'nuanyangyang' ||
    id === 'manyangyang'
  );
}
