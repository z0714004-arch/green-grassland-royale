import * as THREE from 'three';
import { sampleTerrainHeight, WOLF_CASTLE_SITES } from '@contracts/index';
import {
  addBox,
  addCylinder,
  addLaunchPad,
  addStaircase,
  addTorch,
  addWallWithDoorway,
  addZipline,
  getOrCreatePoiGroup,
  registerLoot,
  trackGeometry,
  type W03BuildContext,
  type W03Materials,
} from './castleUtils';

/**
 * M2: Iconic Giant Stylized Wolf-Head Main Keep (3-Level Enterable Interior:
 * L1 Boiling-Pot Banquet Hall, L2 Armory Balcony + "抓羊计划表", L3 Rooftop Mega-Cannon),
 * Wolffy's Invention Lab Wing (Tesla coils, spinning gears, steam pipes, robot prototype),
 * and Secret Escape Tunnel archway at WOLF_CASTLE_SITES.secretTunnelExit.
 *
 * All geometry strictly inside wolf_castle.reservedBounds [130..290] x [85..245].
 */
export function buildWolfCastleKeepAndLab(b: W03BuildContext, mats: W03Materials): void {
  const group = getOrCreatePoiGroup(b, 'wolf_castle');
  buildWolfHeadMainKeep(b, group, mats);
  buildWolffyLabWing(b, group, mats);
  buildSecretEscapeTunnel(b, group, mats);
}

