import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { compileHearth } from "./hearth";
import { Age1Clip } from "./clips";
import { createAge1VatMaterial, posedShadow } from "./material";

describe("fitted animation storage",()=>{
  it("keeps the full signed normal through the turn, with two bytes alongside the position",()=>{
    vi.stubGlobal("document",{createElement:()=>({getContext:()=>({fillRect(){}})})});
    try {
      const root=new THREE.Group();
      const plane=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial());
      plane.name="TestPanel";
      root.add(plane);
      for(const name of ["Head","Hips","Chest","ToolPivot",
        ...["UpperArm","Forearm","Hand","Thigh","Shin","Foot"].flatMap(k=>[k+"L",k+"R"])]){
        const bone=new THREE.Bone();
        bone.name=name;
        root.add(bone);
      }
      const idle=new THREE.AnimationClip("idle",1,[
        new THREE.NumberKeyframeTrack("TestPanel.rotation[y]",[0,1],[0,Math.PI]),
      ]);
      const clips=[idle,new THREE.AnimationClip("walk",1,[]),new THREE.AnimationClip("death",1,[])];
      const {vat,geo}=compileHearth(root,clips,1.82,"civilian");
      const {texture,normalTexture,width,height}=vat;
      const pos=texture.image.data as Uint16Array;
      const rg=normalTexture.image.data as Uint8Array;
      expect(normalTexture.format).toBe(THREE.RGFormat);
      expect(pos.byteLength+rg.byteLength).toBe(10*width*height);
      const range=vat.hearth!.clips[Age1Clip.Idle]!;
      for(let frame=0;frame<range.frames;frame++){
        const i=(range.start+frame)*width;
        const angle=Math.PI*frame/(range.frames-1);
        expect(2*rg[2*i]!/255-1).toBeCloseTo(Math.sin(angle),2);
        expect(2*rg[2*i+1]!/255-1).toBeCloseTo(0,2);
        expect(2*THREE.DataUtils.fromHalfFloat(pos[4*i+3]!)-1).toBeCloseTo(Math.cos(angle),2);
      }
      for(const stealth of [false,true]){
        const material=createAge1VatMaterial(texture,normalTexture,width,height,stealth,vat.hearth!.atlas);
        const shadow=posedShadow(material);
        expect(material.defines.PACKED_NORMAL).toBe(1);
        expect(shadow.defines.PACKED_NORMAL).toBe(1);
        expect(normalTexture.magFilter).toBe(THREE.LinearFilter);
        shadow.dispose();
        material.dispose();
      }
      texture.dispose();
      normalTexture.dispose();
      vat.hearth!.atlas.dispose();
      geo.dispose();
      plane.geometry.dispose();
      plane.material.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
