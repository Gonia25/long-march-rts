import {readFileSync} from "node:fs";
import {it,expect,vi} from "vitest";
import {OrthographicCamera,Group} from "three";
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
import {SpectacleLayer} from "./spectacle";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput),catalog=catalogFromRegistry(registry);
const camera=()=>{const cam=new OrthographicCamera(-12,12,12,-12,.1,80);cam.position.set(34,7,38);cam.lookAt(32,0,31);cam.updateMatrixWorld();return cam;};
it.each([
 ["storm_caller","tremor",2,["storm_earth_veil_tremor","storm_split_clay_tremor"]],
 ["storm_caller","blight",2,["storm_earth_veil_blight","storm_split_clay_blight"]],
 ["elder_prophet","ashfall",6,["elder_ash_petals_ashfall","elder_wind_leaf_ashfall"]],
 ["elder_prophet","gale",6,["elder_ash_petals_gale","elder_wind_leaf_gale"]],
 ["singularity_harbinger","gravity",18,["harbinger_gravity_corona","harbinger_eclipse_filament_closure"]],
 ["singularity_harbinger","flare",18,["harbinger_eclipse_filament_closure"]],
] as const)("actual existing native %s %s field receives only its own cosmetic motifs once",(id,kind,age,expected)=>{
 expect(registry.units.filter(u=>u.calamities?.some(c=>c.id===kind)).map(u=>u.id)).toEqual([id]);
 const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:age,endAge:age,mapSizeId:"tiny",calamities:true,wonders:true}}),w=rt.world;
 const source=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31)});
 const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(presentation(registry));layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
 const cam=camera(),spy=vi.spyOn(MotifEffects.prototype,"emit"),own=()=>spy.mock.calls.filter(c=>/^(storm_|elder_|harbinger_(gravity_corona|eclipse_filament_closure))/.test(c[0].shapeId));
 const render=()=>{const p=serializeSnapshot(rt),s={...decodeRenderSnapshot(p.snapshot),contacts:p.contacts,impacts:p.hud.era?.impacts??[]};layer.ingest(s,false);layer.ingest(s);layer.update(16,cam);return {p,s};};
 try{render();expect(own()).toHaveLength(0);expect(enqueueCommand(w,{type:"ability",source,action:kind,tick:w.tick,playerId:0,x:fx(32),y:fx(31)}).ok).toBe(true);stepDawnRuntime(rt,"none");const {s,p}=render();expect(s.impacts.some(e=>e.kind===kind)).toBe(true);if(kind==="flare")expect(own()).toHaveLength(0);else expect(own().map(c=>c[0].shapeId)).toEqual(expected);expect(new Uint8Array(serializeSnapshot(rt).snapshot)).toEqual(new Uint8Array(p.snapshot));for(let i=0;i<80;i++){stepDawnRuntime(rt,"none");render();layer.update(40,cam);}expect(own().map(c=>c[0].shapeId)).toEqual(expected);}
 finally{spy.mockRestore();layer.dispose();}
});
it("preserves every existing primary spectacle pose and admits a closure exactly once only before retirement",()=>{
 const cam=camera(),closure=vi.fn(),a=new SpectacleLayer(new Group(),false,closure),b=new SpectacleLayer(new Group(),false);
 try{const event={kind:"harbinger" as const,x:32,z:31,reach:3,seed:27};a.start(event);b.start(event);
 for(let t=0;t<80;t++){a.step(.05,cam);b.step(.05,cam);expect(a.mesh.count).toBe(b.mesh.count);expect(a.arcMesh.geometry.drawRange.count).toBe(b.arcMesh.geometry.drawRange.count);expect(a.glowMesh.count).toBe(b.glowMesh.count);expect(Array.from(a.mesh.instanceMatrix.array)).toEqual(Array.from(b.mesh.instanceMatrix.array));expect(Array.from(a.mesh.instanceColor!.array)).toEqual(Array.from(b.mesh.instanceColor!.array));}
 expect(closure).toHaveBeenCalledTimes(1);closure.mockClear();a.start(event);a.step(2.9,cam);a.reset();a.step(.3,cam);expect(closure).not.toHaveBeenCalled();a.start(event);a.step(4,cam);expect(closure).not.toHaveBeenCalled();}finally{a.dispose();b.dispose();}
});
