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
  getPlasterMaterial,
  getShingleMaterial,
  getWoodPlankMaterial,
  type VillageBuildContext,
} from './villageBuilderUtils';

/**
 * M4: All 5 Iconic Enterable Sheep Cottages:
 * - 喜羊羊小屋 (weslieHouse)
 * - 美羊羊小屋 (tibbieHouse)
 * - 懒羊羊小屋 (paddiHouse)
 * - 沸羊羊小屋 (sparkyHouse)
 * - 暖羊羊小屋 (jonieHouse)
 * Every cottage has >= 2 enterable doorways, windows, distinct silhouette,
 * signature exterior props, warm glowing attic windows, and furnished interior!
 */
export function buildAllSheepHouses(vctx: VillageBuildContext): void {
  buildWeslieHouse(vctx);
  buildTibbieHouse(vctx);
  buildPaddiHouse(vctx);
  buildSparkyHouse(vctx);
  buildJonieHouse(vctx);
}

// ---------------------------------------------------------------------------
// 1. 喜羊羊小屋 (Weslie's Sky-Blue Wind-Bell Cottage) — (-146, 8, -72)
// ---------------------------------------------------------------------------
function buildWeslieHouse(vctx: VillageBuildContext): void {
  const site = GOAT_VILLAGE_SITES.weslieHouse;
  const floorY = site.y + 0.2;
  const h = 3.8;
  const wX = 9.6;
  const dZ = 8.2;

  const group = createSiteGroup(vctx, 'weslieHouse', site, '喜羊羊小屋');

  const wallMat = getPlasterMaterial('weslie-white', '#f8fafc', '#e0f2fe', 0.72);
  const trimMat = getStylizedMaterial('w02-weslie-trim', { color: 0x38bdf8, roughness: 0.45 });
  const roofMat = getShingleMaterial('weslie-sky', '#0284c7', '#0369a1');
  const floorMat = getWoodPlankMaterial('weslie-floor', '#d97706', '#92400e');
  const goldMat = getStylizedMaterial('w02-weslie-bell', {
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.7,
  });
  const warmWinMat = createGlowingWindowMaterial(vctx, 'weslie', 0xfef9c3, 0xfde047, 0.5);

  buildEnterableRoom(vctx, group, {
    site: 'weslie',
    cx: site.x,
    floorY,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    heightY: h,
    wallMat,
    trimMat,
    floorMat,
    materialKind: 'wood',
    openings: {
      north: [
        { kind: 'door', offset: 0, width: 2.0, height: 2.75, id: 'w02-weslie-front-door' },
        { kind: 'window', offset: -2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
        { kind: 'window', offset: 2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
      west: [
        { kind: 'door', offset: 0.4, width: 1.9, height: 2.7, id: 'w02-weslie-side-door' },
        { kind: 'window', offset: -2.2, width: 1.5, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
      south: [
        { kind: 'window', offset: -2.2, width: 1.8, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
        { kind: 'window', offset: 2.2, width: 1.8, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
      east: [
        { kind: 'window', offset: 0, width: 1.8, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
    },
  });

  buildGableRoof(vctx, group, {
    site: 'weslie',
    cx: site.x,
    baseY: floorY + h,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    peakHeight: 2.7,
    ridgeAxis: 'x',
    roofMat,
    gableWallMat: wallMat,
    trimMat,
    addChimney: true,
  });

  // Glowing attic circular window
  const gableGlow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), warmWinMat);
  gableGlow.rotation.y = Math.PI * 0.5;
  gableGlow.position.set(site.x + wX * 0.5 + 0.04, floorY + h + 1.1, site.z);
  group.add(gableGlow);

  // Signature Front Wind-Bell Porch (North side facing Central Plaza)
  const porchZ = site.z - dZ * 0.5 - 1.1;
  buildFloorSlab(
    vctx,
    group,
    'weslie-porch',
    site.x - 2.6,
    site.x + 2.6,
    floorY,
    0.22,
    porchZ - 1.1,
    site.z - dZ * 0.5,
    floorMat,
    'wood',
  );
  addStaticBox(vctx, group, {
    cx: site.x,
    cy: floorY + 3.1,
    cz: porchZ,
    sx: 5.2,
    sy: 0.22,
    sz: 2.2,
    mat: roofMat,
    collider: false,
  });
  for (const px of [site.x - 2.3, site.x + 2.3]) {
    addStaticBox(vctx, group, {
      cx: px,
      cy: floorY + 1.5,
      cz: porchZ - 0.9,
      sx: 0.22,
      sy: 3.0,
      sz: 0.22,
      mat: trimMat,
      collider: false,
    });
  }

  // Animated Hanging Golden Wind-Bell Chime on Porch
  const chimePivot = new THREE.Group();
  chimePivot.position.set(site.x + 1.6, floorY + 2.95, porchZ - 0.75);
  const chimeBell = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), goldMat);
  chimeBell.position.y = -0.45;
  chimePivot.add(chimeBell);
  const chimeRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.04), trimMat);
  chimeRibbon.position.y = -0.82;
  chimePivot.add(chimeRibbon);
  group.add(chimePivot);

  vctx.animatables.push((elapsed: number) => {
    chimePivot.rotation.z = Math.sin(elapsed * 2.6) * 0.22;
  });

  // Side Lookout Balcony & Exterior Stairs on East Wall
  const balcX = site.x + wX * 0.5 + 1.15;
  buildFloorSlab(
    vctx,
    group,
    'weslie-balcony',
    site.x + wX * 0.5,
    balcX + 1.15,
    floorY + h,
    0.24,
    site.z - 2.6,
    site.z + 2.6,
    floorMat,
    'wood',
  );
  buildSteppedStairs(vctx, group, {
    site: 'weslie-balc-stairs',
    startX: balcX + 0.1,
    startY: site.y,
    startZ: site.z + 6.0,
    direction: 'z-',
    runLength: 3.6,
    riseHeight: h + 0.2,
    width: 1.4,
    stepMat: floorMat,
    railMat: trimMat,
    materialKind: 'wood',
  });

  // Interior Furnishings: Sky-Blue Bed & Speed-Boots Trophy Shelf (destructible)
  addCottageBed(vctx, group, 'weslie-bed', site.x + 2.6, floorY, site.z + 2.2, 0x38bdf8, floorMat);
  const shelf = new THREE.Group();
  shelf.position.set(site.x - 2.8, floorY, site.z + 2.6);
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.9, 0.65), floorMat);
  rack.position.y = 0.95;
  shelf.add(rack);
  const trophy = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.48, 8), goldMat);
  trophy.position.set(0, 2.15, 0);
  shelf.add(trophy);
  addDestructibleProp(vctx, {
    idPrefix: 'weslie-trophy-shelf',
    object: shelf,
    parent: group,
    hp: 70,
    material: 'wood',
    label: '喜羊羊奖杯架',
    aabb: {
      minX: site.x - 3.7,
      maxX: site.x - 1.9,
      minY: floorY,
      maxY: floorY + 2.3,
      minZ: site.z + 2.2,
      maxZ: site.z + 3.0,
    },
  });
}

