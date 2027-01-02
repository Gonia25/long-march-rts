import {describe,it,expect} from "vitest";
import {buildEraUnitKit} from ".";
import {ORNAMENT_MOTION,ORNAMENT_LIGHT} from "./ornamentMotion";
import {readFileSync} from "node:fs";
import {BufferAttribute} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {enqueueCommand} from "../../sim/worldState";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {decodeRenderSnapshot} from "../snapshot";
import {MarchPoses} from "../marchPoses";
import {marchRig} from "../marchRig";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);

describe("two exclusive source-only recon glints",()=>{
 it("binds existing fitted lens and case surfaces independently; preserves their original rim and panel tags",()=>{
   for(const [id,tag,main,other] of [["sensor_drone",-109,-119,-110],["recon_satellite",-110,-118,-109]] as const){
     const kit=buildEraUnitKit(id);
     try{
       for(const g of [kit.close,kit.combat]){
         const m=g.getAttribute("marchMotion"),p=g.getAttribute("position");
         const indices=Array.from({length:m.count},(_,i)=>i),selected=indices.filter(i=>m.getZ(i)===tag);
         expect(selected.length,id).toBeGreaterThanOrEqual(3);
         expect(indices.filter(i=>m.getZ(i)===main).length,id).toBeGreaterThan(3);
         expect(indices.some(i=>m.getZ(i)===other),id).toBe(false);
         const minX=Math.min(...selected.map(i=>p.getX(i))),maxX=Math.max(...selected.map(i=>p.getX(i)));
         expect(maxX-minX,id).toBeLessThan(.27);
       }
       const sm=kit.strategic.getAttribute("marchMotion");expect(Array.from({length:sm.count},(_,i)=>sm.getZ(i)).some(t=>t===tag)).toBe(false);
     }finally{for(const g of Object.values(kit))g.dispose();}
   }
 });
 it.each(["sensor_drone","recon_satellite"])("%s glint receives real turning and settles after a native move",id=>{
   const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:18,endAge:18,mapSizeId:"tiny"}}),world=rt.world;
   const slot=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31)}),rig=marchRig(id),poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4);
   let peak=0,last=0,moved=0;
   for(let n=0;n<75;n++){
     const packet=serializeSnapshot(rt),snap=decodeRenderSnapshot(packet.snapshot),row=snap.entities.find(x=>x.slot===slot)!;
     poses.begin(snap.tick);poses.observe(row,rig);poses.write(row,snap.tick,native,0,"legacy",true,0,rig);
     last=Math.abs(native.getX(0));peak=Math.max(peak,last);if(last>.015)moved++;
     expect(new Uint8Array(serializeSnapshot(rt).snapshot)).toEqual(new Uint8Array(packet.snapshot));
     if(n===0)enqueueCommand(world,{type:"move",playerId:0,tick:world.tick,entityIds:[slot],x:fx(31),y:fx(31)});
     if(n===20)enqueueCommand(world,{type:"move",playerId:0,tick:world.tick,entityIds:[slot],x:fx(31),y:fx(34)});
     stepDawnRuntime(rt,"none");
   }
   expect(peak).toBeGreaterThan(.05);expect(moved).toBeGreaterThan(1);expect(last).toBeLessThan(.015);
   console.log("RECON_SURFACE_NATIVE",JSON.stringify({id,peak,moved,last}));
 });
 it("uses existing observed source bank only; bounded and no terminal shimmer",()=>{
   const src=ORNAMENT_MOTION.slice(ORNAMENT_MOTION.indexOf("tag==-109."),ORNAMENT_MOTION.indexOf("tag<=-101."));
   expect(src).toContain("falling?0.:clamp(instanceMarch.x,-.4,.4)");expect(src).not.toContain("uMarchTime");
   const light=ORNAMENT_LIGHT.slice(ORNAMENT_LIGHT.indexOf("if (marchMotion.z==-109."),ORNAMENT_LIGHT.indexOf("} else if (marchMotion.z==-111."));
   expect(light.length).toBeGreaterThan(80);
   expect(light).toContain("instanceMarch.w<0.?0.:smoothstep");expect(light).not.toContain("uMarchTime");
 });
});
