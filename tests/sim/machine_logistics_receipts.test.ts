import {readFileSync} from "node:fs";
import {describe,it,expect,vi} from "vitest";
import {OrthographicCamera} from "three";
import {presentation} from "../../src/sim/data/presentation";
import {catalogFromRegistry} from "../../src/render/renderConfig";
import {VfxLayer} from "../../src/render/vfx/vfxLayer";
import {MotifEffects} from "../../src/render/signatures/motifEffects";
import type {RenderSnapshot} from "../../src/render/types";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {createSimWorld,enqueueCommand,computeSimStateHash64,serializeSimWorld,getPlayerStock} from "../../src/sim/worldState";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../src/sim/pathing";
import {wrapEconomySession,resourceIndex} from "../../src/sim/world/session";
import {Terrain} from "../../src/sim/world/tileMap";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {stepMatch} from "../../src/sim/step";
import {cargoCount} from "../../src/sim/systems/ferries";
import {MachineLogisticsKind,MACHINE_LOGISTICS_ROW,visibleMachineLogistics,clearMachineLogistics} from "../../src/sim/world/visibleMachineLogistics";
import {encodeLmr1Snapshot} from "../../src/sim/serialization/renderSnapshot";
import {decodeRenderSnapshot} from "../../src/render/snapshot";
import {applyFogToSnapshot} from "../../src/render/visibleSnapshot";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function channel(age=14){const world=createSimWorld({registry,seed:738,playerCount:2}),session=attachCombatPathing(world,registry,{width:40,height:40,docs}),economy=wrapEconomySession(world,registry);world.players.age.fill(age);world.players.popCap.fill(200);for(let y=0;y<40;y++)for(let x=12;x<21;x++)world.match.tiles[40*y+x]=Terrain.Water;
 const fog=new Uint8Array(1600).fill(2),dark=new Uint8Array(1600);const unit=(id:string,x:number,z:number,owner=0)=>{const slot=spawnCatalogUnit(session,{contentId:id,owner,x:fx(x+.5),y:fx(z+.5)});world.players.pop[owner]!+=registry.unitsById.get(id)!.pop;return slot;};
 const step=()=>stepMatch(economy,{aiMode:"none"});return {world,session,economy,unit,step,fog,dark};}
