import * as THREE from 'three';
import { GOAT_VILLAGE_SITES } from '@contracts/index';
import { getStylizedMaterial } from '@core/index';
import {
  addDestructibleProp,
  addStaticBox,
  buildEnterableRoom,
  buildFloorSlab,
  buildSteppedStairs,
  createSiteGroup,
  getClockFaceMaterial,
  getCobblestoneMaterial,
  getPlasterMaterial,
  getShingleMaterial,
  getSignMaterial,
  getWoodPlankMaterial,
  registerStaticAABB,
  type VillageBuildContext,
} from './villageBuilderUtils';

export const CLOCK_TOWER_POS = { x: -184, y: 8, z: -124 } as const;
export const CLOCK_TOWER_DECK_Y = 17.0;

/**
 * M2: Central Cobblestone Plaza (羊村广场), Golden Sheep Founder Statue Fountain (软绵绵村长雕塑喷泉),
 * Village Signpost, Flowerbeds, and Climbable Clock Tower (羊村钟塔).
 */
export function buildCentralPlazaAndClockTower(vctx: VillageBuildContext): void {
  const plaza = GOAT_VILLAGE_SITES.centralPlaza; // (-170, 8, -110)
  const groundY = plaza.y; // 8

  const group = createSiteGroup(vctx, 'centralPlaza', plaza, '羊村广场与钟塔');

  const cobbleMat = getCobblestoneMaterial('central-plaza');
  const trimStoneMat = getPlasterMaterial('plaza-trim', '#f8fafc', '#cbd5e1', 0.65);
  const creamWallMat = getPlasterMaterial('clock-cream', '#fef9c3', '#fde68a', 0.72);
  const blueRoofMat = getShingleMaterial('clock-blue', '#0284c7', '#0369a1');
  const woodMat = getWoodPlankMaterial('plaza-wood', '#b45309', '#78350f');
  const darkWoodMat = getStylizedMaterial('w02-plaza-darkwood', { color: 0x713f12, roughness: 0.78 });
  const goldMat = getStylizedMaterial('w02-founder-gold', {
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.68,
  });
  const woolGoldMat = getStylizedMaterial('w02-founder-wool', {
    color: 0xfef08a,
    roughness: 0.42,
    metalness: 0.35,
  });
  const emeraldMat = getStylizedMaterial('w02-clover-emerald', {
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const waterMat = getStylizedMaterial('w02-fountain-water', {
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.22,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.84,
  });
  const dropletMat = getStylizedMaterial('w02-fountain-droplet', {
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 0.45,
    roughness: 0.1,
  });
  const grassBedMat = getStylizedMaterial('w02-flowerbed-grass', { color: 0x4ade80, roughness: 0.85 });

  // -------------------------------------------------------------------------
  // 1. Radial Cobblestone Plaza & Main Village Boulevards
  // -------------------------------------------------------------------------
  const plazaPad = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.0, 0.22, 32), cobbleMat);
  plazaPad.position.set(plaza.x, groundY + 0.11, plaza.z);
  plazaPad.receiveShadow = true;
  group.add(plazaPad);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.22, 8, 36), trimStoneMat);
  outerRing.rotation.x = Math.PI * 0.5;
  outerRing.position.set(plaza.x, groundY + 0.16, plaza.z);
  group.add(outerRing);

  // Connecting cobblestone walkways to Main Gate, School, Slowy Lab, and Clock Tower
  const walkways: Array<{ cx: number; cz: number; sx: number; sz: number }> = [
    { cx: -135, cz: -110, sx: 50, sz: 6.2 }, // Plaza -> Main Gate (+X)
    { cx: -195, cz: -110, sx: 26, sz: 4.8 }, // Plaza -> School (-X)
    { cx: -170, cz: -136, sx: 5.0, sz: 28 }, // Plaza -> Slowy Lab (-Z)
    { cx: -168, cz: -88, sx: 5.2, sz: 24 }, // Plaza -> South cottages (+Z)
    { cx: -178, cz: -118, sx: 14, sz: 12 }, // Plaza -> Clock Tower apron
  ];
  for (const road of walkways) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(road.sx, 0.14, road.sz), cobbleMat);
    slab.position.set(road.cx, groundY + 0.07, road.cz);
    slab.receiveShadow = true;
    group.add(slab);
  }

  // -------------------------------------------------------------------------
  // 2. Centerpiece: Golden Sheep Founder Statue Fountain (祖先软绵绵雕塑喷泉)
  // -------------------------------------------------------------------------
  // Fountain basin rim (octagonal)
  const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.6, 0.9, 16), trimStoneMat);
  basinOuter.position.set(plaza.x, groundY + 0.45, plaza.z);
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  group.add(basinOuter);

  const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(3.75, 3.75, 0.18, 20), waterMat);
  basinWater.position.set(plaza.x, groundY + 0.84, plaza.z);
  group.add(basinWater);

  // Pedestal column rising from fountain center
  const pedestalBase = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 2.2, 12), trimStoneMat);
  pedestalBase.position.set(plaza.x, groundY + 1.85, plaza.z);
  pedestalBase.castShadow = true;
  group.add(pedestalBase);

  const pedestalCap = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.45, 0.45, 12), goldMat);
  pedestalCap.position.set(plaza.x, groundY + 3.15, plaza.z);
  group.add(pedestalCap);

  // Register tight AABB collider for central fountain basin & pedestal
  registerStaticAABB(
    vctx,
    'plaza-fountain-basin',
    {
      minX: plaza.x - 3.9,
      maxX: plaza.x + 3.9,
      minY: groundY,
      maxY: groundY + 1.0,
      minZ: plaza.z - 3.9,
      maxZ: plaza.z + 3.9,
    },
    'stone',
  );
  registerStaticAABB(
    vctx,
    'plaza-fountain-statue',
    {
      minX: plaza.x - 1.6,
      maxX: plaza.x + 1.6,
      minY: groundY + 1.0,
      maxY: groundY + 6.8,
      minZ: plaza.z - 1.6,
      maxZ: plaza.z + 1.6,
    },
    'stone',
  );

  // Sculpted Golden Sheep Founder (软绵绵村长) facing East (+X toward Main Gate)
  const statue = new THREE.Group();
  statue.position.set(plaza.x, groundY + 3.38, plaza.z);

  // Robed body
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.05, 1.9, 12), goldMat);
  torso.position.y = 0.95;
  torso.castShadow = true;
  statue.add(torso);

  // Fluffy wool shoulders & head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 12), goldMat);
  head.position.set(0.08, 2.35, 0);
  head.castShadow = true;
  statue.add(head);

  const woolCrown = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), woolGoldMat);
  woolCrown.position.set(-0.04, 2.86, 0);
  woolCrown.scale.set(1.15, 0.72, 1.15);
  statue.add(woolCrown);

  // Iconic long golden curled horns
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.12, 8, 14, Math.PI * 1.4),
      goldMat,
    );
    horn.position.set(-0.05, 2.6, side * 0.68);
    horn.rotation.x = side * 0.35;
    horn.rotation.y = Math.PI * 0.5;
    statue.add(horn);
  }

  // Flowing wise elder beard
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.15, 8), woolGoldMat);
  beard.rotation.x = Math.PI;
  beard.rotation.z = -0.18;
  beard.position.set(0.58, 1.55, 0);
  statue.add(beard);

  // Shepherd crook staff with glowing emerald clover emblem
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.2, 8), goldMat);
  staff.position.set(0.45, 1.65, 0.95);
  statue.add(staff);
  const cloverOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), emeraldMat);
  cloverOrb.position.set(0.45, 3.35, 0.95);
  statue.add(cloverOrb);

  group.add(statue);

  // Animated Fountain Water Droplets (36 droplets via InstancedMesh, zero per-frame allocations)
  const dropletCount = 36;
  const dropletInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.13, 6, 6),
    dropletMat,
    dropletCount,
  );
  group.add(dropletInst);
  vctx.stats.instancedGroups += 1;

  const dropDummy = new THREE.Object3D();
  const spoutCount = 6;
  vctx.animatables.push((elapsed: number) => {
    cloverOrb.rotation.y = elapsed * 1.4;
    for (let i = 0; i < dropletCount; i++) {
      const spoutIdx = i % spoutCount;
      const phase = ((elapsed * 1.15 + i / dropletCount) % 1 + 1) % 1;
      const angle = (spoutIdx / spoutCount) * Math.PI * 2;
      const radial = 1.4 + phase * 2.1;
      const arcY = groundY + 2.85 + Math.sin(phase * Math.PI) * 1.15 - phase * 1.95;
      dropDummy.position.set(
        plaza.x + Math.cos(angle) * radial,
        arcY,
        plaza.z + Math.sin(angle) * radial,
      );
      const s = 0.65 + Math.sin(phase * Math.PI) * 0.55;
      dropDummy.scale.set(s, s * 1.25, s);
      dropDummy.updateMatrix();
      dropletInst.setMatrixAt(i, dropDummy.matrix);
    }
    dropletInst.instanceMatrix.needsUpdate = true;
  });

  // -------------------------------------------------------------------------
  // 3. Plaza Flowerbeds, Destructible Wooden Benches & Village Signpost
  // -------------------------------------------------------------------------
  const flowerColors = [0xf472b6, 0xfacc15, 0x38bdf8, 0xfb7185];
  const bedAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (let b = 0; b < bedAngles.length; b++) {
    const a = bedAngles[b]!;
    const bx = plaza.x + Math.cos(a) * 10.6;
    const bz = plaza.z + Math.sin(a) * 10.6;
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.52, 10), trimStoneMat);
    planter.position.set(bx, groundY + 0.26, bz);
    planter.receiveShadow = true;
    group.add(planter);
    const turf = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.45, 0.14, 10), grassBedMat);
    turf.position.set(bx, groundY + 0.55, bz);
    group.add(turf);
    const blossomMat = getStylizedMaterial(`w02-plaza-blossom-${b}`, {
      color: flowerColors[b]!,
      roughness: 0.5,
    });
    for (let f = 0; f < 5; f++) {
      const fa = (f / 5) * Math.PI * 2;
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), blossomMat);
      flower.position.set(bx + Math.cos(fa) * 0.78, groundY + 0.82, bz + Math.sin(fa) * 0.78);
      group.add(flower);
    }

    // Destructible park bench sitting just inside each flowerbed
    const benchX = plaza.x + Math.cos(a) * 7.8;
    const benchZ = plaza.z + Math.sin(a) * 7.8;
    const benchGroup = new THREE.Group();
    benchGroup.position.set(benchX, groundY + 0.15, benchZ);
    benchGroup.rotation.y = -a + Math.PI * 0.5;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.65), woodMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    benchGroup.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 0.14), woodMat);
    back.position.set(0, 0.82, -0.26);
    back.castShadow = true;
    benchGroup.add(back);
    for (const lx of [-0.82, 0.82]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.58), darkWoodMat);
      leg.position.set(lx, 0.24, 0);
      benchGroup.add(leg);
    }
    addDestructibleProp(vctx, {
      idPrefix: 'plaza-bench',
      object: benchGroup,
      parent: group,
      hp: 75,
      material: 'wood',
      label: '羊村广场长椅',
      aabb: {
        minX: benchX - 0.95,
        maxX: benchX + 0.95,
        minY: groundY + 0.15,
        maxY: groundY + 1.25,
        minZ: benchZ - 0.95,
        maxZ: benchZ + 0.95,
      },
    });
  }

  // Iconic Village Wooden Signpost at East edge of plaza (-158, 8, -114.5)
  const spX = -158;
  const spZ = -114.5;
  addStaticBox(vctx, group, {
    cx: spX,
    cy: groundY + 1.8,
    cz: spZ,
    sx: 0.28,
    sy: 3.6,
    sz: 0.28,
    mat: darkWoodMat,
    idPrefix: 'plaza-signpost',
    materialKind: 'wood',
  });
  const signDefs: Array<{ label: string; y: number; rotY: number; color: string }> = [
    { label: '慢羊羊实验室', y: 3.25, rotY: 0.15, color: '#22c55e' },
    { label: '大肥羊学校', y: 2.7, rotY: -0.25, color: '#f97316' },
    { label: '羊村大门', y: 2.15, rotY: 0.4, color: '#0284c7' },
  ];
  for (let i = 0; i < signDefs.length; i++) {
    const sd = signDefs[i]!;
    const boardMat = getSignMaterial(`plaza-dir-${i}`, sd.label, sd.color, '#ffffff', '#fef08a');
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.12), boardMat);
    board.position.set(spX + 0.65, groundY + sd.y, spZ);
    board.rotation.y = sd.rotY;
    board.castShadow = true;
    group.add(board);
  }

  // -------------------------------------------------------------------------
  // 4. Climbable 羊村钟塔 (Goat Village Clock Tower) at (-184, 8, -124)
  //    2-flight interior climbable staircase up to y=17.0 open Sniper/Launch Deck!
  // -------------------------------------------------------------------------
  const tx = CLOCK_TOWER_POS.x;
  const tz = CLOCK_TOWER_POS.z;
  const towerW = 6.6;
  const floor1Y = groundY + 0.2; // 8.2
  const floor2Y = groundY + 4.6; // 12.6
  const deckY = CLOCK_TOWER_DECK_Y; // 17.0

  // Ground Floor (y = 8.2 .. 12.6) — Enterable from East (plaza) and South (school road)
  buildEnterableRoom(vctx, group, {
    site: 'clockTower-f1',
    cx: tx,
    floorY: floor1Y,
    cz: tz,
    widthX: towerW,
    depthZ: towerW,
    heightY: floor2Y - floor1Y,
    wallThickness: 0.42,
    wallMat: creamWallMat,
    trimMat: trimStoneMat,
    floorMat: cobbleMat,
    materialKind: 'stone',
    openings: {
      east: [{ kind: 'door', offset: 0, width: 2.3, height: 2.9, id: 'w02-clocktower-east-door' }],
      south: [{ kind: 'door', offset: 0, width: 2.3, height: 2.9, id: 'w02-clocktower-south-door' }],
      north: [{ kind: 'window', offset: 0, width: 1.8, height: 1.5, bottomY: 1.2 }],
      west: [{ kind: 'window', offset: 0, width: 1.8, height: 1.5, bottomY: 1.2 }],
    },
  });

  // Flight 1 stairs along West interior wall (going North z-)
  buildSteppedStairs(vctx, group, {
    site: 'clockTower-stairs-1',
    startX: tx - 2.0,
    startY: floor1Y,
    startZ: tz + 2.2,
    direction: 'z-',
    runLength: 4.4,
    riseHeight: floor2Y - floor1Y,
    width: 1.5,
    stepMat: woodMat,
    railMat: darkWoodMat,
    materialKind: 'wood',
  });

  // Second Floor (y = 12.6 .. 17.0) with stairwell cutout on West side
  buildEnterableRoom(vctx, group, {
    site: 'clockTower-f2',
    cx: tx,
    floorY: floor2Y,
    cz: tz,
    widthX: towerW,
    depthZ: towerW,
    heightY: deckY - floor2Y,
    wallThickness: 0.42,
    wallMat: creamWallMat,
    trimMat: trimStoneMat,
    floorMat: woodMat,
    materialKind: 'stone',
    floorHole: {
      minX: tx - 3.0,
      maxX: tx - 1.1,
      minZ: tz - 2.7,
      maxZ: tz + 2.5,
    },
    openings: {
      east: [{ kind: 'window', offset: 0, width: 2.0, height: 1.6, bottomY: 1.1 }],
      south: [{ kind: 'window', offset: 0, width: 2.0, height: 1.6, bottomY: 1.1 }],
      north: [{ kind: 'window', offset: 0, width: 2.0, height: 1.6, bottomY: 1.1 }],
      west: [{ kind: 'window', offset: 0, width: 2.0, height: 1.6, bottomY: 1.1 }],
    },
  });

  // Flight 2 stairs along North interior wall (going East x+) up to Sniper Deck y = 17.0
  buildSteppedStairs(vctx, group, {
    site: 'clockTower-stairs-2',
    startX: tx - 1.8,
    startY: floor2Y,
    startZ: tz - 2.0,
    direction: 'x+',
    runLength: 4.2,
    riseHeight: deckY - floor2Y,
    width: 1.5,
    stepMat: woodMat,
    railMat: darkWoodMat,
    materialKind: 'wood',
  });

  // Third Floor Sniper & Launch Pad Deck at y = 17.0 (with North stairwell opening)
  buildFloorSlab(
    vctx,
    group,
    'clockTower-deck',
    tx - towerW * 0.5 - 0.3,
    tx + towerW * 0.5 + 0.3,
    deckY,
    0.34,
    tz - towerW * 0.5 - 0.3,
    tz + towerW * 0.5 + 0.3,
    trimStoneMat,
    'stone',
    {
      minX: tx - 2.2,
      maxX: tx + 2.6,
      minZ: tz - 2.9,
      maxZ: tz - 1.1,
    },
  );

  // Chest-high perimeter battlements on the y=17.0 Sniper Deck (gap on East-South for clean sightlines)
  const deckHalf = towerW * 0.5 + 0.15;
  const parapetDefs: Array<{ cx: number; cz: number; sx: number; sz: number }> = [
    { cx: tx, cz: tz - deckHalf, sx: towerW + 0.4, sz: 0.3 },
    { cx: tx, cz: tz + deckHalf, sx: towerW + 0.4, sz: 0.3 },
    { cx: tx - deckHalf, cz: tz, sx: 0.3, sz: towerW + 0.4 },
    { cx: tx + deckHalf, cz: tz, sx: 0.3, sz: towerW + 0.4 },
  ];
  for (const p of parapetDefs) {
    addStaticBox(vctx, group, {
      cx: p.cx,
      cy: deckY + 0.52,
      cz: p.cz,
      sx: p.sx,
      sy: 1.04,
      sz: p.sz,
      mat: trimStoneMat,
      idPrefix: 'clockTower-parapet',
      materialKind: 'stone',
    });
  }

  // 4 Tall Belfry Corner Pillars supporting the elevated Clock Housing above y=20.6
  const belfryTopY = deckY + 3.6; // 20.6
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addStaticBox(vctx, group, {
        cx: tx + sx * (towerW * 0.5 - 0.25),
        cy: deckY + 1.8,
        cz: tz + sz * (towerW * 0.5 - 0.25),
        sx: 0.58,
        sy: 3.6,
        sz: 0.58,
        mat: trimStoneMat,
        idPrefix: 'clockTower-belfry-col',
        materialKind: 'stone',
      });
    }
  }

  // Hanging Golden Village Bell inside the belfry
  const bellPivot = new THREE.Group();
  bellPivot.position.set(tx, belfryTopY - 0.2, tz);
  const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.92, 1.25, 14), goldMat);
  bellBody.position.y = -0.75;
  bellBody.castShadow = true;
  bellPivot.add(bellBody);
  const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), darkWoodMat);
  bellClapper.position.y = -1.35;
  bellPivot.add(bellClapper);
  group.add(bellPivot);

  // Upper Clock Housing (y = 20.6 .. 24.4) with 4 Clock Faces & Animated Hands
  const clockHousingH = 3.8;
  const clockCenterY = belfryTopY + clockHousingH * 0.5;
  addStaticBox(vctx, group, {
    cx: tx,
    cy: clockCenterY,
    cz: tz,
    sx: 5.6,
    sy: clockHousingH,
    sz: 5.6,
    mat: creamWallMat,
    idPrefix: 'clockTower-clockbox',
    materialKind: 'stone',
  });

  const clockFaceMat = getClockFaceMaterial();
  const handMat = getStylizedMaterial('w02-clock-hand', { color: 0x0f172a, roughness: 0.35 });
  const hourHands: THREE.Group[] = [];
  const minuteHands: THREE.Group[] = [];

  const faceConfigs: Array<{ x: number; z: number; rotY: number }> = [
    { x: tx + 2.86, z: tz, rotY: Math.PI * 0.5 },
    { x: tx - 2.86, z: tz, rotY: -Math.PI * 0.5 },
    { x: tx, z: tz + 2.86, rotY: 0 },
    { x: tx, z: tz - 2.86, rotY: Math.PI },
  ];

  for (const fc of faceConfigs) {
    const faceGroup = new THREE.Group();
    faceGroup.position.set(fc.x, clockCenterY, fc.z);
    faceGroup.rotation.y = fc.rotY;

    const dial = new THREE.Mesh(new THREE.CircleGeometry(1.45, 24), clockFaceMat);
    faceGroup.add(dial);

    const hourPivot = new THREE.Group();
    hourPivot.position.z = 0.04;
    const hourBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.05), handMat);
    hourBar.position.y = 0.32;
    hourPivot.add(hourBar);
    faceGroup.add(hourPivot);
    hourHands.push(hourPivot);

    const minPivot = new THREE.Group();
    minPivot.position.z = 0.08;
    const minBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.12, 0.05), handMat);
    minBar.position.y = 0.48;
    minPivot.add(minBar);
    faceGroup.add(minPivot);
    minuteHands.push(minPivot);

    group.add(faceGroup);
  }

  // Pyramid Spire Roof & Golden Finial
  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.4, 4.6, 4), blueRoofMat);
  spire.position.set(tx, belfryTopY + clockHousingH + 2.3, tz);
  spire.rotation.y = Math.PI * 0.25;
  spire.castShadow = true;
  group.add(spire);

  const spireFinial = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), goldMat);
  spireFinial.position.set(tx, belfryTopY + clockHousingH + 4.75, tz);
  group.add(spireFinial);

  // Animate Clock Tower hands and gentle bell sway
  vctx.animatables.push((elapsed: number) => {
    const minAngle = -elapsed * 0.35;
    const hourAngle = -elapsed * 0.04;
    for (let i = 0; i < minuteHands.length; i++) {
      minuteHands[i]!.rotation.z = minAngle;
      hourHands[i]!.rotation.z = hourAngle;
    }
    bellPivot.rotation.z = Math.sin(elapsed * 1.6) * 0.14;
  });
}
