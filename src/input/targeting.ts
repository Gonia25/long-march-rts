import type { PointerKind } from "./types";

/**
 * All distances in CSS pixels. Rate the visible body and the foot ring as
 * two anchors. A soldier a row behind another can still be picked by its
 * feet, even if both bodies overlap in the isometric projection.
 */
export function unitPickScore(dx:number, dy:number, tile:number, vertical:number,
  kind:PointerKind, ram:boolean, flight=0):number {
  if(flight>0) {
    // The fuselage and foot ring are separate targets. Leave the air
    // between them to ground troops, trees or a structure underneath.
    const pad=kind==="touch"?22:kind==="pen"?8:10;
    if(Math.abs(dx)>Math.max(.81*tile,pad))return Infinity;
    // Absorb the ±1/16-tile heave without moving the pointer anchor.
    const centre=Math.max(0,Math.abs(dy-flight*vertical)-vertical/16);
    const width=tile*.53;
    const reach=Math.max(width,pad);
    const distance=Math.hypot(dx,centre);
    const halo=Math.max(0,distance-width)/Math.max(1,reach-width);
    const body=distance<=reach ? -.27+distance/reach+.33*halo : Infinity;
    // The broad contact band is a tilted circle (.416 × 1.84 tiles).
    // Test the projected ellipse, including its small terrain offset. A
    // direct hit on a ground unit still beats the airborne unit's ring.
    const floorX=tile*.81;
    const floorY=.81*Math.sqrt(Math.max(0,tile*tile-vertical*vertical));
    const foot=Math.min(Math.abs(dy),Math.abs(dy-.105*vertical));
    const ring=Math.hypot(dx/Math.max(floorX,pad),foot/Math.max(floorY,pad));
    if(ring>1)return body;
    const edge=Math.max(0,(Math.abs(dx)-floorX)/Math.max(1,pad-floorX),
      (foot-floorY)/Math.max(1,pad-floorY));
    return Math.min(body,-.19+.85*ring+.4*edge);
  }
  const width=tile*(ram ? .83 : .40);
  const reach=Math.max(width,kind==="touch"?22:kind==="pen"?8:10);
  const height=vertical*(ram?1.15:1.42);
  if(Math.abs(dx)>reach || dy < -reach || dy>height+reach)return Infinity;
  const edge=Math.max(-dy,dy-height,0);
  const distance=Math.hypot(dx,edge);
  if(distance>reach)return Infinity;
  // The contact area can be larger than the model, but the extra halo
  // should not beat a direct hit on another unit, a roof or a resource.
  const anchor=Math.min(Math.abs(dy), Math.abs(dy-height*.58)+height*.09);
  const halo=Math.max(0,distance-width)/Math.max(1,reach-width);
  return -.22+distance/reach+.33*halo+.17*anchor/Math.max(1,tile);
}

/** Orthographic projections are affine. Take three ground samples per
 * press, then no matrix transforms or DOM layout reads per tree or unit. */
export function groundProjection(origin:{x:number;y:number}, east:{x:number;y:number}, south:{x:number;y:number},
  sx:number,sy:number,offsetX:number,offsetY:number) {
  const x0=origin.x*sx+offsetX, y0=origin.y*sy+offsetY;
  const xx=(east.x-origin.x)*sx, xy=(south.x-origin.x)*sx;
  const yx=(east.y-origin.y)*sy, yy=(south.y-origin.y)*sy;
  return {
    x:(x:number,z:number)=>x0+x*xx+z*xy,
    y:(x:number,z:number)=>y0+x*yx+z*yy,
  };
}
