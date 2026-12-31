import {readFileSync} from "node:fs";
import {describe, expect, it} from "vitest";
import {emptyWorldView} from "../input/stubs";
import {pointInPolygon} from "../input/geometry";
import type {ScreenPoint} from "../input/types";
import {DataRegistry, DATA_FILE_NAMES, type DataBundleInput} from "../sim/data/registry";
import {createDawnRuntime} from "../sim/simWorker";
import {playerReport} from "../sim/world/playerLedger";
import {SIM_TICK_HZ} from "../sim/world/clock";
import {inControlZone, type HearthObjective} from "../sim/world/hearthObjectives";
import {availableMode, FIRST_WONDER_AGE, objectivePoint, objectiveReadout, victoryDescription, wonderRestriction} from "./objective";
import {drawControlZones,nearObjective} from "./objectiveMarkers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(file=>[
  file.slice(0,-5), JSON.parse(readFileSync("data/"+file,"utf8")) as unknown,
])) as unknown as DataBundleInput);

describe("Custom game objectives",()=>{
  it("only offers Wonder Victory when construction is possible in the selected ages",()=>{
    const first=Math.min(...registry.buildings.filter(b=>b.category==="wonder").map(b=>b.age));
    expect(first).toBe(FIRST_WONDER_AGE);
    for(let age=1;age<=18;age++) {
      expect(availableMode("wonder_race",age,false)).toBe("standard");
      expect(availableMode("wonder_race",age,true)).toBe(age>=first?"wonder_race":"standard");
      expect(availableMode("sovereign_hero",age,false)).toBe("sovereign_hero");
    }
    expect(wonderRestriction(1,true)).toContain(String(first));
    expect(wonderRestriction(first,false)).toContain("Enable Wonders");
    expect(wonderRestriction(first,true)).toBe("");
  });

  it("uses the current mode descriptions outside Hearth-only games and keeps normal play clear",()=>{
    for(const mode of registry.modes.game_modes){
      expect(victoryDescription(mode.id,18,mode.description)).toBe(mode.description);
      if(mode.id!=="wonder_race")expect(victoryDescription(mode.id,1,mode.description)).not.toContain("Singularity");
    }
    expect(objectiveReadout(emptyWorldView({endAge:1,gameModeId:"standard"}))).toBeUndefined();
    expect(objectiveReadout(emptyWorldView({endAge:18,gameModeId:"deathmatch"}))).toBeUndefined();
    expect(objectiveReadout(emptyWorldView({endAge:1,gameModeId:"deathmatch"}))?.heading).toBe("Deathmatch");
  });

  it("locates only the player's own living Sovereign and warns at low health",()=>{
    const hero={slot:3,x:7,y:8,typeId:"hero_a1",owner:0,idle:false,alive:true,hp:30,hpMax:100};
    const rival={...hero,slot:2,x:14,y:53,owner:1};
    const world=emptyWorldView({endAge:1,gameModeId:"sovereign_hero",entities:[rival,hero]});
    expect(objectivePoint(world,0)).toMatchObject({x:7,y:8});
    expect(objectiveReadout(world)).toMatchObject({side:"other",progress:.3});
    hero.alive=false;
    expect(objectivePoint(world,0)).toBeUndefined();
  });

  it("outlines exactly the tiles that vote, even after camera rotation",()=>{
    const target={kind:"hill",x:36,y:51} as const;
    const objective:HearthObjective={mode:"king_of_the_hill",targets:[target],radius:4,
      neededTicks:9600,progressTicks:0,required:1};
    for(const angle of [0,Math.PI/4,Math.PI,4.37]){
      const project=(x:number,y:number)=>({
        x:351+(x*Math.cos(angle)-y*Math.sin(angle))*14,
        y:-74+(x*Math.sin(angle)+y*Math.cos(angle))*8,
      });
      const outline:ScreenPoint[]=[];
      let drawn=false;
      const brush={
        save(){},restore(){},beginPath(){},closePath(){},stroke(){},moveTo(){},fillText(){},
        fill(){drawn=true;},
        lineTo(x:number,y:number){if(!drawn)outline.push({x,y});},
      };
      drawControlZones(brush as unknown as CanvasRenderingContext2D,objective,0,{project});
      for(let y=target.y-6;y<=target.y+6;y++){
        for(let x=target.x-6;x<=target.x+6;x++){
          expect(pointInPolygon(project(x+.5,y+.5),outline)).toBe(inControlZone(target,x,y,objective.radius));
        }
      }
    }
  });

  it.each([
    ["king_of_the_hill","inland_sea"],
    ["territory_river","river_valley"],
  ] as const)("tracks the %s clock and public markers from a live player report",(gameModeId,mapType)=>{
    const runtime=createDawnRuntime(registry,1,2,{
      mapType,mapSize:"tiny",lobby:{mapTypeId:mapType,mapSizeId:"tiny",seed:1,startAge:1,endAge:1,gameModeId},
    });
    const report=playerReport(runtime.economy);
    const world=emptyWorldView({report,gameModeId,endAge:1,mapWidth:runtime.mapWidth,mapHeight:runtime.mapHeight});
    const obj=report.objective!;
    expect(obj.mode).toBe(gameModeId);
    expect(obj.neededTicks).toBe(8*60*SIM_TICK_HZ);
    expect(obj.targets.length).toBeGreaterThan(0);
    if(gameModeId==="territory_river") {
      expect(obj.required).toBe(Math.floor(.6*obj.targets.length)+1);
      expect(objectiveReadout(world)?.heading).toContain("need "+obj.required+" of "+obj.targets.length);
    }
    for(const [index,t] of obj.targets.entries()){
      const point={x:t.x+.5,y:t.y+.5};
      expect(objectivePoint(world,index)).toEqual(point);
      expect(objectivePoint(world,index+obj.targets.length)).toEqual(point);
      world.viewport=[point];
      expect(nearObjective(world,obj)).toBe(true);
    }
    world.viewport=[{x:-90,y:-70}];
    expect(nearObjective(world,obj)).toBe(false);
    obj.leader=0;
    obj.progressTicks=obj.neededTicks/2;
    expect(objectiveReadout(world)).toMatchObject({side:"own",line:"You win in 4:00",progress:.5});
    obj.leader=1;
    obj.progressTicks=obj.neededTicks-1;
    expect(objectiveReadout(world)).toMatchObject({side:"other",line:"Player 2 wins in 0:01"});
    delete obj.leader;
    obj.progressTicks=0;
    expect(objectiveReadout(world)?.line).toContain("hold 8:00");
    expect(objectiveReadout(world)?.side).toBe("neutral");
    world.endAge=18;
    expect(objectiveReadout(world)).toBeUndefined();
    expect(objectivePoint(world,0)).toBeUndefined();
  });
});
