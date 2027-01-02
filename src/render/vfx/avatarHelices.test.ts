import { describe,it,expect } from "vitest";
import {Group,type InstancedMesh} from "three";
import {EntityFlag} from "../../sim/worldState";
import {AvatarHelices, AVATAR_HELIX_NAME, AVATAR_HELIX_ACTOR_LIMIT,AVATAR_HELIX_LOW_LIMIT,visibleAvatarHelix,type AvatarHelixPose} from "./avatarHelices";
import {AVATAR_BEAT_TICKS,sampleAvatarRhythm} from "../eraUnits/avatarRhythm";
const pose:AvatarHelixPose={seconds:0,x:20,z:40,facing:.3,packedDrive:2048+42,bank:0,gesture:0,state:12,left:0,right:0};
const draw=(layer:AvatarHelices,p:AvatarHelixPose=pose)=>{layer.begin(false);layer.add(p);layer.flush();};
describe("Avatar living dual helix ornament",()=>{
 it("is lazy and has zero draw count after absent/hidden/fallen rows",()=>{
  const scene=new Group(),batch=new AvatarHelices(scene);batch.begin(false);batch.flush();expect(scene.children).toHaveLength(0);
  expect(visibleAvatarHelix(true,EntityFlag.Alive,100,true)).toBe(true);
  for(const flags of [0,EntityFlag.Alive|EntityFlag.Stealthed,EntityFlag.Alive|EntityFlag.Garrisoned,EntityFlag.Alive|EntityFlag.HomeResident])expect(visibleAvatarHelix(true,flags,100,true)).toBe(false);
  for(const hp of [0,-1])expect(visibleAvatarHelix(true,EntityFlag.Alive,hp,true)).toBe(false);
  expect(visibleAvatarHelix(false,EntityFlag.Alive,100,true)).toBe(false);expect(visibleAvatarHelix(true,EntityFlag.Alive,100,false)).toBe(false);
  draw(batch);const mesh=scene.getObjectByName(AVATAR_HELIX_NAME) as InstancedMesh;expect(mesh.count).toBe(2);expect(mesh.visible).toBe(true);
  batch.begin(false);batch.add({...pose,state:-1});batch.flush();expect(mesh.count).toBe(0);expect(mesh.visible).toBe(false);
  draw(batch);batch.reset();expect(mesh.count).toBe(0);batch.dispose();expect(scene.children).toHaveLength(0);
 });
 it("renders distinct living ribbons with moving pose anchors and exact six alternating handoffs",()=>{
  const scene=new Group(),batch=new AvatarHelices(scene);draw(batch);const mesh=scene.getObjectByName(AVATAR_HELIX_NAME) as InstancedMesh;
  const style=mesh.geometry.getAttribute("ribbonStyle"),colors=mesh.instanceColor!;
  expect(colors.getX(0)).toBeGreaterThan(colors.getZ(0));expect(colors.getZ(1)).toBeGreaterThan(colors.getX(1));
  expect(style.getY(0)).toBe(1);expect(style.getY(1)).toBe(-1);
  const first=[...mesh.instanceMatrix.array.slice(0,32)];draw(batch,{...pose,seconds:1});expect(first).not.toEqual([...mesh.instanceMatrix.array.slice(0,32)]);
  const phases=new Float32Array(4);
  for(const [j,t] of AVATAR_BEAT_TICKS.entries()){
    sampleAvatarRhythm(t,0,phases);draw(batch,{...pose,seconds:t/20,left:phases[0]!,right:phases[1]!});expect(style.getZ(j&1)).toBeGreaterThan(.9);expect(style.getZ((j+1)&1)).toBeLessThan(.5);
    expect(style.getW(j&1)).toBeLessThan(.2);expect(style.getW((j+1)&1)).toBeGreaterThan(.45);
    expect([...mesh.instanceMatrix.array.slice(0,32)].every(Number.isFinite)).toBe(true);
  }
  draw(batch,{...pose,seconds:1});expect(style.getZ(0)).toBe(0);expect(style.getZ(1)).toBe(0);expect(style.getW(0)).toBeGreaterThan(.7);batch.dispose();
 });
 it("bounds quality-specific visible-only work and keeps one mesh",()=>{
  const scene=new Group(),batch=new AvatarHelices(scene);for(const low of [false,true]){batch.begin(low);for(let n=0;n<100;n++)batch.add({...pose,x:20+n});batch.flush();const mesh=scene.getObjectByName(AVATAR_HELIX_NAME) as InstancedMesh;expect(mesh.count).toBe(2*(low?AVATAR_HELIX_LOW_LIMIT:AVATAR_HELIX_ACTOR_LIMIT));expect(scene.children).toHaveLength(1);expect(mesh.geometry.index!.count/3).toBe(288);}
  batch.dispose();
 });
});
