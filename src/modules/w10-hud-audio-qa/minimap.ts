import {
  POI_ZONES,
  WORLD_HALF,
  WORLD_SIZE,
  sampleBiome,
  sampleTerrainHeight,
  type BiomeId,
  type IWorldContext,
  type StormState,
  type Vec3,
} from '@contracts/index';
import { safeExitPointerLock } from './catalog';

export interface MapPing {
  x: number;
  z: number;
  createdAt: number;
  label: string;
}

export interface SupplyDropMarker {
  id: string;
  position: Vec3;
}

export interface MinimapCallbacks {
  onPingPlaced?: (ping: MapPing) => void;
}

const TERRAIN_CACHE_SIZE = 200;

const BIOME_BASE_RGB: Record<BiomeId, [number, number, number]> = {
  meadow: [88, 178, 86],
  village_plateau: [130, 206, 108],
  forest: [52, 134, 72],
  river: [45, 152, 218],
  wolf_crag: [104, 92, 114],
  cliff: [122, 128, 138],
};

function safeGet2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    if (
      typeof navigator !== 'undefined' &&
      /jsdom/i.test(navigator.userAgent) &&
      !('mock' in canvas.getContext)
    ) {
      return null;
    }
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

export function worldToMapNorm(x: number, z: number): { nx: number; nz: number } {
  return {
    nx: Math.max(0, Math.min(1, (x + WORLD_HALF) / WORLD_SIZE)),
    nz: Math.max(0, Math.min(1, (z + WORLD_HALF) / WORLD_SIZE)),
  };
}

export function mapNormToWorld(nx: number, nz: number): { x: number; z: number } {
  return {
    x: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, nx * WORLD_SIZE - WORLD_HALF)),
    z: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, nz * WORLD_SIZE - WORLD_HALF)),
  };
}

export function findNearestPoiName(x: number, z: number): string {
  let best = POI_ZONES[0];
  let bestDist = Infinity;
  for (const poi of POI_ZONES) {
    const d = Math.hypot(x - poi.center.x, z - poi.center.z);
    if (d < bestDist) {
      bestDist = d;
      best = poi;
    }
  }
  return best && bestDist <= 150 ? best.nameZh : '青青草原野外';
}

export class TacticalMapController {
  readonly miniFrame: HTMLDivElement;
  readonly fullBackdrop: HTMLDivElement;

  private readonly miniCanvas: HTMLCanvasElement;
  private readonly miniFooterPos: HTMLSpanElement;
  private readonly miniFooterPoi: HTMLSpanElement;

  private readonly fullCanvas: HTMLCanvasElement;
  private readonly fullPingLabel: HTMLSpanElement;

  private terrainOffscreen: HTMLCanvasElement | null = null;
  private fullOpen = false;
  private stormState: StormState | null = null;
  private readonly supplyDrops: SupplyDropMarker[] = [];
  private activePing: MapPing | null = null;
  private renderCooldown = 0;
  private readonly callbacks: MinimapCallbacks;

