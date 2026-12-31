import { sampleBiome, type IWorldContext } from '@contracts/index';

const MAX_SPARK_SAMPLES = 26;

export class QaOverlayController {
  readonly panelEl: HTMLDivElement;
  readonly photoBadgeEl: HTMLDivElement;

  private readonly sparklineEl: HTMLDivElement;
  private readonly metricsPre: HTMLPreElement;
  private readonly hudRootEl: HTMLElement;

  private perfOpen = false;
  private photoMode = false;

  private frameAcc = 0;
  private frameCount = 0;
  private currentFps = 60;
  private lastFrameMs = 16.7;
  private readonly fpsHistory: number[] = [];

  private savedCamPos: { x: number; y: number; z: number } | null = null;
  private savedCamRot: { x: number; y: number; z: number } | null = null;

  constructor(root: HTMLElement) {
    this.hudRootEl = root;

    this.panelEl = document.createElement('div');
    this.panelEl.id = 'w10-qa-perf';
    this.panelEl.className = 'w10-qa-panel';
    this.panelEl.setAttribute('data-testid', 'w10-qa-panel');

    const title = document.createElement('div');
    title.style.fontWeight = '900';
    title.style.color = '#4ade80';
    title.textContent = '📊 QA PERF MONITOR [F3]';

    this.sparklineEl = document.createElement('div');
    this.sparklineEl.className = 'w10-qa-sparkline';

    this.metricsPre = document.createElement('pre');
    this.metricsPre.style.margin = '0';
    this.metricsPre.style.whiteSpace = 'pre-wrap';
    this.metricsPre.style.fontFamily = 'inherit';
    this.metricsPre.textContent = 'FPS: 60 | Initializing...';

    this.panelEl.append(title, this.sparklineEl, this.metricsPre);

    this.photoBadgeEl = document.createElement('div');
    this.photoBadgeEl.id = 'w10-photo-badge';
    this.photoBadgeEl.className = 'w10-photo-badge';
    this.photoBadgeEl.setAttribute('data-testid', 'w10-photo-badge');
    this.photoBadgeEl.textContent = '📷 拍照模式已开启 (WASD/QE 自由漫游 · 按 F4 退出)';

    root.append(this.panelEl, this.photoBadgeEl);
  }

  togglePerfPanel(): boolean {
    this.perfOpen = !this.perfOpen;
    this.panelEl.classList.toggle('w10-open', this.perfOpen);
    return this.perfOpen;
  }

  isPerfPanelOpen(): boolean {
    return this.perfOpen;
  }

  togglePhotoMode(ctx: IWorldContext): boolean {
    this.photoMode = !this.photoMode;
    this.hudRootEl.classList.toggle('w10-photo-mode', this.photoMode);
    this.photoBadgeEl.classList.toggle('w10-open', this.photoMode);

    if (this.photoMode) {
      this.savedCamPos = {
        x: ctx.camera.position.x,
        y: ctx.camera.position.y,
        z: ctx.camera.position.z,
      };
      this.savedCamRot = {
        x: ctx.camera.rotation.x,
        y: ctx.camera.rotation.y,
        z: ctx.camera.rotation.z,
      };
    } else if (this.savedCamPos && this.savedCamRot) {
      ctx.camera.position.set(this.savedCamPos.x, this.savedCamPos.y, this.savedCamPos.z);
      ctx.camera.rotation.set(this.savedCamRot.x, this.savedCamRot.y, this.savedCamRot.z);
      this.savedCamPos = null;
      this.savedCamRot = null;
    }

    return this.photoMode;
  }

  isPhotoMode(): boolean {
    return this.photoMode;
  }

  getCurrentFps(): number {
    return this.currentFps;
  }