// ---------------------------------------------------------------------------
// 2. 美羊羊小屋 (Tibbie's Pink Petal-Trim Cottage) — (-186, 8, -70)
// ---------------------------------------------------------------------------
function buildTibbieHouse(vctx: VillageBuildContext): void {
  const site = GOAT_VILLAGE_SITES.tibbieHouse;
  const floorY = site.y + 0.2;
  const h = 3.7;
  const wX = 9.4;
  const dZ = 8.2;

  const group = createSiteGroup(vctx, 'tibbieHouse', site, '美羊羊小屋');

  const wallMat = getPlasterMaterial('tibbie-blush', '#fff1f2', '#fce7f3', 0.72);
  const trimMat = getStylizedMaterial('w02-tibbie-trim', { color: 0xf472b6, roughness: 0.45 });
  const roofMat = getShingleMaterial('tibbie-pink', '#ec4899', '#be185d');
  const floorMat = getWoodPlankMaterial('tibbie-floor', '#f5d0fe', '#d8b4fe');
  const flowerBoxMat = getStylizedMaterial('w02-tibbie-leaf', { color: 0x22c55e, roughness: 0.8 });
  const blossomMat = getStylizedMaterial('w02-tibbie-blossom', { color: 0xfb7185, roughness: 0.45 });
  const mirrorMat = getStylizedMaterial('w02-tibbie-mirror', {
    color: 0xe0f2fe,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.85,
  });
  const warmWinMat = createGlowingWindowMaterial(vctx, 'tibbie', 0xfce7f3, 0xf472b6, 0.45);

  buildEnterableRoom(vctx, group, {
    site: 'tibbie',
    cx: site.x,
    floorY,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    heightY: h,
    wallMat,
    trimMat,
    floorMat,
    materialKind: 'wood',
    openings: {
      north: [
        { kind: 'door', offset: 0, width: 2.0, height: 2.75, id: 'w02-tibbie-front-door' },
        { kind: 'window', offset: -2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0xf472b6 },
        { kind: 'window', offset: 2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0xf472b6 },
      ],
      east: [
        { kind: 'door', offset: 0, width: 1.9, height: 2.7, id: 'w02-tibbie-east-door' },
        { kind: 'window', offset: -2.3, width: 1.5, height: 1.3, bottomY: 1.05, shutterColor: 0xf472b6 },
      ],
      south: [
        { kind: 'window', offset: -2.1, width: 1.8, height: 1.3, bottomY: 1.05, shutterColor: 0xf472b6 },
        { kind: 'window', offset: 2.1, width: 1.8, height: 1.3, bottomY: 1.05, shutterColor: 0xf472b6 },
      ],
      west: [
        { kind: 'window', offset: 0, width: 1.8, height: 1.35, bottomY: 1.05, shutterColor: 0xf472b6 },
      ],
    },
  });

  buildGableRoof(vctx, group, {
    site: 'tibbie',
    cx: site.x,
    baseY: floorY + h,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    peakHeight: 2.8,
    ridgeAxis: 'x',
    roofMat,
    gableWallMat: wallMat,
    trimMat,
    addChimney: true,
  });

  // Glowing pink gable medallion window
  const gableGlow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), warmWinMat);
  gableGlow.rotation.y = -Math.PI * 0.5;
  gableGlow.position.set(site.x - wX * 0.5 - 0.04, floorY + h + 1.15, site.z);
  group.add(gableGlow);

  // Blooming Window Flower Boxes under North facade windows
  for (const fx of [site.x - 2.8, site.x + 2.8]) {
    addStaticBox(vctx, group, {
      cx: fx,
      cy: floorY + 0.88,
      cz: site.z - dZ * 0.5 - 0.25,
      sx: 1.75,
      sy: 0.34,
      sz: 0.42,
      mat: trimMat,
      collider: false,
    });
    for (let f = -1; f <= 1; f++) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 7), blossomMat);
      bloom.position.set(fx + f * 0.48, floorY + 1.18, site.z - dZ * 0.5 - 0.25);
      group.add(bloom);
    }
  }

  // Iconic Pink Flower Garden Archway in front of North Door (z = -76.5)
  const archZ = site.z - dZ * 0.5 - 2.4;
  for (const ax of [site.x - 1.55, site.x + 1.55]) {
    addStaticBox(vctx, group, {
      cx: ax,
      cy: site.y + 1.5,
      cz: archZ,
      sx: 0.24,
      sy: 3.0,
      sz: 0.24,
      mat: trimMat,
      collider: false,
    });
  }
  const flowerArch = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.2, 8, 18, Math.PI), flowerBoxMat);
  flowerArch.position.set(site.x, site.y + 2.9, archZ);
  group.add(flowerArch);
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * Math.PI;
    const rose = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), blossomMat);
    rose.position.set(site.x + Math.cos(a) * 1.55, site.y + 2.9 + Math.sin(a) * 1.55, archZ);
    group.add(rose);
  }

  // Interior Furnishings: Pink Bed & Vanity Mirror Table (destructible)
  addCottageBed(vctx, group, 'tibbie-bed', site.x - 2.6, floorY, site.z + 2.2, 0xf472b6, trimMat);
  const vanity = new THREE.Group();
  vanity.position.set(site.x + 2.4, floorY, site.z + 2.6);
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 0.72), wallMat);
  table.position.y = 0.42;
  vanity.add(table);
  const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 14), mirrorMat);
  mirror.rotation.x = Math.PI * 0.5;
  mirror.position.set(0, 1.48, 0.25);
  vanity.add(mirror);
  addDestructibleProp(vctx, {
    idPrefix: 'tibbie-vanity',
    object: vanity,
    parent: group,
    hp: 65,
    material: 'wood',
    label: '美羊羊梳妆台',
    aabb: {
      minX: site.x + 1.5,
      maxX: site.x + 3.3,
      minY: floorY,
      maxY: floorY + 2.0,
      minZ: site.z + 2.2,
      maxZ: site.z + 3.0,
    },
  });
}

