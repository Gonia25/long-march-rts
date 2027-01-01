import {describe,expect,it} from "vitest";
import {createSimWorld,spawnEntity,spawnBuilding,spawnResourceSite} from "../../src/sim/worldState";
import {NavalOrder} from "../../src/sim/world/navalOrders";

const unit={owner:0,typeIndex:0,kind:0,x:0,y:0,facing:0,hp:100};
const first=(alive:Uint8Array,capacity:number,orders?:Uint8Array)=>{
  for(let i=0;i<capacity;i++)if(alive[i]===0&&orders?.[i]!==NavalOrder.Embarked)return i;
  return -1;
};
describe("exact native first-free slot scan",()=>{
  it("preserves all 9600 first-free IDs, arbitrary direct writes and even long embarked-only runs",()=>{
    const world=createSimWorld({seed:11,playerCount:8,populationCap:1200});
    const e=world.entities;
    for(let i=0;i<e.capacity;i++)expect(spawnEntity(world,unit)).toBe(i);
    expect(spawnEntity(world,unit)).toBe(-1);
    // Direct SoA writes represent death, embark, land and restore. The
    // allocator must see them immediately, not trust cached free indices.
    for(let i=0;i<e.capacity;i+=7){e.alive[i]=0;e.orderType[i]=i%2===0?NavalOrder.Embarked:0;}
    for(let i=0;i<300;i++){
      const expected=first(e.alive,e.capacity,e.orderType);
      expect(spawnEntity(world,unit)).toBe(expected);
    }
    e.alive.fill(0);e.orderType.fill(NavalOrder.Embarked);
    expect(spawnEntity(world,unit)).toBe(-1);
    e.alive[0]=2; e.orderType[e.capacity-1]=0;
    expect(spawnEntity(world,unit)).toBe(e.capacity-1);
    e.orderType[117]=0;
    expect(spawnEntity(world,unit)).toBe(117);
  });
  it("preserves first reusable slots of resource and structure pools",()=>{
    const world=createSimWorld({seed:13,playerCount:2});
    const building={owner:0,typeIndex:0,tileX:0,tileY:0,hp:100};
    const site={resourceIndex:0,tileX:0,tileY:0,remaining:100};
    for(let i=0;i<world.buildings.capacity;i++)expect(spawnBuilding(world,building)).toBe(i);
    for(let i=0;i<world.resourceSites.capacity;i++)expect(spawnResourceSite(world,site)).toBe(i);
    expect(spawnBuilding(world,building)).toBe(-1);
    expect(spawnResourceSite(world,site)).toBe(-1);
    for(let i=0;i<world.buildings.count;i+=113)world.buildings.alive[i]=0;
    for(let i=0;i<world.resourceSites.count;i+=127)world.resourceSites.alive[i]=0;
    for(let i=0;i<60;i++){
      const b=first(world.buildings.alive,world.buildings.capacity);
      const s=first(world.resourceSites.alive,world.resourceSites.capacity);
      expect(spawnBuilding(world,building)).toBe(b);
      expect(spawnResourceSite(world,site)).toBe(s);
    }
  });
});
