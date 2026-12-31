import * as THREE from 'three';
import { POI_BY_ID } from '@contracts/index';
import {
  addBox,
  addCylinder,
  addInstancedBoxes,
  addLaunchPad,
  addStaircase,
  addWallWithDoorway,
  getOrCreatePoiGroup,
  registerLoot,
  trackGeometry,
  type W03BuildContext,
  type W03Materials,
} from './castleUtils';

/**
 * M3 (Part 1): 大风车农场 (Windmill Farm)
 * Center: (-230, 12, 175), flatRadius: 42, elevation: y = 12
 * Strictly inside windmill_farm.reservedBounds: x ∈ [-290, -170], z ∈ [115, 235]
 *
 * Features:
 * - Giant rotating Dutch-cartoon Windmill Tower with enterable interior & upper lookout deck
 * - Enterable Red Farmhouse Barn with open double doors, stalls, hay bales & climbable Hayloft
 * - Cylindrical Grain Silo & elevated Wooden Water Tower
 * - Stylized Green Farm Tractor (destructible metal)
 * - Stacked Golden Hay Bales & Destructible Wooden Pasture Fences
 */
export function buildWindmillFarm(b: W03BuildContext, mats: W03Materials): void {
  const poi = POI_BY_ID.windmill_farm;
  const group = getOrCreatePoiGroup(b, 'windmill_farm');
  const cx = poi.center.x; // -230
  const y = poi.targetElevation; // 12
  const cz = poi.center.z; // 175

  // 1. Giant Rotating Windmill Tower at (-246, 12, 165)
  const wx = cx - 16; // -246
  const wz = cz - 10; // 165
  // Enterable octagonal stone-and-plaster lower hall (built with 4 open-doorway walls around 9m x 9m square)
  addBox(b, group, {
    id: 'w03-windmill-floor',
    x: wx,
    yBase: y - 0.1,
    z: wz,
    w: 10.4,
    h: 0.3,
    d: 10.4,
    mat: mats.castleFloor,
    collider: true,
    castShadow: false,
  });
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-windmill-wall-e',
    x: wx + 4.7,
    yBase: y,
    z: wz,
    length: 10.0,
    height: 7.2,
    thickness: 0.8,
    axis: 'z',
    doorWidth: 3.2,
    doorHeight: 3.6,
    mat: mats.windmillPlaster,
    trimMat: mats.woodDark,
  });
  addBox(b, group, {
    id: 'w03-windmill-wall-w',
    x: wx - 4.7,
    yBase: y,
    z: wz,
    w: 0.8,
    h: 7.2,
    d: 10.0,
    mat: mats.windmillPlaster,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-windmill-wall-n',
    x: wx,
    yBase: y,
    z: wz - 4.7,
    w: 8.6,
    h: 7.2,
    d: 0.8,
    mat: mats.windmillPlaster,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-windmill-wall-s',
    x: wx,
    yBase: y,
    z: wz + 4.7,
    w: 8.6,
    h: 7.2,
    d: 0.8,
    mat: mats.windmillPlaster,
    collider: true,
  });

  // Upper tapered plaster tower shaft (y = 19.2..29.5) + overhanging wrap-around lookout balcony at y = 19.2
  addBox(b, group, {
    id: 'w03-windmill-balcony-ring',
    x: wx,
    yBase: y + 7.2,
    z: wz,
    w: 12.8,
    h: 0.45,
    d: 12.8,
    mat: mats.woodPlank,
    collider: true,
  });
  // Climbable exterior timber stairs up to Windmill Balcony Deck (y = 12 -> 19.65)
  addStaircase(b, group, {
    idPrefix: 'w03-windmill-stairs',
    startX: wx + 7.6,
    startY: y,
    startZ: wz + 5.8,
    runLength: 12.5,
    riseHeight: 7.65,
    width: 2.2,
    dir: '-z',
    steps: 18,
    mat: mats.woodPlank,
    railMat: mats.woodDark,
  });

  addCylinder(b, group, {
    id: 'w03-windmill-upper-shaft',
    x: wx,
    yBase: y + 7.65,
    z: wz,
    rTop: 3.4,
    rBot: 4.5,
    h: 10.5,
    radialSegments: 8,
    mat: mats.windmillPlaster,
    collider: true,
  });
  // Charming Dutch Red Conical Roof Cap
  const capGeo = trackGeometry(b, new THREE.ConeGeometry(4.3, 5.2, 8));
  const cap = new THREE.Mesh(capGeo, mats.barnRed);
  cap.position.set(wx, y + 20.6, wz);
  cap.castShadow = true;
  group.add(cap);
  b.meshCount++;

  // Giant Animated 4-Blade Windmill Sail Hub facing South (+Z)
  const hubPivot = new THREE.Group();
  hubPivot.name = 'w03-windmill-blades-pivot';
  hubPivot.position.set(wx, y + 16.5, wz + 4.35);

  const noseHubGeo = trackGeometry(b, new THREE.CylinderGeometry(0.95, 1.15, 1.6, 10));
  const noseHub = new THREE.Mesh(noseHubGeo, mats.woodDark);
  noseHub.rotation.x = Math.PI * 0.5;
  noseHub.castShadow = true;
  hubPivot.add(noseHub);
  b.meshCount++;

  for (let i = 0; i < 4; i++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = (i * Math.PI) / 2;

    // Main timber spar (10.5m long)
    const sparGeo = trackGeometry(b, new THREE.BoxGeometry(0.45, 10.5, 0.35));
    const spar = new THREE.Mesh(sparGeo, mats.woodDark);
    spar.position.set(0, 5.4, 0.25);
    spar.castShadow = true;
    armGroup.add(spar);
    b.meshCount++;

    // Cream canvas sailcloth offset to one side of the spar
    const sailGeo = trackGeometry(b, new THREE.BoxGeometry(2.1, 8.2, 0.1));
    const sail = new THREE.Mesh(sailGeo, mats.windmillSail);
    sail.position.set(1.15, 6.1, 0.28);
    sail.castShadow = true;
    armGroup.add(sail);
    b.meshCount++;

    // Decorative lattice cross-slats
    for (let r = 0; r < 4; r++) {
      const slatGeo = trackGeometry(b, new THREE.BoxGeometry(2.2, 0.14, 0.18));
      const slat = new THREE.Mesh(slatGeo, mats.woodPlank);
      slat.position.set(1.15, 3.0 + r * 2.1, 0.28);
      armGroup.add(slat);
      b.meshCount++;
    }

    hubPivot.add(armGroup);
  }
  group.add(hubPivot);
  b.anims.spinners.push({ obj: hubPivot, axis: 'z', speed: -0.58 });

  // 2. Enterable Red Farmhouse Barn with Hayloft at (-210, 12, 166)
  const bx = cx + 20; // -210
  const bz = cz - 9; // 166
  const bw = 15; // x: -217.5..-202.5
  const bd = 19; // z: 156.5..175.5
  const bh = 8.4;

  // Barn wooden floor
  addBox(b, group, {
    id: 'w03-barn-floor',
    x: bx,
    yBase: y - 0.1,
    z: bz,
    w: bw,
    h: 0.28,
    d: bd,
    mat: mats.woodDark,
    collider: true,
    castShadow: false,
  });
  // South & West wide open barn doorways
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-barn-wall-s',
    x: bx,
    yBase: y,
    z: bz + bd * 0.5 - 0.4,
    length: bw,
    height: bh,
    thickness: 0.8,
    axis: 'x',
    doorWidth: 5.2,
    doorHeight: 4.8,
    mat: mats.barnRed,
    trimMat: mats.barnWhite,
  });
  addWallWithDoorway(b, group, {
    idPrefix: 'w03-barn-wall-w',
    x: bx - bw * 0.5 + 0.4,
    yBase: y,
    z: bz,
    length: bd - 1.6,
    height: bh,
    thickness: 0.8,
    axis: 'z',
    doorWidth: 4.0,
    doorHeight: 4.2,
    mat: mats.barnRed,
    trimMat: mats.barnWhite,
  });
  addBox(b, group, {
    id: 'w03-barn-wall-e',
    x: bx + bw * 0.5 - 0.4,
    yBase: y,
    z: bz,
    w: 0.8,
    h: bh,
    d: bd - 1.6,
    mat: mats.barnRed,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-barn-wall-n',
    x: bx,
    yBase: y,
    z: bz - bd * 0.5 + 0.4,
    w: bw,
    h: bh,
    d: 0.8,
    mat: mats.barnRed,
    collider: true,
  });
  // White barn corner trims
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(b, group, {
        x: bx + sx * (bw * 0.5 + 0.05),
        yBase: y,
        z: bz + sz * (bd * 0.5 + 0.05),
        w: 0.4,
        h: bh,
        d: 0.4,
        mat: mats.barnWhite,
      });
    }
  }
  // Pitched Barn Roof (two angled timber-shingle roof panels + white gable peak)
  addBox(b, group, {
    id: 'w03-barn-roof-w',
    x: bx - 4.0,
    yBase: y + bh + 1.4,
    z: bz,
    w: 9.2,
    h: 0.45,
    d: bd + 1.4,
    mat: mats.woodDark,
    rotZ: 0.44,
    collider: true,
  });
  addBox(b, group, {
    id: 'w03-barn-roof-e',
    x: bx + 4.0,
    yBase: y + bh + 1.4,
    z: bz,
    w: 9.2,
    h: 0.45,
    d: bd + 1.4,
    mat: mats.woodDark,
    rotZ: -0.44,
    collider: true,
  });

  // Interior Barn Hayloft Deck (North half, y = 16.6) + Climbable Wooden Stairs
  addBox(b, group, {
    id: 'w03-barn-loft-deck',
    x: bx,
    yBase: y + 4.4,
    z: bz - 5.0,
    w: bw - 1.8,
    h: 0.35,
    d: 7.4,
    mat: mats.woodPlank,
    collider: true,
  });
  addStaircase(b, group, {
    idPrefix: 'w03-barn-loft-stairs',
    startX: bx + 4.8,
    startY: y + 0.2,
    startZ: bz + 6.2,
    runLength: 7.6,
    riseHeight: 4.55,
    width: 2.0,
    dir: '-z',
    steps: 12,
    mat: mats.woodPlank,
    railMat: mats.woodDark,
  });

  // 3. Cylindrical Grain Silo beside the Barn at (-197.5, 12, 162)
  const siloX = bx + 12.5; // -197.5
  const siloZ = bz - 4; // 162
  addCylinder(b, group, {
    id: 'w03-farm-silo',
    x: siloX,
    yBase: y,
    z: siloZ,
    rTop: 3.6,
    rBot: 3.7,
    h: 13.5,
    radialSegments: 12,
    mat: mats.ironSteel,
    collider: true,
  });
  const siloDomeGeo = trackGeometry(b, new THREE.SphereGeometry(3.65, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const siloDome = new THREE.Mesh(siloDomeGeo, mats.barnRed);
  siloDome.position.set(siloX, y + 13.5, siloZ);
  siloDome.castShadow = true;
  group.add(siloDome);
  b.meshCount++;

  // 4. Elevated Wooden Water Tower at (-240, 12, 198)
  const wtx = cx - 10; // -240
  const wtz = cz + 23; // 198
  for (const sx of [-1.8, 1.8]) {
    for (const sz of [-1.8, 1.8]) {
      addBox(b, group, {
        id: `w03-watertower-leg-${sx > 0 ? 'e' : 'w'}-${sz > 0 ? 's' : 'n'}`,
        x: wtx + sx,
        yBase: y,
        z: wtz + sz,
        w: 0.48,
        h: 7.5,
        d: 0.48,
        mat: mats.woodDark,
        collider: true,
      });
    }
  }
  addCylinder(b, group, {
    id: 'w03-watertower-tank',
    x: wtx,
    yBase: y + 7.5,
    z: wtz,
    rTop: 3.1,
    rBot: 3.2,
    h: 4.8,
    radialSegments: 12,
    mat: mats.woodPlank,
    collider: true,
  });
  const wtRoofGeo = trackGeometry(b, new THREE.ConeGeometry(3.6, 2.4, 12));
  const wtRoof = new THREE.Mesh(wtRoofGeo, mats.ironSteel);
  wtRoof.position.set(wtx, y + 13.5, wtz);
  wtRoof.castShadow = true;
  group.add(wtRoof);
  b.meshCount++;

  // 5. Stylized Cartoon Green Farm Tractor at (-225, 12, 190) (destructible metal!)
  const trX = cx + 5; // -225
  const trZ = cz + 15; // 190
  const tractorGroup = new THREE.Group();
  tractorGroup.position.set(trX, y, trZ);
  addBox(b, tractorGroup, { x: 0, yBase: 0.9, z: 0, w: 4.4, h: 1.5, d: 2.2, mat: mats.tractorGreen });
  addBox(b, tractorGroup, { x: -1.1, yBase: 2.4, z: 0, w: 1.8, h: 1.6, d: 2.0, mat: mats.tractorGreen });
  addBox(b, tractorGroup, { x: -1.1, yBase: 3.9, z: 0, w: 2.1, h: 0.2, d: 2.3, mat: mats.barnWhite });
  // Exhaust pipe
  addCylinder(b, tractorGroup, { x: 1.4, yBase: 2.4, z: 0.6, rTop: 0.14, rBot: 0.14, h: 1.6, mat: mats.ironDark });
  // Giant rear wheels + small front wheels
  const wheelGeoBig = trackGeometry(b, new THREE.CylinderGeometry(1.1, 1.1, 0.65, 12));
  const wheelGeoSmall = trackGeometry(b, new THREE.CylinderGeometry(0.65, 0.65, 0.5, 10));
  for (const sz of [-1.25, 1.25]) {
    const rw = new THREE.Mesh(wheelGeoBig, mats.tireBlack);
    rw.rotation.x = Math.PI * 0.5;
    rw.position.set(-1.3, 1.1, sz);
    rw.castShadow = true;
    tractorGroup.add(rw);
    b.meshCount++;

    const fw = new THREE.Mesh(wheelGeoSmall, mats.tireBlack);
    fw.rotation.x = Math.PI * 0.5;
    fw.position.set(1.5, 0.65, sz * 0.85);
    fw.castShadow = true;
    tractorGroup.add(fw);
    b.meshCount++;
  }
  group.add(tractorGroup);
  const trId = 'w03-farm-tractor';
  b.ctx.collisions.register({
    id: trId,
    tag: 'destructible_prop',
    destructible: true,
    hp: 240,
    maxHp: 240,
    material: 'metal',
    ownerWindow: 'w03',
    aabb: {
      minX: trX - 2.4,
      maxX: trX + 2.4,
      minY: y,
      maxY: y + 4.1,
      minZ: trZ - 1.6,
      maxZ: trZ + 1.6,
    },
  });
  b.colliderIds.push(trId);
  b.destructibles.push({ id: trId, object: tractorGroup, destroyed: false });

  // 6. Cartoon Farm Scarecrow Easter Egg in Wheat Yard (destructible wood!)
  const scX = cx - 28; // -258
  const scZ = cz + 12; // 187
  const scarecrow = new THREE.Group();
  scarecrow.position.set(scX, y, scZ);
  addCylinder(b, scarecrow, { x: 0, yBase: 0, z: 0, rTop: 0.12, rBot: 0.15, h: 2.8, radialSegments: 6, mat: mats.woodDark });
  addBox(b, scarecrow, { x: 0, yBase: 1.9, z: 0, w: 2.2, h: 0.2, d: 0.2, mat: mats.woodDark });
  addBox(b, scarecrow, { x: 0, yBase: 1.2, z: 0, w: 0.9, h: 1.1, d: 0.55, mat: mats.barnRed });
  const scHead = new THREE.Mesh(trackGeometry(b, new THREE.SphereGeometry(0.42, 8, 8)), mats.hayGold);
  scHead.position.set(0, 2.75, 0);
  scarecrow.add(scHead);
  const scHat = new THREE.Mesh(trackGeometry(b, new THREE.ConeGeometry(0.8, 0.7, 8)), mats.woodLight);
  scHat.position.set(0, 3.3, 0);
  scarecrow.add(scHat);
  b.meshCount += 2;
  group.add(scarecrow);
  const scId = 'w03-farm-scarecrow';
  b.ctx.collisions.register({
    id: scId,
    tag: 'destructible_prop',
    destructible: true,
    hp: 65,
    maxHp: 65,
    material: 'wood',
    ownerWindow: 'w03',
    aabb: {
      minX: scX - 1.1,
      maxX: scX + 1.1,
      minY: y,
      maxY: y + 3.6,
      minZ: scZ - 0.6,
      maxZ: scZ + 0.6,
    },
  });
  b.colliderIds.push(scId);
  b.destructibles.push({ id: scId, object: scarecrow, destroyed: false });

  // 7. Golden Hay Bale Stacks (inside barn & across the wheat yard — destructible wood!)
  const hayCoords: Array<[number, number, number]> = [
    [bx - 4.2, y + 0.2, bz - 5.2],
    [bx - 4.2, y + 0.2, bz - 3.2],
    [bx - 4.2, y + 4.75, bz - 6.2],
    [cx - 4, y, cz + 4],
    [cx - 1.8, y, cz + 4.2],
    [cx - 2.9, y + 1.5, cz + 4.1],
    [cx - 32, y, cz + 14],
    [cx - 30, y, cz + 15.5],
    [cx + 18, y, cz + 18],
    [cx + 20.2, y, cz + 18.2],
  ];
  for (let i = 0; i < hayCoords.length; i++) {
    const [hx, hy, hz] = hayCoords[i]!;
    addBox(b, group, {
      id: `w03-farm-hay-${i + 1}`,
      x: hx,
      yBase: hy,
      z: hz,
      w: 2.0,
      h: 1.5,
      d: 1.6,
      mat: mats.hayGold,
      collider: true,
      destructible: true,
      hp: 75,
      material: 'wood',
    });
  }

  // 7. Destructible Wooden Pasture Fences & Instanced Fence Posts framing the farm
  // All within x ∈ [-272, -186], z ∈ [138, 214] (safely inside [-290,-170] x [115,235])
  const fencePosts: Array<{ x: number; y: number; z: number }> = [];
  for (let x = -270; x <= -190; x += 8) {
    if (Math.abs(x - -225) > 10) {
      // South pasture fence with wide farm entrance gap
      fencePosts.push({ x, y: y + 0.75, z: 210 });
      addBox(b, group, {
        id: `w03-farm-fence-s-${x}`,
        x: x + 4,
        yBase: y + 0.45,
        z: 210,
        w: 7.6,
        h: 0.9,
        d: 0.25,
        mat: mats.woodLight,
        collider: true,
        destructible: true,
        hp: 60,
        material: 'wood',
      });
    }
    fencePosts.push({ x, y: y + 0.75, z: 142 });
  }
  addInstancedBoxes(b, group, 0.3, 1.5, 0.3, mats.woodDark, fencePosts, 'w03-farm-fence-posts');

  // 8. Tactical Launch Pad on Windmill Balcony + Loot & Vehicle Anchors
  addLaunchPad(
    b,
    group,
    mats,
    'w03-pad-windmill-farm',
    { x: wx - 4.2, y: y + 7.65, z: wz - 4.2 },
    { x: 18, y: 22, z: -14 },
  );

  registerLoot(b, 'w03-farm-chest-barn-loft', 'windmill_farm', bx - 3.5, y + 5.1, bz - 4.2, 'chest');
  registerLoot(b, 'w03-farm-chest-windmill', 'windmill_farm', wx, y + 0.6, wz, 'chest');
  registerLoot(b, 'w03-farm-floor-balcony', 'windmill_farm', wx + 4.8, y + 7.9, wz + 2.0, 'floor');
  registerLoot(b, 'w03-farm-floor-barn', 'windmill_farm', bx + 2.2, y + 0.6, bz + 3.0, 'floor');
  registerLoot(b, 'w03-farm-vehicle-yard', 'windmill_farm', cx + 10, y + 0.6, cz + 14, 'vehicle');
}
