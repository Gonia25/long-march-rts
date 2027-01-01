import { Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import buildings from "../../../data/buildings.json";
import civilizations from "../../../data/civilizations.json";
import { parseFootprint } from "../../sim/world/dataAccess";
import { isArchitectureSetId } from "../renderConfig";
import { evolutionVisualKey } from "../era5_6/evolutionVisual";
import { buildCapital, capitalVisualKey } from "./capitals";
import { S } from "./masonry";

const traditions=[...new Set(civilizations.map(c=>c.architecture_set))].filter(isArchitectureSetId);

function validate(g:BufferGeometry,w:number,d:number){
  const {min,max}=g.boundingBox!;
  expect(Math.max(-min.x,max.x),g.name).toBeLessThanOrEqual(w*.5);
  expect(Math.max(-min.z,max.z),g.name).toBeLessThanOrEqual(d*.5);
  expect(min.y,g.name).toBeLessThan(.05);
  expect(max.y,g.name).toBeGreaterThan(.8);
  const p=g.getAttribute("position"),n=g.getAttribute("normal"),mask=g.getAttribute("teamMask");
  expect(p.array.every(Number.isFinite)).toBe(true);
  expect(mask.array.some(v=>v>128)).toBe(true);
  expect(mask.array.some(v=>v===0)).toBe(true);
  expect(g.getAttribute("craftUv")).toBe(g.getAttribute("uv"));
  expect(g.getAttribute("finish").count).toBe(p.count);
  const index=g.index!.array;
  expect(g.userData.shadowCount).toBeGreaterThan(0);
  expect(g.userData.shadowCount).toBeLessThanOrEqual(index.length);
  expect(g.userData.shadowCount%3).toBe(0);
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3();
  for(let i=0;i<index.length;i+=3){
    a.fromBufferAttribute(p,index[i]!);
    b.fromBufferAttribute(p,index[i+1]!).sub(a);
    c.fromBufferAttribute(p,index[i+2]!).sub(a);
    b.cross(c);
    if(!(b.lengthSq()>1e-12) || !(b.dot(normal.fromBufferAttribute(n,index[i]!))>0)){
      throw new Error(g.name+" has an invalid face at triangle "+i/3);
    }
  }
}

describe("Age-specific town centers, homes and fields",()=>{
  it("keeps early, absent and legacy owner ages on the original Hearth path",()=>{
    for(const id of ["home_base","dwelling","farm_plot"]){
      for(const age of [undefined,0,1,2,3,19,NaN])expect(capitalVisualKey(id,age)).toBeUndefined();
      expect(()=>buildCapital(id,2,"Hearth-Timber")).toThrow("No later civic kit");
    }
    expect(capitalVisualKey("war_camp",13)).toBeUndefined();
    expect(capitalVisualKey("field_clinic",16)).toBeUndefined();
  });

  it("changes each civic age after Bronze, while retaining the mechanized farm range",()=>{
    const keys=new Set<string>();
    for(let age=4;age<=18;age++){
      for(const id of ["home_base","dwelling"]){
        const key=capitalVisualKey(id,age);
        expect(key).toBe(id+"::capital::"+Math.ceil(age/3)+([5,6,8,9,11,12,14,15,17,18].includes(age)?"::age"+age:""));
        keys.add(key!);
      }
      const fields=capitalVisualKey("farm_plot",age);
      if(age>=9 && age<=12){
        expect(fields).toBe("farm_plot::mechanized"+(age===9?"":"::age"+age));
        keys.add(fields!);
      }else expect(fields).toBeUndefined();
      expect(!!evolutionVisualKey("farm_plot",age)).toBe(age>=13);
      expect(!!evolutionVisualKey("field_clinic",age)).toBe(age>=14);
    }
    expect(keys.size).toBe(34);
  });

  it.each(traditions)("keeps village silhouettes inside canonical lots in %s",region=>{
    for(const id of ["home_base","dwelling","farm_plot"]){
      const {w,h}=parseFootprint(buildings.find(b=>b.id===id)!.footprint);
      const silhouettes=new Set<string>();
      for(const age of id==="farm_plot"?[9,10,11,12]:Array.from({length:15},(_,i)=>i+4)){
        const kit=buildCapital(id,age,region);
        expect(kit.strategic).toBe(kit.combat);
        const counts=[kit.combat,kit.close].map(g=>{
          validate(g,w,h);
          if(id==="home_base"){
            const finish=g.getAttribute("finish");
            expect(finish.array.some((v,i)=>i%2===0 && v===S.Banner)).toBe(true);
            if([8,9,11,12,14,15,17,18].includes(age))expect(finish.array.some((v,i)=>i%2===0 && v===S.Glass)).toBe(true);
          }
          return g.index!.count/3;
        });
        expect(counts[0]).toBeLessThanOrEqual(id==="home_base"?510:id==="dwelling"?105:180);
        expect(counts[1]).toBeLessThanOrEqual(id==="home_base"?1150:id==="dwelling"?200:410);
        expect(counts[0]).toBeLessThan(counts[1]!);
        silhouettes.add(Array.from(kit.combat.getAttribute("position").array).join(","));
      }
      expect(silhouettes.size).toBe(id==="farm_plot"?4:15);
    }
  });
});
