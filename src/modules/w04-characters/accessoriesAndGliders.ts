import * as THREE from 'three';
import type { CharacterId, Faction } from '@contracts/index';
import {
  getSharedGeometry,
  getW04Material,
  type InstanceMaterialTracker,
} from './resourcePool';
import type { CharacterSkeleton } from './rigSkeleton';

function addMesh(
  parent: THREE.Object3D,
  geom: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geom, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Builds faction-themed 3D Glider attached to `skeleton.gliderAnchor`:
 *  - Sheep Faction: 羊村风车云朵滑翔翼 (fluffy cloud wings + spinning windmill propellers + golden bell)
 *  - Wolf Faction: 灰太狼机械蝙蝠飞翼 (gunmetal frame + crimson bat-wing canvas + glowing exhaust pipes)
 */
export function attachFactionGlider(
  faction: Faction,
  skeleton: CharacterSkeleton,
  materials: InstanceMaterialTracker,
): THREE.Group {
  const glider = new THREE.Group();
  glider.name = faction === 'wolf' ? 'glider-wolf-batwing' : 'glider-sheep-windmill-cloud';
  glider.visible = false;

  if (faction === 'wolf') {
    buildWolfBatGlider(glider, skeleton, materials);
  } else {
    buildSheepWindmillCloudGlider(glider, skeleton);
  }

  skeleton.gliderAnchor.add(glider);
  return glider;
}

function buildSheepWindmillCloudGlider(glider: THREE.Group, skeleton: CharacterSkeleton): void {
  const cloudMat = getW04Material('glider-cloud-white', { color: 0xffffff, roughness: 0.82 });
  const cloudShadeMat = getW04Material('glider-cloud-blue', { color: 0xe0f2fe, roughness: 0.78 });
  const sparMat = getW04Material('glider-sheep-spar', { color: 0x0ea5e9, roughness: 0.38, metalness: 0.25 });
  const goldMat = getW04Material('glider-sheep-gold', { color: 0xfacc15, roughness: 0.25, metalness: 0.72 });
  const bladeMat = getW04Material('glider-windmill-blade', { color: 0xfef08a, roughness: 0.4 });
  const handleMat = getW04Material('glider-handle-wood', { color: 0x92400e, roughness: 0.7 });

  // Central sky-blue wing spar & handlebar trapeze
  const sparGeom = getSharedGeometry('sheep-glider-spar', () => new THREE.CylinderGeometry(0.05, 0.05, 2.5, 10));
  const spar = addMesh(glider, sparGeom, sparMat, 0, 0.06, 0);
  spar.rotation.z = Math.PI / 2;

  const strutGeom = getSharedGeometry('sheep-glider-strut', () => new THREE.CylinderGeometry(0.028, 0.028, 0.68, 8));
  const strutL = addMesh(glider, strutGeom, goldMat, 0.34, -0.28, 0.02);
  strutL.rotation.z = 0.22;
  const strutR = addMesh(glider, strutGeom, goldMat, -0.34, -0.28, 0.02);
  strutR.rotation.z = -0.22;

  const gripBarGeom = getSharedGeometry('sheep-glider-grip', () => new THREE.CylinderGeometry(0.032, 0.032, 0.84, 8));
  const gripBar = addMesh(glider, gripBarGeom, handleMat, 0, -0.58, 0.04);
  gripBar.rotation.z = Math.PI / 2;

  // Hanging golden bell charm in center
  const bellGeom = getSharedGeometry('glider-bell', () => new THREE.SphereGeometry(0.095, 12, 10));
  addMesh(glider, bellGeom, goldMat, 0, -0.14, 0.08);

  // Layered sculpted fluffy cloud wings!
  const cloudPuffGeom = getSharedGeometry('glider-cloud-puff', () => new THREE.SphereGeometry(0.32, 12, 10));
  const cloudLayout: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0, 0.16, -0.02, 1.35, 0.52, 1.1],
    [0.52, 0.14, -0.04, 1.25, 0.48, 1.05],
    [-0.52, 0.14, -0.04, 1.25, 0.48, 1.05],
    [1.02, 0.1, -0.08, 1.1, 0.42, 0.92],
    [-1.02, 0.1, -0.08, 1.1, 0.42, 0.92],
    [0.32, 0.2, 0.22, 0.85, 0.36, 0.72],
    [-0.32, 0.2, 0.22, 0.85, 0.36, 0.72],
    [0.78, 0.16, 0.18, 0.75, 0.34, 0.65],
    [-0.78, 0.16, 0.18, 0.75, 0.34, 0.65],
  ];
  for (let i = 0; i < cloudLayout.length; i++) {
    const [cx, cy, cz, sx, sy, sz] = cloudLayout[i]!;
    const p = addMesh(glider, cloudPuffGeom, i % 3 === 0 ? cloudShadeMat : cloudMat, cx, cy, cz);
    p.scale.set(sx, sy, sz);
  }

  // Twin spinning 4-blade miniature windmill propellers on left & right wingtips!
  const hubGeom = getSharedGeometry('windmill-hub', () => new THREE.CylinderGeometry(0.06, 0.06, 0.12, 10));
  const bladeGeom = getSharedGeometry('windmill-blade', () => new THREE.BoxGeometry(0.075, 0.34, 0.02));

  const buildPropeller = (side: 1 | -1) => {
    const rotor = new THREE.Group();
    rotor.name = `glider-windmill-prop-${side > 0 ? 'L' : 'R'}`;
    rotor.position.set(side * 1.28, 0.08, 0.18);

    const hub = addMesh(rotor, hubGeom, goldMat, 0, 0, 0);
    hub.rotation.x = Math.PI / 2;

    for (let b = 0; b < 4; b++) {
      const angle = (b / 4) * Math.PI * 2;
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = angle;
      const blade = addMesh(bladePivot, bladeGeom, b % 2 === 0 ? bladeMat : sparMat, 0, 0.2, 0.03);
      blade.rotation.y = 0.28;
      rotor.add(bladePivot);
    }

    glider.add(rotor);
    skeleton.gliderSpinParts.push(rotor);
  };
  buildPropeller(1);
  buildPropeller(-1);
}

