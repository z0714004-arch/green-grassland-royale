import * as THREE from 'three';
import { POI_BY_ID, sampleTerrainHeight, WATER_LEVEL } from '@contracts/index';
import {
  addBox,
  addCylinder,
  addInstancedBoxes,
  addStaircase,
  getOrCreatePoiGroup,
  registerLoot,
  trackGeometry,
  type W03BuildContext,
  type W03Materials,
} from './castleUtils';

/**
 * M3 (Part 2): 河畔木桥集市 (River Bridge Market)
 * Center: (30, 3, -15), flatRadius: 28, elevation: y = 3
 * Strictly inside river_market.reservedBounds: x ∈ [-10, 70], z ∈ [-55, 25]
 *
 * Features:
 * - Walkable arched wooden bridge spanning directly across Qingqing River channel
 * - 6 colorful striped-awning merchant stalls on the dry NW market plaza
 * - Wooden riverside pier/dock with stairs down to water level
 * - Moored cartoon ferry rowboat gently bobbing on WATER_LEVEL (-1.5)
 * - Overhead glowing lantern strings & destructible crate/barrel cover stacks
 */
export function buildRiverMarket(b: W03BuildContext, mats: W03Materials): void {
  const poi = POI_BY_ID.river_market;
  const group = getOrCreatePoiGroup(b, 'river_market');
  const y = poi.targetElevation; // 3

  // 1. Walkable Arched Wooden River Bridge spanning Qingqing River at x = 28, z = -12..+17
  // River centerline at x=28 is z ≈ +3.4; both bridgeheads land cleanly on dry banks!
  const bx = 28;
  const bridgeWidth = 6.2;
  const segments = 10;
  const zStart = -12;
  const zEnd = 17;
  const segLen = (zEnd - zStart) / segments;

  for (let i = 0; i < segments; i++) {
    const t = (i + 0.5) / segments;
    const sz = zStart + (i + 0.5) * segLen;
    // Gentle parabolic bridge arch: +0 at ends, +1.6m at river center
    const archY = y + Math.sin(t * Math.PI) * 1.65;

    addBox(b, group, {
      id: `w03-market-bridge-deck-${i}`,
      x: bx,
      yBase: archY - 0.35,
      z: sz,
      w: bridgeWidth,
      h: 0.4,
      d: segLen + 0.14,
      mat: mats.woodPlank,
      collider: true,
    });

    // Side wooden safety railings
    for (const side of [-1, 1]) {
      addBox(b, group, {
        id: `w03-market-bridge-rail-${i}-${side > 0 ? 'e' : 'w'}`,
        x: bx + side * (bridgeWidth * 0.5 - 0.18),
        yBase: archY + 0.05,
        z: sz,
        w: 0.28,
        h: 0.95,
        d: segLen + 0.08,
        mat: mats.woodDark,
        collider: true,
      });
    }

    // Bridge support pilings reaching into riverbed every 2 segments
    if (i % 2 === 1) {
      for (const side of [-1, 1]) {
        addCylinder(b, group, {
          x: bx + side * (bridgeWidth * 0.5 - 0.45),
          yBase: WATER_LEVEL - 3.0,
          z: sz,
          rTop: 0.28,
          rBot: 0.34,
          h: archY - (WATER_LEVEL - 3.0),
          radialSegments: 7,
          mat: mats.woodDark,
        });
      }
    }
  }

  // Bridgehead decorative wooden Torii/Market Archways + Lanterns
  for (const az of [zStart + 0.6, zEnd - 0.6]) {
    for (const side of [-1, 1]) {
      addCylinder(b, group, {
        x: bx + side * (bridgeWidth * 0.5 - 0.2),
        yBase: y,
        z: az,
        rTop: 0.22,
        rBot: 0.26,
        h: 4.5,
        radialSegments: 6,
        mat: mats.barnRed,
      });
    }
    addBox(b, group, {
      x: bx,
      yBase: y + 4.2,
      z: az,
      w: bridgeWidth + 1.2,
      h: 0.45,
      d: 0.55,
      mat: mats.barnRed,
    });
    // Hanging warm paper lanterns under bridge arch
    for (const lx of [-1.8, 0, 1.8]) {
      const lanternGeo = trackGeometry(b, new THREE.SphereGeometry(0.32, 8, 8));
      const lantern = new THREE.Mesh(lanternGeo, mats.lanternWarm);
      lantern.position.set(bx + lx, y + 3.7, az);
      group.add(lantern);
      b.meshCount++;
      b.anims.oscillators.push({
        obj: lantern,
        axis: 'x',
        base: bx + lx,
        amp: 0.08,
        freq: 2.1,
        phase: lx + az,
        mode: 'position',
      });
    }
  }

  // 2. Colorful Striped-Awning Merchant Stalls on the Dry NW Market Plaza
  // Check river distance: at x=6..36, z=-40..-18, terrain is completely flat y=3!
  const awnings = [mats.awningRed, mats.awningBlue, mats.awningGreen];
  const stallConfigs: Array<{ x: number; z: number; rotY: number; awningIdx: number }> = [
    { x: 10, z: -34, rotY: 0, awningIdx: 0 },
    { x: 20, z: -36, rotY: 0, awningIdx: 1 },
    { x: 30, z: -34, rotY: 0, awningIdx: 2 },
    { x: 42, z: -28, rotY: -Math.PI * 0.35, awningIdx: 0 },
    { x: 8, z: -20, rotY: Math.PI * 0.5, awningIdx: 1 },
    { x: 18, z: -18, rotY: Math.PI, awningIdx: 2 },
  ];

  const stallPosts: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < stallConfigs.length; i++) {
    const s = stallConfigs[i]!;
    const groundY = Math.max(y, sampleTerrainHeight(s.x, s.z));
    const stallGroup = new THREE.Group();
    stallGroup.position.set(s.x, groundY, s.z);
    stallGroup.rotation.y = s.rotY;

    // Wooden merchant counter (destructible wood!)
    addBox(b, stallGroup, {
      x: 0,
      yBase: 0,
      z: 0,
      w: 5.2,
      h: 1.25,
      d: 2.2,
      mat: mats.woodPlank,
    });
    // Back shelf display
    addBox(b, stallGroup, {
      x: 0,
      yBase: 0,
      z: -1.1,
      w: 5.0,
      h: 2.6,
      d: 0.35,
      mat: mats.woodDark,
    });
    // Slanted colorful striped canvas awning canopy
    addBox(b, stallGroup, {
      x: 0,
      yBase: 3.1,
      z: 0.15,
      w: 5.8,
      h: 0.18,
      d: 3.6,
      mat: awnings[s.awningIdx]!,
      rotX: 0.22,
    });
    // Colorful market wares (apples/melons/cloth bundles) on counter
    for (let wIdx = 0; wIdx < 3; wIdx++) {
      addBox(b, stallGroup, {
        x: -1.6 + wIdx * 1.6,
        yBase: 1.25,
        z: 0.2,
        w: 0.9,
        h: 0.55,
        d: 0.85,
        mat: wIdx === 0 ? mats.barnRed : wIdx === 1 ? mats.hayGold : mats.tractorGreen,
      });
    }
    group.add(stallGroup);

    // 4 vertical corner posts batched into InstancedMesh
    for (const px of [-2.4, 2.4]) {
      for (const pz of [-1.0, 1.0]) {
        const cos = Math.cos(s.rotY);
        const sin = Math.sin(s.rotY);
        const wx = s.x + px * cos + pz * sin;
        const wz = s.z - px * sin + pz * cos;
        stallPosts.push({ x: wx, y: groundY + 1.7, z: wz });
      }
    }

    // Register stall counter collider (destructible wood!)
    const cid = `w03-market-stall-${i + 1}`;
    const cos = Math.abs(Math.cos(s.rotY));
    const sin = Math.abs(Math.sin(s.rotY));
    const halfW = (5.2 * cos + 2.4 * sin) * 0.5;
    const halfD = (5.2 * sin + 2.4 * cos) * 0.5;
    b.ctx.collisions.register({
      id: cid,
      tag: 'destructible_prop',
      destructible: true,
      hp: 130,
      maxHp: 130,
      material: 'wood',
      ownerWindow: 'w03',
      aabb: {
        minX: s.x - halfW,
        maxX: s.x + halfW,
        minY: groundY,
        maxY: groundY + 2.2,
        minZ: s.z - halfD,
        maxZ: s.z + halfD,
      },
    });
    b.colliderIds.push(cid);
    b.destructibles.push({ id: cid, object: stallGroup, destroyed: false });
  }
  addInstancedBoxes(b, group, 0.2, 3.4, 0.2, mats.woodDark, stallPosts, 'w03-market-stall-posts');

  // 3. Wooden Riverside Pier / Dock extending out over water (x = 12..18, z = -3..+5)
  const pierX = 14;
  const pierY = WATER_LEVEL + 1.6; // y = 0.1
  addBox(b, group, {
    id: 'w03-market-pier-deck',
    x: pierX,
    yBase: pierY - 0.3,
    z: 1.5,
    w: 5.4,
    h: 0.32,
    d: 10.5,
    mat: mats.woodPlank,
    collider: true,
  });
  for (const px of [pierX - 2.3, pierX + 2.3]) {
    for (const pz of [-2.8, 1.5, 5.8]) {
      addCylinder(b, group, {
        x: px,
        yBase: WATER_LEVEL - 2.6,
        z: pz,
        rTop: 0.24,
        rBot: 0.28,
        h: pierY + 0.9 - (WATER_LEVEL - 2.6),
        radialSegments: 6,
        mat: mats.woodDark,
      });
    }
  }
  // Wooden stairs descending from market bank (z = -9.5, y = 3) down onto the riverside pier (z = -3.8, y = 0.1)
  addStaircase(b, group, {
    idPrefix: 'w03-market-pier-stairs',
    startX: pierX,
    startY: pierY,
    startZ: -3.8,
    runLength: 6.2,
    riseHeight: y - pierY,
    width: 3.4,
    dir: '-z',
    steps: 8,
    mat: mats.woodPlank,
    railMat: mats.woodDark,
  });

  // 4. Moored Cartoon Rowboat / Ferry gently bobbing on WATER_LEVEL beside the pier!
  const boatPivot = new THREE.Group();
  boatPivot.name = 'w03-market-rowboat';
  boatPivot.position.set(pierX + 4.8, WATER_LEVEL + 0.22, 4.5);
  boatPivot.rotation.y = 0.35;
  // Boat hull, gunwales, wooden bench seats, oars & glowing bow lantern
  addBox(b, boatPivot, { x: 0, yBase: -0.25, z: 0, w: 2.3, h: 0.55, d: 5.2, mat: mats.boatBlue });
  addBox(b, boatPivot, { x: 0, yBase: 0.25, z: 0, w: 2.0, h: 0.16, d: 4.5, mat: mats.woodLight });
  addBox(b, boatPivot, { x: 0, yBase: 0.4, z: -0.9, w: 2.1, h: 0.22, d: 0.55, mat: mats.woodDark });
  addBox(b, boatPivot, { x: 0, yBase: 0.4, z: 0.9, w: 2.1, h: 0.22, d: 0.55, mat: mats.woodDark });
  // Pointed prow & lantern post
  const prowGeo = trackGeometry(b, new THREE.ConeGeometry(1.15, 1.5, 4));
  const prow = new THREE.Mesh(prowGeo, mats.barnWhite);
  prow.rotation.x = Math.PI * 0.5;
  prow.rotation.y = Math.PI * 0.25;
  prow.position.set(0, 0.15, 3.15);
  boatPivot.add(prow);
  b.meshCount++;
  const bowLanternGeo = trackGeometry(b, new THREE.SphereGeometry(0.24, 8, 8));
  const bowLantern = new THREE.Mesh(bowLanternGeo, mats.lanternWarm);
  bowLantern.position.set(0, 1.05, 2.5);
  boatPivot.add(bowLantern);
  b.meshCount++;
  group.add(boatPivot);

  b.anims.oscillators.push({
    obj: boatPivot,
    axis: 'y',
    base: WATER_LEVEL + 0.22,
    amp: 0.16,
    freq: 1.55,
    phase: 0.4,
    mode: 'position',
  });
  b.anims.oscillators.push({
    obj: boatPivot,
    axis: 'z',
    base: 0,
    amp: 0.06,
    freq: 1.15,
    phase: 1.2,
    mode: 'rotation',
  });

  // 5. Overhead Market Lantern Posts & Glowing String across plaza
  const postCoords: Array<[number, number]> = [
    [15, -27],
    [28, -27],
    [38, -19],
    [20, -13],
  ];
  for (let i = 0; i < postCoords.length; i++) {
    const [px, pz] = postCoords[i]!;
    addCylinder(b, group, {
      x: px,
      yBase: y,
      z: pz,
      rTop: 0.12,
      rBot: 0.16,
      h: 4.8,
      radialSegments: 6,
      mat: mats.woodDark,
    });
    const lGeo = trackGeometry(b, new THREE.SphereGeometry(0.34, 8, 8));
    const lMesh = new THREE.Mesh(lGeo, mats.lanternWarm);
    lMesh.position.set(px, y + 4.9, pz);
    group.add(lMesh);
    b.meshCount++;
    b.anims.flickers.push({ mesh: lMesh, baseScale: 1, phase: i * 1.4, speed: 3.8 });
  }

  // Overhead festoon lantern string arching across the market plaza between posts
  const festoonA = new THREE.Vector3(15, y + 4.7, -27);
  const festoonB = new THREE.Vector3(28, y + 4.7, -27);
  const stringLen = festoonA.distanceTo(festoonB);
  const wireMesh = new THREE.Mesh(
    trackGeometry(b, new THREE.CylinderGeometry(0.03, 0.03, stringLen, 5)),
    mats.rope,
  );
  wireMesh.position.copy(festoonA).lerp(festoonB, 0.5);
  wireMesh.rotation.z = Math.PI * 0.5;
  group.add(wireMesh);
  b.meshCount++;
  for (let i = 1; i <= 3; i++) {
    const lx = 15 + (13 * i) / 4;
    const bulb = new THREE.Mesh(trackGeometry(b, new THREE.SphereGeometry(0.24, 7, 7)), mats.lanternWarm);
    bulb.position.set(lx, y + 4.45 - Math.sin((i / 4) * Math.PI) * 0.35, -27);
    group.add(bulb);
    b.meshCount++;
    b.anims.flickers.push({ mesh: bulb, baseScale: 1, phase: i * 1.1, speed: 4.2 });
  }

  // 6. Destructible Crates & Barrels across market & SE bridge landing
  const crateSpots: Array<[number, number, boolean]> = [
    [16, -29, false],
    [17.5, -29, false],
    [26, -24, true],
    [27.4, -24.5, true],
    [34, -22, false],
    [24, 15, false],
    [33, 15, true],
    [14, -1, false],
  ];
  for (let i = 0; i < crateSpots.length; i++) {
    const [cx, cz, isBarrel] = crateSpots[i]!;
    const cy = Math.abs(cz - -1) < 0.5 && cx === 14 ? pierY : Math.max(y, sampleTerrainHeight(cx, cz));
    if (isBarrel) {
      addCylinder(b, group, {
        id: `w03-market-barrel-${i + 1}`,
        x: cx,
        yBase: cy,
        z: cz,
        rTop: 0.52,
        rBot: 0.55,
        h: 1.25,
        radialSegments: 9,
        mat: mats.woodDark,
        collider: true,
        destructible: true,
        hp: 70,
        material: 'wood',
      });
    } else {
      addBox(b, group, {
        id: `w03-market-crate-${i + 1}`,
        x: cx,
        yBase: cy,
        z: cz,
        w: 1.25,
        h: 1.25,
        d: 1.25,
        mat: mats.woodPlank,
        collider: true,
        destructible: true,
        hp: 80,
        material: 'wood',
      });
    }
  }

  // 7. River Market Loot Anchors
  registerLoot(b, 'w03-market-chest-plaza', 'river_market', 20, y + 0.6, -32.5, 'chest');
  registerLoot(b, 'w03-market-chest-pier', 'river_market', pierX, pierY + 0.4, 4.5, 'chest');
  registerLoot(b, 'w03-market-floor-bridge', 'river_market', bx, y + 2.0, 2.5, 'floor');
  registerLoot(b, 'w03-market-floor-stalls', 'river_market', 36, y + 0.6, -24, 'floor');
  registerLoot(b, 'w03-market-floor-se-bank', 'river_market', 28, y + 0.6, 17, 'floor');
}
