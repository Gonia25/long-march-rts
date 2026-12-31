import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,stepDawnRuntime,restoreDawnGame,saveHistory} from "../../src/sim/simWorker";
import {fxFromInt} from "../../src/sim/math/fixed";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {killUnit} from "../../src/sim/systems/casualties";
import {enqueueCommand,computeSimStateHash64,serializeSimWorld,getPlayerStock} from "../../src/sim/worldState";
import {arePlayersAllied,arePlayersHostile} from "../../src/sim/serialization/matchRules";
import {SiteKind} from "../../src/sim/world/session";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function setup(team=false){
 const lobby=defaultSkirmishLobbyConfig(registry,55);
 Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"small",startAge:1,endAge:1,gameModeId:"sovereign_hero",lockTeams:team,diplomacy:true});
 for(let p=0;p<(team?4:3);p++)Object.assign(lobby.slots[p]!,{occupied:true,kind:p===0?"human":"ai",team:team?(p<2?1:2):p+1});
 return ()=>createDawnRuntime(registry,55,team?4:3,{lobby:structuredClone(lobby)});
}
function arena(g:ReturnType<ReturnType<typeof setup>>){
 const w=g.world;
 // A clear local tactical fixture, distinct from all village openings.
 for(let y=55;y<75;y++)for(let x=55;x<78;x++){const i=y*g.mapWidth+x;w.match.tiles[i]=0;w.match.occupied[i]=0;w.match.elevation[i]=1;g.session.grid.manualBlocked[i]=0;}
 const add=(id:string,owner:number,x:number,y:number)=>spawnCatalogUnit(g.session,{contentId:id,owner,x:fxFromInt(x),y:fxFromInt(y)});
 const target=(owner:number,attacker:number,victim:number)=>enqueueCommand(w,{type:"attack",tick:w.tick,playerId:owner,entityIds:[attacker],targetId:victim,targetKind:"unit"});
 const sovereign=(p:number)=>Array.from({length:w.entities.count},(_,i)=>i).find(i=>w.entities.alive[i]&&w.entities.owner[i]===p&&registry.units[w.entities.typeIndex[i]!]!.id==="hero_a1")!;
 return {add,target,sovereign};
}
describe("Eliminated Regicide actors",()=>{
 it("a fallen sovereign stops outgoing attacks and harvesting, but a stone already released still lands",()=>{
   const make=setup(),g=make(),w=g.world,e=w.entities,{add,target,sovereign}=arena(g);
   // Pick a real resource near a surviving civilian in the now-defeated owner's village.
   const worker=Array.from({length:e.count},(_,i)=>i).find(i=>e.owner[i]===1&&registry.units[e.typeIndex[i]!]!.id==="civilian")!;
   const sites=w.resourceSites;
   let site=-1,best=Infinity;
   for(let i=0;i<sites.count;i++){
     if(g.economy.siteKind[i]!==SiteKind.Forage)continue;
     const d=(sites.tileX[i]!-e.posX[worker]!/65536)**2+(sites.tileY[i]!-e.posY[worker]!/65536)**2;
     if(d<best){site=i;best=d;}
   }
   expect(site).toBeGreaterThanOrEqual(0);
   enqueueCommand(w,{type:"gather",tick:w.tick,playerId:1,entityIds:[worker],siteId:site});
   for(let i=0;i<120;i++)stepDawnRuntime(g,"none");
   expect(g.economy.assignedSite[worker]).toBe(site);
   const fighter=add("clubman",1,60,60),dummy=add("civilian",2,61,60);
   const slinger=add("rock_slinger",1,68,65),slingTarget=add("civilian",2,71,65);
   // Issue the two explicit attacks only after the economy setup.
   e.cooldown[fighter]=0;e.cooldown[slinger]=0;
   target(1,fighter,dummy);target(1,slinger,slingTarget);
   stepDawnRuntime(g,"none");
   // In this fixture all shots in flight after this explicit order are tracked.
   const flying=w.match.slingImpacts.find(s=>s.owner===1&&s.target===slingTarget);
   expect(flying).toBeDefined();
   const shotDamage=flying!.damage,shotHp=e.hp[slingTarget]!;
   enqueueCommand(w,{type:"move",tick:w.tick+20,playerId:1,entityIds:[fighter],x:fxFromInt(63),y:fxFromInt(63)});
   killUnit(g.session,sovereign(1));
   stepDawnRuntime(g,"none");
   expect(w.players.defeated[1]).toBe(1);expect(w.match.winner).toBe(-1);
   expect(e.alive[dummy]).toBe(1);expect(e.alive[slingTarget]).toBe(1);
   const hp=e.hp[dummy]!,resource=sites.remaining[site]!,carry=g.economy.carryAmount[worker],gatherers=sites.gatherers[site]!;
   expect(gatherers).toBeGreaterThan(0);
   const stock=Array.from({length:6},(_,r)=>getPlayerStock(w,1,r));
   for(let i=0;i<120;i++)stepDawnRuntime(g,"none");
   console.info({defeated:w.players.defeated[1],meleeBefore:hp,meleeAfter:e.hp[dummy],stoneBefore:shotHp,stoneAfter:e.hp[slingTarget],committedDamage:shotDamage,resourceBefore:resource,resourceAfter:sites.remaining[site],carryBefore:carry,carryAfter:g.economy.carryAmount[worker],gatherersBefore:gatherers,gatherersAfter:sites.gatherers[site],stocksBefore:stock,stocksAfter:Array.from({length:6},(_,r)=>getPlayerStock(w,1,r))});
   expect(e.hp[dummy]).toBe(hp);
   expect(e.hp[slingTarget]).toBe(shotHp-shotDamage);
   expect(sites.remaining[site]).toBe(resource);
   expect(g.economy.carryAmount[worker]).toBe(carry);
   expect(g.economy.assignedSite[worker]).toBe(-1);
   expect(sites.gatherers[site]).toBe(gatherers-1);
   expect(Array.from({length:6},(_,r)=>getPlayerStock(w,1,r))).toEqual(stock);
   expect(w.commandQueue.commands.some(c=>c.playerId===1)).toBe(false);
   expect(e.alive[fighter]).toBe(1);
   // Living opponents still have legal incoming attacks against the assets.
   const incoming=add("clubman",2,60,61);
   const oldHp=e.hp[fighter]!;
   target(2,incoming,fighter);
   for(let i=0;i<42;i++)stepDawnRuntime(g,"none");
   expect(e.hp[fighter]!).toBeLessThan(oldHp);
   const copy=make();restoreDawnGame(copy,serializeSimWorld(w),saveHistory(g));
   for(let i=0;i<20;i++){stepDawnRuntime(g,"none");stepDawnRuntime(copy,"none");}
   expect(computeSimStateHash64(copy.world)).toBe(computeSimStateHash64(w));
 });
 it("a surviving locked-team mate keeps ordinary military participation after an allied sovereign falls",()=>{
   const g=setup(true)(),w=g.world,e=w.entities,{add,target,sovereign}=arena(g);
   killUnit(g.session,sovereign(1));stepDawnRuntime(g,"none");
   expect(w.players.defeated[1]).toBe(1);
   expect(w.players.defeated[0]).toBe(0);
   expect(arePlayersAllied(w,0,1)).toBe(true);
   expect(arePlayersHostile(w,2,1)).toBe(true);
   expect(w.match.winner).toBe(-1);
   const ally=add("clubman",0,60,60),enemy=add("civilian",2,61,60);
   const hp=e.hp[enemy]!;
   expect(target(0,ally,enemy).ok).toBe(true);
   for(let i=0;i<40;i++)stepDawnRuntime(g,"none");
   expect(e.hp[enemy]!).toBeLessThan(hp);
 });
});
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import {setPlayerStock} from "../../src/sim/worldState";
it("a residual automatic defense stops fire after its owner's defeat, while its geometry survives",()=>{
 const lobby=defaultSkirmishLobbyConfig(registry,55);
 Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"small",startAge:2,endAge:18,gameModeId:"sovereign_hero"});
 Object.assign(lobby.slots[2]!,{occupied:true,kind:"ai",team:3});
 const g=createDawnRuntime(registry,55,3,{lobby}),w=g.world,e=w.entities,{add}=arena(g);
 for(let r=0;r<6;r++)setPlayerStock(w,1,r,10000);
 const tower=placeBuildingFoundation(g.economy,1,"watchtower",65,65);
 expect(tower.ok).toBe(true);completeBuilding(g.economy,tower.slot!);
 const target=add("civilian",2,67,65);
 const startHp=e.hp[target]!;
 for(let i=0;i<60&&e.hp[target]===startHp;i++)stepDawnRuntime(g,"none");
 expect(e.hp[target]!).toBeLessThan(startHp);expect(e.alive[target]).toBe(1);
 const ruler=Array.from({length:e.count},(_,i)=>i).find(i=>e.alive[i]&&e.owner[i]===1&&registry.units[e.typeIndex[i]!]!.id==="hero_a2")!;
 killUnit(g.session,ruler);stepDawnRuntime(g,"none");
 expect(w.players.defeated[1]).toBe(1);expect(w.match.winner).toBe(-1);
 const before=e.hp[target]!;
 for(let i=0;i<100;i++)stepDawnRuntime(g,"none");
 expect(e.hp[target]).toBe(before);
 expect(w.buildings.alive[tower.slot!]).toBe(1);
 expect(w.match.occupied[65*g.mapWidth+65]).toBe(1);
});