function buildWolfHeadMainKeep(b: W03BuildContext, group: THREE.Group, mats: W03Materials): void {
  const keep = WOLF_CASTLE_SITES.mainKeep; // (215, 22, 168)
  const kx = keep.x;
  const ky = keep.y; // 22
  const kz = keep.z;
  const keepW = 28; // x: 201..229
  const keepD = 26; // z: 155..181
  const wallT = 1.6;
  const lvl2Y = ky + 9; // 31
  const roofY = WOLF_CASTLE_SITES.rooftopCannon.y; // 40 (exact 18m tall keep)
  const keepH = roofY - ky; // 18

  // 1. Level 1 Floor slab + warm interior gothic torchlight so Great Hall & Armory are vivid inside
  const hallLight = new THREE.PointLight(0xff9234, 48, 36, 1.3);
  hallLight.position.set(kx, ky + 6.5, kz);
  group.add(hallLight);
  const armoryLight = new THREE.PointLight(0xfbbf24, 34, 30, 1.3);
  armoryLight.position.set(kx, lvl2Y + 6.0, kz);
  group.add(armoryLight);

  addBox(b, group, {
    id: 'w03-keep-floor-l1',
    x: kx,
    yBase: ky - 0.1,
    z: kz,
    w: keepW,
    h: 0.35,
    d: keepD,
    mat: mats.castleFloor,
    collider: true,
    castShadow: false,
  });

  // 2. Outer Keep Walls (18m tall, enterable via West Main Entrance & North Lab Corridor Door)
  // West Front Wall (facing drawbridge): grand 5.4m x 5.2m doorway
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-keep-wall-west',
    x: kx - keepW * 0.5 + wallT * 0.5,
    yBase: ky,
    z: kz,
    length: keepD,
    height: keepH,
    thickness: wallT,
    axis: 'z',
    doorWidth: 5.6,
    doorHeight: 5.2,
    mat: mats.castleStone,
    trimMat: mats.castleDarkStone,
  });
  // East Back Wall (solid fortress wall)
  addBox(b, group, {
    id: 'w03-keep-wall-east',
    x: kx + keepW * 0.5 - wallT * 0.5,
    yBase: ky,
    z: kz,
    w: wallT,
    h: keepH,
    d: keepD,
    mat: mats.castleStone,
    collider: true,
  });
  // North Wall with doorway toward Wolffy's Lab Wing (offset +4m east)
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-keep-wall-north',
    x: kx,
    yBase: ky,
    z: kz - keepD * 0.5 + wallT * 0.5,
    length: keepW - wallT * 2,
    height: keepH,
    thickness: wallT,
    axis: 'x',
    doorWidth: 4.0,
    doorHeight: 4.4,
    doorOffset: 5.0,
    mat: mats.castleStone,
    trimMat: mats.castleDarkStone,
  });
  // South Wall (solid)
  addBox(b, group, {
    id: 'w03-keep-wall-south',
    x: kx,
    yBase: ky,
    z: kz + keepD * 0.5 - wallT * 0.5,
    w: keepW - wallT * 2,
    h: keepH,
    d: wallT,
    mat: mats.castleStone,
    collider: true,
  });

  // =========================================================================
  // ICONIC WOLF-HEAD FACADE & SILHOUETTE (Facing West -X toward Goat Village!)
  // =========================================================================
  const frontX = kx - keepW * 0.5; // 201

  // A) Projecting Wolf Snout Balcony above main entrance
  addBox(b, group, {
    id: 'w03-keep-wolf-snout',
    x: frontX - 2.6,
    yBase: ky + 5.8,
    z: kz,
    w: 5.4,
    h: 3.4,
    d: 9.2,
    mat: mats.castleDarkStone,
    collider: true,
  });
  // Giant sculpted dark iron/obsidian Wolf Nose at tip of snout
  const noseGeo = trackGeometry(b, new THREE.ConeGeometry(1.75, 2.6, 5));
  const nose = new THREE.Mesh(noseGeo, mats.ironDark);
  nose.position.set(frontX - 5.5, ky + 8.5, kz);
  nose.rotation.z = Math.PI * 0.5;
  nose.castShadow = true;
  group.add(nose);
  b.meshCount++;

  // Wolf Fangs overhanging the entrance jaws!
  for (const fz of [-2.4, -1.2, 1.2, 2.4]) {
    const fangGeo = trackGeometry(b, new THREE.ConeGeometry(0.42, 1.5, 4));
    const fang = new THREE.Mesh(fangGeo, mats.barnWhite);
    fang.position.set(frontX - 4.4, ky + 5.2, kz + fz);
    fang.rotation.x = Math.PI;
    group.add(fang);
    b.meshCount++;
  }

  // Stylized Iron Wolf Whiskers projecting from both cheeks of the Wolf-Head Keep!
  for (const side of [-1, 1]) {
    for (let wIdx = 0; wIdx < 2; wIdx++) {
      addBox(b, group, {
        x: frontX - 2.6,
        yBase: ky + 7.2 + wIdx * 1.1,
        z: kz + side * 6.4,
        w: 0.35,
        h: 0.35,
        d: 4.2,
        mat: mats.ironDark,
        rotX: side * (0.14 - wIdx * 0.24),
      });
    }
  }

  // B) Glowing Amber Gothic Wolf Eyes + Fierce Angled Eyebrow Ridges
  for (const side of [-1, 1]) {
    const ez = kz + side * 6.2;
    // Eye socket frame
    addBox(b, group, {
      x: frontX - 0.35,
      yBase: ky + 11.4,
      z: ez,
      w: 0.8,
      h: 3.2,
      d: 4.8,
      mat: mats.castleDarkStone,
    });
    // Glowing amber wolf eye window
    addBox(b, group, {
      x: frontX - 0.65,
      yBase: ky + 11.8,
      z: ez,
      w: 0.45,
      h: 2.3,
      d: 3.8,
      mat: mats.wolfEyeGlow,
      castShadow: false,
    });
    // Slanted pupil slit
    addBox(b, group, {
      x: frontX - 0.92,
      yBase: ky + 12.1,
      z: ez,
      w: 0.16,
      h: 1.8,
      d: 0.55,
      mat: mats.ironDark,
      castShadow: false,
    });
    // Fierce slanted stone eyebrow ridge (angled inward toward snout!)
    addBox(b, group, {
      x: frontX - 0.9,
      yBase: ky + 14.3,
      z: ez - side * 0.3,
      w: 1.3,
      h: 0.95,
      d: 5.8,
      mat: mats.castleDarkStone,
      rotX: side * 0.28,
    });
  }

  // C) Giant Pointed Wolf Ears rising 14m above the Main Keep Roof (y=40..54)!
  for (const side of [-1, 1]) {
    const earZ = kz + side * 9.5;
    const earX = frontX + 3.2;
    // Outer stone ear pyramid
    const earGeo = trackGeometry(b, new THREE.ConeGeometry(4.6, 14.0, 4));
    const ear = new THREE.Mesh(earGeo, mats.castleDarkStone);
    ear.position.set(earX, roofY + 6.8, earZ);
    ear.rotation.y = Math.PI * 0.25;
    ear.rotation.x = side * 0.14;
    ear.castShadow = true;
    group.add(ear);
    b.meshCount++;

    // Inner glowing crimson/purple ear recess facing West
    const innerEarGeo = trackGeometry(b, new THREE.ConeGeometry(2.4, 9.2, 3));
    const innerEar = new THREE.Mesh(innerEarGeo, mats.castleCrimson);
    innerEar.position.set(earX - 1.6, roofY + 5.6, earZ);
    innerEar.rotation.y = -Math.PI * 0.5;
    innerEar.rotation.x = side * 0.14;
    group.add(innerEar);
    b.meshCount++;
  }

  // D) Jagged Golden & Iron Crown perched between the Wolf Ears!
  const crownX = frontX + 3.2;
  addCylinder(b, group, {
    x: crownX,
    yBase: roofY + 0.5,
    z: kz,
    rTop: 3.6,
    rBot: 3.1,
    h: 2.4,
    radialSegments: 8,
    mat: mats.brass,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spikeGeo = trackGeometry(b, new THREE.ConeGeometry(0.65, 3.4, 4));
    const sp = new THREE.Mesh(spikeGeo, i % 2 === 0 ? mats.brass : mats.ironDark);
    sp.position.set(crownX + Math.cos(a) * 3.1, roofY + 4.2, kz + Math.sin(a) * 3.1);
    sp.castShadow = true;
    group.add(sp);
    b.meshCount++;
  }

  // =========================================================================
  // LEVEL 1 INTERIOR (y = 22..31): 煮羊大锅大厅 (Great Boiling-Pot Banquet Hall)
  // =========================================================================
  // A) Giant Bubbling Iron Cauldron in the center of the hall
  const potX = kx - 1;
  const potZ = kz;
  // Stone hearth base ring
  addCylinder(b, group, {
    id: 'w03-keep-cauldron-hearth',
    x: potX,
    yBase: ky + 0.25,
    z: potZ,
    rTop: 3.5,
    rBot: 3.9,
    h: 0.75,
    radialSegments: 12,
    mat: mats.castleDarkStone,
    collider: true,
  });
  // Glowing fire embers underneath cauldron
  const fireGeo = trackGeometry(b, new THREE.CylinderGeometry(2.5, 2.8, 0.65, 10));
  const fireCore = new THREE.Mesh(fireGeo, mats.fireGlow);
  fireCore.position.set(potX, ky + 1.2, potZ);
  group.add(fireCore);
  b.meshCount++;
  b.anims.flickers.push({ mesh: fireCore, baseScale: 1, phase: 0.5, speed: 7.2 });

  // Massive black cast-iron cauldron body
  const potGeo = trackGeometry(b, new THREE.SphereGeometry(2.85, 14, 10, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68));
  const potBody = new THREE.Mesh(potGeo, mats.ironDark);
  potBody.position.set(potX, ky + 3.6, potZ);
  potBody.castShadow = true;
  potBody.receiveShadow = true;
  group.add(potBody);
  b.meshCount++;

  // Cauldron thick iron lip
  const rimGeo = trackGeometry(b, new THREE.TorusGeometry(2.45, 0.28, 8, 18));
  const rim = new THREE.Mesh(rimGeo, mats.ironDark);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(potX, ky + 4.95, potZ);
  group.add(rim);
  b.meshCount++;

  // Register collider for cauldron body
  addCylinder(b, group, {
    id: 'w03-keep-cauldron-body',
    x: potX,
    yBase: ky + 1.0,
    z: potZ,
    rTop: 2.6,
    rBot: 2.6,
    h: 3.9,
    radialSegments: 8,
    mat: mats.ironDark,
    collider: true,
    castShadow: false,
  });

  // Glowing bubbling green sheep-stew surface
  const stewGeo = trackGeometry(b, new THREE.CylinderGeometry(2.32, 2.32, 0.2, 14));
  const stew = new THREE.Mesh(stewGeo, mats.potionGreen);
  stew.position.set(potX, ky + 4.75, potZ);
  group.add(stew);
  b.meshCount++;

  // 10 Animated Rising Green Steam/Potion Bubbles!
  const bubbleGeo = trackGeometry(b, new THREE.SphereGeometry(0.32, 8, 8));
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const rad = 0.5 + (i % 3) * 0.65;
    const bx = potX + Math.cos(angle) * rad;
    const bz = potZ + Math.sin(angle) * rad;
    const bubble = new THREE.Mesh(bubbleGeo, i % 3 === 0 ? mats.potionPurple : mats.potionGreen);
    bubble.position.set(bx, ky + 4.9, bz);
    group.add(bubble);
    b.meshCount++;
    b.anims.bubbles.push({
      mesh: bubble,
      baseX: bx,
      baseY: ky + 4.85,
      baseZ: bz,
      phase: i * 0.63,
      speed: 0.75 + (i % 4) * 0.18,
      riseHeight: 3.8 + (i % 3) * 1.1,
      baseRadius: 0.65 + (i % 3) * 0.3,
    });
  }

  // B) Red Wolf's (红太狼) Royal Crimson Throne on East Dais
  const tx = kx + 10.2;
  const tz = kz;
  // Stepped dais
  addBox(b, group, {
    id: 'w03-keep-throne-dais',
    x: tx,
    yBase: ky + 0.25,
    z: tz,
    w: 4.4,
    h: 0.75,
    d: 6.4,
    mat: mats.castleCrimson,
    collider: true,
  });
  // Throne seat, armrests & high gothic spiked back
  addBox(b, group, {
    id: 'w03-keep-throne-seat',
    x: tx + 0.6,
    yBase: ky + 1.0,
    z: tz,
    w: 1.8,
    h: 1.1,
    d: 2.2,
    mat: mats.castleCrimson,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-keep-throne-back',
    x: tx + 1.4,
    yBase: ky + 1.0,
    z: tz,
    w: 0.55,
    h: 4.8,
    d: 2.4,
    mat: mats.bannerGold,
    collider: true,
  });
  addBox(b, group, {
    x: tx + 1.25,
    yBase: ky + 1.4,
    z: tz,
    w: 0.3,
    h: 3.8,
    d: 1.8,
    mat: mats.castleCrimson,
  });
  // Golden frying pan trophy mounted beside Red Wolf's throne!
  addCylinder(b, group, {
    x: tx + 1.4,
    yBase: ky + 3.2,
    z: tz - 2.3,
    rTop: 0.55,
    rBot: 0.55,
    h: 0.2,
    radialSegments: 10,
    mat: mats.brass,
  });
  addBox(b, group, {
    x: tx + 1.4,
    yBase: ky + 2.2,
    z: tz - 2.3,
    w: 0.2,
    h: 1.1,
    d: 0.22,
    mat: mats.ironDark,
  });

  // C) Long Banquet Dining Table (North side of hall, destructible!)
  addBox(b, group, {
    id: 'w03-keep-banquet-table',
    x: kx - 2.5,
    yBase: ky + 0.25,
    z: kz - 7.5,
    w: 8.5,
    h: 1.15,
    d: 2.4,
    mat: mats.woodDark,
    collider: true,
    destructible: true,
    hp: 110,
    material: 'wood',
  });
  // Red velvet table runner
  addBox(b, group, {
    x: kx - 2.5,
    yBase: ky + 1.4,
    z: kz - 7.5,
    w: 8.0,
    h: 0.08,
    d: 1.2,
    mat: mats.castleCrimson,
  });

  // D) Hanging Iron Chandelier over the cauldron
  addCylinder(b, group, {
    x: potX,
    yBase: ky + 10.2,
    z: potZ,
    rTop: 0.12,
    rBot: 0.12,
    h: 7.5,
    radialSegments: 6,
    mat: mats.ironDark,
  });
  const chandGeo = trackGeometry(b, new THREE.TorusGeometry(2.6, 0.18, 6, 14));
  const chand = new THREE.Mesh(chandGeo, mats.ironDark);
  chand.rotation.x = Math.PI * 0.5;
  chand.position.set(potX, ky + 10.2, potZ);
  group.add(chand);
  b.meshCount++;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addTorch(b, group, mats, potX + Math.cos(a) * 2.55, ky + 9.8, potZ + Math.sin(a) * 2.55, i * 1.3);
  }

  // E) Interior Gothic Atrium Pillars, Wall Torches & Red Banners
  for (const px of [kx - 6.7, kx + 6.5]) {
    for (const pz of [kz - 5.8, kz + 5.8]) {
      addBox(b, group, {
        id: `w03-keep-pillar-${px > kx ? 'e' : 'w'}-${pz > kz ? 's' : 'n'}`,
        x: px,
        yBase: ky + 0.25,
        z: pz,
        w: 1.0,
        h: 8.6,
        d: 1.0,
        mat: mats.castleDarkStone,
        collider: true,
      });
    }
  }
  addTorch(b, group, mats, kx - 11.8, ky + 3.2, kz - 4.8, 0.3);
  addTorch(b, group, mats, kx - 11.8, ky + 3.2, kz + 4.8, 1.9);
  addTorch(b, group, mats, kx + 11.8, ky + 3.2, kz - 5.5, 3.1);
  addTorch(b, group, mats, kx + 11.8, ky + 3.2, kz + 5.5, 4.4);

  // F) Climbable Stone Staircase: Level 1 (y=22) -> Level 2 Balcony (y=31) along South Wall
  addStaircase(b, group, {
    idPrefix: 'w03-keep-stairs-l1-l2',
    startX: kx - 10.5,
    startY: ky + 0.25,
    startZ: kz + 10.2,
    runLength: 16.5,
    riseHeight: 8.75,
    width: 3.0,
    dir: '+x',
    steps: 20,
    mat: mats.castleTrim,
    railMat: mats.ironDark,
  });

  // =========================================================================
  // LEVEL 2 INTERIOR (y = 31..40): Mezzanine Balcony Ring, Armory & "抓羊计划表"
  // =========================================================================
  // U-shaped balcony overlooking the central cauldron atrium
  // East Balcony Deck (landing for L1->L2 stairs + "抓羊计划表" wall)
  addBox(b, group, {
    id: 'w03-keep-balcony-east',
    x: kx + 9.4,
    yBase: lvl2Y - 0.45,
    z: kz,
    w: 6.0,
    h: 0.45,
    d: keepD - wallT * 2,
    mat: mats.castleFloor,
    collider: true,
  });
  // North Balcony Deck (Armory & stairs up to Roof)
  addBox(b, group, {
    id: 'w03-keep-balcony-north',
    x: kx - 2.6,
    yBase: lvl2Y - 0.45,
    z: kz - 8.6,
    w: 18.0,
    h: 0.45,
    d: 5.6,
    mat: mats.castleFloor,
    collider: true,
  });
  // West Balcony Deck (behind glowing amber wolf-eye windows!)
  addBox(b, group, {
    id: 'w03-keep-balcony-west',
    x: kx - 9.4,
    yBase: lvl2Y - 0.45,
    z: kz,
    w: 5.6,
    h: 0.45,
    d: keepD - wallT * 2,
    mat: mats.castleFloor,
    collider: true,
  });
  // Balcony safety railings overlooking central atrium
  addBox(b, group, {
    x: kx + 6.5,
    yBase: lvl2Y,
    z: kz,
    w: 0.25,
    h: 1.05,
    d: 12.2,
    mat: mats.ironDark,
  });
  addBox(b, group, {
    x: kx - 6.7,
    yBase: lvl2Y,
    z: kz,
    w: 0.25,
    h: 1.05,
    d: 12.2,
    mat: mats.ironDark,
  });

  // "抓羊计划表" Chalkboard mounted on East L2 wall!
  addBox(b, group, {
    x: kx + 12.1,
    yBase: lvl2Y + 1.8,
    z: kz,
    w: 0.25,
    h: 3.4,
    d: 6.4,
    mat: mats.blackboard,
  });

  // Armory Weapon Racks & Destructible Iron Crates on West & East L2 Balcony
  for (let i = 0; i < 3; i++) {
    addBox(b, group, {
      id: `w03-keep-armory-crate-${i + 1}`,
      x: kx - 10.6,
      yBase: lvl2Y,
      z: kz - 5.0 + i * 5.0,
      w: 1.5,
      h: 1.4,
      d: 1.5,
      mat: mats.bunkerSteel,
      collider: true,
      destructible: true,
      hp: 120,
      material: 'metal',
    });
  }

  // Climbable Staircase: Level 2 North Balcony (y=31) -> Level 3 Rooftop (y=40)
  addStaircase(b, group, {
    idPrefix: 'w03-keep-stairs-l2-l3',
    startX: kx + 5.5,
    startY: lvl2Y,
    startZ: kz - 9.4,
    runLength: 15.5,
    riseHeight: 9.0,
    width: 3.0,
    dir: '-x',
    steps: 20,
    mat: mats.castleTrim,
    railMat: mats.ironDark,
  });

  // =========================================================================
  // LEVEL 3 ROOFTOP (y = 40): 屋顶狼堡巨炮台 (WOLF_CASTLE_SITES.rooftopCannon)
  // =========================================================================
  // Split roof deck cleanly around the North stair hatch (x ∈ [204..220], z ∈ [157..160.2])
  // Main South/Center Roof Slab (z: 160.4..181)
  addBox(b, group, {
    id: 'w03-keep-roof-main',
    x: kx,
    yBase: roofY - 0.55,
    z: kz + 2.7,
    w: keepW,
    h: 0.55,
    d: 20.6,
    mat: mats.castleFloor,
    collider: true,
  });
  // North Roof Strip behind stair hatch (z: 155..157.0)
  addBox(b, group, {
    id: 'w03-keep-roof-north-strip',
    x: kx,
    yBase: roofY - 0.55,
    z: kz - 12.0,
    w: keepW,
    h: 0.55,
    d: 2.0,
    mat: mats.castleFloor,
    collider: true,
  });
  // West Roof Landing ahead of stair top (x: 201..205, z: 157..160.4)
  addBox(b, group, {
    id: 'w03-keep-roof-west-landing',
    x: kx - 12.0,
    yBase: roofY - 0.55,
    z: kz - 9.3,
    w: 4.0,
    h: 0.55,
    d: 3.4,
    mat: mats.castleFloor,
    collider: true,
  });
  // East Roof Landing behind stair start (x: 221..229, z: 157..160.4)
  addBox(b, group, {
    id: 'w03-keep-roof-east-landing',
    x: kx + 10.0,
    yBase: roofY - 0.55,
    z: kz - 9.3,
    w: 8.0,
    h: 0.55,
    d: 3.4,
    mat: mats.castleFloor,
    collider: true,
  });

  // Rooftop Low Parapet Walls (cover while fighting on high ground!)
  addBox(b, group, {
    id: 'w03-keep-parapet-e',
    x: kx + keepW * 0.5 - 0.5,
    yBase: roofY,
    z: kz,
    w: 1.0,
    h: 1.35,
    d: keepD,
    mat: mats.castleDarkStone,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-keep-parapet-s',
    x: kx,
    yBase: roofY,
    z: kz + keepD * 0.5 - 0.5,
    w: keepW,
    h: 1.35,
    d: 1.0,
    mat: mats.castleDarkStone,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-keep-parapet-n',
    x: kx,
    yBase: roofY,
    z: kz - keepD * 0.5 + 0.5,
    w: keepW,
    h: 1.35,
    d: 1.0,
    mat: mats.castleDarkStone,
    collider: true,
  });

  // Giant Rooftop Wolf Mega-Cannon at exact WOLF_CASTLE_SITES.rooftopCannon (215, 40, 168)
  const rc = WOLF_CASTLE_SITES.rooftopCannon;
  addCylinder(b, group, {
    id: 'w03-keep-cannon-base',
    x: rc.x,
    yBase: rc.y,
    z: rc.z,
    rTop: 2.8,
    rBot: 3.3,
    h: 1.1,
    radialSegments: 12,
    mat: mats.ironDark,
    collider: true,
  });
  // Cannon carriage & giant tilted barrel aimed NW toward Goat Village
  const cannonPivot = new THREE.Group();
  cannonPivot.position.set(rc.x, rc.y + 2.2, rc.z);
  cannonPivot.rotation.y = Math.PI * 0.72; // Aim NW toward Goat Village
  const barrelGeo = trackGeometry(b, new THREE.CylinderGeometry(0.95, 1.35, 8.2, 12));
  const barrel = new THREE.Mesh(barrelGeo, mats.ironDark);
  barrel.rotation.z = -1.25;
  barrel.position.set(2.2, 0.85, 0);
  barrel.castShadow = true;
  cannonPivot.add(barrel);
  b.meshCount++;

  // Brass reinforcement bands around barrel
  const bandGeo = trackGeometry(b, new THREE.CylinderGeometry(1.18, 1.18, 0.55, 12));
  const band = new THREE.Mesh(bandGeo, mats.brass);
  band.rotation.z = -1.25;
  band.position.set(3.2, 1.18, 0);
  cannonPivot.add(band);
  b.meshCount++;

  // Glowing purple/cyan plasma fuse core at rear breech
  const breechGeo = trackGeometry(b, new THREE.SphereGeometry(0.85, 10, 10));
  const breech = new THREE.Mesh(breechGeo, mats.potionPurple);
  breech.position.set(-1.3, -0.25, 0);
  cannonPivot.add(breech);
  b.meshCount++;

  group.add(cannonPivot);
  // Subtle menacing patrol sweep of the rooftop mega-cannon!
  b.anims.oscillators.push({
    obj: cannonPivot,
    axis: 'y',
    base: Math.PI * 0.72,
    amp: 0.25,
    freq: 0.35,
    phase: 0,
    mode: 'rotation',
  });

  // Siege Catapult on SE Rooftop Corner
  addBox(b, group, {
    id: 'w03-keep-catapult-frame',
    x: kx + 8.0,
    yBase: roofY,
    z: kz + 7.5,
    w: 3.4,
    h: 1.1,
    d: 4.8,
    mat: mats.woodDark,
    collider: true,
    destructible: true,
    hp: 150,
    material: 'wood',
  });
  addBox(b, group, {
    x: kx + 8.0,
    yBase: roofY + 1.1,
    z: kz + 7.5,
    w: 0.45,
    h: 4.2,
    d: 0.45,
    mat: mats.woodPlank,
    rotX: -0.45,
  });

  // Stacked Iron Cannonball Pyramid + Rooftop Corner Torch Braziers
  const cbGeo = trackGeometry(b, new THREE.SphereGeometry(0.45, 8, 8));
  const cbOffsets: Array<[number, number, number]> = [
    [0, 0.45, 0],
    [0.92, 0.45, 0],
    [0.46, 0.45, 0.8],
    [0.46, 1.15, 0.26],
  ];
  for (const [ox, oy, oz] of cbOffsets) {
    const ball = new THREE.Mesh(cbGeo, mats.ironDark);
    ball.position.set(rc.x - 4.2 + ox, roofY + oy, rc.z + 3.5 + oz);
    ball.castShadow = true;
    group.add(ball);
    b.meshCount++;
  }
  addTorch(b, group, mats, kx + 12.6, roofY + 1.3, kz - 11.6, 0.8);
  addTorch(b, group, mats, kx + 12.6, roofY + 1.3, kz + 11.6, 2.4);

  // Rooftop Launch Pad & Escape Zipline down toward Wolf Outpost!
  addLaunchPad(
    b,
    group,
    mats,
    'w03-pad-wolf-castle-roof',
    { x: kx + 8.5, y: roofY, z: kz - 5.5 },
    { x: -16, y: 24, z: -12 },
  );
  addZipline(
    b,
    group,
    mats,
    'w03-zipline-castle-to-outpost',
    { x: kx - 7.5, y: roofY + 2.4, z: kz + 10.5 },
    { x: 64, y: 21.5, z: 246 },
  );

  // Main Keep Loot Anchors (L1, L2 Armory, L3 Rooftop Supply/Chest)
  registerLoot(b, 'w03-keep-chest-throne', 'wolf_castle', tx - 1.5, ky + 1.1, tz + 2.2, 'chest');
  registerLoot(b, 'w03-keep-floor-banquet', 'wolf_castle', kx - 2.5, ky + 1.5, kz - 7.5, 'floor');
  registerLoot(b, 'w03-keep-chest-armory', 'wolf_castle', kx + 9.2, lvl2Y + 0.5, kz - 4.5, 'chest');
  registerLoot(b, 'w03-keep-floor-west-eye', 'wolf_castle', kx - 9.4, lvl2Y + 0.5, kz + 4.0, 'floor');
  registerLoot(b, 'w03-keep-supply-rooftop', 'wolf_castle', rc.x + 4.2, roofY + 0.6, rc.z + 2.0, 'supply');
  registerLoot(b, 'w03-keep-chest-rooftop', 'wolf_castle', rc.x - 5.5, roofY + 0.6, rc.z - 4.5, 'chest');
}

