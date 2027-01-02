import {describe,expect,it} from "vitest";
import * as THREE from "three";
import {BuildingAftermath} from "./buildingAftermath";
import {shellSettleAmount,BUILDING_SETTLE,buildingWear,BUILDING_WEAR,collapseDressing} from "./buildingWear";
import {createAge1BuildingMaterial} from "./age1/material";
import {createEraBuildingMaterial,eraDepth} from "./era2/masonryMaterial";
import {SCALE} from "../sim/math/fixed";
import type {RenderCatalog,RenderSnapshot,SnapshotBuilding} from "./types";
import {applyFogToSnapshot} from "./visibleSnapshot";
const ids=["dwelling","castle_keep","concrete_wall","armor_foundry","energy_wall","farm_plot"];
const catalog={buildingIdByTypeIndex:ids,buildings:ids.map((id,i)=>({id,age:[1,6,9,10,14,1][i],category:"structure",footprintW:i===2||i===4?1:3,footprintH:i===2||i===4?1:3}))} as unknown as RenderCatalog;
const row=(i:number,slot=i+1,x=10,z=10,owner=1):SnapshotBuilding=>({slot,owner,typeIndex:i,ownerAge:catalog.buildings[i]!.age,flags:0,tileX:x,tileY:z,hp:100,hpMax:100,buildProgress:SCALE});
const snap=(tick:number,buildings:SnapshotBuilding[],loss?:number[]):RenderSnapshot=>({tick,buildings,entities:[],resources:[],playerCivIndex:[0,1],...(loss?{destroyedBuildings:new Set(loss)}:{})});
function lens(x=11,z=11){const c=new THREE.OrthographicCamera(-12,12,12,-12,.1,100);c.position.set(x,18,z+18);c.lookAt(x,0,z);c.updateMatrixWorld(true);return c;}
const fog=new Uint8Array(64*64).fill(2);
function step(layer:BuildingAftermath,c:THREE.Camera,n=14){for(let i=0;i<n;i++)layer.update(.05,c);}
function matrices(layer:BuildingAftermath){return Array.from(layer.mesh.instanceMatrix.array.slice(0,layer.mesh.count*16));}
describe("continuous visible building wear",()=>{
 it("starts from exact undamaged pose, grows by material, and returns exactly after repair",()=>{
  for(const skin of ["wood","stone","concrete","armor"] as const){
    const sequence=[0,.18,.35,.42,.60,.8,.99,1,.99,.8,.60,.42,.35,.18,0].map(w=>shellSettleAmount(w,skin,4));
    expect(sequence).toEqual(sequence.slice().reverse());
    expect(sequence[0]).toBe(0);
    for(let i=1;i<=7;i++)expect(sequence[i]).toBeGreaterThanOrEqual(sequence[i-1]!);
    expect(sequence[7]).toBeGreaterThan(.1);
  }
  expect(shellSettleAmount(1,"wood",4)).toBeGreaterThan(shellSettleAmount(1,"stone",4));
  expect(shellSettleAmount(1,"stone",4)).toBeGreaterThan(shellSettleAmount(1,"armor",4));
  for(const size of [1,7])expect(shellSettleAmount(1,"stone",size)).toBe(0);
  expect(shellSettleAmount(1,"energy",4)).toBe(0);
  expect(shellSettleAmount(1,"earth",4)).toBe(0);
  const a=row(1);
  expect(buildingWear({...a,hp:100},"castle_keep",1,{footprintW:3,footprintH:3})).toBe(1);
 });
 it("collapse particles distinguish material and never blanket non-burning sites with smoke",()=>{
  const types=["dwelling","castle_keep","concrete_wall","armor_foundry","energy_wall","farm_plot"];
  for(let i=0;i<types.length;i++){
    const intact=collapseDressing(row(i),types[i]!);
    expect(intact.smoke).toBe(0);expect(intact.embers).toBe(0);
    const critical=collapseDressing({...row(i),hp:12},types[i]!);
    expect(critical.smoke).toBe(i===0||i===3?1:0);
    expect(critical.solid).toBe(i!==4&&i!==5);
    expect(critical.alloy).toBe(i===3?3:0);
    expect(critical.splinters).toBe(i===0?3:0);
  }
  expect(collapseDressing(row(2),"concrete_wall").dust).toBeGreaterThan(collapseDressing(row(3),"armor_foundry").dust);
 });
 it("uses the identical native-HP transform in the colour and both depth variants",()=>{
  const hearth=createAge1BuildingMaterial(),m=createEraBuildingMaterial(hearth,"/");
  try{
   expect(m.vertexShader.includes(BUILDING_SETTLE)).toBe(true);
   const staticDepth=eraDepth(m,false),moving=eraDepth(m,true);
   expect(staticDepth).not.toBe(moving);expect(eraDepth(m,false)).toBe(staticDepth);
   for(const depth of [staticDepth,moving]){
    const shader={uniforms:{},vertexShader:"#include <begin_vertex>",fragmentShader:""};
    depth.onBeforeCompile(shader as never,{} as never);
    expect(shader.vertexShader.includes(BUILDING_SETTLE)).toBe(true);
    expect(shader.vertexShader.includes("attribute vec4 instanceTeamColor")).toBe(true);
   }
   expect(BUILDING_WEAR).toContain("Concrete loses powdery flakes");
  }finally{m.dispose();hearth.dispose();}
 });
});
describe("observer-confirmed cosmetic building aftermath",()=>{
 it.each([0,1,2,3,5])("%i only yields a bounded physical site after a genuine visible removal",i=>{
  const a=new BuildingAftermath(),c=lens(),b=row(i);
  try{
   a.observe(snap(1,[b]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(2,[{...b,hp:20}]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(3,[],[b.slot]),catalog,fog,64);step(a,c);
   expect(a.instanceCount()).toBeGreaterThan(0);expect(a.instanceCount()).toBeLessThanOrEqual(13);
   expect(a.drawCalls()).toBe(1);expect(a.triangles()).toBeLessThan(400);
   const m=matrices(a);expect(m.every(Number.isFinite)).toBe(true);
   a.observe(snap(260,[]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
  }finally{a.dispose();}
 });
 it("keeps precise observer boundaries: unseen loss, missing proof, incomplete state, replacement and energy dissipation produce no solid art",()=>{
  const a=new BuildingAftermath(),c=lens(),b=row(1);
  try{
   a.observe(snap(1,[b]),catalog,fog,64);
   const unseen=new Uint8Array(fog.length);
   const hidden=applyFogToSnapshot(snap(2,[]),unseen,64,0,snap(1,[b]));
   expect(hidden.destroyedBuildings?.size).toBe(0);
   a.observe(hidden,catalog,unseen,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(3,[b]),catalog,fog,64);
   a.observe(snap(4,[]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(5,[{...b,buildProgress:SCALE/2}]),catalog,fog,64);
   a.observe(snap(6,[],[b.slot]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(7,[b]),catalog,fog,64);
   a.observe(snap(8,[{...b,tileX:15}], [b.slot]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
   const energy=row(4);
   a.observe(snap(9,[energy]),catalog,fog,64);
   a.observe(snap(10,[],[energy.slot]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(11,[b]),catalog,fog,64);
   a.observe(snap(12,[],[b.slot]),catalog,undefined,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(13,[b]),catalog,undefined,64);
   a.observe(snap(14,[],[b.slot]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
  }finally{a.dispose();}
 });
 it("retires the exact site immediately on fog loss or overlapping new foundation, with no reset ghost",()=>{
  const a=new BuildingAftermath(),c=lens(),b=row(3);
  try{
   a.observe(snap(1,[b]),catalog,fog,64);
   a.observe(snap(2,[],[b.slot]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBeGreaterThan(0);
   const unseen=fog.slice();unseen[10*64+10]=0;
   a.observe(snap(3,[]),catalog,unseen,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snap(4,[b]),catalog,fog,64);
   a.observe(snap(5,[],[b.slot]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBeGreaterThan(0);
   a.observe(snap(6,[{...row(0,900,11,10),buildProgress:SCALE/4}]),catalog,fog,64);step(a,c);expect(a.instanceCount()).toBe(0);
   a.reset();expect(a.instanceCount()).toBe(0);
  }finally{a.dispose();}
 });
 it("uses distinct physical aspect ratios and colors with deterministic repetition",()=>{
  const capture=(i:number)=>{
   const a=new BuildingAftermath(),c=lens(),b=row(i,3);
   try{a.observe(snap(1,[b]),catalog,fog,64);a.observe(snap(2,[],[b.slot]),catalog,fog,64);step(a,c);
    return {matrix:matrices(a),colors:Array.from(a.mesh.instanceColor?.array.slice(0,a.mesh.count*3)??[])};
   }finally{a.dispose();}
  };
  const wood=capture(0),stone=capture(1),metal=capture(3),earth=capture(5);
  expect(capture(0)).toEqual(wood);
  expect(wood.matrix).not.toEqual(stone.matrix);expect(stone.matrix).not.toEqual(metal.matrix);
  expect(metal.matrix).not.toEqual(earth.matrix);expect(wood.colors).not.toEqual(metal.colors);
 });
 it("never allocates an unbounded ruined city or offscreen draw",()=>{
  const a=new BuildingAftermath(),c=lens(30,30),rows=Array.from({length:360},(_,i)=>row(1,100+i,1+3*(i%20),1+3*Math.floor(i/20)));
  try{a.observe(snap(1,rows),catalog,fog,64);a.observe(snap(2,[],rows.map(b=>b.slot)),catalog,fog,64);step(a,c);
    expect(a.instanceCount()).toBeLessThanOrEqual(336);expect(a.drawCalls()).toBeLessThanOrEqual(1);
    step(a,lens(500,500));expect(a.drawCalls()).toBe(0);
  }finally{a.dispose();}
 });
});
