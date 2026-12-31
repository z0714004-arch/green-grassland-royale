import * as THREE from 'three';
import type { CharacterId, Faction } from '@contracts/index';
import {
  getSharedGeometry,
  getW04Material,
  type InstanceMaterialTracker,
} from './resourcePool';

/**
 * Articulated hierarchical cartoon-humanoid skeleton for Window 04.
 *
 * Coordinate convention (matches W05 third-person camera yaw + PI):
 *  - +Z = Character forward (face, snout, chest front)
 *  - +Y = Up
 *  - -X = Character right side (right arm & rightHandSocket)
 *  - +X = Character left side (left arm & build tablet)
 */
export interface CharacterSkeleton {
  readonly root: THREE.Group;
  readonly rigRoot: THREE.Group;
  readonly hips: THREE.Group;
  readonly spine: THREE.Group;
  readonly chest: THREE.Group;
  readonly neck: THREE.Group;
  readonly head: THREE.Group;

  readonly leftShoulder: THREE.Group;
  readonly leftUpperArm: THREE.Group;
  readonly leftForeArm: THREE.Group;
  readonly leftHand: THREE.Group;

  readonly rightShoulder: THREE.Group;
  readonly rightUpperArm: THREE.Group;
  readonly rightForeArm: THREE.Group;
  readonly rightHand: THREE.Group;

  readonly leftThigh: THREE.Group;
  readonly leftShin: THREE.Group;
  readonly leftFoot: THREE.Group;

  readonly rightThigh: THREE.Group;
  readonly rightShin: THREE.Group;
  readonly rightFoot: THREE.Group;

  /** Secondary-motion bones for expressive cartoon liveliness */
  readonly tailBase: THREE.Group;
  readonly tailTip: THREE.Group;
  readonly leftEarBone: THREE.Group;
  readonly rightEarBone: THREE.Group;
  readonly crestBone: THREE.Group;

  /** Contract-required gameplay attachment sockets */
  readonly rightHandSocket: THREE.Object3D;
  readonly backSocket: THREE.Object3D;
  readonly headSocket: THREE.Object3D;

  /** Animated state-driven auxiliary mounts */
  readonly gliderAnchor: THREE.Group;
  readonly buildTabletGroup: THREE.Group;
  readonly knockedStarsGroup: THREE.Group;
  readonly shieldAuraMesh: THREE.Mesh;
  readonly shieldAuraMat: THREE.MeshStandardMaterial;

  /** Optional glowable material (e.g. Slowy's wisdom grass leaf) */
  wisdomGlowMat?: THREE.MeshStandardMaterial;

  /** Optional animated glider parts */
  gliderSpinParts: THREE.Object3D[];
  gliderFlameMaterials: THREE.MeshStandardMaterial[];

  /** Rest height of hips above local ground y=0 */
  readonly restHipsY: number;
  readonly isWolf: boolean;
}

export interface SkeletonProportions {
  hipsY: number;
  spineLen: number;
  chestLen: number;
  neckLen: number;
  shoulderOffsetX: number;
  shoulderY: number;
  upperArmLen: number;
  foreArmLen: number;
  hipOffsetX: number;
  thighLen: number;
  shinLen: number;
  headRadius: number;
  backOffsetZ: number;
}

export function getSkeletonProportions(
  characterId: CharacterId,
  faction: Faction,
): SkeletonProportions {
  const isWolf = faction === 'wolf';

  if (characterId === 'lanyangyang') {
    // Chubby, cozy sheep silhouette
    return {
      hipsY: 0.72,
      spineLen: 0.24,
      chestLen: 0.28,
      neckLen: 0.14,
      shoulderOffsetX: 0.36,
      shoulderY: 0.22,
      upperArmLen: 0.26,
      foreArmLen: 0.24,
      hipOffsetX: 0.16,
      thighLen: 0.3,
      shinLen: 0.28,
      headRadius: 0.38,
      backOffsetZ: -0.34,
    };
  }

  if (characterId === 'feiyangyang') {
    // Broader athletic sheep build
    return {
      hipsY: 0.78,
      spineLen: 0.26,
      chestLen: 0.31,
      neckLen: 0.15,
      shoulderOffsetX: 0.39,
      shoulderY: 0.25,
      upperArmLen: 0.3,
      foreArmLen: 0.27,
      hipOffsetX: 0.16,
      thighLen: 0.34,
      shinLen: 0.32,
      headRadius: 0.36,
      backOffsetZ: -0.31,
    };
  }

  if (characterId === 'xiaohuihui') {
    // Cute compact cub proportions with expressive oversized head
    return {
      hipsY: 0.72,
      spineLen: 0.23,
      chestLen: 0.26,
      neckLen: 0.14,
      shoulderOffsetX: 0.31,
      shoulderY: 0.21,
      upperArmLen: 0.26,
      foreArmLen: 0.24,
      hipOffsetX: 0.14,
      thighLen: 0.3,
      shinLen: 0.28,
      headRadius: 0.4,
      backOffsetZ: -0.28,
    };
  }

  if (isWolf) {
    // Lean taller lupine silhouette (Wolffy & Wolnie)
    return {
      hipsY: 0.84,
      spineLen: 0.28,
      chestLen: 0.32,
      neckLen: 0.16,
      shoulderOffsetX: 0.35,
      shoulderY: 0.26,
      upperArmLen: 0.33,
      foreArmLen: 0.3,
      hipOffsetX: 0.15,
      thighLen: 0.38,
      shinLen: 0.34,
      headRadius: 0.35,
      backOffsetZ: -0.28,
    };
  }

  // Standard iconic sheep proportions (Weslie, Tibbie, Jonie, Slowy)
  return {
    hipsY: 0.76,
    spineLen: 0.25,
    chestLen: 0.29,
    neckLen: 0.14,
    shoulderOffsetX: 0.34,
    shoulderY: 0.23,
    upperArmLen: 0.28,
    foreArmLen: 0.26,
    hipOffsetX: 0.15,
    thighLen: 0.33,
    shinLen: 0.3,
    headRadius: 0.37,
    backOffsetZ: -0.31,
  };
}

