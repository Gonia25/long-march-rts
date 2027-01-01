import {describe,expect,it} from "vitest";
import {Box3,Frustum,Matrix4,OrthographicCamera,Vector3} from "three";
import {structureInView,translatedStructureInView} from "./shelter";

describe("translated actor culling",()=>{
  it("matches the translated box and projected shadow across camera poses and near edges",()=>{
    const camera=new OrthographicCamera(-28,28,18,-18,.1,220);
    const view=new Frustum(),matrix=new Matrix4(),translated=new Box3(),offset=new Vector3();
    const suns=[null,new Vector3(-.41,.7,.52),new Vector3(.82,.31,-.27)];
    let seed=93182;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/0x100000000;};
    for(let i=0;i<8;i++){
      camera.position.set(45*Math.cos(i),35+i,45*Math.sin(i));camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
      view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const sun of suns){
        for(let j=0;j<3200;j++){
          const local=new Box3(new Vector3(-random()*4,-random()*.2,-random()*4),
            new Vector3(random()*4,random()*7,random()*4));
          const x=(random()-.5)*140,z=(random()-.5)*140;
          const before=structureInView(view,translated.copy(local).translate(offset.set(x,0,z)),sun);
          expect(translatedStructureInView(view,local,x,z,sun)).toBe(before);
        }
      }
    }
  });
});