// ---------------------------------------------------------------------------
// 3. 懒羊羊小屋 (Paddi's Cream-Yellow Ice-Cream Roof Cottage) — (-206, 8, -146)
// ---------------------------------------------------------------------------
function buildPaddiHouse(vctx: VillageBuildContext): void {
  const site = GOAT_VILLAGE_SITES.paddiHouse;
  const floorY = site.y + 0.2;
  const h = 3.7;
  const wX = 9.4;
  const dZ = 8.2;

  const group = createSiteGroup(vctx, 'paddiHouse', site, '懒羊羊小屋');

  const wallMat = getPlasterMaterial('paddi-cream', '#fefce8', '#fef08a', 0.76);
  const trimMat = getStylizedMaterial('w02-paddi-trim', { color: 0xf59e0b, roughness: 0.5 });
  const roofMat = getShingleMaterial('paddi-gold', '#eab308', '#ca8a04');
  const floorMat = getWoodPlankMaterial('paddi-floor', '#d97706', '#92400e');
  const creamSwirlMat = getStylizedMaterial('w02-paddi-swirl', { color: 0xfffbeb, roughness: 0.35 });
  const strawberryMat = getStylizedMaterial('w02-paddi-berry', { color: 0xf472b6, roughness: 0.35 });
  const cherryMat = getStylizedMaterial('w02-paddi-cherry', {
    color: 0xe11d48,
    emissive: 0xbe123c,
    emissiveIntensity: 0.25,
    roughness: 0.22,
  });
  const warmWinMat = createGlowingWindowMaterial(vctx, 'paddi', 0xfef08a, 0xfacc15, 0.52);

  buildEnterableRoom(vctx, group, {
    site: 'paddi',
    cx: site.x,
    floorY,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    heightY: h,
    wallMat,
    trimMat,
    floorMat,
    materialKind: 'wood',
    openings: {
      south: [
        { kind: 'door', offset: 0, width: 2.0, height: 2.75, id: 'w02-paddi-front-door' },
        { kind: 'window', offset: -2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0xf59e0b },
        { kind: 'window', offset: 2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0xf59e0b },
      ],
      east: [
        { kind: 'door', offset: 0, width: 1.9, height: 2.7, id: 'w02-paddi-east-door' },
        { kind: 'window', offset: 2.2, width: 1.5, height: 1.3, bottomY: 1.05, shutterColor: 0xf59e0b },
      ],
      north: [
        { kind: 'window', offset: -2.0, width: 1.7, height: 1.3, bottomY: 1.05, shutterColor: 0xf59e0b },
        { kind: 'window', offset: 2.0, width: 1.7, height: 1.3, bottomY: 1.05, shutterColor: 0xf59e0b },
      ],
      west: [
        { kind: 'window', offset: 0, width: 1.8, height: 1.35, bottomY: 1.05, shutterColor: 0xf59e0b },
      ],
    },
  });

  buildGableRoof(vctx, group, {
    site: 'paddi',
    cx: site.x,
    baseY: floorY + h,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    peakHeight: 2.5,
    ridgeAxis: 'x',
    roofMat,
    gableWallMat: wallMat,
    trimMat,
  });

  // Glowing warm gable window
  const gableGlow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), warmWinMat);
  gableGlow.rotation.y = Math.PI * 0.5;
  gableGlow.position.set(site.x + wX * 0.5 + 0.04, floorY + h + 1.05, site.z);
  group.add(gableGlow);

  // Iconic Giant Swirled Ice-Cream / Cupcake Roof Topper (Signature 懒羊羊 Landmark!)
  const topperBaseY = floorY + h + 2.35;
  const cakeCup = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.45, 0.9, 14), trimMat);
  cakeCup.position.set(site.x, topperBaseY + 0.45, site.z);
  cakeCup.castShadow = true;
  group.add(cakeCup);
  const swirl1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.52, 10, 18), creamSwirlMat);
  swirl1.rotation.x = Math.PI * 0.5;
  swirl1.position.set(site.x, topperBaseY + 1.05, site.z);
  group.add(swirl1);
  const swirl2 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.45, 10, 16), strawberryMat);
  swirl2.rotation.x = Math.PI * 0.5;
  swirl2.position.set(site.x, topperBaseY + 1.72, site.z);
  group.add(swirl2);
  const swirlTip = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.05, 12), creamSwirlMat);
  swirlTip.position.set(site.x, topperBaseY + 2.45, site.z);
  group.add(swirlTip);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), cherryMat);
  cherry.position.set(site.x + 0.2, topperBaseY + 3.05, site.z);
  group.add(cherry);

  // Outdoor Lazy Hammock on South-West Lawn
  const hamX = site.x - 3.6;
  const hamZ = site.z + dZ * 0.5 + 2.5;
  for (const px of [hamX - 1.5, hamX + 1.5]) {
    addStaticBox(vctx, group, {
      cx: px,
      cy: site.y + 0.95,
      cz: hamZ,
      sx: 0.22,
      sy: 1.9,
      sz: 0.22,
      mat: floorMat,
      collider: false,
    });
  }
  const hammockCloth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 2.75, 10, 1, true, 0, Math.PI),
    strawberryMat,
  );
  hammockCloth.rotation.z = Math.PI * 0.5;
  hammockCloth.rotation.x = Math.PI;
  hammockCloth.position.set(hamX, site.y + 1.1, hamZ);
  group.add(hammockCloth);

  // Interior Furnishings: Cozy Yellow Nap Bed & Giant Snack Pile Counter (destructible)
  addCottageBed(vctx, group, 'paddi-bed', site.x - 2.6, floorY, site.z - 2.2, 0xfacc15, floorMat);
  const snackCounter = new THREE.Group();
  snackCounter.position.set(site.x + 2.4, floorY, site.z - 2.4);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.05), floorMat);
  counter.position.y = 0.45;
  snackCounter.add(counter);
  const cake1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.36, 12), creamSwirlMat);
  cake1.position.set(-0.45, 1.08, 0);
  snackCounter.add(cake1);
  const cake2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.52), strawberryMat);
  cake2.position.set(0.45, 1.1, 0);
  snackCounter.add(cake2);
  addDestructibleProp(vctx, {
    idPrefix: 'paddi-snacks',
    object: snackCounter,
    parent: group,
    hp: 70,
    material: 'wood',
    label: '懒羊羊零食台',
    aabb: {
      minX: site.x + 1.3,
      maxX: site.x + 3.5,
      minY: floorY,
      maxY: floorY + 1.4,
      minZ: site.z - 2.95,
      maxZ: site.z - 1.85,
    },
  });
}

