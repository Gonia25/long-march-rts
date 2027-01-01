/**
 * Paint grounding and cast shadows into the existing AO channel when static
 * scenery changes. Positive world X points down and right from the opening
 * camera. Keeping that direction in map space preserves it when rotating.
 */
import type { Age1PropLayout, PropInstance, PropResource } from "../age1/props/layout";
import { clamp01, fade } from "./noise";
import { SPLAT_SCALE } from "./splatMap";
import type { Age1EnvironmentLayout, BuildingStamp, ScatterInstance, SplatMaps } from "./types";


interface ContactBrush {
  left:number;
  top:number;
  width:number;
  bytes:Uint8Array;
  starts:Int16Array;
  ends:Int16Array;
}
const contactBrushes=new Map<string,ContactBrush>();
let contactBrushBytes=0;
const BRUSH_LIMIT=1024, BRUSH_BYTES=2*1024*1024;

/** Fixed building and deposit dabs share an exact sub-texel phase. Cache the
 * integer occlusion values, not sampled colour or approximate coordinates.
 * Negative/irregular coordinates keep the scalar path; the bounded cache
 * doesn't grow with map size or a long-lived game. */
function fixedBrush(ix:number,iy:number,w:number,h:number,intensity:number,core:number):ContactBrush|undefined{
  if(ix<0||iy<0||!Number.isFinite(ix)||!Number.isFinite(iy)||!(w>0)||!(h>0))return;
  const x=ix-Math.floor(ix),y=iy-Math.floor(iy);
  const key=[x,y,w,h,intensity,core].join(":");
  const existing=contactBrushes.get(key);if(existing)return existing;
  // Include one extra edge texel; actual clipping follows the original
  // absolute-coordinate bounds when applying the brush.
  const left=Math.floor(x-w)-1,right=Math.ceil(x+w)+1;
  const top=Math.floor(y-h)-1,bottom=Math.ceil(y+h)+1;
  const width=right-left+1,height=bottom-top+1,area=width*height;
  if(area>32768)return;
  const bytes=new Uint8Array(area);
  const starts=new Int16Array(height),ends=new Int16Array(height);starts.fill(width);ends.fill(-1);
  for(let j=top;j<=bottom;j++){
    const row=j-top;
    const dz2=((j+.5-y)/h)**2;
    for(let i=left;i<=right;i++){
      const d2=((i+.5-x)/w)**2+dz2;if(d2>=1)continue;
      const penumbra=fade(clamp01((1-d2)/(1-core*core)));
      const col=i-left;
      if(col<starts[row]!)starts[row]=col;
      ends[row]=col;
      bytes[row*width+col]=Math.round(255*(.92-intensity*penumbra));
    }
  }
  const cost=area+starts.byteLength+ends.byteLength;
  while(contactBrushes.size>=BRUSH_LIMIT||contactBrushBytes+cost>BRUSH_BYTES){
    const first=contactBrushes.entries().next().value;
    if(!first)break;
    contactBrushBytes-=first[1].bytes.length+first[1].starts.byteLength+first[1].ends.byteLength;contactBrushes.delete(first[0]);
  }
  const brush={left,top,width,bytes,starts,ends};contactBrushes.set(key,brush);contactBrushBytes+=cost;return brush;
}

