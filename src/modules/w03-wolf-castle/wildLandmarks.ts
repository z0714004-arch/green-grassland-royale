import * as THREE from 'three';
import { POI_BY_ID } from '@contracts/index';
import {
  addBox,
  addCylinder,
  addInstancedCones,
  addLaunchPad,
  addStaircase,
  addWallWithDoorway,
  addZipline,
  getOrCreatePoiGroup,
  registerLoot,
  trackGeometry,
  type W03BuildContext,
  type W03Materials,
} from './castleUtils';

/**
 * M4: 3 Wild Tactical Landmarks across 青青草原:
 * 1) 蘑菇森林营地 (mushroom_camp): (185, 10, -190), bounds [130..240] x [-245..-135]
 * 2) 狼族前哨站 (wolf_outpost): (50, 14, 260), bounds [5..95] x [215..305]
 * 3) 悬崖瞭望台 (cliff_observatory): (-30, 30, -285), bounds [-75..15] x [-330..-240]
 */
export function buildWildLandmarks(b: W03BuildContext, mats: W03Materials): void {
  buildMushroomCamp(b, mats);
  buildWolfOutpost(b, mats);
  buildCliffObservatory(b, mats);
}

// =============================================================================
// 1. 蘑菇森林营地 (Mushroom Forest Camp)
// =============================================================================
function buildMushroomCamp(b: W03BuildContext, mats: W03Materials): void {
  const poi = POI_BY_ID.mushroom_camp;
  const group = getOrCreatePoiGroup(b, 'mushroom_camp');
  const cx = poi.center.x; // 185
  const y = poi.targetElevation; // 10
  const cz = poi.center.z; // -190

  // 4 Giant Multi-Level Walk-On Spotted Mushrooms
  const mushrooms: Array<{
    id: string;
    x: number;
    z: number;
    stemH: number;
    stemR: number;
    capR: number;
    capMat: THREE.Material;
  }> = [
    { id: 'west', x: cx - 17, z: cz, stemH: 6.2, stemR: 2.1, capR: 7.2, capMat: mats.mushCapRed },
    { id: 'north', x: cx + 1, z: cz - 17, stemH: 9.2, stemR: 2.5, capR: 8.0, capMat: mats.mushCapPurple },
    { id: 'east', x: cx + 19, z: cz + 2, stemH: 7.4, stemR: 2.2, capR: 7.0, capMat: mats.mushCapAmber },
    { id: 'south', x: cx - 1, z: cz + 17, stemH: 5.0, stemR: 1.9, capR: 6.4, capMat: mats.mushCapRed },
  ];

  // Collect all decorative white mushroom cap spots for a single InstancedMesh!
  const spotGeo = trackGeometry(b, new THREE.CylinderGeometry(0.65, 0.72, 0.22, 8));
  const spotPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];

  for (const m of mushrooms) {
    // Cream cylindrical mushroom stem with collider
    addCylinder(b, group, {
      id: `w03-mush-stem-${m.id}`,
      x: m.x,
      yBase: y,
      z: m.z,
      rTop: m.stemR * 0.85,
      rBot: m.stemR * 1.15,
      h: m.stemH,
      radialSegments: 10,
      mat: mats.mushStem,
      collider: true,
    });

    // Colorful flattened-dome mushroom cap (wide walk-on canopy!)
    const capBottomY = y + m.stemH - 0.5;
    addCylinder(b, group, {
      id: `w03-mush-cap-${m.id}`,
      x: m.x,
      yBase: capBottomY,
      z: m.z,
      rTop: m.capR * 0.84,
      rBot: m.capR,
      h: 1.5,
      radialSegments: 14,
      mat: m.capMat,
      collider: true,
    });
    // Underside gills ring
    addCylinder(b, group, {
      x: m.x,
      yBase: capBottomY - 0.25,
      z: m.z,
      rTop: m.capR * 0.92,
      rBot: m.stemR * 0.9,
      h: 0.45,
      radialSegments: 12,
      mat: mats.mushStem,
      castShadow: false,
    });

    // Walkable timber treehouse deck perched squarely on top of the mushroom cap
    const deckY = capBottomY + 1.5;
    addBox(b, group, {
      id: `w03-mush-deck-${m.id}`,
      x: m.x,
      yBase: deckY - 0.25,
      z: m.z,
      w: m.capR * 1.15,
      h: 0.3,
      d: m.capR * 1.15,
      mat: mats.woodPlank,
      collider: true,
    });

    // Glowing spore lantern on each mushroom treehouse
    addCylinder(b, group, {
      x: m.x + m.capR * 0.42,
      yBase: deckY,
      z: m.z - m.capR * 0.42,
      rTop: 0.12,
      rBot: 0.15,
      h: 2.6,
      radialSegments: 6,
      mat: mats.woodDark,
    });
    const sporeGeo = trackGeometry(b, new THREE.SphereGeometry(0.38, 8, 8));
    const spore = new THREE.Mesh(sporeGeo, mats.mushCapBounce);
    spore.position.set(m.x + m.capR * 0.42, deckY + 2.8, m.z - m.capR * 0.42);
    group.add(spore);
    b.meshCount++;
    b.anims.flickers.push({ mesh: spore, baseScale: 1, phase: m.x * 0.1, speed: 3.4 });

    // Record decorative white mushroom spots around the cap rim
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2 + m.stemH;
      const dist = m.capR * 0.72;
      spotPositions.push({
        x: m.x + Math.cos(a) * dist,
        y: capBottomY + 1.48,
        z: m.z + Math.sin(a) * dist,
        scale: 0.8 + (s % 2) * 0.35,
      });
    }
  }

  // Batch all mushroom cap white spots into ONE InstancedMesh!
  const spotInst = new THREE.InstancedMesh(spotGeo, mats.mushSpot, spotPositions.length);
  spotInst.name = 'w03-mush-spots';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < spotPositions.length; i++) {
    const sp = spotPositions[i]!;
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.scale.set(sp.scale, 1, sp.scale);
    dummy.updateMatrix();
    spotInst.setMatrixAt(i, dummy.matrix);
  }
  spotInst.instanceMatrix.needsUpdate = true;
  group.add(spotInst);
  b.instancedMeshCount++;

  // Walkable Rope Skybridges connecting the 4 Giant Mushroom Caps!
  const bridges: Array<{ id: string; from: [number, number, number]; to: [number, number, number] }> = [
    { id: 's-w', from: [cx - 1, y + 6.0, cz + 17], to: [cx - 17, y + 7.2, cz] },
    { id: 'w-n', from: [cx - 17, y + 7.2, cz], to: [cx + 1, y + 10.2, cz - 17] },
    { id: 'n-e', from: [cx + 1, y + 10.2, cz - 17], to: [cx + 19, y + 8.4, cz + 2] },
  ];
  for (const br of bridges) {
    const [x1, y1, z1] = br.from;
    const [x2, y2, z2] = br.to;
    const steps = 10;
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    const totalLen = Math.hypot(x2 - x1, z2 - z1);
    const plankStep = totalLen / steps;

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      // Subtle natural rope bridge sag
      const sag = Math.sin(t * Math.PI) * 0.45;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t - sag;
      const pz = z1 + (z2 - z1) * t;
      addBox(b, group, {
        id: `w03-mush-bridge-${br.id}-${i}`,
        x: px,
        yBase: py - 0.22,
        z: pz,
        w: 2.6,
        h: 0.24,
        d: plankStep * 0.92,
        mat: mats.woodPlank,
        rotY: yaw,
        collider: true,
      });
    }
    // Side suspension ropes
    const ropeLen = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    for (const side of [-1.25, 1.25]) {
      const perpX = Math.cos(yaw) * side;
      const perpZ = -Math.sin(yaw) * side;
      const aVec = new THREE.Vector3(x1 + perpX, y1 + 1.05, z1 + perpZ);
      const bVec = new THREE.Vector3(x2 + perpX, y2 + 1.05, z2 + perpZ);
      const ropeGeo = trackGeometry(b, new THREE.CylinderGeometry(0.06, 0.06, ropeLen, 5));
      const rope = new THREE.Mesh(ropeGeo, mats.rope);
      rope.position.copy(aVec).lerp(bVec, 0.5);
      rope.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        bVec.clone().sub(aVec).normalize(),
      );
      group.add(rope);
      b.meshCount++;
    }
  }

  // Climbable wooden access stairs up to South Mushroom Cap (y=10 -> y=16.0)
  addStaircase(b, group, {
    idPrefix: 'w03-mush-access-stairs',
    startX: cx + 7.5,
    startY: y,
    startZ: cz + 17,
    runLength: 6.5,
    riseHeight: 6.0,
    width: 2.2,
    dir: '-x',
    steps: 14,
    mat: mats.woodPlank,
    railMat: mats.woodDark,
  });

  // Central Campfire Ring with flickering fire & wooden log benches
  addCylinder(b, group, {
    x: cx,
    yBase: y,
    z: cz,
    rTop: 1.8,
    rBot: 2.1,
    h: 0.45,
    radialSegments: 10,
    mat: mats.rockDark,
  });
  const campFlameGeo = trackGeometry(b, new THREE.ConeGeometry(0.95, 2.0, 7));
  const campFlame = new THREE.Mesh(campFlameGeo, mats.fireGlow);
  campFlame.position.set(cx, y + 1.35, cz);
  group.add(campFlame);
  b.meshCount++;
  b.anims.flickers.push({ mesh: campFlame, baseScale: 1, phase: 0.2, speed: 6.8 });

  // 4 Log Benches around campfire (destructible wood!)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const lx = cx + Math.cos(a) * 4.5;
    const lz = cz + Math.sin(a) * 4.5;
    addBox(b, group, {
      id: `w03-mush-bench-${i + 1}`,
      x: lx,
      yBase: y,
      z: lz,
      w: 2.8,
      h: 0.65,
      d: 0.75,
      mat: mats.woodDark,
      rotY: -a + Math.PI * 0.5,
      collider: true,
      destructible: true,
      hp: 65,
      material: 'wood',
    });
  }

  // 3 Colorful A-Frame Scout Tents around the clearing
  const tents: Array<[number, number, number, boolean]> = [
    [cx - 14, cz - 14, 0.7, true],
    [cx + 15, cz - 13, -0.8, false],
    [cx + 12, cz + 15, -2.2, true],
  ];
  for (let i = 0; i < tents.length; i++) {
    const [tx, tz, rot, isBlue] = tents[i]!;
    const tentGeo = trackGeometry(b, new THREE.ConeGeometry(3.2, 3.3, 4));
    const tent = new THREE.Mesh(tentGeo, isBlue ? mats.tentCanvas : mats.tentOrange);
    tent.position.set(tx, y + 1.65, tz);
    tent.rotation.y = rot;
    tent.castShadow = true;
    tent.receiveShadow = true;
    group.add(tent);
    b.meshCount++;
    const tid = `w03-mush-tent-${i + 1}`;
    b.ctx.collisions.register({
      id: tid,
      tag: 'destructible_prop',
      destructible: true,
      hp: 90,
      maxHp: 90,
      material: 'wood',
      ownerWindow: 'w03',
      aabb: {
        minX: tx - 2.3,
        maxX: tx + 2.3,
        minY: y,
        maxY: y + 3.2,
        minZ: tz - 2.3,
        maxZ: tz + 2.3,
      },
    });
    b.colliderIds.push(tid);
    b.destructibles.push({ id: tid, object: tent, destroyed: false });
  }

  // Instanced glowing mini fairy-mushrooms clustered around the clearing (0 extra draw-call overhead)
  const miniCaps: Array<{ x: number; y: number; z: number; scale?: number }> = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rad = 7.5 + (i % 3) * 3.8;
    miniCaps.push({
      x: cx + Math.cos(a) * rad,
      y: y + 0.55,
      z: cz + Math.sin(a) * rad,
      scale: 0.75 + (i % 3) * 0.25,
    });
  }
  addInstancedCones(b, group, 0.52, 0.6, 8, mats.mushCapBounce, miniCaps, 'w03-mush-mini-glow');

  // 3 Bouncy Cyan Glowing Mushroom Launch Pads!
  const bouncePads: Array<{ id: string; pos: [number, number, number]; imp: [number, number, number] }> = [
    { id: 'w03-pad-mush-ground-w', pos: [cx - 8, y, cz + 4], imp: [-7, 17, -3] },
    { id: 'w03-pad-mush-ground-e', pos: [cx + 9, y, cz - 2], imp: [8, 18, 2] },
    { id: 'w03-pad-mush-top-n', pos: [cx + 1, y + 10.2, cz - 17], imp: [-16, 22, 10] },
  ];
  for (const pad of bouncePads) {
    // Glowing bouncy mushroom cap visual + launch pad registration
    addCylinder(b, group, {
      x: pad.pos[0],
      yBase: pad.pos[1],
      z: pad.pos[2],
      rTop: 0.75,
      rBot: 0.9,
      h: 0.65,
      radialSegments: 8,
      mat: mats.mushStem,
    });
    const cap = addCylinder(b, group, {
      x: pad.pos[0],
      yBase: pad.pos[1] + 0.6,
      z: pad.pos[2],
      rTop: 1.85,
      rBot: 2.1,
      h: 0.45,
      radialSegments: 12,
      mat: mats.mushCapBounce,
    });
    b.anims.bounceCaps.push({ mesh: cap, baseY: pad.pos[1] + 0.82, phase: pad.pos[0] * 0.2 });

    b.ctx.launchPads.push({
      id: pad.id,
      position: { x: pad.pos[0], y: pad.pos[1] + 0.8, z: pad.pos[2] },
      impulse: { x: pad.imp[0], y: pad.imp[1], z: pad.imp[2] },
      ownerWindow: 'w03',
    });
  }

  // Tactical zipline from Tall North Mushroom Cap toward River Market!
  addZipline(
    b,
    group,
    mats,
    'w03-zipline-mushroom-to-market',
    { x: cx - 2, y: y + 12.6, z: cz - 14 },
    { x: 42, y: 6.2, z: -32 },
  );

  // Mushroom Camp Loot Anchors
  registerLoot(b, 'w03-mush-chest-north-cap', 'mushroom_camp', cx + 3.0, y + 10.6, cz - 19.0, 'chest');
  registerLoot(b, 'w03-mush-chest-west-cap', 'mushroom_camp', cx - 17, y + 7.6, cz, 'chest');
  registerLoot(b, 'w03-mush-floor-east-cap', 'mushroom_camp', cx + 19, y + 8.8, cz + 2, 'floor');
  registerLoot(b, 'w03-mush-floor-south-cap', 'mushroom_camp', cx - 1, y + 6.4, cz + 17, 'floor');
  registerLoot(b, 'w03-mush-floor-campfire', 'mushroom_camp', cx + 3.5, y + 0.5, cz + 3.5, 'floor');
  registerLoot(b, 'w03-mush-floor-tent', 'mushroom_camp', cx - 12, y + 0.5, cz - 11, 'floor');
}

