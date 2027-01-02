import { describe, expect, it } from "vitest";
import { Vector3, type BufferGeometry, type Matrix4 } from "three";
import buildings from "../../../data/buildings.json";
import civilizations from "../../../data/civilizations.json";
import { parseFootprint } from "../../sim/world/dataAccess";
import { isArchitectureSetId } from "../renderConfig";
import type { SnapshotBuilding } from "../types";
import { createAge1BuildingMaterial } from "../age1/material";
import { buildEraBuilding, createEraBuildingMaterial, EraWallLayout, hasEraBuilding } from "./architecture";
import { EVOLUTION_VISUAL_MIN_AGE } from "../era5_6/evolutionVisual";

const traditions=[...new Set(civilizations.map(c=>c.architecture_set))].filter(isArchitectureSetId);

function geometryCheck(g:BufferGeometry,w:number,d:number):void {
  const label=g.name;
  const {min,max}=g.boundingBox!;
  expect(Math.max(-min.x,max.x),label).toBeLessThanOrEqual(w*.5+.00001);
  expect(Math.max(-min.z,max.z),label).toBeLessThanOrEqual(d*.5+.00001);
  expect(min.y,label).toBeLessThan(.05);
  expect(max.y,label).toBeGreaterThan(.7);
  const p=g.getAttribute("position"),n=g.getAttribute("normal"),mask=g.getAttribute("teamMask");
  expect(p.array.every(Number.isFinite),label).toBe(true);
  expect(mask.array.some(value=>value>0),label).toBe(true);
  expect(mask.array.some(value=>value===0),label).toBe(true);
  for(const key of ["normal","color","uv","craftUv","finish","teamMask"]){
    expect(g.getAttribute(key).count,label).toEqual(p.count);
  }
  expect(g.getAttribute("craftUv")).toBe(g.getAttribute("uv"));
  expect(g.index!.array.every(i=>i<p.count),label).toBe(true);
  expect(g.userData.shadowCount,label).toBeGreaterThan(0);
  expect(g.userData.shadowCount,label).toBeLessThanOrEqual(g.index!.count);
  expect(g.userData.shadowCount%3,label).toBe(0);

  const a=new Vector3(),b=new Vector3(),c=new Vector3(),N=new Vector3();
  const ix=g.index!.array;
  for(let i=0;i<ix.length;i+=3){
    a.fromBufferAttribute(p,ix[i]!);
    b.fromBufferAttribute(p,ix[i+1]!).sub(a);
    c.fromBufferAttribute(p,ix[i+2]!).sub(a);
    b.cross(c);
    if(b.lengthSq()<1e-12 || b.dot(N.fromBufferAttribute(n,ix[i]!))<0){
      throw new Error(label+" has a degenerate or reversed face at "+i/3);
    }
  }
}