function makeBone(name: string, x = 0, y = 0, z = 0): THREE.Group {
  const bone = new THREE.Group();
  bone.name = name;
  bone.position.set(x, y, z);
  return bone;
}

function createBuildTablet(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'build-blueprint-tablet';
  group.position.set(0.02, -0.06, 0.12);
  group.rotation.set(-0.4, 0.25, 0.15);
  group.visible = false;

  const frameGeom = getSharedGeometry('tablet-frame', () => new THREE.BoxGeometry(0.28, 0.03, 0.22));
  const screenGeom = getSharedGeometry('tablet-screen', () => new THREE.PlaneGeometry(0.24, 0.18));
  const holoGeom = getSharedGeometry('tablet-holo', () => new THREE.BoxGeometry(0.11, 0.11, 0.11));

  const frameMat = getW04Material('tablet-frame', { color: 0x1e293b, roughness: 0.45, metalness: 0.35 });
  const screenMat = getW04Material('tablet-screen', {
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const holoMat = getW04Material('tablet-holo', {
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.52,
    roughness: 0.1,
  });

  const frame = new THREE.Mesh(frameGeom, frameMat);
  const screen = new THREE.Mesh(screenGeom, screenMat);
  screen.rotation.x = -Math.PI / 2;
  screen.position.y = 0.017;

  const holo = new THREE.Mesh(holoGeom, holoMat);
  holo.position.y = 0.1;
  holo.rotation.set(0.45, 0.7, 0.2);

  group.add(frame, screen, holo);
  return group;
}

function createKnockedStars(headRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'knocked-dazed-stars';
  group.position.set(0, headRadius + 0.22, 0);
  group.visible = false;

  const starGeom = getSharedGeometry('dazed-star', () => new THREE.OctahedronGeometry(0.075, 0));
  const starMat = getW04Material('dazed-star', {
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  const ringGeom = getSharedGeometry('dazed-ring', () => new THREE.TorusGeometry(0.32, 0.012, 6, 20));
  const ringMat = getW04Material('dazed-ring', {
    color: 0xfde047,
    emissive: 0xeab308,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.65,
  });

  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(starGeom, starMat);
    star.position.set(Math.cos(angle) * 0.32, Math.sin(angle * 2) * 0.04, Math.sin(angle) * 0.32);
    star.scale.set(1, 1.35, 0.6);
    group.add(star);
  }

  return group;
}

export function createCharacterSkeleton(
  entityId: string,
  characterId: CharacterId,
  faction: Faction,
  scale: number,
  materials: InstanceMaterialTracker,
): CharacterSkeleton {
  const p = getSkeletonProportions(characterId, faction);
  const isWolf = faction === 'wolf';

  const root = new THREE.Group();
  root.name = `char-${entityId}-${characterId}`;
  root.scale.setScalar(scale);

  const rigRoot = makeBone('rigRoot', 0, 0, 0);
  root.add(rigRoot);

  // Core spine hierarchy: hips -> spine -> chest -> neck -> head
  const hips = makeBone('hips', 0, p.hipsY, 0);
  const spine = makeBone('spine', 0, p.spineLen * 0.45, 0);
  const chest = makeBone('chest', 0, p.spineLen * 0.55, 0);
  const neck = makeBone('neck', 0, p.chestLen, 0);
  const head = makeBone('head', 0, p.neckLen, 0);

  rigRoot.add(hips);
  hips.add(spine);
  spine.add(chest);
  chest.add(neck);
  neck.add(head);

  // Left arm chain (+X)
  const leftShoulder = makeBone('leftShoulder', p.shoulderOffsetX, p.shoulderY, 0);
  const leftUpperArm = makeBone('leftUpperArm', 0.04, -0.02, 0);
  const leftForeArm = makeBone('leftForeArm', 0, -p.upperArmLen, 0);
  const leftHand = makeBone('leftHand', 0, -p.foreArmLen, 0);
  chest.add(leftShoulder);
  leftShoulder.add(leftUpperArm);
  leftUpperArm.add(leftForeArm);
  leftForeArm.add(leftHand);

  // Right arm chain (-X, aligns with right-shoulder 3rd person camera!)
  const rightShoulder = makeBone('rightShoulder', -p.shoulderOffsetX, p.shoulderY, 0);
  const rightUpperArm = makeBone('rightUpperArm', -0.04, -0.02, 0);
  const rightForeArm = makeBone('rightForeArm', 0, -p.upperArmLen, 0);
  const rightHand = makeBone('rightHand', 0, -p.foreArmLen, 0);
  chest.add(rightShoulder);
  rightShoulder.add(rightUpperArm);
  rightUpperArm.add(rightForeArm);
  rightForeArm.add(rightHand);

  // Left leg chain (+X)
  const leftThigh = makeBone('leftThigh', p.hipOffsetX, -0.04, 0);
  const leftShin = makeBone('leftShin', 0, -p.thighLen, 0);
  const leftFoot = makeBone('leftFoot', 0, -p.shinLen, 0.04);
  hips.add(leftThigh);
  leftThigh.add(leftShin);
  leftShin.add(leftFoot);

  // Right leg chain (-X)
  const rightThigh = makeBone('rightThigh', -p.hipOffsetX, -0.04, 0);
  const rightShin = makeBone('rightShin', 0, -p.thighLen, 0);
  const rightFoot = makeBone('rightFoot', 0, -p.shinLen, 0.04);
  hips.add(rightThigh);
  rightThigh.add(rightShin);
  rightShin.add(rightFoot);

  // Secondary motion bones
  const tailBase = makeBone('tailBase', 0, 0.02, isWolf ? -0.22 : -0.26);
  const tailTip = makeBone('tailTip', 0, isWolf ? 0.08 : 0, isWolf ? -0.34 : -0.08);
  hips.add(tailBase);
  tailBase.add(tailTip);

  const earX = isWolf ? 0.2 : 0.33;
  const earY = isWolf ? p.headRadius + 0.02 : 0.06;
  const leftEarBone = makeBone('leftEarBone', earX, earY, isWolf ? -0.04 : -0.02);
  const rightEarBone = makeBone('rightEarBone', -earX, earY, isWolf ? -0.04 : -0.02);
  head.add(leftEarBone);
  head.add(rightEarBone);

  const crestBone = makeBone('crestBone', 0, p.headRadius + 0.04, 0.04);
  head.add(crestBone);

  // Gameplay attachment sockets (nested inside articulated bone hierarchy!)
  const rightHandSocket = new THREE.Object3D();
  rightHandSocket.name = 'rightHandSocket';
  rightHandSocket.position.set(0, -0.06, 0.14);
  rightHand.add(rightHandSocket);

  const backSocket = new THREE.Object3D();
  backSocket.name = 'backSocket';
  backSocket.position.set(0, p.chestLen * 0.52, p.backOffsetZ);
  chest.add(backSocket);

  const headSocket = new THREE.Object3D();
  headSocket.name = 'headSocket';
  headSocket.position.set(0, p.headRadius + 0.14, 0);
  head.add(headSocket);

  // Glider mount above the character
  const gliderAnchor = makeBone('gliderAnchor', 0, p.hipsY + p.spineLen + p.chestLen + p.neckLen + p.headRadius + 0.72, -0.05);
  rigRoot.add(gliderAnchor);

  // State-driven visual accessories
  const buildTabletGroup = createBuildTablet();
  leftHand.add(buildTabletGroup);

  const knockedStarsGroup = createKnockedStars(p.headRadius);
  head.add(knockedStarsGroup);

  // Subtle translucent shield shimmer shell around torso
  const shieldGeom = getSharedGeometry('shield-aura', () => new THREE.CapsuleGeometry(0.46, 0.52, 8, 14));
  const shieldAuraMat = materials.createAnimatedMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.7,
    transparent: true,
    opacity: 0,
    roughness: 0.15,
    metalness: 0.1,
    side: THREE.FrontSide,
  });
  shieldAuraMat.depthWrite = false;
  const shieldAuraMesh = new THREE.Mesh(shieldGeom, shieldAuraMat);
  shieldAuraMesh.name = 'shield-aura';
  shieldAuraMesh.position.set(0, p.chestLen * 0.35, 0);
  shieldAuraMesh.visible = false;
  chest.add(shieldAuraMesh);

  return {
    root,
    rigRoot,
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftUpperArm,
    leftForeArm,
    leftHand,
    rightShoulder,
    rightUpperArm,
    rightForeArm,
    rightHand,
    leftThigh,
    leftShin,
    leftFoot,
    rightThigh,
    rightShin,
    rightFoot,
    tailBase,
    tailTip,
    leftEarBone,
    rightEarBone,
    crestBone,
    rightHandSocket,
    backSocket,
    headSocket,
    gliderAnchor,
    buildTabletGroup,
    knockedStarsGroup,
    shieldAuraMesh,
    shieldAuraMat,
    gliderSpinParts: [],
    gliderFlameMaterials: [],
    restHipsY: p.hipsY,
    isWolf,
  };
}
