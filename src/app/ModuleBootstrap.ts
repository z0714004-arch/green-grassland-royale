import type { IGameModule } from '@contracts/index';
import { createW01WorldTerrainModule } from '@modules/w01-world-terrain/index';
import { createW02GoatVillageModule } from '@modules/w02-goat-village/index';
import { createW03WolfCastleModule } from '@modules/w03-wolf-castle/index';
import { createW04CharactersModule } from '@modules/w04-characters/index';
import { createW05PlayerMobilityModule } from '@modules/w05-player-mobility/index';
import { createW06BuildingDestructionModule } from '@modules/w06-building-destruction/index';
import { createW07WeaponsCombatModule } from '@modules/w07-weapons-combat/index';
import { createW08AIBotsModule } from '@modules/w08-ai-bots/index';
import { createW09ModesRulesModule } from '@modules/w09-modes-rules/index';
import { createW10HudAudioQaModule } from '@modules/w10-hud-audio-qa/index';

/**
 * FROZEN MODULE BOOTSTRAP ORDER
 * Service providers initialize before consumers:
 * W01 Terrain -> W02/W03 World POIs -> W04 Characters -> W06 Building ->
 * W07 Weapons -> W05 Player -> W08 AI Bots -> W09 Modes -> W10 HUD/Audio/QA
 */
export function createAllGameModules(): IGameModule[] {
  return [
    createW01WorldTerrainModule(),
    createW02GoatVillageModule(),
    createW03WolfCastleModule(),
    createW04CharactersModule(),
    createW06BuildingDestructionModule(),
    createW07WeaponsCombatModule(),
    createW05PlayerMobilityModule(),
    createW08AIBotsModule(),
    createW09ModesRulesModule(),
    createW10HudAudioQaModule(),
  ];
}
