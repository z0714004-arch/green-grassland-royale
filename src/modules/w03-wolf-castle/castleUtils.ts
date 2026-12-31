import * as THREE from 'three';
import {
  POI_BY_ID,
  type AABB,
  type BuildMaterial,
  type ColliderTag,
  type IWorldContext,
  type LootAnchor,
  type POIId,
  type Vec3,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

export interface SpinnerAnim {
  obj: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  speed: number;
}

export interface OscillatorAnim {
  obj: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  base: number;
  amp: number;
  freq: number;
  phase: number;
  mode: 'position' | 'rotation';
}

export interface BubbleAnim {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  riseHeight: number;
  baseRadius: number;
}

export interface FlickerAnim {
  mesh: THREE.Mesh;
  baseScale: number;
  phase: number;
  speed: number;
}

export interface DestructibleBinding {
  id: string;
  object: THREE.Object3D;
  destroyed: boolean;
}

export interface W03AnimRegistry {
  spinners: SpinnerAnim[];
  oscillators: OscillatorAnim[];
  bubbles: BubbleAnim[];
  flickers: FlickerAnim[];
  bounceCaps: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }>;
  teslaRings: Array<{ mesh: THREE.Mesh; baseScale: number; phase: number }>;
}

export interface W03BuildContext {
  readonly ctx: IWorldContext;
  readonly root: THREE.Group;
  readonly ziplineGroup: THREE.Group;
  readonly poiGroups: Map<POIId, THREE.Group>;
  readonly colliderIds: string[];
  readonly destructibles: DestructibleBinding[];
  readonly anims: W03AnimRegistry;
  readonly ownedGeometries: THREE.BufferGeometry[];
  readonly ownedMaterials: THREE.Material[];
  readonly ownedTextures: THREE.Texture[];
  meshCount: number;
  instancedMeshCount: number;
}

const textureCache = new Map<string, THREE.CanvasTexture>();
const customMatCache = new Map<string, THREE.MeshStandardMaterial>();

export function createW03BuildContext(ctx: IWorldContext): W03BuildContext {
  const root = new THREE.Group();
  root.name = 'w03-wolf-castle-root';
  const ziplineGroup = new THREE.Group();
  ziplineGroup.name = 'w03-zipline-cables';
  root.add(ziplineGroup);
  return {
    ctx,
    root,
    ziplineGroup,
    poiGroups: new Map<POIId, THREE.Group>(),
    colliderIds: [],
    destructibles: [],
    anims: {
      spinners: [],
      oscillators: [],
      bubbles: [],
      flickers: [],
      bounceCaps: [],
      teslaRings: [],
    },
    ownedGeometries: [],
    ownedMaterials: [],
    ownedTextures: [],
    meshCount: 0,
    instancedMeshCount: 0,
  };
}

export function getOrCreatePoiGroup(b: W03BuildContext, poiId: POIId): THREE.Group {
  const existing = b.poiGroups.get(poiId);
  if (existing) return existing;
  const group = new THREE.Group();
  group.name = `w03-poi-${poiId}`;
  b.poiGroups.set(poiId, group);
  b.root.add(group);
  return group;
}

export function trackGeometry<T extends THREE.BufferGeometry>(b: W03BuildContext, geo: T): T {
  b.ownedGeometries.push(geo);
  return geo;
}

