import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {BufferAttribute} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {defaultSkirmishLobbyConfig} from "../../sim/serialization/lobbySettings";
import {createDawnRuntime,stepDawnRuntime} from "../../sim/simWorker";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../sim/pathing";
import {createSimWorld,enqueueCommand,computeSimStateHash64} from "../../sim/worldState";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {wrapEconomySession} from "../../sim/world/session";
import {Terrain} from "../../sim/world/tileMap";
import {NavalOrder} from "../../sim/world/navalOrders";
import {stepMatch} from "../../sim/step";
import {ANIM_BIT_MOVING} from "../../sim/world/siteDisplay";
import {encodeLmr1Snapshot} from "../../sim/serialization/renderSnapshot";
import {decodeRenderSnapshot} from "../snapshot";
import {MarchPoses,marchRig,type MarchActionStyle} from "../march";
import {interpolateSnapshots} from "../visibleSnapshot";
import {isAge1RenderedUnit,selectAge1Clip} from "../age1/units";
import {Age1Clip} from "../age1/units/clips";
import {buildEraUnitKit} from ".";
import {lookFor} from "./wardrobe";
import {VfxLayer} from "../vfx";
import {catalogFromRegistry} from "../renderConfig";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const profiles=presentation(registry);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
const representatives=["clubman","shortbowman","copper_axeman","alloy_phalanx","legionary","bastion_swordsman","halberdier","line_musketeer","breech_rifleman","trench_rifleman","medium_ap_tank","assault_marine","exo_trooper","combat_walker","synth_construct","singularity_vanguard","stellar_siege_titan","singularity_colossus"];
const isBaseline=process.env.ANIM_BASELINE==="1";
function style(id:string):MarchActionStyle {
 const p=profiles.get(id);
 if(p?.strike==="heal")return "support";
 if(["fishing_raft","fishing_boat","steam_trawler","auto_harvester_ship"].includes(id))return "work";
 return p?.strike==="blade"||p?.strike==="siege"&&p.range<=2?"melee":"ranged";
}
function stage(age:number,water=false){
 const world=createSimWorld({registry,seed:738,playerCount:2});
 const session=attachCombatPathing(world,registry,{width:40,height:40,docs});
 const economy=wrapEconomySession(world,registry);
 world.players.age.fill(age);world.players.popCap.fill(200);
 if(water)for(let y=0;y<40;y++)for(let x=12;x<21;x++)world.match.tiles[40*y+x]=Terrain.Water;
 const unit=(id:string,x:number,z:number,owner=0)=>{
  const slot=spawnCatalogUnit(session,{contentId:id,owner,x:fx(x),y:fx(z),facing:owner?fx(Math.PI):0});
  const def=registry.unitsById.get(id)??registry.mercenariesById.get(id);
  if(def)world.players.pop[owner]=world.players.pop[owner]!+def.pop;
  return slot;
 };
 return{world,session,economy,unit,tick:()=>stepMatch(economy,{aiMode:"none" as const})};
}
function observe(poses:MarchPoses,entity:any,tick:number,attr:BufferAttribute,id:string,support=0){
 poses.begin(tick);
 const rig=marchRig(id);
 if(!isBaseline)poses.observe(entity,rig);
 // In the baseline-only audit, runtime JS ignores the new extra arguments.
 poses.write(entity,tick,attr,0,style(id),true,support,rig);
 return attr.getZ(0);
}
describe("actual native animation coverage, all ages and shared classes",()=>{
 it.each([["biplane_fighter",10,false],["supersonic_jet",12,false],
   ["attack_heli",12,false],["war_trireme",5,true],["fleet_carrier",11,true],
   ["main_battle_tank",12,false],["combat_walker",14,false],["bastion_knight",6,false]] as const)(
   "turns and accepts new native moves without a staged path or an offset selection point for %s",(id,age,water)=>{
    const {world,unit,tick}=stage(age,water);
    const actor=unit(id,16.5,16.5);
    unit("civilian",36,36,1);
    const rig=marchRig(id),poses=new MarchPoses(),attr=new BufferAttribute(new Float32Array(4),4);
    const frame=()=>decodeRenderSnapshot(encodeLmr1Snapshot(world));
    let prev=frame(),previous=prev.entities.find(e=>e.slot===actor)!;
    poses.begin(prev.tick);poses.observe(previous,rig);
    let peak=0,rawPeak=0,prior=0,steps=0;
    const move=(x:number,y:number)=>enqueueCommand(world,
      {type:"move",tick:world.tick,playerId:0,entityIds:[actor],x:fx(x),y:fx(y)});
    for(let i=0;i<30;i++){
      if(i===0)move(16.5,32.5);
      if(i===7)move(16.5,2.5);
      if(i===11)move(19.5,32.5);
      if(i===20)enqueueCommand(world,{type:"stop",tick:world.tick,playerId:0,entityIds:[actor]});
      if(i===23)move(14.5,3.5);
      tick();
      const snap=frame(),e=snap.entities.find(row=>row.slot===actor)!;
      poses.begin(snap.tick);poses.observe(e,rig);
      const turn=(e.facing-previous.facing)/65536;
      rawPeak=Math.max(rawPeak,Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn))));
      if(e.animBits!&ANIM_BIT_MOVING)steps++;
      for(const alpha of [0,.5,1]){
        const view=interpolateSnapshots(prev,snap,alpha),draw=view.entities.find(row=>row.slot===actor)!;
        const centre=[draw.posX,draw.posY];
        poses.write(draw,view.displayTick??view.tick,attr,0,style(id),true,0,rig);
        const d=poses.facingRad-prior;
        peak=Math.max(peak,Math.abs(Math.atan2(Math.sin(d),Math.cos(d))));
        prior=poses.facingRad;
        expect([draw.posX,draw.posY]).toEqual(centre);
        expect(attr.getZ(0)).toBe(0);
      }
      if(water)expect(world.match.tiles[(e.posY>>16)*40+(e.posX>>16)]).toBe(Terrain.Water);
      prev=snap;previous=e;
    }
    expect(steps).toBeGreaterThan(15);
    expect(rawPeak).toBeGreaterThan(1.7);
    expect(peak).toBeLessThan(rig.turn*.7);
    console.log("NATIVE_TURN "+JSON.stringify({id,steps,rawPeak,peak,hash:String(computeSimStateHash64(world))}));
  });
 it("audits all 168 authored regular/Guild unit kits by model and age",()=>{
  const counts:Record<string,number>={},inventory:any[]=[];
  for(const u of [...registry.units,...registry.mercenaries]){
   const age="unlock_age" in u?u.unlock_age:u.age;
   if(age===1){expect(isAge1RenderedUnit(u.id),u.id).toBe(true);inventory.push({id:u.id,age,model:"existing Primal rig"});continue;}
   const l=lookFor(u.id),kit=buildEraUnitKit(u.id),tiers:any[]=[];
   counts[l.model]=(counts[l.model]??0)+1;
   for(const g of [kit.close,kit.combat,kit.strategic]){
    const a=g.getAttribute("marchMotion");let stride=0,clearance=0,action=0,rigid=0;
    for(let i=0;i<a.count;i++){if(a.getX(i))stride++;if(a.getY(i))clearance++;if(a.getZ(i))action++;if(Math.abs(a.getZ(i))>80)rigid++;}
    if(!isBaseline)expect(stride+clearance+action,u.id).toBeGreaterThan(0);
    tiers.push({vertices:a.count,triangles:g.index!.count/3,stride,clearance,action,rigid});g.dispose();
   }
   inventory.push({id:u.id,age,model:l.model,travel:profiles.get(u.id)?.travel,strike:profiles.get(u.id)?.strike,tiers});
  }
  expect(inventory).toHaveLength(168);
  expect(Object.values(counts).reduce((a,b)=>a+b,0)).toBe(161);
  console.log("ROSTER_AUDIT "+JSON.stringify({counts,inventory}));
 });
 it.each(representatives.map((id,i)=>[i+1,id] as const))("age %i actual native combat on %s feeds its corresponding pose",(age,id)=>{
  // Real staged native combat, not assumed animation timing or training.
  // Standard generated map and lobby, no AI.
  const lobby=defaultSkirmishLobbyConfig(registry,19);lobby.startAge=age;lobby.endAge=age;lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";
  const runtime=createDawnRuntime(registry,19,2,{lobby}),{world,session}=runtime;
  const def=registry.unitsById.get(id)!;
  const x=48-Math.min(6,Math.max(1.05,def.range_tiles*.72))/2,sep=Math.min(6,Math.max(1.05,def.range_tiles*.72));
  const own=spawnCatalogUnit(session,{owner:0,contentId:id,x:fx(x),y:fx(48),facing:0});
  const enemy=spawnCatalogUnit(session,{owner:1,contentId:id,x:fx(x+sep),y:fx(48),facing:fx(Math.PI)});
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[own],targetId:enemy,targetKind:"unit"});
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:1,entityIds:[enemy],targetId:own,targetKind:"unit"});
  const poses=new MarchPoses(),attr=new BufferAttribute(new Float32Array(4),4),hashes:string[]=[];
  let peak=0,release=0,damaged=false,primal=false,cd=0;
  for(let n=0;n<40;n++){
   const snap=decodeRenderSnapshot(encodeLmr1Snapshot(world,0)),e=snap.entities.find(x=>x.slot===own);
   if(e){if((e.cooldownTicks??0)>cd)release++;cd=e.cooldownTicks??0;
    if(age===1){const clip=selectAge1Clip({unitId:id,orderType:e.orderType??0,animBits:e.animBits??0,carryResource:e.carryResource??-1,carryAmount:e.carryAmount??0,hp:e.hp,movingHint:false});primal||=clip===Age1Clip.AttackMelee||clip===Age1Clip.Hit;}
    else peak=Math.max(peak,observe(poses,e,snap.tick,attr,id));
   }
   damaged||=(world.entities.hp[enemy]??0)<(world.entities.hpMax[enemy]??0);
   hashes.push(String(computeSimStateHash64(world)));
   stepDawnRuntime(runtime,"none");
  }
  expect(release,id).toBeGreaterThan(0);expect(damaged,id).toBe(true);
  if(age===1)expect(primal).toBe(true);else expect(peak,id).toBeGreaterThan(.7);
  console.log("AGE_NATIVE "+JSON.stringify({age,id,release,peak,damaged,primal,hashes}));
 });
 it.each([["war_trireme",5,true],["biplane_fighter",10,false],["bastion_knight",6,false],["trebuchet",6,false],["fast_hover_skimmer",14,false],["merc_veiled_blade",4,false]] as const)(
  "domain-specific actual native release for %s", (id,age,water)=>{
   const {world,unit,tick}=stage(age,water),p=profiles.get(id)!;
   const def=registry.unitsById.get(id)??registry.mercenariesById.get(id)!;
   const sep=Math.min(4,Math.max(.95,def.range_tiles*.68));
   const own=unit(id,water?14:10,10),enemy=unit(id==="merc_veiled_blade"?"alloy_phalanx":id,(water?14:10)+sep,10,1);
   enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[own],targetId:enemy,targetKind:"unit"});
   enqueueCommand(world,{type:"attack",tick:world.tick,playerId:1,entityIds:[enemy],targetId:own,targetKind:"unit"});
   const poses=new MarchPoses(),a=new BufferAttribute(new Float32Array(4),4);let max=0,real=0;
   for(let i=0;i<80;i++){const e=decodeRenderSnapshot(encodeLmr1Snapshot(world)).entities.find(x=>x.slot===own);if(e){max=Math.max(max,observe(poses,e,world.tick,a,id));if(e.cooldownTicks)real++;}tick();}
   expect(real,id).toBeGreaterThan(0);expect(max,id).toBeGreaterThan(.7);
   console.log("DOMAIN_NATIVE "+JSON.stringify({id,age,travel:p.travel,real,max,hash:String(computeSimStateHash64(world))}));
  });
 it.each([["fishing_raft",2],["fishing_boat",4],["steam_trawler",9],["auto_harvester_ship",14]] as const)(
  "actual stationary fish cargo gain drives %s work, stopping cancels work", (id,age)=>{
   if(isBaseline)return;
   const {world,unit,tick,session}=stage(age,true);
   const dock=spawnCatalogBuilding(session,{owner:0,contentId:"dockyard",tileX:10,tileY:8});
   world.buildings.buildProgress[dock]=fx(1);world.match.buildingComplete[dock]=1;
   for(let y=8;y<=10;y++)for(let x=10;x<=12;x++)world.match.occupied[y*40+x]=1;
   const boat=unit(id,13.5,10.5),poses=new MarchPoses(),attr=new BufferAttribute(new Float32Array(4),4);
   enqueueCommand(world,{type:"move",playerId:0,tick:world.tick,entityIds:[boat],x:fx(17.5),y:fx(15.5)});
   let peak=0,gain=0,prior=0;
   const sample=()=>{
    const e=decodeRenderSnapshot(encodeLmr1Snapshot(world)).entities.find(x=>x.slot===boat)!;
    if(e.orderType===NavalOrder.Fishing&&(e.carryAmount??0)>prior)gain++;
    prior=e.carryAmount??0;
    return observe(poses,e,world.tick,attr,id);
   };
   for(let i=0;i<320;i++){peak=Math.max(peak,sample());tick();if(gain>1&&peak>.5)break;}
   expect(gain,id).toBeGreaterThan(0);expect(peak,id).toBeGreaterThan(.3);
   enqueueCommand(world,{type:"stop",playerId:0,tick:world.tick,entityIds:[boat]});tick();
   expect(sample()).toBe(0);
   console.log("WORK_NATIVE "+JSON.stringify({id,age,gain,peak,food:world.match.carryAmount[boat],hash:String(computeSimStateHash64(world))}));
  });
 it.each([["temple_oracle",4],["field_chaplain",7],["field_medic",8],["trauma_team",11],["psi_splicer",13],["nano_medic",14],["singularity_harmonizer",16],["bio_restorer",17]] as const)(
  "actual native treatment or authored conversion triggers existing visible support association for %s",(id,age)=>{
   if(isBaseline)return;
   const {world,unit,tick}=stage(age);
   const converting=id==="field_chaplain";
   const healer=unit(id,10,10),patient=unit("civilian",12,10,converting?1:0);
   if(converting)enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[healer],targetId:patient,targetKind:"unit"});
   else world.entities.hp[patient]=5;
   unit("clubman",35,35,1);
   const vfx=new VfxLayer(true);vfx.setCatalog(catalogFromRegistry(registry));vfx.setProfiles(profiles);vfx.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
   const poses=new MarchPoses(),attr=new BufferAttribute(new Float32Array(4),4);let peak=0;
   try{for(let i=0;i<(converting?100:35);i++){
    const snapshot=decodeRenderSnapshot(encodeLmr1Snapshot(world));vfx.ingest(snapshot,false);
    const e=snapshot.entities.find(e=>e.slot===healer)!;
    peak=Math.max(peak,observe(poses,e,world.tick,attr,id,vfx.supportGesture(healer,world.tick)));
    tick();
   }
   if(converting)expect(world.entities.owner[patient]).toBe(0);
   else expect(world.entities.hp[patient]).toBeGreaterThan(5);
   expect(peak,id).toBeGreaterThan(.3);
   console.log("SUPPORT_NATIVE "+JSON.stringify({id,age,patientHP:world.entities.hp[patient],converted:converting,peak}));
   }finally{vfx.dispose();}
  });
 it("measures actual per-tick 9,600 actor presentation CPU pass, not device FPS",()=>{
  const poses=new MarchPoses(),rows=Array.from({length:9600},(_,slot)=>({slot,owner:slot%8,typeIndex:50,posX:slot,posY:0,facing:0,flags:0,hp:100,hpMax:100,animBits:ANIM_BIT_MOVING,orderType:1,cooldownTicks:0}));
  const attr=new BufferAttribute(new Float32Array(rows.length*4),4),times:number[]=[];
  for(let tick=0;tick<36;tick++){
   const start=performance.now();poses.begin(tick);
   if(!isBaseline)for(const e of rows)poses.observe(e);
   for(let i=0;i<rows.length;i++)poses.write(rows[i]!,tick,attr,i,"ranged",true);
   if(tick>5)times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);console.log("POSE_CPU "+JSON.stringify({baseline:isBaseline,p50:times[15],p95:times[28],actors:rows.length,bytes:attr.array.byteLength}));
  expect(attr.array.every(Number.isFinite)).toBe(true);
 });
});
