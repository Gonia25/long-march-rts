import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../../sim/data/registry";
import { SCALE } from "../../../sim/math/fixed";
import { createDawnRuntime, encodeLmr1Snapshot } from "../../../sim/simWorker";
import { SiteKind } from "../../../sim/world/session";
import { decodeRenderSnapshot, encodeRenderSnapshot } from "../../snapshot";
import type { RenderCatalog, RenderSnapshot } from "../../types";
import { ANIM_BIT_HUNT, ANIM_BIT_MOVING, unpackEntityAnimWord } from "./animState";
import { Age1Clip, AGE1_VAT_ROWS, clipRowStart } from "./clips";
import { GripTrack, scoopAngle } from "./grip";
import { workDirection } from "./poseBlend";
import { ORDER_DROPOFF, ORDER_GATHER, selectAge1Clip } from "./selectAnim";

describe("The Hearth work takes", () => {
  const base = { unitId:"civilian", hp:10, orderType:ORDER_GATHER, carryAmount:0, carryResource:0, animBits:0, movingHint:false };
  it("braces a full load during a halt without walking in place or losing the cargo", () => {
    const loaded = { ...base, orderType:ORDER_DROPOFF, carryAmount:8 };
    expect(selectAge1Clip(loaded)).toBe(Age1Clip.CarryIdle);
    expect(selectAge1Clip({...loaded,movingHint:true})).toBe(Age1Clip.Carry);
    expect(selectAge1Clip({...loaded,carryAmount:0})).toBe(Age1Clip.Idle);
    expect(selectAge1Clip({...loaded,orderType:ORDER_GATHER})).toBe(Age1Clip.Gather);
  });
  it("distinguishes scooping, hunting and foraging, but keeps movement and legacy playback", () => {
    expect(selectAge1Clip(base)).toBe(Age1Clip.Gather);
    expect(selectAge1Clip({...base, carryResource:1})).toBe(Age1Clip.Water);
    expect(selectAge1Clip({...base, animBits:ANIM_BIT_HUNT})).toBe(Age1Clip.Hunt);
    expect(selectAge1Clip({...base, animBits:ANIM_BIT_HUNT|ANIM_BIT_MOVING})).toBe(Age1Clip.Walk);
    expect(selectAge1Clip({...base, animBits:ANIM_BIT_HUNT, movingHint:true, carryAmount:1})).toBe(Age1Clip.Carry);
    const old = unpackEntityAnimWord(ORDER_GATHER | (3<<27));
    expect(selectAge1Clip({...base, ...old})).toBe(Age1Clip.Gather);
    for (const clip of [Age1Clip.Water, Age1Clip.Heal, Age1Clip.Hunt]) {
      expect(clipRowStart(clip)).toBeLessThan(AGE1_VAT_ROWS);
    }
  });

  it("packs only assignment type, preserving stance and the worker's existing record layout", () => {
    const bundle = Object.fromEntries(DATA_FILE_NAMES.map(f=>[f.slice(0,-5), JSON.parse(readFileSync("data/"+f,"utf8"))]));
    const registry = DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
    const { world } = createDawnRuntime(registry, 1, 2, {mapSize:"tiny"});
    const worker = world.entities.alive.indexOf(1);
    expect(worker).toBeGreaterThanOrEqual(0);
    world.match.lastResource[worker] = 0;
    world.match.assignedSite[worker] = 0;
    world.entities.stance[worker] = 3;
    const before = encodeLmr1Snapshot(world);
    for (const site of [SiteKind.Sheep, SiteKind.Deer, SiteKind.FlushedDeer, SiteKind.Forage, SiteKind.Farm]) {
      world.match.siteKind[0] = site;
      const encoded=encodeLmr1Snapshot(world);
      expect(encoded.byteLength).toBe(before.byteLength);
      const bits = (data:ArrayBuffer) => decodeRenderSnapshot(data).entities.find(e=>e.slot===worker)!.animBits!;
      expect(bits(encoded)).toBe(bits(encodeRenderSnapshot(world)));
      expect((bits(encoded)>>3)&3).toBe(3);
      expect(Boolean(bits(encoded)&ANIM_BIT_HUNT)).toBe(site !== SiteKind.Forage && site !== SiteKind.Farm);
    }
  });

  it("avoids turning toward berries while working on a neighboring animal", () => {
    const worker = {slot:0,owner:0,typeIndex:0,hp:1,hpMax:1,flags:0,facing:0,posX:2.5*SCALE,posY:2.5*SCALE,carryResource:0};
    const scene:RenderSnapshot = {tick:1,playerCivIndex:[],entities:[worker],buildings:[],resources:[
      {slot:1,tileX:1,tileY:2,resourceIndex:0,remaining:80,siteKind:SiteKind.Forage},
      {slot:2,tileX:2,tileY:3,resourceIndex:0,remaining:150,siteKind:SiteKind.FlushedDeer}
    ]};
    expect(workDirection(scene,{} as RenderCatalog,worker,Age1Clip.Hunt)).toBeCloseTo(Math.PI/2);
    expect(workDirection(scene,{} as RenderCatalog,worker,Age1Clip.Gather)).toBeCloseTo(Math.PI);
  });

  it("interpolates the palms through two-handed work and locates the tool edge", () => {
    const track = new GripTrack(2);
    const l=new THREE.Object3D(),r=new THREE.Object3D(),tool=new THREE.Object3D();
    for (const row of [0,1]) {
      l.position.set(.32,1.05-.8*row,.33+.38*row);
      r.position.copy(l.position); r.position.x=-.32;
      tool.position.copy(r.position);
      for(const bone of [l,r,tool])bone.updateMatrixWorld();
      track.bake(row,l,r,tool,.7,.005);
    }
    const p = new THREE.Vector3().setFromMatrixPosition(track.carry(.5,-1,0));
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo((1.05-.4+.057)*.7-.005);
    expect(p.z).toBeCloseTo(.52*.7);
    expect(new THREE.Vector3().setFromMatrixPosition(track.carry(1,0,.5)).distanceTo(p)).toBeLessThan(.0001);
    expect(track.contact(Age1Clip.Water,1).x).toBeCloseTo(0);
    expect(track.contact(Age1Clip.Water,1).z).toBeGreaterThan(.6);
    expect(scoopAngle(9/16)).toBeGreaterThan(.6);
    expect(scoopAngle(.8)).toBe(0);
    expect(scoopAngle(0)).toBe(0);
    expect(track.contact(Age1Clip.Hunt,1).x).toBeCloseTo((-.32+.192)*.7);
  });

  it.each(["civilian","civilian_f","shaman","clubman","scout","scorpion"])("%s holds stance through work or a lead-foot lunge", async id => {
    const model = await new NodeIO().read("public/assets/age1/units/hearth_"+id+".glb");
    const takes=model.getRoot().listAnimations();
    const actions = id === "shaman" ? ["heal"] : id.startsWith("civilian")
      ? ["gather","water","hunt","mine","build","chop","attack","carry_idle"] : ["attack"];
    for (const name of actions) {
      const current=takes.find(t=>t.getName()===name)!;
      const anchors = ["FootL","FootR"].map(foot => model.getRoot().listNodes().find(n=>n.getName()===foot)!);
      const start = anchors.map(()=>new THREE.Vector3());
      for (let frame=0; frame<=16; frame++) {
        for(const channel of current.listChannels()){
          const prop=channel.getTargetPath();
          const keys=channel.getSampler()!.getOutput()!;
          const target=channel.getTargetNode()!;
          const key=keys.getElement(frame,[] as number[]);
          if(prop==="rotation")target.setRotation(key as [number,number,number,number]);
          if(prop==="translation")target.setTranslation(key as [number,number,number]);
          if(frame===16)expect(key).toEqual(keys.getElement(0,[]));
        }
        anchors.forEach((foot,i)=>{
          const p=new THREE.Vector3().fromArray(foot.getWorldTranslation());
          if (frame === 0) start[i]!.copy(p);
          if (name === "attack" && i===0 && frame>1 && frame<16) {
            // Advance in the wind-up. Hold the mark while the blade lands.
            expect(p.y).toBeGreaterThan(start[i]!.y-.008);
            expect(p.z).toBeGreaterThan(start[i]!.z-.008);
            if (frame>=7 && frame<=10) {
              expect(p.z - start[i]!.z).toBeGreaterThan(.15);
              expect(Math.abs(p.y - start[i]!.y)).toBeLessThan(.008);
            }
          } else expect(p.distanceTo(start[i]!)).toBeLessThan(.008);
        });
      }
    }
  });
});
