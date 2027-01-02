import {describe,expect,it} from "vitest";
import {buildFlowField,marchStep} from "../../src/sim/pathing/flowField";
import {NavGrid} from "../../src/sim/pathing/navgrid";

function maze(width=128,height=128){
 const grid=new NavGrid(width,height);
 // Alternating gaps produce substantial routes rather than empty-map
 // direct movement, but all open cells remain connected.
 for(let x=12;x<width-10;x+=12){
  const gap=x%24===0?4:height-10;
  grid.blockRect(x,0,1,gap);
  grid.blockRect(x,gap+6,1,height-gap-6);
 }
 return grid;
}
describe("shared exact march calculations across equivalent player routes",()=>{
 it("uses one native traversability graph for all eight players on a gate-free map",()=>{
  const counts:number[]=[],times:number[]=[];
  for(let trial=0;trial<3;trial++){
   const grid=maze(),expected:number[]=[],origins=Array.from({length:48},(_,i)=>grid.index(2+i%4,2+i*2)),
     goal=grid.index(grid.width-2,grid.height-2);
   const field=buildFlowField(grid,grid.width-2,grid.height-2,0);
   for(const from of origins)expected.push(from+field.flowX[from]!+grid.width*field.flowY[from]!);
   const original=grid.isWalkable.bind(grid);let count=0;
   grid.isWalkable=(x,y,owner)=>{count++;return original(x,y,owner);};
   const start=performance.now();
   for(let owner=0;owner<8;owner++)expect(origins.map(from=>marchStep(grid,owner,from,goal))).toEqual(expected);
   times.push(performance.now()-start);counts.push(count);
  }
  console.log("native eight-seat march trace",JSON.stringify({counts,times}));
  expect(counts).toEqual(Array(3).fill(128*128));
 });
 it("builds exactly one graph per actual gate-access class, then reunifies when diplomacy makes passage equal",()=>{
  const grid=new NavGrid(64,64);grid.blockRect(31,0,1,64);grid.addGate(9,0,31,32,"1x1");
  grid.setGateAlliances(8,(a,b)=>a===b||(a<4&&b<4)||(a>=4&&b>=4));
  const from=grid.index(4,4),goal=grid.index(59,59);
  const old=grid.isWalkable.bind(grid);let count=0;grid.isWalkable=(x,y,p)=>{count++;return old(x,y,p);};
  const hops=Array.from({length:8},(_,p)=>marchStep(grid,p,from,goal));
  expect(hops.slice(0,4).every(x=>x!==from&&x===hops[0])).toBe(true);
  expect(hops.slice(4).every(x=>x===from)).toBe(true);
  expect(count).toBe(2*64*64);
  grid.setGateAlliances(8,()=>true);count=0;
  const next=Array.from({length:8},(_,p)=>marchStep(grid,p,from,goal));
  expect(next.every(x=>x===hops[0])).toBe(true);expect(count).toBe(64*64);
 });
 it("only shares identical gate permissions, and changes ownership/alliance/blocked edges exactly",()=>{
  const grid=new NavGrid(34,28);grid.blockRect(16,0,1,28);grid.addGate(1,0,16,8,"1x1");grid.addGate(2,2,16,20,"1x1");
  const goal=grid.index(28,14),origins=[grid.index(2,2),grid.index(8,8),grid.index(14,20),grid.index(28,5)];
  function compare(){
   for(let owner=0;owner<8;owner++){
    const f=buildFlowField(grid,28,14,owner);
    for(const from of origins)expect(marchStep(grid,owner,from,goal)).toBe(from+f.flowX[from]!+grid.width*f.flowY[from]!);
   }
  }
  grid.setGateAlliances(8,(a,b)=>a===b||(a<2&&b<2)||(a>=2&&a<4&&b>=2&&b<4));compare();
  grid.setGateAlliances(8,(a,b)=>a===b||(a===0&&b===2)||(a===2&&b===0));compare();
  grid.blockRect(15,8,1,1);compare();
  grid.addGate(3,3,16,12,"1x1");compare();
  // Direct table edits followed by the normal graph-version change are
  // supported even when not reflected in gate-record membership.
  grid.walk[grid.index(12,2)]=2;grid.gateOwner[grid.index(12,2)]=7;grid.costVersion++;compare();
 });
});
