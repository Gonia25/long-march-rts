import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import buildings from "../../../data/buildings.json";
import civilizations from "../../../data/civilizations.json";
import { parseFootprint } from "../../sim/world/dataAccess";
import { isArchitectureSetId } from "../renderConfig";
import { buildEraBuilding, retainedStyle } from "./architecture";
import { capitalVisualKey } from "./capitals";
import { buildingStyle } from "./buildingStyle";
import { evolutionVisualKey } from "../era5_6/evolutionVisual";
import { createAge1BuildingMaterial } from "../age1/material";
import { eraDepth, createEraBuildingMaterial } from "./masonryMaterial";
import { Motion, S } from "./masonry";
import { Interior } from "./interior";

const traditions=[...new Set(civilizations.map(c=>c.architecture_set))].filter(isArchitectureSetId);

describe("retained buildings",()=>{
  it("uses only the age visible in the snapshot and defers to the civic and hydroponic kits",()=>{
    for(const {id,age} of buildings){
      for(const absent of [undefined,0,1,NaN,age,age-.5,19])expect(retainedStyle(id,absent)).toBeUndefined();
      for(let a=1;a<=18;a++){
        if(capitalVisualKey(id,a) || evolutionVisualKey(id,a))expect(retainedStyle(id,a)).toBeUndefined();
      }
    }
    expect(retainedStyle("farm_plot",8)).toBe(8);
    expect(retainedStyle("granary_silo",18)).toBe(18);
    expect(retainedStyle("constructor",4)).toBeUndefined();
  });

  it("routes every surviving non-landmark to exactly one age kit",()=>{
    const retained=new Set<string>(),civic=new Set<string>(),evolved=new Set<string>();
    for(const {id,age} of buildings){
      for(let a=age+1;a<=18;a++){
        const style=buildingStyle(id,a);
        const expected=id==="palisade_wall" || id.startsWith("wonder_") ||
          ((id==="home_base" || id==="dwelling") && a<=3) ? 0 : 1;
        const choices=[style.retained,style.capital,style.evolutionKey].filter(Boolean).length;
        expect(choices,id+" at "+a).toBe(expected);
        if(style.retained)retained.add(style.key);
        if(style.capital)civic.add(style.key);
        if(style.evolutionKey)evolved.add(style.key);
        expect(buildingStyle(id,a)).toBe(style);
      }
    }
    expect([retained.size,civic.size,evolved.size]).toEqual([449,34,4]);
  });

  it.each(traditions)("keeps every refit in its lot with indexed and CPU-bounded kits in %s",region=>{
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3();
    let count=0;
    for(const def of buildings){
      const {w,h}=parseFootprint(def.footprint);
      let earlier:ArrayLike<number>|undefined;
      for(let age=def.age+1;age<=18;age++){
        const variant=retainedStyle(def.id,age);
        if(!variant)continue;
        count++;
        const kit=buildEraBuilding(def.id,w,h,region,undefined,variant);
        const label=def.id+" at "+age;
        const positions=kit.combat.getAttribute("position").array;
        if(earlier && positions.length===earlier.length && !positions.some((v,i)=>v!==earlier![i])){
          throw Error(label+" has the same silhouette as the previous refit");
        }
        earlier=positions;
        if(kit.strategic!==kit.combat)throw Error(label+" has extra LOD");
        for(const mesh of [kit.combat,kit.close]){
          const {min,max}=mesh.boundingBox!;
          if(Math.max(-min.x,max.x)>w/2+.00001 || Math.max(-min.z,max.z)>h/2+.00001 || min.y>.05){
            throw Error(label+" overhang "+JSON.stringify({min,max}));
          }
          const p=mesh.getAttribute("position"),n=mesh.getAttribute("normal"),index=mesh.index!.array;
          if(mesh.userData.motion){
            const finish=mesh.getAttribute("finish");
            for(let i=0;i<p.count;i++){
              const mode=finish.getX(i)>>5;
              if(mode<2)continue;
              const x=p.getX(i),z=p.getZ(i);
              if(mode===Motion.Spin || mode===Motion.Orbit || mode===Motion.Reverse){
                if(x*x+z*z>Math.min(w,h)**2*.25)throw Error(label+" overhang on rotation");
              }else if(mode===Motion.Breeze && Math.abs(x)+.057>w*.5){
                throw Error(label+" overhang at full sway");
              }
            }
          }
          if(!mesh.getAttribute("teamMask").array.some(v=>v>128))throw Error(label+" missing owner dye");
          const wall=def.id.endsWith("_wall");
          const limit=mesh===kit.combat?(wall?64:530):(wall?100:1100);
          if(index.length/3>limit)throw Error(label+" geometry budget exceeded");
          for(let i=0;i<index.length;i+=3){
            a.fromBufferAttribute(p,index[i]!);
            b.fromBufferAttribute(p,index[i+1]!).sub(a);
            c.fromBufferAttribute(p,index[i+2]!).sub(a);
            b.cross(c);
            if(!(b.lengthSq()>1e-12 && b.dot(normal.fromBufferAttribute(n,index[i]!))>0)){
              throw Error(label+" invalid face "+i/3);
            }
          }
          mesh.dispose();
        }
      }
    }
    expect(count).toBe(449);
  });

  it("shares the clock and disposes the animated shadow program with its colour material",()=>{
    const source=createAge1BuildingMaterial();
    const material=createEraBuildingMaterial(source,"/");
    const depth=eraDepth(material);
    expect(depth.colorWrite).toBe(false);
    expect(eraDepth(material)).toBe(depth);
    const shader={uniforms:{},vertexShader:"#include <begin_vertex>"};
    depth.onBeforeCompile(shader as never,{} as never);
    expect(shader.uniforms).toHaveProperty("uTime",source.uniforms.uTime);
    expect(material.vertexShader).toContain("mat2 orbit");
    expect(shader.vertexShader).toContain("mat2 orbit");
    let released=false;
    depth.addEventListener("dispose",()=>{released=true;});
    material.dispose();
    expect(released).toBe(true);
    source.dispose();
  });

  it("only trims wholly enclosed static faces, including inside tilted and elevated solids",()=>{
    for(const angle of [0,.713]){
      const box=new Interior();
      const local=new Matrix4().makeRotationZ(angle).setPosition(2,7,-.3);
      box.add(local,0,3,0,0,0,2,2,2,1,1);
      const p:number[]=[],f:number[]=[],ix:number[]=[];
      const face=(finish:number,x=.184)=>{
        for(const [a,b] of [[-.152,.051],[x,.056],[.16,1.951]] as const){
          const v=new Vector3(a,b,0).applyMatrix4(local);
          ix.push(p.length/3);
          p.push(v.x,v.y,v.z);
          f.push(finish,255);
        }
      };
      face(S.Metal); // The occluder's own indices must survive.
      face(S.Wood);
      face(S.Banner);
      face(S.Weave);
      face(S.Nucleus);
      face(Motion.Orbit*32+S.Plate);
      face(S.Wood,1.124); // The second vertex stands outside the taper.
      const map=box.prune(p,f,ix)!;
      expect(ix).toEqual(Array.from({length:18},(_,i)=>i));
      expect([...map]).toEqual([0,1,2,65535,65535,65535,...ix.slice(3)]);
    }
  });

  it("carries both capsule phases and opposing Core orbits into the combat and close kits",()=>{
    const region=traditions[0]!;
    const core=buildEraBuilding("wonder_singularity_core",6,6,region);
    const tether=buildEraBuilding("wonder_orbital_elevator",5,5,region);
    for(const tier of ["combat","close"] as const){
      const f=core[tier].getAttribute("finish");
      const codes=new Set(Array.from({length:f.count},(_,i)=>f.getX(i)));
      expect(codes.has(S.Nucleus)).toBe(true);
      for(const mode of [Motion.Orbit,Motion.Reverse]){
        expect([...codes].some(v=>v>>5===mode)).toBe(true);
      }
      const p=tether[tier].getAttribute("position"),finish=tether[tier].getAttribute("finish");
      const phases=new Set<boolean>();
      for(let i=0;i<p.count;i++){
        if(finish.getX(i)>>5===Motion.Capsule)phases.add(p.getY(i)>=1);
      }
      expect(phases.size).toBe(2);
      core[tier].dispose();
      tether[tier].dispose();
    }
  });
});
