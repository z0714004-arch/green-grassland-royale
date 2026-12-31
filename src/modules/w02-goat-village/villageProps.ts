import * as THREE from 'three';
import { GOAT_VILLAGE_SITES, type Vec3 } from '@contracts/index';
import { getStylizedMaterial } from '@core/index';
import { CLOCK_TOWER_DECK_Y, CLOCK_TOWER_POS } from './centralPlaza';
import { SCHOOL_BALCONY_Y, WAREHOUSE_LOFT_Y } from './sheepSchool';
import { SLOWY_LAB_ROOF_Y } from './slowyLab';
import {
  addDestructibleProp,
  getWoodPlankMaterial,
  registerLaunchPad,
  registerLoot,
  registerZipline,
  type VillageBuildContext,
} from './villageBuilderUtils';

/**
 * M5: Village Street Lanterns, Instanced Wildflowers, Destructible Crates/Barrels/Fences,
 * 28 Loot Anchors, 3 Tactical Ziplines, and 2 Launch Pads with 3D Visuals & Animations.
 */
export function buildVillagePropsAndAnchors(vctx: VillageBuildContext): void {
  const groundY = GOAT_VILLAGE_SITES.centralPlaza.y; // 8
  const propsGroup = new THREE.Group();
  propsGroup.name = 'w02-village-props-and-anchors';
  vctx.root.add(propsGroup);

  const crateMat = getWoodPlankMaterial('prop-crate', '#d97706', '#92400e');
  const barrelMat = getWoodPlankMaterial('prop-barrel', '#9a3412', '#431407');
  const picketMat = getStylizedMaterial('w02-prop-picket', { color: 0xf8fafc, roughness: 0.72 });
  const ironMat = getStylizedMaterial('w02-prop-iron', {
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.7,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const cableMat = getStylizedMaterial('w02-zipline-cable', {
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.75,
  });
  const padBaseMat = getStylizedMaterial('w02-launchpad-base', {
    color: 0x0284c7,
    roughness: 0.35,
    metalness: 0.55,
  });
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.35,
    roughness: 0.18,
  });

  // -------------------------------------------------------------------------
  // 1. Instanced Village Street Lanterns along Main Roads
  // -------------------------------------------------------------------------
  const lanternCoords: Array<[number, number]> = [
    [-122, -105.5],
    [-122, -114.5],
    [-138, -105.5],
    [-138, -114.5],
    [-154, -105.5],
    [-154, -114.5],
    [-190, -106.0],
    [-190, -114.0],
    [-203, -106.0],
    [-203, -114.0],
    [-166.5, -132.0],
    [-173.5, -132.0],
    [-166.5, -146.0],
    [-173.5, -146.0],
    [-164.0, -90.0],
    [-174.0, -90.0],
  ];

  const postInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.11, 0.15, 3.8, 8),
    ironMat,
    lanternCoords.length,
  );
  const bulbInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    lanternGlowMat,
    lanternCoords.length,
  );
  const dummy = new THREE.Object3D();
  lanternCoords.forEach(([lx, lz], idx) => {
    dummy.position.set(lx, groundY + 1.9, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, groundY + 3.95, lz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(idx, dummy.matrix);
  });
  postInst.castShadow = true;
  propsGroup.add(postInst);
  propsGroup.add(bulbInst);
  vctx.stats.instancedGroups += 2;

  // -------------------------------------------------------------------------
  // 2. Instanced Village Wildflower & Clover Clusters
  // -------------------------------------------------------------------------
  const flowerCoords: Array<[number, number]> = [
    [-132, -92], [-134, -88], [-152, -85], [-162, -78], [-176, -82],
    [-196, -84], [-200, -96], [-196, -126], [-192, -140], [-182, -148],
    [-156, -142], [-148, -138], [-126, -128], [-124, -92], [-142, -98],
    [-160, -100], [-178, -94], [-198, -62], [-166, -62], [-136, -62],
  ];
  const flowerMat = getStylizedMaterial('w02-wildflower-yellow', { color: 0xfde047, roughness: 0.6 });
  const stemMat = getStylizedMaterial('w02-wildflower-stem', { color: 0x22c55e, roughness: 0.85 });
  const stemInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.18, 0.35, 0.45, 6),
    stemMat,
    flowerCoords.length,
  );
  const petalInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.24, 0),
    flowerMat,
    flowerCoords.length,
  );
  flowerCoords.forEach(([fx, fz], idx) => {
    dummy.position.set(fx, groundY + 0.22, fz);
    dummy.updateMatrix();
    stemInst.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(fx, groundY + 0.52, fz);
    dummy.updateMatrix();
    petalInst.setMatrixAt(idx, dummy.matrix);
  });
  propsGroup.add(stemInst);
  propsGroup.add(petalInst);
  vctx.stats.instancedGroups += 2;

  // -------------------------------------------------------------------------
  // 3. Destructible Tactical Cover: Supply Crates, Barrels & Picket Fences
  // -------------------------------------------------------------------------
  const cratePositions: Array<[number, number, number]> = [
    [-118, groundY, -104],
    [-119.3, groundY, -104],
    [-118.6, groundY + 1.15, -104],
    [-118, groundY, -116],
    [-142, groundY, -103],
    [-142, groundY, -117],
    [-196, groundY, -103],
    [-203, groundY, -90],
    [-162, groundY, -142],
    [-178, groundY, -142],
  ];
  for (const [cx, cy, cz] of cratePositions) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), crateMat);
    crate.position.set(cx, cy + 0.575, cz);
    crate.castShadow = true;
    crate.receiveShadow = true;
    addDestructibleProp(vctx, {
      idPrefix: 'supply-crate',
      object: crate,
      parent: propsGroup,
      hp: 80,
      material: 'wood',
      label: '羊村木箱',
      aabb: {
        minX: cx - 0.58,
        maxX: cx + 0.58,
        minY: cy,
        maxY: cy + 1.15,
        minZ: cz - 0.58,
        maxZ: cz + 0.58,
      },
    });
  }

  const barrelPositions: Array<[number, number]> = [
    [-152, -77],
    [-193, -74],
    [-200, -142],
    [-143, -142],
    [-206, -84],
    [-128, -116],
  ];
  for (const [bx, bz] of barrelPositions) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 1.15, 10), barrelMat);
    barrel.position.set(bx, groundY + 0.575, bz);
    barrel.castShadow = true;
    addDestructibleProp(vctx, {
      idPrefix: 'apple-barrel',
      object: barrel,
      parent: propsGroup,
      hp: 60,
      material: 'wood',
      label: '青草汁木桶',
      aabb: {
        minX: bx - 0.48,
        maxX: bx + 0.48,
        minY: groundY,
        maxY: groundY + 1.15,
        minZ: bz - 0.48,
        maxZ: bz + 0.48,
      },
    });
  }

  // Destructible White Picket Fence Runs framing cottage lawns (kept well clear of doors!)
  const fenceRuns: Array<{ cx: number; cz: number; lenX: number; lenZ: number }> = [
    { cx: -146, cz: -64.8, lenX: 6.4, lenZ: 0.24 }, // South of Weslie's cottage
    { cx: -186, cz: -62.8, lenX: 6.4, lenZ: 0.24 }, // South of Tibbie's cottage
    { cx: -136, cz: -153.2, lenX: 6.4, lenZ: 0.24 }, // North of Sparky's cottage
    { cx: -206, cz: -153.2, lenX: 6.4, lenZ: 0.24 }, // North of Paddi's cottage
    { cx: -131, cz: -102, lenX: 0.24, lenZ: 5.2 }, // Gate road side fence
    { cx: -131, cz: -118, lenX: 0.24, lenZ: 5.2 }, // Gate road side fence
  ];
  for (const fr of fenceRuns) {
    const fenceGroup = new THREE.Group();
    fenceGroup.position.set(fr.cx, groundY, fr.cz);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.24, fr.lenX), 0.16, Math.max(0.24, fr.lenZ)),
      picketMat,
    );
    rail.position.y = 0.72;
    fenceGroup.add(rail);
    const alongX = fr.lenX > fr.lenZ;
    const span = alongX ? fr.lenX : fr.lenZ;
    const pickets = Math.max(3, Math.floor(span / 0.65));
    for (let i = 0; i <= pickets; i++) {
      const off = -span * 0.5 + (i / pickets) * span;
      const pk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), picketMat);
      pk.position.set(alongX ? off : 0, 0.52, alongX ? 0 : off);
      pk.castShadow = true;
      fenceGroup.add(pk);
    }
    addDestructibleProp(vctx, {
      idPrefix: 'picket-fence',
      object: fenceGroup,
      parent: propsGroup,
      hp: 50,
      material: 'wood',
      label: '羊村白色木栅栏',
      aabb: {
        minX: fr.cx - fr.lenX * 0.5 - 0.1,
        maxX: fr.cx + fr.lenX * 0.5 + 0.1,
        minY: groundY,
        maxY: groundY + 1.1,
        minZ: fr.cz - fr.lenZ * 0.5 - 0.1,
        maxZ: fr.cz + fr.lenZ * 0.5 + 0.1,
      },
    });
  }

  // -------------------------------------------------------------------------
  // 4. 28 Tactical Loot Anchors (10 Chests, 16 Floor Loot, 2 Vehicle Pads)
  // -------------------------------------------------------------------------
  const plaza = GOAT_VILLAGE_SITES.centralPlaza;
  const lab = GOAT_VILLAGE_SITES.slowyLab;
  const school = GOAT_VILLAGE_SITES.school;

  // 10 High-Tier Chests
  registerLoot(vctx, 'chest-plaza', { x: plaza.x, y: groundY + 0.6, z: plaza.z + 5.2 }, 'chest');
  registerLoot(
    vctx,
    'chest-clocktower',
    { x: CLOCK_TOWER_POS.x - 1.5, y: CLOCK_TOWER_DECK_Y + 0.5, z: CLOCK_TOWER_POS.z + 1.6 },
    'chest',
  );
  registerLoot(
    vctx,
    'chest-slowylab-roof',
    { x: lab.x - 4.8, y: SLOWY_LAB_ROOF_Y + 0.5, z: lab.z + 3.2 },
    'chest',
  );
  registerLoot(
    vctx,
    'chest-slowylab-interior',
    { x: lab.x - 3.6, y: groundY + 0.7, z: lab.z + 2.8 },
    'chest',
  );
  registerLoot(
    vctx,
    'chest-school-2f',
    { x: school.x + 2.2, y: SCHOOL_BALCONY_Y + 0.5, z: school.z - 4.5 },
    'chest',
  );
  registerLoot(
    vctx,
    'chest-warehouse-loft',
    { x: -219.2, y: WAREHOUSE_LOFT_Y + 0.5, z: -78.0 },
    'chest',
  );
  registerLoot(vctx, 'chest-watchtower-ne', { x: -126.0, y: groundY + 6.9, z: -154.0 }, 'chest');
  registerLoot(vctx, 'chest-watchtower-se', { x: -126.0, y: groundY + 6.9, z: -66.0 }, 'chest');
  registerLoot(vctx, 'chest-watchtower-sw', { x: -210.0, y: groundY + 6.9, z: -62.0 }, 'chest');
  registerLoot(vctx, 'chest-watchtower-nw', { x: -214.0, y: groundY + 6.9, z: -156.0 }, 'chest');

  // 16 Floor Loot Spawns across all cottages, school, warehouse, and courtyards
  registerLoot(vctx, 'floor-weslie-in', { x: -146.5, y: groundY + 0.7, z: -72.0 }, 'floor');
  registerLoot(vctx, 'floor-weslie-balc', { x: -140.0, y: groundY + 4.4, z: -72.0 }, 'floor');
  registerLoot(vctx, 'floor-tibbie-in', { x: -186.0, y: groundY + 0.7, z: -70.0 }, 'floor');
  registerLoot(vctx, 'floor-paddi-in', { x: -206.0, y: groundY + 0.7, z: -146.0 }, 'floor');
  registerLoot(vctx, 'floor-sparky-in', { x: -136.0, y: groundY + 0.7, z: -146.0 }, 'floor');
  registerLoot(vctx, 'floor-sparky-court', { x: -136.0, y: groundY + 0.5, z: -137.5 }, 'floor');
  registerLoot(vctx, 'floor-jonie-in', { x: -154.0, y: groundY + 0.7, z: -124.0 }, 'floor');
  registerLoot(vctx, 'floor-slowy-wing', { x: -157.8, y: groundY + 0.7, z: -158.0 }, 'floor');
  registerLoot(vctx, 'floor-school-1f', { x: school.x, y: groundY + 0.7, z: school.z + 5.8 }, 'floor');
  registerLoot(
    vctx,
    'floor-school-balc',
    { x: school.x + 7.4, y: SCHOOL_BALCONY_Y + 0.5, z: school.z },
    'floor',
  );
  registerLoot(vctx, 'floor-warehouse-1f', { x: -214.5, y: groundY + 0.7, z: -78.0 }, 'floor');
  registerLoot(vctx, 'floor-gate-bridge', { x: -108.0, y: groundY + 7.7, z: -113.0 }, 'floor');
  registerLoot(
    vctx,
    'floor-clocktower-1f',
    { x: CLOCK_TOWER_POS.x + 1.0, y: groundY + 0.7, z: CLOCK_TOWER_POS.z },
    'floor',
  );
  registerLoot(vctx, 'floor-east-road', { x: -148.0, y: groundY + 0.5, z: -110.0 }, 'floor');
  registerLoot(vctx, 'floor-south-yard', { x: -168.0, y: groundY + 0.5, z: -85.0 }, 'floor');
  registerLoot(vctx, 'floor-north-yard', { x: -186.0, y: groundY + 0.5, z: -144.0 }, 'floor');

  // 2 Vehicle Spawn Pads near Main Gate
  registerLoot(vctx, 'vehicle-gate-main', { x: -120.0, y: groundY + 0.25, z: -110.0 }, 'vehicle');
  registerLoot(vctx, 'vehicle-gate-south', { x: -124.0, y: groundY + 0.25, z: -96.0 }, 'vehicle');

  // -------------------------------------------------------------------------
  // 5. 3 Tactical Ziplines with Pylons & Visual Steel Cables
  // -------------------------------------------------------------------------
  const ziplines: Array<{ id: string; start: Vec3; end: Vec3 }> = [
    {
      id: 'clock-to-lab',
      start: { x: CLOCK_TOWER_POS.x + 2.4, y: CLOCK_TOWER_DECK_Y + 1.8, z: CLOCK_TOWER_POS.z - 2.6 },
      end: { x: lab.x - 5.2, y: SLOWY_LAB_ROOF_Y + 1.8, z: lab.z + 5.6 },
    },
    {
      id: 'lab-to-ne-tower',
      start: { x: lab.x + 6.4, y: SLOWY_LAB_ROOF_Y + 1.8, z: lab.z + 1.2 },
      end: { x: -126.0, y: groundY + 8.4, z: -154.0 },
    },
    {
      id: 'clock-to-school',
      start: { x: CLOCK_TOWER_POS.x - 2.8, y: CLOCK_TOWER_DECK_Y + 1.8, z: CLOCK_TOWER_POS.z + 2.2 },
      end: { x: school.x + 7.4, y: SCHOOL_BALCONY_Y + 1.8, z: school.z - 3.2 },
    },
  ];

  const upAxis = new THREE.Vector3(0, 1, 0);
  for (const zl of ziplines) {
    registerZipline(vctx, zl.id, zl.start, zl.end);
    // Pylon posts at start and end
    for (const pt of [zl.start, zl.end]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.0, 8), ironMat);
      pylon.position.set(pt.x, pt.y - 0.9, pt.z);
      propsGroup.add(pylon);
      const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 12), padGlowMat);
      pulley.position.set(pt.x, pt.y, pt.z);
      propsGroup.add(pulley);
    }
    // Connecting cable mesh
    const a = new THREE.Vector3(zl.start.x, zl.start.y, zl.start.z);
    const b = new THREE.Vector3(zl.end.x, zl.end.y, zl.end.z);
    const delta = new THREE.Vector3().subVectors(b, a);
    const dist = delta.length();
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, dist, 6), cableMat);
    cable.position.copy(a).addScaledVector(delta, 0.5);
    cable.quaternion.setFromUnitVectors(upAxis, delta.normalize());
    propsGroup.add(cable);
  }

  // -------------------------------------------------------------------------
  // 6. 2 Animated Tactical Launch Pads (Clock Tower Roof & Main Gate Rampart)
  // -------------------------------------------------------------------------
  const launchPadDefs: Array<{ id: string; position: Vec3; impulse: Vec3 }> = [
    {
      id: 'clocktower-deck',
      position: { x: CLOCK_TOWER_POS.x + 1.2, y: CLOCK_TOWER_DECK_Y + 0.12, z: CLOCK_TOWER_POS.z + 1.4 },
      impulse: { x: 14, y: 24, z: 6 },
    },
    {
      id: 'maingate-rampart',
      position: { x: GOAT_VILLAGE_SITES.mainGate.x, y: groundY + 7.32, z: GOAT_VILLAGE_SITES.mainGate.z },
      impulse: { x: 24, y: 22, z: 0 },
    },
  ];

  const launchRings: THREE.Mesh[] = [];
  for (const lp of launchPadDefs) {
    registerLaunchPad(vctx, lp.id, lp.position, lp.impulse);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.22, 16), padBaseMat);
    base.position.set(lp.position.x, lp.position.y + 0.08, lp.position.z);
    propsGroup.add(base);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.11, 8, 20), padGlowMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(lp.position.x, lp.position.y + 0.26, lp.position.z);
    propsGroup.add(ring);
    launchRings.push(ring);
  }

  // -------------------------------------------------------------------------
  // 7. Ambient Glow Animations (Launch Pads, Street Lanterns, Cottage Windows)
  // -------------------------------------------------------------------------
  vctx.animatables.push((elapsed: number) => {
    const padGlow = 1.0 + Math.sin(elapsed * 5.2) * 0.45;
    padGlowMat.emissiveIntensity = padGlow;
    for (let i = 0; i < launchRings.length; i++) {
      const r = launchRings[i]!;
      const s = 0.92 + Math.sin(elapsed * 4.5 + i) * 0.09;
      r.scale.set(s, s, 1);
    }

    const warmPulse = 0.45 + Math.sin(elapsed * 1.4) * 0.12;
    lanternGlowMat.emissiveIntensity = 0.85 + Math.sin(elapsed * 2.3) * 0.15;
    for (let i = 0; i < vctx.glowingWindowMats.length; i++) {
      vctx.glowingWindowMats[i]!.emissiveIntensity = warmPulse;
    }
  });
}