// =============================================================================
// 2. 狼族前哨站 (Wolf Outpost)
// =============================================================================
function buildWolfOutpost(b: W03BuildContext, mats: W03Materials): void {
  const poi = POI_BY_ID.wolf_outpost;
  const group = getOrCreatePoiGroup(b, 'wolf_outpost');
  const cx = poi.center.x; // 50
  const y = poi.targetElevation; // 14
  const cz = poi.center.z; // 260

  // 1. Enterable Fortified Iron-Spike Bunker at (50, 14, 264)
  const bx = cx;
  const bz = cz + 4; // 264
  const bw = 16;
  const bd = 12;
  const bh = 5.4;
  const t = 1.0;

  addBox(b, group, {
    id: 'w03-outpost-bunker-floor',
    x: bx,
    yBase: y - 0.1,
    z: bz,
    w: bw,
    h: 0.3,
    d: bd,
    mat: mats.castleDarkStone,
    collider: true,
    castShadow: false,
  });
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-outpost-bunker-n',
    x: bx,
    yBase: y,
    z: bz - bd * 0.5 + t * 0.5,
    length: bw,
    height: bh,
    thickness: t,
    axis: 'x',
    doorWidth: 3.6,
    doorHeight: 3.6,
    mat: mats.bunkerSteel,
    trimMat: mats.ironDark,
  });
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-outpost-bunker-e',
    x: bx + bw * 0.5 - t * 0.5,
    yBase: y,
    z: bz,
    length: bd - t * 2,
    height: bh,
    thickness: t,
    axis: 'z',
    doorWidth: 3.4,
    doorHeight: 3.6,
    mat: mats.bunkerSteel,
    trimMat: mats.ironDark,
  });
  addBox(b, group, {
    id: 'w03-outpost-bunker-s',
    x: bx,
    yBase: y,
    z: bz + bd * 0.5 - t * 0.5,
    w: bw,
    h: bh,
    d: t,
    mat: mats.bunkerSteel,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-outpost-bunker-w',
    x: bx - bw * 0.5 + t * 0.5,
    yBase: y,
    z: bz,
    w: t,
    h: bh,
    d: bd - t * 2,
    mat: mats.bunkerSteel,
    collider: true,
  });
  // Reinforced bunker roof + low parapet cover
  addBox(b, group, {
    id: 'w03-outpost-bunker-roof',
    x: bx,
    yBase: y + bh,
    z: bz,
    w: bw + 1.0,
    h: 0.55,
    d: bd + 1.0,
    mat: mats.ironDark,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-outpost-bunker-parapet-n',
    x: bx,
    yBase: y + bh + 0.55,
    z: bz - bd * 0.5,
    w: bw + 0.8,
    h: 1.15,
    d: 0.6,
    mat: mats.bunkerSteel,
    collider: true,
  });
  // Climbable exterior steel stairs up to bunker roof
  addStaircase(b, group, {
    idPrefix: 'w03-outpost-bunker-stairs',
    startX: bx - 4.0,
    startY: y,
    startZ: bz + bd * 0.5 + 1.8,
    runLength: 9.5,
    riseHeight: bh + 0.55,
    width: 2.2,
    dir: '+x',
    steps: 14,
    mat: mats.ironSteel,
    railMat: mats.ironDark,
  });

  // Interior Tactical War-Map Table inside Bunker (glowing grassland radar tabletop!)
  addBox(b, group, {
    id: 'w03-outpost-warmap-table',
    x: bx,
    yBase: y + 0.2,
    z: bz,
    w: 3.4,
    h: 1.0,
    d: 2.2,
    mat: mats.ironDark,
    collider: true,
    destructible: true,
    hp: 100,
    material: 'metal',
  });
  addBox(b, group, {
    x: bx,
    yBase: y + 1.2,
    z: bz,
    w: 2.8,
    h: 0.12,
    d: 1.6,
    mat: mats.teslaCyan,
    castShadow: false,
  });

  // Waving Wolf Outpost Flagpole on Bunker Roof
  addCylinder(b, group, {
    x: bx - 6.5,
    yBase: y + bh + 0.55,
    z: bz + 4.5,
    rTop: 0.1,
    rBot: 0.14,
    h: 5.5,
    radialSegments: 6,
    mat: mats.ironSteel,
  });
  const outpostFlag = new THREE.Mesh(trackGeometry(b, new THREE.BoxGeometry(2.2, 1.2, 0.08)), mats.bannerRed);
  outpostFlag.position.set(bx - 5.4, y + bh + 5.2, bz + 4.5);
  group.add(outpostFlag);
  b.meshCount++;
  b.anims.oscillators.push({
    obj: outpostFlag,
    axis: 'y',
    base: 0,
    amp: 0.24,
    freq: 2.8,
    phase: 0.7,
    mode: 'rotation',
  });

  // Ring of defensive iron spikes around bunker roof & outer perimeter (InstancedMesh!)
  const outpostSpikes: Array<{ x: number; y: number; z: number; rotX?: number; rotZ?: number; scale?: number }> = [];
  for (let x = bx - 7.5; x <= bx + 7.5; x += 2.5) {
    outpostSpikes.push({ x, y: y + bh + 2.2, z: bz - bd * 0.5 });
    outpostSpikes.push({ x, y: y + 1.3, z: cz - 16, rotX: -0.45, scale: 1.35 });
  }
  addInstancedCones(b, group, 0.28, 1.25, 5, mats.ironDark, outpostSpikes, 'w03-outpost-spikes');

  // 2. Tall Rotating Radar Mast at (36, 14, 252)
  const rx = cx - 14; // 36
  const rz = cz - 8; // 252
  addCylinder(b, group, {
    id: 'w03-outpost-radar-mast',
    x: rx,
    yBase: y,
    z: rz,
    rTop: 0.65,
    rBot: 1.4,
    h: 13.5,
    radialSegments: 6,
    mat: mats.ironSteel,
    collider: true,
  });
  const radarPivot = new THREE.Group();
  radarPivot.name = 'w03-outpost-radar-pivot';
  radarPivot.position.set(rx, y + 14.0, rz);
  const dishGeo = trackGeometry(b, new THREE.CylinderGeometry(2.8, 0.8, 1.1, 12, 1, true));
  const dish = new THREE.Mesh(dishGeo, mats.obsWhite);
  dish.rotation.z = Math.PI * 0.38;
  dish.position.set(1.0, 0.4, 0);
  radarPivot.add(dish);
  b.meshCount++;
  const beaconGeo = trackGeometry(b, new THREE.SphereGeometry(0.45, 8, 8));
  const beacon = new THREE.Mesh(beaconGeo, mats.wolfEyeGlow);
  beacon.position.set(0, 1.8, 0);
  radarPivot.add(beacon);
  b.meshCount++;
  group.add(radarPivot);
  b.anims.spinners.push({ obj: radarPivot, axis: 'y', speed: 1.15 });

  // 3. Tactical Watchtower / Zipline Landing Deck at (64, 14, 246)
  const wx = cx + 14; // 64
  const wz = cz - 14; // 246
  for (const sx of [-2.4, 2.4]) {
    for (const sz of [-2.4, 2.4]) {
      addBox(b, group, {
        id: `w03-outpost-tower-leg-${sx > 0 ? 'e' : 'w'}-${sz > 0 ? 's' : 'n'}`,
        x: wx + sx,
        yBase: y,
        z: wz + sz,
        w: 0.5,
        h: 7.2,
        d: 0.5,
        mat: mats.ironDark,
        collider: true,
      });
    }
  }
  addBox(b, group, {
    id: 'w03-outpost-tower-deck',
    x: wx,
    yBase: y + 7.0,
    z: wz,
    w: 6.4,
    h: 0.4,
    d: 6.4,
    mat: mats.bunkerSteel,
    collider: true,
  });
  addStaircase(b, group, {
    idPrefix: 'w03-outpost-tower-stairs',
    startX: wx,
    startY: y,
    startZ: wz + 11.5,
    runLength: 8.6,
    riseHeight: 7.2,
    width: 2.0,
    dir: '-z',
    steps: 16,
    mat: mats.ironSteel,
    railMat: mats.ironDark,
  });

  // 4. Open Vehicle Garage Canopy at (34, 14, 274)
  const gx = cx - 16; // 34
  const gz = cz + 14; // 274
  addBox(b, group, {
    id: 'w03-outpost-vehicle-pad',
    x: gx,
    yBase: y - 0.05,
    z: gz,
    w: 10.5,
    h: 0.25,
    d: 8.5,
    mat: mats.castleDarkStone,
    collider: true,
    castShadow: false,
  });
  addBox(b, group, {
    id: 'w03-outpost-garage-roof',
    x: gx,
    yBase: y + 4.4,
    z: gz,
    w: 10.8,
    h: 0.4,
    d: 8.8,
    mat: mats.bunkerSteel,
    collider: true,
  });
  for (const sx of [-4.8, 4.8]) {
    for (const sz of [-3.8, 3.8]) {
      addCylinder(b, group, {
        x: gx + sx,
        yBase: y,
        z: gz + sz,
        rTop: 0.22,
        rBot: 0.25,
        h: 4.4,
        radialSegments: 6,
        mat: mats.ironDark,
      });
    }
  }

  // 5. Sandbag Barricades & Destructible Red Fuel Barrels along the North Front
  const barricades: Array<[number, number, number]> = [
    [cx - 10, cz - 14, 0],
    [cx, cz - 16, 0],
    [cx + 9, cz - 14, 0.2],
    [cx + 18, cz + 4, Math.PI * 0.5],
  ];
  for (let i = 0; i < barricades.length; i++) {
    const [sx, sz, rot] = barricades[i]!;
    addBox(b, group, {
      id: `w03-outpost-sandbag-${i + 1}`,
      x: sx,
      yBase: y,
      z: sz,
      w: 5.5,
      h: 1.35,
      d: 1.2,
      mat: mats.sandbag,
      rotY: rot,
      collider: true,
      destructible: true,
      hp: 150,
      material: 'stone',
    });
  }
  const barrels: Array<[number, number]> = [
    [cx - 6, cz - 8],
    [cx - 4.7, cz - 8.4],
    [cx + 11, cz + 6],
    [cx + 12.2, cz + 6.5],
    [gx + 6.5, gz - 2.5],
  ];
  for (let i = 0; i < barrels.length; i++) {
    const [fx, fz] = barrels[i]!;
    addCylinder(b, group, {
      id: `w03-outpost-barrel-${i + 1}`,
      x: fx,
      yBase: y,
      z: fz,
      rTop: 0.5,
      rBot: 0.52,
      h: 1.35,
      radialSegments: 10,
      mat: mats.barrelRed,
      collider: true,
      destructible: true,
      hp: 65,
      material: 'metal',
    });
  }

  // Wolf Outpost Loot & Vehicle Anchors
  registerLoot(b, 'w03-outpost-chest-bunker', 'wolf_outpost', bx, y + 0.6, bz, 'chest');
  registerLoot(b, 'w03-outpost-chest-roof', 'wolf_outpost', bx + 4.5, y + bh + 0.9, bz, 'chest');
  registerLoot(b, 'w03-outpost-floor-watchtower', 'wolf_outpost', wx, y + 7.7, wz, 'floor');
  registerLoot(b, 'w03-outpost-floor-trench', 'wolf_outpost', cx, y + 0.6, cz - 13, 'floor');
  registerLoot(b, 'w03-outpost-vehicle-pad', 'wolf_outpost', gx, y + 0.6, gz, 'vehicle');
}

