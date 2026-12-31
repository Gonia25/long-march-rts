import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { RenderCatalog, RenderSnapshot } from "../../types";
import { LocalCandidates } from "./candidates";
import { behindRoof, ShelteredUnits } from "./shelter";
import { Herds, Pasture } from "./wildlife";
import { SiteKind } from "../../../sim/world/session";
import { DEER_FOOD } from "../../../sim/world/herds";

describe("Ordered presentation broad phase", () => {
  it("preserves insertion order at positive and negative cell edges and clears reused lists", () => {
    const c=new LocalCandidates<{x:number; z:number}>();
    const a={x:13,z:-12}, b={x:11,z:-12};
    c.add(a,1); c.add(b,1);
    expect(c.at(12,-12)).toEqual([a,b]);
    expect(c.at(12,-13)).toEqual([a,b]);
    c.clear(); c.add(b,1);
    expect(c.at(12,-12)).toEqual([b]);
    expect(c.at(200,200)).toHaveLength(0);
  });

  it("matches the original full scan for tied threats, then tracks a changed herd position", () => {
    const pasture=new Pasture(), small=new Herds(), large=new Herds();
    const site={slot:1,siteKind:SiteKind.Deer,tileX:11,tileY:12,remaining:DEER_FOOD,resourceIndex:0};
    const snap:RenderSnapshot={tick:1,entities:[],buildings:[],resources:[site],playerCivIndex:[]};
    const points=new Map([[1,{x:12.5,z:12.5}],[2,{x:10.5,z:12.5}]]);
    const many=new Map(points);
    for (let i=3;i<200;i++) many.set(i,{x:i,z:185});
    for (let t=1;t<=10;t++) {
      if (t===6) site.tileX++;
      snap.tick=t;
      expect([...large.update(snap,pasture,many,t/20)]).toEqual([...small.update(snap,pasture,points,t/20)]);
    }
  });

  it("retains every exact roof hit across changes in pitch, yaw and building layout", () => {
    const layer=new ShelteredUnits(), camera=new THREE.OrthographicCamera();
    const catalog={buildings:[{id:"home_base",footprintW:4,footprintH:4}]} as unknown as RenderCatalog;
    const snap={buildings:[{tileX:10,tileY:10,typeIndex:0}]} as unknown as RenderSnapshot;
    layer.setRoofs(snap,catalog,[]);
    const {nearby}=layer as unknown as {nearby:LocalCandidates<{x:number;z:number}>};
    const roof={x:12,z:12,radius:2,height:4.2};
    for (const pitch of [.8,.22,.01]) for (const yaw of [.23,1.52,3.1,5.8]) {
      const x=Math.cos(yaw),z=Math.sin(yaw);
      camera.position.set(x,Math.tan(pitch),z);
      camera.lookAt(0,0,0); camera.updateMatrixWorld();
      layer.begin(camera);
      const slope=Math.cos(pitch)/Math.max(.15,Math.sin(pitch));
      for (let d=1;d<34;d++) {
        const u=roof.x-d*x, v=roof.z-d*z;
        if (behindRoof(u,v,roof,x,z,slope)) expect(nearby.at(u,v)).toContainEqual(roof);
      }
    }
    layer.setRoofs({...snap,buildings:[]},catalog,[]);
    expect(nearby.at(12,12)).toHaveLength(0);
  });
});
