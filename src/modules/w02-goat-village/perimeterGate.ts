import * as THREE from 'three';
import { GOAT_VILLAGE_SITES } from '@contracts/index';
import { getStylizedMaterial } from '@core/index';
import {
  addStaticBox,
  buildSteppedStairs,
  createSiteGroup,
  getPlasterMaterial,
  getShingleMaterial,
  getSignMaterial,
  getWoodPlankMaterial,
  registerStaticAABB,
  type VillageBuildContext,
} from './villageBuilderUtils';

interface WallSegment {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  hasSallyPort?: boolean;
}

/**
 * M1: Iconic Goat Village Main Gate (羊村铁门), Electric Fence Perimeter Wall (羊村铁栅栏围墙),
 * and 4 Climbable Corner Watchtowers.
 */
export function buildPerimeterAndMainGate(vctx: VillageBuildContext): void {
  const gate = GOAT_VILLAGE_SITES.mainGate; // (-108, 8, -110)
  const center = GOAT_VILLAGE_SITES.centralPlaza; // (-170, 8, -110)
  const groundY = gate.y; // 8

  const group = createSiteGroup(vctx, 'mainGate', gate, '羊村大门与铁栅栏围墙');

  // Shared materials
  const stoneMat = getPlasterMaterial('gate-stone', '#f1f5f9', '#cbd5e1', 0.68);
  const stoneTrimMat = getStylizedMaterial('w02-gate-trim', { color: 0xe2e8f0, roughness: 0.55 });
  const ironMat = getStylizedMaterial('w02-iron-dark', {
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.72,
  });
  const archBlueMat = getStylizedMaterial('w02-gate-arch-blue', {
    color: 0x0ea5e9,
    roughness: 0.38,
    metalness: 0.25,
  });
  const goldMat = getStylizedMaterial('w02-gate-gold', {
    color: 0xfacc15,
    roughness: 0.3,
    metalness: 0.65,
  });
  const electricMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x00d9ff,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.2,
  });
  const towerRoofMat = getShingleMaterial('watchtower-blue', '#2563eb', '#1d4ed8');
  const woodDeckMat = getWoodPlankMaterial('watchtower-deck', '#b45309', '#78350f');
  const signMat = getSignMaterial('goat-village-main', '羊 村', '#0284c7', '#fef08a', '#facc15');
  const crestMat = getSignMaterial('goat-crest', '羊', '#facc15', '#1e3a8a', '#ffffff');

  // -------------------------------------------------------------------------
  // 1. Iconic Main Gate (羊村大门) at (-108, 8, -110), facing East (+X)
  //    Wide 11.6m passable roadway between twin gatehouse towers at z=-117 and z=-103
  // -------------------------------------------------------------------------
  const pillarHalfSpan = 7.4; // z = -117.4 and z = -102.6
  const pillarW = 2.8;
  const pillarH = 9.2;

  for (const side of [-1, 1]) {
    const pz = gate.z + side * pillarHalfSpan;
    // Lower solid gatehouse tower
    addStaticBox(vctx, group, {
      cx: gate.x,
      cy: groundY + pillarH * 0.5,
      cz: pz,
      sx: pillarW,
      sy: pillarH,
      sz: pillarW,
      mat: stoneMat,
      idPrefix: 'gate-tower',
      materialKind: 'stone',
    });
    // Stone base plinth
    addStaticBox(vctx, group, {
      cx: gate.x,
      cy: groundY + 0.55,
      cz: pz,
      sx: pillarW + 0.6,
      sy: 1.1,
      sz: pillarW + 0.6,
      mat: stoneTrimMat,
      collider: false,
    });
    // Upper tower cornice cap
    addStaticBox(vctx, group, {
      cx: gate.x,
      cy: groundY + pillarH + 0.25,
      cz: pz,
      sx: pillarW + 0.7,
      sy: 0.5,
      sz: pillarW + 0.7,
      mat: archBlueMat,
      collider: false,
    });
    // Cute conical turret cap on each gatehouse pillar
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.8, 8), towerRoofMat);
    cap.position.set(gate.x, groundY + pillarH + 1.9, pz);
    cap.castShadow = true;
    group.add(cap);
    // Golden finial orb
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), goldMat);
    orb.position.set(gate.x, groundY + pillarH + 3.45, pz);
    group.add(orb);

    // Open double iron gate leaves folded inward (-X) so roadway is 100% open & passable!
    const leafLen = 4.6;
    const leafZ = gate.z + side * (pillarHalfSpan - 1.55);
    addStaticBox(vctx, group, {
      cx: gate.x - leafLen * 0.5 - 0.6,
      cy: groundY + 2.4,
      cz: leafZ,
      sx: leafLen,
      sy: 4.8,
      sz: 0.26,
      mat: ironMat,
      idPrefix: 'gate-leaf',
      materialKind: 'metal',
    });
    // Decorative iron bars on gate leaf
    addStaticBox(vctx, group, {
      cx: gate.x - leafLen * 0.5 - 0.6,
      cy: groundY + 4.9,
      cz: leafZ,
      sx: leafLen,
      sy: 0.22,
      sz: 0.34,
      mat: goldMat,
      collider: false,
    });
  }

  // Record main gate roadway doorway audit (11m wide × 6.5m tall clear opening!)
  vctx.stats.doorways += 1;
  vctx.doorwayAudits.push({
    id: 'w02-mainGate-archway',
    site: 'mainGate',
    center: { x: gate.x, y: groundY + 3.2, z: gate.z },
    clearBox: {
      minX: gate.x - 2.2,
      maxX: gate.x + 2.2,
      minY: groundY + 0.3,
      maxY: groundY + 6.5,
      minZ: gate.z - 5.2,
      maxZ: gate.z + 5.2,
    },
  });

  // Walkable Rampart Bridge spanning over the Main Gate at y = groundY + 7.2
  const bridgeTopY = groundY + 7.2;
  addStaticBox(vctx, group, {
    cx: gate.x,
    cy: bridgeTopY - 0.3,
    cz: gate.z,
    sx: 3.2,
    sy: 0.6,
    sz: pillarHalfSpan * 2 - pillarW + 0.4,
    mat: stoneMat,
    idPrefix: 'gate-bridge',
    materialKind: 'stone',
  });
  // East & West bridge parapets
  for (const sideX of [-1.45, 1.45]) {
    addStaticBox(vctx, group, {
      cx: gate.x + sideX,
      cy: bridgeTopY + 0.55,
      cz: gate.z,
      sx: 0.28,
      sy: 1.1,
      sz: pillarHalfSpan * 2 - pillarW,
      mat: archBlueMat,
      idPrefix: 'gate-parapet',
      materialKind: 'stone',
    });
  }

  // Climbable Rear Staircase (inside village on South side of gate) up to Gate Rampart Bridge!
  buildSteppedStairs(vctx, group, {
    site: 'gate-rampart',
    startX: gate.x - 10.6,
    startY: groundY,
    startZ: gate.z + pillarHalfSpan + 2.4,
    direction: 'x+',
    runLength: 9.2,
    riseHeight: 7.2,
    width: 2.2,
    stepMat: woodDeckMat,
    railMat: ironMat,
    materialKind: 'wood',
  });
  // Landing connecting stairs to bridge
  addStaticBox(vctx, group, {
    cx: gate.x,
    cy: bridgeTopY - 0.25,
    cz: gate.z + pillarHalfSpan + 2.4,
    sx: 2.8,
    sy: 0.5,
    sz: 2.6,
    mat: woodDeckMat,
    idPrefix: 'gate-landing',
    materialKind: 'wood',
  });

  // Iconic Curved Sky-Blue Iron Arch & "羊村" Emblem above the bridge
  const archSpan = 16.4;
  const archCenterY = groundY + 8.6;
  const archSegments = 10;
  for (let i = 0; i < archSegments; i++) {
    const a0 = (i / archSegments) * Math.PI;
    const a1 = ((i + 1) / archSegments) * Math.PI;
    const amid = (a0 + a1) * 0.5;
    const az = gate.z + Math.cos(amid) * (archSpan * 0.5);
    const ay = archCenterY + Math.sin(amid) * 4.4;
    const segLen = (Math.PI * archSpan * 0.5) / archSegments + 0.22;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, segLen), archBlueMat);
    seg.position.set(gate.x + 0.6, ay, az);
    seg.rotation.x = amid - Math.PI * 0.5;
    seg.castShadow = true;
    group.add(seg);
  }

  // "羊村" Plaque facing East (+X) and West (-X)
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 6.2), signMat);
  plaque.position.set(gate.x + 1.1, groundY + 10.6, gate.z);
  plaque.castShadow = true;
  group.add(plaque);

  // Sculpted Golden "羊" Crest Shield at the apex of the arch
  const crestDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.42, 20), crestMat);
  crestDisc.rotation.z = Math.PI * 0.5;
  crestDisc.position.set(gate.x + 0.9, groundY + 13.7, gate.z);
  crestDisc.castShadow = true;
  group.add(crestDisc);

  // Stylized Golden Sheep Horns flanking the crest
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.22, 8, 16, Math.PI * 1.25),
      goldMat,
    );
    horn.position.set(gate.x + 0.9, groundY + 13.9, gate.z + side * 1.85);
    horn.rotation.y = Math.PI * 0.5;
    horn.rotation.z = side > 0 ? -0.4 : Math.PI + 0.4;
    group.add(horn);
  }

  // Animated Rotating Guard Spotlight atop North Gate Pillar
  const spotlightPivot = new THREE.Group();
  spotlightPivot.position.set(gate.x + 0.8, groundY + pillarH + 0.9, gate.z - pillarHalfSpan);
  const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.9, 10), ironMat);
  lampHead.rotation.z = Math.PI * 0.42;
  lampHead.position.x = 0.45;
  spotlightPivot.add(lampHead);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(new THREE.ConeGeometry(2.4, 14, 12, 1, true), beamMat);
  beamCone.rotation.z = Math.PI * 0.38;
  beamCone.position.set(6.8, -2.6, 0);
  spotlightPivot.add(beamCone);
  group.add(spotlightPivot);

  // -------------------------------------------------------------------------
  // 2. Electric Fence Perimeter Wall (16-sided loop around Goat Village)
  //    Radius = 65.5m (East face flush at x = -108), all inside flatRadius = 68m!
  // -------------------------------------------------------------------------
  const wallR = 65.2;
  const vertices: Array<{ x: number; z: number }> = [];
  // Gate south post at (-108, -101.2) -> clockwise around S, W, N -> Gate north post at (-108, -118.8)
  const startAngle = Math.atan2(8.8, 62); // ~ +8.08 deg (SE of gate)
  const endAngle = Math.PI * 2 - startAngle; // ~ 351.92 deg (NE of gate)
  const ringSteps = 16;

  vertices.push({ x: gate.x, z: gate.z + pillarHalfSpan + 1.4 });
  for (let i = 1; i < ringSteps; i++) {
    const t = i / ringSteps;
    const angle = startAngle + t * (endAngle - startAngle);
    vertices.push({
      x: center.x + Math.cos(angle) * wallR,
      z: center.z + Math.sin(angle) * wallR,
    });
  }
  vertices.push({ x: gate.x, z: gate.z - pillarHalfSpan - 1.4 });

  const segments: WallSegment[] = [];
  for (let i = 0; i < vertices.length - 1; i++) {
    const v0 = vertices[i]!;
    const v1 = vertices[i + 1]!;
    // Add passable sally-port doorways on South (i === 4) and North-West (i === 11) segments for flanking!
    segments.push({
      x0: v0.x,
      z0: v0.z,
      x1: v1.x,
      z1: v1.z,
      hasSallyPort: i === 4 || i === 11,
    });
  }

  // Collect instanced transforms for posts, iron pickets, and electric insulator coils
  const postMatrices: THREE.Matrix4[] = [];
  const picketMatrices: THREE.Matrix4[] = [];
  const coilMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const wireMeshes: THREE.Mesh[] = [];
  const wallHeight = 4.6;
  const plinthHeight = 1.15;

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const seg = segments[sIdx]!;
    const dx = seg.x1 - seg.x0;
    const dz = seg.z1 - seg.z0;
    const segLen = Math.hypot(dx, dz);
    const angleY = Math.atan2(dx, dz);

    // Corner concrete post at v0
    dummy.position.set(seg.x0, groundY + wallHeight * 0.5 + 0.2, seg.z0);
    dummy.rotation.set(0, angleY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postMatrices.push(dummy.matrix.clone());

    // Two electric insulator coils stacked atop each corner post
    for (const cyOff of [wallHeight + 0.55, wallHeight + 1.05]) {
      dummy.position.set(seg.x0, groundY + cyOff, seg.z0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      coilMatrices.push(dummy.matrix.clone());
    }

    // Build sub-spans (leave a 4.2m wide passable archway in the center if hasSallyPort)
    const subSpans: Array<[number, number]> = seg.hasSallyPort
      ? [
          [0, 0.5 - 2.1 / segLen],
          [0.5 + 2.1 / segLen, 1],
        ]
      : [[0, 1]];

    if (seg.hasSallyPort) {
      const mx = (seg.x0 + seg.x1) * 0.5;
      const mz = (seg.z0 + seg.z1) * 0.5;
      // Overhead arch bar above sally-port (high at y = groundY + 4.3, leaving clear walkthrough!)
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 4.6), archBlueMat);
      lintel.position.set(mx, groundY + 4.3, mz);
      lintel.rotation.y = angleY;
      lintel.castShadow = true;
      group.add(lintel);

      vctx.stats.doorways += 1;
      vctx.doorwayAudits.push({
        id: `w02-sallyport-${sIdx}`,
        site: 'mainGate',
        center: { x: mx, y: groundY + 1.8, z: mz },
        clearBox: {
          minX: mx - 1.1,
          maxX: mx + 1.1,
          minY: groundY + 0.25,
          maxY: groundY + 3.4,
          minZ: mz - 1.1,
          maxZ: mz + 1.1,
        },
      });
    }

    for (const [t0, t1] of subSpans) {
      if (t1 - t0 <= 0.05) continue;
      const sx0 = seg.x0 + dx * t0;
      const sz0 = seg.z0 + dz * t0;
      const sx1 = seg.x0 + dx * t1;
      const sz1 = seg.z0 + dz * t1;
      const subLen = Math.hypot(sx1 - sx0, sz1 - sz0);
      const midX = (sx0 + sx1) * 0.5;
      const midZ = (sz0 + sz1) * 0.5;

      // Low stone base wall
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.72, plinthHeight, subLen), stoneMat);
      plinth.position.set(midX, groundY + plinthHeight * 0.5, midZ);
      plinth.rotation.y = angleY;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      // Upper iron crossbars
      for (const barY of [groundY + 1.6, groundY + 3.85]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, subLen), ironMat);
        bar.position.set(midX, barY, midZ);
        bar.rotation.y = angleY;
        group.add(bar);
      }

      // Glowing electric top wires (2 strands)
      for (const wireY of [groundY + wallHeight + 0.55, groundY + wallHeight + 1.05]) {
        const wire = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, subLen), electricMat);
        wire.position.set(midX, wireY, midZ);
        wire.rotation.y = angleY;
        group.add(wire);
        wireMeshes.push(wire);
      }

      // Instanced iron fence pickets along span
      const picketCount = Math.max(2, Math.floor(subLen / 0.95));
      for (let p = 1; p < picketCount; p++) {
        const pt = p / picketCount;
        dummy.position.set(
          sx0 + (sx1 - sx0) * pt,
          groundY + plinthHeight + (wallHeight - plinthHeight) * 0.5,
          sz0 + (sz1 - sz0) * pt,
        );
        dummy.rotation.set(0, angleY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        picketMatrices.push(dummy.matrix.clone());
      }

      // Register segmented AABB colliders along diagonal wall (tight 2.8m chunks so no giant phantom boxes!)
      const colliderChunks = Math.max(2, Math.ceil(subLen / 3.2));
      for (let c = 0; c < colliderChunks; c++) {
        const ca = c / colliderChunks;
        const cb = (c + 1) / colliderChunks;
        const cx0 = sx0 + (sx1 - sx0) * ca;
        const cz0 = sz0 + (sz1 - sz0) * ca;
        const cx1 = sx0 + (sx1 - sx0) * cb;
        const cz1 = sz0 + (sz1 - sz0) * cb;
        registerStaticAABB(
          vctx,
          'perimeter-wall',
          {
            minX: Math.min(cx0, cx1) - 0.35,
            maxX: Math.max(cx0, cx1) + 0.35,
            minY: groundY,
            maxY: groundY + wallHeight + 0.4,
            minZ: Math.min(cz0, cz1) - 0.35,
            maxZ: Math.max(cz0, cz1) + 0.35,
          },
          'metal',
        );
      }
    }
  }

  // Final end post
  const lastV = vertices[vertices.length - 1]!;
  dummy.position.set(lastV.x, groundY + wallHeight * 0.5 + 0.2, lastV.z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  postMatrices.push(dummy.matrix.clone());

  // Create InstancedMeshes for posts, pickets, and insulator coils
  const postInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.95, wallHeight + 0.4, 0.95),
    stoneMat,
    postMatrices.length,
  );
  postMatrices.forEach((m, idx) => postInst.setMatrixAt(idx, m));
  postInst.castShadow = true;
  postInst.receiveShadow = true;
  group.add(postInst);

  const picketInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.06, 0.06, wallHeight - plinthHeight + 0.35, 6),
    ironMat,
    picketMatrices.length,
  );
  picketMatrices.forEach((m, idx) => picketInst.setMatrixAt(idx, m));
  group.add(picketInst);

  const coilInst = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.28, 0.1, 6, 12),
    electricMat,
    coilMatrices.length,
  );
  coilMatrices.forEach((m, idx) => coilInst.setMatrixAt(idx, m));
  group.add(coilInst);
  vctx.stats.instancedGroups += 3;

  // -------------------------------------------------------------------------
  // 3. Four Corner Watchtowers (NE, SE, SW, NW) with Climbable Stepped Ramps
  // -------------------------------------------------------------------------
  const towerConfigs: Array<{
    key: string;
    x: number;
    z: number;
    stairDir: 'x+' | 'x-' | 'z+' | 'z-';
    stairOffsetX: number;
    stairOffsetZ: number;
  }> = [
    { key: 'ne', x: -126, z: -154, stairDir: 'x+', stairOffsetX: -7.8, stairOffsetZ: 0 },
    { key: 'se', x: -126, z: -66, stairDir: 'x+', stairOffsetX: -7.8, stairOffsetZ: 0 },
    { key: 'sw', x: -210, z: -62, stairDir: 'z+', stairOffsetX: 0, stairOffsetZ: -7.8 },
    { key: 'nw', x: -214, z: -156, stairDir: 'x-', stairOffsetX: 7.8, stairOffsetZ: 0 },
  ];

  const deckY = groundY + 6.4;
  const towerW = 4.6;

  for (const tw of towerConfigs) {
    // 4 corner timber/stone support stilts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addStaticBox(vctx, group, {
          cx: tw.x + sx * (towerW * 0.5 - 0.35),
          cy: groundY + 3.2,
          cz: tw.z + sz * (towerW * 0.5 - 0.35),
          sx: 0.55,
          sy: 6.4,
          sz: 0.55,
          mat: woodDeckMat,
          idPrefix: `watchtower-${tw.key}-leg`,
          materialKind: 'wood',
        });
      }
    }

    // Elevated sniper deck
    addStaticBox(vctx, group, {
      cx: tw.x,
      cy: deckY - 0.2,
      cz: tw.z,
      sx: towerW,
      sy: 0.4,
      sz: towerW,
      mat: woodDeckMat,
      idPrefix: `watchtower-${tw.key}-deck`,
      materialKind: 'wood',
    });

    // Chest-high battlements on the 3 sides NOT connected to the ramp
    const sides: Array<{ name: 'x-' | 'x+' | 'z-' | 'z+'; cx: number; cz: number; sx: number; sz: number }> = [
      { name: 'x-', cx: tw.x - towerW * 0.5 + 0.16, cz: tw.z, sx: 0.32, sz: towerW },
      { name: 'x+', cx: tw.x + towerW * 0.5 - 0.16, cz: tw.z, sx: 0.32, sz: towerW },
      { name: 'z-', cx: tw.x, cz: tw.z - towerW * 0.5 + 0.16, sx: towerW, sz: 0.32 },
      { name: 'z+', cx: tw.x, cz: tw.z + towerW * 0.5 - 0.16, sx: towerW, sz: 0.32 },
    ];
    const openSide: 'x-' | 'x+' | 'z-' | 'z+' =
      tw.stairDir === 'x+'
        ? 'x-'
        : tw.stairDir === 'x-'
          ? 'x+'
          : tw.stairDir === 'z+'
            ? 'z-'
            : 'z+';

    for (const s of sides) {
      if (s.name === openSide) continue;
      addStaticBox(vctx, group, {
        cx: s.cx,
        cy: deckY + 0.55,
        cz: s.cz,
        sx: s.sx,
        sy: 1.1,
        sz: s.sz,
        mat: stoneMat,
        idPrefix: `watchtower-${tw.key}-rail`,
        materialKind: 'stone',
      });
    }

    // 4 upper roof posts + pyramid roof
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addStaticBox(vctx, group, {
          cx: tw.x + sx * (towerW * 0.5 - 0.25),
          cy: deckY + 1.65,
          cz: tw.z + sz * (towerW * 0.5 - 0.25),
          sx: 0.26,
          sy: 3.3,
          sz: 0.26,
          mat: woodDeckMat,
          collider: false,
        });
      }
    }
    const roofCone = new THREE.Mesh(new THREE.ConeGeometry(3.85, 2.5, 4), towerRoofMat);
    roofCone.position.set(tw.x, deckY + 4.45, tw.z);
    roofCone.rotation.y = Math.PI * 0.25;
    roofCone.castShadow = true;
    group.add(roofCone);

    // Climbable stepped wooden ramp from village interior up to the watchtower deck
    buildSteppedStairs(vctx, group, {
      site: `watchtower-${tw.key}`,
      startX: tw.x + tw.stairOffsetX,
      startY: groundY,
      startZ: tw.z + tw.stairOffsetZ,
      direction: tw.stairDir,
      runLength: 5.5,
      riseHeight: 6.4,
      width: 2.0,
      stepMat: woodDeckMat,
      railMat: ironMat,
      materialKind: 'wood',
    });
  }

  // -------------------------------------------------------------------------
  // 4. Animations: Pulsing Electric Fence Energy & Sweeping Gate Spotlight
  // -------------------------------------------------------------------------
  vctx.animatables.push((elapsed: number) => {
    const pulse = 1.1 + Math.sin(elapsed * 7.5) * 0.55 + Math.sin(elapsed * 19.3) * 0.25;
    electricMat.emissiveIntensity = Math.max(0.45, pulse);
    spotlightPivot.rotation.y = Math.sin(elapsed * 0.65) * 0.72;
    // Slight shimmer on electric wire scale
    const wireThick = 0.85 + Math.sin(elapsed * 14) * 0.25;
    for (let i = 0; i < wireMeshes.length; i++) {
      wireMeshes[i]!.scale.y = wireThick;
    }
  });
}
