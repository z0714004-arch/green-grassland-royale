import type { IGameModule, IWorldContext } from '@contracts/index';
import { ModeDirector, type ModeDirectorOptions } from './modeDirector';

export * from './airshipBus';
export * from './stormSystem';
export * from './supplyDrops';
export * from './tdmControl';
export * from './sandboxDirector';
export * from './netProtocol';
export * from './modeDirector';

/**
 * WINDOW 09 — Game Modes (BR Airship/Storm/Supply Drops, TDM Beacons, Creative Sandbox) & Net Protocol
 * Exclusive write zone: src/modules/w09-modes-rules/**
 */
export function createW09ModesRulesModule(
  options: ModeDirectorOptions = {},
): IGameModule {
  const director = new ModeDirector(options);

  return {
    windowId: 'w09',
    name: 'Game Modes & Rules',
    init(ctx: IWorldContext) {
      director.init(ctx, options.autoStartSandbox ?? true);
    },
    update(ctx: IWorldContext, dt: number) {
      director.update(ctx, dt);
    },
    dispose() {
      director.dispose();
    },
  };
}