function rows(a:Int32Array){const out:number[][]=[];for(let i=0;i+MACHINE_LOGISTICS_ROW-1<a.length;i+=MACHINE_LOGISTICS_ROW)out.push(Array.from(a.slice(i,i+MACHINE_LOGISTICS_ROW)));return out;}
function makeArtProof(){const catalog=catalogFromRegistry(registry),layer=new VfxLayer(false),legacy=new VfxLayer(false),cam=new OrthographicCamera(-16,16,16,-16,.1,80);cam.position.set(22,9,23);cam.lookAt(16,0,13);cam.updateMatrixWorld();for(const l of [layer,legacy]){l.setCatalog(catalog);l.setProfiles(presentation(registry));l.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));}
 const spy=vi.spyOn(MotifEffects.prototype,"emit"),relevant=()=>spy.mock.calls.map(c=>c[0].shapeId).filter(x=>x.startsWith("hover_latch")||x.startsWith("hover_grounding")||x.startsWith("harvester_biofilm")||x.startsWith("harvester_luminescent")),painted:string[]=[];
 const display=(snap:RenderSnapshot)=>{spy.mockClear();layer.ingest(snap,false);layer.ingest(snap);layer.update(35,cam);const n=relevant().length;painted.push(...relevant());layer.ingest(snap);layer.update(0,cam);expect(relevant()).toHaveLength(n);const {machineLogistics:_,...old}=snap;legacy.ingest(old,false);legacy.ingest(old);legacy.update(35,cam);expect(relevant()).toHaveLength(n);};
 return {display,painted,dispose(){spy.mockRestore();layer.dispose();legacy.dispose();}};
}
describe("actual native owner-only logistics art receipts with legacy-safe renderer boundary",()=>{
 it.each(["hover_carrier","log_ferry","troop_galley","steam_transport"])("%s records only real board/unload success; no passenger ID or rival receipt",id=>{
 const {world,economy,unit,step,fog,dark}=channel(),ship=unit(id,12,10),passenger=unit("civilian",11,10),p=world.players.pop[0];
 const receipts:number[][]=[];let prior=applyFogToSnapshot(decodeRenderSnapshot(encodeLmr1Snapshot(world)),fog,40,0);const art=id==="hover_carrier"?makeArtProof():undefined;art?.display(prior);
 const verify=()=>{const beforeHash=computeSimStateHash64(world),a=visibleMachineLogistics(world,0,fog);expect(visibleMachineLogistics(world,1,fog)).toHaveLength(0);expect(visibleMachineLogistics(world,0,dark)).toHaveLength(0);expect(computeSimStateHash64(world)).toBe(beforeHash);
 const raw=decodeRenderSnapshot(encodeLmr1Snapshot(world));raw.machineLogistics=a;const display=applyFogToSnapshot(raw,fog,40,0,prior);expect(display.machineLogistics).toEqual(a);art?.display(display);prior=display;expect(display.confirmedDeaths?.has(passenger)).toBe(false);for(const r of rows(a)){expect(r[0]).toBe(ship);expect(r[2]).toBe(-1);receipts.push(r);}return rows(a);};
 expect(visibleMachineLogistics(world,0,fog)).toHaveLength(0);expect(enqueueCommand(world,{type:"embark",playerId:0,transport:ship,entityIds:[passenger],tick:world.tick}).ok).toBe(true);
 for(let t=0;t<40;t++){const before=cargoCount(economy,ship);step();const got=verify();if(got.length)expect(cargoCount(economy,ship)).toBeGreaterThan(before);if(cargoCount(economy,ship)===1)break;}
 expect(cargoCount(economy,ship)).toBe(1);expect(receipts.map(r=>r[1])).toEqual([MachineLogisticsKind.Board]);expect(world.players.pop[0]).toBe(p);
 expect(enqueueCommand(world,{type:"land",playerId:0,transport:ship,x:fx(22),y:fx(10),tick:world.tick}).ok).toBe(true);
 for(let t=0;t<180;t++){const before=cargoCount(economy,ship);step();const got=verify();if(got.length){expect(cargoCount(economy,ship)).toBeLessThan(before);expect(got[0]!.slice(3)).toEqual([world.entities.posX[passenger]!,world.entities.posY[passenger]!]);}if(cargoCount(economy,ship)===0)break;}
 expect(receipts.map(r=>r[1])).toEqual([MachineLogisticsKind.Board,MachineLogisticsKind.Unload]);expect(world.players.pop[0]).toBe(p);const saved=serializeSimWorld(world),hash=computeSimStateHash64(world);clearMachineLogistics(world);expect(visibleMachineLogistics(world,0,fog)).toHaveLength(0);expect(computeSimStateHash64(world)).toBe(hash);expect(serializeSimWorld(world)).toEqual(saved);if(art){expect(art.painted).toEqual(["hover_latch_tile","hover_grounding_fragments"]);art.dispose();}
 });
 it.each(["auto_harvester_ship","fishing_raft","fishing_boat","steam_trawler"])("%s records only actual positive fishing gain and actual positive dock deposit",id=>{
 const {world,session,economy,unit,step,fog}=channel();const dock=spawnCatalogBuilding(session,{owner:0,contentId:"dockyard",tileX:10,tileY:8});world.buildings.buildProgress[dock]=fx(1);world.match.buildingComplete[dock]=1;for(let y=8;y<=10;y++)for(let x=10;x<=12;x++)world.match.occupied[y*40+x]=1;
 const ship=unit(id,13,10);expect(enqueueCommand(world,{type:"move",playerId:0,entityIds:[ship],x:fx(17.5),y:fx(15.5),tick:world.tick}).ok).toBe(true);let harvested=0,deposited=0;const food=resourceIndex(economy,"food"),art=id==="auto_harvester_ship"?makeArtProof():undefined;let prior=applyFogToSnapshot(decodeRenderSnapshot(encodeLmr1Snapshot(world)),fog,40,0);art?.display(prior);
 for(let i=0;i<1100;i++){const old=world.match.carryAmount[ship]!,stock=getPlayerStock(world,0,food);step();const cur=world.match.carryAmount[ship]!,now=getPlayerStock(world,0,food);const events=visibleMachineLogistics(world,0,fog),rr=rows(events);expect(visibleMachineLogistics(world,1,fog)).toHaveLength(0);if(art){const decoded=decodeRenderSnapshot(encodeLmr1Snapshot(world));decoded.machineLogistics=events;prior=applyFogToSnapshot(decoded,fog,40,0,prior);art.display(prior);}
 for(const row of rr){expect(row[0]).toBe(ship);if(row[1]===MachineLogisticsKind.Harvest){expect(cur).toBeGreaterThan(old);expect(row[2]).toBe(-1);harvested++;}else if(row[1]===MachineLogisticsKind.Deposit){expect(old).toBeGreaterThan(0);expect(cur).toBe(0);expect(now).toBeGreaterThan(stock);expect(row[2]).toBe(dock);deposited++;}else throw Error("unexpected logistics event");}
 if(deposited)break;}
 expect(harvested).toBeGreaterThan(0);expect(deposited).toBe(1);if(art){expect(art.painted).toContain("harvester_biofilm_window");expect(art.painted.filter(x=>x==="harvester_luminescent_intake_receipt")).toHaveLength(1);art.dispose();}
 });
});
