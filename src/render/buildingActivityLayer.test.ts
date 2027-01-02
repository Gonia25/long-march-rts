import {describe,expect,it} from "vitest";
import * as THREE from "three";
import {BuildingActivity} from "../sim/world/buildingActivity";
import {SCALE} from "../sim/math/fixed";
import {BuildingActivityLayer} from "./buildingActivityLayer";
import type {RenderCatalog,RenderSnapshot,SnapshotBuilding} from "./types";
const ids=["home_base","supply_outpost","granary_silo","timber_yard","farm_plot","war_camp","sling_grounds","cartwright_pit","sanctuary","armor_foundry","airfield","power_plant","cyber_foundry","research_hall","dockyard","corral_stables","mercenary_guild","water_well"];
const ageOf=(i:number)=>i===12?14:i===13||i===16?4:i===14?2:i===15?3:i>=9?10:1;
const catalog={buildings:ids.map((id,i)=>({id,age:ageOf(i),category:"economic",footprintW:i===0||i===9||i===10||i===12?4:i>=13?3:2,footprintH:i===0||i===9||i===10||i===12?4:i>=13?3:2})),buildingIdByTypeIndex:ids} as unknown as RenderCatalog;
const building=(i:number,x=0,z=0):SnapshotBuilding=>({slot:i,typeIndex:i,owner:0,ownerAge:ageOf(i),tileX:x,tileY:z,hp:100,hpMax:100,flags:0,buildProgress:SCALE});
const snapshot=(tick:number,buildings:SnapshotBuilding[],activity:number[]=[]):RenderSnapshot=>({tick,buildings,entities:[],resources:[],playerCivIndex:[0],buildingActivity:Int32Array.from(activity)});
function lens(x=0,z=0){const c=new THREE.OrthographicCamera(-12,12,12,-12,.1,100);c.position.set(x,18,z+18);c.lookAt(x,0,z);c.updateMatrixWorld(true);return c;}
function matrices(layer:BuildingActivityLayer){return layer.group.children.flatMap(m=>{const mesh=m as THREE.InstancedMesh;return Array.from(mesh.instanceMatrix.array.slice(0,mesh.count*16));});}
function step(layer:BuildingActivityLayer,c:THREE.Camera,n=5){for(let i=0;i<n;i++)layer.update(.05,c);}
describe("native building physical activity",()=>{
 it.each([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16])("building %i only moves the intended equipment when an actual cue is observed",i=>{
  const a=new BuildingActivityLayer(),b=new BuildingActivityLayer(),c=lens(),row=building(i);
  try{
   a.observe(snapshot(1,[row]),catalog);b.observe(snapshot(1,[row]),catalog);step(a,c);step(b,c);
   expect(a.instanceCount()).toBeGreaterThan(0);expect(a.drawCalls()).toBeLessThanOrEqual(3);
   expect(matrices(a)).toEqual(matrices(b));
   const native=i===0?BuildingActivity.Training:i<=3?BuildingActivity.Deposit:i===4?BuildingActivity.FarmWork:i===11?BuildingActivity.Power:i===13?BuildingActivity.Research:i===14?BuildingActivity.Deposit:BuildingActivity.Training;
   a.observe(snapshot(2,[row],[i,native,i===3?4:1]),catalog);
   b.observe(snapshot(2,[row]),catalog);
   step(a,c,4);step(b,c,4);
   // Airfield lighting is a real colour change, and the same apron
   // shutters rise visibly. Other cases move pinned physical parts.
   expect(matrices(a)).not.toEqual(matrices(b));
   if(i===2)expect(a.instanceCount()-b.instanceCount()).toBe(4);
   else if(i===3)expect(a.instanceCount()-b.instanceCount()).toBe(1);
   else expect(a.instanceCount()).toBe(b.instanceCount());
  }finally{a.dispose();b.dispose();}
 });
 it.each([5,6,7,9,10,11,12,13,14,15,16])("retained age-18 building %i keeps meaningful native activity through its actual variant",i=>{
  const a=new BuildingActivityLayer(),b=new BuildingActivityLayer(),c=lens(),row={...building(i),ownerAge:18};
  try{
   a.observe(snapshot(1,[row]),catalog);b.observe(snapshot(1,[row]),catalog);step(a,c);step(b,c);
   expect(a.instanceCount()).toBeGreaterThan(0);expect(matrices(a)).toEqual(matrices(b));
   const native=i===11?BuildingActivity.Power:i===13?BuildingActivity.Research:i===14?BuildingActivity.Deposit:BuildingActivity.Training;
   a.observe(snapshot(2,[row],[i,native,1]),catalog);b.observe(snapshot(2,[row]),catalog);step(a,c,5);step(b,c,5);
   expect(matrices(a)).not.toEqual(matrices(b));expect(a.drawCalls()).toBeLessThanOrEqual(3);
  }finally{a.dispose();b.dispose();}
 });
 it("does not animate a hidden or destroyed building, does not replay a missed deposit",()=>{
  const a=new BuildingActivityLayer(),c=lens(),row=building(1);
  try{
   a.observe(snapshot(1,[row],[1,BuildingActivity.Deposit,1]),catalog);step(a,c);
   expect(a.instanceCount()).toBeGreaterThan(0);
   a.observe(snapshot(2,[]),catalog);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snapshot(3,[row]),catalog);step(a,c);
   const idle=matrices(a),d=lens(100,100);a.observe(snapshot(4,[row],[1,BuildingActivity.Deposit,1]),catalog);step(a,d,30);
   a.update(.05,c);expect(matrices(a)).toEqual(idle);
   a.observe(snapshot(5,[{...row,buildProgress:SCALE/2}]),catalog);step(a,c);expect(a.instanceCount()).toBe(0);
  }finally{a.dispose();}
 });
 it("uses at most three shared draws and culls a large offscreen city",()=>{
  const a=new BuildingActivityLayer(),c=lens(),rows=Array.from({length:500},(_,i)=>({...building(1,100+(i%20)*3,100+Math.floor(i/20)*3),slot:i+1000}));
  try{a.observe(snapshot(1,rows),catalog);step(a,c);expect(a.instanceCount()).toBe(0);
    a.observe(snapshot(2,[building(1),...rows]),catalog);step(a,c);
    expect(a.instanceCount()).toBe(12);expect(a.drawCalls()).toBe(2);expect(a.triangles()).toBeLessThan(400);
  }finally{a.dispose();}
 });
 it.each([2,5,9,13,18])("dock age %i louvres only on ship queue or credited food",age=>{
  const a=new BuildingActivityLayer(),c=lens(),row={...building(14),ownerAge:age};
  const parts=()=>{const m=a.group.children.find(x=>x.name==="Building activity/box") as THREE.InstancedMesh;return Array.from(m.instanceMatrix.array.slice((m.count-4)*16,m.count*16));};
  try{a.observe(snapshot(1,[row]),catalog);step(a,c);const idle=parts(),n=a.instanceCount();
   a.observe(snapshot(2,[row],[14,BuildingActivity.Research,0]),catalog);step(a,c);expect(parts()).toEqual(idle);
   a.observe(snapshot(3,[row],[14,BuildingActivity.Deposit,4]),catalog);step(a,c,4);expect(parts()).toEqual(idle);
   a.observe(snapshot(4,[row],[14,BuildingActivity.Training,0]),catalog);step(a,c,5);expect(parts()).not.toEqual(idle);expect(a.instanceCount()).toBe(n);
   a.observe(snapshot(5,[row]),catalog);step(a,c,25);expect(parts()).toEqual(idle);
   a.observe(snapshot(6,[row],[14,BuildingActivity.Deposit,1]),catalog);step(a,c,4);expect(parts()).not.toEqual(idle);
   step(a,c,25);expect(parts()).toEqual(idle);expect(a.drawCalls()).toBeLessThanOrEqual(3);
  }finally{a.dispose();}
 });
 it.each([9,12,13,16,18])("farm age %i advances fitted modules only from actual harvest activity",age=>{
  const a=new BuildingActivityLayer(),c=lens(),row={...building(4),ownerAge:age};
  try{a.observe(snapshot(1,[row]),catalog);step(a,c);const idle=matrices(a);expect(a.instanceCount()).toBe(4);
   a.observe(snapshot(2,[row],[4,BuildingActivity.Training,0]),catalog);step(a,c);expect(matrices(a)).toEqual(idle);
   a.observe(snapshot(3,[row],[4,BuildingActivity.Deposit,1]),catalog);step(a,c);expect(matrices(a)).toEqual(idle);
   a.observe(snapshot(4,[row],[4,BuildingActivity.FarmWork,0]),catalog);step(a,c,8);const moving=matrices(a);expect(moving).not.toEqual(idle);expect(a.instanceCount()).toBe(4);
   a.observe(snapshot(5,[row],[4,BuildingActivity.FarmWork,0]),catalog);step(a,c,8);expect(matrices(a)).not.toEqual(moving);
   a.observe(snapshot(6,[row]),catalog);step(a,c,28);const settled=matrices(a);step(a,c,10);expect(matrices(a)).toEqual(settled);
   expect(a.drawCalls()).toBeLessThanOrEqual(3);
   a.observe(snapshot(7,[]),catalog);step(a,c);expect(a.instanceCount()).toBe(0);
   a.observe(snapshot(8,[row]),catalog);step(a,c);expect(matrices(a)).toEqual(idle);
  }finally{a.dispose();}
 });
 it.each([2,9,12])("well age %i advances only on genuine own well work",age=>{
  const a=new BuildingActivityLayer(),c=lens(),row={...building(17),ownerAge:age};
  try{a.observe(snapshot(1,[row]),catalog);step(a,c);const idle=matrices(a);expect(a.instanceCount()).toBe(age===2?3:5);
   a.observe(snapshot(2,[row],[17,BuildingActivity.Training,0]),catalog);step(a,c);expect(matrices(a)).toEqual(idle);
   a.observe(snapshot(3,[row],[17,BuildingActivity.Deposit,2]),catalog);step(a,c);expect(matrices(a)).toEqual(idle);
   a.observe(snapshot(4,[row],[17,BuildingActivity.WellWork,0]),catalog);step(a,c,8);expect(matrices(a)).not.toEqual(idle);expect(a.drawCalls()).toBeLessThanOrEqual(3);
   a.observe(snapshot(5,[row]),catalog);step(a,c,28);const settled=matrices(a);step(a,c,10);expect(matrices(a)).toEqual(settled);
   a.observe(snapshot(6,[]),catalog);step(a,c);expect(a.instanceCount()).toBe(0);
  }finally{a.dispose();}
 });
});