export function bakeGroundContact(
  maps: Pick<SplatMaps,"splat1"|"width"|"height">, buildings: readonly BuildingStamp[], layout: Age1EnvironmentLayout,
  props?: Age1PropLayout, sites: readonly PropResource[] = [], directional = false,
): void {
  // Overlapping canopy shadows should not multiply to pitch black. Take the
  // deepest occlusion, with a tighter silhouette at the contact than at the tip.
  function shade(x: number, z: number, rx: number, rz: number, intensity: number, core: number, fixed=false): void {
    const ix = x * SPLAT_SCALE, iy = z * SPLAT_SCALE;
    const w = rx * SPLAT_SCALE, h = rz * SPLAT_SCALE;
    const left = Math.max(0, Math.floor(ix - w)), right = Math.min(maps.width - 1, Math.ceil(ix + w));
    const top = Math.max(0, Math.floor(iy - h)), bottom = Math.min(maps.height - 1, Math.ceil(iy + h));
    const brush=fixed?fixedBrush(ix,iy,w,h,intensity,core):undefined;
    if(brush){
      const bx=Math.floor(ix)+brush.left,by=Math.floor(iy)+brush.top;
      for(let j=top;j<=bottom;j++){
        const row=j-by;
        const lo=Math.max(left,bx+brush.starts[row]!);
        const hi=Math.min(right,bx+brush.ends[row]!);
        let q=row*brush.width+lo-bx,k=4*(j*maps.width+lo)+3;
        for(let i=lo;i<=hi;i++,q++,k+=4)maps.splat1[k]=Math.min(maps.splat1[k]!,brush.bytes[q]!);
      }
      return;
    }
    for (let j = top; j <= bottom; j++) {
      const dz2 = ((j + .5 - iy) / h) ** 2;
      for (let i = left; i <= right; i++) {
        const d2 = ((i + .5 - ix) / w) ** 2 + dz2;
        if (d2 >= 1) continue;
        const k = 4 * (j * maps.width + i) + 3;
        const penumbra = fade(clamp01((1 - d2) / (1 - core * core)));
        const occlusion = .92 - intensity * penumbra;
        maps.splat1[k] = Math.min(maps.splat1[k]!, Math.round(255 * occlusion));
      }
    }
  }

  for (const b of buildings) {
    const x = b.tileX + b.footprintW * .5, z = b.tileY + b.footprintH * .5;
    // Keep a tight earth contact below the actual walls and a softer
    // ambient penumbra. Let the real roof and post silhouettes describe
    // most of the cast when a directional map is available.
    const w = b.footprintW * .5, d = b.footprintH * .5;
    const r = Math.max(w, d);
    const height = b.centralHearth ? 3.5 : Math.min(2.8, 1.1 + r);
    // Project tapering cross sections along the same sun vector as
    // the directional map. The low preset has no live depth pass, so
    // keep its eave edge firm and let the high vent soften with distance.
    const cast = directional ? .15 : .568;
    shade(x + height*.50, z - height*.26, w*1.17+.24, d*1.17+.24, cast, .84,true);
    shade(x + height*.78, z - height*.40, w*.87+.28, d*.87+.28, cast*.98, .75,true);
    shade(x + height, z - height*.51, w*.46+.28, d*.46+.28, cast*.91, .57,true);
    if (!directional) {
      shade(x+height*.23,z-height*.12,w+.26,d+.26,.53,.88,true);
      // Doorstep shares the facing of the visible house. A field
      // or stockade has no entrance outside its footprint.
      if (b.centralHearth || !("id" in b) || b.id === "dwelling") {
        const yaw=b.yaw ?? 0;
        shade(x+Math.sin(yaw)*d,z+Math.cos(yaw)*d,.59,.57,.74,.56,true);
      }
    }
    shade(x, z, w + .88, d + .88, .49, .48,true);
    shade(x, z, w + .43, d + .43, .78, .72,true);
  }
  function grove(trees: readonly ScatterInstance[]): void {
    for (const {x, z, scale: s} of trees) {
      shade(x + s * 1.49, z - .43 * s, s * 1.59, s * 1.09, directional ? .20 : .43, .49);
      shade(x + .57 * s, z - .18 * s, s * 1.04, s * .72, directional ? .32 : .51, .33);
      shade(x, z, s * .66, s * .61, .78, .35);
    }
  }
  grove(layout.pineTrees);
  grove(layout.leafyTrees);
  grove(layout.oakTrees);
  for (const {x, z, scale: s} of layout.rocks) {
    shade(x + .22 * s, z, .91 * s, .61 * s, .47, .42);
    shade(x, z, .72 * s, .64 * s, .76, .35);
  }
  function lowCover(items: readonly PropInstance[], r: number): void {
    for (const {x, z, scale: s} of items) {
      shade(x + .075 * s, z, r * s, r * s * .87, .58, .25);
    }
  }
  lowCover(layout.stumps, .63);
  lowCover(layout.grassClumps, .46);
  lowCover(layout.ferns, .57);
  lowCover(layout.reeds, .38);

  // Only stamped by the renderer for deposits the player knows about.
  // Their material doesn't receive the engine's directional shadow map.
  for (const site of sites) {
    const x = site.tileX + .5, z = site.tileY + .5;
    if (site.resourceIndex === 1) {
      shade(x + .06, z, .81, .73, .63, .49,true);
    } else if (site.resourceIndex >= 3) {
      shade(x + .41, z - .14, .91, .69, .5, .59,true);
      shade(x, z, .86, .86, .74, .53,true);
    }
  }
  if (!props) return;
  for (const {x, z, scale: s} of props.berryBushes) {
    shade(x + .18 * s, z - .07 * s, .68 * s, .55 * s, .52, .45);
    shade(x, z, .47 * s, .46 * s, .67, .42);
  }
  for (const {x, z, scale: s} of props.stonePiles) {
    shade(x + .25 * s, z, .92 * s, .72 * s, .58, .48);
    shade(x, z, .65 * s, .65 * s, .74, .55);
  }
  // Place overlapping dabs down the long axis of each beam. The
  // silhouettes rotate with the firewood, palisade or tanning rack.
  function timber(items: readonly PropInstance[], length: number, width: number, height: number): void {
    for (const {x, z, yaw, scale: s} of items) {
      const dx = Math.cos(yaw) * s, dz = -Math.sin(yaw) * s;
      const half = length * .5;
      for (let t = -half; t <= half; t += .22) {
        const a = x + dx * t, b = z + dz * t;
        if (!directional) {
          // Joined posts throw a shadow of the fence, including its
          // orientation. A line of circular blobs loses the rail at yaw.
          for (let i=1; i<=4; i++) {
            const h=height*i*.237*s;
            shade(a+h*1.12, b-h*.576, width+.12, width+.086, .577-.019*i, .71);
          }
        } else {
          shade(a+height*.38, b, height*.71+width*.8, width+.12, .18, .53);
        }
        shade(a, b, width, width, .72, .48);
      }
    }
  }
  timber(props.logPiles, 1.08, .63, .73);
  timber(props.palisades, 1.98, .34, 1.24);
  timber(props.hideRacks, 1.52, .31, 1.38);
}