  constructor(minimapMount: HTMLElement, root: HTMLElement, callbacks: MinimapCallbacks = {}) {
    this.callbacks = callbacks;

    // ===== Corner Minimap =====
    this.miniFrame = document.createElement('div');
    this.miniFrame.className = 'w10-minimap-frame';
    this.miniFrame.setAttribute('data-testid', 'w10-minimap');

    this.miniCanvas = document.createElement('canvas');
    this.miniCanvas.className = 'w10-minimap-canvas';
    this.miniCanvas.width = 184;
    this.miniCanvas.height = 184;

    const footer = document.createElement('div');
    footer.className = 'w10-minimap-footer';
    this.miniFooterPoi = document.createElement('span');
    this.miniFooterPoi.textContent = '羊村';
    this.miniFooterPos = document.createElement('span');
    this.miniFooterPos.textContent = '[M] 大地图';
    footer.append(this.miniFooterPoi, this.miniFooterPos);

    this.miniFrame.append(this.miniCanvas, footer);
    minimapMount.appendChild(this.miniFrame);

    // ===== Fullscreen Tactical Map (M-key) =====
    this.fullBackdrop = document.createElement('div');
    this.fullBackdrop.id = 'w10-fullmap';
    this.fullBackdrop.className = 'w10-modal-backdrop';
    this.fullBackdrop.setAttribute('data-testid', 'w10-fullmap');

    const card = document.createElement('div');
    card.className = 'w10-fullmap-card w10-interactive';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.justifyContent = 'space-between';
    header.style.alignItems = 'center';

    const title = document.createElement('div');
    title.innerHTML =
      '<strong style="font-size:16px;color:#38bdf8;">🗺 青青草原战术地图 (Tactical Map)</strong>' +
      '<div style="font-size:11px;color:#94a3b8;">点击地图任意位置放置战术标记 Ping · 按 M 或 Esc 关闭</div>';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'w10-btn';
    closeBtn.textContent = '关闭 (M)';
    closeBtn.addEventListener('click', () => this.setFullscreenOpen(false));
    header.append(title, closeBtn);

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'w10-fullmap-canvas-wrap';

    this.fullCanvas = document.createElement('canvas');
    this.fullCanvas.className = 'w10-fullmap-canvas';
    this.fullCanvas.width = 640;
    this.fullCanvas.height = 640;
    this.fullCanvas.setAttribute('data-testid', 'w10-fullmap-canvas');
    this.fullCanvas.addEventListener('click', (e) => this.handleMapClick(e));
    canvasWrap.appendChild(this.fullCanvas);

    const legend = document.createElement('div');
    legend.style.display = 'flex';
    legend.style.justifyContent = 'space-between';
    legend.style.fontSize = '11px';
    legend.style.color = '#cbd5e1';

    const legendLeft = document.createElement('span');
    legendLeft.textContent = '▲ 玩家 | 🟣 风暴区 | ⚪ 下一安全区 | 📦 空投补给 | 📍 战术标记';
    this.fullPingLabel = document.createElement('span');
    this.fullPingLabel.style.color = '#facc15';
    this.fullPingLabel.setAttribute('data-testid', 'w10-map-ping-label');
    this.fullPingLabel.textContent = '当前标记：无';
    legend.append(legendLeft, this.fullPingLabel);

    card.append(header, canvasWrap, legend);
    this.fullBackdrop.appendChild(card);
    root.appendChild(this.fullBackdrop);

    this.buildTerrainCache();
  }