function buildWolfBatGlider(
  glider: THREE.Group,
  skeleton: CharacterSkeleton,
  materials: InstanceMaterialTracker,
): void {
  const ironMat = getW04Material('wolf-glider-iron', { color: 0x334155, roughness: 0.42, metalness: 0.72 });
  const brassMat = getW04Material('wolf-glider-brass', { color: 0xd97706, roughness: 0.32, metalness: 0.75 });
  const canvasMat = getW04Material('wolf-glider-canvas', {
    color: 0x991b1b,
    roughness: 0.58,
    side: THREE.DoubleSide,
  });
  const canvasTrimMat = getW04Material('wolf-glider-plum', {
    color: 0x4c1d95,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  // Central steampunk brass gear hub + iron grip bar
  const hubGeom = getSharedGeometry('wolf-glider-hub', () => new THREE.CylinderGeometry(0.18, 0.2, 0.14, 12));
  addMesh(glider, hubGeom, ironMat, 0, 0.12, 0);

  const gearRingGeom = getSharedGeometry('wolf-glider-gear', () => new THREE.TorusGeometry(0.18, 0.035, 8, 14));
  const gear = addMesh(glider, gearRingGeom, brassMat, 0, 0.19, 0);
  gear.rotation.x = Math.PI / 2;
  skeleton.gliderSpinParts.push(gear);

  const strutGeom = getSharedGeometry('wolf-glider-strut', () => new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8));
  const strutL = addMesh(glider, strutGeom, ironMat, 0.32, -0.26, 0.04);
  strutL.rotation.z = 0.2;
  const strutR = addMesh(glider, strutGeom, ironMat, -0.32, -0.26, 0.04);
  strutR.rotation.z = -0.2;

  const gripBarGeom = getSharedGeometry('wolf-glider-grip', () => new THREE.CylinderGeometry(0.032, 0.032, 0.84, 8));
  const gripBar = addMesh(glider, gripBarGeom, brassMat, 0, -0.56, 0.05);
  gripBar.rotation.z = Math.PI / 2;

  // Articulated Bat-Wing Iron Frame + Scalloped Crimson Canvas Panels (Left & Right)
  const mainRibGeom = getSharedGeometry('wolf-wing-rib', () => new THREE.CylinderGeometry(0.032, 0.04, 1.38, 8));
  const fingerRibGeom = getSharedGeometry('wolf-wing-finger', () => new THREE.CylinderGeometry(0.02, 0.026, 0.82, 6));
  const panelGeom = getSharedGeometry('wolf-wing-panel', () => new THREE.BoxGeometry(0.68, 0.028, 0.72));
  const tipPanelGeom = getSharedGeometry('wolf-wing-tip-panel', () => new THREE.ConeGeometry(0.45, 0.78, 4));

  for (const side of [1, -1] as const) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.14, 0.12, 0);
    wing.rotation.z = side * 0.1;

    const mainRib = addMesh(wing, mainRibGeom, ironMat, side * 0.68, 0.05, 0.16);
    mainRib.rotation.z = Math.PI / 2 - side * 0.08;
    mainRib.rotation.y = side * -0.18;

    const finger1 = addMesh(wing, fingerRibGeom, ironMat, side * 0.42, 0.02, -0.18);
    finger1.rotation.x = Math.PI / 2;
    finger1.rotation.z = side * -0.25;

    const finger2 = addMesh(wing, fingerRibGeom, ironMat, side * 0.92, 0.04, -0.18);
    finger2.rotation.x = Math.PI / 2;
    finger2.rotation.z = side * -0.45;

    // Inner crimson bat-canvas panel
    const innerPanel = addMesh(wing, panelGeom, canvasMat, side * 0.45, 0.02, -0.12);
    innerPanel.rotation.y = side * -0.14;

    // Outer scalloped pointed wingtip panel
    const outerTip = addMesh(wing, tipPanelGeom, canvasTrimMat, side * 1.08, 0.04, -0.06);
    outerTip.rotation.z = side * -Math.PI / 2;
    outerTip.scale.set(0.18, 1.0, 1.05);

    glider.add(wing);
  }

  // Twin Rear Steampunk Exhaust Pipes with Pulsing Ember Flames!
  const pipeGeom = getSharedGeometry('wolf-exhaust-pipe', () => new THREE.CylinderGeometry(0.055, 0.07, 0.42, 10));
  const flameGeom = getSharedGeometry('wolf-exhaust-flame', () => new THREE.ConeGeometry(0.062, 0.24, 8));
  const flameMat = materials.createAnimatedMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  skeleton.gliderFlameMaterials.push(flameMat);

  for (const side of [1, -1] as const) {
    const pipe = addMesh(glider, pipeGeom, ironMat, side * 0.22, 0.16, -0.32);
    pipe.rotation.x = Math.PI / 2 + 0.18;
    const flame = addMesh(glider, flameGeom, flameMat, side * 0.22, 0.12, -0.6);
    flame.rotation.x = -Math.PI / 2 + 0.18;
  }
}

