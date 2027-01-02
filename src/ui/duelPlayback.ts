import type { DataRegistry } from "../sim/data/registry";
import { createDawnRuntime } from "../sim/simWorker";
import type { DuelTape } from "../sim/serialization/duelTape";
import type { ReplayHeader } from "../sim/serialization/replay";
import { markHistoricalRiverViewer } from "../sim/pathing/historicalRiverReplay";
import { isPackagedRiverRecording } from "./riverBattle";

/** Each cold start or seek recreates an isolated replay world. Only the exact
 * immutable packaged tape uses its author-era contact/formation behavior;
 * neither an ordinary duel nor a live continuation inherits this profile. */
export function createDuelPlaybackRuntime(registry:DataRegistry,tape:DuelTape,header:ReplayHeader){
  const lobby=header.lobby;
  if(!lobby)throw Error("Missing match details");
  const runtime=createDawnRuntime(registry,header.seed,2,{lobby,
    mapLayoutVersion:header.mapLayoutVersion??lobby.mapLayoutVersion??1,
    mapType:header.mapTypeId,mapSize:header.mapSizeId,popCap:header.popCap});
  if(isPackagedRiverRecording(tape))markHistoricalRiverViewer(runtime.world);
  return runtime;
}
