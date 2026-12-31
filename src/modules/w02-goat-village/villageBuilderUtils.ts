import * as THREE from 'three';
import {
  POI_BY_ID,
  type AABB,
  type BuildMaterial,
  type IWorldContext,
  type LaunchPadAnchor,
  type LootAnchor,
  type Vec3,
  type ZiplineAnchor,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

export interface DoorwayAudit {
  id: string;
  site: string;
  center: Vec3;
  clearBox: AABB;
}

export interface DestructibleBinding {
  colliderId: string;
  object: THREE.Object3D;
  destroyed: boolean;
}

export type AnimatableUpdater = (elapsed: number, dt: number) => void;

export interface VillageStats {
  staticColliders: number;
  destructibleProps: number;
  doorways: number;
  windows: number;
  instancedGroups: number;
}

export interface VillageBuildContext {
  readonly ctx: IWorldContext;
  readonly root: THREE.Group;
  readonly siteGroups: Map<string, THREE.Group>;
  readonly animatables: AnimatableUpdater[];
  readonly destructibles: DestructibleBinding[];
  readonly doorwayAudits: DoorwayAudit[];
  readonly colliderIds: string[];
  readonly glowingWindowMats: THREE.MeshStandardMaterial[];
  readonly stats: VillageStats;
  nextId(prefix: string): string;
}

export function createVillageBuildContext(ctx: IWorldContext): VillageBuildContext {
  const root = new THREE.Group();
  root.name = 'w02-goat-village-root';
  let seq = 0;

  return {
    ctx,
    root,
    siteGroups: new Map<string, THREE.Group>(),
    animatables: [],
    destructibles: [],
    doorwayAudits: [],
    colliderIds: [],
    glowingWindowMats: [],
    stats: {
      staticColliders: 0,
      destructibleProps: 0,
      doorways: 0,
      windows: 0,
      instancedGroups: 0,
    },
    nextId(prefix: string): string {
      seq += 1;
      return `w02-${prefix}-${seq}`;
    },
  };
}

export function createSiteGroup(
  vctx: VillageBuildContext,
  siteKey: string,
  sitePos: Vec3,
  displayName: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `w02-site-${siteKey}`;
  group.userData = {
    siteKey,
    displayName,
    sitePosition: { ...sitePos },
    ownerWindow: 'w02',
  };
  vctx.root.add(group);
  vctx.siteGroups.set(siteKey, group);
  return group;
}

// ---------------------------------------------------------------------------
// Procedural CanvasTexture & Shared Material Cache (100% jsdom-safe)
// ---------------------------------------------------------------------------

const texturedMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
const textureCache = new Map<string, THREE.CanvasTexture | null>();

function makeCanvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture | null {
  if (textureCache.has(key)) {
    return textureCache.get(key) ?? null;
  }
  if (typeof document === 'undefined') {
    textureCache.set(key, null);
    return null;
  }
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    textureCache.set(key, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let c: CanvasRenderingContext2D | null = null;
  try {
    c = canvas.getContext('2d');
  } catch {
    c = null;
  }
  if (!c) {
    textureCache.set(key, null);
    return null;
  }
  draw(c, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getPlasterMaterial(
  key: string,
  baseHex: string,
  speckHex: string,
  roughness = 0.78,
): THREE.MeshStandardMaterial {
  const fullKey = `w02-plaster-${key}`;
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    128,
    128,
    (c, w, h) => {
      c.fillStyle = baseHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = speckHex;
      for (let i = 0; i < 42; i++) {
        const px = (i * 37) % w;
        const py = (i * 53 + 11) % h;
        c.globalAlpha = 0.14;
        c.fillRect(px, py, 10, 6);
      }
      c.globalAlpha = 0.08;
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, 12);
      c.globalAlpha = 1;
    },
    2,
    2,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : baseHex,
    roughness,
    metalness: 0.04,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function getShingleMaterial(
  key: string,
  baseHex: string,
  edgeHex: string,
): THREE.MeshStandardMaterial {
  const fullKey = `w02-shingle-${key}`;
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    128,
    128,
    (c, w, h) => {
      c.fillStyle = baseHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = edgeHex;
      c.lineWidth = 3;
      const rows = 4;
      const cols = 4;
      const rowH = h / rows;
      const colW = w / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (colW * 0.5);
        for (let col = -1; col <= cols; col++) {
          c.beginPath();
          c.arc(col * colW + offset + colW * 0.5, r * rowH + rowH * 0.55, colW * 0.48, 0, Math.PI);
          c.stroke();
        }
      }
    },
    3,
    3,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : baseHex,
    roughness: 0.62,
    metalness: 0.08,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function getWoodPlankMaterial(
  key: string,
  baseHex: string,
  grainHex: string,
): THREE.MeshStandardMaterial {
  const fullKey = `w02-wood-${key}`;
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    128,
    128,
    (c, w, h) => {
      c.fillStyle = baseHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = grainHex;
      for (let i = 0; i < 6; i++) {
        const y = Math.floor((i * h) / 6);
        c.fillRect(0, y, w, 3);
      }
      c.globalAlpha = 0.2;
      for (let i = 0; i < 18; i++) {
        c.fillRect((i * 29) % w, (i * 19) % h, 24, 2);
      }
      c.globalAlpha = 1;
    },
    2,
    2,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : baseHex,
    roughness: 0.8,
    metalness: 0.04,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function getBrickMaterial(
  key: string,
  brickHex: string,
  mortarHex: string,
): THREE.MeshStandardMaterial {
  const fullKey = `w02-brick-${key}`;
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    128,
    128,
    (c, w, h) => {
      c.fillStyle = mortarHex;
      c.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 4;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * (cw * 0.5);
        c.fillStyle = brickHex;
        for (let col = -1; col <= cols; col++) {
          c.fillRect(col * cw + shift + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
    },
    2,
    2,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : brickHex,
    roughness: 0.82,
    metalness: 0.05,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function getCobblestoneMaterial(key = 'plaza'): THREE.MeshStandardMaterial {
  const fullKey = `w02-cobble-${key}`;
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    128,
    128,
    (c, w, h) => {
      c.fillStyle = '#d6c7a1';
      c.fillRect(0, 0, w, h);
      const palette = ['#f5ebd1', '#e8dbb8', '#dfd0a8', '#f0e2be'];
      for (let r = 0; r < 6; r++) {
        for (let col = 0; col < 6; col++) {
          c.fillStyle = palette[(r * 5 + col * 3) % palette.length]!;
          const ox = (r % 2) * 10;
          c.beginPath();
          c.roundRect((col * 22 + ox) % w, r * 21 + 2, 18, 17, 5);
          c.fill();
        }
      }
    },
    6,
    6,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : 0xefe3c2,
    roughness: 0.88,
    metalness: 0.02,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function getChalkboardMaterial(key: string, lines: readonly string[]): THREE.MeshStandardMaterial {
  const fullKey = `w02-chalk-${key}`;
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    256,
    128,
    (c, w, h) => {
      c.fillStyle = '#1b4332';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#92400e';
      c.lineWidth = 8;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#f8fafc';
      c.font = 'bold 16px sans-serif';
      lines.forEach((line, idx) => {
        c.fillText(line, 18, 34 + idx * 26);
      });
    },
    1,
    1,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : 0x1b4332,
    roughness: 0.9,
    metalness: 0.02,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function getSignMaterial(
  key: string,
  text: string,
  bgHex: string,
  fgHex: string,
  borderHex = '#facc15',
): THREE.MeshStandardMaterial {
  const fullKey = `w02-sign-${key}`;
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    256,
    128,
    (c, w, h) => {
      c.fillStyle = bgHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = borderHex;
      c.lineWidth = 10;
      c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = fgHex;
      c.font = 'bold 48px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, w / 2, h / 2);
    },
    1,
    1,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : bgHex,
    roughness: 0.55,
    metalness: 0.1,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function getClockFaceMaterial(): THREE.MeshStandardMaterial {
  const fullKey = 'w02-clock-face';
  const existing = texturedMaterialCache.get(fullKey);
  if (existing) return existing;

  const tex = makeCanvasTexture(
    fullKey,
    256,
    256,
    (c, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      c.fillStyle = '#fffbeb';
      c.beginPath();
      c.arc(cx, cy, 120, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#b45309';
      c.lineWidth = 14;
      c.stroke();
      c.fillStyle = '#1e293b';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const r = 92;
        c.beginPath();
        c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, i % 3 === 0 ? 7 : 4, 0, Math.PI * 2);
        c.fill();
      }
    },
    1,
    1,
  );

  const params: THREE.MeshStandardMaterialParameters = {
    color: tex ? 0xffffff : 0xfffbeb,
    roughness: 0.45,
    metalness: 0.08,
  };
  if (tex) params.map = tex;
  const mat = new THREE.MeshStandardMaterial(params);
  texturedMaterialCache.set(fullKey, mat);
  return mat;
}

export function createGlowingWindowMaterial(
  vctx: VillageBuildContext,
  key: string,
  color = 0xfff3b0,
  emissive = 0xffc857,
  intensity = 0.55,
): THREE.MeshStandardMaterial {
  const mat = getStylizedMaterial(`w02-win-glow-${key}`, {
    color,
    emissive,
    emissiveIntensity: intensity,
    roughness: 0.25,
    metalness: 0.1,
  });
  if (!vctx.glowingWindowMats.includes(mat)) {
    vctx.glowingWindowMats.push(mat);
  }
  return mat;
}

// ---------------------------------------------------------------------------
// Core Geometry & Collider Helpers
// ---------------------------------------------------------------------------

export function registerStaticAABB(
  vctx: VillageBuildContext,
  idPrefix: string,
  aabb: AABB,
  material: BuildMaterial = 'stone',
  userData?: Record<string, unknown>,
): string {
  const id = vctx.nextId(idPrefix);
  vctx.ctx.collisions.register({
    id,
    tag: 'building_static',
    aabb,
    material,
    ownerWindow: 'w02',
    userData,
  });
  vctx.colliderIds.push(id);
  vctx.stats.staticColliders += 1;
  return id;
}

export interface BoxOpts {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  mat: THREE.Material;
  idPrefix?: string;
  collider?: boolean;
  materialKind?: BuildMaterial;
  castShadow?: boolean;
  receiveShadow?: boolean;
  name?: string;
}

export function addStaticBox(
  vctx: VillageBuildContext,
  parent: THREE.Object3D,
  opts: BoxOpts,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(opts.sx, opts.sy, opts.sz), opts.mat);
  mesh.position.set(opts.cx, opts.cy, opts.cz);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  if (opts.name) mesh.name = opts.name;
  parent.add(mesh);

  if (opts.collider !== false) {
    registerStaticAABB(
      vctx,
      opts.idPrefix ?? 'wall',
      {
        minX: opts.cx - opts.sx * 0.5,
        maxX: opts.cx + opts.sx * 0.5,
        minY: opts.cy - opts.sy * 0.5,
        maxY: opts.cy + opts.sy * 0.5,
        minZ: opts.cz - opts.sz * 0.5,
        maxZ: opts.cz + opts.sz * 0.5,
      },
      opts.materialKind ?? 'stone',
    );
  }
  return mesh;
}

export interface DestructibleOpts {
  idPrefix: string;
  aabb: AABB;
  hp: number;
  material: BuildMaterial;
  object: THREE.Object3D;
  parent: THREE.Object3D;
  label?: string;
}

export function addDestructibleProp(
  vctx: VillageBuildContext,
  opts: DestructibleOpts,
): string {
  const id = vctx.nextId(opts.idPrefix);
  opts.parent.add(opts.object);
  vctx.ctx.collisions.register({
    id,
    tag: 'destructible_prop',
    aabb: opts.aabb,
    destructible: true,
    hp: opts.hp,
    maxHp: opts.hp,
    material: opts.material,
    ownerWindow: 'w02',
    userData: opts.label ? { label: opts.label } : undefined,
  });
  vctx.colliderIds.push(id);
  vctx.destructibles.push({
    colliderId: id,
    object: opts.object,
    destroyed: false,
  });
  vctx.stats.destructibleProps += 1;
  return id;
}

// ---------------------------------------------------------------------------
// Wall with Real Passable Doorway & Window Cutouts
// ---------------------------------------------------------------------------

export interface WallOpening {
  kind: 'door' | 'window';
  /** Offset along the wall's length axis relative to the wall center */
  offset: number;
  width: number;
  /** Height from floorTopY (default 0 for door, 1.05 for window) */
  bottomY?: number;
  height: number;
  id?: string;
  /** Optional shutter color hex for cottage windows */
  shutterColor?: number;
}

export interface WallWithOpeningsOpts {
  site: string;
  axis: 'x' | 'z';
  /** Center along the length axis */
  centerAlong: number;
  /** Coordinate on the perpendicular axis (thickness center) */
  fixedCoord: number;
  length: number;
  baseY: number;
  height: number;
  thickness: number;
  wallMat: THREE.Material;
  trimMat: THREE.Material;
  materialKind?: BuildMaterial;
  openings?: readonly WallOpening[];
}

export function buildWallWithOpenings(
  vctx: VillageBuildContext,
  parent: THREE.Object3D,
  opts: WallWithOpeningsOpts,
): void {
  const halfLen = opts.length * 0.5;
  const wallStart = opts.centerAlong - halfLen;
  const wallEnd = opts.centerAlong + halfLen;
  const sorted = [...(opts.openings ?? [])].sort((a, b) => a.offset - b.offset);

  const emitWallSegment = (
    segStart: number,
    segEnd: number,
    yMin: number,
    yMax: number,
    prefix: string,
  ): void => {
    const segLen = segEnd - segStart;
    const segH = yMax - yMin;
    if (segLen <= 0.04 || segH <= 0.04) return;
    const segMid = (segStart + segEnd) * 0.5;
    const yMid = (yMin + yMax) * 0.5;
    addStaticBox(vctx, parent, {
      cx: opts.axis === 'x' ? segMid : opts.fixedCoord,
      cy: yMid,
      cz: opts.axis === 'x' ? opts.fixedCoord : segMid,
      sx: opts.axis === 'x' ? segLen : opts.thickness,
      sy: segH,
      sz: opts.axis === 'x' ? opts.thickness : segLen,
      mat: opts.wallMat,
      idPrefix: prefix,
      materialKind: opts.materialKind ?? 'stone',
    });
  };

  let cursor = wallStart;

  for (const op of sorted) {
    const opMin = Math.max(wallStart + 0.15, opts.centerAlong + op.offset - op.width * 0.5);
    const opMax = Math.min(wallEnd - 0.15, opts.centerAlong + op.offset + op.width * 0.5);
    if (opMax <= opMin) continue;

    // Solid full-height pillar before opening
    emitWallSegment(cursor, opMin, opts.baseY, opts.baseY + opts.height, `${opts.site}-wall`);

    const bottomRel = op.bottomY ?? (op.kind === 'door' ? 0 : 1.05);
    const openMinY = opts.baseY + bottomRel;
    const openMaxY = Math.min(opts.baseY + opts.height - 0.08, openMinY + op.height);

    // Sill below opening (for windows)
    if (openMinY > opts.baseY + 0.04) {
      emitWallSegment(opMin, opMax, opts.baseY, openMinY, `${opts.site}-sill`);
    }
    // Lintel above opening
    if (openMaxY < opts.baseY + opts.height - 0.04) {
      emitWallSegment(opMin, opMax, openMaxY, opts.baseY + opts.height, `${opts.site}-lintel`);
    }

    const opCenterAlong = (opMin + opMax) * 0.5;
    const opActualW = opMax - opMin;
    const opActualH = openMaxY - openMinY;

    // Decorative trim (non-colliding so opening stays 100% passable)
    const trimThick = opts.thickness + 0.12;
    const jambW = 0.09;
    // Left & right jambs
    for (const edgePos of [opMin + jambW * 0.5, opMax - jambW * 0.5]) {
      addStaticBox(vctx, parent, {
        cx: opts.axis === 'x' ? edgePos : opts.fixedCoord,
        cy: (openMinY + openMaxY) * 0.5,
        cz: opts.axis === 'x' ? opts.fixedCoord : edgePos,
        sx: opts.axis === 'x' ? jambW : trimThick,
        sy: opActualH,
        sz: opts.axis === 'x' ? trimThick : jambW,
        mat: opts.trimMat,
        collider: false,
      });
    }
    // Top header trim
    addStaticBox(vctx, parent, {
      cx: opts.axis === 'x' ? opCenterAlong : opts.fixedCoord,
      cy: openMaxY + 0.05,
      cz: opts.axis === 'x' ? opts.fixedCoord : opCenterAlong,
      sx: opts.axis === 'x' ? opActualW + 0.18 : trimThick,
      sy: 0.1,
      sz: opts.axis === 'x' ? trimThick : opActualW + 0.18,
      mat: opts.trimMat,
      collider: false,
    });

    if (op.kind === 'window') {
      vctx.stats.windows += 1;
      // Protruding window sill
      addStaticBox(vctx, parent, {
        cx: opts.axis === 'x' ? opCenterAlong : opts.fixedCoord,
        cy: openMinY - 0.04,
        cz: opts.axis === 'x' ? opts.fixedCoord : opCenterAlong,
        sx: opts.axis === 'x' ? opActualW + 0.24 : opts.thickness + 0.26,
        sy: 0.1,
        sz: opts.axis === 'x' ? opts.thickness + 0.26 : opActualW + 0.24,
        mat: opts.trimMat,
        collider: false,
      });
      // Optional decorative shutters on sides (visual only)
      if (op.shutterColor !== undefined) {
        const shutterMat = getStylizedMaterial(`w02-shutter-${op.shutterColor.toString(16)}`, {
          color: op.shutterColor,
          roughness: 0.65,
        });
        const shW = 0.36;
        for (const sideSign of [-1, 1]) {
          const shPos = opCenterAlong + sideSign * (opActualW * 0.5 + shW * 0.52);
          addStaticBox(vctx, parent, {
            cx: opts.axis === 'x' ? shPos : opts.fixedCoord,
            cy: (openMinY + openMaxY) * 0.5,
            cz: opts.axis === 'x' ? opts.fixedCoord : shPos,
            sx: opts.axis === 'x' ? shW : opts.thickness + 0.1,
            sy: opActualH - 0.08,
            sz: opts.axis === 'x' ? opts.thickness + 0.1 : shW,
            mat: shutterMat,
            collider: false,
          });
        }
      }
    } else {
      vctx.stats.doorways += 1;
      // Record passable doorway clear corridor for automated collision audit
      const doorCenter: Vec3 = {
        x: opts.axis === 'x' ? opCenterAlong : opts.fixedCoord,
        y: openMinY + opActualH * 0.5,
        z: opts.axis === 'x' ? opts.fixedCoord : opCenterAlong,
      };
      const passHalfW = Math.max(0.45, opActualW * 0.5 - 0.22);
      const passHalfD = opts.thickness * 0.5 + 0.55;
      const clearBox: AABB = {
        minX: doorCenter.x - (opts.axis === 'x' ? passHalfW : passHalfD),
        maxX: doorCenter.x + (opts.axis === 'x' ? passHalfW : passHalfD),
        minY: openMinY + 0.12,
        maxY: openMaxY - 0.12,
        minZ: doorCenter.z - (opts.axis === 'x' ? passHalfD : passHalfW),
        maxZ: doorCenter.z + (opts.axis === 'x' ? passHalfD : passHalfW),
      };
      vctx.doorwayAudits.push({
        id: op.id ?? vctx.nextId(`${opts.site}-door`),
        site: opts.site,
        center: doorCenter,
        clearBox,
      });
    }

    cursor = opMax;
  }

  // Remaining solid wall after last opening
  emitWallSegment(cursor, wallEnd, opts.baseY, opts.baseY + opts.height, `${opts.site}-wall`);
}

// ---------------------------------------------------------------------------
// Enterable Room & Floor-with-Hole Builder
// ---------------------------------------------------------------------------

export interface FloorHole {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function buildFloorSlab(
  vctx: VillageBuildContext,
  parent: THREE.Object3D,
  idPrefix: string,
  minX: number,
  maxX: number,
  topY: number,
  thickness: number,
  minZ: number,
  maxZ: number,
  mat: THREE.Material,
  materialKind: BuildMaterial = 'wood',
  hole?: FloorHole,
): void {
  const cy = topY - thickness * 0.5;
  const emitRect = (x0: number, x1: number, z0: number, z1: number): void => {
    if (x1 - x0 <= 0.08 || z1 - z0 <= 0.08) return;
    addStaticBox(vctx, parent, {
      cx: (x0 + x1) * 0.5,
      cy,
      cz: (z0 + z1) * 0.5,
      sx: x1 - x0,
      sy: thickness,
      sz: z1 - z0,
      mat,
      idPrefix,
      materialKind,
    });
  };

  if (!hole) {
    emitRect(minX, maxX, minZ, maxZ);
    return;
  }

  const hx0 = Math.max(minX, hole.minX);
  const hx1 = Math.min(maxX, hole.maxX);
  const hz0 = Math.max(minZ, hole.minZ);
  const hz1 = Math.min(maxZ, hole.maxZ);

  // Split into up to 4 non-overlapping rectangles around the stairwell hole
  emitRect(minX, maxX, minZ, hz0);
  emitRect(minX, maxX, hz1, maxZ);
  emitRect(minX, hx0, hz0, hz1);
  emitRect(hx1, maxX, hz0, hz1);
}

export interface EnterableRoomOpts {
  site: string;
  cx: number;
  /** Top surface elevation of the room's floor */
  floorY: number;
  cz: number;
  widthX: number;
  depthZ: number;
  heightY: number;
  wallThickness?: number;
  floorThickness?: number;
  wallMat: THREE.Material;
  trimMat: THREE.Material;
  floorMat: THREE.Material;
  ceilingMat?: THREE.Material;
  includeFloor?: boolean;
  includeCeiling?: boolean;
  floorHole?: FloorHole;
  ceilingHole?: FloorHole;
  materialKind?: BuildMaterial;
  openings?: {
    north?: readonly WallOpening[];
    south?: readonly WallOpening[];
    east?: readonly WallOpening[];
    west?: readonly WallOpening[];
  };
}

export function buildEnterableRoom(
  vctx: VillageBuildContext,
  parent: THREE.Object3D,
  opts: EnterableRoomOpts,
): void {
  const t = opts.wallThickness ?? 0.36;
  const ft = opts.floorThickness ?? 0.24;
  const halfX = opts.widthX * 0.5;
  const halfZ = opts.depthZ * 0.5;

  if (opts.includeFloor !== false) {
    buildFloorSlab(
      vctx,
      parent,
      `${opts.site}-floor`,
      opts.cx - halfX,
      opts.cx + halfX,
      opts.floorY,
      ft,
      opts.cz - halfZ,
      opts.cz + halfZ,
      opts.floorMat,
      opts.materialKind ?? 'wood',
      opts.floorHole,
    );
  }

  if (opts.includeCeiling) {
    buildFloorSlab(
      vctx,
      parent,
      `${opts.site}-ceil`,
      opts.cx - halfX,
      opts.cx + halfX,
      opts.floorY + opts.heightY + 0.24,
      0.24,
      opts.cz - halfZ,
      opts.cz + halfZ,
      opts.ceilingMat ?? opts.floorMat,
      opts.materialKind ?? 'wood',
      opts.ceilingHole,
    );
  }

  // North wall (-Z)
  buildWallWithOpenings(vctx, parent, {
    site: `${opts.site}-n`,
    axis: 'x',
    centerAlong: opts.cx,
    fixedCoord: opts.cz - halfZ + t * 0.5,
    length: opts.widthX,
    baseY: opts.floorY,
    height: opts.heightY,
    thickness: t,
    wallMat: opts.wallMat,
    trimMat: opts.trimMat,
    materialKind: opts.materialKind,
    openings: opts.openings?.north,
  });

  // South wall (+Z)
  buildWallWithOpenings(vctx, parent, {
    site: `${opts.site}-s`,
    axis: 'x',
    centerAlong: opts.cx,
    fixedCoord: opts.cz + halfZ - t * 0.5,
    length: opts.widthX,
    baseY: opts.floorY,
    height: opts.heightY,
    thickness: t,
    wallMat: opts.wallMat,
    trimMat: opts.trimMat,
    materialKind: opts.materialKind,
    openings: opts.openings?.south,
  });

  // West wall (-X) tucked cleanly between N and S walls
  buildWallWithOpenings(vctx, parent, {
    site: `${opts.site}-w`,
    axis: 'z',
    centerAlong: opts.cz,
    fixedCoord: opts.cx - halfX + t * 0.5,
    length: opts.depthZ - t * 2,
    baseY: opts.floorY,
    height: opts.heightY,
    thickness: t,
    wallMat: opts.wallMat,
    trimMat: opts.trimMat,
    materialKind: opts.materialKind,
    openings: opts.openings?.west,
  });

  // East wall (+X) tucked cleanly between N and S walls
  buildWallWithOpenings(vctx, parent, {
    site: `${opts.site}-e`,
    axis: 'z',
    centerAlong: opts.cz,
    fixedCoord: opts.cx + halfX - t * 0.5,
    length: opts.depthZ - t * 2,
    baseY: opts.floorY,
    height: opts.heightY,
    thickness: t,
    wallMat: opts.wallMat,
    trimMat: opts.trimMat,
    materialKind: opts.materialKind,
    openings: opts.openings?.east,
  });

  // Corner pilasters for crisp cartoon-PBR architectural silhouettes
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addStaticBox(vctx, parent, {
        cx: opts.cx + sx * (halfX - 0.14),
        cy: opts.floorY + opts.heightY * 0.5,
        cz: opts.cz + sz * (halfZ - 0.14),
        sx: 0.34,
        sy: opts.heightY + 0.08,
        sz: 0.34,
        mat: opts.trimMat,
        collider: false,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Stepped Climbable Staircase Builder
// ---------------------------------------------------------------------------

export interface StairsOpts {
  site: string;
  /** Bottom-center start position on the floor */
  startX: number;
  startY: number;
  startZ: number;
  /** Direction of ascent */
  direction: 'x+' | 'x-' | 'z+' | 'z-';
  runLength: number;
  riseHeight: number;
  width: number;
  stepMat: THREE.Material;
  railMat?: THREE.Material;
  steps?: number;
  materialKind?: BuildMaterial;
  addRails?: boolean;
}

export function buildSteppedStairs(
  vctx: VillageBuildContext,
  parent: THREE.Object3D,
  opts: StairsOpts,
): void {
  const count = opts.steps ?? Math.max(4, Math.ceil(opts.riseHeight / 0.38));
  const stepRise = opts.riseHeight / count;
  const stepRun = opts.runLength / count;

  const dirX = opts.direction === 'x+' ? 1 : opts.direction === 'x-' ? -1 : 0;
  const dirZ = opts.direction === 'z+' ? 1 : opts.direction === 'z-' ? -1 : 0;
  const alongX = dirX !== 0;

  for (let i = 0; i < count; i++) {
    const dist = (i + 0.5) * stepRun;
    const topY = opts.startY + (i + 1) * stepRise;
    const stepThick = Math.max(stepRise + 0.06, 0.24);
    addStaticBox(vctx, parent, {
      cx: opts.startX + dirX * dist,
      cy: topY - stepThick * 0.5,
      cz: opts.startZ + dirZ * dist,
      sx: alongX ? stepRun + 0.04 : opts.width,
      sy: stepThick,
      sz: alongX ? opts.width : stepRun + 0.04,
      mat: opts.stepMat,
      idPrefix: `${opts.site}-step`,
      materialKind: opts.materialKind ?? 'wood',
    });
  }

  if (opts.addRails !== false && opts.railMat) {
    const slopeLen = Math.hypot(opts.runLength, opts.riseHeight);
    const pitch = Math.atan2(opts.riseHeight, opts.runLength);
    const midDist = opts.runLength * 0.5;
    const midY = opts.startY + opts.riseHeight * 0.5 + 0.82;

    for (const side of [-1, 1]) {
      const lateral = side * (opts.width * 0.5 - 0.08);
      const railGeo = new THREE.BoxGeometry(
        alongX ? slopeLen : 0.1,
        0.1,
        alongX ? 0.1 : slopeLen,
      );
      const rail = new THREE.Mesh(railGeo, opts.railMat);
      rail.position.set(
        opts.startX + dirX * midDist + (alongX ? 0 : lateral),
        midY,
        opts.startZ + dirZ * midDist + (alongX ? lateral : 0),
      );
      if (alongX) {
        rail.rotation.z = dirX > 0 ? pitch : -pitch;
      } else {
        rail.rotation.x = dirZ > 0 ? -pitch : pitch;
      }
      rail.castShadow = true;
      parent.add(rail);

      // Start and end newel posts
      for (const frac of [0.05, 0.95]) {
        const px = opts.startX + dirX * (opts.runLength * frac) + (alongX ? 0 : lateral);
        const pz = opts.startZ + dirZ * (opts.runLength * frac) + (alongX ? lateral : 0);
        const py = opts.startY + opts.riseHeight * frac + 0.45;
        addStaticBox(vctx, parent, {
          cx: px,
          cy: py,
          cz: pz,
          sx: 0.12,
          sy: 0.9,
          sz: 0.12,
          mat: opts.railMat,
          collider: false,
        });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Stylized Roof Builders (Gable, Hip/Pyramid, Chimney)
// ---------------------------------------------------------------------------

export interface GableRoofOpts {
  site: string;
  cx: number;
  baseY: number;
  cz: number;
  widthX: number;
  depthZ: number;
  peakHeight: number;
  ridgeAxis: 'x' | 'z';
  roofMat: THREE.Material;
  gableWallMat: THREE.Material;
  trimMat: THREE.Material;
  overhang?: number;
  addChimney?: boolean;
  registerTopCollider?: boolean;
}

export function buildGableRoof(
  vctx: VillageBuildContext,
  parent: THREE.Object3D,
  opts: GableRoofOpts,
): void {
  const ov = opts.overhang ?? 0.65;
  const spanHalf = (opts.ridgeAxis === 'x' ? opts.depthZ : opts.widthX) * 0.5 + ov;
  const ridgeLen = (opts.ridgeAxis === 'x' ? opts.widthX : opts.depthZ) + ov * 2;
  const slopeLen = Math.hypot(spanHalf, opts.peakHeight);
  const slopeAngle = Math.atan2(opts.peakHeight, spanHalf);

  for (const side of [-1, 1]) {
    const panelGeo = new THREE.BoxGeometry(
      opts.ridgeAxis === 'x' ? ridgeLen : slopeLen,
      0.26,
      opts.ridgeAxis === 'x' ? slopeLen : ridgeLen,
    );
    const panel = new THREE.Mesh(panelGeo, opts.roofMat);
    const offsetHalf = spanHalf * 0.5 * side;
    panel.position.set(
      opts.cx + (opts.ridgeAxis === 'x' ? 0 : offsetHalf),
      opts.baseY + opts.peakHeight * 0.5,
      opts.cz + (opts.ridgeAxis === 'x' ? offsetHalf : 0),
    );
    if (opts.ridgeAxis === 'x') {
      panel.rotation.x = side * slopeAngle;
    } else {
      panel.rotation.z = -side * slopeAngle;
    }
    panel.castShadow = true;
    panel.receiveShadow = true;
    parent.add(panel);
  }

  // Ridge beam
  addStaticBox(vctx, parent, {
    cx: opts.cx,
    cy: opts.baseY + opts.peakHeight + 0.08,
    cz: opts.cz,
    sx: opts.ridgeAxis === 'x' ? ridgeLen + 0.16 : 0.34,
    sy: 0.3,
    sz: opts.ridgeAxis === 'x' ? 0.34 : ridgeLen + 0.16,
    mat: opts.trimMat,
    collider: false,
  });

  // Triangular gable end walls (custom extruded triangle geometry)
  const gableHalfW = (opts.ridgeAxis === 'x' ? opts.depthZ : opts.widthX) * 0.5;
  const triShape = new THREE.Shape();
  triShape.moveTo(-gableHalfW, 0);
  triShape.lineTo(gableHalfW, 0);
  triShape.lineTo(0, opts.peakHeight);
  triShape.closePath();
  const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.32, bevelEnabled: false });

  for (const endSign of [-1, 1]) {
    const gable = new THREE.Mesh(triGeo, opts.gableWallMat);
    gable.castShadow = true;
    gable.receiveShadow = true;
    if (opts.ridgeAxis === 'x') {
      gable.rotation.y = Math.PI * 0.5;
      gable.position.set(
        opts.cx + endSign * (opts.widthX * 0.5 - 0.16) - 0.16,
        opts.baseY,
        opts.cz,
      );
    } else {
      gable.position.set(
        opts.cx,
        opts.baseY,
        opts.cz + endSign * (opts.depthZ * 0.5 - 0.16) - 0.16,
      );
    }
    parent.add(gable);
  }

  // Stepped rooftop walkable colliders so players can stand & snipe on roofs!
  if (opts.registerTopCollider !== false) {
    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
      const frac0 = i / tiers;
      const frac1 = (i + 1) / tiers;
      const tierW = (1 - frac0 * 0.85) * (opts.ridgeAxis === 'x' ? opts.depthZ : opts.widthX);
      const tierYMin = opts.baseY + frac0 * opts.peakHeight;
      const tierYMax = opts.baseY + frac1 * opts.peakHeight;
      registerStaticAABB(
        vctx,
        `${opts.site}-roof`,
        {
          minX: opts.cx - (opts.ridgeAxis === 'x' ? opts.widthX * 0.5 : tierW * 0.5),
          maxX: opts.cx + (opts.ridgeAxis === 'x' ? opts.widthX * 0.5 : tierW * 0.5),
          minY: tierYMin,
          maxY: tierYMax,
          minZ: opts.cz - (opts.ridgeAxis === 'x' ? tierW * 0.5 : opts.depthZ * 0.5),
          maxZ: opts.cz + (opts.ridgeAxis === 'x' ? tierW * 0.5 : opts.depthZ * 0.5),
        },
        'wood',
      );
    }
  }

  if (opts.addChimney) {
    const chimMat = getBrickMaterial('chimney', '#c2410c', '#e7e5e4');
    const cxOff = opts.ridgeAxis === 'x' ? opts.widthX * 0.28 : opts.widthX * 0.22;
    const czOff = opts.ridgeAxis === 'x' ? opts.depthZ * 0.22 : opts.depthZ * 0.28;
    addStaticBox(vctx, parent, {
      cx: opts.cx + cxOff,
      cy: opts.baseY + opts.peakHeight * 0.78 + 0.65,
      cz: opts.cz - czOff,
      sx: 0.9,
      sy: 2.2,
      sz: 0.9,
      mat: chimMat,
      collider: false,
    });
    addStaticBox(vctx, parent, {
      cx: opts.cx + cxOff,
      cy: opts.baseY + opts.peakHeight * 0.78 + 1.82,
      cz: opts.cz - czOff,
      sx: 1.12,
      sy: 0.18,
      sz: 1.12,
      mat: opts.trimMat,
      collider: false,
    });
  }
}

// ---------------------------------------------------------------------------
// Anchor Registration Helpers
// ---------------------------------------------------------------------------

export function registerLoot(
  vctx: VillageBuildContext,
  idSuffix: string,
  position: Vec3,
  tier: LootAnchor['tier'],
): void {
  vctx.ctx.lootAnchors.push({
    id: `w02-loot-${idSuffix}`,
    position: { ...position },
    tier,
    poiId: POI_BY_ID.goat_village.id,
    ownerWindow: 'w02',
  });
}

export function registerZipline(
  vctx: VillageBuildContext,
  idSuffix: string,
  start: Vec3,
  end: Vec3,
): void {
  const anchor: ZiplineAnchor = {
    id: `w02-zipline-${idSuffix}`,
    start: { ...start },
    end: { ...end },
    ownerWindow: 'w02',
  };
  vctx.ctx.ziplineAnchors.push(anchor);
}

export function registerLaunchPad(
  vctx: VillageBuildContext,
  idSuffix: string,
  position: Vec3,
  impulse: Vec3,
): void {
  const anchor: LaunchPadAnchor = {
    id: `w02-launchpad-${idSuffix}`,
    position: { ...position },
    impulse: { ...impulse },
    ownerWindow: 'w02',
  };
  vctx.ctx.launchPads.push(anchor);
}