export function getCanvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx2d: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture | null {
  const cached = textureCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx2d: CanvasRenderingContext2D | null = null;
  try {
    ctx2d = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx2d) return null;

  draw(ctx2d, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

export function getTexturedMaterial(
  key: string,
  color: number | string,
  texture: THREE.CanvasTexture | null,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: number | string;
    emissiveIntensity?: number;
    side?: THREE.Side;
    transparent?: boolean;
    opacity?: number;
  },
): THREE.MeshStandardMaterial {
  const existing = customMatCache.get(key);
  if (existing) return existing;

  if (!texture) {
    return getStylizedMaterial(key, {
      color,
      roughness: opts?.roughness ?? 0.78,
      metalness: opts?.metalness ?? 0.08,
      emissive: opts?.emissive,
      emissiveIntensity: opts?.emissiveIntensity,
      side: opts?.side,
      transparent: opts?.transparent,
      opacity: opts?.opacity,
    });
  }

  const mat = new THREE.MeshStandardMaterial({
    color,
    map: texture,
    roughness: opts?.roughness ?? 0.78,
    metalness: opts?.metalness ?? 0.08,
    emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
  customMatCache.set(key, mat);
  return mat;
}

/** Shared stylized palette for Wolf Castle & 5 Grassland Landmarks */
export function getW03Materials() {
  const stoneTex = getCanvasTexture('w03-tex-gothic-stone', 128, 128, (c, w, h) => {
    c.fillStyle = '#363c4f';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#222635';
    c.lineWidth = 3;
    const rows = 4;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
      const offset = (r % 2) * 32;
      for (let x = offset; x < w; x += 64) {
        c.fillStyle = (r + x) % 3 === 0 ? '#41485e' : '#313748';
        c.fillRect(x + 2, y + 2, 60, rh - 4);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y + rh);
        c.stroke();
      }
    }
  }, 2, 2);

  const plankTex = getCanvasTexture('w03-tex-wood-plank', 128, 128, (c, w, h) => {
    c.fillStyle = '#8b5a2b';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const y = (i * h) / 6;
      c.fillStyle = i % 2 === 0 ? '#966232' : '#7d4f25';
      c.fillRect(0, y, w, h / 6 - 2);
      c.fillStyle = '#573517';
      c.fillRect(0, y + h / 6 - 2, w, 2);
    }
  }, 2, 2);

  const barnTex = getCanvasTexture('w03-tex-barn-red', 128, 128, (c, w, h) => {
    c.fillStyle = '#b91c1c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#991b1b';
    for (let x = 0; x < w; x += 16) {
      c.fillRect(x, 0, 2, h);
    }
  }, 3, 2);

  const awningRedTex = getCanvasTexture('w03-tex-awning-red', 128, 128, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 === 0 ? '#ef4444' : '#fef3c7';
      c.fillRect((i * w) / 8, 0, w / 8, h);
    }
  }, 1, 1);

  const awningBlueTex = getCanvasTexture('w03-tex-awning-blue', 128, 128, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 === 0 ? '#2563eb' : '#fef9c3';
      c.fillRect((i * w) / 8, 0, w / 8, h);
    }
  }, 1, 1);

  const awningGreenTex = getCanvasTexture('w03-tex-awning-green', 128, 128, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 === 0 ? '#16a34a' : '#fef3c7';
      c.fillRect((i * w) / 8, 0, w / 8, h);
    }
  }, 1, 1);

  const blackboardTex = getCanvasTexture('w03-tex-sheep-plan', 256, 128, (c, w, h) => {
    c.fillStyle = '#14332a';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d97706';
    c.lineWidth = 8;
    c.strokeRect(4, 4, w - 8, h - 8);
    // Chalk diagram: sheep trap plan!
    c.strokeStyle = '#f8fafc';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(62, 66, 22, 0, Math.PI * 2);
    c.stroke();
    // Arrow to cauldron
    c.beginPath();
    c.moveTo(92, 66);
    c.lineTo(156, 66);
    c.lineTo(146, 56);
    c.moveTo(156, 66);
    c.lineTo(146, 76);
    c.stroke();
    // Cauldron silhouette
    c.fillStyle = '#e2e8f0';
    c.fillRect(172, 52, 46, 36);
    c.strokeStyle = '#facc15';
    c.beginPath();
    c.moveTo(176, 44);
    c.lineTo(188, 30);
    c.lineTo(202, 44);
    c.lineTo(214, 30);
    c.stroke();
  }, 1, 1);

  return {
    // Wolf Castle gothic palette
    castleStone: getTexturedMaterial('w03-castle-stone-tex', 0x475069, stoneTex, { roughness: 0.88 }),
    castleDarkStone: getStylizedMaterial('w03-castle-dark-stone', { color: 0x262b3a, roughness: 0.9, metalness: 0.08 }),
    castleTrim: getStylizedMaterial('w03-castle-trim', { color: 0x586280, roughness: 0.78 }),
    castleFloor: getStylizedMaterial('w03-castle-floor', { color: 0x3b3f52, roughness: 0.85 }),
    castleRoof: getStylizedMaterial('w03-castle-roof', { color: 0x581c87, roughness: 0.62, metalness: 0.14 }),
    castleCrimson: getStylizedMaterial('w03-castle-crimson', { color: 0x991b1b, roughness: 0.65 }),
    bannerRed: getStylizedMaterial('w03-banner-red', {
      color: 0xdc2626,
      roughness: 0.68,
      side: THREE.DoubleSide,
    }),
    bannerGold: getStylizedMaterial('w03-banner-gold', {
      color: 0xf59e0b,
      roughness: 0.4,
      metalness: 0.45,
    }),
    ironDark: getStylizedMaterial('w03-iron-dark', { color: 0x1e293b, roughness: 0.45, metalness: 0.72 }),
    ironSteel: getStylizedMaterial('w03-iron-steel', { color: 0x64748b, roughness: 0.38, metalness: 0.78 }),
    copper: getStylizedMaterial('w03-copper', { color: 0xd97706, roughness: 0.35, metalness: 0.68 }),
    brass: getStylizedMaterial('w03-brass', { color: 0xeab308, roughness: 0.32, metalness: 0.75 }),
    wolfEyeGlow: getStylizedMaterial('w03-wolf-eye-glow', {
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    moatSlime: getStylizedMaterial('w03-moat-slime', {
      color: 0x6d28d9,
      emissive: 0x4ade80,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      transparent: true,
      opacity: 0.88,
    }),
    potionGreen: getStylizedMaterial('w03-potion-green', {
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    }),
    potionPurple: getStylizedMaterial('w03-potion-purple', {
      color: 0xc084fc,
      emissive: 0x9333ea,
      emissiveIntensity: 1.0,
      roughness: 0.22,
    }),
    teslaCyan: getStylizedMaterial('w03-tesla-cyan', {
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    }),
    fireGlow: getStylizedMaterial('w03-fire-glow', {
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    }),
    blackboard: getTexturedMaterial('w03-blackboard-tex', 0xffffff, blackboardTex, { roughness: 0.8 }),
    woodPlank: getTexturedMaterial('w03-wood-plank-tex', 0x9a6738, plankTex, { roughness: 0.82 }),
    woodDark: getStylizedMaterial('w03-wood-dark', { color: 0x5c3a21, roughness: 0.86 }),
    woodLight: getStylizedMaterial('w03-wood-light', { color: 0xc9965b, roughness: 0.78 }),
    rope: getStylizedMaterial('w03-rope', { color: 0xd6b27c, roughness: 0.9 }),

    // Windmill Farm palette
    barnRed: getTexturedMaterial('w03-barn-red-tex', 0xdc2626, barnTex, { roughness: 0.75 }),
    barnWhite: getStylizedMaterial('w03-barn-white', { color: 0xf8fafc, roughness: 0.65 }),
    windmillPlaster: getStylizedMaterial('w03-windmill-plaster', { color: 0xfef3c7, roughness: 0.78 }),
    windmillSail: getStylizedMaterial('w03-windmill-sail', {
      color: 0xfffbeb,
      roughness: 0.7,
      side: THREE.DoubleSide,
    }),
    hayGold: getStylizedMaterial('w03-hay-gold', { color: 0xeab308, roughness: 0.92 }),
    tractorGreen: getStylizedMaterial('w03-tractor-green', { color: 0x16a34a, roughness: 0.45, metalness: 0.25 }),
    tireBlack: getStylizedMaterial('w03-tire-black', { color: 0x1e293b, roughness: 0.9 }),

    // River Market palette
    awningRed: getTexturedMaterial('w03-awning-red-tex', 0xffffff, awningRedTex, {
      roughness: 0.7,
      side: THREE.DoubleSide,
    }),
    awningBlue: getTexturedMaterial('w03-awning-blue-tex', 0xffffff, awningBlueTex, {
      roughness: 0.7,
      side: THREE.DoubleSide,
    }),
    awningGreen: getTexturedMaterial('w03-awning-green-tex', 0xffffff, awningGreenTex, {
      roughness: 0.7,
      side: THREE.DoubleSide,
    }),
    lanternWarm: getStylizedMaterial('w03-lantern-warm', {
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    }),
    boatBlue: getStylizedMaterial('w03-boat-blue', { color: 0x0284c7, roughness: 0.55 }),

    // Mushroom Camp palette
    mushStem: getStylizedMaterial('w03-mush-stem', { color: 0xfef9c3, roughness: 0.8 }),
    mushCapRed: getStylizedMaterial('w03-mush-cap-red', { color: 0xe11d48, roughness: 0.62 }),
    mushCapPurple: getStylizedMaterial('w03-mush-cap-purple', { color: 0x9333ea, roughness: 0.62 }),
    mushCapAmber: getStylizedMaterial('w03-mush-cap-amber', { color: 0xf59e0b, roughness: 0.62 }),
    mushCapBounce: getStylizedMaterial('w03-mush-cap-bounce', {
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    }),
    mushSpot: getStylizedMaterial('w03-mush-spot', { color: 0xfffbeb, roughness: 0.55 }),
    tentCanvas: getStylizedMaterial('w03-tent-canvas', {
      color: 0x38bdf8,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
    tentOrange: getStylizedMaterial('w03-tent-orange', {
      color: 0xfb923c,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),

    // Outpost & Observatory palette
    bunkerSteel: getStylizedMaterial('w03-bunker-steel', { color: 0x475569, roughness: 0.55, metalness: 0.5 }),
    sandbag: getStylizedMaterial('w03-sandbag', { color: 0xc2a378, roughness: 0.92 }),
    barrelRed: getStylizedMaterial('w03-barrel-red', { color: 0xdc2626, roughness: 0.45, metalness: 0.35 }),
    obsWhite: getStylizedMaterial('w03-obs-white', { color: 0xf1f5f9, roughness: 0.42, metalness: 0.15 }),
    obsBlue: getStylizedMaterial('w03-obs-blue', { color: 0x1d4ed8, roughness: 0.45, metalness: 0.28 }),
    glassCyan: getStylizedMaterial('w03-glass-cyan', {
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.2,
      transparent: true,
      opacity: 0.62,
    }),
    rockDark: getStylizedMaterial('w03-rock-dark', { color: 0x44403c, roughness: 0.94, flatShading: true }),
    launchPadGlow: getStylizedMaterial('w03-launch-pad-glow', {
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    }),
  };
}

export type W03Materials = ReturnType<typeof getW03Materials>;

export function registerCollider(
  b: W03BuildContext,
  id: string,
  aabb: AABB,
  opts?: {
    tag?: ColliderTag;
    destructible?: boolean;
    hp?: number;
    material?: BuildMaterial;
    userData?: Record<string, unknown>;
  },
): void {
  b.ctx.collisions.register({
    id,
    tag: opts?.tag ?? 'building_static',
    aabb,
    destructible: opts?.destructible,
    hp: opts?.hp,
    maxHp: opts?.hp,
    material: opts?.material,
    ownerWindow: 'w03',
    userData: opts?.userData,
  });
  b.colliderIds.push(id);
}

/** Add a box mesh positioned by its bottom face Y (yBase), optionally registering an exact AABB collider. */
export function addBox(
  b: W03BuildContext,
  parent: THREE.Object3D,
  opts: {
    id?: string;
    x: number;
    yBase: number;
    z: number;
    w: number;
    h: number;
    d: number;
    mat: THREE.Material;
    collider?: boolean;
    tag?: ColliderTag;
    destructible?: boolean;
    hp?: number;
    material?: BuildMaterial;
    castShadow?: boolean;
    receiveShadow?: boolean;
    rotY?: number;
    rotX?: number;
    rotZ?: number;
  },
): THREE.Mesh {
  const geo = trackGeometry(b, new THREE.BoxGeometry(opts.w, opts.h, opts.d));
  const mesh = new THREE.Mesh(geo, opts.mat);
  mesh.position.set(opts.x, opts.yBase + opts.h * 0.5, opts.z);
  if (opts.rotX) mesh.rotation.x = opts.rotX;
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  if (opts.rotZ) mesh.rotation.z = opts.rotZ;
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  if (opts.id) mesh.name = opts.id;
  parent.add(mesh);
  b.meshCount++;

  if (opts.collider && opts.id) {
    // Compute rotated horizontal half-extents conservatively if rotated around Y
    let halfW = opts.w * 0.5;
    let halfD = opts.d * 0.5;
    if (opts.rotY) {
      const c = Math.abs(Math.cos(opts.rotY));
      const s = Math.abs(Math.sin(opts.rotY));
      halfW = (opts.w * c + opts.d * s) * 0.5;
      halfD = (opts.w * s + opts.d * c) * 0.5;
    }
    registerCollider(
      b,
      opts.id,
      {
        minX: opts.x - halfW,
        maxX: opts.x + halfW,
        minY: opts.yBase,
        maxY: opts.yBase + opts.h,
        minZ: opts.z - halfD,
        maxZ: opts.z + halfD,
      },
      {
        tag: opts.destructible ? 'destructible_prop' : (opts.tag ?? 'building_static'),
        destructible: opts.destructible,
        hp: opts.hp,
        material: opts.material,
      },
    );

    if (opts.destructible) {
      b.destructibles.push({ id: opts.id, object: mesh, destroyed: false });
    }
  }

  return mesh;
}

/** Add a cylinder mesh positioned by bottom face Y (yBase), optionally with bounding AABB collider. */
export function addCylinder(
  b: W03BuildContext,
  parent: THREE.Object3D,
  opts: {
    id?: string;
    x: number;
    yBase: number;
    z: number;
    rTop: number;
    rBot: number;
    h: number;
    radialSegments?: number;
    mat: THREE.Material;
    collider?: boolean;
    destructible?: boolean;
    hp?: number;
    material?: BuildMaterial;
    castShadow?: boolean;
    receiveShadow?: boolean;
  },
): THREE.Mesh {
  const geo = trackGeometry(
    b,
    new THREE.CylinderGeometry(opts.rTop, opts.rBot, opts.h, opts.radialSegments ?? 10),
  );
  const mesh = new THREE.Mesh(geo, opts.mat);
  mesh.position.set(opts.x, opts.yBase + opts.h * 0.5, opts.z);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  if (opts.id) mesh.name = opts.id;
  parent.add(mesh);
  b.meshCount++;

  if (opts.collider && opts.id) {
    const r = Math.max(opts.rTop, opts.rBot);
    registerCollider(
      b,
      opts.id,
      {
        minX: opts.x - r,
        maxX: opts.x + r,
        minY: opts.yBase,
        maxY: opts.yBase + opts.h,
        minZ: opts.z - r,
        maxZ: opts.z + r,
      },
      {
        tag: opts.destructible ? 'destructible_prop' : 'building_static',
        destructible: opts.destructible,
        hp: opts.hp,
        material: opts.material,
      },
    );
    if (opts.destructible) {
      b.destructibles.push({ id: opts.id, object: mesh, destroyed: false });
    }
  }
  return mesh;
}

/** Add an axis-aligned wall along X or Z with a centered (or offset) enterable doorway opening. */
export function addWallWithDoorway(
  b: W03BuildContext,
  parent: THREE.Object3D,
  opts: {
    idPrefix: string;
    x: number;
    yBase: number;
    z: number;
    length: number;
    height: number;
    thickness: number;
    axis: 'x' | 'z';
    doorWidth: number;
    doorHeight: number;
    doorOffset?: number;
    mat: THREE.Material;
    trimMat?: THREE.Material;
  },
): void {
  const offset = opts.doorOffset ?? 0;
  const halfLen = opts.length * 0.5;
  const doorMin = offset - opts.doorWidth * 0.5;
  const doorMax = offset + opts.doorWidth * 0.5;
  const leftLen = Math.max(0.2, doorMin - -halfLen);
  const rightLen = Math.max(0.2, halfLen - doorMax);
  const lintelH = Math.max(0.3, opts.height - opts.doorHeight);

  const placeSeg = (suffix: string, alongCenter: number, segLen: number, segY: number, segH: number) => {
    const sx = opts.axis === 'x' ? opts.x + alongCenter : opts.x;
    const sz = opts.axis === 'z' ? opts.z + alongCenter : opts.z;
    const w = opts.axis === 'x' ? segLen : opts.thickness;
    const d = opts.axis === 'z' ? segLen : opts.thickness;
    addBox(b, parent, {
      id: `${opts.idPrefix}-${suffix}`,
      x: sx,
      yBase: segY,
      z: sz,
      w,
      h: segH,
      d,
      mat: opts.mat,
      collider: true,
    });
  };

  placeSeg('left', -halfLen + leftLen * 0.5, leftLen, opts.yBase, opts.height);
  placeSeg('right', halfLen - rightLen * 0.5, rightLen, opts.yBase, opts.height);
  placeSeg('lintel', offset, opts.doorWidth, opts.yBase + opts.doorHeight, lintelH);

  if (opts.trimMat) {
    // Decorative doorway frame
    const frameT = opts.thickness + 0.16;
    const fx = opts.axis === 'x' ? opts.x + offset : opts.x;
    const fz = opts.axis === 'z' ? opts.z + offset : opts.z;
    addBox(b, parent, {
      x: fx,
      yBase: opts.yBase + opts.doorHeight - 0.18,
      z: fz,
      w: opts.axis === 'x' ? opts.doorWidth + 0.5 : frameT,
      h: 0.36,
      d: opts.axis === 'z' ? opts.doorWidth + 0.5 : frameT,
      mat: opts.trimMat,
    });
  }
}

/** Build a walkable staircase between two points along +X, -X, +Z, or -Z with accurate step colliders. */
export function addStaircase(
  b: W03BuildContext,
  parent: THREE.Object3D,
  opts: {
    idPrefix: string;
    startX: number;
    startY: number;
    startZ: number;
    runLength: number;
    riseHeight: number;
    width: number;
    dir: '+x' | '-x' | '+z' | '-z';
    steps?: number;
    mat: THREE.Material;
    railMat?: THREE.Material;
  },
): void {
  const stepCount = opts.steps ?? Math.max(4, Math.ceil(Math.abs(opts.riseHeight) / 0.45));
  const stepRun = opts.runLength / stepCount;
  const stepRise = opts.riseHeight / stepCount;
  const dx = opts.dir === '+x' ? 1 : opts.dir === '-x' ? -1 : 0;
  const dz = opts.dir === '+z' ? 1 : opts.dir === '-z' ? -1 : 0;
  const alongX = dx !== 0;

  for (let i = 0; i < stepCount; i++) {
    const dist = (i + 0.5) * stepRun;
    const sx = opts.startX + dx * dist;
    const sz = opts.startZ + dz * dist;
    const stepTop = opts.startY + (i + 1) * stepRise;
    const stepBottom = opts.startY + i * stepRise;
    const h = Math.max(0.32, stepTop - stepBottom + 0.15);

    addBox(b, parent, {
      id: `${opts.idPrefix}-step-${i}`,
      x: sx,
      yBase: stepTop - h,
      z: sz,
      w: alongX ? stepRun + 0.08 : opts.width,
      h,
      d: alongX ? opts.width : stepRun + 0.08,
      mat: opts.mat,
      collider: true,
    });
  }

  if (opts.railMat) {
    const midDist = opts.runLength * 0.5;
    const slopeLen = Math.hypot(opts.runLength, opts.riseHeight);
    const angle = Math.atan2(opts.riseHeight, opts.runLength);
    for (const side of [-1, 1]) {
      const rx = opts.startX + dx * midDist + (alongX ? 0 : side * (opts.width * 0.5 - 0.08));
      const rz = opts.startZ + dz * midDist + (alongX ? side * (opts.width * 0.5 - 0.08) : 0);
      const ry = opts.startY + opts.riseHeight * 0.5 + 0.9;
      const railGeo = trackGeometry(
        b,
        new THREE.BoxGeometry(alongX ? slopeLen : 0.12, 0.14, alongX ? 0.12 : slopeLen),
      );
      const rail = new THREE.Mesh(railGeo, opts.railMat);
      rail.position.set(rx, ry, rz);
      if (alongX) {
        rail.rotation.z = dx > 0 ? angle : -angle;
      } else {
        rail.rotation.x = dz > 0 ? -angle : angle;
      }
      rail.castShadow = true;
      parent.add(rail);
      b.meshCount++;
    }
  }
}

/** Batch identical transforms into a single InstancedMesh draw call. */
export function addInstancedBoxes(
  b: W03BuildContext,
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  transforms: Array<{ x: number; y: number; z: number; rotY?: number; scale?: number }>,
  name: string,
): THREE.InstancedMesh | null {
  if (transforms.length === 0) return null;
  const geo = trackGeometry(b, new THREE.BoxGeometry(w, h, d));
  const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
  inst.name = name;
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i]!;
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.rotY ?? 0, 0);
    const s = t.scale ?? 1;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  b.instancedMeshCount++;
  return inst;
}

/** Batch identical cones (iron spikes, roof finials, picket tips) into one InstancedMesh. */
export function addInstancedCones(
  b: W03BuildContext,
  parent: THREE.Object3D,
  radius: number,
  height: number,
  radialSegments: number,
  mat: THREE.Material,
  transforms: Array<{ x: number; y: number; z: number; rotX?: number; rotY?: number; rotZ?: number; scale?: number }>,
  name: string,
): THREE.InstancedMesh | null {
  if (transforms.length === 0) return null;
  const geo = trackGeometry(b, new THREE.ConeGeometry(radius, height, radialSegments));
  const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
  inst.name = name;
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i]!;
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rotX ?? 0, t.rotY ?? 0, t.rotZ ?? 0);
    const s = t.scale ?? 1;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  b.instancedMeshCount++;
  return inst;
}

