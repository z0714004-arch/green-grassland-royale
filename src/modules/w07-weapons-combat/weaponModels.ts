import * as THREE from 'three';
import type {
  ICharacterRigInstance,
  IWorldContext,
  Vec3,
  WeaponId,
  WeaponRarity,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';
import { getRaritySpec } from './weaponCatalog';
import type { InventoryManager } from './inventoryManager';

export interface WeaponModelInstance {
  readonly weaponId: WeaponId;
  readonly rarity: WeaponRarity;
  readonly root: THREE.Group;
  readonly muzzleAnchor: THREE.Object3D;
  readonly spinnerGroup?: THREE.Group;
}

function getMat(
  key: string,
  color: number,
  roughness = 0.55,
  metalness = 0.15,
  emissive?: number,
  emissiveIntensity = 0,
  transparent = false,
  opacity = 1,
): THREE.MeshStandardMaterial {
  return getStylizedMaterial(`w07-${key}`, {
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    transparent,
    opacity,
  });
}

function getRarityMat(rarity: WeaponRarity): THREE.MeshStandardMaterial {
  const spec = getRaritySpec(rarity);
  return getStylizedMaterial(`w07-rarity-${rarity}`, {
    color: spec.colorInt,
    roughness: 0.35,
    metalness: 0.25,
    emissive: spec.colorInt,
    emissiveIntensity: rarity === 'common' ? 0.18 : rarity === 'legendary' ? 0.72 : 0.45,
  });
}

/**
 * Builds a stylized procedural 3D mesh for any of the 14 weapons/gadgets.
 * Oriented so local +Z points forward along the character's forward hand socket axis.
 */
export function createWeaponMesh(
  weaponId: WeaponId,
  rarity: WeaponRarity,
): WeaponModelInstance {
  const root = new THREE.Group();
  root.name = `w07-weapon-${weaponId}`;
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.05, 0.7);
  root.add(muzzleAnchor);

  const rarityMat = getRarityMat(rarity);
  const darkMetal = getMat('dark-metal', 0x334155, 0.42, 0.72);
  const gunMetal = getMat('gun-metal', 0x475569, 0.4, 0.65);
  const chrome = getMat('chrome', 0xe2e8f0, 0.22, 0.85);
  const wood = getMat('wood', 0xb45309, 0.76, 0.05);
  const cream = getMat('cream', 0xfef3c7, 0.72, 0.05);
  const gold = getMat('gold', 0xfacc15, 0.3, 0.78, 0xf59e0b, 0.2);

  let spinnerGroup: THREE.Group | undefined;

  switch (weaponId) {
    case 'harvest_pan': {
      // Iconic cast-iron frying pan with crimson Wolffy handle
      const ironMat = getMat('pan-iron', 0x1e293b, 0.38, 0.78);
      const redHandle = getMat('pan-red', 0xdc2626, 0.48, 0.15);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.46, 10), redHandle);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(0, 0, 0.18);
      root.add(handle);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.09), rarityMat);
      collar.position.set(0, 0, 0.4);
      root.add(collar);

      const panDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.075, 18), ironMat);
      panDisc.rotation.z = Math.PI / 2;
      panDisc.position.set(0, 0.02, 0.68);
      root.add(panDisc);

      const panRim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.028, 8, 18), chrome);
      panRim.rotation.y = Math.PI / 2;
      panRim.position.set(0.03, 0.02, 0.68);
      root.add(panRim);

      muzzleAnchor.position.set(0, 0.02, 0.92);
      break;
    }

    case 'grassland_ar': {
      const tealBody = getMat('ar-teal', 0x0284c7, 0.42, 0.28);
      const limeAccent = getMat('ar-lime', 0x84cc16, 0.45, 0.18);

      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.56), tealBody);
      receiver.position.set(0, 0.04, 0.22);
      root.add(receiver);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.44, 10), darkMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.06, 0.66);
      root.add(barrel);

      const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.28), limeAccent);
      shroud.position.set(0, 0.05, 0.52);
      root.add(shroud);

      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.3), darkMetal);
      stock.position.set(0, 0.01, -0.18);
      root.add(stock);

      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.11), gunMetal);
      mag.position.set(0, -0.12, 0.3);
      mag.rotation.x = 0.22;
      root.add(mag);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.28), rarityMat);
      rail.position.set(0, 0.14, 0.24);
      root.add(rail);

      muzzleAnchor.position.set(0, 0.06, 0.9);
      break;
    }

    case 'wool_pump_shotgun': {
      const woolMat = getMat('shotgun-wool', 0xf8fafc, 0.85, 0.02);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.42), gunMetal);
      body.position.set(0, 0.03, 0.18);
      root.add(body);

      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.36), wood);
      stock.position.set(0, -0.02, -0.16);
      stock.rotation.x = 0.12;
      root.add(stock);

      const topBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.62, 10), chrome);
      topBarrel.rotation.x = Math.PI / 2;
      topBarrel.position.set(0, 0.08, 0.62);
      root.add(topBarrel);

      const underTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 10), darkMetal);
      underTube.rotation.x = Math.PI / 2;
      underTube.position.set(0, 0.01, 0.56);
      root.add(underTube);

      // Fluffy wool-textured pump grip
      for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), woolMat);
        puff.position.set(0, -0.01, 0.45 + i * 0.085);
        root.add(puff);
      }

      const band = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.14), rarityMat);
      band.position.set(0, 0.12, 0.22);
      root.add(band);

      muzzleAnchor.position.set(0, 0.08, 0.95);
      break;
    }

    case 'breeze_smg': {
      const skyBody = getMat('smg-sky', 0x38bdf8, 0.38, 0.25);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.4), skyBody);
      body.position.set(0, 0.04, 0.18);
      root.add(body);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), darkMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.06, 0.48);
      root.add(barrel);

      const stickMag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.07), darkMetal);
      stickMag.position.set(0, -0.14, 0.22);
      stickMag.rotation.x = 0.14;
      root.add(stickMag);

      const finL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.22), rarityMat);
      finL.position.set(-0.07, 0.08, 0.2);
      root.add(finL);
      const finR = finL.clone();
      finR.position.x = 0.07;
      root.add(finR);

      muzzleAnchor.position.set(0, 0.06, 0.62);
      break;
    }

    case 'bell_sniper': {
      const lensMat = getMat('sniper-lens', 0x38bdf8, 0.15, 0.2, 0x38bdf8, 0.65);

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.54), cream);
      chassis.position.set(0, 0.03, 0.2);
      root.add(chassis);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.85, 10), darkMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.06, 0.85);
      root.add(barrel);

      const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.12), gold);
      muzzleBrake.position.set(0, 0.06, 1.28);
      root.add(muzzleBrake);

      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.36), wood);
      stock.position.set(0, 0.0, -0.2);
      root.add(stock);

      // High-power scope
      const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.38, 12), darkMetal);
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.18, 0.24);
      root.add(scopeTube);

      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 12), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.18, 0.43);
      root.add(lens);

      // Iconic dangling Weslie Golden Bell charm
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), gold);
      bell.position.set(0.085, -0.04, 0.34);
      root.add(bell);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.035, 0.32), rarityMat);
      trim.position.set(0, 0.1, 0.25);
      root.add(trim);

      muzzleAnchor.position.set(0, 0.06, 1.35);
      break;
    }

    case 'radish_rpg': {
      const oliveTube = getMat('rpg-olive', 0x4d7c0f, 0.58, 0.25);
      const carrotMat = getMat('rpg-carrot', 0xf97316, 0.42, 0.1, 0xfb923c, 0.42);
      const leafMat = getMat('rpg-leaf', 0x22c55e, 0.55, 0.05);

      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.92, 12), oliveTube);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, 0.08, 0.18);
      root.add(tube);

      const backCone = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.18, 12), darkMetal);
      backCone.rotation.x = Math.PI / 2;
      backCone.position.set(0, 0.08, -0.32);
      root.add(backCone);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 14), rarityMat);
      collar.position.set(0, 0.08, 0.62);
      root.add(collar);

      // Glowing carrot warhead sticking out the front!
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 12), carrotMat);
      warhead.rotation.x = Math.PI / 2;
      warhead.position.set(0, 0.08, 0.85);
      root.add(warhead);

      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), leafMat);
      leaf.rotation.x = -Math.PI / 2;
      leaf.position.set(0, 0.15, 0.66);
      root.add(leaf);

      muzzleAnchor.position.set(0, 0.08, 1.08);
      break;
    }

    case 'wolf_minigun': {
      const wolfCrimson = getMat('minigun-crimson', 0x991b1b, 0.42, 0.35);
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.44), darkMetal);
      receiver.position.set(0, -0.02, 0.15);
      root.add(receiver);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 12), wolfCrimson);
      drum.position.set(0, -0.2, 0.16);
      root.add(drum);

      const topHandle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.024, 8, 12, Math.PI), rarityMat);
      topHandle.position.set(0, 0.12, 0.14);
      topHandle.rotation.y = Math.PI / 2;
      root.add(topHandle);

      // Dedicated 6-barrel rotating spinner group!
      spinnerGroup = new THREE.Group();
      spinnerGroup.name = 'minigun-barrel-spinner';
      spinnerGroup.position.set(0, -0.02, 0.4);
      root.add(spinnerGroup);

      const barrelGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.68, 8);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const b = new THREE.Mesh(barrelGeo, chrome);
        b.rotation.x = Math.PI / 2;
        b.position.set(Math.cos(angle) * 0.072, Math.sin(angle) * 0.072, 0.32);
        spinnerGroup.add(b);
      }

      const clampFront = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.05, 12), wolfCrimson);
      clampFront.rotation.x = Math.PI / 2;
      clampFront.position.set(0, 0, 0.56);
      spinnerGroup.add(clampFront);

      const clampMid = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.05, 12), rarityMat);
      clampMid.rotation.x = Math.PI / 2;
      clampMid.position.set(0, 0, 0.24);
      spinnerGroup.add(clampMid);

      muzzleAnchor.position.set(0, -0.02, 1.12);
      break;
    }

    case 'bubble_freeze_gun': {
      const slowyLime = getMat('freeze-lime', 0x65a30d, 0.45, 0.15);
      const cryoTank = getMat('freeze-tank', 0x67e8f9, 0.12, 0.1, 0x22d3ee, 0.65, true, 0.72);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.44), slowyLime);
      body.position.set(0, 0.02, 0.18);
      root.add(body);

      const tank = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), cryoTank);
      tank.position.set(0, 0.17, 0.18);
      root.add(tank);

      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.24, 14), chrome);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0.04, 0.5);
      root.add(nozzle);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 16), rarityMat);
      ring.position.set(0, 0.04, 0.62);
      root.add(ring);

      muzzleAnchor.position.set(0, 0.04, 0.68);
      break;
    }

    case 'wind_shock_grenade': {
      const coreMat = getMat('shock-core', 0x38bdf8, 0.2, 0.3, 0x0ea5e9, 0.7);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), coreMat);
      orb.position.set(0, 0.02, 0.18);
      root.add(orb);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.028, 8, 16), gold);
      band.position.set(0, 0.02, 0.18);
      root.add(band);

      const pin = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 10), rarityMat);
      pin.position.set(0, 0.18, 0.18);
      root.add(pin);

      muzzleAnchor.position.set(0, 0.02, 0.34);
      break;
    }

    case 'gravity_bomb': {
      const voidCore = getMat('grav-core', 0x581c87, 0.2, 0.35, 0xa855f7, 0.85);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), voidCore);
      orb.position.set(0, 0.02, 0.18);
      root.add(orb);

      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 8, 18), rarityMat);
      ring1.position.set(0, 0.02, 0.18);
      ring1.rotation.x = Math.PI / 3;
      root.add(ring1);

      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 8, 18), gold);
      ring2.position.set(0, 0.02, 0.18);
      ring2.rotation.y = Math.PI / 3;
      root.add(ring2);

      muzzleAnchor.position.set(0, 0.02, 0.38);
      break;
    }

    case 'grapple_launcher': {
      const teal = getMat('grapple-teal', 0x0d9488, 0.4, 0.3);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.36), teal);
      body.position.set(0, 0.03, 0.18);
      root.add(body);

      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 12), gold);
      spool.rotation.z = Math.PI / 2;
      spool.position.set(0, 0.11, 0.22);
      root.add(spool);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8), chrome);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(0, 0.04, 0.48);
      root.add(shaft);

      // 3-prong grapple claw at tip
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2;
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.14, 6), rarityMat);
        prong.position.set(Math.cos(angle) * 0.06, 0.04 + Math.sin(angle) * 0.06, 0.62);
        prong.rotation.x = Math.PI / 2 + 0.55 * Math.sin(angle);
        prong.rotation.z = -angle;
        root.add(prong);
      }

      muzzleAnchor.position.set(0, 0.04, 0.68);
      break;
    }

    case 'grass_medkit': {
      const whiteBox = getMat('med-white', 0xf8fafc, 0.5, 0.05);
      const crossGreen = getMat('med-green', 0x16a34a, 0.4, 0.1, 0x22c55e, 0.35);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.18), whiteBox);
      box.position.set(0, 0.02, 0.2);
      root.add(box);

      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.195), crossGreen);
      crossH.position.set(0, 0.02, 0.2);
      root.add(crossH);

      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.195), crossGreen);
      crossV.position.set(0, 0.02, 0.2);
      root.add(crossV);

      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 12, Math.PI), rarityMat);
      handle.position.set(0, 0.14, 0.2);
      root.add(handle);

      muzzleAnchor.position.set(0, 0.02, 0.32);
      break;
    }

    case 'clover_shield_potion': {
      const potionLiquid = getMat('potion-cyan', 0x22d3ee, 0.12, 0.1, 0x06b6d4, 0.85, true, 0.82);
      const cork = getMat('potion-cork', 0x92400e, 0.85, 0.05);

      const flask = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), potionLiquid);
      flask.position.set(0, -0.02, 0.2);
      root.add(flask);

      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.12, 10), chrome);
      neck.position.set(0, 0.14, 0.2);
      root.add(neck);

      const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.06, 10), cork);
      stopper.position.set(0, 0.22, 0.2);
      root.add(stopper);

      const cloverBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), rarityMat);
      cloverBadge.position.set(0, 0.0, 0.34);
      root.add(cloverBadge);

      muzzleAnchor.position.set(0, 0.15, 0.24);
      break;
    }

    case 'grass_cake': {
      const matcha = getMat('cake-matcha', 0x4ade80, 0.68, 0.02);
      const frosting = getMat('cake-cream', 0xfefce8, 0.72, 0.02);
      const cherry = getMat('cake-cherry', 0xef4444, 0.3, 0.1, 0xef4444, 0.25);

      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.028, 16), gold);
      plate.position.set(0, -0.08, 0.22);
      root.add(plate);

      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 16), matcha);
      tier1.position.set(0, 0.0, 0.22);
      root.add(tier1);

      const creamBand = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.035, 16), frosting);
      creamBand.position.set(0, 0.06, 0.22);
      root.add(creamBand);

      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 14), matcha);
      tier2.position.set(0, 0.115, 0.22);
      root.add(tier2);

      const topper = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), cherry);
      topper.position.set(0, 0.185, 0.22);
      root.add(topper);

      muzzleAnchor.position.set(0, 0.12, 0.32);
      break;
    }
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    }
  });

  return {
    weaponId,
    rarity,
    root,
    muzzleAnchor,
    spinnerGroup,
  };
}

