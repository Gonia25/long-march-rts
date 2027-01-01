import type { InputWorldView, WorldPoint } from "../input/types";
import { SIM_TICK_HZ } from "../sim/world/clock";
import type { HearthObjective } from "../sim/world/hearthObjectives";

// Grand Aqueduct. The lobby tests also check this against buildings.json.
export const FIRST_WONDER_AGE = 5;

export function wonderRestriction(endAge: number, wonders: boolean): string {
  if (endAge < FIRST_WONDER_AGE) return "Wonder Victory needs an end age of "+FIRST_WONDER_AGE+" or later.";
  if (!wonders) return "Enable Wonders to unlock Wonder Victory.";
  return "";
}

export function availableMode(mode: string, endAge: number, wonders: boolean): string {
  return mode === "wonder_race" && wonderRestriction(endAge,wonders) ? "standard" : mode;
}

export function victoryDescription(mode: string, endAge: number, fallback: string): string {
  if (endAge !== 1) return fallback;
  switch (mode) {
    case "standard":
      return "Defeat all rival units and leave no occupied buildings or viable training camps. Empty walls and farms cannot keep a village alive.";
    case "deathmatch":
      return "Start with a large stockpile. Train an army immediately and destroy every rival unit and building.";
    case "sovereign_hero":
      return "Defend your only Sovereign and defeat rival Sovereigns. Losing yours ends your reign, even if your village survives.";
    case "king_of_the_hill":
      return "Hold the central hill for 8 uninterrupted minutes. Keep more units in the marked zone than any rival. Workers count. A tie resets the clock.";
    case "territory_river":
      return "Hold over 60% of the marked water and gold hubs for 8 uninterrupted minutes. Win a hub by outnumbering rivals inside its zone. Each unit and finished Supply Outpost counts once. Ties are neutral.";
    default:
      return fallback;
  }
}

export function controlObjective(world: InputWorldView): HearthObjective | undefined {
  if(world.endAge===1)return world.report?.objective;
  const later=world.report?.laterObjective;
  return later?.mode==="king_of_the_hill"?later.control:undefined;
}

export interface ObjectiveReadout {
  heading: string;
  line: string;
  hint: string;
  progress: number;
  side: "own" | "other" | "neutral";
}

const ownSovereign = (world: InputWorldView) =>
  world.entities.find(e=>e.owner===world.playerId && e.alive && /^hero_a\d+$/.test(e.typeId));

/** Navigation uses only public markers or your own hero. It never issues
 * orders, changes selection or locates a rival under fog. */
export function objectivePoint(world: InputWorldView, index: number): WorldPoint | undefined {
  if (world.gameModeId === "sovereign_hero") return ownSovereign(world);
  const targets = controlObjective(world)?.targets;
  if (!targets?.length) return;
  const point = targets[index % targets.length]!;
  return {x:point.x+.5,y:point.y+.5};
}

function remaining(ticks:number):string {
  const seconds=Math.max(0,Math.ceil(ticks/SIM_TICK_HZ));
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}

export function objectiveReadout(world: InputWorldView): ObjectiveReadout | undefined {
  const mode=world.gameModeId;
  if (mode==="sovereign_hero") {
    const hero=ownSovereign(world);
    if (!hero) return;
    const health=hero.hp/Math.max(1,hero.hpMax);
    return {
      heading:"Sovereign  ·  "+hero.hp+" / "+hero.hpMax+" HP",
      line:health<=.35?"In danger · tap to find your hero":"Protect your hero · tap to locate",
      hint:"Tap to find your Sovereign. Losing your hero means defeat.",
      progress:health,side:health<=.35?"other":"own",
    };
  }
  if (mode==="deathmatch"&&world.endAge===1) {
    return {
      heading:"Deathmatch",line:"Destroy all rival units and buildings.",
      hint:"",progress:0,side:"neutral",
    };
  }
  const later=world.report?.laterObjective;
  if(world.endAge!==1&&later?.mode==="territory_river"){
    const {held,total,required,leader,progressTicks,neededTicks}=later;
    const time=remaining(neededTicks-progressTicks);
    const side=leader===undefined?"neutral":leader===world.playerId?"own":"other";
    return {
      heading:"River  ·  "+held+" held  ·  need "+required+" of "+total,
      line:leader===undefined?"Hold "+time:leader===world.playerId?"You win in "+time:"Player "+(leader+1)+" wins in "+time,
      hint:"Completed structures claim nearby Water and Gold hubs. The closest structure wins; tied rivals are neutral. Hold over 60% for 8 uninterrupted minutes.",
      side,progress:progressTicks/Math.max(1,neededTicks),
    };
  }
  const objective=controlObjective(world);
  if (!objective) return;
  const {leader,progressTicks,neededTicks,targets,required}=objective;
  const side=leader===undefined?"neutral":leader===world.playerId?"own":"other";
  const river=objective.mode==="territory_river";
  const owned=targets.reduce((count,t)=>count+Number(t.owner===world.playerId),0);
  const heading=river ? "River  ·  "+owned+" held  ·  need "+required+" of "+targets.length : "King of the Hill";
  const time=remaining(neededTicks-progressTicks);
  const line=leader===undefined
    ? (river?"Tap to cycle hubs":"Tap to locate")+"  ·  hold "+time
    : (leader===world.playerId?"You win":"Player "+(leader+1)+" wins")+" in "+time;
  return {
    heading,line,side,progress:progressTicks/Math.max(1,neededTicks),
    hint:river?"Tap to visit each marked hub. Units and finished Supply Outposts count. Ties are neutral.":
      "Tap to visit the hill. Keep more units in the marked zone than any rival. A tie resets the clock.",
  };
}
