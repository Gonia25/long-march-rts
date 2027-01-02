import {describe,it,expect} from "vitest";
import {Matrix4,Vector3} from "three";
import {sampleSourceGrip} from "./sourceGrip";
describe("actual baked source attachment interpolation",()=>{
 it("samples exact fractional authored row and positive pose blend before model transform",()=>{
  const data=new Float32Array([0,0,0,2,4,6,6,8,10]);
  const out=new Vector3(),world=new Matrix4().makeTranslation(3,5,7);
  expect(sampleSourceGrip(data,.5,2,.25,world,out)).toBe(true);
  expect(out.toArray()).toEqual([5.25,8.5,11.75]);
 });
 it("does not invent a point for unknown row, invalid blend, or upper-body-only weighting",()=>{
  const data=new Float32Array([0,0,0,2,4,6]),out=new Vector3(),world=new Matrix4();
  expect(sampleSourceGrip(data,1,1,-.4,world,out)).toBe(false);
  expect(sampleSourceGrip(data,2,1,0,world,out)).toBe(false);
  expect(sampleSourceGrip(data,1,NaN,.2,world,out)).toBe(false);
  expect(sampleSourceGrip(data,0,0,0,world,out)).toBe(true);
 });
});