interface AttachedWeaponRecord {
  rig: ICharacterRigInstance;
  model: WeaponModelInstance;
  recoilKick: number;
  recoilPitch: number;
  meleeSwing: number;
}

const _tmpVec = new THREE.Vector3();

export class WeaponRigAttachmentManager {
  private readonly attached = new Map<string, AttachedWeaponRecord>();

  triggerRecoil(combatantId: string, strength: number, isMeleeSwing = false): void {
    const rec = this.attached.get(combatantId);
    if (!rec) return;
    if (isMeleeSwing) {
      rec.meleeSwing = 1.0;
    } else {
      rec.recoilKick = Math.min(0.28, rec.recoilKick + Math.max(0.055, 0.14 * strength));
      rec.recoilPitch = Math.min(0.55, rec.recoilPitch + Math.max(0.08, 0.24 * strength));
    }
  }

  getMuzzleWorldPosition(
    combatantId: string,
    fallback: Vec3,
    out: Vec3 = { x: 0, y: 0, z: 0 },
  ): Vec3 {
    const rec = this.attached.get(combatantId);
    if (!rec) {
      out.x = fallback.x;
      out.y = fallback.y;
      out.z = fallback.z;
      return out;
    }
    rec.model.root.updateWorldMatrix(true, false);
    rec.model.muzzleAnchor.getWorldPosition(_tmpVec);
    out.x = _tmpVec.x;
    out.y = _tmpVec.y;
    out.z = _tmpVec.z;
    return out;
  }

