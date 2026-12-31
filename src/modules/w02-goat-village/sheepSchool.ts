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
  getBrickMaterial,
  getChalkboardMaterial,
  getPlasterMaterial,
  getShingleMaterial,
  getSignMaterial,
  getWoodPlankMaterial,
  registerStaticAABB,
  type VillageBuildContext,
} from './villageBuilderUtils';

export const SCHOOL_BALCONY_Y = 12.4;
export const WAREHOUSE_LOFT_Y = 11.4;

/**
 * M3: 大肥羊学校 (2-Story Enterable Schoolhouse with Bell Gable, Classroom Desks, Chalkboard & Balcony)
 * + 羊村粮仓与风车谷仓 (Grain Barn, Cylindrical Silo, Upper Loft & Spinning Windmill).
 */
export function buildSchoolAndWarehouse(vctx: VillageBuildContext): void {
  buildSheepSchool(vctx);
  buildWarehouseAndWindmill(vctx);
}

function buildSheepSchool(vctx: VillageBuildContext): void {
  const school = GOAT_VILLAGE_SITES.school; // (-216, 8, -110)
  const groundY = school.y; // 8
  const f1Y = groundY + 0.2; // 8.2
  const f2Y = SCHOOL_BALCONY_Y; // 12.4
  const roofBaseY = f2Y + 3.8; // 16.2

  const group = createSiteGroup(vctx, 'school', school, '大肥羊学校');

  const wallMat = getPlasterMaterial('school-cream', '#fffbeb', '#fde68a', 0.74);
  const trimMat = getStylizedMaterial('w02-school-trim', { color: 0xfef3c7, roughness: 0.6 });
  const roofMat = getShingleMaterial('school-terracotta', '#dc2626', '#991b1b');
  const floorMat = getWoodPlankMaterial('school-floor', '#ca8a04', '#854d0e');
  const deskWoodMat = getWoodPlankMaterial('school-desk', '#d97706', '#92400e');
  const darkWoodMat = getStylizedMaterial('w02-school-darkwood', { color: 0x78350f, roughness: 0.78 });
  const goldMat = getStylizedMaterial('w02-school-bell-gold', {
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.7,
  });
  const chalkMat = getChalkboardMaterial('school-chalkboard', [
    '大肥羊学校 — 慢羊羊课堂',
    '1. 团结就是力量!',
    '2. 提防灰太狼平底锅',
  ]);
  const signMat = getSignMaterial('school-sign', '大肥羊学校', '#b91c1c', '#fef08a', '#facc15');
  const warmWinMat = createGlowingWindowMaterial(vctx, 'school-gable', 0xfef08a, 0xfbbf24, 0.45);

  const wX = 12.0; // x in [-222, -210]
  const dZ = 18.0; // z in [-119, -101]

  // -------------------------------------------------------------------------
  // 1. Ground Floor Classroom (y = 8.2 .. 12.4)
  // -------------------------------------------------------------------------
  buildEnterableRoom(vctx, group, {
    site: 'school-f1',
    cx: school.x,
    floorY: f1Y,
    cz: school.z,
    widthX: wX,
    depthZ: dZ,
    heightY: f2Y - f1Y,
    wallThickness: 0.38,
    wallMat,
    trimMat,
    floorMat,
    materialKind: 'wood',
    openings: {
      east: [
        { kind: 'door', offset: 0, width: 2.8, height: 3.0, id: 'w02-school-front-door' },
        { kind: 'window', offset: -5.2, width: 2.4, height: 1.8, bottomY: 1.05, shutterColor: 0xdc2626 },
        { kind: 'window', offset: 5.2, width: 2.4, height: 1.8, bottomY: 1.05, shutterColor: 0xdc2626 },
      ],
      west: [
        { kind: 'door', offset: 0, width: 2.2, height: 2.9, id: 'w02-school-back-door' },
        { kind: 'window', offset: -5.0, width: 2.4, height: 1.8, bottomY: 1.05, shutterColor: 0xdc2626 },
        { kind: 'window', offset: 5.0, width: 2.4, height: 1.8, bottomY: 1.05, shutterColor: 0xdc2626 },
      ],
      south: [
        { kind: 'door', offset: 2.2, width: 2.0, height: 2.8, id: 'w02-school-south-door' },
        { kind: 'window', offset: -2.6, width: 2.4, height: 1.8, bottomY: 1.05, shutterColor: 0xdc2626 },
      ],
      north: [
        { kind: 'window', offset: -3.2, width: 2.2, height: 1.7, bottomY: 1.1, shutterColor: 0xdc2626 },
        { kind: 'window', offset: 3.2, width: 2.2, height: 1.7, bottomY: 1.1, shutterColor: 0xdc2626 },
      ],
    },
  });

  // Grand Front Entrance Porch facing East (+X toward Central Plaza)
  const porchMinX = school.x + wX * 0.5;
  const porchMaxX = porchMinX + 2.8;
  buildFloorSlab(
    vctx,
    group,
    'school-porch-floor',
    porchMinX,
    porchMaxX,
    f1Y,
    0.24,
    school.z - 4.2,
    school.z + 4.2,
    trimMat,
    'stone',
  );
  // Porch columns supporting the 2F East Balcony!
  for (const pz of [school.z - 3.8, school.z - 1.9, school.z + 1.9, school.z + 3.8]) {
    addStaticBox(vctx, group, {
      cx: porchMaxX - 0.25,
      cy: (f1Y + f2Y) * 0.5,
      cz: pz,
      sx: 0.38,
      sy: f2Y - f1Y,
      sz: 0.38,
      mat: trimMat,
      idPrefix: 'school-porch-col',
      materialKind: 'wood',
    });
  }

  // "大肥羊学校" Signboard mounted on East balcony fascia
  const schoolSign = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.15, 4.6), signMat);
  schoolSign.position.set(porchMaxX + 0.08, f2Y + 0.45, school.z);
  group.add(schoolSign);

  // Classroom Teacher Podium & Green Chalkboard at North wall
  addStaticBox(vctx, group, {
    cx: school.x,
    cy: f1Y + 0.14,
    cz: school.z - dZ * 0.5 + 1.4,
    sx: 4.8,
    sy: 0.28,
    sz: 1.8,
    mat: darkWoodMat,
    idPrefix: 'school-podium',
    materialKind: 'wood',
  });
  const podiumLectern = new THREE.Group();
  podiumLectern.position.set(school.x, f1Y + 0.28, school.z - dZ * 0.5 + 1.75);
  const lecternMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 0.72), deskWoodMat);
  lecternMesh.position.y = 0.52;
  lecternMesh.castShadow = true;
  podiumLectern.add(lecternMesh);
  addDestructibleProp(vctx, {
    idPrefix: 'school-lectern',
    object: podiumLectern,
    parent: group,
    hp: 65,
    material: 'wood',
    label: '教室讲台',
    aabb: {
      minX: school.x - 0.55,
      maxX: school.x + 0.55,
      minY: f1Y + 0.28,
      maxY: f1Y + 1.35,
      minZ: school.z - dZ * 0.5 + 1.4,
      maxZ: school.z - dZ * 0.5 + 2.1,
    },
  });

  const chalkboard = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.95, 0.14), chalkMat);
  chalkboard.position.set(school.x, f1Y + 2.25, school.z - dZ * 0.5 + 0.46);
  group.add(chalkboard);

  // 3 Rows × 2 Columns of Destructible Wooden Classroom Desks & Chairs
  const deskXs = [school.x - 2.4, school.x + 2.4];
  const deskZs = [school.z - 4.6, school.z - 2.2, school.z + 2.6];
  for (let r = 0; r < deskZs.length; r++) {
    for (let c = 0; c < deskXs.length; c++) {
      const dx = deskXs[c]!;
      const dz = deskZs[r]!;
      const deskGroup = new THREE.Group();
      deskGroup.position.set(dx, f1Y, dz);

      const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.82), deskWoodMat);
      top.position.y = 0.78;
      top.castShadow = true;
      deskGroup.add(top);
      for (const lx of [-0.75, 0.75]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.66), darkWoodMat);
        leg.position.set(lx, 0.38, 0);
        deskGroup.add(leg);
      }
      // Attached wooden chair behind desk (+Z)
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.52), deskWoodMat);
      seat.position.set(0, 0.46, 0.62);
      deskGroup.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.08), darkWoodMat);
      back.position.set(0, 0.74, 0.84);
      deskGroup.add(back);

      addDestructibleProp(vctx, {
        idPrefix: 'school-desk',
        object: deskGroup,
        parent: group,
        hp: 55,
        material: 'wood',
        label: '大肥羊学校课桌',
        aabb: {
          minX: dx - 0.9,
          maxX: dx + 0.9,
          minY: f1Y,
          maxY: f1Y + 0.95,
          minZ: dz - 0.42,
          maxZ: dz + 0.9,
        },
      });
    }
  }

  // Interior Stepped Staircase in SW Corner climbing North (z-) from 1F (8.2) to 2F (12.4)
  buildSteppedStairs(vctx, group, {
    site: 'school-stairs-1f',
    startX: school.x - 4.4,
    startY: f1Y,
    startZ: school.z + 7.8,
    direction: 'z-',
    runLength: 4.8,
    riseHeight: f2Y - f1Y,
    width: 1.8,
    stepMat: deskWoodMat,
    railMat: darkWoodMat,
    materialKind: 'wood',
  });

  // -------------------------------------------------------------------------
  // 2. Second Floor Study Hall + East Balcony + Roof Sniper Overlook
  // -------------------------------------------------------------------------
  buildEnterableRoom(vctx, group, {
    site: 'school-f2',
    cx: school.x,
    floorY: f2Y,
    cz: school.z,
    widthX: wX,
    depthZ: dZ,
    heightY: roofBaseY - f2Y,
    wallThickness: 0.36,
    wallMat,
    trimMat,
    floorMat,
    materialKind: 'wood',
    floorHole: {
      minX: school.x - 5.5,
      maxX: school.x - 3.2,
      minZ: school.z + 2.6,
      maxZ: school.z + 8.2,
    },
    openings: {
      east: [
        { kind: 'door', offset: 0, width: 2.4, height: 2.8, id: 'w02-school-balcony-door' },
        { kind: 'window', offset: -5.2, width: 2.2, height: 1.6, bottomY: 1.0, shutterColor: 0xdc2626 },
        { kind: 'window', offset: 5.2, width: 2.2, height: 1.6, bottomY: 1.0, shutterColor: 0xdc2626 },
      ],
      west: [
        { kind: 'window', offset: -4.6, width: 2.2, height: 1.6, bottomY: 1.0, shutterColor: 0xdc2626 },
        { kind: 'window', offset: 0, width: 2.4, height: 1.6, bottomY: 1.0, shutterColor: 0xdc2626 },
        { kind: 'window', offset: 4.6, width: 2.2, height: 1.6, bottomY: 1.0, shutterColor: 0xdc2626 },
      ],
      north: [
        { kind: 'window', offset: 0, width: 2.8, height: 1.6, bottomY: 1.0, shutterColor: 0xdc2626 },
      ],
      south: [
        { kind: 'window', offset: 0, width: 2.8, height: 1.6, bottomY: 1.0, shutterColor: 0xdc2626 },
      ],
    },
  });

  // 2F East Balcony Deck overlooking Central Plaza
  buildFloorSlab(
    vctx,
    group,
    'school-balcony-floor',
    porchMinX,
    porchMaxX,
    f2Y,
    0.26,
    school.z - 4.4,
    school.z + 4.4,
    floorMat,
    'wood',
  );
  // Balcony safety railings
  addStaticBox(vctx, group, {
    cx: porchMaxX - 0.14,
    cy: f2Y + 0.52,
    cz: school.z,
    sx: 0.22,
    sy: 1.04,
    sz: 8.8,
    mat: trimMat,
    idPrefix: 'school-balcony-rail',
    materialKind: 'wood',
  });
  for (const bz of [school.z - 4.28, school.z + 4.28]) {
    addStaticBox(vctx, group, {
      cx: (porchMinX + porchMaxX) * 0.5,
      cy: f2Y + 0.52,
      cz: bz,
      sx: 2.8,
      sy: 1.04,
      sz: 0.22,
      mat: trimMat,
      idPrefix: 'school-balcony-side',
      materialKind: 'wood',
    });
  }

  // Destructible 2F Library Bookshelves
  for (const side of [-1, 1]) {
    const bx = school.x - 1.5;
    const bz = school.z + side * 6.8;
    const bookGroup = new THREE.Group();
    bookGroup.position.set(bx, f2Y, bz);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.2, 0.72), darkWoodMat);
    frame.position.y = 1.1;
    frame.castShadow = true;
    bookGroup.add(frame);
    addDestructibleProp(vctx, {
      idPrefix: 'school-bookshelf',
      object: bookGroup,
      parent: group,
      hp: 80,
      material: 'wood',
      label: '学校图书架',
      aabb: {
        minX: bx - 1.5,
        maxX: bx + 1.5,
        minY: f2Y,
        maxY: f2Y + 2.2,
        minZ: bz - 0.36,
        maxZ: bz + 0.36,
      },
    });
  }

  // Exterior South-Side Stairs from 2F Balcony up to School Rooftop Overlook!
  buildSteppedStairs(vctx, group, {
    site: 'school-roof-stairs',
    startX: porchMaxX + 0.9,
    startY: f2Y,
    startZ: school.z + 3.2,
    direction: 'z-',
    runLength: 5.0,
    riseHeight: roofBaseY - f2Y,
    width: 1.4,
    stepMat: deskWoodMat,
    railMat: darkWoodMat,
    materialKind: 'wood',
  });
  // Small bridge landing connecting 2F balcony to exterior roof stair base
  addStaticBox(vctx, group, {
    cx: porchMaxX + 0.9,
    cy: f2Y - 0.14,
    cz: school.z + 3.9,
    sx: 1.6,
    sy: 0.28,
    sz: 1.6,
    mat: floorMat,
    idPrefix: 'school-roof-stair-pad',
    materialKind: 'wood',
  });

  // -------------------------------------------------------------------------
  // 3. School Gable Roof & Iconic Bell Tower Cupola
  // -------------------------------------------------------------------------
  buildGableRoof(vctx, group, {
    site: 'school',
    cx: school.x,
    baseY: roofBaseY,
    cz: school.z,
    widthX: wX,
    depthZ: dZ,
    peakHeight: 3.4,
    ridgeAxis: 'z',
    roofMat,
    gableWallMat: wallMat,
    trimMat,
    overhang: 0.75,
  });

  // Warm attic gable window
  for (const gz of [school.z - dZ * 0.5 - 0.04, school.z + dZ * 0.5 + 0.04]) {
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), warmWinMat);
    win.position.set(school.x, roofBaseY + 1.45, gz);
    if (gz < school.z) win.rotation.y = Math.PI;
    group.add(win);
  }

  // Iconic School Bell Gable Cupola perched atop the roof center
  const cupolaBaseY = roofBaseY + 3.1;
  addStaticBox(vctx, group, {
    cx: school.x,
    cy: cupolaBaseY + 0.4,
    cz: school.z,
    sx: 2.8,
    sy: 0.8,
    sz: 2.8,
    mat: trimMat,
    collider: false,
  });
  for (const sx of [-1.05, 1.05]) {
    for (const sz of [-1.05, 1.05]) {
      addStaticBox(vctx, group, {
        cx: school.x + sx,
        cy: cupolaBaseY + 1.85,
        cz: school.z + sz,
        sx: 0.28,
        sy: 2.1,
        sz: 0.28,
        mat: trimMat,
        collider: false,
      });
    }
  }
  const cupolaRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.2, 4), roofMat);
  cupolaRoof.position.set(school.x, cupolaBaseY + 3.9, school.z);
  cupolaRoof.rotation.y = Math.PI * 0.25;
  cupolaRoof.castShadow = true;
  group.add(cupolaRoof);

  // Swinging Golden School Bell
  const schoolBellPivot = new THREE.Group();
  schoolBellPivot.position.set(school.x, cupolaBaseY + 2.75, school.z);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.65, 0.9, 12), goldMat);
  bell.position.y = -0.55;
  schoolBellPivot.add(bell);
  group.add(schoolBellPivot);

  vctx.animatables.push((elapsed: number) => {
    schoolBellPivot.rotation.x = Math.sin(elapsed * 2.1 + 0.7) * 0.16;
  });
}