  private buildTerrainCache(): void {
    const off = document.createElement('canvas');
    off.width = TERRAIN_CACHE_SIZE;
    off.height = TERRAIN_CACHE_SIZE;
    const g = safeGet2dContext(off);
    if (!g) {
      this.terrainOffscreen = null;
      return;
    }

    const img = g.createImageData(TERRAIN_CACHE_SIZE, TERRAIN_CACHE_SIZE);
    const data = img.data;

    for (let py = 0; py < TERRAIN_CACHE_SIZE; py++) {
      const z = ((py + 0.5) / TERRAIN_CACHE_SIZE) * WORLD_SIZE - WORLD_HALF;
      for (let px = 0; px < TERRAIN_CACHE_SIZE; px++) {
        const x = ((px + 0.5) / TERRAIN_CACHE_SIZE) * WORLD_SIZE - WORLD_HALF;
        const biome = sampleBiome(x, z);
        const h = sampleTerrainHeight(x, z);
        const rgb = BIOME_BASE_RGB[biome];

        // Subtle contour shading + height lift
        const contour = Math.abs((h % 6) - 3) < 0.25 ? -14 : 0;
        const lift = Math.max(-24, Math.min(34, (h - 6) * 1.4)) + contour;

        const idx = (py * TERRAIN_CACHE_SIZE + px) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(rgb[0] + lift)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(rgb[1] + lift)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(rgb[2] + lift)));
        data[idx + 3] = 255;
      }
    }

    g.putImageData(img, 0, 0);

    // Subtle map grid lines
    g.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    g.lineWidth = 1;
    const step = TERRAIN_CACHE_SIZE / 8;
    for (let i = 1; i < 8; i++) {
      const p = Math.round(i * step) + 0.5;
      g.beginPath();
      g.moveTo(p, 0);
      g.lineTo(p, TERRAIN_CACHE_SIZE);
      g.stroke();
      g.beginPath();
      g.moveTo(0, p);
      g.lineTo(TERRAIN_CACHE_SIZE, p);
      g.stroke();
    }

    this.terrainOffscreen = off;
  }

  private handleMapClick(e: MouseEvent): void {
    const rect = this.fullCanvas.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : this.fullCanvas.width;
    const height = rect.height > 0 ? rect.height : this.fullCanvas.height;
    const offsetX = rect.width > 0 ? e.clientX - rect.left : e.offsetX;
    const offsetY = rect.height > 0 ? e.clientY - rect.top : e.offsetY;
    const nx = Math.max(0, Math.min(1, offsetX / width));
    const nz = Math.max(0, Math.min(1, offsetY / height));
    const world = mapNormToWorld(nx, nz);
    this.placePing(world.x, world.z);
  }

  placePing(x: number, z: number): MapPing {
    const poiName = findNearestPoiName(x, z);
    const ping: MapPing = {
      x: Math.round(x),
      z: Math.round(z),
      createdAt: performance.now(),
      label: `${poiName} (${Math.round(x)}, ${Math.round(z)})`,
    };
    this.activePing = ping;
    this.fullPingLabel.textContent = `当前标记：📍 ${ping.label}`;
    this.callbacks.onPingPlaced?.(ping);
    return ping;
  }

  getActivePing(): MapPing | null {
    return this.activePing;
  }

  addSupplyDrop(id: string, position: Vec3): void {
    const existing = this.supplyDrops.find((s) => s.id === id);
    if (existing) {
      existing.position = { ...position };
    } else {
      this.supplyDrops.push({ id, position: { ...position } });
    }
  }

  getSupplyDrops(): readonly SupplyDropMarker[] {
    return this.supplyDrops;
  }

  updateStorm(storm: StormState): void {
    this.stormState = storm;
  }

  setFullscreenOpen(open: boolean): void {
    this.fullOpen = open;
    this.fullBackdrop.classList.toggle('w10-open', open);
    this.fullBackdrop.classList.toggle('w10-interactive', open);
    if (open) {
      safeExitPointerLock();
      this.renderCooldown = 0;
    }
  }

  toggleFullscreen(): boolean {
    this.setFullscreenOpen(!this.fullOpen);
    return this.fullOpen;
  }

  isFullscreenOpen(): boolean {
    return this.fullOpen;
  }

  update(ctx: IWorldContext, dt: number): void {
    const snap = ctx.services.modes?.getSnapshot();
    if (snap) {
      this.stormState = snap.storm;
    }

    const player = this.findLocalPlayer(ctx);
    if (player) {
      const poi = findNearestPoiName(player.position.x, player.position.z);
      this.miniFooterPoi.textContent = poi;
      this.miniFooterPos.textContent = `${Math.round(player.position.x)}, ${Math.round(player.position.z)}`;
    }

    this.renderCooldown -= dt;
    if (this.renderCooldown > 0) return;
    this.renderCooldown = 0.05;

    this.renderCanvas(this.miniCanvas, ctx, false);
    if (this.fullOpen) {
      this.renderCanvas(this.fullCanvas, ctx, true);
    }
  }

  private renderCanvas(
    canvas: HTMLCanvasElement,
    ctx: IWorldContext,
    detailed: boolean,
  ): void {
    const g = safeGet2dContext(canvas);
    if (!g) return;

    const w = canvas.width;
    const h = canvas.height;
    g.clearRect(0, 0, w, h);

    // 1. Pre-rendered 青青草原 terrain + Qingqing River
    if (this.terrainOffscreen) {
      g.drawImage(this.terrainOffscreen, 0, 0, w, h);
    } else {
      g.fillStyle = '#3b7a47';
      g.fillRect(0, 0, w, h);
    }

    // 2. Storm safe zone & next zone
    if (this.stormState) {
      const curNorm = worldToMapNorm(
        this.stormState.currentCenter.x,
        this.stormState.currentCenter.z,
      );
      const cx = curNorm.nx * w;
      const cy = curNorm.nz * h;
      const cr = Math.max(2, (this.stormState.currentRadius / WORLD_SIZE) * w);

      // Purple storm exterior using evenodd fill
      g.save();
      g.fillStyle = 'rgba(147, 51, 234, 0.38)';
      g.beginPath();
      g.rect(0, 0, w, h);
      g.arc(cx, cy, cr, 0, Math.PI * 2, true);
      g.fill('evenodd');

      g.strokeStyle = '#d8b4fe';
      g.lineWidth = detailed ? 2.5 : 1.5;
      g.beginPath();
      g.arc(cx, cy, cr, 0, Math.PI * 2);
      g.stroke();

      // Next safe zone (dashed white)
      const nextNorm = worldToMapNorm(this.stormState.nextCenter.x, this.stormState.nextCenter.z);
      const nx = nextNorm.nx * w;
      const ny = nextNorm.nz * h;
      const nr = Math.max(2, (this.stormState.nextRadius / WORLD_SIZE) * w);
      g.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      g.setLineDash([detailed ? 6 : 3, detailed ? 4 : 3]);
      g.lineWidth = detailed ? 2 : 1.2;
      g.beginPath();
      g.arc(nx, ny, nr, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    // 3. All 8 POIs
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = detailed ? 'bold 13px sans-serif' : 'bold 9px sans-serif';
    for (const poi of POI_ZONES) {
      const p = worldToMapNorm(poi.center.x, poi.center.z);
      const px = p.nx * w;
      const py = p.nz * h;

      g.fillStyle = poi.id === 'wolf_castle' ? '#fb7185' : poi.id === 'goat_village' ? '#38bdf8' : '#fef08a';
      g.beginPath();
      g.arc(px, py, detailed ? 4.5 : 2.2, 0, Math.PI * 2);
      g.fill();

      if (detailed || poi.id === 'goat_village' || poi.id === 'wolf_castle') {
        g.fillStyle = 'rgba(15, 23, 42, 0.85)';
        g.fillText(poi.nameZh, px + 1, py - (detailed ? 11 : 7) + 1);
        g.fillStyle = '#ffffff';
        g.fillText(poi.nameZh, px, py - (detailed ? 11 : 7));
      }
    }
    g.restore();

    // 4. Supply Drops
    for (const drop of this.supplyDrops) {
      const p = worldToMapNorm(drop.position.x, drop.position.z);
      const px = p.nx * w;
      const py = p.nz * h;
      g.save();
      g.fillStyle = '#facc15';
      g.strokeStyle = '#0f172a';
      g.lineWidth = 1.5;
      const s = detailed ? 6 : 4;
      g.fillRect(px - s, py - s, s * 2, s * 2);
      g.strokeRect(px - s, py - s, s * 2, s * 2);
      g.restore();
    }

    // 5. Teammates / Other Combatants
    const player = this.findLocalPlayer(ctx);
    for (const c of ctx.combatants.values()) {
      if (!c.alive || c.isPlayer) continue;
      const isFriendly = player ? c.faction === player.faction && c.faction !== 'neutral' : false;
      const p = worldToMapNorm(c.position.x, c.position.z);
      const px = p.nx * w;
      const py = p.nz * h;
      g.save();
      g.fillStyle = isFriendly ? '#38bdf8' : '#ef4444';
      g.beginPath();
      g.arc(px, py, detailed ? 4 : 2.3, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 6. Active Tactical Ping
    if (this.activePing) {
      const p = worldToMapNorm(this.activePing.x, this.activePing.z);
      const px = p.nx * w;
      const py = p.nz * h;
      const pulse = 1 + 0.35 * Math.sin(performance.now() * 0.008);
      g.save();
      g.strokeStyle = '#facc15';
      g.lineWidth = detailed ? 2.5 : 1.5;
      g.beginPath();
      g.arc(px, py, (detailed ? 11 : 6) * pulse, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#facc15';
      g.beginPath();
      g.arc(px, py, detailed ? 4 : 2.5, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 7. Local Player Arrow
    if (player) {
      const p = worldToMapNorm(player.position.x, player.position.z);
      const px = p.nx * w;
      const py = p.nz * h;
      const size = detailed ? 10 : 6.5;

      g.save();
      g.translate(px, py);
      g.rotate(player.yaw);
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#0f172a';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, -size);
      g.lineTo(size * 0.72, size * 0.8);
      g.lineTo(0, size * 0.38);
      g.lineTo(-size * 0.72, size * 0.8);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  }

  private findLocalPlayer(ctx: IWorldContext) {
    const pid = ctx.services.player?.getPlayerId();
    if (pid) {
      const p = ctx.combatants.get(pid);
      if (p) return p;
    }
    for (const c of ctx.combatants.values()) {
      if (c.isPlayer) return c;
    }
    return undefined;
  }
}
