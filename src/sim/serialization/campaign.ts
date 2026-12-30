/**
 * Tutorial, story, diplomacy, and scenario-editor catalogs from /data/*.json.
 */

import type { DataRegistry } from "../data/registry";
import type { CampaignDef } from "../data/schema";
import { parseLobbySettings } from "./lobbySettings";

export interface CampaignCatalog {
  tutorialTitle: string;
  tutorialMissions: CampaignDef["tutorial_campaign"]["missions"];
  storyTitle: string;
  storySetting: string;
  storyMissions: CampaignDef["story_campaign"]["missions"];
  scenarioEditor: CampaignDef["scenario_editor"];
}

export function loadCampaignCatalog(registry: DataRegistry): CampaignCatalog {
  return {
    tutorialTitle: registry.campaign.tutorial_campaign.title,
    tutorialMissions: registry.campaign.tutorial_campaign.missions,
    storyTitle: registry.campaign.story_campaign.title,
    storySetting: registry.campaign.story_campaign.setting,
    storyMissions: registry.campaign.story_campaign.missions,
    scenarioEditor: registry.campaign.scenario_editor,
  };
}

export function diplomacyCatalog(registry: DataRegistry) {
  const lobby = parseLobbySettings(registry);
  return {
    stances: lobby.diplomacyStances,
    lockTeamsToggle: lobby.lockTeamsToggle,
    sharedVisionWithAllies: lobby.sharedVisionWithAllies,
    tributeAllResources: lobby.tributeAllResources,
    tributeDefaultTaxPct: lobby.tributeDefaultTaxPct,
    modes: registry.modes.game_modes.map((mode) => ({
      id: mode.id,
      name: mode.name,
      description: mode.description,
    })),
  };
}
