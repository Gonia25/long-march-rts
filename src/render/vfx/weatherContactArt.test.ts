import {readFileSync} from "node:fs";
import {it,expect,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {enqueueCommand} from "../../sim/worldState";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {decodeRenderSnapshot} from "../snapshot";
import {catalogFromRegistry} from "../renderConfig";
import {VfxLayer} from "./vfxLayer";
import {MotifEffects} from "../signatures/motifEffects";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput),catalog=catalogFromRegistry(registry);
it.each(["ion","seismic"] as const)("actual existing native Weather Controller %s field receives two unique field-only artworks once",kind=>{
 expect(registry.units.filter(u=>u.calamities?.some(c=>c.id===kind)).map(u=>u.id)).toEqual(["weather_controller"]);
 const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:18,endAge:18,mapSizeId:"tiny",calamities:true,wonders:true}}),w=rt.world;
 const source=spawnCatalogUnit(rt.session,{owner:0,contentId:"weather_controller",x:fx(28),y:fx(31)});
 const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(presentation(registry));layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
 const cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.position.set(34,7,38);cam.lookAt(32,0,31);cam.updateMatrixWorld();
 const spy=vi.spyOn(MotifEffects.prototype,"emit"),own=()=>spy.mock.calls.filter(c=>c[0].shapeId.startsWith("weather_"));
 const render=()=>{const p=serializeSnapshot(rt),s={...decodeRenderSnapshot(p.snapshot),contacts:p.contacts,impacts:p.hud.era?.impacts??[]};layer.ingest(s,false);layer.ingest(s);layer.update(16,cam);return {p,s};};
 try{render();expect(own()).toHaveLength(0);expect(enqueueCommand(w,{type:"ability",source,action:kind,tick:w.tick,playerId:0,x:fx(32),y:fx(31)}).ok).toBe(true);stepDawnRuntime(rt,"none");const {s,p}=render();expect(s.impacts.some(e=>e.kind===kind)).toBe(true);expect(own().map(c=>c[0].shapeId)).toEqual([`weather_glass_fold_${kind}`,`weather_static_gravel_${kind}`]);expect(new Uint8Array(serializeSnapshot(rt).snapshot)).toEqual(new Uint8Array(p.snapshot));for(let i=0;i<15;i++){stepDawnRuntime(rt,"none");render();}expect(own()).toHaveLength(2);}
 finally{spy.mockRestore();layer.dispose();}
});