/**
 * Builds signature character-specific 3D back-blings attached inside `skeleton.backSocket`
 * so every character has rich visual identity from the 3rd-person camera!
 */
export function attachCharacterBackBling(
  characterId: CharacterId,
  skeleton: CharacterSkeleton,
): THREE.Group {
  const pack = new THREE.Group();
  pack.name = `backbling-${characterId}`;

  switch (characterId) {
    case 'xiyangyang': {
      // Weslie's Aero Wing Pack with golden bell badge
      const wingMat = getW04Material('bb-weslie-blue', { color: 0x38bdf8, roughness: 0.35, metalness: 0.2 });
      const goldMat = getW04Material('bb-weslie-gold', { color: 0xfacc15, roughness: 0.25, metalness: 0.7 });
      const coreGeom = getSharedGeometry('bb-weslie-core', () => new THREE.CylinderGeometry(0.11, 0.12, 0.26, 10));
      const wingGeom = getSharedGeometry('bb-weslie-wing', () => new THREE.BoxGeometry(0.24, 0.08, 0.035));
      addMesh(pack, coreGeom, wingMat, 0, 0, 0);
      const wL = addMesh(pack, wingGeom, goldMat, 0.19, 0.06, -0.02);
      wL.rotation.z = 0.35;
      const wR = addMesh(pack, wingGeom, goldMat, -0.19, 0.06, -0.02);
      wR.rotation.z = -0.35;
      break;
    }

    case 'meiyangyang': {
      // Tibbie's Rosy Ribbon Bow-Pack
      const pinkMat = getW04Material('bb-tibbie-pink', { color: 0xf472b6, roughness: 0.5 });
      const pearlMat = getW04Material('bb-tibbie-pearl', { color: 0xffffff, roughness: 0.2, metalness: 0.3 });
      const bagGeom = getSharedGeometry('bb-tibbie-bag', () => new THREE.SphereGeometry(0.15, 12, 10));
      addMesh(pack, bagGeom, pinkMat, 0, 0, -0.02).scale.set(1.15, 1.0, 0.65);
      const pearlGeom = getSharedGeometry('bb-tibbie-pearl-g', () => new THREE.SphereGeometry(0.045, 8, 8));
      addMesh(pack, pearlGeom, pearlMat, 0, 0.02, -0.12);
      break;
    }

    case 'lanyangyang': {
      // Paddi's Cozy Snack Pillow Pack
      const pillowMat = getW04Material('bb-paddi-yellow', { color: 0xfde047, roughness: 0.72 });
      const cakeMat = getW04Material('bb-paddi-cake', { color: 0x4ade80, roughness: 0.55 });
      const pillowGeom = getSharedGeometry('bb-paddi-pillow', () => new THREE.BoxGeometry(0.32, 0.28, 0.14));
      addMesh(pack, pillowGeom, pillowMat, 0, 0, -0.03);
      const cakeGeom = getSharedGeometry('bb-paddi-cake-g', () => new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10));
      const cake = addMesh(pack, cakeGeom, cakeMat, 0, 0.02, -0.11);
      cake.rotation.x = Math.PI / 2;
      break;
    }

    case 'feiyangyang': {
      // Sparky's Athletic Sports Pack + Mini Barbell
      const packMat = getW04Material('bb-sparky-orange', { color: 0xea580c, roughness: 0.5 });
      const ironMat = getW04Material('bb-sparky-iron', { color: 0x1e293b, roughness: 0.38, metalness: 0.65 });
      const bagGeom = getSharedGeometry('bb-sparky-bag', () => new THREE.BoxGeometry(0.26, 0.32, 0.14));
      addMesh(pack, bagGeom, packMat, 0, 0, -0.03);
      const barGeom = getSharedGeometry('bb-sparky-bar', () => new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8));
      const bar = addMesh(pack, barGeom, ironMat, 0, 0.18, -0.06);
      bar.rotation.z = Math.PI / 2;
      const plateGeom = getSharedGeometry('bb-sparky-plate', () => new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10));
      const pL = addMesh(pack, plateGeom, ironMat, 0.2, 0.18, -0.06);
      pL.rotation.z = Math.PI / 2;
      const pR = addMesh(pack, plateGeom, ironMat, -0.2, 0.18, -0.06);
      pR.rotation.z = Math.PI / 2;
      break;
    }

    case 'nuanyangyang': {
      // Jonie's Heart Ribbon Back-Charm
      const coralMat = getW04Material('bb-jonie-coral', { color: 0xfb7185, roughness: 0.5 });
      const goldMat = getW04Material('bb-jonie-gold', { color: 0xfef08a, roughness: 0.35 });
      const packGeom = getSharedGeometry('bb-jonie-pack', () => new THREE.BoxGeometry(0.28, 0.26, 0.12));
      addMesh(pack, packGeom, coralMat, 0, 0, -0.02);
      const starGeom = getSharedGeometry('bb-jonie-star', () => new THREE.OctahedronGeometry(0.065, 0));
      addMesh(pack, starGeom, goldMat, 0, 0.02, -0.1);
      break;
    }

    case 'manyangyang': {
      // Slowy's Mini Alchemist Potion Backpack (glowing emerald & cyan flasks!)
      const brassMat = getW04Material('bb-slowy-brass', { color: 0xb45309, roughness: 0.35, metalness: 0.65 });
      const greenPotionMat = getW04Material('bb-slowy-potion-green', {
        color: 0x4ade80,
        emissive: 0x16a34a,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      });
      const cyanPotionMat = getW04Material('bb-slowy-potion-cyan', {
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      });
      const frameGeom = getSharedGeometry('bb-slowy-frame', () => new THREE.BoxGeometry(0.3, 0.24, 0.12));
      const flaskGeom = getSharedGeometry('bb-slowy-flask', () => new THREE.CylinderGeometry(0.055, 0.062, 0.26, 10));
      addMesh(pack, frameGeom, brassMat, 0, -0.02, -0.02);
      addMesh(pack, flaskGeom, greenPotionMat, 0.08, 0.06, -0.08);
      addMesh(pack, flaskGeom, cyanPotionMat, -0.08, 0.06, -0.08);
      break;
    }

    case 'huitailang': {
      // Wolffy's Patched Mini Invention Tool Kit (with wrench & coil!)
      const boxMat = getW04Material('bb-wolffy-box', { color: 0x475569, roughness: 0.55, metalness: 0.45 });
      const brassMat = getW04Material('bb-wolffy-brass', { color: 0xeab308, roughness: 0.35, metalness: 0.7 });
      const redMat = getW04Material('bb-wolffy-coil', { color: 0xdc2626, roughness: 0.4 });
      const boxGeom = getSharedGeometry('bb-wolffy-toolbox', () => new THREE.BoxGeometry(0.3, 0.24, 0.14));
      const wrenchGeom = getSharedGeometry('bb-wolffy-wrench', () => new THREE.BoxGeometry(0.045, 0.32, 0.03));
      const gearGeom = getSharedGeometry('bb-wolffy-gear', () => new THREE.TorusGeometry(0.065, 0.02, 6, 10));
      addMesh(pack, boxGeom, boxMat, 0, 0, -0.03);
      const wrench = addMesh(pack, wrenchGeom, brassMat, 0.08, 0.16, -0.05);
      wrench.rotation.z = -0.35;
      addMesh(pack, gearGeom, redMat, -0.06, 0.02, -0.11);
      break;
    }

    case 'hongtailang': {
      // Wolnie's Crimson Royal Capelet Clasp with White Fur Collar
      const redMat = getW04Material('bb-wolnie-cape', { color: 0xb91c1c, roughness: 0.48 });
      const goldMat = getW04Material('bb-wolnie-brooch', { color: 0xf59e0b, roughness: 0.25, metalness: 0.8 });
      const capeGeom = getSharedGeometry('bb-wolnie-cape-g', () => new THREE.BoxGeometry(0.34, 0.42, 0.04));
      const cape = addMesh(pack, capeGeom, redMat, 0, -0.1, -0.02);
      cape.rotation.x = 0.16;
      const broochGeom = getSharedGeometry('bb-wolnie-brooch-g', () => new THREE.OctahedronGeometry(0.06, 0));
      addMesh(pack, broochGeom, goldMat, 0, 0.08, -0.05);
      break;
    }

    case 'xiaohuihui': {
      // Wilie's Starry Sky-Blue Cub Mini Backpack
      const skyMat = getW04Material('bb-wilie-sky', { color: 0x38bdf8, roughness: 0.55 });
      const starMat = getW04Material('bb-wilie-star', { color: 0xfacc15, roughness: 0.35 });
      const bagGeom = getSharedGeometry('bb-wilie-bag', () => new THREE.BoxGeometry(0.24, 0.26, 0.12));
      addMesh(pack, bagGeom, skyMat, 0, 0, -0.02);
      const starGeom = getSharedGeometry('bb-wilie-star-g', () => new THREE.OctahedronGeometry(0.055, 0));
      addMesh(pack, starGeom, starMat, 0, 0.02, -0.09);
      break;
    }
  }

  skeleton.backSocket.add(pack);
  return pack;
}
