import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {createSimWorld,spawnEntity,spawnBuilding} from "../../src/sim/worldState";
import {attachCombatPathing,ORDER_HOLD} from "../../src/sim/pathing/session";
import {nearestEnemyBuilding} from "../../src/sim/systems/attackMove";
import {BuildingCandidates} from "../../src/sim/systems/buildingCandidates";
import {SCALE} from "../../src/sim/math/fixed";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync(`data/${name}`,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function fixture(n=256,b=400){const world=createSimWorld({seed:321,playerCount:8,populationCap:1200,registry});const session=attachCombatPathing(world,registry,{width:96,height:96,docs});
 for(let p=0;p<8;p++){world.players.age[p]=6;session.fog[p]!.fill(2);}
 const club=registry.units.findIndex(u=>u.id==="clubman");
 for(let i=0;i<n;i++){const slot=spawnEntity(world,{owner:i%3===0?0:1,typeIndex:club,kind:0,x:Math.round((i*17%96+.5)*SCALE),y:Math.round((i*29%96+.5)*SCALE),facing:0,hp:100});world.entities.orderType[slot]=ORDER_HOLD;}
 for(let i=0;i<b;i++){const typeIndex=i%registry.buildings.length;const slot=spawnBuilding(world,{owner:1+(i%7),typeIndex,tileX:i*11%90,tileY:i*19%90,hp:500});if(i%17===0)world.buildings.alive[slot]=0;}
 return {world,session};}
describe("exact nearby building broad phase",()=>{
 it("preserves original nearest target, footprint boundary and ties across varied actors, radii, owners, dead slots and visibility",()=>{
   const {world,session}=fixture(),index=BuildingCandidates.create(session);expect(index).toBeDefined();
   for(let i=0;i<world.entities.count;i++)for(const r of [0,1,3,7,18]){
      const radius=r*SCALE,scalar=nearestEnemyBuilding(session,i,radius),candidate=nearestEnemyBuilding(session,i,radius,index);
      expect(candidate,`slot ${i} radius ${r}`).toBe(scalar);
      const candidates=index!.collect(world.entities.posX[i]!,world.entities.posY[i]!,radius)!;
      expect([...candidates]).toEqual([...candidates].sort((a,b)=>a-b));
   }
   session.fog[0]!.fill(0);session.fog[1]!.fill(0);
   for(let i=0;i<world.entities.count;i+=3)expect(nearestEnemyBuilding(session,i,7*SCALE,index)).toBe(nearestEnemyBuilding(session,i,7*SCALE));
   // The index is ephemeral: direct occupancy/ownership/death changes
   // must become visible on the next combat pass even at the same tick.
   world.buildings.tileX[1]=12;world.buildings.tileY[1]=17;world.buildings.alive[5]=0;world.buildings.owner[7]=0;
   const refreshed=BuildingCandidates.create(session);expect(refreshed).toBe(index);
   for(let i=0;i<world.entities.count;i+=3)expect(nearestEnemyBuilding(session,i,7*SCALE,refreshed)).toBe(nearestEnemyBuilding(session,i,7*SCALE));
   world.buildings.tileX[1]=-1;expect(BuildingCandidates.create(session)).toBeUndefined();
 });
});
