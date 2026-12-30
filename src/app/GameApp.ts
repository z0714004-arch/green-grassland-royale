import type { IGameModule, IWorldContext } from '@contracts/index';
import { createWorldContext } from '@core/index';
import { createAllGameModules } from './ModuleBootstrap';

export class GameApp {
  readonly ctx: IWorldContext;
  private readonly modules: IGameModule[];
  private rafId: number | null = null;
  private lastTimeMs = 0;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.ctx = createWorldContext(canvas, hudRoot);
    this.modules = createAllGameModules();

    for (const mod of this.modules) {
      mod.init(this.ctx);
    }
    this.ctx.events.emit('app:ready', {});

    window.addEventListener('resize', this.handleResize);
  }

  private readonly handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.ctx.camera.aspect = w / h;
    this.ctx.camera.updateProjectionMatrix();
    this.ctx.renderer.setSize(w, h);
  };

  start(): void {
    if (this.rafId !== null) return;
    this.lastTimeMs = performance.now();
    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
      this.lastTimeMs = nowMs;
      this.ctx.elapsedTime += dt;

      for (const mod of this.modules) {
        mod.update(this.ctx, dt);
      }

      this.ctx.renderer.render(this.ctx.scene, this.ctx.camera);
      this.ctx.input.endFrame();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    for (const mod of this.modules) {
      mod.dispose?.();
    }
    this.ctx.renderer.dispose();
  }
}
