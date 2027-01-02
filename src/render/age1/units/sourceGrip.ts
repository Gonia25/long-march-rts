import {Vector3,Matrix4} from "three";
/** Sample only the matching authored VAT rows and actual model transform.
 * Negative upper-body-only blends are not approximated by a full-body blend. */
export function sampleSourceGrip(data:Float32Array,row:number,from:number,weight:number,world:Matrix4,out:Vector3):boolean {
 const rows=data.length/3;
 if(!Number.isFinite(row+weight)||!Number.isInteger(rows)||row<0||row>rows-1||weight<0||weight>1||(weight>.001&&(!Number.isFinite(from)||from<0||from>rows-1)))return false;
 const at=(r:number,i:number)=>{const a=Math.floor(r),b=Math.min(rows-1,a+1),t=r-a;return data[a*3+i]!*(1-t)+data[b*3+i]!*t;};
 for(let i=0;i<3;i++){const a=at(row,i);out.setComponent(i,weight>.001?a+(at(from,i)-a)*weight:a);}
 out.applyMatrix4(world);return Number.isFinite(out.x+out.y+out.z);
}
