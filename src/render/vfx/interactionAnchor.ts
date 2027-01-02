/** Visible recipient-envelope intersection for cosmetic, already-confirmed
 * contacts. This is render art only, never a gameplay collision, target
 * solution, anatomical hit report or simulation trajectory. */
export interface ContactAnchor {x:number;y:number;z:number}
interface Point {x:number;z:number}
function direction(source:Point,center:Point):{x:number;z:number;distance:number}|undefined{
  const x=source.x-center.x,z=source.z-center.z,distance=Math.hypot(x,z);
  if(!Number.isFinite(distance)||distance<.0001)return;
  return {x:x/distance,z:z/distance,distance};
}
/** A fitted, visible body/hull ellipse around the observed recipient model.
 * Select the exterior facing the observed source. No actual anatomical
 * intersection is claimed; an overlapping source cannot yield a justified
 * decorative face, so callers retain their established generic fallback. */
export function unitSurfaceAnchor(source:Point,center:ContactAnchor,yaw:number,halfWidth:number,halfDepth:number):ContactAnchor|undefined{
  if(![center.y,yaw,halfWidth,halfDepth].every(Number.isFinite)||halfWidth<.025||halfDepth<.025)return;
  const d=direction(source,center);if(!d)return;
  const s=Math.sin(yaw),c=Math.cos(yaw);
  const localX=c*d.x-s*d.z,localZ=s*d.x+c*d.z;
  const radius=1/Math.hypot(localX/halfWidth,localZ/halfDepth);
  if(!Number.isFinite(radius)||d.distance<=radius+.015)return;
  return {x:center.x+d.x*radius,y:center.y,z:center.z+d.z*radius};
}
/** Exterior face of the existing structure footprint along the same visible
 * source/receiver direction. Never synthesize a particular facade feature. */
export function structureSurfaceAnchor(source:Point,tileX:number,tileZ:number,width:number,depth:number,y:number):ContactAnchor|undefined{
  if(![tileX,tileZ,width,depth,y].every(Number.isFinite)||width<=0||depth<=0)return;
  const center={x:tileX+width*.5,z:tileZ+depth*.5};
  const d=direction(source,center);if(!d)return;
  const radius=Math.min(Math.abs(d.x)>.00001?width*.5/Math.abs(d.x):Infinity,Math.abs(d.z)>.00001?depth*.5/Math.abs(d.z):Infinity);
  if(!Number.isFinite(radius)||d.distance<=radius+.015)return;
  return {x:center.x+d.x*radius,y,z:center.z+d.z*radius};
}
