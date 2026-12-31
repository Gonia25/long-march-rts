import { describe, expect, it } from "vitest";
import { IsometricCameraController } from "../../src/render/IsometricCameraController";
import { groundProjection, unitPickScore } from "../../src/input/targeting";

describe("Visible combat targeting",()=>{
  it.each([18,36,78])("matches the renderer through yaw at %i tiles on a scaled canvas",zoom=>{
    const camera=new IsometricCameraController({
      zoomMinTiles:18,zoomDefaultTiles:36,zoomMaxTiles:78,pitchDeg:45,
    },512,370);
    camera.jumpToWorld(69.5,59.6);
    camera.setZoomTiles(zoom);
    for(const yaw of [0,45,97,179,278,331]){
      camera.setYawDeg(yaw);
      const a=camera.worldToScreen(0,0,0), b=camera.worldToScreen(1,0,0), c=camera.worldToScreen(0,0,1);
      const aim=groundProjection(a,b,c,2,2,-317,-414);
      for(let i=0;i<36;i++) {
        const x=65+i%6, y=57+Math.floor(i/6);
        const exact=camera.worldToScreen(x,0,y);
        expect(aim.x(x,y)).toBeCloseTo(2*exact.x-317,8);
        expect(aim.y(x,y)).toBeCloseTo(2*exact.y-414,8);
      }
    }
  });

  it("keeps the foot ring of a rear rank selectable through another body",()=>{
    for(const zoom of [18,36,78]){
      const tile=1024/zoom, vertical=tile*Math.SQRT1_2;
      const score=(x:number,y:number)=>unitPickScore(x,y,tile,vertical,"touch",false);
      expect(score(0,0)).toBeLessThan(score(0,vertical*.8));
      expect(score(0,vertical)).toBeLessThan(score(tile*.55,vertical));
      expect(score(0,1.46*vertical)).toBeLessThan(.05);
    }
  });

  it("gives fingertips more room without making precision clicks snap to a distant unit",()=>{
    expect(unitPickScore(18,6,14,10,"touch",false)).toBeLessThan(Infinity);
    expect(unitPickScore(18,6,14,10,"mouse",false)).toBe(Infinity);
    expect(unitPickScore(18,6,14,10,"pen",false)).toBe(Infinity);
    expect(unitPickScore(18,6,14,10,"touch",false)).toBeGreaterThan(.72);
    expect(unitPickScore(32,15,45,32,"touch",true)).toBeLessThan(Infinity);
    expect(unitPickScore(32,15,45,32,"touch",false)).toBe(Infinity);
  });
});
