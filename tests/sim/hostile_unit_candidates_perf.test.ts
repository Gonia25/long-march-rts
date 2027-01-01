import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {createSimWorld,spawnEntity,EntityFlag} from "../../src/sim/worldState";
import {attachCombatPathing,ORDER_ATTACK_MOVE,ORDER_HOLD} from "../../src/sim/pathing/session";
import {indexUnits} from "../../src/sim/pathing/avoidance";
import {nearestEnemyInAggro} from "../../src/sim/systems/attackMove";
import {HostileUnitCandidates} from "../../src/sim/systems/hostileUnitCandidates";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {arePlayersHostile,bindLobbyMatch,setPlayerStance} from "../../src/sim/serialization/matchRules";
import {SCALE} from "../../src/sim/math/fixed";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync(`data/${name}`,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function fixture(){const world=createSimWorld({seed:321,playerCount:8,populationCap:1200,registry});const session=attachCombatPathing(world,registry,{width:96,height:96,docs});
 const config=defaultSkirmishLobbyConfig(registry,321);config.lockTeams=false;config.diplomacy=true;
 for(const row of config.slots){row.occupied=true;row.kind="human";row.team=row.slot%2;row.stance=row.slot===2?"Neutral":row.slot%3===0?"Ally":"Enemy";}
 bindLobbyMatch(world,config);
 for(let p=0;p<8;p++){world.players.age[p]=6;session.fog[p]!.fill(2);session.detectors[p]!.fill(1);}
 const club=registry.units.findIndex(u=>u.id==="clubman"),civil=registry.units.findIndex(u=>u.id==="civilian");
 for(let i=0;i<720;i++){const grouped=i<360,owner=i%8,x=grouped?12+(owner&3)*17+(i%11)*.4:i*17%96+.5,y=grouped?12+(owner>>2)*55+(i%17)*.45:i*29%96+.5;
  const slot=spawnEntity(world,{owner,typeIndex:i%7?club:civil,kind:0,x:Math.round(x*SCALE),y:Math.round(y*SCALE),facing:0,hp:100});
  const e=world.entities;e.orderType[slot]=i%4?ORDER_HOLD:ORDER_ATTACK_MOVE;e.orderX[slot]=e.posX[slot]!+3*SCALE;e.orderY[slot]=e.posY[slot]!+2*SCALE;session.corridorX[slot]=e.posX[slot]!;session.corridorY[slot]=e.posY[slot]!;
  if(i%19===0)e.alive[slot]=0;else if(i%11===0)e.stateFlags[slot]!|=EntityFlag.Stealthed;
 }
 return {world,session};}
describe("exact hostile actor acquisition broad phase",()=>{
 it("retains the old filtered tile/slot order and nearest target across groups, diplomacy, visibility, radii, claim scores and direct rebuilds",()=>{
  const {world,session}=fixture(),e=world.entities;const claims=new Uint16Array(e.count);for(let i=0;i<e.count;i++)claims[i]=i%5;
  const compare=(start:number,step:number)=>{const original=indexUnits(world)!,index=HostileUnitCandidates.create(world)!;expect(index).toBeDefined();
   for(let i=start;i<e.count;i+=step){if(e.alive[i]!==1)continue;const x=e.posX[i]!,y=e.posY[i]!,p=e.owner[i]!;
    for(const r of [0,.5,1,3,7,18]){const radius=r*SCALE,n=original.collect(x,y,radius),expected=Array.from(original.candidates.subarray(0,n)).filter(id=>e.alive[id]===1&&arePlayersHostile(world,p,e.owner[id]!));
      const count=index.collect(x,y,radius,p);expect(Array.from(index.candidates.subarray(0,count))).toEqual(expected);
      expect(nearestEnemyInAggro(session,i,radius,index,claims)).toBe(nearestEnemyInAggro(session,i,radius,original,claims));
    }
   }
  };
  compare(0,3);
  session.fog[0]!.fill(0);session.fog[1]!.fill(0);session.detectors[1]!.fill(0);
  expect(setPlayerStance(world,2,"Enemy")).toBe(true);expect(setPlayerStance(world,1,"Neutral")).toBe(true);
  e.posX[1]=7*SCALE;e.posY[1]=8*SCALE;e.owner[1]=7;e.alive[3]=0;compare(1,5);
  e.posX[1]=-SCALE;expect(HostileUnitCandidates.create(world)).toBeUndefined();
  e.posX[1]=7*SCALE;e.owner[1]=255;expect(HostileUnitCandidates.create(world)).toBeUndefined();
 });
});
