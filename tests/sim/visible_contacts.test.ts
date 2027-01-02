import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogBuilding,spawnCatalogUnit} from "../../src/sim/pathing";
import {encodeLmr1Snapshot} from "../../src/sim/serialization/renderSnapshot";
import {stepMatch} from "../../src/sim/step";
import {clearContacts,recordContact,recordStatusContact,visibleContacts,visibleStatusContacts} from "../../src/sim/world/visibleContacts";
import {rememberSlingReceipt,recordResolvedSlingReceipt} from "../../src/sim/world/delayedContactReceipt";
import {wrapEconomySession} from "../../src/sim/world/session";
import {computeSimStateHash64,createSimWorld,enqueueCommand,EntityFlag,despawnEntity} from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),
  buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function arena(){
  const world=createSimWorld({registry,seed:77,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:40,height:40,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.age.fill(6);
  const fog=new Uint8Array(1600).fill(2);
  const spawn=(contentId:string,x:number,owner=0)=>
    spawnCatalogUnit(session,{contentId,owner,x:fx(x),y:fx(10)});
  const advance=()=>stepMatch(economy,{aiMode:"none"});
  return {world,session,fog,spawn,advance};
}
it("reports one immediate siege contact on a real ordered attack with no change to the saved simulation",()=>{
  const {world,session,fog,spawn,advance}=arena();
  const source=spawn("trebuchet",10);
  const target=spawnCatalogBuilding(session,{owner:1,contentId:"stone_wall",tileX:16,tileY:10});
  spawn("civilian",30,1);
  // First tick applies the current age to the spawned wall before combat.
  advance();
  expect(enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[source],
    targetId:target,targetKind:"building"}).ok).toBe(true);
  const before=world.buildings.hp[target]!;
  expect(visibleContacts(world,0,fog)).toHaveLength(0);
  for(let i=0;i<25 && world.buildings.hp[target]===before;i++)advance();
  expect(world.buildings.hp[target]).toBeLessThan(before);
  const hash=computeSimStateHash64(world),binary=encodeLmr1Snapshot(world,0);
  expect(visibleContacts(world,0,fog)).toEqual(Int32Array.of(source,~target));
  expect(visibleContacts(world,0,new Uint8Array(1600))).toHaveLength(0);
  clearContacts(world);
  expect(visibleContacts(world,0,fog)).toHaveLength(0);
  expect(computeSimStateHash64(world)).toBe(hash);
  expect(encodeLmr1Snapshot(world,0)).toEqual(binary);
  advance();
  expect(visibleContacts(world,0,fog)).toHaveLength(0);
});

it("filters each end before serialization, including the backing buffer of a mixed volley",()=>{
  const {world,fog,spawn}=arena();
  const a=spawn("shortbowman",9), b=spawn("composite_bow",12,1), hidden=spawn("horse_archer",15,1);
  world.entities.stateFlags[hidden]=EntityFlag.Stealthed;
  recordContact(world,a,b);
  recordContact(world,hidden,a);
  recordContact(world,a,hidden);
  world.tick++;
  const pairs=visibleContacts(world,0,fog);
  expect(Array.from(pairs)).toEqual([a,b]);
  expect(pairs.buffer.byteLength).toBe(8);
  fog.fill(0);
  expect(visibleContacts(world,0,fog)).toHaveLength(0);
  world.tick++;
  expect(visibleContacts(world,0,fog.fill(2))).toHaveLength(0);
});

it("never treats a committed Primal sling flight as immediate; actual resolved HP loss may report its exact known source",()=>{
  const {world,fog,spawn,advance}=arena();
  const source=spawn("rock_slinger",10),target=spawn("civilian",13,1);
  expect(enqueueCommand(world,{type:"attack",tick:0,playerId:0,entityIds:[source],targetId:target,targetKind:"unit"}).ok).toBe(true);
  const hp=world.entities.hp[target]!;
  let pending=false,resolved=false;
  for(let t=0;t<12;t++){
    const prior=world.entities.hp[target]!;
    advance();
    if(world.match.slingImpacts.length)pending=true;
    if(world.entities.hp[target]!<prior){expect(visibleContacts(world,0,fog)).toEqual(Int32Array.of(source,target));resolved=true;}
    else expect(visibleContacts(world,0,fog)).toHaveLength(0);
  }
  expect(pending).toBe(true);expect(resolved).toBe(true);
  expect(world.entities.hp[target]).toBeLessThan(hp);
});


it("delayed presentation source identity is never guessed from a loaded pending record or a reused slot",()=>{
  const {world,fog,spawn}=arena(),source=spawn("rock_slinger",10),target=spawn("civilian",13,1);
  const known={},unknown={};rememberSlingReceipt(world,known,source,target);
  recordResolvedSlingReceipt(world,unknown,target);world.tick++;
  expect(visibleContacts(world,0,fog)).toHaveLength(0);
  despawnEntity(world,source);expect(spawn("rock_slinger",10)).toBe(source);
  const hash=computeSimStateHash64(world);recordResolvedSlingReceipt(world,known,target);world.tick++;
  expect(visibleContacts(world,0,fog)).toHaveLength(0);
  // Clearing presentation state is not a simulation mutation.
  const after=computeSimStateHash64(world);clearContacts(world);expect(computeSimStateHash64(world)).toBe(after);
  expect(after).not.toBe(hash); // One native tick was advanced by this fixture.
});

it("fictional status application metadata is owner-only and not an ordinary HP hit",()=>{
  const {world,fog,spawn}=arena(),source=spawn("merc_apothecary_hitman",10),target=spawn("civilian",12,1);
  recordStatusContact(world,source,target);world.tick++;
  expect(visibleStatusContacts(world,0,fog)).toEqual(Int32Array.of(source,target));
  expect(visibleStatusContacts(world,1,fog)).toHaveLength(0);
  expect(visibleStatusContacts(world,0,new Uint8Array(1600))).toHaveLength(0);
  expect(visibleContacts(world,0,fog)).toHaveLength(0);
  const hash=computeSimStateHash64(world);clearContacts(world);expect(computeSimStateHash64(world)).toBe(hash);
});
