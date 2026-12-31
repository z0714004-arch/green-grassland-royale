import * as THREE from 'three';
import { WOLF_CASTLE_SITES } from '@contracts/index';
import {
  addBox,
  addCylinder,
  addInstancedBoxes,
  addInstancedCones,
  addStaircase,
  addTorch,
  getOrCreatePoiGroup,
  registerLoot,
  trackGeometry,
  type W03BuildContext,
  type W03Materials,
} from './castleUtils';

/**
 * M1: Wolf Castle (狼堡) Outer Perimeter Curtain Walls, Corner Spiked Turrets,
 * Glowing Moat + Walkable Drawbridge, Spiked Portcullis Gatehouse,
 * Courtyard Cobblestones, Banner Poles, Training Dummies & Wolf Steam Car Garage Bay.
 *
 * Strictly inside wolf_castle.reservedBounds: x ∈ [130, 290], z ∈ [85, 245]
 * Plateau elevation: y = 22.
 */
export function buildWolfCastleOuter(b: W03BuildContext, mats: W03Materials): void {
  const group = getOrCreatePoiGroup(b, 'wolf_castle');
  const y = 22;

  // Curtain wall perimeter rectangle centered around (208, 165):
  // West wall x = 166, East wall x = 256, North wall z = 118, South wall z = 210
  // (All well inside reservedBounds [130..290] x [85..245]!)
  const minX = 166;
  const maxX = 256;
  const minZ = 118;
  const maxZ = 210;
  const wallH = 8.0;
  const wallT = 2.4;

  const merlons: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const spikes: Array<{ x: number; y: number; z: number; rotX?: number; rotZ?: number; scale?: number }> = [];

  // 1. Courtyard stone plaza slab (subtle gothic paving)
  addBox(b, group, {
    x: (minX + maxX) * 0.5,
    yBase: y - 0.12,
    z: (minZ + maxZ) * 0.5,
    w: maxX - minX - 2,
    h: 0.2,
    d: maxZ - minZ - 2,
    mat: mats.castleFloor,
    castShadow: false,
  });

  // Walkable stone road from drawbridge (162, 146) through courtyard (188, 156) to mainKeep (215, 168)
  addBox(b, group, {
    x: 184,
    yBase: y + 0.04,
    z: 146,
    w: 36,
    h: 0.14,
    d: 7.5,
    mat: mats.castleTrim,
    castShadow: false,
  });

  // 2. Glowing Green/Purple Moat Trench along the West front (x = 152..164, z = 116..212)
  const moatX = 158;
  addBox(b, group, {
    x: moatX,
    yBase: y - 0.18,
    z: 164,
    w: 11.5,
    h: 0.24,
    d: 94,
    mat: mats.moatSlime,
    castShadow: false,
  });
  // Moat stone curbing walls (decorative low stone edge)
  addBox(b, group, {
    x: moatX - 6.1,
    yBase: y,
    z: 127,
    w: 1.0,
    h: 0.65,
    d: 26,
    mat: mats.castleDarkStone,
  });
  addBox(b, group, {
    x: moatX - 6.1,
    yBase: y,
    z: 184,
    w: 1.0,
    h: 0.65,
    d: 58,
    mat: mats.castleDarkStone,
  });

  // 3. Drawbridge at WOLF_CASTLE_SITES.drawbridge (162, 22, 146)
  const db = WOLF_CASTLE_SITES.drawbridge;
  // Walkable heavy timber bridge spanning from x=150 to x=168 across the moat
  addBox(b, group, {
    id: 'w03-castle-drawbridge-deck',
    x: 159,
    yBase: y + 0.02,
    z: db.z,
    w: 19,
    h: 0.45,
    d: 7.6,
    mat: mats.woodPlank,
    collider: true,
  });
  // Side iron-studded timbers on drawbridge
  for (const dz of [-3.6, 3.6]) {
    addBox(b, group, {
      id: `w03-castle-drawbridge-rail-${dz > 0 ? 's' : 'n'}`,
      x: 159,
      yBase: y + 0.45,
      z: db.z + dz,
      w: 18.4,
      h: 0.75,
      d: 0.45,
      mat: mats.ironDark,
      collider: true,
    });
    // Heavy iron chains angled from gatehouse upper sockets down to outer drawbridge corners
    const chainGeo = trackGeometry(b, new THREE.CylinderGeometry(0.11, 0.11, 14.5, 6));
    const chain = new THREE.Mesh(chainGeo, mats.ironSteel);
    chain.position.set(158.5, y + 4.9, db.z + dz * 0.92);
    chain.rotation.z = -0.82;
    chain.castShadow = true;
    group.add(chain);
    b.meshCount++;
  }

  // 4. Spiked Portcullis Gatehouse flanking the drawbridge at x = 166, z = 146
  // North & South gatehouse twin bastions
  for (const side of [-1, 1]) {
    const gz = db.z + side * 6.2;
    const tag = side < 0 ? 'n' : 's';
    addBox(b, group, {
      id: `w03-castle-gatehouse-tower-${tag}`,
      x: minX,
      yBase: y,
      z: gz,
      w: 5.4,
      h: 13.5,
      d: 5.2,
      mat: mats.castleStone,
      collider: true,
    });
    // Pointed gothic turret cap
    const capGeo = trackGeometry(b, new THREE.ConeGeometry(3.8, 5.2, 4));
    const cap = new THREE.Mesh(capGeo, mats.castleRoof);
    cap.position.set(minX, y + 16.1, gz);
    cap.rotation.y = Math.PI * 0.25;
    cap.castShadow = true;
    group.add(cap);
    b.meshCount++;

    // Glowing wolf-slit torches flanking the gate
    addTorch(b, group, mats, minX - 3.0, y + 3.2, gz - side * 1.4, side * 1.7);
  }
  // Gatehouse bridge lintel (allows 6.8m wide × 6.2m tall clearance — roomy for vehicles!)
  addBox(b, group, {
    id: 'w03-castle-gatehouse-lintel',
    x: minX,
    yBase: y + 6.4,
    z: db.z,
    w: 5.0,
    h: 5.0,
    d: 7.4,
    mat: mats.castleStone,
    collider: true,
  });
  // Raised spiked iron portcullis teeth under the lintel
  for (let i = -3; i <= 3; i++) {
    const bz = db.z + i * 0.95;
    addBox(b, group, {
      x: minX - 1.6,
      yBase: y + 5.1,
      z: bz,
      w: 0.2,
      h: 1.5,
      d: 0.2,
      mat: mats.ironDark,
    });
    spikes.push({ x: minX - 1.6, y: y + 4.85, z: bz, rotX: Math.PI, scale: 0.7 });
  }
  // Horizontal portcullis bar
  addBox(b, group, {
    x: minX - 1.6,
    yBase: y + 5.5,
    z: db.z,
    w: 0.25,
    h: 0.25,
    d: 6.8,
    mat: mats.ironDark,
  });

  // 5. Outer Gothic Curtain Walls (West split around gatehouse, North, East, South)
  // West North segment (z: 118..137.4)
  addBox(b, group, {
    id: 'w03-castle-wall-west-n',
    x: minX,
    yBase: y,
    z: 127.7,
    w: wallT,
    h: wallH,
    d: 19.4,
    mat: mats.castleStone,
    collider: true,
  });
  // West South segment (z: 154.6..210)
  addBox(b, group, {
    id: 'w03-castle-wall-west-s',
    x: minX,
    yBase: y,
    z: 182.3,
    w: wallT,
    h: wallH,
    d: 55.4,
    mat: mats.castleStone,
    collider: true,
  });
  // North curtain wall (x: 166..256, z: 118)
  addBox(b, group, {
    id: 'w03-castle-wall-north',
    x: (minX + maxX) * 0.5,
    yBase: y,
    z: minZ,
    w: maxX - minX,
    h: wallH,
    d: wallT,
    mat: mats.castleStone,
    collider: true,
  });
  // East curtain wall (x: 256, z: 118..210)
  addBox(b, group, {
    id: 'w03-castle-wall-east',
    x: maxX,
    yBase: y,
    z: (minZ + maxZ) * 0.5,
    w: wallT,
    h: wallH,
    d: maxZ - minZ,
    mat: mats.castleStone,
    collider: true,
  });
  // South curtain wall with rear sally-port doorway leading toward secret tunnel cliff path
  addBox(b, group, {
    id: 'w03-castle-wall-south-w',
    x: 176,
    yBase: y,
    z: maxZ,
    w: 20,
    h: wallH,
    d: wallT,
    mat: mats.castleStone,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-castle-wall-south-e',
    x: 224,
    yBase: y,
    z: maxZ,
    w: 64,
    h: wallH,
    d: wallT,
    mat: mats.castleStone,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-castle-wall-south-lintel',
    x: 189,
    yBase: y + 4.4,
    z: maxZ,
    w: 6.2,
    h: 3.6,
    d: wallT,
    mat: mats.castleStone,
    collider: true,
  });

  // Walkable parapet wall-walk ledges inside curtain walls + merlons + iron spikes
  // North & South parapet walks
  addBox(b, group, {
    id: 'w03-castle-walk-north',
    x: (minX + maxX) * 0.5,
    yBase: y + wallH - 0.5,
    z: minZ + 2.0,
    w: maxX - minX - 8,
    h: 0.5,
    d: 2.2,
    mat: mats.castleTrim,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-castle-walk-west-s',
    x: minX + 2.0,
    yBase: y + wallH - 0.5,
    z: 182,
    w: 2.2,
    h: 0.5,
    d: 50,
    mat: mats.castleTrim,
    collider: true,
  });
  // Climbable stone stairs from courtyard up to West wall-walk
  addStaircase(b, group, {
    idPrefix: 'w03-castle-wall-stairs-w',
    startX: minX + 3.2,
    startY: y,
    startZ: 170,
    runLength: 12,
    riseHeight: wallH - 0.5,
    width: 2.4,
    dir: '+z',
    steps: 16,
    mat: mats.castleTrim,
    railMat: mats.ironDark,
  });

  // Populate battlement merlons and gothic iron spikes around all 4 curtain walls
  for (let x = minX + 4; x <= maxX - 4; x += 4.5) {
    merlons.push({ x, y: y + wallH + 0.65, z: minZ - 0.5 });
    merlons.push({ x, y: y + wallH + 0.65, z: maxZ + 0.5 });
    spikes.push({ x, y: y + wallH + 1.75, z: minZ - 0.5 });
    spikes.push({ x, y: y + wallH + 1.75, z: maxZ + 0.5 });
  }
  for (let z = minZ + 4; z <= maxZ - 4; z += 4.5) {
    merlons.push({ x: maxX + 0.5, y: y + wallH + 0.65, z });
    spikes.push({ x: maxX + 0.5, y: y + wallH + 1.75, z });
    if (Math.abs(z - db.z) > 9.5) {
      merlons.push({ x: minX - 0.5, y: y + wallH + 0.65, z });
      spikes.push({ x: minX - 0.5, y: y + wallH + 1.75, z });
    }
  }

  // 6. Four Corner Spiked Gothic Turrets
  const corners: Array<{ id: string; x: number; z: number }> = [
    { id: 'nw', x: minX, z: minZ },
    { id: 'ne', x: maxX, z: minZ },
    { id: 'sw', x: minX, z: maxZ },
    { id: 'se', x: maxX, z: maxZ },
  ];
  for (let ci = 0; ci < corners.length; ci++) {
    const c = corners[ci]!;
    addCylinder(b, group, {
      id: `w03-castle-turret-${c.id}`,
      x: c.x,
      yBase: y,
      z: c.z,
      rTop: 4.1,
      rBot: 4.6,
      h: 14.5,
      radialSegments: 10,
      mat: mats.castleStone,
      collider: true,
    });
    // Turret flared crown ring
    addCylinder(b, group, {
      x: c.x,
      yBase: y + 14.2,
      z: c.z,
      rTop: 4.9,
      rBot: 4.1,
      h: 1.4,
      radialSegments: 10,
      mat: mats.castleDarkStone,
    });
    // Tall witchy purple gothic spire roof
    const spireGeo = trackGeometry(b, new THREE.ConeGeometry(4.8, 9.2, 8));
    const spire = new THREE.Mesh(spireGeo, mats.castleRoof);
    spire.position.set(c.x, y + 20.1, c.z);
    spire.castShadow = true;
    group.add(spire);
    b.meshCount++;

    // Crown iron finial spike
    spikes.push({ x: c.x, y: y + 25.4, z: c.z, scale: 1.6 });

    // Glowing amber gothic slit window on turret
    addBox(b, group, {
      x: c.x + (c.x === minX ? -4.1 : 4.1),
      yBase: y + 9.5,
      z: c.z,
      w: 0.4,
      h: 2.2,
      d: 0.9,
      mat: mats.wolfEyeGlow,
      castShadow: false,
    });

    // Waving Wolf Banner hanging from each turret
    const poleX = c.x + (c.x === minX ? -4.5 : 4.5);
    const bannerGeo = trackGeometry(b, new THREE.BoxGeometry(0.12, 4.2, 1.8));
    const banner = new THREE.Mesh(bannerGeo, mats.bannerRed);
    banner.position.set(poleX, y + 10.0, c.z + (c.z === minZ ? -2.2 : 2.2));
    banner.castShadow = true;
    group.add(banner);
    b.meshCount++;
    b.anims.oscillators.push({
      obj: banner,
      axis: 'z',
      base: 0,
      amp: 0.14,
      freq: 2.2 + ci * 0.25,
      phase: ci * 1.4,
      mode: 'rotation',
    });
  }

  addInstancedBoxes(b, group, 1.8, 1.3, 1.0, mats.castleDarkStone, merlons, 'w03-castle-merlons');
  addInstancedCones(b, group, 0.3, 1.15, 5, mats.ironDark, spikes, 'w03-castle-spikes');

  // 7. Courtyard Features around WOLF_CASTLE_SITES.courtyard (188, 22, 156)
  // A) Wolf Steam Car Garage Bay (North-West courtyard: x=186, z=129)
  const gx = 186;
  const gz = 129;
  addBox(b, group, {
    id: 'w03-castle-garage-floor',
    x: gx,
    yBase: y + 0.02,
    z: gz,
    w: 14,
    h: 0.25,
    d: 10,
    mat: mats.castleDarkStone,
    collider: true,
  });
  // Garage back & side walls (open to south courtyard so Wolf Steam Car drives straight out!)
  addBox(b, group, {
    id: 'w03-castle-garage-back',
    x: gx,
    yBase: y + 0.25,
    z: gz - 4.7,
    w: 14,
    h: 5.0,
    d: 0.6,
    mat: mats.bunkerSteel,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-castle-garage-w',
    x: gx - 6.7,
    yBase: y + 0.25,
    z: gz,
    w: 0.6,
    h: 5.0,
    d: 10,
    mat: mats.bunkerSteel,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-castle-garage-e',
    x: gx + 6.7,
    yBase: y + 0.25,
    z: gz,
    w: 0.6,
    h: 5.0,
    d: 10,
    mat: mats.bunkerSteel,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-castle-garage-roof',
    x: gx,
    yBase: y + 5.25,
    z: gz,
    w: 14.6,
    h: 0.55,
    d: 10.6,
    mat: mats.ironDark,
    collider: true,
  });
  // Brass garage chevron stripe & workbench
  addBox(b, group, {
    x: gx,
    yBase: y + 5.35,
    z: gz + 5.2,
    w: 12,
    h: 0.35,
    d: 0.25,
    mat: mats.brass,
  });

  // B) Sheep-Target Training Dummies in SW Courtyard (destructible props!)
  const dummySpots: Array<[number, number]> = [
    [179, 174],
    [184, 178],
    [179, 183],
  ];
  for (let i = 0; i < dummySpots.length; i++) {
    const [dx, dz] = dummySpots[i]!;
    const dummyGroup = new THREE.Group();
    dummyGroup.position.set(dx, y, dz);
    addCylinder(b, dummyGroup, { x: 0, yBase: 0, z: 0, rTop: 0.14, rBot: 0.18, h: 1.9, mat: mats.woodDark });
    addBox(b, dummyGroup, { x: 0, yBase: 1.25, z: 0, w: 1.5, h: 0.2, d: 0.2, mat: mats.woodDark });
    // Fluffy hay sheep torso
    addCylinder(b, dummyGroup, { x: 0, yBase: 0.9, z: 0, rTop: 0.45, rBot: 0.48, h: 0.85, mat: mats.hayGold });
    // Cartoon sheep head target
    const headGeo = trackGeometry(b, new THREE.SphereGeometry(0.36, 8, 8));
    const head = new THREE.Mesh(headGeo, mats.barnWhite);
    head.position.set(0, 2.05, 0);
    head.castShadow = true;
    dummyGroup.add(head);
    b.meshCount++;
    group.add(dummyGroup);

    const cid = `w03-castle-dummy-${i + 1}`;
    b.ctx.collisions.register({
      id: cid,
      tag: 'destructible_prop',
      destructible: true,
      hp: 80,
      maxHp: 80,
      material: 'wood',
      ownerWindow: 'w03',
      aabb: {
        minX: dx - 0.75,
        maxX: dx + 0.75,
        minY: y,
        maxY: y + 2.4,
        minZ: dz - 0.6,
        maxZ: dz + 0.6,
      },
    });
    b.colliderIds.push(cid);
    b.destructibles.push({ id: cid, object: dummyGroup, destroyed: false });
  }

  // C) Courtyard Banner Poles flanking the central approach
  for (let i = 0; i < 4; i++) {
    const px = 176 + (i % 2) * 14;
    const pz = i < 2 ? 140.5 : 151.5;
    addCylinder(b, group, {
      id: `w03-castle-bannerpole-${i}`,
      x: px,
      yBase: y,
      z: pz,
      rTop: 0.14,
      rBot: 0.18,
      h: 6.2,
      radialSegments: 6,
      mat: mats.ironDark,
      collider: true,
    });
    const flagGeo = trackGeometry(b, new THREE.BoxGeometry(0.08, 2.8, 1.3));
    const flag = new THREE.Mesh(flagGeo, mats.bannerRed);
    flag.position.set(px + 0.05, y + 4.4, pz + (i < 2 ? 0.75 : -0.75));
    group.add(flag);
    b.meshCount++;
    b.anims.oscillators.push({
      obj: flag,
      axis: 'y',
      base: 0,
      amp: 0.22,
      freq: 2.6 + i * 0.2,
      phase: i * 0.9,
      mode: 'rotation',
    });
    addTorch(b, group, mats, px, y + 1.8, pz + (i < 2 ? 0.45 : -0.45), i * 1.1);
  }

  // D) Courtyard Sheep-Trap Iron Cage Easter Egg ("抓羊铁笼"!) & Supply Crates
  const cageX = 192;
  const cageZ = 166;
  const cageGroup = new THREE.Group();
  cageGroup.position.set(cageX, y, cageZ);
  addBox(b, cageGroup, { x: 0, yBase: 0, z: 0, w: 3.4, h: 0.2, d: 3.4, mat: mats.ironDark });
  addBox(b, cageGroup, { x: 0, yBase: 2.9, z: 0, w: 3.4, h: 0.25, d: 3.4, mat: mats.ironDark });
  for (const bx of [-1.5, -0.5, 0.5, 1.5]) {
    addCylinder(b, cageGroup, { x: bx, yBase: 0.2, z: -1.5, rTop: 0.08, rBot: 0.08, h: 2.7, radialSegments: 5, mat: mats.ironSteel });
    addCylinder(b, cageGroup, { x: bx, yBase: 0.2, z: 1.5, rTop: 0.08, rBot: 0.08, h: 2.7, radialSegments: 5, mat: mats.ironSteel });
  }
  for (const bz of [-0.5, 0.5]) {
    addCylinder(b, cageGroup, { x: -1.5, yBase: 0.2, z: bz, rTop: 0.08, rBot: 0.08, h: 2.7, radialSegments: 5, mat: mats.ironSteel });
    addCylinder(b, cageGroup, { x: 1.5, yBase: 0.2, z: bz, rTop: 0.08, rBot: 0.08, h: 2.7, radialSegments: 5, mat: mats.ironSteel });
  }
  group.add(cageGroup);
  const cageId = 'w03-castle-sheep-cage';
  b.ctx.collisions.register({
    id: cageId,
    tag: 'destructible_prop',
    destructible: true,
    hp: 160,
    maxHp: 160,
    material: 'metal',
    ownerWindow: 'w03',
    aabb: {
      minX: cageX - 1.7,
      maxX: cageX + 1.7,
      minY: y,
      maxY: y + 3.15,
      minZ: cageZ - 1.7,
      maxZ: cageZ + 1.7,
    },
  });
  b.colliderIds.push(cageId);
  b.destructibles.push({ id: cageId, object: cageGroup, destroyed: false });

  // E) Courtyard destructible supply crates near the garage
  const cratePositions: Array<[number, number]> = [
    [175, 134],
    [176.8, 134],
    [175.8, 135.7],
    [194, 174],
    [195.8, 174.5],
  ];
  for (let i = 0; i < cratePositions.length; i++) {
    const [cx, cz] = cratePositions[i]!;
    addBox(b, group, {
      id: `w03-castle-crate-${i + 1}`,
      x: cx,
      yBase: y,
      z: cz,
      w: 1.4,
      h: 1.4,
      d: 1.4,
      mat: mats.woodPlank,
      collider: true,
      destructible: true,
      hp: 90,
      material: 'wood',
    });
  }

  // Loot anchors in outer courtyard & garage
  registerLoot(b, 'w03-castle-vehicle-garage', 'wolf_castle', gx, y + 0.6, gz + 1.2, 'vehicle');
  registerLoot(b, 'w03-castle-chest-courtyard', 'wolf_castle', WOLF_CASTLE_SITES.courtyard.x, y + 0.6, WOLF_CASTLE_SITES.courtyard.z, 'chest');
  registerLoot(b, 'w03-castle-floor-gatehouse', 'wolf_castle', minX + 1.5, y + 11.6, db.z, 'floor');
  registerLoot(b, 'w03-castle-floor-parapet', 'wolf_castle', 210, y + wallH + 0.3, minZ + 2.0, 'floor');
  registerLoot(b, 'w03-castle-floor-cage', 'wolf_castle', cageX, y + 0.6, cageZ, 'floor');
}