describe("painted architecture in the playable renderer",()=>{
  it("has an explicit shell for every later building and leaves Hearth routing intact",()=>{
    expect(traditions).toHaveLength(6);
    for(const b of buildings)expect(hasEraBuilding(b.id),b.id).toBe(b.age>1);
    expect(hasEraBuilding("toString")).toBe(false);
    expect(()=>buildEraBuilding("farm_plot",2,2,"Hearth-Timber")).toThrow("Unknown");
  });

  it.each(traditions)("aqueduct alone has its three independently finished falls and receiving pools in %s",region=>{
    for(const b of buildings){
      if(!hasEraBuilding(b.id)) continue;
      const {w,h}=parseFootprint(b.footprint),kit=buildEraBuilding(b.id,w,h,region);
      for(const g of [kit.close,kit.combat]){
        const finish=g.getAttribute("finish");
        const count=(id:number)=>{let n=0;for(let i=0;i<finish.count;i++)if(finish.array[i*2]===id)n++;return n;};
        const actual=b.id==="wonder_grand_aqueduct";
        expect(count(44),b.id).toBe(actual?12:0);expect(count(45),b.id).toBe(actual?12:0);
        if(actual){expect(count(20)).toBe(0);expect(count(21)).toBeGreaterThan(0);}
      }
      kit.close.dispose();kit.combat.dispose();
    }
  });
  it.each(traditions)("preserves placement, mesh and cost constraints in %s",region=>{
    let combat=0,close=0;
    for(const b of buildings){
      const {w,h}=parseFootprint(b.footprint);
      const eras:(number|undefined)[]=b.age>1?[undefined]:[];
      if(EVOLUTION_VISUAL_MIN_AGE[b.id]!==undefined)eras.push(5,6);
      for(const era of eras){
        const kit=buildEraBuilding(b.id,w,h,region,era);
        expect(kit.strategic).toBe(kit.combat);
        for(const g of [kit.combat,kit.close])geometryCheck(g,w,h);
        expect(kit.combat.index!.count,b.id).toBeLessThan(kit.close.index!.count);
        if(b.id.endsWith("_wall")){
          expect(kit.combat.index!.count/3,b.id).toBeLessThanOrEqual(64);
          expect(kit.close.index!.count/3,b.id).toBeLessThanOrEqual(100);
        }
        combat+=kit.combat.index!.count/3;
        close+=kit.close.index!.count/3;
      }
    }
    // The sum includes each of the two evolution variants of both buildings.
    expect(combat).toBeLessThan(9_600);
    expect(close).toBeLessThan(22_500);
  });

  it("keeps era lighting in sync while owning and disposing its own fallback",()=>{
    const home=createAge1BuildingMaterial(false,true);
    const mat=createEraBuildingMaterial(home,"/");
    expect(mat.uniforms.uAtlas).not.toBe(home.uniforms.uAtlas);
    for(const name of ["uPulse","uTime","uSunDir","uFlags","uHasFlags"]){
      expect(mat.uniforms[name]).toBe(home.uniforms[name]);
    }
    let released=false;
    mat.uniforms.uAtlas!.value.addEventListener("dispose",()=>{released=true;});
    mat.dispose();
    expect(released).toBe(true);
    home.dispose();
  });
});

function wall(slot:number,tileX:number,tileY:number,typeIndex=0,owner=0):SnapshotBuilding {
  return {slot,owner,typeIndex,tileX,tileY,flags:0,hp:10,hpMax:10,buildProgress:65536};
}
const ends=(m:Matrix4)=>[-.5,.5].map(x=>new Vector3(x,1,0).applyMatrix4(m).toArray());

describe("manufactured walls",()=>{
  const ids=["stone_wall","concrete_wall","energy_wall"];
  it.each(ids)("meets straight, diagonal and corner sections of %s at level joints",id=>{
    const row=new EraWallLayout();
    const cells=[[1,1],[2,1],[3,1],[3,2],[4,3]].map(([x,z],i)=>wall(i,x!,z!,ids.indexOf(id)));
    row.prepare(cells,ids);
    let previous=ends(row.get(id,0)!.panels[0]!);
    for(let i=1;i<cells.length;i++){
      const current=ends(row.get(id,i)!.panels[0]!);
      expect(current.some(point=>previous.some(last=>point.every((v,j)=>last[j]===v)))).toBe(true);
      expect(current.every(point=>point[1]===1)).toBe(true);
      previous=current;
    }
  });
  it("uses only directly visible sections of this owner and material",()=>{
    const row=new EraWallLayout(),first=wall(3,2,2);
    row.prepare([first,wall(5,2,1,1),wall(8,2,3,0,1)],ids);
    const horizontal=ends(row.get(ids[0]!,3)!.panels[0]!);
    expect(horizontal.every(p=>p[2]===2.5)).toBe(true);
    row.prepare([first,wall(8,2,3)],ids);
    expect(ends(row.get(ids[0]!,3)!.panels[0]!).every(p=>p[0]===2.5)).toBe(true);
    row.prepare([first],ids);
    expect(row.get(ids[0]!,8)).toBeUndefined();
    expect(ends(row.get(ids[0]!,3)!.panels[0]!)).toEqual(horizontal);
  });
});
