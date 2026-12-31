import type { IInputManager } from '@contracts/index';

export class InputManager implements IInputManager {
  private readonly downKeys = new Set<string>();
  private readonly pressedKeys = new Set<string>();
  private readonly downButtons = new Set<number>();
  private readonly pressedButtons = new Set<number>();
  private mouseDX = 0;
  private mouseDY = 0;
  private wheelDelta = 0;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (!this.downKeys.has(e.code)) {
        this.pressedKeys.add(e.code);
      }
      this.downKeys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.downKeys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.downKeys.clear();
      this.downButtons.clear();
    });

    window.addEventListener('mousedown', (e) => {
      if (!this.downButtons.has(e.button)) {
        this.pressedButtons.add(e.button);
      }
      this.downButtons.add(e.button);
    });

    window.addEventListener('mouseup', (e) => {
      this.downButtons.delete(e.button);
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isPointerLocked()) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        this.wheelDelta += e.deltaY;
      },
      { passive: true },
    );

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  isDown(code: string): boolean {
    return this.downKeys.has(code);
  }

  wasPressed(code: string): boolean {
    return this.pressedKeys.has(code);
  }

  isMouseDown(button: number): boolean {
    return this.downButtons.has(button);
  }

  wasMousePressed(button: number): boolean {
    return this.pressedButtons.has(button);
  }

  getMouseDelta(): { x: number; y: number } {
    return { x: this.mouseDX, y: this.mouseDY };
  }

  getWheelDelta(): number {
    return this.wheelDelta;
  }

  isPointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestPointerLock(): void {
    if (this.canvas.requestPointerLock) {
      try {
        const maybePromise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (maybePromise && typeof maybePromise.catch === 'function') {
          void maybePromise.catch(() => {
            // Ignore browser pointer lock rejection (e.g. embedded frame or missing gesture)
          });
        }
      } catch {
        // Ignore synchronous browser pointer lock rejection
      }
    }
  }

  endFrame(): void {
    this.pressedKeys.clear();
    this.pressedButtons.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelDelta = 0;
  }
}