// =============================================================================
// 3. 悬崖瞭望台 (Cliff Observatory)
// =============================================================================
function buildCliffObservatory(b: W03BuildContext, mats: W03Materials): void {
  const poi = POI_BY_ID.cliff_observatory;
  const group = getOrCreatePoiGroup(b, 'cliff_observatory');
  const cx = poi.center.x; // -30
  const y = poi.targetElevation; // 30
  const cz = poi.center.z; // -285

  // 1. Enterable White & Brass Observatory Hall at (-30, 30, -290)
  const ox = cx; // -30
  const oz = cz - 5; // -290
  const ow = 16;
  const od = 16;
  const oh = 7.4;
  const t = 1.0;

  addBox(b, group, {
    id: 'w03-obs-floor',
    x: ox,
    yBase: y - 0.1,
    z: oz,
    w: ow,
    h: 0.35,
    d: od,
    mat: mats.obsWhite,
    collider: true,
    castShadow: false,
  });
  // South doorway opens directly onto the dramatic Glass Skywalk Deck!
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-obs-wall-s',
    x: ox,
    yBase: y,
    z: oz + od * 0.5 - t * 0.5,
    length: ow,
    height: oh,
    thickness: t,
    axis: 'x',
    doorWidth: 4.8,
    doorHeight: 4.2,
    mat: mats.obsWhite,
    trimMat: mats.brass,
  });
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-obs-wall-e',
    x: ox + ow * 0.5 - t * 0.5,
    yBase: y,
    z: oz,
    length: od - t * 2,
    height: oh,
    thickness: t,
    axis: 'z',
    doorWidth: 3.6,
    doorHeight: 4.0,
    mat: mats.obsWhite,
    trimMat: mats.brass,
  });
  addBox(b, group, {
    id: 'w03-obs-wall-n',
    x: ox,
    yBase: y,
    z: oz - od * 0.5 + t * 0.5,
    w: ow,
    h: oh,
    d: t,
    mat: mats.obsWhite,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-obs-wall-w',
    x: ox - ow * 0.5 + t * 0.5,
    yBase: y,
    z: oz,
    w: t,
    h: oh,
    d: od - t * 2,
    mat: mats.obsWhite,
    collider: true,
  });

  // Interior brass astrolabe pedestal in center of hall
  addCylinder(b, group, {
    id: 'w03-obs-astrolabe-base',
    x: ox,
    yBase: y + 0.25,
    z: oz,
    rTop: 1.4,
    rBot: 1.8,
    h: 1.5,
    radialSegments: 10,
    mat: mats.obsBlue,
    collider: true,
  });
  const astroPivot = new THREE.Group();
  astroPivot.position.set(ox, y + 3.0, oz);
  const ring1 = new THREE.Mesh(trackGeometry(b, new THREE.TorusGeometry(1.2, 0.09, 6, 18)), mats.brass);
  const ring2 = new THREE.Mesh(trackGeometry(b, new THREE.TorusGeometry(0.9, 0.08, 6, 16)), mats.brass);
  ring2.rotation.x = Math.PI * 0.45;
  astroPivot.add(ring1, ring2);
  b.meshCount += 2;
  group.add(astroPivot);
  b.anims.spinners.push({ obj: astroPivot, axis: 'y', speed: 0.9 });

  // Upper Observatory Observation Deck (y = 37.4) + Climbable Exterior Stairs
  addBox(b, group, {
    id: 'w03-obs-upper-deck',
    x: ox,
    yBase: y + oh,
    z: oz,
    w: ow + 2.4,
    h: 0.45,
    d: od + 2.4,
    mat: mats.obsBlue,
    collider: true,
  });
  addStaircase(b, group, {
    idPrefix: 'w03-obs-stairs',
    startX: ox + ow * 0.5 + 2.6,
    startY: y,
    startZ: oz + 6.5,
    runLength: 13.0,
    riseHeight: oh + 0.45,
    width: 2.2,
    dir: '-z',
    steps: 18,
    mat: mats.obsWhite,
    railMat: mats.brass,
  });

  // 2. Rotating Brass & White Cartoon Telescope Dome perched on Upper Deck!
  const domePivot = new THREE.Group();
  domePivot.name = 'w03-obs-telescope-dome';
  domePivot.position.set(ox, y + oh + 0.45, oz);

  const domeGeo = trackGeometry(b, new THREE.SphereGeometry(6.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const domeMesh = new THREE.Mesh(domeGeo, mats.obsWhite);
  domeMesh.castShadow = true;
  domePivot.add(domeMesh);
  b.meshCount++;

  // Blue equatorial trim ring around dome base
  const trimGeo = trackGeometry(b, new THREE.TorusGeometry(6.8, 0.35, 8, 20));
  const trimMesh = new THREE.Mesh(trimGeo, mats.brass);
  trimMesh.rotation.x = Math.PI * 0.5;
  trimMesh.position.y = 0.25;
  domePivot.add(trimMesh);
  b.meshCount++;

  // Dark viewing slit stripe
  const slitGeo = trackGeometry(b, new THREE.BoxGeometry(1.9, 6.2, 7.2));
  const slit = new THREE.Mesh(slitGeo, mats.ironDark);
  slit.position.set(0, 3.2, 3.2);
  domePivot.add(slit);
  b.meshCount++;

  // Giant Protruding Brass Telescope Tube sweeping over 青青草原!
  const tubeGeo = trackGeometry(b, new THREE.CylinderGeometry(1.15, 0.8, 9.8, 12));
  const tube = new THREE.Mesh(tubeGeo, mats.brass);
  tube.rotation.x = 1.05;
  tube.position.set(0, 4.4, 5.6);
  tube.castShadow = true;
  domePivot.add(tube);
  b.meshCount++;

  // Glowing cyan objective lens at tip of telescope
  const lensGeo = trackGeometry(b, new THREE.CylinderGeometry(1.05, 1.05, 0.16, 12));
  const lens = new THREE.Mesh(lensGeo, mats.glassCyan);
  lens.rotation.x = 1.05;
  lens.position.set(0, 6.85, 9.85);
  domePivot.add(lens);
  b.meshCount++;

  group.add(domePivot);
  // Slow majestic observatory dome rotation sweeping across Goat Village & Wolf Castle
  b.anims.oscillators.push({
    obj: domePivot,
    axis: 'y',
    base: 0,
    amp: 0.72,
    freq: 0.22,
    phase: 0.5,
    mode: 'rotation',
  });

  // 3. Dramatic Cantilevered Glass Skywalk Deck overlooking entire 青青草原!
  // Extends southward from z = -282 out to z = -252 (strictly inside reservedBounds [-330..-240])
  const skyZCenter = -267;
  const skyLen = 30;
  const skyW = 7.6;
  // Translucent walkable cyan glass floor
  addBox(b, group, {
    id: 'w03-obs-skywalk-glass',
    x: ox,
    yBase: y - 0.15,
    z: skyZCenter,
    w: skyW - 0.8,
    h: 0.3,
    d: skyLen,
    mat: mats.glassCyan,
    collider: true,
    castShadow: false,
  });
  // Steel side I-beams + glass safety railings
  for (const side of [-1, 1]) {
    addBox(b, group, {
      id: `w03-obs-skywalk-beam-${side > 0 ? 'e' : 'w'}`,
      x: ox + side * (skyW * 0.5 - 0.2),
      yBase: y - 0.5,
      z: skyZCenter,
      w: 0.5,
      h: 0.65,
      d: skyLen,
      mat: mats.obsBlue,
      collider: true,
    });
    addBox(b, group, {
      id: `w03-obs-skywalk-rail-${side > 0 ? 'e' : 'w'}`,
      x: ox + side * (skyW * 0.5 - 0.15),
      yBase: y + 0.15,
      z: skyZCenter,
      w: 0.18,
      h: 1.1,
      d: skyLen,
      mat: mats.glassCyan,
      collider: true,
      castShadow: false,
    });
    // Angled steel cantilever support struts under skywalk
    const strutGeo = trackGeometry(b, new THREE.BoxGeometry(0.45, 0.45, 18));
    const strut = new THREE.Mesh(strutGeo, mats.ironSteel);
    strut.position.set(ox + side * 2.8, y - 4.4, -264);
    strut.rotation.x = 0.48;
    group.add(strut);
    b.meshCount++;
  }
  // Panoramic glass tip observation balcony railing + twin Brass Spyglass Viewers!
  addBox(b, group, {
    id: 'w03-obs-skywalk-tip-rail',
    x: ox,
    yBase: y + 0.15,
    z: -252.1,
    w: skyW,
    h: 1.05,
    d: 0.22,
    mat: mats.brass,
    collider: true,
  });
  for (const sx of [-2.0, 2.0]) {
    addCylinder(b, group, {
      x: ox + sx,
      yBase: y + 0.15,
      z: -253.0,
      rTop: 0.1,
      rBot: 0.16,
      h: 1.35,
      radialSegments: 6,
      mat: mats.ironDark,
    });
    const spy = new THREE.Mesh(trackGeometry(b, new THREE.CylinderGeometry(0.14, 0.1, 0.9, 8)), mats.brass);
    spy.rotation.x = Math.PI * 0.44;
    spy.position.set(ox + sx, y + 1.55, -252.85);
    group.add(spy);
    b.meshCount++;
  }

  // Destructible equipment crates on West terrace
  for (let i = 0; i < 3; i++) {
    addBox(b, group, {
      id: `w03-obs-crate-${i + 1}`,
      x: ox - 14.5 + i * 1.8,
      yBase: y,
      z: oz + 6.5,
      w: 1.35,
      h: 1.35,
      d: 1.35,
      mat: mats.obsBlue,
      collider: true,
      destructible: true,
      hp: 100,
      material: 'metal',
    });
  }

  // 4. Jump Pad on West Terrace & Long-Distance Zipline from Skywalk Tip down toward Meadow!
  addLaunchPad(
    b,
    group,
    mats,
    'w03-pad-cliff-observatory',
    { x: ox - 15, y, z: cz + 6 },
    { x: 0, y: 24, z: 26 },
  );
  addZipline(
    b,
    group,
    mats,
    'w03-zipline-observatory-to-meadow',
    { x: ox, y: y + 2.4, z: -253.5 },
    { x: -38, y: 7.0, z: -130 },
  );

  // Cliff Observatory Loot Anchors
  registerLoot(b, 'w03-obs-chest-hall', 'cliff_observatory', ox + 3.5, y + 0.6, oz - 3.5, 'chest');
  registerLoot(b, 'w03-obs-chest-skywalk', 'cliff_observatory', ox, y + 0.6, -256, 'chest');
  registerLoot(b, 'w03-obs-supply-deck', 'cliff_observatory', ox - 6.0, y + oh + 0.9, oz + 6.0, 'supply');
  registerLoot(b, 'w03-obs-floor-terrace', 'cliff_observatory', ox - 13, y + 0.6, oz + 2, 'floor');
}
