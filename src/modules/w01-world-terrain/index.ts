import {
  sampleTerrainHeight,
  type IGameModule,
  type ITerrainService,
  type IWorldContext,
} from '@contracts/index';
import { buildFoliageSystem, type FoliageSystemHandle } from './foliageSystem';
import {
  buildRoadsAndBridges,
  type RoadsAndBridgesHandle,
} from './roadsAndBridges';
import {
  buildSkyAtmosphere,
  type SkyAtmosphereHandle,
} from './skyAtmosphere';
import {
  buildStylizedTerrain,
  type TerrainSystemHandle,
} from './terrainMesh';
import { buildWaterSystem, type WaterSystemHandle } from './waterSystem';
import {
  buildWorldConnectors,
  type WorldConnectorsHandle,
} from './worldConnectors';

export interface W01Diagnostics {
  readonly terrain: TerrainSystemHandle | null;
  readonly roadsAndBridges: RoadsAndBridgesHandle | null;
  readonly water: WaterSystemHandle | null;
  readonly foliage: FoliageSystemHandle | null;
  readonly sky: SkyAtmosphereHandle | null;
  readonly connectors: WorldConnectorsHandle | null;
}

export interface W01WorldTerrainModule extends IGameModule {
  getDiagnostics(): W01Diagnostics;
}

/**
 * WINDOW 01 — World Terrain, River, Biome Props & Day/Night Atmosphere
 * Exclusive write zone: src/modules/w01-world-terrain/**
 */
export function createW01WorldTerrainModule(): W01WorldTerrainModule {
  let terrain: TerrainSystemHandle | null = null;
  let roadsAndBridges: RoadsAndBridgesHandle | null = null;
  let water: WaterSystemHandle | null = null;
  let foliage: FoliageSystemHandle | null = null;
  let sky: SkyAtmosphereHandle | null = null;
  let connectors: WorldConnectorsHandle | null = null;
  let offSandboxCmd: (() => void) | null = null;
  let elapsed = 0;

  return {
    windowId: 'w01',
    name: 'World Terrain & Atmosphere',
    init(ctx: IWorldContext) {
      elapsed = ctx.elapsedTime;

      // M1: High-resolution 224x224 seamless multi-biome terrain + road blending
      terrain = buildStylizedTerrain(ctx);

      // M2: Qingqing River, wading stones, cliff waterfall & 3 tactical bridges
      water = buildWaterSystem(ctx);
      roadsAndBridges = buildRoadsAndBridges(ctx);

      // M3: Instanced stylized cartoon trees, boulders, grass, flowers, fences & signposts
      foliage = buildFoliageSystem(ctx);

      // M4: Stylized gradient sky dome, drifting 3D clouds & dynamic day/night lighting
      sky = buildSkyAtmosphere(ctx);

      // M5: Scenic ziplines, bouncy grassland mushrooms & ambient pollen/embers
      connectors = buildWorldConnectors(ctx);

      // Register ITerrainService
      const service: ITerrainService = {
        getHeight(x: number, z: number) {
          return sampleTerrainHeight(x, z);
        },
        setTimeOfDay(hours: number) {
          const normalized = ((hours % 24) + 24) % 24;
          ctx.sandboxSettings.timeOfDayHours = normalized;
          sky?.setTimeOfDay(normalized);
        },
      };
      ctx.services.terrain = service;

      // React cleanly to Sandbox time-of-day commands
      offSandboxCmd = ctx.events.on('sandbox:command', (cmd) => {
        if (
          cmd.type === 'update_settings' &&
          typeof cmd.patch.timeOfDayHours === 'number'
        ) {
          service.setTimeOfDay(cmd.patch.timeOfDayHours);
        }
      });
    },
    update(ctx: IWorldContext, dt: number) {
      const safeDt = Math.min(0.1, Math.max(0, dt));
      elapsed = ctx.elapsedTime > 0 ? ctx.elapsedTime : elapsed + safeDt;

      water?.update(elapsed, safeDt);
      roadsAndBridges?.update(elapsed);
      foliage?.update(ctx, elapsed, safeDt);
      sky?.update(ctx, elapsed, safeDt);
      connectors?.update(elapsed, safeDt);
    },
    dispose() {
      offSandboxCmd?.();
      offSandboxCmd = null;
      connectors?.dispose();
      connectors = null;
      sky?.dispose();
      sky = null;
      foliage?.dispose();
      foliage = null;
      roadsAndBridges?.dispose();
      roadsAndBridges = null;
      water?.dispose();
      water = null;
      terrain?.dispose();
      terrain = null;
    },
    getDiagnostics(): W01Diagnostics {
      return {
        terrain,
        roadsAndBridges,
        water,
        foliage,
        sky,
        connectors,
      };
    },
  };
}

export * from './geometryUtils';
export * from './terrainMesh';
export * from './roadsAndBridges';
export * from './waterSystem';
export * from './foliageSystem';
export * from './skyAtmosphere';
export * from './worldConnectors';