function buildWarehouseAndWindmill(vctx: VillageBuildContext): void {
  const site = GOAT_VILLAGE_SITES.warehouse; // (-218, 8, -78)
  const groundY = site.y; // 8
  const floorY = groundY + 0.2; // 8.2
  const barnCx = -216.5;
  const barnCz = -78.0;
  const barnW = 11.0; // x in [-222.0, -211.0]
  const barnD = 8.4; // z in [-82.2, -73.8]
  const barnH = 5.4;

  const group = createSiteGroup(vctx, 'warehouse', site, '羊村粮仓与风车谷仓');

  const barnWallMat = getWoodPlankMaterial('barn-red', '#b91c1c', '#7f1d1d');
  const trimMat = getStylizedMaterial('w02-barn-trim', { color: 0xfef3c7, roughness: 0.65 });
  const roofMat = getShingleMaterial('barn-roof', '#78350f', '#451a03');
  const woodFloorMat = getWoodPlankMaterial('barn-floor', '#a16207', '#713f12');
  const hayMat = getStylizedMaterial('w02-hay-bale', { color: 0xeab308, roughness: 0.92 });
  const crateMat = getWoodPlankMaterial('barn-crate', '#d97706', '#92400e');
  const siloMat = getStylizedMaterial('w02-silo-steel', {
    color: 0xcbd5e1,
    roughness: 0.38,
    metalness: 0.55,
  });
  const siloCapMat = getStylizedMaterial('w02-silo-cap', {
    color: 0x0284c7,
    roughness: 0.42,
    metalness: 0.3,
  });
  const windmillWallMat = getPlasterMaterial('windmill-body', '#fef3c7', '#fde68a', 0.72);
  const sailMat = getStylizedMaterial('w02-windmill-sail', {
    color: 0xfffbeb,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const timberMat = getStylizedMaterial('w02-windmill-timber', { color: 0x78350f, roughness: 0.8 });
  const brickBaseMat = getBrickMaterial('windmill-base', '#9a3412', '#d6d3d1');

  // -------------------------------------------------------------------------
  // 1. Enterable Grain Barn with Wide Double Doors & Upper Loft Catwalk
  // -------------------------------------------------------------------------
  buildEnterableRoom(vctx, group, {
    site: 'warehouse-barn',
    cx: barnCx,
    floorY,
    cz: barnCz,
    widthX: barnW,
    depthZ: barnD,
    heightY: barnH,
    wallThickness: 0.36,
    wallMat: barnWallMat,
    trimMat,
    floorMat: woodFloorMat,
    materialKind: 'wood',
    openings: {
      east: [{ kind: 'door', offset: 0, width: 3.0, height: 3.2, id: 'w02-warehouse-east-door' }],
      north: [{ kind: 'door', offset: 2.1, width: 2.8, height: 3.2, id: 'w02-warehouse-north-door' }],
      west: [
        { kind: 'window', offset: -2.0, width: 1.8, height: 1.5, bottomY: 1.2 },
        { kind: 'window', offset: 2.0, width: 1.8, height: 1.5, bottomY: 1.2 },
      ],
      south: [
        { kind: 'window', offset: -2.2, width: 2.0, height: 1.5, bottomY: 1.2 },
        { kind: 'window', offset: 2.2, width: 2.0, height: 1.5, bottomY: 1.2 },
      ],
    },
  });

  // Upper Loft Catwalk along West half of the barn (y = 11.4), clear of North-East double door
  buildFloorSlab(
    vctx,
    group,
    'warehouse-loft',
    barnCx - barnW * 0.5 + 0.36,
    barnCx - 1.1,
    WAREHOUSE_LOFT_Y,
    0.26,
    barnCz - barnD * 0.5 + 0.36,
    barnCz + barnD * 0.5 - 0.36,
    woodFloorMat,
    'wood',
  );
  // Loft guard rail (with stair opening on South side)
  addStaticBox(vctx, group, {
    cx: barnCx - 1.22,
    cy: WAREHOUSE_LOFT_Y + 0.5,
    cz: barnCz - 1.1,
    sx: 0.18,
    sy: 1.0,
    sz: 5.0,
    mat: trimMat,
    idPrefix: 'warehouse-loft-rail',
    materialKind: 'wood',
  });

  // Climbable wooden stairs along South interior wall going West (x-) up to Loft y = 11.4
  buildSteppedStairs(vctx, group, {
    site: 'warehouse-loft-stairs',
    startX: barnCx + 2.9,
    startY: floorY,
    startZ: barnCz + 2.6,
    direction: 'x-',
    runLength: 4.0,
    riseHeight: WAREHOUSE_LOFT_Y - floorY,
    width: 1.6,
    stepMat: woodFloorMat,
    railMat: timberMat,
    materialKind: 'wood',
  });

  // Barn Gable Roof
  buildGableRoof(vctx, group, {
    site: 'warehouse',
    cx: barnCx,
    baseY: floorY + barnH,
    cz: barnCz,
    widthX: barnW,
    depthZ: barnD,
    peakHeight: 3.1,
    ridgeAxis: 'x',
    roofMat,
    gableWallMat: barnWallMat,
    trimMat,
    overhang: 0.7,
  });

  // Interior Destructible Hay Bales & Supply Crates for Tactical Cover
  const hayPositions: Array<[number, number, number]> = [
    [barnCx - 3.6, floorY, barnCz - 2.4],
    [barnCx - 3.6, floorY, barnCz + 0.4],
    [barnCx - 3.4, floorY + 0.95, barnCz - 1.8],
    [barnCx + 3.2, floorY, barnCz - 2.6],
  ];
  for (const [hx, hy, hz] of hayPositions) {
    const bale = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.92, 1.05), hayMat);
    bale.position.set(hx, hy + 0.46, hz);
    bale.castShadow = true;
    bale.receiveShadow = true;
    addDestructibleProp(vctx, {
      idPrefix: 'warehouse-hay',
      object: bale,
      parent: group,
      hp: 65,
      material: 'wood',
      label: '粮仓干草垛',
      aabb: {
        minX: hx - 0.72,
        maxX: hx + 0.72,
        minY: hy,
        maxY: hy + 0.92,
        minZ: hz - 0.52,
        maxZ: hz + 0.52,
      },
    });
  }

  for (const [cx, cy, cz] of [
    [barnCx - 3.4, WAREHOUSE_LOFT_Y, barnCz - 2.2],
    [barnCx + 2.4, floorY, barnCz + 0.8],
  ] as Array<[number, number, number]>) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), crateMat);
    crate.position.set(cx, cy + 0.6, cz);
    crate.castShadow = true;
    addDestructibleProp(vctx, {
      idPrefix: 'warehouse-crate',
      object: crate,
      parent: group,
      hp: 85,
      material: 'wood',
      label: '羊村物资木箱',
      aabb: {
        minX: cx - 0.6,
        maxX: cx + 0.6,
        minY: cy,
        maxY: cy + 1.2,
        minZ: cz - 0.6,
        maxZ: cz + 0.6,
      },
    });
  }

  // -------------------------------------------------------------------------
  // 2. Cylindrical Grain Silo adjacent to Barn at (-210.4, 8, -84.2)
  // -------------------------------------------------------------------------
  const siloX = -210.4;
  const siloZ = -84.2;
  const siloR = 2.3;
  const siloH = 9.2;

  const siloCyl = new THREE.Mesh(new THREE.CylinderGeometry(siloR, siloR, siloH, 16), siloMat);
  siloCyl.position.set(siloX, groundY + siloH * 0.5, siloZ);
  siloCyl.castShadow = true;
  siloCyl.receiveShadow = true;
  group.add(siloCyl);

  // Horizontal metal rib bands
  for (const bandY of [groundY + 2.4, groundY + 5.2, groundY + 7.8]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(siloR + 0.04, 0.08, 6, 18), timberMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.set(siloX, bandY, siloZ);
    group.add(band);
  }
  const siloRoof = new THREE.Mesh(new THREE.ConeGeometry(siloR + 0.25, 2.3, 16), siloCapMat);
  siloRoof.position.set(siloX, groundY + siloH + 1.15, siloZ);
  siloRoof.castShadow = true;
  group.add(siloRoof);

  registerStaticAABB(
    vctx,
    'warehouse-silo',
    {
      minX: siloX - siloR,
      maxX: siloX + siloR,
      minY: groundY,
      maxY: groundY + siloH + 1.2,
      minZ: siloZ - siloR,
      maxZ: siloZ + siloR,
    },
    'metal',
  );

  // -------------------------------------------------------------------------
  // 3. Spinning 羊村大风车 (Village Windmill Tower) at (-207.6, 8, -73.4)
  // -------------------------------------------------------------------------
  const wmX = -207.6;
  const wmZ = -73.4;
  const wmH = 11.4;

  // Stone base collar
  const wmBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.95, 2.4, 10), brickBaseMat);
  wmBase.position.set(wmX, groundY + 1.2, wmZ);
  wmBase.castShadow = true;
  group.add(wmBase);

  // Tapered main windmill tower shaft
  const wmShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.55, wmH - 2.2, 10), windmillWallMat);
  wmShaft.position.set(wmX, groundY + 2.2 + (wmH - 2.2) * 0.5, wmZ);
  wmShaft.castShadow = true;
  wmShaft.receiveShadow = true;
  group.add(wmShaft);

  // Rounded red windmill cap
  const wmCap = new THREE.Mesh(new THREE.ConeGeometry(2.25, 2.6, 10), roofMat);
  wmCap.position.set(wmX, groundY + wmH + 1.2, wmZ);
  wmCap.castShadow = true;
  group.add(wmCap);

  registerStaticAABB(
    vctx,
    'warehouse-windmill',
    {
      minX: wmX - 2.5,
      maxX: wmX + 2.5,
      minY: groundY,
      maxY: groundY + wmH,
      minZ: wmZ - 2.5,
      maxZ: wmZ + 2.5,
    },
    'stone',
  );

  // 4-Blade Spinning Windmill Sail Rotor facing East (+X toward Central Plaza)
  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(wmX + 1.95, groundY + wmH - 0.6, wmZ);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.9, 10), timberMat);
  hub.rotation.z = Math.PI * 0.5;
  rotorPivot.add(hub);

  const bladeLen = 5.4;
  for (let i = 0; i < 4; i++) {
    const bladeGroup = new THREE.Group();
    bladeGroup.rotation.x = (i / 4) * Math.PI * 2;

    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.16, bladeLen, 0.16), timberMat);
    spar.position.set(0.32, bladeLen * 0.5, 0);
    spar.castShadow = true;
    bladeGroup.add(spar);

    const canvas = new THREE.Mesh(new THREE.BoxGeometry(0.06, bladeLen - 1.1, 1.15), sailMat);
    canvas.position.set(0.35, bladeLen * 0.56, 0.58);
    canvas.rotation.y = 0.14;
    canvas.castShadow = true;
    bladeGroup.add(canvas);

    rotorPivot.add(bladeGroup);
  }
  group.add(rotorPivot);

  // Animate continuous smooth windmill rotation
  vctx.animatables.push((elapsed: number) => {
    rotorPivot.rotation.x = elapsed * 0.72;
  });
}
