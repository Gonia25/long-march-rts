import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../../sim/data/registry";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../../sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../../sim/serialization/lobbySettings";
import {spawnCatalogUnit} from "../../../sim/pathing";
import {enqueueCommand} from "../../../sim/worldState";
import {fxFromJsonNumber as fx,SCALE} from "../../../sim/math/fixed";
import {decodeRenderSnapshot} from "../../snapshot";
import {catalogFromRegistry} from "../../renderConfig";
import {VfxLayer} from "../../vfx/vfxLayer";
import {MotifEffects} from "../../signatures/motifEffects";
import {PRIMAL_DORMANT_PROFILES} from "../../signatures/primalProfiles";
import {SUPPORT_PROFILES} from "../../signatures/supportProfiles";
import {MACHINE_PROFILES} from "../../signatures/machineProfiles";
import {PRIMAL_CONTACT_SIGNATURE_IDS} from "./primalSignatureEffects";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(54,5,55);camera.lookAt(48,0,48);camera.updateMatrixWorld();
const recipes={...PRIMAL_DORMANT_PROFILES,...SUPPORT_PROFILES,...MACHINE_PROFILES};
describe("actual native Primal contact-only cosmetic signatures",()=>{
  it.each(PRIMAL_CONTACT_SIGNATURE_IDS)("%s emits its own small motif only after observed native contact",id=>{
    const lobby=defaultSkirmishLobbyConfig(registry,19);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:1,endAge:1});
    const rt=createDawnRuntime(registry,19,2,{lobby}),world=rt.world;
    const own=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(47),y:fx(48)}),other=spawnCatalogUnit(rt.session,{owner:1,contentId:"civilian",x:fx(49),y:fx(48)});
    expect(own).toBeGreaterThanOrEqual(0);expect(other).toBeGreaterThanOrEqual(0);
    const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
    // No EraEffects dependency: the standard pure-Primal renderer uses this path.
    const spy=vi.spyOn(MotifEffects.prototype,"emit"),ownCue=()=>spy.mock.calls.filter(call=>call[0]===recipes[id]!.visual).length;
    const display=()=>{const p=serializeSnapshot(rt),snap={...decodeRenderSnapshot(p.snapshot),contacts:p.contacts};layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);
      // The exact clubman source is deferred to its actual visible draw. A
      // pure VfxLayer harness can only verify the admission/one-shot contract.
      const actor=snap.entities.find(x=>x.slot===own);
      if(id==="clubman"&&actor&&layer.primalFittedPending(actor,snap.tick)){
        expect(layer.primalFittedPending({...actor,owner:1},snap.tick)).toBe(false);
        expect(layer.primalFittedPending(actor,snap.tick+1)).toBe(false);
        expect(layer.primalFittedSource(actor,snap.tick,actor.posX/ SCALE,.9,actor.posY/SCALE)).toBe(true);
        expect(layer.primalFittedSource(actor,snap.tick,actor.posX/SCALE,.9,actor.posY/SCALE)).toBe(false);
      }
      const count=ownCue();layer.ingest(snap);layer.update(0,camera);expect(ownCue()).toBe(count);return p.contacts;};
    try{
      display();expect(ownCue()).toBe(0);
      enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[own],targetId:other,targetKind:"unit"});
      let observed=false;
      for(let n=0;n<40;n++){stepDawnRuntime(rt,"none");const contacts=display();if(Array.from(contacts).some((source,i)=>i%2===0&&source===own&&contacts[i+1]===other))observed=true;if(!observed)expect(ownCue()).toBe(0);}
      expect(observed,id).toBe(true);expect(ownCue(),id).toBeGreaterThan(0);
      const final=ownCue();layer.resetPlayback();display();expect(ownCue()).toBe(final);
    }finally{spy.mockRestore();layer.dispose();}
  });
});

import {ParticlePool} from "../../vfx/particles";
import {encodeFogPlane} from "../../../sim/simWorker";
import {applyFogToSnapshot} from "../../visibleSnapshot";
import type {RenderSnapshot} from "../../types";
it("uses only the existing visible native stone exposure's decorative tint and confirmed contact fleck",()=>{
  const lobby=defaultSkirmishLobbyConfig(registry,0x51a7e);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:1,endAge:1});
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),world=rt.world;
  const own=spawnCatalogUnit(rt.session,{owner:0,contentId:"rock_slinger",x:fx(47),y:fx(48)}),other=spawnCatalogUnit(rt.session,{owner:1,contentId:"civilian",x:fx(50),y:fx(48)});
  const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
  const trace=vi.spyOn(ParticlePool.prototype,"trace"),scatter=vi.spyOn(ParticlePool.prototype,"scatter");let previous:RenderSnapshot|undefined,release=false;
  const display=()=>{const p=serializeSnapshot(rt),raw={...decodeRenderSnapshot(p.snapshot),contacts:p.contacts,slingReleases:rt.slingReleases};const snap=applyFogToSnapshot(raw,new Uint8Array(encodeFogPlane(rt)),world.match.mapWidth,0,previous);previous=snap;
    if(snap.slingReleases?.some(e=>e.from===own))release=true;layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);};
  try{
    display();expect(trace.mock.calls).toHaveLength(0);enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[own],targetId:other,targetKind:"unit"});
    for(let n=0;n<50;n++){stepDawnRuntime(rt,"none");display();}
    expect(release).toBe(true);expect(trace.mock.calls.some(call=>call[2]===true)).toBe(true);
    expect(scatter.mock.calls.some(call=>call[0]==="chalk"&&call[8]===.42)).toBe(true);
  }finally{trace.mockRestore();scatter.mockRestore();layer.dispose();}
});