function buildWolffyLabWing(b: W03BuildContext, group: THREE.Group, mats: W03Materials): void {
  const lab = WOLF_CASTLE_SITES.wolfLabWing; // (238, 22, 142)
  const lx = lab.x;
  const ly = lab.y;
  const lz = lab.z;
  const w = 18; // x: 229..247
  const d = 18; // z: 133..151
  const h = 8.5;
  const t = 1.0;

  // Lab Floor
  addBox(b, group, {
    id: 'w03-lab-floor',
    x: lx,
    yBase: ly - 0.1,
    z: lz,
    w,
    h: 0.3,
    d,
    mat: mats.castleDarkStone,
    collider: true,
    castShadow: false,
  });

  // 4 Walls: West & South doorways so players can flow seamlessly between Courtyard, Keep, and Lab!
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-lab-wall-west',
    x: lx - w * 0.5 + t * 0.5,
    yBase: ly,
    z: lz,
    length: d,
    height: h,
    thickness: t,
    axis: 'z',
    doorWidth: 3.6,
    doorHeight: 3.8,
    mat: mats.castleStone,
    trimMat: mats.copper,
  });
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-lab-wall-south',
    x: lx,
    yBase: ly,
    z: lz + d * 0.5 - t * 0.5,
    length: w - t * 2,
    height: h,
    thickness: t,
    axis: 'x',
    doorWidth: 3.6,
    doorHeight: 3.8,
    mat: mats.castleStone,
    trimMat: mats.copper,
  });
  addBox(b, group, {
    id: 'w03-lab-wall-north',
    x: lx,
    yBase: ly,
    z: lz - d * 0.5 + t * 0.5,
    w: w - t * 2,
    h,
    d: t,
    mat: mats.castleStone,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-lab-wall-east',
    x: lx + w * 0.5 - t * 0.5,
    yBase: ly,
    z: lz,
    w: t,
    h,
    d,
    mat: mats.castleStone,
    collider: true,
  });

  // Steampunk Roof + Brass Skylight Dome + Twin Smokestacks
  addBox(b, group, {
    id: 'w03-lab-roof',
    x: lx,
    yBase: ly + h,
    z: lz,
    w: w + 0.8,
    h: 0.6,
    d: d + 0.8,
    mat: mats.castleRoof,
    collider: true,
  });
  const domeGeo = trackGeometry(b, new THREE.SphereGeometry(4.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const dome = new THREE.Mesh(domeGeo, mats.glassCyan);
  dome.position.set(lx, ly + h + 0.55, lz);
  group.add(dome);
  b.meshCount++;

  // Twin Copper Smokestacks on roof
  for (const sx of [-5.5, 5.5]) {
    addCylinder(b, group, {
      x: lx + sx,
      yBase: ly + h + 0.5,
      z: lz - 5.5,
      rTop: 0.65,
      rBot: 0.85,
      h: 4.5,
      radialSegments: 8,
      mat: mats.copper,
    });
  }

  // Twin Animated Tesla Coils inside Lab!
  for (let i = 0; i < 2; i++) {
    const tx = lx - 4.2 + i * 8.4;
    const tz = lz - 5.2;
    addCylinder(b, group, {
      id: `w03-lab-tesla-${i + 1}`,
      x: tx,
      yBase: ly + 0.2,
      z: tz,
      rTop: 0.75,
      rBot: 1.05,
      h: 3.4,
      radialSegments: 10,
      mat: mats.copper,
      collider: true,
    });
    const orbGeo = trackGeometry(b, new THREE.SphereGeometry(0.7, 10, 10));
    const orb = new THREE.Mesh(orbGeo, mats.teslaCyan);
    orb.position.set(tx, ly + 4.35, tz);
    group.add(orb);
    b.meshCount++;

    // Animated pulsing electric plasma ring
    const ringGeo = trackGeometry(b, new THREE.TorusGeometry(1.15, 0.08, 6, 16));
    const ring = new THREE.Mesh(ringGeo, mats.teslaCyan);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(tx, ly + 4.35, tz);
    group.add(ring);
    b.meshCount++;
    b.anims.teslaRings.push({ mesh: ring, baseScale: 1, phase: i * Math.PI });
  }

  // Spinning Steampunk Gears mounted on East interior wall
  for (let i = 0; i < 2; i++) {
    const gear = new THREE.Group();
    gear.position.set(lx + w * 0.5 - 1.3, ly + 4.5 + i * 1.4, lz - 1.5 + i * 3.1);
    const wheelGeo = trackGeometry(b, new THREE.CylinderGeometry(1.3 - i * 0.25, 1.3 - i * 0.25, 0.24, 10));
    const wheel = new THREE.Mesh(wheelGeo, i === 0 ? mats.brass : mats.copper);
    wheel.rotation.z = Math.PI * 0.5;
    gear.add(wheel);
    b.meshCount++;
    for (let tIdx = 0; tIdx < 6; tIdx++) {
      const a = (tIdx / 6) * Math.PI * 2;
      const toothGeo = trackGeometry(b, new THREE.BoxGeometry(0.26, 0.35, 0.35));
      const tooth = new THREE.Mesh(toothGeo, mats.ironDark);
      const rad = 1.35 - i * 0.25;
      tooth.position.set(0, Math.cos(a) * rad, Math.sin(a) * rad);
      gear.add(tooth);
      b.meshCount++;
    }
    group.add(gear);
    b.anims.spinners.push({ obj: gear, axis: 'x', speed: i === 0 ? 1.4 : -2.0 });
  }

  // Copper Steam Pipes running along North Wall
  for (let i = 0; i < 3; i++) {
    addCylinder(b, group, {
      x: lx - 6.0 + i * 6.0,
      yBase: ly + 0.2,
      z: lz - 7.8,
      rTop: 0.22,
      rBot: 0.22,
      h: 7.8,
      radialSegments: 8,
      mat: mats.copper,
    });
  }

  // Wolffy's Invention Blueprint Desk + Glowing Potion Vials
  addBox(b, group, {
    id: 'w03-lab-desk',
    x: lx,
    yBase: ly + 0.2,
    z: lz + 1.0,
    w: 4.8,
    h: 1.1,
    d: 2.2,
    mat: mats.woodDark,
    collider: true,
    destructible: true,
    hp: 95,
    material: 'wood',
  });
  // Glowing vials on desk
  for (let v = 0; v < 4; v++) {
    addCylinder(b, group, {
      x: lx - 1.5 + v * 1.0,
      yBase: ly + 1.3,
      z: lz + 0.8,
      rTop: 0.14,
      rBot: 0.18,
      h: 0.55,
      radialSegments: 8,
      mat: v % 2 === 0 ? mats.potionGreen : mats.potionPurple,
      castShadow: false,
    });
  }

  // Failed Sheep-Catcher Robot Prototype in SE corner of Lab!
  const rx = lx + 5.5;
  const rz = lz + 4.8;
  addBox(b, group, {
    id: 'w03-lab-robot-proto',
    x: rx,
    yBase: ly + 0.2,
    z: rz,
    w: 1.8,
    h: 2.4,
    d: 1.4,
    mat: mats.ironSteel,
    collider: true,
    destructible: true,
    hp: 140,
    material: 'metal',
  });
  addBox(b, group, {
    x: rx,
    yBase: ly + 2.6,
    z: rz,
    w: 1.2,
    h: 1.0,
    d: 1.1,
    mat: mats.ironDark,
  });
  addBox(b, group, {
    x: rx - 0.62,
    yBase: ly + 2.95,
    z: rz,
    w: 0.1,
    h: 0.35,
    d: 0.85,
    mat: mats.wolfEyeGlow,
    castShadow: false,
  });

  // Lab Wing Loot Anchors
  registerLoot(b, 'w03-lab-chest-01', 'wolf_castle', lx, ly + 1.4, lz - 2.0, 'chest');
  registerLoot(b, 'w03-lab-floor-01', 'wolf_castle', lx - 4.8, ly + 0.6, lz + 4.5, 'floor');
}

function buildSecretEscapeTunnel(b: W03BuildContext, group: THREE.Group, mats: W03Materials): void {
  const exit = WOLF_CASTLE_SITES.secretTunnelExit; // (146, 9, 202)
  const terrainY = sampleTerrainHeight(exit.x, exit.z);
  const baseY = Math.min(exit.y, terrainY);

  // Carved stone cave-arch portal right at secretTunnelExit (146, baseY, 202)
  // Stays cleanly inside wolf_castle reservedBounds x ∈ [130, 290], z ∈ [85, 245]
  addBox(b, group, {
    id: 'w03-secret-tunnel-pillar-n',
    x: exit.x,
    yBase: baseY - 1.5,
    z: exit.z - 3.2,
    w: 5.0,
    h: 6.2,
    d: 2.2,
    mat: mats.rockDark,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-secret-tunnel-pillar-s',
    x: exit.x,
    yBase: baseY - 1.5,
    z: exit.z + 3.2,
    w: 5.0,
    h: 6.2,
    d: 2.2,
    mat: mats.rockDark,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-secret-tunnel-arch-top',
    x: exit.x,
    yBase: baseY + 3.9,
    z: exit.z,
    w: 5.6,
    h: 2.4,
    d: 8.8,
    mat: mats.rockDark,
    collider: true,
  });
  // Timber mine-shaft arch frame + propped-open iron escape grate
  addBox(b, group, {
    x: exit.x - 2.3,
    yBase: baseY + 3.5,
    z: exit.z,
    w: 0.45,
    h: 0.5,
    d: 5.2,
    mat: mats.woodDark,
  });
  addBox(b, group, {
    x: exit.x - 2.3,
    yBase: baseY,
    z: exit.z - 2.1,
    w: 0.45,
    h: 3.6,
    d: 0.45,
    mat: mats.woodDark,
  });
  addBox(b, group, {
    x: exit.x - 2.3,
    yBase: baseY,
    z: exit.z + 2.1,
    w: 0.45,
    h: 3.6,
    d: 0.45,
    mat: mats.woodDark,
  });
  // Glowing purple beacon lantern & flickering torch outside tunnel exit
  addTorch(b, group, mats, exit.x - 2.8, baseY + 1.8, exit.z - 2.6, 2.2);
  addTorch(b, group, mats, exit.x - 2.8, baseY + 1.8, exit.z + 2.6, 3.8);

  // Walkable Stone Escape Ramp climbing from secretTunnelExit (148, baseY, 202)
  // eastward & slightly south up toward the Castle South Sally-Port (189, 22, 210)
  const rampSteps = 18;
  const startX = exit.x + 2.0;
  const endX = 186;
  const startZ = exit.z;
  const endZ = 212;
  const startY = baseY + 0.1;
  const endY = 22.0;
  for (let i = 0; i < rampSteps; i++) {
    const t = (i + 0.5) / rampSteps;
    const sx = startX + (endX - startX) * t;
    const sz = startZ + (endZ - startZ) * t;
    const sy = startY + (endY - startY) * t;
    addBox(b, group, {
      id: `w03-secret-ramp-step-${i}`,
      x: sx,
      yBase: sy - 0.85,
      z: sz,
      w: 2.6,
      h: 0.9,
      d: 4.0,
      mat: mats.castleDarkStone,
      collider: true,
    });
  }

  // Stone landing bridge tying the secret escape ramp directly into the South Sally-Port (189, 22, 210)
  addBox(b, group, {
    id: 'w03-secret-ramp-landing',
    x: 188.5,
    yBase: 21.65,
    z: 211.5,
    w: 5.5,
    h: 0.4,
    d: 3.6,
    mat: mats.castleDarkStone,
    collider: true,
  });

  // Hidden Smuggler Chest tucked inside the secret tunnel archway!
  registerLoot(b, 'w03-secret-tunnel-chest', 'wolf_castle', exit.x, baseY + 0.6, exit.z, 'chest');
}