// ---------------------------------------------------------------------------
// 4. 沸羊羊小屋 (Sparky's Orange-Brick Gym Cottage & Basketball Court) — (-136, 8, -146)
// ---------------------------------------------------------------------------
function buildSparkyHouse(vctx: VillageBuildContext): void {
  const site = GOAT_VILLAGE_SITES.sparkyHouse;
  const floorY = site.y + 0.2;
  const h = 3.8;
  const wX = 9.6;
  const dZ = 8.2;

  const group = createSiteGroup(vctx, 'sparkyHouse', site, '沸羊羊小屋');

  const wallMat = getBrickMaterial('sparky-orange', '#ea580c', '#fed7aa');
  const trimMat = getStylizedMaterial('w02-sparky-trim', { color: 0x38bdf8, roughness: 0.45 });
  const roofMat = getShingleMaterial('sparky-roof', '#c2410c', '#7c2d12');
  const floorMat = getWoodPlankMaterial('sparky-floor', '#b45309', '#78350f');
  const ironMat = getStylizedMaterial('w02-sparky-iron', {
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.75,
  });
  const bagMat = getStylizedMaterial('w02-sparky-bag', { color: 0xdc2626, roughness: 0.52 });
  const courtMat = getStylizedMaterial('w02-sparky-court', { color: 0xfdba74, roughness: 0.85 });
  const whiteMat = getStylizedMaterial('w02-sparky-white', { color: 0xffffff, roughness: 0.45 });
  const warmWinMat = createGlowingWindowMaterial(vctx, 'sparky', 0xffedd5, 0xfb923c, 0.48);

  buildEnterableRoom(vctx, group, {
    site: 'sparky',
    cx: site.x,
    floorY,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    heightY: h,
    wallMat,
    trimMat,
    floorMat,
    materialKind: 'stone',
    openings: {
      south: [
        { kind: 'door', offset: 0, width: 2.1, height: 2.8, id: 'w02-sparky-front-door' },
        { kind: 'window', offset: -2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
        { kind: 'window', offset: 2.8, width: 1.6, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
      west: [
        { kind: 'door', offset: 0, width: 1.9, height: 2.75, id: 'w02-sparky-west-door' },
        { kind: 'window', offset: -2.3, width: 1.5, height: 1.3, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
      north: [
        { kind: 'window', offset: -2.1, width: 1.8, height: 1.3, bottomY: 1.05, shutterColor: 0x0284c7 },
        { kind: 'window', offset: 2.1, width: 1.8, height: 1.3, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
      east: [
        { kind: 'window', offset: 0, width: 1.8, height: 1.35, bottomY: 1.05, shutterColor: 0x0284c7 },
      ],
    },
  });

  buildGableRoof(vctx, group, {
    site: 'sparky',
    cx: site.x,
    baseY: floorY + h,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    peakHeight: 2.6,
    ridgeAxis: 'x',
    roofMat,
    gableWallMat: wallMat,
    trimMat,
  });

  const gableGlow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), warmWinMat);
  gableGlow.rotation.y = -Math.PI * 0.5;
  gableGlow.position.set(site.x - wX * 0.5 - 0.04, floorY + h + 1.05, site.z);
  group.add(gableGlow);

  // Outdoor Mini Basketball Court & Hoop on South Yard (z = -138.2)
  const courtCz = site.z + dZ * 0.5 + 4.4;
  const courtSlab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 6.2), courtMat);
  courtSlab.position.set(site.x, site.y + 0.06, courtCz);
  courtSlab.receiveShadow = true;
  group.add(courtSlab);

  const hoopX = site.x + 2.8;
  const hoopZ = courtCz;
  addStaticBox(vctx, group, {
    cx: hoopX,
    cy: site.y + 2.05,
    cz: hoopZ,
    sx: 0.22,
    sy: 4.1,
    sz: 0.22,
    mat: ironMat,
    idPrefix: 'sparky-hoop-pole',
    materialKind: 'metal',
  });
  addStaticBox(vctx, group, {
    cx: hoopX - 0.24,
    cy: site.y + 3.65,
    cz: hoopZ,
    sx: 0.12,
    sy: 1.25,
    sz: 1.85,
    mat: whiteMat,
    collider: false,
  });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 16), bagMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(hoopX - 0.65, site.y + 3.3, hoopZ);
  group.add(rim);

  // Interior Gym Equipment: Swaying Red Punching Bag, Dumbbell Rack & Bunk Bed
  const bagPivot = new THREE.Group();
  bagPivot.position.set(site.x - 2.2, floorY + h - 0.1, site.z - 2.0);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6), ironMat);
  chain.position.y = -0.5;
  bagPivot.add(chain);
  const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.45, 12), bagMat);
  bag.position.y = -1.65;
  bag.castShadow = true;
  bagPivot.add(bag);
  group.add(bagPivot);

  vctx.animatables.push((elapsed: number) => {
    bagPivot.rotation.z = Math.sin(elapsed * 2.2) * 0.1;
  });

  // Dumbbell Rack (destructible metal prop)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(site.x + 2.6, floorY, site.z - 2.6);
  const rackStand = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.65), ironMat);
  rackStand.position.y = 0.42;
  rackGroup.add(rackStand);
  for (let d = -1; d <= 1; d++) {
    const db = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.55, 8), ironMat);
    db.rotation.x = Math.PI * 0.5;
    db.position.set(d * 0.62, 0.96, 0);
    rackGroup.add(db);
  }
  addDestructibleProp(vctx, {
    idPrefix: 'sparky-dumbbells',
    object: rackGroup,
    parent: group,
    hp: 100,
    material: 'metal',
    label: '沸羊羊哑铃架',
    aabb: {
      minX: site.x + 1.55,
      maxX: site.x + 3.65,
      minY: floorY,
      maxY: floorY + 1.15,
      minZ: site.z - 2.95,
      maxZ: site.z - 2.25,
    },
  });

  addCottageBed(vctx, group, 'sparky-bed', site.x + 2.5, floorY, site.z + 2.0, 0xea580c, floorMat);
}

