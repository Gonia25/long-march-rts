import {Group,OrthographicCamera,type InstancedMesh} from "three";
import {describe,expect,it} from "vitest";
import {qualifyReleaseRecipes} from "./recipeRegistry";
import {sampleLocalPose,validLocalSignature,type LocalSignatureRecipe} from "./signatureRecipe";
import {MotifEffects} from "./motifEffects";
const recipe=(id:string):LocalSignatureRecipe=>({id,visual:{name:"Test motif",description:"Local decorative sample",shapeId:"example-"+id,anchor:"source",elements:[
  {kind:"arc",offset:[.1,.12],scale:[.7,.45],rotation:.1,start:.2,span:1.55,width:.04,opacity:.66,palette:"steel"},
  {kind:"bar",offset:[.1,.15],scale:[.43,.5],rotation:.45,start:0,span:1,width:.026,opacity:.48,palette:"warmMetal"}],fadeFraction:.5},
  movement:{name:"Test pose",description:"Bounded local pose sample",gestureId:"gesture-"+id,bodyFamily:"foot",prepare:[.10,.18,.12,-.08],release:[.14,-.27,.14,.13],settle:[.06,-.05,.03,-.05],settleFraction:.8,travelAttenuation:.9,alternateTwist:true}});
const abs=(values:ArrayLike<number>)=>Array.from(values).reduce((a,v)=>a+Math.abs(v),0);
describe("individual authored local signature recipes",()=>{
  it("rejects invalid authored values, duplicate IDs, actual rig mismatch and dormant event signal",()=>{
    const a=recipe("legionary"),b=recipe("halberdier"),invalid=recipe("flint_spearman"),wrong=recipe("trebuchet"),dormant=recipe("elder_prophet"),duplicate=recipe("alloy_phalanx");
    invalid.visual.elements=[{...invalid.visual.elements[0]!,opacity:2}];dormant.signal="support";duplicate.visual.shapeId=a.visual.shapeId;
    expect(validLocalSignature(a)).toBe(true);expect(validLocalSignature(invalid)).toBe(false);
    const result=qualifyReleaseRecipes({legionary:a,halberdier:b,flint_spearman:invalid,trebuchet:wrong,elder_prophet:dormant,alloy_phalanx:duplicate,civilian:recipe("civilian")});
    expect(Object.keys(result.active)).toEqual(["legionary","halberdier"]);
    expect(result.dormant.flint_spearman).toContain("invalid");expect(result.dormant.trebuchet).toContain("rig mismatch");expect(result.dormant.elder_prophet).toContain("adapter");expect(result.dormant.alloy_phalanx).toContain("duplicate");expect(result.dormant.civilian).toContain("bespoke");
  });
  it("uses existing native gesture/observed release and never positive invented action; bounded even at cycle variation",()=>{
    const r=recipe("legionary").movement,out=new Float32Array(4);
    sampleLocalPose(r,1,Infinity,12,0,1,out);expect(abs(out)).toBe(0);
    sampleLocalPose(r,-.85,Infinity,12,0,1,out);expect(abs(out)).toBeGreaterThan(0);
    sampleLocalPose(r,.9,1,12,0,1,out);const hit=Array.from(out);expect(abs(hit)).toBeGreaterThan(.1);
    sampleLocalPose(r,.9,1,12,0,2,out);expect(out[1]).toBeCloseTo(-hit[1]!,5);
    sampleLocalPose(r,.9,1,12,1,1,out);expect(abs(out)).toBeLessThan(abs(hit)*.12);
    sampleLocalPose(r,0,13,12,0,1,out);expect(abs(out)).toBe(0);
  });
  it("shares primitive batches between distinct recipes, caps active elements and fades/reset without floor marks",()=>{
    const group=new Group(),layer=new MotifEffects(group,true),camera=new OrthographicCamera(-8,8,8,-8,.1,80);camera.position.set(6,5,8);camera.lookAt(1,1,1);camera.updateMatrixWorld();
    try{
      const a=recipe("legionary").visual,b=recipe("halberdier").visual;
      b.elements=[{...b.elements[0]!,kind:"facet",offset:[-.1,.1],scale:[.3,.6]},b.elements[1]!];
      expect(group.children).toHaveLength(0);expect(layer.emit(a,1,1,1,1)).toBe(true);expect(layer.emit(b,2,1,1,1)).toBe(true);
      expect(group.children).toHaveLength(3);layer.step(.016,camera);expect(group.children.every(c=>c.visible)).toBe(true);
      const bars=group.children.find(c=>c.name.endsWith("bar")) as InstancedMesh;expect(bars.count).toBe(2);
      for(let i=2;i<layer.capacity;i++)expect(layer.emit(a,1,1,1,1)).toBe(true);
      expect(layer.emit(a,1,1,1,1)).toBe(false);expect(layer.activeCount).toBe(layer.capacity);
      layer.step(1,camera);expect(layer.activeCount).toBe(0);expect(group.children.every(c=>!c.visible)).toBe(true);
      expect(layer.emit(a,1,1,1,1)).toBe(true);layer.reset();expect(layer.activeCount).toBe(0);
    }finally{layer.dispose();expect(group.children).toHaveLength(0);}
  });
});
