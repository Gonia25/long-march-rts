import {describe,expect,it} from "vitest";
import * as THREE from "three";
import {cartAssembly} from "./ramCart";
import {triangleCount} from "../geometry";

describe("The Hearth ram",()=>{
  function pose(name:string,t:number) {
    const {root,clips} = cartAssembly(new THREE.Texture());
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clips.find(c=>c.name===name)!).play();
    mixer.setTime(t);
    return root;
  }
  it("uses a single rolling chassis with four turning axles inside the unit budget",()=>{
    const root=pose("walk",.25);
    for(let i=0;i<4;i++)expect(root.getObjectByName("Wheel"+i)?.quaternion.x).toBeCloseTo(Math.SQRT1_2);
    let tris=0;
    root.traverse(obj=>{if(obj instanceof THREE.Mesh)tris+=triangleCount(obj.geometry);});
    expect(tris).toBeLessThanOrEqual(2000);
  });
  it("retracts, strikes, then breaks apart on defeat",()=>{
    expect(pose("attack",.25).getObjectByName("Piston")!.position.z).toBeLessThan(0);
    expect(pose("attack",.5).getObjectByName("Piston")!.position.z).toBeGreaterThan(.34);
    expect(pose("death",.95).getObjectByName("Shelter")!.position.y).toBeLessThan(-.4);
  });
});
