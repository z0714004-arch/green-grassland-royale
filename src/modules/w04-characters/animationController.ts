import * as THREE from 'three';
import type { CharacterAnimState } from '@contracts/index';
import type { InstanceMaterialTracker } from './resourcePool';
import type { CharacterSkeleton } from './rigSkeleton';

export const ALL_CHARACTER_ANIM_STATES: readonly CharacterAnimState[] = [
  'idle',
  'walk',
  'run',
  'sprint',
  'jump',
  'fall',
  'glide',
  'crouch',
  'slide',
  'aim',
  'shoot',
  'reload',
  'harvest',
  'build',
  'emote',
  'knocked',
  'victory',
] as const;

interface PoseTargets {
  rigY: number;
  rigRotX: number;
  rigRotY: number;
  rigRotZ: number;

  hipsY: number;
  hipsRotX: number;
  hipsRotY: number;
  hipsRotZ: number;

  spineRotX: number;
  spineRotY: number;
  spineRotZ: number;

  chestRotX: number;
  chestRotY: number;
  chestRotZ: number;

  headRotX: number;
  headRotY: number;
  headRotZ: number;

  lArmX: number;
  lArmY: number;
  lArmZ: number;
  lForeX: number;
  lForeY: number;
  lForeZ: number;

  rArmX: number;
  rArmY: number;
  rArmZ: number;
  rForeX: number;
  rForeY: number;
  rForeZ: number;

  lThighX: number;
  lThighZ: number;
  lShinX: number;
  lFootX: number;

  rThighX: number;
  rThighZ: number;
  rShinX: number;
  rFootX: number;

  tailBaseX: number;
  tailBaseY: number;
  tailTipX: number;
  tailTipY: number;

  lEarX: number;
  lEarZ: number;
  rEarX: number;
  rEarZ: number;

  crestX: number;
  crestZ: number;
}

function createZeroPose(restHipsY: number): PoseTargets {
  return {
    rigY: 0,
    rigRotX: 0,
    rigRotY: 0,
    rigRotZ: 0,
    hipsY: restHipsY,
    hipsRotX: 0,
    hipsRotY: 0,
    hipsRotZ: 0,
    spineRotX: 0,
    spineRotY: 0,
    spineRotZ: 0,
    chestRotX: 0,
    chestRotY: 0,
    chestRotZ: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    lArmX: 0,
    lArmY: 0,
    lArmZ: 0.12,
    lForeX: -0.18,
    lForeY: 0,
    lForeZ: 0,
    rArmX: 0,
    rArmY: 0,
    rArmZ: -0.12,
    rForeX: -0.18,
    rForeY: 0,
    rForeZ: 0,
    lThighX: 0,
    lThighZ: 0,
    lShinX: 0.06,
    lFootX: 0,
    rThighX: 0,
    rThighZ: 0,
    rShinX: 0.06,
    rFootX: 0,
    tailBaseX: 0,
    tailBaseY: 0,
    tailTipX: 0,
    tailTipY: 0,
    lEarX: 0,
    lEarZ: 0,
    rEarX: 0,
    rEarZ: 0,
    crestX: 0,
    crestZ: 0,
  };
}

function resetPose(p: PoseTargets, restHipsY: number): void {
  p.rigY = 0;
  p.rigRotX = 0;
  p.rigRotY = 0;
  p.rigRotZ = 0;
  p.hipsY = restHipsY;
  p.hipsRotX = 0;
  p.hipsRotY = 0;
  p.hipsRotZ = 0;
  p.spineRotX = 0;
  p.spineRotY = 0;
  p.spineRotZ = 0;
  p.chestRotX = 0;
  p.chestRotY = 0;
  p.chestRotZ = 0;
  p.headRotX = 0;
  p.headRotY = 0;
  p.headRotZ = 0;
  p.lArmX = 0;
  p.lArmY = 0;
  p.lArmZ = 0.12;
  p.lForeX = -0.18;
  p.lForeY = 0;
  p.lForeZ = 0;
  p.rArmX = 0;
  p.rArmY = 0;
  p.rArmZ = -0.12;
  p.rForeX = -0.18;
  p.rForeY = 0;
  p.rForeZ = 0;
  p.lThighX = 0;
  p.lThighZ = 0;
  p.lShinX = 0.06;
  p.lFootX = 0;
  p.rThighX = 0;
  p.rThighZ = 0;
  p.rShinX = 0.06;
  p.rFootX = 0;
  p.tailBaseX = 0;
  p.tailBaseY = 0;
  p.tailTipX = 0;
  p.tailTipY = 0;
  p.lEarX = 0;
  p.lEarZ = 0;
  p.rEarX = 0;
  p.rEarZ = 0;
  p.crestX = 0;
  p.crestZ = 0;
}