  update(ctx: IWorldContext, dt: number, audioLabel: string): void {
    this.frameAcc += dt;
    this.frameCount++;
    this.lastFrameMs = dt * 1000;

    if (this.photoMode) {
      this.updateFreeCam(ctx, dt);
    }

    if (this.frameAcc >= 0.5) {
      this.currentFps = Math.max(1, Math.round(this.frameCount / this.frameAcc));
      this.frameAcc = 0;
      this.frameCount = 0;

      const drawCalls = ctx.renderer?.info?.render?.calls ?? 0;
      const triangles = ctx.renderer?.info?.render?.triangles ?? 0;
      const entities = ctx.combatants.size;

      ctx.events.emit('debug:metrics', {
        fps: this.currentFps,
        drawCalls,
        triangles,
        entities,
      });

      this.fpsHistory.push(this.currentFps);
      while (this.fpsHistory.length > MAX_SPARK_SAMPLES) {
        this.fpsHistory.shift();
      }

      if (this.perfOpen) {
        this.renderMetrics(ctx, drawCalls, triangles, entities, audioLabel);
      }
    }
  }

  private renderMetrics(
    ctx: IWorldContext,
    drawCalls: number,
    triangles: number,
    entities: number,
    audioLabel: string,
  ): void {
    const colliders = ctx.collisions.getAll().length;
    const builds = ctx.services.building?.getAllPieces().length ?? 0;
    const pid = ctx.services.player?.getPlayerId();
    const player = pid ? ctx.combatants.get(pid) : undefined;
    const px = player ? player.position.x : ctx.camera.position.x;
    const py = player ? player.position.y : ctx.camera.position.y;
    const pz = player ? player.position.z : ctx.camera.position.z;
    const biome = sampleBiome(px, pz);

    this.metricsPre.textContent =
      `FPS: ${this.currentFps} (${this.lastFrameMs.toFixed(1)} ms)\n` +
      `DrawCalls: ${drawCalls} | Tris: ${triangles}\n` +
      `Combatants: ${entities} | Colliders: ${colliders}\n` +
      `Builds: ${builds} | Biome: ${biome}\n` +
      `Pos: (${px.toFixed(1)}, ${py.toFixed(1)}, ${pz.toFixed(1)})\n` +
      `Audio: ${audioLabel}`;

    this.sparklineEl.innerHTML = '';
    for (const sample of this.fpsHistory) {
      const bar = document.createElement('div');
      bar.className = 'w10-qa-bar';
      const pct = Math.max(8, Math.min(100, Math.round((sample / 75) * 100)));
      bar.style.height = `${pct}%`;
      bar.style.background = sample >= 50 ? '#4ade80' : sample >= 30 ? '#facc15' : '#ef4444';
      this.sparklineEl.appendChild(bar);
    }
  }

  private updateFreeCam(ctx: IWorldContext, dt: number): void {
    const speed = ctx.input.isDown('ShiftLeft') || ctx.input.isDown('ShiftRight') ? 45 : 18;
    const step = speed * dt;
    const yaw = ctx.camera.rotation.y;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    if (ctx.input.isDown('KeyW')) {
      ctx.camera.position.x += forwardX * step;
      ctx.camera.position.z += forwardZ * step;
    }
    if (ctx.input.isDown('KeyS')) {
      ctx.camera.position.x -= forwardX * step;
      ctx.camera.position.z -= forwardZ * step;
    }
    if (ctx.input.isDown('KeyD')) {
      ctx.camera.position.x += rightX * step;
      ctx.camera.position.z += rightZ * step;
    }
    if (ctx.input.isDown('KeyA')) {
      ctx.camera.position.x -= rightX * step;
      ctx.camera.position.z -= rightZ * step;
    }
    if (ctx.input.isDown('KeyE') || ctx.input.isDown('Space')) {
      ctx.camera.position.y += step;
    }
    if (ctx.input.isDown('KeyQ') || ctx.input.isDown('ControlLeft')) {
      ctx.camera.position.y -= step;
    }

    const delta = ctx.input.getMouseDelta();
    if (delta.x !== 0 || delta.y !== 0) {
      ctx.camera.rotation.y -= delta.x * 0.0025;
      ctx.camera.rotation.x = Math.max(
        -1.35,
        Math.min(1.35, ctx.camera.rotation.x - delta.y * 0.0025),
      );
    }
  }
}
