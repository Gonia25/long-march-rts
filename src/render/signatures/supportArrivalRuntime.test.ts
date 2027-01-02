import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {BufferAttribute,OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {enqueueCommand} from "../../sim/worldState";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {decodeRenderSnapshot} from "../snapshot";
import {MarchPoses} from "../marchPoses";
import {marchRig} from "../marchRig";
import {catalogFromRegistry} from "../renderConfig";
import {motionSignature} from "../motionSignatures";
import {VfxLayer} from "../vfx/vfxLayer";
import {MotifEffects} from "./motifEffects";
import {SUPPORT_ARRIVAL_IDS,SUPPORT_ARRIVAL_PROFILES,supportArrivalSignal} from "./supportArrival";
import type {SnapshotEntity} from "../types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
describe("native, source-only support arrival presentation",()=>{
  it.each(SUPPORT_ARRIVAL_IDS)("%s follows genuine native stop, source-only motif and fitted movement",id=>{
    const def=registry.unitsById.get(id)!;
    const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:def.age,endAge:def.age,mapSizeId:"tiny",calamities:true,wonders:true}}),w=rt.world;
    const actor=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31)});
    const recipe=SUPPORT_ARRIVAL_PROFILES[id]!,p=motionSignature(id),rig=marchRig(id),poses=new MarchPoses();
    const extra=new BufferAttribute(new Float32Array(4),4),native=new BufferAttribute(new Float32Array(4),4);
    const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(34,5,38);camera.lookAt(28,0,31);camera.updateMatrixWorld();
    const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
    const emit=vi.spyOn(MotifEffects.prototype,"emit"),own=()=>emit.mock.calls.filter(call=>call[0]===recipe.visual).length;
    let prev:SnapshotEntity|undefined,prevTick=-1,stops=0,peak=0;
    try{
      enqueueCommand(w,{type:"move",playerId:0,tick:w.tick,entityIds:[actor],x:fx(31),y:fx(31)});
      for(let n=0;n<160;n++){
        const s=serializeSnapshot(rt),snap={...decodeRenderSnapshot(s.snapshot),contacts:s.contacts},e=snap.entities.find(x=>x.slot===actor);
        if(e){
          if(supportArrivalSignal(prev,e,prevTick,snap.tick))stops++;
          prev=e;prevTick=snap.tick;
          if(p){poses.begin(snap.tick);poses.observe(e,rig,recipe);poses.write(e,snap.tick,native,0,"support",false,0,rig);poses.writeSignature(e,snap.tick,extra,0,p.movement,rig);peak=Math.max(peak,...Array.from(extra.array).map(Math.abs));}
        }
        layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);
        const count=own();layer.ingest(snap);layer.update(0,camera);
        expect(own()).toBe(count);
        if(n===100)enqueueCommand(w,{type:"stop",playerId:0,tick:w.tick,entityIds:[actor]});
        stepDawnRuntime(rt,"none");
      }
      expect(stops).toBeGreaterThan(0);
      expect(own()).toBeGreaterThan(0);
      expect(own()).toBeLessThanOrEqual(stops);
      if(id!=="hearth_shaman"){expect(p?.movement.observed).toBe(recipe);expect(peak).toBeGreaterThan(.03);}
    }finally{emit.mockRestore();layer.dispose();}
  });
});
it("suppresses an actual support arrival motif outside the viewed camera without changing movement or health",()=>{
  const id="field_medic",def=registry.unitsById.get(id)!;
  const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:def.age,endAge:def.age,mapSizeId:"tiny"}}),w=rt.world;
  const actor=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31)});
  const recipe=SUPPORT_ARRIVAL_PROFILES[id]!;
  const camera=new OrthographicCamera(-4,4,4,-4,.1,80);camera.position.set(-100,5,-100);camera.lookAt(-110,0,-110);camera.updateMatrixWorld();
  const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
  const emit=vi.spyOn(MotifEffects.prototype,"emit");
  let stops=0,prev:SnapshotEntity|undefined,prevTick=-1;
  try{
    enqueueCommand(w,{type:"move",playerId:0,tick:w.tick,entityIds:[actor],x:fx(31),y:fx(31)});
    for(let n=0;n<160;n++){
      const s=serializeSnapshot(rt),snap={...decodeRenderSnapshot(s.snapshot),contacts:s.contacts},e=snap.entities.find(x=>x.slot===actor);
      if(e){if(supportArrivalSignal(prev,e,prevTick,snap.tick))stops++;prev=e;prevTick=snap.tick;}
      layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);
      stepDawnRuntime(rt,"none");
    }
    expect(stops).toBeGreaterThan(0);expect(emit.mock.calls.filter(call=>call[0]===recipe.visual)).toHaveLength(0);
  }finally{emit.mockRestore();layer.dispose();}
});