function damp(current: number, target: number, alpha: number): number {
  return current + (target - current) * alpha;
}

export interface CharacterAnimationController {
  setAnimState(state: CharacterAnimState, speedRatio?: number): void;
  setGliderVisible(visible: boolean): void;
  triggerHitFlash(): void;
  setCombatFeedback(hpRatio: number, shieldRatio: number): void;
  getAnimState(): CharacterAnimState;
  isGliderVisible(): boolean;
  update(dt: number): void;
}

export function createCharacterAnimationController(
  skeleton: CharacterSkeleton,
  gliderGroup: THREE.Group,
  materials: InstanceMaterialTracker,
): CharacterAnimationController {
  let currentState: CharacterAnimState = 'idle';
  let speedScale = 1.0;
  let stateTime = 0;
  let globalTime = 0;
  let gliderDesired = false;
  let gliderDeployScale = 0;
  let hitFlashTimer = 0;
  let hpRatioState = 1;
  let shieldRatioState = 0;

  // Pre-allocated target pose (0 GC allocations per frame)
  const target = createZeroPose(skeleton.restHipsY);

  function computeTargetPose(state: CharacterAnimState, t: number, gT: number): void {
    resetPose(target, skeleton.restHipsY);
    const tailFactor = skeleton.isWolf ? 1.0 : 0.45;
    const freqMult = Math.max(0.4, Math.min(2.2, speedScale));

    switch (state) {
      case 'idle': {
        const breath = Math.sin(gT * 2.4);
        const sway = Math.sin(gT * 1.25);
        target.hipsY = skeleton.restHipsY + breath * 0.016;
        target.chestRotX = breath * 0.03;
        target.chestRotY = sway * 0.04;
        target.headRotY = Math.sin(gT * 0.85) * 0.1;
        target.headRotZ = sway * 0.035;
        target.lArmZ = 0.14 + breath * 0.03;
        target.rArmZ = -0.14 - breath * 0.03;
        target.lArmX = sway * 0.05;
        target.rArmX = -0.18 - sway * 0.04;
        target.rForeX = -0.35;
        target.tailBaseY = Math.sin(gT * 3.1) * 0.24 * tailFactor;
        target.tailTipY = Math.sin(gT * 3.1 - 0.7) * 0.32 * tailFactor;
        target.lEarZ = Math.sin(gT * 2.2) * 0.08;
        target.rEarZ = -Math.sin(gT * 2.2 + 0.4) * 0.08;
        target.crestZ = Math.sin(gT * 2.6) * 0.09;
        break;
      }

      case 'walk': {
        const p = gT * 6.2 * freqMult;
        const s = Math.sin(p);
        const c = Math.cos(p);
        target.hipsY = skeleton.restHipsY + Math.abs(c) * 0.045;
        target.hipsRotY = s * 0.09;
        target.spineRotX = 0.06;
        target.chestRotY = -s * 0.1;
        target.headRotY = s * 0.04;

        target.lThighX = s * 0.52;
        target.lShinX = Math.max(0.05, -c * 0.55 + 0.25);
        target.lFootX = -s * 0.18;

        target.rThighX = -s * 0.52;
        target.rShinX = Math.max(0.05, c * 0.55 + 0.25);
        target.rFootX = s * 0.18;

        target.lArmX = -s * 0.48;
        target.lForeX = -0.32 - Math.max(0, s) * 0.22;
        target.rArmX = s * 0.48;
        target.rForeX = -0.38 - Math.max(0, -s) * 0.22;

        target.tailBaseY = s * 0.35 * tailFactor;
        target.tailTipY = -c * 0.4 * tailFactor;
        target.lEarX = Math.abs(c) * 0.12;
        target.rEarX = Math.abs(c) * 0.12;
        target.crestX = -0.06 + Math.abs(c) * 0.1;
        break;
      }

      case 'run': {
        const p = gT * 9.8 * freqMult;
        const s = Math.sin(p);
        const c = Math.cos(p);
        target.hipsY = skeleton.restHipsY + Math.abs(c) * 0.095 - 0.02;
        target.hipsRotY = s * 0.14;
        target.spineRotX = 0.16;
        target.chestRotX = 0.08;
        target.chestRotY = -s * 0.16;
        target.headRotX = -0.14;

        target.lThighX = s * 0.88;
        target.lShinX = Math.max(0.1, -c * 0.95 + 0.48);
        target.lFootX = -s * 0.25;

        target.rThighX = -s * 0.88;
        target.rShinX = Math.max(0.1, c * 0.95 + 0.48);
        target.rFootX = s * 0.25;

        target.lArmX = -s * 0.85;
        target.lArmZ = 0.18;
        target.lForeX = -0.82 - Math.max(0, s) * 0.32;
        target.rArmX = s * 0.82;
        target.rArmZ = -0.18;
        target.rForeX = -0.85 - Math.max(0, -s) * 0.32;

        target.tailBaseX = -0.25 * tailFactor;
        target.tailBaseY = s * 0.48 * tailFactor;
        target.tailTipY = -c * 0.55 * tailFactor;
        target.lEarX = -0.18 + Math.abs(c) * 0.2;
        target.rEarX = -0.18 + Math.abs(c) * 0.2;
        target.crestX = -0.18 + Math.abs(c) * 0.18;
        break;
      }

      case 'sprint': {
        const p = gT * 13.4 * freqMult;
        const s = Math.sin(p);
        const c = Math.cos(p);
        target.hipsY = skeleton.restHipsY + Math.abs(c) * 0.13 - 0.05;
        target.hipsRotY = s * 0.19;
        target.spineRotX = 0.28;
        target.chestRotX = 0.14;
        target.chestRotY = -s * 0.24;
        target.headRotX = -0.28;

        target.lThighX = s * 1.15;
        target.lShinX = Math.max(0.14, -c * 1.25 + 0.62);
        target.lFootX = -s * 0.32;

        target.rThighX = -s * 1.15;
        target.rShinX = Math.max(0.14, c * 1.25 + 0.62);
        target.rFootX = s * 0.32;

        target.lArmX = -s * 1.12;
        target.lArmZ = 0.22;
        target.lForeX = -1.15;
        target.rArmX = s * 1.12;
        target.rArmZ = -0.22;
        target.rForeX = -1.15;

        target.tailBaseX = -0.42 * tailFactor;
        target.tailBaseY = s * 0.4 * tailFactor;
        target.tailTipX = -0.25 * tailFactor;
        target.lEarX = -0.35 + Math.abs(c) * 0.18;
        target.rEarX = -0.35 + Math.abs(c) * 0.18;
        target.crestX = -0.34 + Math.abs(c) * 0.2;
        break;
      }

      case 'jump': {
        const flutter = Math.sin(t * 9);
        target.hipsY = skeleton.restHipsY + 0.08;
        target.spineRotX = 0.1;
        target.headRotX = -0.1;

        target.lThighX = -0.68;
        target.lShinX = 0.95;
        target.rThighX = 0.32;
        target.rShinX = 0.45;

        target.lArmX = -1.35 + flutter * 0.08;
        target.lArmZ = 0.48;
        target.lForeX = -0.6;
        target.rArmX = -1.15 - flutter * 0.08;
        target.rArmZ = -0.42;
        target.rForeX = -0.55;

        target.tailBaseX = 0.35 * tailFactor;
        target.lEarZ = 0.26;
        target.rEarZ = -0.26;
        target.crestX = 0.22;
        break;
      }

      case 'fall': {
        const flail = Math.sin(gT * 11);
        target.hipsY = skeleton.restHipsY + 0.04;
        target.spineRotX = -0.06;
        target.headRotX = 0.14;

        target.lThighX = -0.32 + flail * 0.15;
        target.lShinX = 0.72;
        target.rThighX = -0.22 - flail * 0.15;
        target.rShinX = 0.65;

        target.lArmX = -1.55 + flail * 0.18;
        target.lArmZ = 0.85;
        target.lForeX = -0.45;
        target.rArmX = -1.55 - flail * 0.18;
        target.rArmZ = -0.85;
        target.rForeX = -0.45;

        target.tailBaseX = -0.55 * tailFactor;
        target.lEarZ = 0.42 + flail * 0.08;
        target.rEarZ = -0.42 - flail * 0.08;
        target.crestX = -0.35;
        break;
      }

      case 'glide': {
        const drift = Math.sin(gT * 2.8);
        const legSway = Math.sin(gT * 3.6);
        target.hipsY = skeleton.restHipsY + drift * 0.05;
        target.rigRotZ = drift * 0.06;
        target.spineRotX = -0.14;
        target.chestRotX = -0.1;
        target.headRotX = 0.16;

        // Both arms raised high grasping glider trapeze handlebars!
        target.lArmX = -2.68;
        target.lArmZ = 0.26;
        target.lForeX = -0.28;
        target.rArmX = -2.68;
        target.rArmZ = -0.26;
        target.rForeX = -0.28;

        // Legs trailing gracefully in the wind
        target.lThighX = 0.38 + legSway * 0.12;
        target.lShinX = 0.45;
        target.rThighX = 0.52 - legSway * 0.12;
        target.rShinX = 0.55;

        target.tailBaseX = -0.48 * tailFactor;
        target.tailBaseY = drift * 0.3 * tailFactor;
        target.lEarX = -0.28;
        target.rEarX = -0.28;
        target.crestX = -0.24 + drift * 0.08;
        break;
      }

      case 'crouch': {
        const breath = Math.sin(gT * 2.8);
        target.hipsY = skeleton.restHipsY * 0.62 + breath * 0.012;
        target.spineRotX = 0.32;
        target.chestRotX = 0.16;
        target.headRotX = -0.36;

        target.lThighX = -0.95;
        target.lShinX = 1.48;
        target.lFootX = -0.5;

        target.rThighX = -0.82;
        target.rShinX = 1.38;
        target.rFootX = -0.48;

        target.lArmX = -0.68;
        target.lArmZ = 0.18;
        target.lForeX = -0.95;
        target.rArmX = -0.86;
        target.rArmZ = -0.18;
        target.rForeX = -0.78;
        target.tailBaseX = 0.2 * tailFactor;
        break;
      }

      case 'slide': {
        const vibe = Math.sin(gT * 18) * 0.02;
        target.hipsY = skeleton.restHipsY * 0.36 + vibe;
        target.rigRotX = -0.34;
        target.hipsRotY = 0.24;
        target.spineRotX = -0.12;
        target.headRotX = 0.38;
        target.headRotY = -0.2;

        // Right leg extended forward sliding; left knee tucked tightly underneath!
        target.rThighX = -1.12;
        target.rShinX = 0.22;
        target.rFootX = 0.28;

        target.lThighX = 0.35;
        target.lShinX = 1.65;

        // Arms counterbalancing the knee-slide
        target.lArmX = 0.35;
        target.lArmZ = 0.62;
        target.lForeX = -0.4;
        target.rArmX = -0.85;
        target.rArmZ = -0.25;
        target.rForeX = -0.55;

        target.tailBaseX = -0.55 * tailFactor;
        target.crestX = -0.38;
        break;
      }

      case 'aim': {
        const steady = Math.sin(gT * 2.0) * 0.015;
        target.hipsY = skeleton.restHipsY - 0.04;
        target.hipsRotY = -0.22;
        target.chestRotY = 0.28;
        target.spineRotX = 0.08;
        target.headRotY = -0.06;
        target.headRotX = -0.05;

        // Two-handed steady Fortnite ADS rifle hold!
        target.rArmX = -1.42 + steady;
        target.rArmY = 0.14;
        target.rArmZ = -0.08;
        target.rForeX = -0.32;

        target.lArmX = -1.32 + steady;
        target.lArmY = -0.48;
        target.lArmZ = 0.16;
        target.lForeX = -0.68;

        target.lThighX = -0.18;
        target.lShinX = 0.24;
        target.rThighX = 0.18;
        target.rShinX = 0.2;
        target.crestZ = Math.sin(gT * 4.5) * 0.06;
        break;
      }

      case 'shoot': {
        const kick = Math.max(0, Math.sin(t * 26));
        const recoil = kick * kick;
        target.hipsY = skeleton.restHipsY - 0.05;
        target.hipsRotY = -0.22;
        target.chestRotY = 0.28;
        target.chestRotX = -recoil * 0.14;
        target.spineRotX = 0.08 - recoil * 0.06;
        target.headRotX = -0.05 - recoil * 0.08;

        target.rArmX = -1.44 - recoil * 0.28;
        target.rArmY = 0.14;
        target.rArmZ = -0.08;
        target.rForeX = -0.32 - recoil * 0.24;

        target.lArmX = -1.34 - recoil * 0.22;
        target.lArmY = -0.48;
        target.lArmZ = 0.16;
        target.lForeX = -0.68 - recoil * 0.18;

        target.lThighX = -0.2;
        target.lShinX = 0.26;
        target.rThighX = 0.2;
        target.rShinX = 0.22;
        target.lEarX = -recoil * 0.16;
        target.rEarX = -recoil * 0.16;
        break;
      }

      case 'reload': {
        const cycle = (t * 1.45) % 1;
        // Phase 0..0.45: drop left hand to magazine pouch; 0.45..0.8: slap mag in; 0.8..1.0: bolt rack
        const dropMag = cycle < 0.45 ? Math.sin((cycle / 0.45) * Math.PI) : 0;
        const slapMag = cycle >= 0.45 && cycle < 0.8 ? Math.sin(((cycle - 0.45) / 0.35) * Math.PI) : 0;

        target.hipsY = skeleton.restHipsY - 0.03;
        target.chestRotY = 0.18;
        target.headRotX = 0.18;

        // Right arm tilts weapon inward for magazine access
        target.rArmX = -1.12;
        target.rArmY = 0.42;
        target.rArmZ = -0.18;
        target.rForeX = -0.65;

        // Left arm reaches down to pouch and snaps up to mag well
        target.lArmX = -0.95 + dropMag * 0.72 - slapMag * 0.25;
        target.lArmY = -0.38 + dropMag * 0.3;
        target.lArmZ = 0.15 + dropMag * 0.18;
        target.lForeX = -0.82 + dropMag * 0.42 - slapMag * 0.32;
        break;
      }

      case 'harvest': {
        // Juicy two-handed wide pickaxe / frying-pan swing!
        const p = t * 6.8;
        const swing = Math.sin(p);
        const follow = Math.cos(p);

        target.hipsY = skeleton.restHipsY - 0.04 + Math.max(0, -swing) * 0.05;
        target.hipsRotY = swing * 0.42;
        target.chestRotY = swing * 0.52;
        target.chestRotX = 0.14 + Math.max(0, swing) * 0.24;

        target.rArmX = -1.55 + swing * 1.15;
        target.rArmY = 0.28 - swing * 0.35;
        target.rArmZ = -0.32 - follow * 0.25;
        target.rForeX = -0.45 - Math.max(0, -swing) * 0.55;

        target.lArmX = -1.35 + swing * 0.95;
        target.lArmY = -0.45 - swing * 0.25;
        target.lArmZ = 0.24;
        target.lForeX = -0.65;

        target.lThighX = -0.25;
        target.lShinX = 0.32;
        target.rThighX = 0.25;
        target.rShinX = 0.28;
        target.crestX = swing * 0.22;
        break;
      }

      case 'build': {
        // Left hand holds glowing holographic blueprint tablet; right hand gestures rapidly!
        const tap = Math.sin(gT * 7.5);
        target.hipsY = skeleton.restHipsY - 0.02;
        target.chestRotY = -0.14;
        target.headRotX = 0.12;
        target.headRotY = 0.1;

        target.lArmX = -1.08;
        target.lArmY = -0.28;
        target.lArmZ = 0.14;
        target.lForeX = -0.78;

        target.rArmX = -1.18 + tap * 0.24;
        target.rArmY = 0.22 + Math.cos(gT * 5.2) * 0.18;
        target.rArmZ = -0.18;
        target.rForeX = -0.58 + tap * 0.28;
        target.crestZ = Math.sin(gT * 5.0) * 0.14;
        break;
      }

      case 'emote': {
        // Joyful Fortnite victory dance: bouncy hops, alternating arm pumps, playful sway & spin!
        const beat = gT * 7.2;
        const hop = Math.abs(Math.sin(beat));
        const side = Math.sin(beat * 0.5);

        target.rigY = hop * 0.22;
        target.rigRotY = Math.sin(gT * 2.2) * 0.65;
        target.hipsY = skeleton.restHipsY;
        target.hipsRotZ = side * 0.16;
        target.chestRotZ = -side * 0.14;
        target.headRotZ = side * 0.2;

        target.lArmX = -2.25 + side * 0.65;
        target.lArmZ = 0.52 + hop * 0.28;
        target.lForeX = -0.65 - hop * 0.35;

        target.rArmX = -2.25 - side * 0.65;
        target.rArmZ = -0.52 - hop * 0.28;
        target.rForeX = -0.65 - hop * 0.35;

        target.lThighX = side > 0 ? -0.42 * hop : 0.12;
        target.lShinX = side > 0 ? 0.68 * hop : 0.15;
        target.rThighX = side <= 0 ? -0.42 * hop : 0.12;
        target.rShinX = side <= 0 ? 0.68 * hop : 0.15;

        target.tailBaseY = Math.sin(beat * 1.5) * 0.65 * tailFactor;
        target.lEarZ = 0.25 * hop;
        target.rEarZ = -0.25 * hop;
        target.crestZ = side * 0.28;
        break;
      }

      case 'knocked': {
        // Dramatic cartoon dazed drop with swaying dizzy head & spinning golden stars!
        const wobble = Math.sin(gT * 3.8);
        target.hipsY = skeleton.restHipsY * 0.28;
        target.rigRotX = 0.52;
        target.spineRotX = 0.35;
        target.chestRotX = 0.22;
        target.headRotX = -0.32 + Math.cos(gT * 3.8) * 0.12;
        target.headRotZ = wobble * 0.26;
        target.headRotY = Math.sin(gT * 2.4) * 0.24;

        // Propped weakly on hands and knees
        target.lArmX = -1.25;
        target.lArmZ = 0.32;
        target.lForeX = -0.22;
        target.rArmX = -1.25;
        target.rArmZ = -0.32;
        target.rForeX = -0.22;

        target.lThighX = -0.75;
        target.lShinX = 1.65;
        target.rThighX = -0.65;
        target.rShinX = 1.58;

        target.tailBaseX = 0.35 * tailFactor;
        target.lEarZ = -0.35;
        target.rEarZ = 0.35;
        break;
      }

      case 'victory': {
        // Exuberant celebratory jump, arm pumps & joyful wave!
        const beat = gT * 6.4;
        const leap = Math.max(0, Math.sin(beat));
        const wave = Math.sin(gT * 11.5);

        target.rigY = leap * 0.32;
        target.hipsY = skeleton.restHipsY;
        target.chestRotX = -0.1;
        target.headRotZ = Math.sin(gT * 4.2) * 0.14;

        target.rArmX = -2.85;
        target.rArmZ = -0.45 + wave * 0.22;
        target.rForeX = -0.25 + wave * 0.25;

        target.lArmX = -2.65;
        target.lArmZ = 0.55 - wave * 0.15;
        target.lForeX = -0.3;

        target.lThighX = -0.32 * leap;
        target.lShinX = 0.62 * leap;
        target.rThighX = -0.24 * leap;
        target.rShinX = 0.54 * leap;

        target.tailBaseY = wave * 0.5 * tailFactor;
        target.lEarZ = 0.32 * leap;
        target.rEarZ = -0.32 * leap;
        target.crestZ = wave * 0.22;
        break;
      }
    }
  }

  return {
    setAnimState(state: CharacterAnimState, speedRatio = 1.0) {
      if (state !== currentState) {
        currentState = state;
        stateTime = 0;
      }
      if (Number.isFinite(speedRatio)) {
        speedScale = Math.max(0.2, Math.min(2.5, speedRatio));
      }
    },

    setGliderVisible(visible: boolean) {
      gliderDesired = visible;
      gliderGroup.visible = visible;
      if (visible && gliderDeployScale < 0.1) {
        gliderDeployScale = 0.15;
      }
      if (!visible) {
        gliderDeployScale = 0;
        gliderGroup.scale.setScalar(1);
      }
    },

    triggerHitFlash() {
      hitFlashTimer = 0.16;
    },

    setCombatFeedback(hpRatio: number, shieldRatio: number) {
      if (Number.isFinite(hpRatio)) {
        hpRatioState = Math.max(0, Math.min(1, hpRatio));
      }
      if (Number.isFinite(shieldRatio)) {
        shieldRatioState = Math.max(0, Math.min(1, shieldRatio));
      }
    },

    getAnimState() {
      return currentState;
    },

    isGliderVisible() {
      return gliderDesired;
    },

    update(dt: number) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      const clampedDt = Math.min(0.1, dt);
      globalTime += clampedDt;
      stateTime += clampedDt;

      computeTargetPose(currentState, stateTime, globalTime);

      // Smooth exponential damping across all joints
      const blendRate = currentState === 'shoot' || currentState === 'harvest' ? 22 : 14;
      const alpha = 1 - Math.exp(-blendRate * clampedDt);

      skeleton.rigRoot.position.y = damp(skeleton.rigRoot.position.y, target.rigY, alpha);
      skeleton.rigRoot.rotation.x = damp(skeleton.rigRoot.rotation.x, target.rigRotX, alpha);
      skeleton.rigRoot.rotation.y = damp(skeleton.rigRoot.rotation.y, target.rigRotY, alpha);
      skeleton.rigRoot.rotation.z = damp(skeleton.rigRoot.rotation.z, target.rigRotZ, alpha);

      skeleton.hips.position.y = damp(skeleton.hips.position.y, target.hipsY, alpha);
      skeleton.hips.rotation.x = damp(skeleton.hips.rotation.x, target.hipsRotX, alpha);
      skeleton.hips.rotation.y = damp(skeleton.hips.rotation.y, target.hipsRotY, alpha);
      skeleton.hips.rotation.z = damp(skeleton.hips.rotation.z, target.hipsRotZ, alpha);

      skeleton.spine.rotation.x = damp(skeleton.spine.rotation.x, target.spineRotX, alpha);
      skeleton.spine.rotation.y = damp(skeleton.spine.rotation.y, target.spineRotY, alpha);
      skeleton.spine.rotation.z = damp(skeleton.spine.rotation.z, target.spineRotZ, alpha);

      skeleton.chest.rotation.x = damp(skeleton.chest.rotation.x, target.chestRotX, alpha);
      skeleton.chest.rotation.y = damp(skeleton.chest.rotation.y, target.chestRotY, alpha);
      skeleton.chest.rotation.z = damp(skeleton.chest.rotation.z, target.chestRotZ, alpha);

      skeleton.head.rotation.x = damp(skeleton.head.rotation.x, target.headRotX, alpha);
      skeleton.head.rotation.y = damp(skeleton.head.rotation.y, target.headRotY, alpha);
      skeleton.head.rotation.z = damp(skeleton.head.rotation.z, target.headRotZ, alpha);

      skeleton.leftUpperArm.rotation.x = damp(skeleton.leftUpperArm.rotation.x, target.lArmX, alpha);
      skeleton.leftUpperArm.rotation.y = damp(skeleton.leftUpperArm.rotation.y, target.lArmY, alpha);
      skeleton.leftUpperArm.rotation.z = damp(skeleton.leftUpperArm.rotation.z, target.lArmZ, alpha);
      skeleton.leftForeArm.rotation.x = damp(skeleton.leftForeArm.rotation.x, target.lForeX, alpha);
      skeleton.leftForeArm.rotation.y = damp(skeleton.leftForeArm.rotation.y, target.lForeY, alpha);
      skeleton.leftForeArm.rotation.z = damp(skeleton.leftForeArm.rotation.z, target.lForeZ, alpha);

      skeleton.rightUpperArm.rotation.x = damp(skeleton.rightUpperArm.rotation.x, target.rArmX, alpha);
      skeleton.rightUpperArm.rotation.y = damp(skeleton.rightUpperArm.rotation.y, target.rArmY, alpha);
      skeleton.rightUpperArm.rotation.z = damp(skeleton.rightUpperArm.rotation.z, target.rArmZ, alpha);
      skeleton.rightForeArm.rotation.x = damp(skeleton.rightForeArm.rotation.x, target.rForeX, alpha);
      skeleton.rightForeArm.rotation.y = damp(skeleton.rightForeArm.rotation.y, target.rForeY, alpha);
      skeleton.rightForeArm.rotation.z = damp(skeleton.rightForeArm.rotation.z, target.rForeZ, alpha);

      skeleton.leftThigh.rotation.x = damp(skeleton.leftThigh.rotation.x, target.lThighX, alpha);
      skeleton.leftThigh.rotation.z = damp(skeleton.leftThigh.rotation.z, target.lThighZ, alpha);
      skeleton.leftShin.rotation.x = damp(skeleton.leftShin.rotation.x, target.lShinX, alpha);
      skeleton.leftFoot.rotation.x = damp(skeleton.leftFoot.rotation.x, target.lFootX, alpha);

      skeleton.rightThigh.rotation.x = damp(skeleton.rightThigh.rotation.x, target.rThighX, alpha);
      skeleton.rightThigh.rotation.z = damp(skeleton.rightThigh.rotation.z, target.rThighZ, alpha);
      skeleton.rightShin.rotation.x = damp(skeleton.rightShin.rotation.x, target.rShinX, alpha);
      skeleton.rightFoot.rotation.x = damp(skeleton.rightFoot.rotation.x, target.rFootX, alpha);

      // Secondary motion bones
      const secAlpha = 1 - Math.exp(-10 * clampedDt);
      skeleton.tailBase.rotation.x = damp(skeleton.tailBase.rotation.x, target.tailBaseX, secAlpha);
      skeleton.tailBase.rotation.y = damp(skeleton.tailBase.rotation.y, target.tailBaseY, secAlpha);
      skeleton.tailTip.rotation.x = damp(skeleton.tailTip.rotation.x, target.tailTipX, secAlpha);
      skeleton.tailTip.rotation.y = damp(skeleton.tailTip.rotation.y, target.tailTipY, secAlpha);

      skeleton.leftEarBone.rotation.x = damp(skeleton.leftEarBone.rotation.x, target.lEarX, secAlpha);
      skeleton.leftEarBone.rotation.z = damp(skeleton.leftEarBone.rotation.z, target.lEarZ, secAlpha);
      skeleton.rightEarBone.rotation.x = damp(skeleton.rightEarBone.rotation.x, target.rEarX, secAlpha);
      skeleton.rightEarBone.rotation.z = damp(skeleton.rightEarBone.rotation.z, target.rEarZ, secAlpha);

      skeleton.crestBone.rotation.x = damp(skeleton.crestBone.rotation.x, target.crestX, secAlpha);
      skeleton.crestBone.rotation.z = damp(skeleton.crestBone.rotation.z, target.crestZ, secAlpha);

      // State-driven auxiliary props (build tablet & knocked dazed stars)
      skeleton.buildTabletGroup.visible = currentState === 'build';
      if (currentState === 'build') {
        const holo = skeleton.buildTabletGroup.children[2];
        if (holo) {
          holo.rotation.y += clampedDt * 2.4;
        }
      }

      skeleton.knockedStarsGroup.visible = currentState === 'knocked';
      if (currentState === 'knocked') {
        skeleton.knockedStarsGroup.rotation.y += clampedDt * 4.2;
      }

      // Slowy's 智慧草 (wisdom grass) subtle glow when thinking/aiming/building/victory!
      if (skeleton.wisdomGlowMat) {
        const thinking =
          currentState === 'aim' ||
          currentState === 'build' ||
          currentState === 'shoot' ||
          currentState === 'victory';
        const targetGlow = thinking ? 0.72 + Math.sin(globalTime * 7.0) * 0.25 : 0.18;
        skeleton.wisdomGlowMat.emissiveIntensity = damp(
          skeleton.wisdomGlowMat.emissiveIntensity,
          targetGlow,
          secAlpha,
        );
      }

      // Glider deploy pop-in + windmill propeller spin / wolf exhaust ember pulse
      if (gliderDesired) {
        gliderDeployScale = damp(gliderDeployScale, 1, 1 - Math.exp(-16 * clampedDt));
        gliderGroup.scale.setScalar(gliderDeployScale);
        gliderGroup.rotation.z = Math.sin(globalTime * 2.8) * 0.05;

        for (let i = 0; i < skeleton.gliderSpinParts.length; i++) {
          const part = skeleton.gliderSpinParts[i]!;
          part.rotation.z += clampedDt * (i % 2 === 0 ? 11.5 : -11.5);
        }
        for (let i = 0; i < skeleton.gliderFlameMaterials.length; i++) {
          const fm = skeleton.gliderFlameMaterials[i]!;
          fm.emissiveIntensity = 0.75 + Math.sin(globalTime * 24) * 0.3;
        }
      }

      // M5: Clean per-instance Hit Flash + Low-HP / Shield Shimmer
      const flashList = materials.flashMaterials;
      if (hitFlashTimer > 0) {
        hitFlashTimer = Math.max(0, hitFlashTimer - clampedDt);
        const intensity = (hitFlashTimer / 0.16) * 0.85;
        for (let i = 0; i < flashList.length; i++) {
          const m = flashList[i]!;
          m.emissive.setHex(intensity > 0 ? 0xff3b30 : 0x000000);
          m.emissiveIntensity = intensity;
        }
      } else if (hpRatioState > 0 && hpRatioState < 0.28) {
        const pulse = (0.5 + 0.5 * Math.sin(globalTime * 7.5)) * 0.22;
        for (let i = 0; i < flashList.length; i++) {
          const m = flashList[i]!;
          m.emissive.setHex(0xef4444);
          m.emissiveIntensity = pulse;
        }
      } else {
        for (let i = 0; i < flashList.length; i++) {
          const m = flashList[i]!;
          if (m.emissiveIntensity !== 0) {
            m.emissive.setHex(0x000000);
            m.emissiveIntensity = 0;
          }
        }
      }

      // Subtle translucent cyan shield shimmer shell
      if (shieldRatioState > 0.01) {
        skeleton.shieldAuraMesh.visible = true;
        const shimmer = 0.07 + shieldRatioState * 0.09 + Math.sin(globalTime * 4.2) * 0.03;
        skeleton.shieldAuraMat.opacity = Math.max(0, Math.min(0.24, shimmer));
      } else {
        skeleton.shieldAuraMesh.visible = false;
        skeleton.shieldAuraMat.opacity = 0;
      }
    },
  };
}
