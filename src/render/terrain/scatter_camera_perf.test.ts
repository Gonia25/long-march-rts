import {describe,expect,it} from "vitest";
import {Frustum,Matrix4,OrthographicCamera,Sphere,Vector3} from "three";
import {ScatterWindow} from "./scatterWindow";

type Item={id:number;x:number;z:number;scale:number};
function reference(items:readonly Item[],camera:OrthographicCamera,radius:number,height:number,shadows:boolean):Item[]{
 const f=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 const sphere=new Sphere(new Vector3()),out:Item[]=[];
 const cells=new Map<number,{x:number;z:number;scale:number;items:Item[]}>();
 if(items.length>=512)for(const item of items){
   const col=Math.floor(item.x/12),row=Math.floor(item.z/12),key=col+row*65536;
   const cell=cells.get(key)??{x:(col+.5)*12,z:(row+.5)*12,scale:0,items:[]};
   if(!cells.has(key))cells.set(key,cell);
   cell.items.push(item);cell.scale=Math.max(cell.scale,item.scale);
 }
 const groups=cells.size?[...cells.values()]:[undefined];
 const reach=radius+height*(shadows?1.28:.5);
 for(const cell of groups){
   if(cell){
     sphere.center.set(cell.x,0,cell.z);sphere.radius=12*Math.SQRT1_2+.25+reach*cell.scale;
     if(!f.intersectsSphere(sphere))continue;
   }
   for(const item of cell?.items??items){
     const h=height*item.scale;sphere.radius=radius*item.scale+.25;sphere.center.set(item.x,h*.5,item.z);
     if(!f.intersectsSphere(sphere)){
       if(!shadows)continue;
       sphere.center.set(item.x+.561*h,0,item.z-.288*h);sphere.radius+=.64*h;
       if(!f.intersectsSphere(sphere))continue;
     }
     out.push(item);
   }
 }
 return out;
}

describe("shared exact scatter camera planes",()=>{
 it("matches the original Three sphere tests and order across multiple independent windows, matrix edits, shadow toggles and camera-less draws",()=>{
   const camera=new OrthographicCamera(-32,32,20,-20,.1,220);
   const sets=[120,5000].map(n=>Array.from({length:n},(_,id)=>({id,x:id*17%384,z:id*31%384,scale:.4+(id%7)*.23})));
   const windows=sets.map(items=>{const w=new ScatterWindow<Item>();w.set(items);return w;});
   for(let frame=0;frame<28;frame++){
     if(frame%5===0){camera.position.set(45+(frame*17)%384,35,45+(frame*31)%384);camera.lookAt(camera.position.x-45,0,camera.position.z-45);camera.updateMatrixWorld(true);}
     if(frame===8)camera.projectionMatrix.elements[0]!*=.9;
     if(frame===13)camera.matrixWorldInverse.elements[12]!+=1.2;
     if(frame===17){sets[1]=sets[1]!.slice(0,-1);windows[1]!.set(sets[1]!);}
     for(let k=0;k<windows.length;k++){
       const w=windows[k]!,items=sets[k]!,radius=1.6+k*.9,height=1.5+k*1.8,shadows=frame%3!==0;
       // Force a camera-less draw in the middle; the next camera draw must
       // use the actual shared matrices and exact original visibility list.
       if(frame===7){expect(w.update(undefined,radius,height,shadows)).toBe(items);continue;}
       const result=w.update(camera,radius,height,shadows);
       if(result)expect(result.map(e=>e.id)).toEqual(reference(items,camera,radius,height,shadows).map(e=>e.id));
     }
   }
 });
});