  getAttachedModel(combatantId: string): WeaponModelInstance | undefined {
    return this.attached.get(combatantId)?.model;
  }

  detach(combatantId: string): void {
    const existing = this.attached.get(combatantId);
    if (!existing) return;
    existing.rig.rightHandSocket.remove(existing.model.root);
    this.disposeMeshGeometries(existing.model.root);
    this.attached.delete(combatantId);
  }

  update(ctx: IWorldContext, inventory: InventoryManager, dt: number): void {
    // Prune detached or removed combatants
    for (const [id, rec] of this.attached) {
      const c = ctx.combatants.get(id);
      const liveRig = ctx.services.characters?.getRig(id);
      if (!c || !liveRig || liveRig !== rec.rig) {
        rec.rig.rightHandSocket.remove(rec.model.root);
        this.disposeMeshGeometries(rec.model.root);
        this.attached.delete(id);
      }
    }

    // Attach / update active weapons on every combatant with a character rig
    for (const [id, combatant] of ctx.combatants) {
      const rig = ctx.services.characters?.getRig(id);
      if (!rig) continue;

      const slot = inventory.getActiveSlot(combatant);
      const inv = inventory.getInventory(id);
      let rec = this.attached.get(id);

      if (
        !rec ||
        rec.rig !== rig ||
        rec.model.weaponId !== slot.weaponId ||
        rec.model.rarity !== slot.rarity
      ) {
        if (rec) {
          rec.rig.rightHandSocket.remove(rec.model.root);
          this.disposeMeshGeometries(rec.model.root);
        }
        const model = createWeaponMesh(slot.weaponId, slot.rarity);
        rig.rightHandSocket.add(model.root);
        rec = {
          rig,
          model,
          recoilKick: 0,
          recoilPitch: 0,
          meleeSwing: 0,
        };
        this.attached.set(id, rec);
      }

      // Hide weapon if dead or building mode
      rec.model.root.visible = combatant.alive && !combatant.isBuildingMode;

      // Decay recoil & melee swing smoothly
      rec.recoilKick = Math.max(0, rec.recoilKick - dt * 0.72);
      rec.recoilPitch = Math.max(0, rec.recoilPitch - dt * 1.65);
      rec.meleeSwing = Math.max(0, rec.meleeSwing - dt * 4.4);

      const isDeflecting = inventory.isPanDeflecting(id, ctx.elapsedTime);
      const isReloading = inv?.reload !== null && inv?.reload !== undefined;

      if (rec.meleeSwing > 0) {
        const swingArc = Math.sin(rec.meleeSwing * Math.PI);
        rec.model.root.position.set(-swingArc * 0.28, swingArc * 0.14, swingArc * 0.22);
        rec.model.root.rotation.set(-swingArc * 1.15, swingArc * 0.85, -swingArc * 0.7);
      } else if (isDeflecting) {
        // Hold frying pan squarely in front as a deflecting shield
        rec.model.root.position.set(-0.22, 0.18, 0.26);
        rec.model.root.rotation.set(0.1, -0.75, Math.PI / 2);
      } else if (isReloading) {
        rec.model.root.position.set(0, -0.1, -0.05);
        rec.model.root.rotation.set(0.65, 0.25, 0.35);
      } else {
        rec.model.root.position.set(0, 0, -rec.recoilKick);
        rec.model.root.rotation.set(-rec.recoilPitch, 0, 0);
      }

      // Spin 6-barrel wolf_minigun assembly smoothly
      if (rec.model.spinnerGroup && inv) {
        const spinRate = 1.2 + inv.minigunSpin * 26;
        if (inv.minigunSpin > 0.01) {
          rec.model.spinnerGroup.rotation.z += dt * spinRate;
        }
      }
    }
  }

  dispose(): void {
    for (const rec of this.attached.values()) {
      rec.rig.rightHandSocket.remove(rec.model.root);
      this.disposeMeshGeometries(rec.model.root);
    }
    this.attached.clear();
  }

  private disposeMeshGeometries(root: THREE.Group): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
  }
}