/** Add a glowing flickering torch sconce (wall or standing). */
export function addTorch(
  b: W03BuildContext,
  parent: THREE.Object3D,
  mats: W03Materials,
  x: number,
  yBase: number,
  z: number,
  phase: number,
): void {
  addCylinder(b, parent, {
    x,
    yBase,
    z,
    rTop: 0.14,
    rBot: 0.08,
    h: 1.0,
    radialSegments: 6,
    mat: mats.ironDark,
    castShadow: false,
  });
  const flameGeo = trackGeometry(b, new THREE.ConeGeometry(0.22, 0.55, 6));
  const flame = new THREE.Mesh(flameGeo, mats.fireGlow);
  flame.position.set(x, yBase + 1.25, z);
  parent.add(flame);
  b.meshCount++;
  b.anims.flickers.push({
    mesh: flame,
    baseScale: 1,
    phase,
    speed: 6.5 + (phase % 3),
  });
}

/** Add a visual Fortnite-style launch pad + register it in ctx.launchPads. */
export function addLaunchPad(
  b: W03BuildContext,
  parent: THREE.Object3D,
  mats: W03Materials,
  id: string,
  pos: Vec3,
  impulse: Vec3,
): void {
  addCylinder(b, parent, {
    x: pos.x,
    yBase: pos.y,
    z: pos.z,
    rTop: 1.65,
    rBot: 1.9,
    h: 0.25,
    radialSegments: 12,
    mat: mats.ironDark,
  });
  const ring = addCylinder(b, parent, {
    x: pos.x,
    yBase: pos.y + 0.25,
    z: pos.z,
    rTop: 1.25,
    rBot: 1.35,
    h: 0.12,
    radialSegments: 12,
    mat: mats.launchPadGlow,
    castShadow: false,
  });
  b.anims.bounceCaps.push({ mesh: ring, baseY: pos.y + 0.31, phase: pos.x * 0.1 });

  b.ctx.launchPads.push({
    id,
    position: { ...pos },
    impulse: { ...impulse },
    ownerWindow: 'w03',
  });
}

