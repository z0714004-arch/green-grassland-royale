import * as THREE from 'three';
import type { CharacterId } from '@contracts/index';
import { FACE_PALETTES, getCharacterFaceTexture } from './faceTextures';
import {
  getSharedGeometry,
  getW04Material,
  type InstanceMaterialTracker,
} from './resourcePool';
import { getSkeletonProportions, type CharacterSkeleton } from './rigSkeleton';

export type WolfCharacterId = 'huitailang' | 'hongtailang' | 'xiaohuihui';

interface WolfPalette {
  furPrimary: number;
  furBelly: number;
  earInner: number;
  bootPrimary: number;
  bootAccent: number;
}

const WOLF_PALETTES: Record<WolfCharacterId, WolfPalette> = {
  huitailang: {
    furPrimary: 0x64748b,
    furBelly: 0xcbd5e1,
    earInner: 0xfda4af,
    bootPrimary: 0x334155,
    bootAccent: 0x94a3b8,
  },
  hongtailang: {
    furPrimary: 0x475569,
    furBelly: 0xe2e8f0,
    earInner: 0xfb7185,
    bootPrimary: 0x991b1b,
    bootAccent: 0xf59e0b,
  },
  xiaohuihui: {
    furPrimary: 0x94a3b8,
    furBelly: 0xf1f5f9,
    earInner: 0xfbcfe8,
    bootPrimary: 0x475569,
    bootAccent: 0x38bdf8,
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

export function buildWolfCharacterModel(
  characterId: WolfCharacterId,
  skeleton: CharacterSkeleton,
  materials: InstanceMaterialTracker,
): void {
  const pal = WOLF_PALETTES[characterId];
  const facePal = FACE_PALETTES[characterId];
  const props = getSkeletonProportions(characterId, 'wolf');
  const isCub = characterId === 'xiaohuihui';
  const isQueen = characterId === 'hongtailang';

  const furMat = materials.createFlashMaterial({
    color: pal.furPrimary,
    roughness: 0.76,
    metalness: 0.04,
  });
  const bellyMat = materials.createFlashMaterial({
    color: pal.furBelly,
    roughness: 0.78,
    metalness: 0.02,
  });

  const faceTex = getCharacterFaceTexture(characterId);
  const faceMat = materials.createFlashMaterial({
    color: faceTex ? 0xffffff : facePal.skinHex,
    map: faceTex,
    roughness: 0.56,
    metalness: 0.02,
  });

  const noseMat = getW04Material('wolf-nose-gloss', { color: 0x0f172a, roughness: 0.22, metalness: 0.15 });
  const earInnerMat = getW04Material(`wolf-ear-inner-${characterId}`, { color: pal.earInner, roughness: 0.7 });
  const bootMat = getW04Material(`wolf-boot-${characterId}`, { color: pal.bootPrimary, roughness: 0.5 });
  const bootTrimMat = getW04Material(`wolf-boot-trim-${characterId}`, { color: pal.bootAccent, roughness: 0.45 });

  // 1. Lean Lupine Torso (hips + chest + cream belly)
  const hipGeom = getSharedGeometry(`wolf-hip-${isCub ? 'cub' : 'adult'}`, () =>
    new THREE.SphereGeometry(isCub ? 0.26 : 0.24, 12, 10),
  );
  addShadowMesh(skeleton.hips, hipGeom, furMat, 0, 0.05, 0).scale.set(1.02, 0.85, 0.9);

  const chestGeom = getSharedGeometry(`wolf-chest-${characterId}`, () =>
    new THREE.CapsuleGeometry(isCub ? 0.25 : 0.26, props.chestLen * 0.65, 8, 12),
  );
  const chestMesh = addShadowMesh(skeleton.chest, chestGeom, furMat, 0, props.chestLen * 0.42, 0);
  chestMesh.scale.set(isQueen ? 0.95 : 1.04, 1.0, 0.86);

  // Lighter fur belly patch
  const bellyGeom = getSharedGeometry(`wolf-belly-${isCub ? 'cub' : 'adult'}`, () =>
    new THREE.SphereGeometry(isCub ? 0.21 : 0.22, 12, 10),
  );
  const belly = addShadowMesh(skeleton.chest, bellyGeom, bellyMat, 0, props.chestLen * 0.34, 0.12);
  belly.scale.set(0.84, 1.25, 0.6);

  // 2. Bushy Articulated 2-Segment Lupine Tail (tailBase -> tailTip)
  const tailBaseGeom = getSharedGeometry(`wolf-tail-base-${isCub ? 'cub' : 'adult'}`, () =>
    new THREE.CapsuleGeometry(isCub ? 0.095 : 0.115, isCub ? 0.24 : 0.36, 8, 10),
  );
  const tb = addShadowMesh(skeleton.tailBase, tailBaseGeom, furMat, 0, 0.04, isCub ? -0.15 : -0.2);
  tb.rotation.x = Math.PI * 0.42;

  const tailTipGeom = getSharedGeometry(`wolf-tail-tip-${isCub ? 'cub' : 'adult'}`, () =>
    new THREE.ConeGeometry(isCub ? 0.1 : 0.12, isCub ? 0.26 : 0.36, 10),
  );
  const tt = addShadowMesh(skeleton.tailTip, tailTipGeom, bellyMat, 0, 0.06, isCub ? -0.12 : -0.16);
  tt.rotation.x = -Math.PI * 0.42;

  // 3. Neck, Head, Projecting Lupine Snout & Pointed Wolf Ears
  const neckGeom = getSharedGeometry('wolf-neck', () => new THREE.CylinderGeometry(0.11, 0.14, 0.18, 10));
  addShadowMesh(skeleton.neck, neckGeom, furMat, 0, 0.05, 0);

  const headR = props.headRadius;
  const headGeom = getSharedGeometry(`wolf-head-${headR.toFixed(2)}`, () =>
    new THREE.SphereGeometry(headR, 18, 16),
  );
  const headMesh = addShadowMesh(skeleton.head, headGeom, furMat, 0, headR * 0.24, 0);
  headMesh.scale.set(1.06, 0.96, 1.0);

  // Cheek fur tufts for crisp wolf silhouette
  const cheekTuftGeom = getSharedGeometry('wolf-cheek-tuft', () => new THREE.ConeGeometry(0.085, 0.18, 8));
  const lTuft = addShadowMesh(skeleton.head, cheekTuftGeom, furMat, headR * 0.96, 0.0, 0.02);
  lTuft.rotation.z = -1.25;
  const rTuft = addShadowMesh(skeleton.head, cheekTuftGeom, furMat, -headR * 0.96, 0.0, 0.02);
  rTuft.rotation.z = 1.25;

  // Curved front face plate (+Z) with expressive CanvasTexture
  const facePlateGeom = getSharedGeometry(`wolf-face-plate-${headR.toFixed(2)}`, () =>
    new THREE.SphereGeometry(
      headR * 1.022,
      16,
      14,
      Math.PI * 0.22,
      Math.PI * 0.56,
      Math.PI * 0.24,
      Math.PI * 0.55,
    ),
  );
  const facePlate = new THREE.Mesh(facePlateGeom, faceMat);
  facePlate.position.set(0, headR * 0.24, 0.008);
  facePlate.scale.set(1.06, 0.96, 1.0);
  skeleton.head.add(facePlate);

  if (!faceTex) {
    const eyeGeom = getSharedGeometry('fallback-eye', () => new THREE.SphereGeometry(0.052, 8, 8));
    const eyeMat = getW04Material('fallback-eye-dark', { color: 0x0f172a, roughness: 0.2 });
    addShadowMesh(skeleton.head, eyeGeom, eyeMat, 0.12, headR * 0.34, headR * 0.88);
    addShadowMesh(skeleton.head, eyeGeom, eyeMat, -0.12, headR * 0.34, headR * 0.88);
  }

  // Sculpted 3D Projecting Wolf Snout + Glossy Black Nose Tip
  const snoutLen = isCub ? 0.18 : 0.25;
  const snoutGeom = getSharedGeometry(`wolf-snout-${isCub ? 'cub' : 'adult'}`, () =>
    new THREE.ConeGeometry(isCub ? 0.12 : 0.135, snoutLen, 10),
  );
  const snout = addShadowMesh(skeleton.head, snoutGeom, bellyMat, 0, 0.01, headR * 0.92 + snoutLen * 0.25);
  snout.rotation.x = Math.PI / 2 + 0.08;
  snout.scale.set(1.12, 1.0, 0.72);

  const noseTipGeom = getSharedGeometry('wolf-nose-tip', () => new THREE.SphereGeometry(0.055, 10, 8));
  addShadowMesh(skeleton.head, noseTipGeom, noseMat, 0, 0.035, headR * 0.95 + snoutLen * 0.76).scale.set(1.15, 0.85, 0.9);

  // Pointed Upright Wolf Ears on leftEarBone & rightEarBone
  const earH = isCub ? 0.34 : 0.32;
  const earR = isCub ? 0.115 : 0.105;
  const outerEarGeom = getSharedGeometry(`wolf-ear-outer-${isCub ? 'cub' : 'adult'}`, () =>
    new THREE.ConeGeometry(earR, earH, 8),
  );
  const innerEarGeom = getSharedGeometry(`wolf-ear-inner-${isCub ? 'cub' : 'adult'}`, () =>
    new THREE.ConeGeometry(earR * 0.62, earH * 0.72, 6),
  );

  const buildWolfEar = (bone: THREE.Group, side: 1 | -1, notched: boolean) => {
    const outer = addShadowMesh(bone, outerEarGeom, furMat, 0, earH * 0.42, 0);
    outer.rotation.z = side * -0.18;
    outer.scale.set(1.0, notched ? 0.86 : 1.0, 0.65);

    const inner = addShadowMesh(bone, innerEarGeom, earInnerMat, 0, earH * 0.38, 0.038);
    inner.rotation.z = side * -0.18;
    inner.scale.set(1.0, notched ? 0.82 : 1.0, 0.42);

    if (notched) {
      // Iconic Wolffy V-notch bite mark on left ear!
      const notchMat = getW04Material('wolffy-ear-notch', { color: 0x1e293b, roughness: 0.9 });
      const notchGeom = getSharedGeometry('wolffy-ear-notch', () => new THREE.BoxGeometry(0.06, 0.045, 0.085));
      const notch = addShadowMesh(bone, notchGeom, notchMat, side * 0.055, earH * 0.56, 0.0);
      notch.rotation.z = 0.55;
    }
  };
  buildWolfEar(skeleton.leftEarBone, 1, characterId === 'huitailang');
  buildWolfEar(skeleton.rightEarBone, -1, false);

  // 4. Arms & Legs
  const upperArmGeom = getSharedGeometry(`wolf-uarm-${props.upperArmLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(isCub ? 0.078 : 0.08, props.upperArmLen * 0.62, 6, 10),
  );
  const foreArmGeom = getSharedGeometry(`wolf-farm-${props.foreArmLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(isCub ? 0.07 : 0.072, props.foreArmLen * 0.6, 6, 10),
  );
  const pawGeom = getSharedGeometry('wolf-paw', () => new THREE.SphereGeometry(0.084, 10, 8));

  addShadowMesh(skeleton.leftUpperArm, upperArmGeom, furMat, 0, -props.upperArmLen * 0.5, 0);
  addShadowMesh(skeleton.leftForeArm, foreArmGeom, furMat, 0, -props.foreArmLen * 0.5, 0);
  addShadowMesh(skeleton.leftHand, pawGeom, bellyMat, 0, -0.03, 0.02);

  addShadowMesh(skeleton.rightUpperArm, upperArmGeom, furMat, 0, -props.upperArmLen * 0.5, 0);
  addShadowMesh(skeleton.rightForeArm, foreArmGeom, furMat, 0, -props.foreArmLen * 0.5, 0);
  addShadowMesh(skeleton.rightHand, pawGeom, bellyMat, 0, -0.03, 0.02);

  const thighGeom = getSharedGeometry(`wolf-thigh-${props.thighLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(isCub ? 0.092 : 0.095, props.thighLen * 0.6, 6, 10),
  );
  const shinGeom = getSharedGeometry(`wolf-shin-${props.shinLen.toFixed(2)}`, () =>
    new THREE.CapsuleGeometry(0.076, props.shinLen * 0.6, 6, 10),
  );
  const bootGeom = getSharedGeometry('wolf-boot', () => new THREE.BoxGeometry(0.16, 0.13, 0.28));
  const bootToeGeom = getSharedGeometry('wolf-boot-toe', () => new THREE.SphereGeometry(0.085, 10, 8));
  const bootCuffGeom = getSharedGeometry('wolf-boot-cuff', () => new THREE.CylinderGeometry(0.095, 0.09, 0.07, 10));

  const buildLeg = (thigh: THREE.Group, shin: THREE.Group, foot: THREE.Group) => {
    addShadowMesh(thigh, thighGeom, furMat, 0, -props.thighLen * 0.5, 0);
    addShadowMesh(shin, shinGeom, furMat, 0, -props.shinLen * 0.5, 0);
    addShadowMesh(foot, bootGeom, bootMat, 0, -0.04, 0.04);
    addShadowMesh(foot, bootToeGeom, bootTrimMat, 0, -0.05, 0.16).scale.set(0.95, 0.72, 1.0);
    addShadowMesh(foot, bootCuffGeom, bootTrimMat, 0, 0.04, 0.01);
  };
  buildLeg(skeleton.leftThigh, skeleton.leftShin, skeleton.leftFoot);
  buildLeg(skeleton.rightThigh, skeleton.rightShin, skeleton.rightFoot);

  // 5. Iconic Per-Character 3D Signatures!
  switch (characterId) {
    case 'huitailang': {
      // Iconic Patched Orange-Yellow Flat Cap (补丁破帽) on crestBone!
      const capMat = getW04Material('wolffy-cap-yellow', { color: 0xeab308, roughness: 0.68 });
      const patchMat = getW04Material('wolffy-cap-patch', { color: 0x92400e, roughness: 0.8 });
      const capBandMat = getW04Material('wolffy-cap-band', { color: 0x713f12, roughness: 0.75 });

      const capCrownGeom = getSharedGeometry('wolffy-cap-crown', () => new THREE.CylinderGeometry(0.27, 0.31, 0.16, 14));
      const capCrown = addShadowMesh(skeleton.crestBone, capCrownGeom, capMat, 0, 0.03, 0.02);
      capCrown.rotation.x = -0.1;
      capCrown.rotation.z = -0.08;

      const capBrimGeom = getSharedGeometry('wolffy-cap-brim', () => new THREE.BoxGeometry(0.32, 0.032, 0.24));
      const brim = addShadowMesh(skeleton.crestBone, capBrimGeom, capBandMat, 0, -0.03, 0.24);
      brim.rotation.x = 0.14;

      // Stitched square fabric patch on cap!
      const patchGeom = getSharedGeometry('wolffy-cap-patch-box', () => new THREE.BoxGeometry(0.11, 0.085, 0.035));
      const patch = addShadowMesh(skeleton.crestBone, patchGeom, patchMat, -0.12, 0.04, 0.27);
      patch.rotation.y = -0.35;
      patch.rotation.z = 0.15;

      // Purple-Grey Scarf with trailing knot
      const scarfMat = getW04Material('wolffy-scarf-purple', { color: 0x6d28d9, roughness: 0.62 });
      const scarfGeom = getSharedGeometry('wolffy-scarf-ring', () => new THREE.TorusGeometry(0.21, 0.052, 8, 18));
      const scarf = addShadowMesh(skeleton.chest, scarfGeom, scarfMat, 0, props.chestLen - 0.01, 0.01);
      scarf.rotation.x = Math.PI / 2;

      const scarfTailGeom = getSharedGeometry('wolffy-scarf-tail', () => new THREE.BoxGeometry(0.09, 0.24, 0.035));
      const sTail = addShadowMesh(skeleton.chest, scarfTailGeom, scarfMat, -0.1, props.chestLen - 0.14, 0.21);
      sTail.rotation.z = -0.22;

      // Tattered Dark-Slate Vest with Brass Buckles & Jagged Hem
      const vestMat = getW04Material('wolffy-vest-dark', { color: 0x334155, roughness: 0.78 });
      const buckleMat = getW04Material('wolffy-buckle-brass', { color: 0xd97706, roughness: 0.3, metalness: 0.7 });
      const vestSideGeom = getSharedGeometry('wolffy-vest-side', () => new THREE.BoxGeometry(0.15, 0.34, 0.28));
      addShadowMesh(skeleton.chest, vestSideGeom, vestMat, 0.18, 0.12, 0.0);
      addShadowMesh(skeleton.chest, vestSideGeom, vestMat, -0.18, 0.12, 0.0);
      const tatterGeom = getSharedGeometry('wolffy-vest-tatter', () => new THREE.ConeGeometry(0.05, 0.11, 4));
      for (const side of [1, -1] as const) {
        const t1 = addShadowMesh(skeleton.chest, tatterGeom, vestMat, side * 0.21, -0.07, 0.08);
        t1.rotation.x = Math.PI;
        const t2 = addShadowMesh(skeleton.chest, tatterGeom, vestMat, side * 0.15, -0.08, -0.08);
        t2.rotation.x = Math.PI;
      }
      const buckleGeom = getSharedGeometry('wolffy-buckle', () => new THREE.BoxGeometry(0.05, 0.05, 0.04));
      addShadowMesh(skeleton.chest, buckleGeom, buckleMat, 0.14, 0.02, 0.16);
      addShadowMesh(skeleton.chest, buckleGeom, buckleMat, -0.14, 0.02, 0.16);

      // Subtle 3D Cheek Scar Accent on Wolffy's left cheek (+X)
      const scarMat = getW04Material('wolffy-scar-red', { color: 0x7f1d1d, roughness: 0.7 });
      const scarGeom = getSharedGeometry('wolffy-cheek-scar', () => new THREE.BoxGeometry(0.11, 0.016, 0.016));
      const scar = addShadowMesh(skeleton.head, scarGeom, scarMat, 0.21, 0.02, headR * 0.88);
      scar.rotation.set(0, 0.45, -0.35);
      break;
    }

    case 'hongtailang': {
      // Gleaming 5-Point Metallic Golden Crown (皇冠) studded with ruby gems!
      const crownGoldMat = getW04Material('wolnie-crown-gold', {
        color: 0xf59e0b,
        roughness: 0.2,
        metalness: 0.82,
        emissive: 0xb45309,
        emissiveIntensity: 0.18,
      });
      const rubyMat = getW04Material('wolnie-crown-ruby', {
        color: 0xe11d48,
        roughness: 0.18,
        metalness: 0.2,
        emissive: 0xbe123c,
        emissiveIntensity: 0.4,
      });

      const crownBaseGeom = getSharedGeometry('wolnie-crown-base', () => new THREE.CylinderGeometry(0.16, 0.13, 0.1, 12));
      addShadowMesh(skeleton.crestBone, crownBaseGeom, crownGoldMat, 0, 0.04, 0.02);

      const spikeGeom = getSharedGeometry('wolnie-crown-spike', () => new THREE.ConeGeometry(0.04, 0.14, 6));
      const gemGeom = getSharedGeometry('wolnie-crown-gem', () => new THREE.OctahedronGeometry(0.028, 0));
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const sx = Math.sin(angle) * 0.13;
        const sz = Math.cos(angle) * 0.13 + 0.02;
        addShadowMesh(skeleton.crestBone, spikeGeom, crownGoldMat, sx, 0.14, sz);
        if (i === 0 || i === 1 || i === 4) {
          addShadowMesh(skeleton.crestBone, gemGeom, rubyMat, sx * 1.08, 0.05, sz + 0.015);
        }
      }

      // Iconic Flowing Crimson Royal Robe + Plush Snow-White Fur Trim + High Collar!
      const robeMat = getW04Material('wolnie-robe-red', { color: 0xdc2626, roughness: 0.48 });
      const furTrimMat = getW04Material('wolnie-fur-trim-white', { color: 0xf8fafc, roughness: 0.85 });

      const bodiceGeom = getSharedGeometry('wolnie-bodice', () => new THREE.CylinderGeometry(0.24, 0.27, 0.36, 14));
      addShadowMesh(skeleton.chest, bodiceGeom, robeMat, 0, 0.12, 0);

      // Dramatic high royal collar behind neck
      const highCollarGeom = getSharedGeometry('wolnie-high-collar', () =>
        new THREE.CylinderGeometry(0.28, 0.22, 0.24, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8),
      );
      const collarMatDouble = getW04Material('wolnie-robe-double', {
        color: 0xb91c1c,
        roughness: 0.48,
        side: THREE.DoubleSide,
      });
      addShadowMesh(skeleton.chest, highCollarGeom, collarMatDouble, 0, props.chestLen + 0.04, -0.02);

      // Plush white fur shoulder wrap
      const furWrapGeom = getSharedGeometry('wolnie-fur-wrap', () => new THREE.TorusGeometry(0.25, 0.068, 8, 18));
      const wrap = addShadowMesh(skeleton.chest, furWrapGeom, furTrimMat, 0, props.chestLen - 0.01, 0.0);
      wrap.rotation.x = Math.PI / 2;

      // Flowing flared royal skirt anchored to hips with white fur hem
      const skirtGeom = getSharedGeometry('wolnie-robe-skirt', () => new THREE.CylinderGeometry(0.24, 0.44, 0.56, 16));
      addShadowMesh(skeleton.hips, skirtGeom, robeMat, 0, -0.22, 0);

      const hemGeom = getSharedGeometry('wolnie-robe-hem', () => new THREE.TorusGeometry(0.43, 0.055, 8, 20));
      const hem = addShadowMesh(skeleton.hips, hemGeom, furTrimMat, 0, -0.49, 0);
      hem.rotation.x = Math.PI / 2;
      break;
    }

    case 'xiaohuihui': {
      // Adorable Sky-Blue Knotted Scarf fluttering at the neck + cute head fur tuft!
      const scarfMat = getW04Material('wilie-scarf-sky', { color: 0x38bdf8, roughness: 0.52 });
      const scarfStripeMat = getW04Material('wilie-scarf-stripe', { color: 0xe0f2fe, roughness: 0.45 });

      const scarfGeom = getSharedGeometry('wilie-scarf-ring', () => new THREE.TorusGeometry(0.2, 0.058, 8, 18));
      const scarf = addShadowMesh(skeleton.chest, scarfGeom, scarfMat, 0, props.chestLen - 0.01, 0.01);
      scarf.rotation.x = Math.PI / 2;

      const tailGeom = getSharedGeometry('wilie-scarf-tail', () => new THREE.BoxGeometry(0.095, 0.24, 0.036));
      const sTail = addShadowMesh(skeleton.chest, tailGeom, scarfMat, 0.09, props.chestLen - 0.13, 0.2);
      sTail.rotation.z = 0.28;
      const stripeGeom = getSharedGeometry('wilie-scarf-stripe-box', () => new THREE.BoxGeometry(0.1, 0.035, 0.04));
      addShadowMesh(skeleton.chest, stripeGeom, scarfStripeMat, 0.11, props.chestLen - 0.2, 0.2);

      // Cute fluffy cub forehead fur tuft on crestBone!
      const tuftGeom = getSharedGeometry('wilie-cub-tuft', () => new THREE.ConeGeometry(0.075, 0.16, 8));
      const t1 = addShadowMesh(skeleton.crestBone, tuftGeom, furMat, 0, 0.04, 0.09);
      t1.rotation.x = 0.45;
      const t2 = addShadowMesh(skeleton.crestBone, tuftGeom, bellyMat, 0.06, 0.02, 0.07);
      t2.rotation.set(0.35, 0, -0.35);
      t2.scale.setScalar(0.75);
      break;
    }
  }
}

export function isWolfCharacter(id: CharacterId): id is WolfCharacterId {
  return id === 'huitailang' || id === 'hongtailang' || id === 'xiaohuihui';
}