// ---------------------------------------------------------------------------
// 5. 暖羊羊小屋 (Jonie's Warm Coral Sun-Porch Cottage) — (-154, 8, -124)
// ---------------------------------------------------------------------------
function buildJonieHouse(vctx: VillageBuildContext): void {
  const site = GOAT_VILLAGE_SITES.jonieHouse;
  const floorY = site.y + 0.2;
  const h = 3.7;
  const wX = 8.6;
  const dZ = 7.4;

  const group = createSiteGroup(vctx, 'jonieHouse', site, '暖羊羊小屋');

  const wallMat = getPlasterMaterial('jonie-peach', '#fff7ed', '#fed7aa', 0.75);
  const trimMat = getStylizedMaterial('w02-jonie-trim', { color: 0xfde68a, roughness: 0.55 });
  const roofMat = getShingleMaterial('jonie-coral', '#fb7185', '#e11d48');
  const floorMat = getWoodPlankMaterial('jonie-floor', '#ca8a04', '#854d0e');
  const potMat = getStylizedMaterial('w02-jonie-pot', { color: 0xc2410c, roughness: 0.8 });
  const leafMat = getStylizedMaterial('w02-jonie-leaf', { color: 0x22c55e, roughness: 0.8 });
  const sunflowerMat = getStylizedMaterial('w02-jonie-sunflower', { color: 0xfacc15, roughness: 0.5 });
  const warmWinMat = createGlowingWindowMaterial(vctx, 'jonie', 0xffedd5, 0xfb7185, 0.5);

  buildEnterableRoom(vctx, group, {
    site: 'jonie',
    cx: site.x,
    floorY,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    heightY: h,
    wallMat,
    trimMat,
    floorMat,
    materialKind: 'wood',
    openings: {
      south: [
        { kind: 'door', offset: 0, width: 2.0, height: 2.75, id: 'w02-jonie-front-door' },
        { kind: 'window', offset: -2.6, width: 1.5, height: 1.3, bottomY: 1.05, shutterColor: 0xfb7185 },
        { kind: 'window', offset: 2.6, width: 1.5, height: 1.3, bottomY: 1.05, shutterColor: 0xfb7185 },
      ],
      west: [
        { kind: 'door', offset: 0, width: 1.9, height: 2.7, id: 'w02-jonie-west-door' },
      ],
      north: [
        { kind: 'window', offset: -1.9, width: 1.6, height: 1.3, bottomY: 1.05, shutterColor: 0xfb7185 },
        { kind: 'window', offset: 1.9, width: 1.6, height: 1.3, bottomY: 1.05, shutterColor: 0xfb7185 },
      ],
      east: [
        { kind: 'window', offset: 0, width: 1.8, height: 1.35, bottomY: 1.05, shutterColor: 0xfb7185 },
      ],
    },
  });

  buildGableRoof(vctx, group, {
    site: 'jonie',
    cx: site.x,
    baseY: floorY + h,
    cz: site.z,
    widthX: wX,
    depthZ: dZ,
    peakHeight: 2.5,
    ridgeAxis: 'x',
    roofMat,
    gableWallMat: wallMat,
    trimMat,
    addChimney: true,
  });

  const gableGlow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), warmWinMat);
  gableGlow.rotation.y = Math.PI * 0.5;
  gableGlow.position.set(site.x + wX * 0.5 + 0.04, floorY + h + 1.05, site.z);
  group.add(gableGlow);

  // Cozy Sun-Porch on South Side + Potted Sunflowers
  const porchZ = site.z + dZ * 0.5 + 1.0;
  buildFloorSlab(
    vctx,
    group,
    'jonie-sunporch',
    site.x - 3.6,
    site.x + 3.6,
    floorY,
    0.2,
    site.z + dZ * 0.5,
    porchZ + 1.0,
    floorMat,
    'wood',
  );
  addStaticBox(vctx, group, {
    cx: site.x,
    cy: floorY + 3.05,
    cz: porchZ,
    sx: 7.4,
    sy: 0.2,
    sz: 2.1,
    mat: roofMat,
    collider: false,
  });
  for (const px of [site.x - 3.3, site.x + 3.3]) {
    addStaticBox(vctx, group, {
      cx: px,
      cy: floorY + 1.5,
      cz: porchZ + 0.85,
      sx: 0.2,
      sy: 3.0,
      sz: 0.2,
      mat: trimMat,
      collider: false,
    });
    // Potted sunflower on porch corners
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 8), potMat);
    pot.position.set(px + (px < site.x ? 0.55 : -0.55), floorY + 0.21, porchZ + 0.55);
    group.add(pot);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), leafMat);
    bush.position.set(pot.position.x, floorY + 0.62, pot.position.z);
    group.add(bush);
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 7), sunflowerMat);
    flower.position.set(pot.position.x, floorY + 0.92, pot.position.z);
    group.add(flower);
  }

  // Interior Furnishings: Coral Bed & Cozy Tea Table (destructible)
  addCottageBed(vctx, group, 'jonie-bed', site.x + 2.2, floorY, site.z - 1.9, 0xfb7185, floorMat);
  const teaGroup = new THREE.Group();
  teaGroup.position.set(site.x - 2.0, floorY, site.z - 1.8);
  const teaTable = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.68, 0.72, 12), floorMat);
  teaTable.position.y = 0.36;
  teaGroup.add(teaTable);
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), trimMat);
  teapot.position.y = 0.92;
  teaGroup.add(teapot);
  addDestructibleProp(vctx, {
    idPrefix: 'jonie-teatable',
    object: teaGroup,
    parent: group,
    hp: 65,
    material: 'wood',
    label: '暖羊羊茶桌',
    aabb: {
      minX: site.x - 2.75,
      maxX: site.x - 1.25,
      minY: floorY,
      maxY: floorY + 1.05,
      minZ: site.z - 2.55,
      maxZ: site.z - 1.05,
    },
  });
}

