import * as THREE from 'three';
import {
  BUILD_GRID_HEIGHT,
  BUILD_GRID_SIZE,
  type BuildPieceKind,
  type BuildPieceState,
  type Vec3,
} from '@contracts/index';
import {
  FULL_EDIT_MASK,
  WALL_THICKNESS,
  countSolidTiles,
  getPieceWorldTransform,
  isEditTileSolid,
  maskFromRemoved,
} from './gridMath';
import { disposePieceGroup } from './pieceGeometry';

export type EditShapeName =
  | 'full'
  | 'center_door'
  | 'left_door'
  | 'right_door'
  | 'center_window'
  | 'double_window'
  | 'low_half_wall'
  | 'archway'
  | 'corner_triangle'
  | 'half_floor'
  | 'corner_balcony'
  | 'half_ramp_left'
  | 'half_ramp_right'
  | 'u_turn_ramp'
  | 'dorito_roof'
  | 'sloped_roof'
  | 'custom';

/** Canonical Fortnite 3x3 Edit Masks */
export const EDIT_PRESETS = {
  FULL: FULL_EDIT_MASK,
  WALL_CENTER_DOOR: maskFromRemoved(4, 7),
  WALL_LEFT_DOOR: maskFromRemoved(3, 6),
  WALL_RIGHT_DOOR: maskFromRemoved(5, 8),
  WALL_CENTER_WINDOW: maskFromRemoved(4),
  WALL_DOUBLE_WINDOW: maskFromRemoved(3, 5),
  WALL_LOW_HALF: maskFromRemoved(0, 1, 2),
  WALL_DWARF: maskFromRemoved(0, 1, 2, 3, 4, 5),
  WALL_ARCHWAY: maskFromRemoved(4, 6, 7, 8),
  WALL_CORNER_TRIANGLE_L: maskFromRemoved(0, 1, 3),
  WALL_CORNER_TRIANGLE_R: maskFromRemoved(1, 2, 5),
  FLOOR_HALF_FRONT: maskFromRemoved(6, 7, 8),
  FLOOR_HALF_LEFT: maskFromRemoved(0, 3, 6),
  FLOOR_HALF_RIGHT: maskFromRemoved(2, 5, 8),
  FLOOR_CORNER_BALCONY: maskFromRemoved(0, 1, 3),
  RAMP_HALF_LEFT: maskFromRemoved(2, 5, 8),
  RAMP_HALF_RIGHT: maskFromRemoved(0, 3, 6),
  RAMP_U_TURN: maskFromRemoved(4, 7),
  ROOF_DORITO: maskFromRemoved(0),
  ROOF_SLOPE: maskFromRemoved(0, 2),
} as const;

export function isValidEditMask(kind: BuildPieceKind, editMask: number): boolean {
  const masked = editMask & FULL_EDIT_MASK;
  if (masked === 0) return false;
  const solid = countSolidTiles(masked);
  if (kind === 'roof') return solid >= 1;
  return solid >= 2;
}

export function classifyEditShape(kind: BuildPieceKind, editMask: number): EditShapeName {
  const m = editMask & FULL_EDIT_MASK;
  if (m === FULL_EDIT_MASK) return 'full';

  if (kind === 'wall') {
    if (m === EDIT_PRESETS.WALL_CENTER_DOOR) return 'center_door';
    if (m === EDIT_PRESETS.WALL_LEFT_DOOR) return 'left_door';
    if (m === EDIT_PRESETS.WALL_RIGHT_DOOR) return 'right_door';
    if (m === EDIT_PRESETS.WALL_CENTER_WINDOW) return 'center_window';
    if (m === EDIT_PRESETS.WALL_DOUBLE_WINDOW) return 'double_window';
    if (m === EDIT_PRESETS.WALL_LOW_HALF || m === EDIT_PRESETS.WALL_DWARF) return 'low_half_wall';
    if (m === EDIT_PRESETS.WALL_ARCHWAY) return 'archway';
    if (m === EDIT_PRESETS.WALL_CORNER_TRIANGLE_L || m === EDIT_PRESETS.WALL_CORNER_TRIANGLE_R) {
      return 'corner_triangle';
    }
    return 'custom';
  }

  if (kind === 'floor') {
    if (
      m === EDIT_PRESETS.FLOOR_HALF_FRONT ||
      m === EDIT_PRESETS.FLOOR_HALF_LEFT ||
      m === EDIT_PRESETS.FLOOR_HALF_RIGHT
    ) {
      return 'half_floor';
    }
    if (m === EDIT_PRESETS.FLOOR_CORNER_BALCONY) return 'corner_balcony';
    return 'custom';
  }

  if (kind === 'ramp') {
    if (m === EDIT_PRESETS.RAMP_HALF_LEFT) return 'half_ramp_left';
    if (m === EDIT_PRESETS.RAMP_HALF_RIGHT) return 'half_ramp_right';
    if (m === EDIT_PRESETS.RAMP_U_TURN) return 'u_turn_ramp';
    return 'custom';
  }

  // Roof
  if (m === EDIT_PRESETS.ROOF_DORITO) return 'dorito_roof';
  if (m === EDIT_PRESETS.ROOF_SLOPE) return 'sloped_roof';
  return 'custom';
}