/** Register a loot anchor and optionally keep coordinates tidy. */
export function registerLoot(
  b: W03BuildContext,
  id: string,
  poiId: POIId,
  x: number,
  y: number,
  z: number,
  tier: LootAnchor['tier'],
): void {
  b.ctx.lootAnchors.push({
    id,
    position: { x, y, z },
    tier,
    poiId,
    ownerWindow: 'w03',
  });
}

/** Register a zipline anchor AND draw the visible taut cable + end pylons. */
export function addZipline(
  b: W03BuildContext,
  parent: THREE.Object3D,
  mats: W03Materials,
  id: string,
  start: Vec3,
  end: Vec3,
): void {
  b.ctx.ziplineAnchors.push({
    id,
    start: { ...start },
    end: { ...end },
    ownerWindow: 'w03',
  });

  // Start pylon inside the owning POI
  addCylinder(b, parent, {
    x: start.x,
    yBase: start.y - 2.4,
    z: start.z,
    rTop: 0.18,
    rBot: 0.24,
    h: 2.7,
    radialSegments: 6,
    mat: mats.ironSteel,
  });

  // Visual cable span
  const startVec = new THREE.Vector3(start.x, start.y, start.z);
  const endVec = new THREE.Vector3(end.x, end.y, end.z);
  const dist = startVec.distanceTo(endVec);
  if (dist > 0.5) {
    const cableGeo = trackGeometry(b, new THREE.CylinderGeometry(0.045, 0.045, dist, 5));
    const cable = new THREE.Mesh(cableGeo, mats.brass);
    cable.position.copy(startVec).lerp(endVec, 0.5);
    cable.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      endVec.clone().sub(startVec).normalize(),
    );
    cable.castShadow = false;
    b.ziplineGroup.add(cable);
    b.meshCount++;
  }
}

export function isInsidePoiBounds(poiId: POIId, x: number, z: number, margin = 0): boolean {
  const rb = POI_BY_ID[poiId].reservedBounds;
  return (
    x >= rb.minX + margin &&
    x <= rb.maxX - margin &&
    z >= rb.minZ + margin &&
    z <= rb.maxZ - margin
  );
}
