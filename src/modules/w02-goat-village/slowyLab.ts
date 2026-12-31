import * as THREE from 'three';
import { GOAT_VILLAGE_SITES } from '@contracts/index';
import { getStylizedMaterial } from '@core/index';
import {
  addDestructibleProp,
  addStaticBox,
  buildEnterableRoom,
  buildFloorSlab,
  buildGableRoof,
  buildSteppedStairs,
  createGlowingWindowMaterial,
  createSiteGroup,
  getChalkboardMaterial,
  getPlasterMaterial,
  getShingleMaterial,
  getSignMaterial,
  getWoodPlankMaterial,
  registerStaticAABB,
  type VillageBuildContext,
} from './villageBuilderUtils';

export const SLOWY_LAB_ROOF_Y = 12.8;

/**
 * M2: 慢羊羊实验室 (Slowy's High-Tech Mushroom Dome Laboratory)
 * + Attached Slowy's Residential Wing (慢羊羊起居侧翼).
 */
export function buildSlowyLab(vctx: VillageBuildContext): void {
  const lab = GOAT_VILLAGE_SITES.slowyLab; // (-170, 8, -158)
  const groundY = lab.y; // 8
  const floorY = groundY + 0.2; // 8.2
  const ceilingY = SLOWY_LAB_ROOF_Y; // 12.8

  const group = createSiteGroup(vctx, 'slowyLab', lab, '慢羊羊村长实验室');

  // Shared Lab Materials
  const labWallMat = getPlasterMaterial('slowy-lab-white', '#f8fafc', '#e2e8f0', 0.55);
  const mintTrimMat = getStylizedMaterial('w02-lab-mint', { color: 0x4ade80, roughness: 0.42 });
  const limeAccentMat = getStylizedMaterial('w02-lab-lime', {
    color: 0x84cc16,
    emissive: 0x65a30d,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const labFloorMat = getPlasterMaterial('slowy-lab-tile', '#e0f2fe', '#bae6fd', 0.5);
  const domeMat = getStylizedMaterial('w02-lab-dome', {
    color: 0xf0fdf4,
    roughness: 0.45,
    metalness: 0.12,
  });
  const glassMat = getStylizedMaterial('w02-lab-glass', {
    color: 0x67e8f9,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.28,
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.52,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.15,
    roughness: 0.18,
  });
  const limeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xa3e635,
    emissive: 0x84cc16,
    emissiveIntensity: 1.1,
    roughness: 0.18,
  });
  const metalMat = getStylizedMaterial('w02-lab-metal', {
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.72,
  });
  const woodMat = getWoodPlankMaterial('slowy-wing-wood', '#d97706', '#92400e');
  const wingWallMat = getPlasterMaterial('slowy-wing-wall', '#ecfccb', '#d9f99d', 0.74);
  const wingRoofMat = getShingleMaterial('slowy-wing-roof', '#65a30d', '#4d7c0f');
  const chalkMat = getChalkboardMaterial('slowy-equations', [
    'E = mc² (青草能量)',
    '防狼电栅 V9.2: 8000V',
    '涡轮蜗牛冲刺公式',
  ]);
  const signMat = getSignMaterial('slowy-lab-sign', '慢羊羊实验室', '#15803d', '#fef08a', '#84cc16');
  const warmWinMat = createGlowingWindowMaterial(vctx, 'slowy-wing', 0xfef9c3, 0xfde047, 0.48);

  // -------------------------------------------------------------------------
  // 1. Main Enterable High-Tech Laboratory Hall (14m × 12m)
  // -------------------------------------------------------------------------
  const labW = 14.0;
  const labD = 12.0;
  const labH = ceilingY - floorY; // 4.6

  buildEnterableRoom(vctx, group, {
    site: 'slowyLab-main',
    cx: lab.x,
    floorY,
    cz: lab.z,
    widthX: labW,
    depthZ: labD,
    heightY: labH,
    wallThickness: 0.4,
    wallMat: labWallMat,
    trimMat: mintTrimMat,
    floorMat: labFloorMat,
    materialKind: 'metal',
    openings: {
      south: [
        { kind: 'door', offset: 0, width: 2.8, height: 3.1, id: 'w02-slowylab-front-door' },
        { kind: 'window', offset: -4.2, width: 2.4, height: 1.8, bottomY: 1.1 },
        { kind: 'window', offset: 4.2, width: 2.4, height: 1.8, bottomY: 1.1 },
      ],
      west: [
        { kind: 'door', offset: 1.5, width: 2.2, height: 2.9, id: 'w02-slowylab-west-door' },
        { kind: 'window', offset: -2.6, width: 2.6, height: 1.8, bottomY: 1.1 },
      ],
      east: [
        { kind: 'door', offset: 0, width: 2.1, height: 2.8, id: 'w02-slowylab-east-door' },
        { kind: 'window', offset: -3.5, width: 1.8, height: 1.6, bottomY: 1.2 },
      ],
      north: [
        { kind: 'window', offset: -3.8, width: 2.8, height: 1.8, bottomY: 1.2 },
        { kind: 'window', offset: 3.8, width: 2.8, height: 1.8, bottomY: 1.2 },
      ],
    },
  });

  // Lab Entrance Canopy & "慢羊羊实验室" Signboard above South Door
  addStaticBox(vctx, group, {
    cx: lab.x,
    cy: floorY + 3.45,
    cz: lab.z + labD * 0.5 + 1.0,
    sx: 4.6,
    sy: 0.28,
    sz: 2.1,
    mat: mintTrimMat,
    collider: false,
  });
  const labSign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 0.2), signMat);
  labSign.position.set(lab.x, floorY + 4.12, lab.z + labD * 0.5 + 1.75);
  group.add(labSign);

  // Upper Roof Terrace / Catwalk Slab at y = 12.8 with stairwell hole in NW corner
  buildFloorSlab(
    vctx,
    group,
    'slowyLab-roof-deck',
    lab.x - labW * 0.5 - 0.6,
    lab.x + labW * 0.5 + 0.6,
    ceilingY,
    0.34,
    lab.z - labD * 0.5 - 0.6,
    lab.z + labD * 0.5 + 0.6,
    labFloorMat,
    'metal',
    {
      minX: lab.x - 6.3,
      maxX: lab.x - 1.2,
      minZ: lab.z - 5.2,
      maxZ: lab.z - 3.3,
    },
  );

  // Interior Stepped Staircase climbing East -> West along North-West side up to Roof Deck y = 12.8
  buildSteppedStairs(vctx, group, {
    site: 'slowyLab-stairs',
    startX: lab.x - 1.4,
    startY: floorY,
    startZ: lab.z - 4.25,
    direction: 'x-',
    runLength: 4.6,
    riseHeight: labH,
    width: 1.65,
    stepMat: metalMat,
    railMat: mintTrimMat,
    materialKind: 'metal',
  });

  // Roof terrace safety parapet rails (with cutouts on South & East for zipline/sniper angles)
  const roofParapets: Array<{ cx: number; cz: number; sx: number; sz: number }> = [
    { cx: lab.x, cz: lab.z - labD * 0.5 - 0.4, sx: labW + 0.8, sz: 0.28 },
    { cx: lab.x - labW * 0.5 - 0.4, cz: lab.z, sx: 0.28, sz: labD + 0.8 },
    { cx: lab.x + labW * 0.5 + 0.4, cz: lab.z, sx: 0.28, sz: labD + 0.8 },
    { cx: lab.x - 4.2, cz: lab.z + labD * 0.5 + 0.4, sx: 5.2, sz: 0.28 },
    { cx: lab.x + 4.2, cz: lab.z + labD * 0.5 + 0.4, sx: 5.2, sz: 0.28 },
  ];
  for (const p of roofParapets) {
    addStaticBox(vctx, group, {
      cx: p.cx,
      cy: ceilingY + 0.5,
      cz: p.cz,
      sx: p.sx,
      sy: 1.0,
      sz: p.sz,
      mat: mintTrimMat,
      idPrefix: 'slowyLab-parapet',
      materialKind: 'metal',
    });
  }

  // -------------------------------------------------------------------------
  // 2. Iconic Mushroom / Geodesic Dome + Glass Skylight + Rotating Radar Dish
  // -------------------------------------------------------------------------
  // Elevated dome cupola sitting centered on the roof terrace (walkable around its perimeter!)
  const domeBaseY = ceilingY;
  const domeRadius = 4.6;
  const domeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(domeRadius, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    domeMat,
  );
  domeMesh.position.set(lab.x + 1.2, domeBaseY, lab.z + 0.5);
  domeMesh.castShadow = true;
  domeMesh.receiveShadow = true;
  group.add(domeMesh);

  // Mint-green geodesic ribs wrapping the dome
  for (let r = 0; r < 4; r++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(domeRadius + 0.06, 0.14, 6, 24, Math.PI),
      mintTrimMat,
    );
    rib.position.set(lab.x + 1.2, domeBaseY, lab.z + 0.5);
    rib.rotation.y = (r / 4) * Math.PI;
    group.add(rib);
  }

  // Glowing Cyan Glass Skylight Ring at dome crown
  const skylight = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.65, 16), glassMat);
  skylight.position.set(lab.x + 1.2, domeBaseY + domeRadius - 0.1, lab.z + 0.5);
  group.add(skylight);

  // Collider for dome mass so players don't clip through it
  registerStaticAABB(
    vctx,
    'slowyLab-dome',
    {
      minX: lab.x + 1.2 - 3.8,
      maxX: lab.x + 1.2 + 3.8,
      minY: domeBaseY,
      maxY: domeBaseY + domeRadius,
      minZ: lab.z + 0.5 - 3.8,
      maxZ: lab.z + 0.5 + 3.8,
    },
    'metal',
  );

  // Animated Rotating Rooftop Radar / Satellite Dish atop the dome!
  const radarPivot = new THREE.Group();
  radarPivot.position.set(lab.x + 1.2, domeBaseY + domeRadius + 0.65, lab.z + 0.5);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.8, 10), metalMat);
  mast.position.y = 0.6;
  radarPivot.add(mast);

  const dishArm = new THREE.Group();
  dishArm.position.set(0, 1.65, 0);
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.38),
    labWallMat,
  );
  dish.rotation.x = Math.PI * 0.35;
  dish.scale.set(1, 0.55, 1);
  dish.castShadow = true;
  dishArm.add(dish);

  const receiverSpike = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.5, 8), mintTrimMat);
  receiverSpike.rotation.x = -Math.PI * 0.15;
  receiverSpike.position.set(0, 0.55, 0.7);
  dishArm.add(receiverSpike);

  const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), limeGlowMat);
  beaconOrb.position.set(0, 1.25, 0.92);
  dishArm.add(beaconOrb);
  radarPivot.add(dishArm);
  group.add(radarPivot);

  // -------------------------------------------------------------------------
  // 3. Enterable Lab Interior: Blueprint Table, Glowing Beaker Tubes, Chalkboard
  // -------------------------------------------------------------------------
  // Central Invention Blueprint Workbench (destructible)
  const benchGroup = new THREE.Group();
  benchGroup.position.set(lab.x + 0.8, floorY, lab.z + 0.8);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 1.8), woodMat);
  tableTop.position.y = 0.95;
  tableTop.castShadow = true;
  benchGroup.add(tableTop);
  const blueprintMat = getStylizedMaterial('w02-lab-blueprint', {
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.25,
    roughness: 0.5,
  });
  const blueprintSheet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 1.25), blueprintMat);
  blueprintSheet.position.y = 1.07;
  benchGroup.add(blueprintSheet);
  for (const lx of [-1.35, 1.35]) {
    for (const lz of [-0.7, 0.7]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.16), metalMat);
      leg.position.set(lx, 0.45, lz);
      benchGroup.add(leg);
    }
  }
  addDestructibleProp(vctx, {
    idPrefix: 'slowyLab-blueprint-table',
    object: benchGroup,
    parent: group,
    hp: 110,
    material: 'wood',
    label: '慢羊羊发明工作台',
    aabb: {
      minX: lab.x + 0.8 - 1.6,
      maxX: lab.x + 0.8 + 1.6,
      minY: floorY,
      maxY: floorY + 1.15,
      minZ: lab.z + 0.8 - 0.9,
      maxZ: lab.z + 0.8 + 0.9,
    },
  });

  // Floating rotating hologram invention crystal above workbench
  const holoCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), cyanGlowMat);
  holoCrystal.position.set(lab.x + 0.8, floorY + 1.85, lab.z + 0.8);
  group.add(holoCrystal);

  // 4 Glowing Beaker / Invention Tubes along the North-East Lab Wall
  const bubbleOrbs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const bx = lab.x + 0.6 + i * 1.55;
    const bz = lab.z - labD * 0.5 + 1.15;
    const tubeMat = i % 2 === 0 ? cyanGlowMat : limeGlowMat;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.55, 0.42, 12), metalMat);
    base.position.set(bx, floorY + 0.21, bz);
    group.add(base);

    const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.35, 12), glassMat);
    glassCyl.position.set(bx, floorY + 1.6, bz);
    group.add(glassCyl);

    const liquidCore = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.85, 10), tubeMat);
    liquidCore.position.set(bx, floorY + 1.38, bz);
    group.add(liquidCore);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 12), metalMat);
    cap.position.set(bx, floorY + 2.86, bz);
    group.add(cap);

    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), tubeMat);
    bubble.position.set(bx, floorY + 1.2, bz);
    group.add(bubble);
    bubbleOrbs.push(bubble);
  }

  // Green Chalkboard mounted on inner East-North wall
  const chalkMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 3.2), chalkMat);
  chalkMesh.position.set(lab.x + labW * 0.5 - 0.32, floorY + 2.15, lab.z - 3.3);
  group.add(chalkMesh);

  // Potion Shelf along West interior wall (destructible)
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(lab.x - labW * 0.5 + 0.8, floorY, lab.z - 1.5);
  const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 2.6), woodMat);
  shelfFrame.position.y = 1.2;
  shelfFrame.castShadow = true;
  shelfGroup.add(shelfFrame);
  for (let p = 0; p < 5; p++) {
    const vial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 0.36, 8),
      p % 2 === 0 ? cyanGlowMat : limeAccentMat,
    );
    vial.position.set(0.32, 0.95 + (p % 2) * 0.8, -0.9 + p * 0.45);
    shelfGroup.add(vial);
  }
  addDestructibleProp(vctx, {
    idPrefix: 'slowyLab-shelf',
    object: shelfGroup,
    parent: group,
    hp: 90,
    material: 'wood',
    label: '实验药水架',
    aabb: {
      minX: lab.x - labW * 0.5 + 0.35,
      maxX: lab.x - labW * 0.5 + 1.25,
      minY: floorY,
      maxY: floorY + 2.4,
      minZ: lab.z - 2.8,
      maxZ: lab.z - 0.2,
    },
  });

  // -------------------------------------------------------------------------
  // 4. Slowy's Attached Residential Wing (慢羊羊村长起居小屋) at (-157.8, 8, -158)
  //    Connected via a clean covered breezeway to Lab East Door!
  // -------------------------------------------------------------------------
  const wingCx = lab.x + 12.2; // -157.8 (West wall at -161.6, 1.4m clear breezeway to lab East wall at -163.0)
  const wingCz = lab.z;
  const wingW = 7.6;
  const wingD = 8.4;
  const wingH = 3.8;

  // Covered breezeway floor & roof linking Lab East Door <-> Slowy Wing West Door
  buildFloorSlab(
    vctx,
    group,
    'slowy-breezeway-floor',
    lab.x + labW * 0.5 - 0.1,
    wingCx - wingW * 0.5 + 0.1,
    floorY,
    0.22,
    wingCz - 1.5,
    wingCz + 1.5,
    labFloorMat,
    'stone',
  );
  addStaticBox(vctx, group, {
    cx: (lab.x + labW * 0.5 + wingCx - wingW * 0.5) * 0.5,
    cy: floorY + 3.2,
    cz: wingCz,
    sx: 1.8,
    sy: 0.24,
    sz: 3.1,
    mat: mintTrimMat,
    collider: false,
  });

  buildEnterableRoom(vctx, group, {
    site: 'slowyWing',
    cx: wingCx,
    floorY,
    cz: wingCz,
    widthX: wingW,
    depthZ: wingD,
    heightY: wingH,
    wallThickness: 0.34,
    wallMat: wingWallMat,
    trimMat: woodMat,
    floorMat: woodMat,
    materialKind: 'wood',
    openings: {
      west: [{ kind: 'door', offset: 0, width: 2.1, height: 2.8, id: 'w02-slowywing-west-door' }],
      south: [
        { kind: 'door', offset: -1.4, width: 1.9, height: 2.7, id: 'w02-slowywing-south-door' },
        { kind: 'window', offset: 1.8, width: 1.6, height: 1.3, bottomY: 1.1, shutterColor: 0x65a30d },
      ],
      east: [
        { kind: 'window', offset: 0, width: 2.0, height: 1.4, bottomY: 1.1, shutterColor: 0x65a30d },
      ],
      north: [
        { kind: 'window', offset: 0, width: 1.8, height: 1.3, bottomY: 1.1, shutterColor: 0x65a30d },
      ],
    },
  });

  buildGableRoof(vctx, group, {
    site: 'slowyWing',
    cx: wingCx,
    baseY: floorY + wingH,
    cz: wingCz,
    widthX: wingW,
    depthZ: wingD,
    peakHeight: 2.6,
    ridgeAxis: 'x',
    roofMat: wingRoofMat,
    gableWallMat: wingWallMat,
    trimMat: woodMat,
    addChimney: true,
  });

  // Warm glowing attic gable window on Slowy's residential wing
  const gableGlow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), warmWinMat);
  gableGlow.rotation.y = Math.PI * 0.5;
  gableGlow.position.set(wingCx + wingW * 0.5 + 0.04, floorY + wingH + 1.15, wingCz);
  group.add(gableGlow);

  // Slowy's interior furniture: wooden bed & desk (destructible)
  const bedGroup = new THREE.Group();
  bedGroup.position.set(wingCx + 2.0, floorY, wingCz - 2.2);
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.4), woodMat);
  bedFrame.position.y = 0.28;
  bedGroup.add(bedFrame);
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 1.25), limeAccentMat);
  quilt.position.y = 0.64;
  bedGroup.add(quilt);
  addDestructibleProp(vctx, {
    idPrefix: 'slowyWing-bed',
    object: bedGroup,
    parent: group,
    hp: 80,
    material: 'wood',
    label: '慢羊羊村长木床',
    aabb: {
      minX: wingCx + 0.9,
      maxX: wingCx + 3.1,
      minY: floorY,
      maxY: floorY + 0.9,
      minZ: wingCz - 2.9,
      maxZ: wingCz - 1.5,
    },
  });

  // -------------------------------------------------------------------------
  // 5. Animations: Rotating Radar Dish, Pulsing Beakers, Floating Hologram
  // -------------------------------------------------------------------------
  vctx.animatables.push((elapsed: number) => {
    radarPivot.rotation.y = elapsed * 0.85;
    holoCrystal.rotation.y = elapsed * 1.9;
    holoCrystal.position.y = floorY + 1.85 + Math.sin(elapsed * 2.8) * 0.16;

    const glowPulse = 0.85 + Math.sin(elapsed * 3.6) * 0.35;
    cyanGlowMat.emissiveIntensity = glowPulse;
    limeGlowMat.emissiveIntensity = 0.85 + Math.cos(elapsed * 4.1) * 0.35;

    for (let i = 0; i < bubbleOrbs.length; i++) {
      const b = bubbleOrbs[i]!;
      const phase = ((elapsed * 0.65 + i * 0.27) % 1 + 1) % 1;
      b.position.y = floorY + 0.65 + phase * 1.65;
    }
  });
}
