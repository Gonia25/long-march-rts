import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit} from "../../src/sim/pathing";
import {stepGates} from "../../src/sim/pathing/gates";
import {createSimWorld} from "../../src/sim/worldState";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
describe("dense native gate opening remains exact and bounded",()=>{
 it("matches the scalar actor proximity rule for 160 gates and 9600 active actors",()=>{
  const w=createSimWorld({registry,seed:901,playerCount:8,populationCap:1200});
  const session=attachCombatPathing(w,registry,{width:192,height:192,docs}),grid=session.grid,e=w.entities;
  w.players.age.fill(6);w.players.popCap.fill(1200);
  for(let i=0;i<9600;i++){
   // Most actors march far from the gate-heavy city block; add different
   // owners in the city so some gates should open and others stay closed.
   const x=i<9472?80+i%112:5+(i%16)*3;
   const y=i<9472?50+Math.floor(i/112):4+Math.floor((i-9472)/16)*4;
   spawnCatalogUnit(session,{contentId:"bastion_swordsman",owner:i%8,x:fx(x+.5),y:fx(y+.5)});
  }
  expect(e.count).toBe(9600);
  for(let i=0;i<160;i++)grid.addGate(i,i%8,3+(i%10)*5,3+Math.floor(i/10)*5,"3x1");
  grid.setGateAlliances(8,(a,b)=>a===b||Math.floor(a/2)===Math.floor(b/2));
  function reference(){
   return grid.gates.map(gate=>{
    for(let id=0;id<e.count;id++){
     if(e.alive[id]!==1||!grid.canPassGate(e.owner[id]!,gate.owner))continue;
     const tx=e.posX[id]!>>16,ty=e.posY[id]!>>16;
     if(gate.tiles.some(idx=>Math.max(Math.abs(idx%grid.width-tx),Math.abs(Math.floor(idx/grid.width)-ty))<=1))return true;
    }
    return false;
   });
  }
  const expected=reference(),original=grid.canPassGate.bind(grid);let count=0;
  grid.canPassGate=(owner,gateOwner)=>{count++;return original(owner,gateOwner);};
  const version=grid.costVersion,start=performance.now();stepGates(session);const ms=performance.now()-start;
  expect(grid.gates.map(g=>g.open)).toEqual(expected);expect(grid.costVersion).toBe(version);
  console.log("native dense gate scan",JSON.stringify({actors:e.count,gates:grid.gates.length,open:expected.filter(Boolean).length,checks:count,ms}));
  expect(count).toBeLessThan(1000);
  // Real diplomacy/occupancy changes must immediately close/open the same gates.
  grid.canPassGate=original;grid.setGateAlliances(8,(a,b)=>a===b);
  for(let i=9472;i<9600;i+=2)e.alive[i]=0;
  for(let i=9473;i<9600;i+=4)e.posX[i]=fx(75);
  const next=reference(),nextVersion=grid.costVersion;stepGates(session);
  expect(grid.gates.map(g=>g.open)).toEqual(next);expect(grid.costVersion).toBe(nextVersion);
 });
});
