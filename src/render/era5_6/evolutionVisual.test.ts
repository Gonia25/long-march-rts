import {describe,it,expect} from "vitest";
import { readFileSync } from "node:fs";
import {DataRegistry} from "../../sim/data/registry";
import {DATA_FILE_NAMES,fileNameToBundleKey,type DataBundleInput} from "../../sim/data/files";
import {createSimWorld,spawnBuilding} from "../../sim/worldState";
import {encodeLmr1Snapshot} from "../../sim/simWorker";
import {encodeRenderSnapshot,decodeRenderSnapshot,encodeDecodedSnapshot} from "../snapshot";
import {BuildingInstances} from "../age1/buildingInstances";
import {evolutionVisualKey,evolutionRegistryKey} from "./evolutionVisual";
function fixture() {
 const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[fileNameToBundleKey(name),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
 const world=createSimWorld({seed:7,playerCount:2,registry});
 const typeIndex=registry.buildings.findIndex(b=>b.id==="farm_plot");
 const slot=spawnBuilding(world,{owner:1,typeIndex,tileX:4,tileY:5,hp:250}); world.buildings.buildProgress[slot]=65536;
 return world;
}
describe("documented visual evolution routing",()=>{
 it("selects only documented age thresholds",()=>{
  expect(evolutionVisualKey("farm_plot",12)).toBeUndefined();
  expect(evolutionVisualKey("farm_plot",13)).toBe("farm_plot::evolution::5");
  expect(evolutionVisualKey("field_clinic",13)).toBeUndefined();
  expect(evolutionVisualKey("field_clinic",14)).toBe("field_clinic::evolution::5");
  expect(evolutionVisualKey("field_clinic",16)).toBe("field_clinic::evolution::6");
  expect(evolutionVisualKey("home_base",18)).toBeUndefined();
  expect(evolutionVisualKey("farm_plot")).toBeUndefined();
  expect(evolutionRegistryKey("farm_plot",5)).toBe("farm_plot::evolution::5");
 });
 it("round-trips owner age through the worker and replay codecs without changing stride",()=>{
  const world=fixture();world.players.age[1]=1;
  const legacy=encodeLmr1Snapshot(world);
  expect(decodeRenderSnapshot(legacy).buildings[0]?.ownerAge).toBeUndefined();
  world.players.age[1]=14;
  const next=encodeLmr1Snapshot(world);
  expect(next.byteLength).toBe(legacy.byteLength);
  const decoded=decodeRenderSnapshot(next);
  expect(decoded.buildings[0]?.ownerAge).toBe(14);
  expect(new Uint8Array(encodeRenderSnapshot(world))).toEqual(new Uint8Array(next));
  expect(new Uint8Array(encodeDecodedSnapshot(decoded))).toEqual(new Uint8Array(next));
  // Existing padded record decodes identically apart from its reserved byte.
  const prev=new Uint8Array(legacy), later=new Uint8Array(next);
  expect(later.map((x,i)=>x===prev[i]?0:1).reduce((a,b)=>a+b,0)).toBe(1);
 });
 it("invalidates retained placement on owner-age transition alone",()=>{
  const world=fixture();world.players.age[1]=12;
  const placements=new BuildingInstances(), plan: []=[];
  const old=decodeRenderSnapshot(encodeLmr1Snapshot(world));
  expect(placements.changed(old,plan)).toBe(true);
  expect(placements.changed(old,plan)).toBe(false);
  world.players.age[1]=13;
  expect(placements.changed(decodeRenderSnapshot(encodeLmr1Snapshot(world)),plan)).toBe(true);
  world.players.age[1]=1;
  const rewind=decodeRenderSnapshot(encodeLmr1Snapshot(world));
  expect(placements.changed(rewind,plan)).toBe(true);
  expect(placements.changed(rewind,plan)).toBe(false);
 });
});
