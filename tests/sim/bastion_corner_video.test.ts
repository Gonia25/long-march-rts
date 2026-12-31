import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { SCALE } from "../../src/sim/math/fixed";
import { createDawnRuntime, restoreDawnGame, saveHistory, stepDawnRuntime } from "../../src/sim/simWorker";
import { enqueueCommand, serializeSimWorld, spawnBuilding, spawnEntity } from "../../src/sim/worldState";
import { markOccupiedRect } from "../../src/sim/world/tileMap";
import { parseFootprint } from "../../src/sim/world/dataAccess";
import { duelFingerprint } from "../../src/sim/serialization/duelTape";
import type {PlayerCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync(`data/${name}`,"utf8"))])) as DataBundleInput);
type Capture={age:number;center:number[];stagedActors:{s:number;owner:number;id:string;x:number;z:number;pop:number}[];stagedBuildings:{slot:number;id:string;owner:number;x:number;z:number}[];acceptedCommands:PlayerCommand[];startHash:string};
const capture=JSON.parse(readFileSync("tests/sim/fixtures/bastion_corner_video.json","utf8")) as Capture;
const fx=(x:number)=>Math.round(x*SCALE);
function fixture(){
 const rt=createDawnRuntime(registry,19,2,{lobby:{startAge:6,endAge:18,populationCap:200,mapTypeId:"great_plains",mapSizeId:"tiny",gameModeId:"deathmatch"},mapType:"great_plains",mapSize:"tiny"});
 const w=rt.world,m=w.match;
 for(const a of capture.stagedBuildings){
  const b=registry.buildingsById.get(a.id)!,fp=parseFootprint(b.footprint);
  const slot=spawnBuilding(w,{owner:a.owner,typeIndex:registry.buildings.findIndex(x=>x.id===a.id),tileX:a.x,tileY:a.z,hp:b.hp});
  expect(slot).toBe(a.slot);m.buildingComplete[slot]=1;w.buildings.buildProgress[slot]=SCALE;
  markOccupiedRect(rt.economy.map,a.x,a.z,fp.w,fp.h,1);
  if(rt.economy.map.occupied!==m.occupied)markOccupiedRect({width:rt.mapWidth,height:rt.mapHeight,tiles:m.tiles,elevation:m.elevation,occupied:m.occupied},a.x,a.z,fp.w,fp.h,1);
 }
 for(const a of capture.stagedActors){
  const def=registry.unitsById.get(a.id)!;
  const s=spawnEntity(w,{owner:a.owner,typeIndex:registry.units.findIndex(u=>u.id===a.id),kind:0,x:fx(a.x+.5),y:fx(a.z+.5),facing:fx(a.owner?0:Math.PI),hp:def.hp});
  expect(s).toBe(a.s);
 }
 const pop=[0,0];for(let i=0;i<w.entities.count;i++)if(w.entities.alive[i])pop[w.entities.owner[i]!]!+=registry.units[w.entities.typeIndex[i]!]?.pop??1;
 w.players.pop.set(pop);w.players.popCap[0]=w.players.popCap[1]=200;rt.session.grid.syncFromTileMap(rt.economy.map);rt.lastHp.set(w.entities.hp);
 for(const command of capture.acceptedCommands)expect(enqueueCommand(w,command).ok).toBe(true);
 expect(duelFingerprint(w)).toEqual(capture.startHash);
 return rt;
}
describe("Bastion video reproduction — forest corner",()=>{
 it("crosses the congested tree margin and joins combat, while cold restore keeps the same outcomes",()=>{
   const live=fixture(),w=live.world,id=54;
   expect(registry.units[w.entities.typeIndex[id]!]?.id).toBe("bastion_knight");
   let x=w.entities.posX[id]!,y=w.entities.posY[id]!,yaw=w.entities.facing[id]!;
   let spins=0,passed=-1,firstContact=-1,blocked=0;
   let resumed:ReturnType<typeof fixture>|undefined;
   for(let t=0;t<300;t++){
     stepDawnRuntime(live,"none");
     if(w.entities.alive[id]){
       const nx=w.entities.posX[id]!,ny=w.entities.posY[id]!,nf=w.entities.facing[id]!;
       const delta=(nf-yaw)/SCALE,angle=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)));
       if(angle>1.8&&Math.hypot(nx-x,ny-y)<.24*SCALE)spins++;
       if(!live.session.grid.isWalkable(nx>>16,ny>>16,1))blocked++;
       if(nx>14.5*SCALE&&passed<0)passed=w.tick;
       if(w.entities.cooldown[id]!>0&&firstContact<0)firstContact=w.tick;
       x=nx;y=ny;yaw=nf;
     }
     if(t===59){resumed=fixture();restoreDawnGame(resumed,serializeSimWorld(w),saveHistory(live));}
     else if(resumed){stepDawnRuntime(resumed,"none");if(t%20===19)expect(duelFingerprint(resumed.world)).toEqual(duelFingerprint(w));}
   }
   expect(blocked).toBe(0);expect(spins).toBeLessThan(8);expect(passed).toBeGreaterThan(0);expect(passed).toBeLessThan(160);expect(firstContact).toBeGreaterThan(0);expect(firstContact).toBeLessThan(160);
   expect(duelFingerprint(resumed!.world)).toEqual(duelFingerprint(w));
 });
});
