import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it, vi } from "vitest";
import { compileHearth } from "./hearth";
import { courtPalette, courtSculpt, drapeKey, installCourt, packDrape } from "./court";
import { instanceData, instanceGeometry } from "./instanceBuffers";
import { ShelteredUnits } from "./shelter";
import type { RenderCatalog, RenderSnapshot } from "../../types";

const path="public/assets/age1/units/hearth_scorpion";

describe("Scorpion II",()=>{
  it("bakes joint deltas and local sockets in the same scaled and grounded frame",()=>{
    const body=new THREE.SkinnedMesh(), joint=new THREE.Bone();
    joint.position.set(.5,1,0);
    body.add(joint);
    body.updateMatrixWorld();
    body.bind(new THREE.Skeleton([joint]));
    const head=new THREE.Group(), hand=new THREE.Group();
    joint.add(head,hand);
    head.position.y=.5;
    hand.position.z=1;
    const palette=courtPalette(body,head,hand,2);
    joint.rotation.y=Math.PI/2;
    joint.position.y=1.5;
    body.updateMatrixWorld();
    palette.bake(1,2,.25);
    const texels=palette.texture.image.data as Uint16Array;
    const point=(index:number,x:number,y:number,z:number)=>{
      const values=Array.from(texels.subarray(36+index*12,48+index*12),THREE.DataUtils.fromHalfFloat);
      return [0,4,8].map(k=>x*values[k]!+y*values[k+1]!+z*values[k+2]!+values[k+3]!);
    };
    expect(point(0,.5,1,1)).toEqual([3,2.75,0]);
    expect(point(1,0,0,0)).toEqual([1,3.75,0]);
    expect(point(2,0,0,0)).toEqual([3,2.75,0]);
    palette.texture.dispose();
  });

  it("follows a turn through the angle seam and decays after a stop",()=>{
    const cloth={time:0,direction:Math.PI-.04,turn:0,lift:0};
    const key=drapeKey(cloth,.15,-Math.PI+.06,true);
    expect(cloth.turn).toBeCloseTo(.065);
    expect(cloth.lift).toBeGreaterThan(.5);
    expect(drapeKey(cloth,.15,0,false)).toBe(key);
    const stopped=drapeKey(cloth,.25,-Math.PI+.06,false);
    expect(stopped).toBeLessThan(key);
    expect(packDrape(cloth,0)).toBe(.1);
    expect(drapeKey(cloth,3,-Math.PI+.06,false)).toBeCloseTo(.5);
  });

  it("keeps the original clips, leg tracks, contact window and attachment chain",async()=>{
    const io=new NodeIO();
    const src=(await io.read("tools/hearth-masters/hearth_scorpion.glb")).getRoot();
    const glb=(await io.read(path+".glb")).getRoot();
    const joints=(root:typeof src)=>root.listSkins()[0]!.listJoints().map(j=>j.getName());
    expect(joints(glb)).toEqual(joints(src));
    for(const name of ["ToolPivot","Weapon","Head","HandR","HandL"]) {
      const parent=(root:typeof src)=>root.listNodes().find(n=>n.getName()===name)!.getParentNode()!.getName();
      expect(parent(glb)).toBe(parent(src));
    }
    for(const original of src.listAnimations()){
      const name=original.getName();
      const clip=glb.listAnimations().find(c=>c.getName()===name)!;
      for(const channel of original.listChannels()){
        const node=channel.getTargetNode()!.getName();
        const saved=clip.listChannels().find(c=>c.getTargetNode()?.getName()===node &&
          c.getTargetPath()===channel.getTargetPath())!.getSampler()!;
        const master=channel.getSampler()!;
        expect(saved.getInput()!.getArray()).toEqual(master.getInput()!.getArray());
        if(name==="attack" && node==="ToolPivot") {
          for(let f=4;f<=13;f++)expect(saved.getOutput()!.getElement(f,[])).toEqual(master.getOutput()!.getElement(f,[]));
        } else if(!["idle","walk","run"].includes(name) ||
            !/^(ToolPivot|UpperArmL|ForearmL|UpperArmR|ForearmR)$/.test(node)){
          expect(saved.getOutput()!.getArray()).toEqual(master.getOutput()!.getArray());
        }
      }
    }
  });

  it("attaches the near mesh while retaining the tactical, crowd, pin and roof indices",async()=>{
    const io=new NodeIO(), loader=new GLTFLoader();
    const model=await io.read(path+".glb");
    // Keep every real mesh and clip. Skip decoding its JPEG in Node.
    for(const material of model.getRoot().listMaterials())material.setBaseColorTexture(null);
    const bytes=new Uint8Array(await io.writeBinary(model));
    const {scene,animations}=await loader.parseAsync(bytes.buffer,"");
    const file=readFileSync(path+"_court.glb");
    expect(file.length).toBeLessThan(1_000_000);
    const sculpt=await loader.parseAsync(new Uint8Array(file).buffer,"");
    expect(sculpt.animations).toHaveLength(0);
    vi.stubGlobal("document",{createElement:()=>({getContext:()=>({fillRect(){}})})});
    const load=vi.spyOn(GLTFLoader.prototype,"loadAsync").mockResolvedValue(sculpt);
    try {
      const {geo,vat,cuts,formation}=compileHearth(scene,animations,1.82,"hero_a1");
      expect(vat.vertexCount).toBeLessThan(450);
      expect(vat.hearth!.court!.image.width).toBe(63);
      expect(vat.hearth!.court!.image.height).toBe(vat.height);
      const detail=await courtSculpt(geo);
      expect(load).toHaveBeenCalledOnce();
      const rig=detail.getAttribute("regalia");
      const before=geo.getAttribute("position").count;
      const pin=detail.index!.array.filter(i=>i<before);
      expect(pin.length).toBe(24);
      expect(pin.every(i=>geo.getAttribute("teamMask").getX(i)>1.5)).toBe(true);
      expect(rig.count).toBeLessThan(24_000);
      expect(detail.index!.count/3).toBeLessThan(28_000);
      expect(detail.index!.array.every(i=>i<rig.count)).toBe(true);
      expect(cuts).toHaveLength(3);
      expect(formation).toHaveLength(3);
      for(const cut of [...cuts!,...formation!])expect(cut.every(i=>i<before)).toBe(true);
      let invalid=0;
      for(let i=0;i<rig.count;i++){
        if(rig.getX(i)===0) {
          if(i>=before || geo.getAttribute("vertexIndex").getX(i)>=vat.vertexCount)invalid++;
        } else if(rig.getX(i)>21 || rig.getY(i)<1 || rig.getY(i)>21)invalid++;
      }
      expect(invalid).toBe(0);
      const mesh=new THREE.InstancedMesh(instanceGeometry(geo),new THREE.ShaderMaterial(),1);
      for(const name of ["instanceTeamColor","instanceAnim","instancePoseMix"])mesh.geometry.setAttribute(name,instanceData(4,1));
      const anim=mesh.geometry.getAttribute("instanceAnim");
      anim.setXYZW(0,3,2,1,15);
      scene.add(mesh);
      installCourt(mesh,detail);
      expect(mesh.geometry.getAttribute("instanceAnim")).toBe(anim);
      const roof=new ShelteredUnits(),camera=new THREE.OrthographicCamera();
      camera.position.set(0,2,3);
      camera.lookAt(0,0,0);
      camera.updateMatrixWorld();
      roof.setRoofs({buildings:[]} as unknown as RenderSnapshot,{} as RenderCatalog,[{tileX:-1,tileY:0}]);
      roof.begin(camera);
      roof.add(mesh,geo.index);
      expect(roof.calls).toBe(1);
      expect(roof.triangles).toBe(geo.index!.count/3);
      mesh.dispose();
      expect(scene.getObjectByName("Behind roofs")).toBeUndefined();
      mesh.geometry.dispose();
      mesh.material.dispose();
      detail.dispose();
      geo.dispose();
      vat.hearth!.court!.dispose();
      vat.hearth!.atlas.dispose();
      vat.texture.dispose();
      vat.normalTexture.dispose();
    } finally {
      load.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
