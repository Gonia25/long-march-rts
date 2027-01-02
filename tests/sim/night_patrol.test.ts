import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx,SCALE} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit} from "../../src/sim/pathing";
import {ORDER_PATROL,ORDER_MOVE,ORDER_HOLD,ORDER_NONE,STANCE_DEFENSIVE} from "../../src/sim/pathing/session";
import {createSimWorld,enqueueCommand,serializeSimWorld,deserializeSimWorld,computeSimStateHash64} from "../../src/sim/worldState";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {bindLobbyMatch,getLobbyMatch} from "../../src/sim/serialization/matchRules";
import {wrapEconomySession} from "../../src/sim/world/session";
import {Terrain} from "../../src/sim/world/tileMap";
import {stepMatch} from "../../src/sim/step";
import {createDawnRuntime,stepDawnRuntime,restoreDawnGame,saveHistory} from "../../src/sim/simWorker";
import {encodeReplay,decodeReplay,playReplay,type RecordedReplay} from "../../src/sim/serialization/replay";
import {encodeCommandBatch} from "../../src/sim/net/codec";
import type {PlayerCommand,PatrolCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function field(corrected=true){
 const w=createSimWorld({registry,seed:901,playerCount:2});
 const session=attachCombatPathing(w,registry,{width:40,height:40,docs}),economy=wrapEconomySession(w,registry);
 const lobby=defaultSkirmishLobbyConfig(registry,901);lobby.startAge=6;lobby.endAge=18;lobby.mapLayoutVersion=1;
 delete lobby.homeOrdersVersion;if(corrected)lobby.gameplayRulesVersion=2;else delete lobby.gameplayRulesVersion;bindLobbyMatch(w,lobby);
 w.players.age.fill(18);w.players.stock.fill(2000);w.players.popCap.fill(200);
 const unit=(id:string,x:number,y:number,owner=0)=>{const slot=spawnCatalogUnit(session,{contentId:id,owner,x:fx(x),y:fx(y)});w.players.pop[owner]=w.players.pop[owner]!+registry.unitsById.get(id)!.pop;return slot;};
 const queue=(cmd:PlayerCommand)=>expect(enqueueCommand(w,cmd).ok).toBe(true);
 const patrol=(ids:number[],x:number,y:number)=>queue({type:"patrol",tick:w.tick,playerId:0,entityIds:ids,x:fx(x),y:fx(y)});
 const tick=(n=1)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});};
 return {w,e:w.entities,m:w.match,session,economy,unit,queue,patrol,tick};
}
describe("persistent player patrol in the native 20 Hz simulation",()=>{
 it("continues back and forth without shrinking endpoints, and Stop overrides immediately",()=>{
  const c=field(),id=c.unit("bastion_swordsman",10.5,10.5);
  c.patrol([id],20.5,10.5);c.tick();
  let changes=0,last=c.e.orderX[id]!,min=Infinity,max=-Infinity;
  for(let t=0;t<400;t++){c.tick();if(c.e.orderX[id]!==last){last=c.e.orderX[id]!;changes++;}
    expect([fx(10.5),fx(20.5)]).toContain(last);expect(c.e.orderType[id]).toBe(ORDER_PATROL);
    min=Math.min(min,c.e.posX[id]!/SCALE);max=Math.max(max,c.e.posX[id]!/SCALE);}
  expect(changes).toBeGreaterThanOrEqual(3);expect(min).toBeLessThan(10.8);expect(max).toBeGreaterThan(20.2);
  c.queue({type:"stop",tick:c.w.tick,playerId:0,entityIds:[id]});c.tick();
  expect(c.e.orderType[id]).toBe(ORDER_NONE);const at=c.e.posX[id];c.tick(20);expect(c.e.posX[id]).toBe(at);
 });
 it("uses different native formation destinations for a squad, and keeps independent endpoints on return",()=>{
  const c=field(),ids=Array.from({length:12},(_,i)=>c.unit("bastion_swordsman",6.5+i%3,8.5+Math.floor(i/3)));
  const origins=ids.map(id=>[c.e.posX[id],c.e.posY[id]]);
  c.patrol(ids,23.5,10.5);c.tick();
  const cells=ids.map(id=>c.m.formationCell[id]!);expect(new Set(cells).size).toBe(12);
  for(let t=0;t<350;t++)c.tick();
  expect(ids.every(id=>c.e.orderType[id]===ORDER_PATROL)).toBe(true);
  for(let i=0;i<ids.length;i++){
    const id=ids[i]!,dest=[(cells[i]!%40+.5)*SCALE,(Math.floor(cells[i]!/40)+.5)*SCALE];
    const endpoints=[[c.m.corridorX[id],c.m.corridorY[id]],[c.e.orderX[id],c.e.orderY[id]]];
    expect(endpoints).toContainEqual(origins[i]);expect(endpoints).toContainEqual(dest);
  }
 });
 it("uses actual native combat when encountering an enemy, then resumes the route",()=>{
  const c=field(),id=c.unit("bastion_swordsman",8.5,10.5),enemy=c.unit("civilian",15.5,10.5,1);
  c.patrol([id],24.5,10.5);
  let release=false,furthest=0;
  for(let t=0;t<260;t++){c.tick();if(c.e.cooldown[id]!>0)release=true;furthest=Math.max(furthest,c.e.posX[id]!/SCALE);}
  expect(release).toBe(true);expect(c.e.alive[enemy]).toBe(0);
  expect(c.e.orderType[id]).toBe(ORDER_PATROL);expect(furthest).toBeGreaterThan(23.5);
 });
 it.each([["attack_heli",false],["log_ferry",true],["fishing_raft",true]] as const)("native %s patrols its domain without converting to another job",(type,water)=>{
  const c=field();
  if(water)for(let y=0;y<40;y++)for(let x=15;x<25;x++)c.m.tiles[y*40+x]=Terrain.Water;
  const id=c.unit(type,20.5,6.5);
  c.patrol([id],20.5,19.5);c.tick();
  let turns=0,last=c.e.orderY[id]!;
  for(let t=0;t<400;t++){c.tick();if(c.e.orderY[id]!==last){last=c.e.orderY[id]!;turns++;}
    expect(c.e.orderType[id]).toBe(ORDER_PATROL);}
  expect(turns).toBeGreaterThanOrEqual(2);expect(c.m.carryAmount[id]).toBe(0);
 });
 it("Move, HoldPosition and new stance obey existing override/pause rules; old unmarked sessions ignore Patrol",()=>{
  const c=field(),id=c.unit("bastion_swordsman",6.5,6.5);
  c.patrol([id],20.5,6.5);c.tick(3);c.queue({type:"stance",tick:c.w.tick,playerId:0,entityIds:[id],stance:"defensive"});c.tick();
  expect(c.e.stance[id]).toBe(STANCE_DEFENSIVE);expect(c.e.orderType[id]).toBe(ORDER_PATROL);
  c.queue({type:"move",tick:c.w.tick,playerId:0,entityIds:[id],x:fx(9.5),y:fx(20.5)});c.tick();expect(c.e.orderType[id]).toBe(ORDER_MOVE);
  c.patrol([id],20.5,6.5);c.tick();c.queue({type:"holdPosition",tick:c.w.tick,playerId:0,entityIds:[id]});c.tick();expect(c.e.orderType[id]).toBe(ORDER_HOLD);
  const old=field(false),oldID=old.unit("bastion_swordsman",6.5,6.5);
  old.patrol([oldID],20.5,6.5);old.tick();expect(old.e.orderType[oldID]).toBe(ORDER_NONE);expect(old.e.posX[oldID]).toBe(fx(6.5));
 });
 it("degenerate or sealed patrol leg cannot rotate repeatedly or move through terrain",()=>{
  const c=field(),id=c.unit("bastion_swordsman",10.5,10.5);
  c.patrol([id],10.5,10.5);c.tick();expect(c.e.orderType[id]).toBe(ORDER_HOLD);
  // A sealed adjacent cell has no accessible leg to travel.
  for(let y=0;y<40;y++)c.m.tiles[y*40+11]=Terrain.Water;
  c.patrol([id],11.5,10.5);c.tick(5);expect(c.e.orderType[id]).toBe(ORDER_HOLD);
  expect(c.e.posX[id]).toBe(fx(10.5));
 });
 it("preserves active patrol and pending command through save/reload hashes",()=>{
  const a=field(),id=a.unit("bastion_swordsman",6.5,8.5);
  a.patrol([id],24.5,8.5);a.tick(60);
  const b=field();deserializeSimWorld(serializeSimWorld(a.w),b.w,registry);
  attachCombatPathing(b.w,registry,{width:40,height:40,docs});bindLobbyMatch(b.w,getLobbyMatch(a.w)!.config);
  for(let t=0;t<200;t++){a.tick();b.tick();if(t%10===0)expect(computeSimStateHash64(a.w)).toBe(computeSimStateHash64(b.w));}
  expect(b.e.orderType[id]).toBe(ORDER_PATROL);
 });
});
describe("Patrol transport and replay compatibility",()=>{
 it("native generated worker match and recorded v5 playback are exact, and protocol1/old replays reject the command",()=>{
  const lobby=defaultSkirmishLobbyConfig(registry,19);lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";lobby.startAge=6;lobby.endAge=18;
  lobby.startingUnits="Skirmish Army";lobby.startingArmyRosterVersion=2;lobby.mapLayoutVersion=1;lobby.gameplayRulesVersion=2;delete lobby.homeOrdersVersion;
  const a=createDawnRuntime(registry,19,2,{lobby}),e=a.world.entities;
  const id=Array.from({length:e.count},(_,i)=>i).find(i=>e.alive[i]&&e.owner[i]===0&&registry.units[e.typeIndex[i]!]?.attack)!;
  expect(id).toBeGreaterThanOrEqual(0);
  const p:PatrolCommand={type:"patrol",tick:0,playerId:0,entityIds:[id],x:e.posX[id]!+fx(5),y:e.posY[id]!};
  const stop:PlayerCommand={type:"stop",tick:100,playerId:0,entityIds:[id]};
  const header:RecordedReplay["header"]={seed:19,playerCount:2,mapTypeId:"great_plains",mapSizeId:"tiny",mapLayoutVersion:1,popCap:lobby.populationCap,durationTicks:120,lobby:getLobbyMatch(a.world)!.config};
  const tape={header,commands:[p,stop]};
  expect(()=>encodeCommandBatch([p])).toThrow(/unavailable in online protocol 1/);
  const legacy={...header.lobby!};delete legacy.gameplayRulesVersion;expect(()=>encodeReplay({...tape,header:{...header,lobby:legacy}})).toThrow(/corrected gameplay rules/);
  const bytes=encodeReplay(tape);expect(new DataView(bytes).getUint16(4,true)).toBe(5);
  const decoded=decodeReplay(bytes);expect(decoded.commands).toEqual([p,stop]);
  expect(enqueueCommand(a.world,p).ok).toBe(true);
  const resumed=createDawnRuntime(registry,19,2,{lobby});
  restoreDawnGame(resumed,serializeSimWorld(a.world),saveHistory(a));
  for(let t=0;t<120;t++){
    if(t===100){expect(enqueueCommand(a.world,stop).ok).toBe(true);expect(enqueueCommand(resumed.world,stop).ok).toBe(true);}
    stepDawnRuntime(a,"none");stepDawnRuntime(resumed,"none");
    if(t===0)expect(e.orderType[id]).toBe(ORDER_PATROL);
  }
  expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(a.world));
  expect(playReplay(registry,decoded).hash).toBe(computeSimStateHash64(a.world));
  const old=encodeReplay({header:{seed:1,playerCount:2,mapTypeId:"great_plains",mapSizeId:"tiny",popCap:200,durationTicks:1},commands:[{...p,type:"move"}]});
  expect(new DataView(old).getUint16(4,true)).toBe(1);new Uint8Array(old)[old.byteLength-17]=19;
  expect(()=>decodeReplay(old)).toThrow(/Patrol requires replay v5/);
 });
});
