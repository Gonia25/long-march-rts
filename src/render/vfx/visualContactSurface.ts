import {Box3,Ray,Vector3,type BufferGeometry} from "three";
import {MARCH_LIFT} from "../eraUnits/motion";
import {SCALE} from "../../sim/math/fixed";
import type {SnapshotEntity} from "../types";

export interface DisplaySurfacePoint {x:number;y:number;z:number;nx:number;ny:number;nz:number}
interface Node {box:Box3;triangles?:number[];left?:Node;right?:Node}
/** Local close-kit display geometry only. This class has no game-world,
 * target selection, hit/damage or command access. The caller has already
 * received an exact visible native interaction pair. It chooses the nearest
 * rendered-model surface on the already-existing decorative segment. */
export class VisualContactSurface {
 private readonly position;private readonly indices;private readonly tree:Node;
 private readonly ray=new Ray();private readonly a=new Vector3();private readonly b=new Vector3();private readonly c=new Vector3();
 private readonly hit=new Vector3();private readonly boxHit=new Vector3();private readonly result=new Vector3();private readonly normal=new Vector3();private readonly n=new Vector3();private readonly edge=new Vector3();private readonly center=new Vector3();
 private distance=0;
 constructor(geometry:BufferGeometry){
  this.position=geometry.getAttribute("position");this.indices=geometry.index;
  const count=Math.floor((this.indices?.count??this.position.count)/3);
  this.tree=this.makeNode(Array.from({length:count},(_,i)=>i),0);
 }
 private vertex(tri:number,index:number,out:Vector3):void {const i=this.indices?.getX(tri*3+index)??tri*3+index;out.set(this.position.getX(i),this.position.getY(i),this.position.getZ(i));}
 private makeNode(triangles:number[],depth:number):Node {
  const box=new Box3();for(const t of triangles){this.vertex(t,0,this.a);this.vertex(t,1,this.b);this.vertex(t,2,this.c);box.expandByPoint(this.a);box.expandByPoint(this.b);box.expandByPoint(this.c);}
  if(triangles.length<=10||depth>=6)return {box,triangles};
  const s=box.getSize(this.edge),axis=s.x>=s.y&&s.x>=s.z?0:s.y>=s.z?1:2;
  const coord=(t:number)=>{this.vertex(t,0,this.a);this.vertex(t,1,this.b);this.vertex(t,2,this.c);return this.a.getComponent(axis)+this.b.getComponent(axis)+this.c.getComponent(axis);};
  triangles.sort((a,b)=>coord(a)-coord(b));const m=triangles.length>>1;
  return {box,left:this.makeNode(triangles.slice(0,m),depth+1),right:this.makeNode(triangles.slice(m),depth+1)};
 }
 private visit(node:Node):void {
  if(!this.ray.intersectBox(node.box,this.boxHit))return;
  if(!node.box.containsPoint(this.ray.origin)&&this.boxHit.distanceToSquared(this.ray.origin)>this.distance)return;
  if(node.triangles){for(const i of node.triangles){
   this.vertex(i,0,this.a);this.vertex(i,1,this.b);this.vertex(i,2,this.c);
   if(!this.ray.intersectTriangle(this.a,this.b,this.c,false,this.hit))continue;
   const d=this.hit.distanceToSquared(this.ray.origin);if(d>=this.distance)continue;
   this.n.subVectors(this.b,this.a);this.edge.subVectors(this.c,this.a);this.n.cross(this.edge).normalize();if(this.n.dot(this.ray.direction)>0)this.n.negate();
   this.distance=d;this.result.copy(this.hit);this.normal.copy(this.n);
  }}else{if(node.left)this.visit(node.left);if(node.right)this.visit(node.right);}
 }
 /** Sample the model's real authored surface, oriented in the current native
  * display heading. The GPU-deformed joint pose is not CPU-reconstructed:
  * this is a bounded visual surface approximation, not a simulation hitbox. */
 sample(recipient:SnapshotEntity,sourceX:number,sourceY:number,sourceZ:number,bodyY:number,visualFacing=recipient.facing/SCALE):DisplaySurfacePoint|undefined {
  if(!Number.isFinite(sourceX+sourceY+sourceZ+bodyY+visualFacing))return undefined;
  const tx=recipient.posX/SCALE,tz=recipient.posY/SCALE,x=sourceX-tx,z=sourceZ-tz;
  const c=Math.sin(visualFacing),s=Math.cos(visualFacing);
  this.ray.origin.set(c*x-s*z,sourceY-MARCH_LIFT,s*x+c*z);
  // Some authored craft have a genuinely open hollow at the nominal
  // body-center height. Probe nearby *authored visible surface* heights only
  // when that line passes entirely through an opening. Bounded five tries;
  // this never changes which native actor was already hit or implies head aim.
  const box=this.tree.box,height=box.max.y-box.min.y,target=bodyY-MARCH_LIFT;
  const heights=[target,(box.min.y+box.max.y)*.5,target+height*.18,target-height*.18,box.min.y+height*.78];
  let found=false;
  for(const h of heights){
    const y=Math.max(box.min.y+.005,Math.min(box.max.y-.005,h));this.center.set(0,y,0);
    this.ray.direction.subVectors(this.center,this.ray.origin);const d=this.ray.direction.length();if(d<.02)continue;
    this.ray.direction.multiplyScalar(1/d);this.distance=(d+.015)*(d+.015);const initial=this.distance;this.visit(this.tree);
    if(this.distance<initial){found=true;break;}
  }
  if(!found)return undefined;
  // Match the exact body model yaw transform used by writeMarchTransform.
  const p=this.result,n=this.normal;
  return {x:tx+c*p.x+s*p.z,y:p.y+MARCH_LIFT,z:tz-s*p.x+c*p.z,nx:c*n.x+s*n.z,ny:n.y,nz:-s*n.x+c*n.z};
 }
}