export interface ActiveEditSession {
  pieceId: string;
  pendingMask: number;
  hoveredTile: number | null;
  dragAction: 'cut' | 'restore' | null;
}

/**
 * Interactive 3x3 Glowing Blueprint Edit Grid Overlay (`F` key edit mode).
 */
export class EditModeController {
  private session: ActiveEditSession | null = null;
  private overlayGroup: THREE.Group | null = null;
  private tileMeshes: THREE.Mesh[] = [];
  private readonly parentGroup: THREE.Group;

  private readonly solidMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  private readonly cutMat = new THREE.MeshBasicMaterial({
    color: 0x475569,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  private readonly hoverMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  private readonly borderMat = new THREE.LineBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.9,
  });

  constructor(parentGroup: THREE.Group) {
    this.parentGroup = parentGroup;
  }

  isActive(): boolean {
    return this.session !== null;
  }

  getSession(): Readonly<ActiveEditSession> | null {
    return this.session;
  }

  beginEdit(piece: BuildPieceState): void {
    this.cancel();
    this.session = {
      pieceId: piece.id,
      pendingMask: piece.editMask,
      hoveredTile: null,
      dragAction: null,
    };
    this.buildOverlay(piece);
    this.refreshTileColors();
  }

  private buildOverlay(piece: BuildPieceState): void {
    const group = new THREE.Group();
    group.name = 'w06-edit-overlay';

    const { center, rotY } = getPieceWorldTransform(
      piece.kind,
      piece.gridX,
      piece.gridY,
      piece.gridZ,
      piece.rotationQuarter,
    );
    group.position.set(center.x, center.y, center.z);
    group.rotation.y = rotY;

    const tileW = (BUILD_GRID_SIZE / 3) * 0.88;
    const tileH = (piece.kind === 'wall' ? BUILD_GRID_HEIGHT / 3 : BUILD_GRID_SIZE / 3) * 0.88;
    const stepX = BUILD_GRID_SIZE / 3;
    const stepY = piece.kind === 'wall' ? BUILD_GRID_HEIGHT / 3 : BUILD_GRID_SIZE / 3;

    this.tileMeshes = [];

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const geo = new THREE.PlaneGeometry(tileW, tileH);
        const mesh = new THREE.Mesh(geo, this.solidMat);

        const lx = (col - 1) * stepX;
        if (piece.kind === 'wall') {
          const ly = (1 - row) * stepY;
          mesh.position.set(lx, ly, WALL_THICKNESS * 0.62);
        } else {
          // Horizontal edit grid slightly above floor/ramp/roof center
          const lz = (row - 1) * stepY;
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.set(lx, piece.kind === 'floor' ? 0.25 : 0.45, lz);
        }

        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), this.borderMat);
        mesh.add(edges);
        group.add(mesh);
        this.tileMeshes.push(mesh);
      }
    }

    this.overlayGroup = group;
    this.parentGroup.add(group);
  }

  /**
   * Intersects a world ray with the active piece's 3x3 local edit plane and returns tile 0..8.
   */
  pickTileFromRay(piece: BuildPieceState, origin: Vec3, direction: Vec3): number | null {
    const { center, rotY } = getPieceWorldTransform(
      piece.kind,
      piece.gridX,
      piece.gridY,
      piece.gridZ,
      piece.rotationQuarter,
    );

    // Transform ray into piece local space (inverse rotation by -rotY)
    const cos = Math.cos(-rotY);
    const sin = Math.sin(-rotY);
    const ox = origin.x - center.x;
    const oy = origin.y - center.y;
    const oz = origin.z - center.z;

    const lox = ox * cos + oz * sin;
    const loz = -ox * sin + oz * cos;
    const ldx = direction.x * cos + direction.z * sin;
    const ldz = -direction.x * sin + direction.z * cos;

    if (piece.kind === 'wall') {
      if (Math.abs(ldz) < 1e-5) return null;
      const t = -loz / ldz;
      if (t < 0 || t > 12) return null;
      const hx = lox + ldx * t;
      const hy = oy + direction.y * t;
      const halfW = BUILD_GRID_SIZE / 2;
      const halfH = BUILD_GRID_HEIGHT / 2;
      if (hx < -halfW || hx > halfW || hy < -halfH || hy > halfH) return null;
      const col = Math.min(2, Math.max(0, Math.floor(((hx + halfW) / BUILD_GRID_SIZE) * 3)));
      const row = Math.min(2, Math.max(0, Math.floor(((halfH - hy) / BUILD_GRID_HEIGHT) * 3)));
      return row * 3 + col;
    }

    // Floor / Ramp / Roof: horizontal edit plane
    if (Math.abs(direction.y) < 1e-5) return null;
    const planeY = piece.kind === 'floor' ? 0.25 : 0.45;
    const t = (planeY - oy) / direction.y;
    if (t < 0 || t > 12) return null;
    const hx = lox + ldx * t;
    const hz = loz + ldz * t;
    const half = BUILD_GRID_SIZE / 2;
    if (hx < -half || hx > half || hz < -half || hz > half) return null;
    const col = Math.min(2, Math.max(0, Math.floor(((hx + half) / BUILD_GRID_SIZE) * 3)));
    const row = Math.min(2, Math.max(0, Math.floor(((hz + half) / BUILD_GRID_SIZE) * 3)));
    return row * 3 + col;
  }

  updateHoverAndDrag(
    piece: BuildPieceState,
    origin: Vec3,
    direction: Vec3,
    leftPressed: boolean,
    leftDown: boolean,
    rightPressed: boolean,
  ): void {
    if (!this.session) return;

    if (rightPressed) {
      this.session.pendingMask = FULL_EDIT_MASK;
      this.session.dragAction = null;
      this.refreshTileColors();
      return;
    }

    const tile = this.pickTileFromRay(piece, origin, direction);
    this.session.hoveredTile = tile;

    if (leftPressed && tile !== null) {
      const currentlySolid = isEditTileSolid(this.session.pendingMask, tile);
      this.session.dragAction = currentlySolid ? 'cut' : 'restore';
    }

    if (!leftDown) {
      this.session.dragAction = null;
    }

    if (leftDown && tile !== null && this.session.dragAction) {
      if (this.session.dragAction === 'cut') {
        this.session.pendingMask &= ~(1 << tile);
      } else {
        this.session.pendingMask |= 1 << tile;
      }
    }

    this.refreshTileColors();
  }

  toggleTile(tileIndex: number): void {
    if (!this.session || tileIndex < 0 || tileIndex >= 9) return;
    this.session.pendingMask ^= 1 << tileIndex;
    this.refreshTileColors();
  }

  resetPendingMask(): void {
    if (!this.session) return;
    this.session.pendingMask = FULL_EDIT_MASK;
    this.refreshTileColors();
  }

  confirm(): { pieceId: string; editMask: number } | null {
    if (!this.session) return null;
    const result = {
      pieceId: this.session.pieceId,
      editMask: this.session.pendingMask,
    };
    this.cancel();
    return result;
  }

  cancel(): void {
    this.session = null;
    if (this.overlayGroup) {
      this.parentGroup.remove(this.overlayGroup);
      disposePieceGroup(this.overlayGroup);
      this.overlayGroup = null;
    }
    this.tileMeshes = [];
  }

  private refreshTileColors(): void {
    if (!this.session) return;
    for (let i = 0; i < this.tileMeshes.length; i++) {
      const mesh = this.tileMeshes[i]!;
      if (this.session.hoveredTile === i) {
        mesh.material = this.hoverMat;
      } else if (isEditTileSolid(this.session.pendingMask, i)) {
        mesh.material = this.solidMat;
      } else {
        mesh.material = this.cutMat;
      }
    }
  }

  dispose(): void {
    this.cancel();
    this.solidMat.dispose();
    this.cutMat.dispose();
    this.hoverMat.dispose();
    this.borderMat.dispose();
  }
}