// Shared Helper for Furnished Cottage Beds (Destructible)
function addCottageBed(
  vctx: VillageBuildContext,
  parent: THREE.Object3D,
  idPrefix: string,
  cx: number,
  floorY: number,
  cz: number,
  quiltHex: number,
  frameMat: THREE.Material,
): void {
  const quiltMat = getStylizedMaterial(`w02-quilt-${quiltHex.toString(16)}`, {
    color: quiltHex,
    roughness: 0.72,
  });
  const pillowMat = getStylizedMaterial('w02-pillow-white', { color: 0xffffff, roughness: 0.85 });

  const bedGroup = new THREE.Group();
  bedGroup.position.set(cx, floorY, cz);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 1.35), frameMat);
  base.position.y = 0.24;
  base.castShadow = true;
  bedGroup.add(base);
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 1.22), quiltMat);
  quilt.position.set(0.12, 0.56, 0);
  bedGroup.add(quilt);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.95), pillowMat);
  pillow.position.set(-0.72, 0.58, 0);
  bedGroup.add(pillow);

  addDestructibleProp(vctx, {
    idPrefix,
    object: bedGroup,
    parent,
    hp: 75,
    material: 'wood',
    label: '羊村小屋木床',
    aabb: {
      minX: cx - 1.05,
      maxX: cx + 1.05,
      minY: floorY,
      maxY: floorY + 0.82,
      minZ: cz - 0.68,
      maxZ: cz + 0.68,
    },
  });
}
