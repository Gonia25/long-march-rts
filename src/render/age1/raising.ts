import { CylinderGeometry, Quaternion, Vector3 } from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, cyl, type Age1Detail, type Age1Part } from "./geometry";

type Point=[number,number,number];
export type BuildingStage="foundation"|"scaffold"|"frame"|"roof";
export function buildingStage(progress:number):BuildingStage {
  return progress<.19 ? "foundation" : progress<.42 ? "scaffold" : progress<.72 ? "frame" : "roof";
}
const up=new Vector3(0,1,0);

/** Pegs, lashings and hewn beams for a working construction site. Everything
 * here gets merged into the same opaque draw as the partly finished building. */
export function buildersYard(w:number,d:number,id:string,stage:BuildingStage,detail:Age1Detail):Age1Part[] {
  const close=detail==="close";
  const parts:Age1Part[]=[];
  const timber=0xc39c73,rope=0xcdaa75;
  const hall=id==="home_base", lodge=hall||id==="dwelling";
  const wall=id==="palisade_wall";
  const field=id==="farm_plot";
  const first=stage==="foundation",middle=stage==="scaffold";
  const early=first||middle;
  function beam(a:Point,b:Point,r:number,color=timber,tile=T.Timber) {
    const v=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const g=new CylinderGeometry(r*.92,r,v.length(),close?6:4,1,true);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(up,v.normalize()));
    g.translate((b[0]+a[0])*.5,(b[1]+a[1])*.5,(b[2]+a[2])*.5);
    parts.push({geometry:g,tile,color});
  }
  const short=Math.min(w,d);
  if(early){
    parts.push({geometry:box(w*.92,.038,d*.92,0,.026,0),tile:T.Dirt,color:0xad8462});
    const rows=wall?2:close?5:3;
    for(let i=0;i<rows;i++){
      const radius=.066*(short<1.4?.73:1);
      const x=-w*.11+i*.068,y=.063+radius+(i>>1)*radius*1.52;
      const offset=(i%2)*2.12*radius;
      const length=w*(.62-.07*(i%3));
      const z=field?(i/rows-.4)*d:.137*d+offset;
      parts.push({geometry:cyl(radius*.96,radius,length,x,field?.057:y,z,close?7:4,0,Math.PI/2),tile:field?T.Dirt:T.Logs,color:field?0x996c49:i%2?0x8e6949:0xb29065});
    }
    const count=wall?2:close?12:5;
    for(let i=0;i<count && !field;i++){
      const side=i%2?1:-1;
      const x=side*w*(.232+.156*Math.sin(i*28));
      const z=-d*(.232+.12*Math.cos(i*13.4));
      const size=(.08+.02*(i%4))*Math.min(1,short*.63);
      parts.push({geometry:cyl(size*.69,size,size*.97,x,.041+size*.43,z,5,.25*Math.sin(i)),tile:T.Stone,color:i%3===0?0xc1ac98:0x998e81});
    }
  }
  if(wall){
    if(early)for(const x of [-.42,.42])beam([x,0,0],[x,first?.34:.95,0],.065);
    if(middle)beam([-.45,.47,.03],[.45,.42,.03],.041);
    return parts;
  }
  if(first||field) {
    for(const sign of [-1,1]){
      const x=.429*w*sign,z=.426*d*sign;
      for(const k of [-1,1])beam([x,0,z*k],[x+.038*sign,.44,z*k],.039);
      beam([-w*.43,.264,z],[w*.43,.265,z],.014,rope,T.Rope);
      beam([x,.264,-d*.43],[x,.264,d*.43],.014,rope,T.Rope);
    }
    parts.push({geometry:box(.35,.25,.018,-w*.407,.31,d*.43),tile:T.Cloth,team:true});
    return parts;
  }
  const h=hall?1.54:short>2?1.22:.97;
  const span=w*.446;
  const depth=d*.437;
  if(middle){
    // A round post ring precedes a round hall. Open sheds use a trestle.
    const corners=hall?12:lodge?8:4;
    for(let i=0;i<corners;i++){
      const a=i*Math.PI*2/corners+Math.PI/corners;
      const radius=lodge?1:1.28;
      const x=span*radius*Math.sin(a),z=depth*radius*Math.cos(a);
      const top=h*(.91+.1*Math.cos(i*6.92));
      beam([x,0,z],[x*.944,top,z*.944],hall?.083:.057);
      if(close){
        parts.push({geometry:cyl(.078,.08,.105,x*.95,top-.116,z*.95,6),tile:T.Rope,color:rope});
      }
    }
  }
  if(stage==="frame" && lodge){
    const count=hall?9:6;
    const vent=hall?3.27:1.76;
    for(let i=0;i<count;i++) {
      const a=i*2*Math.PI/count;
      const x=Math.sin(a),z=Math.cos(a);
      beam([x*span*1.15,h-.08,z*depth*1.15],[x*.095,vent,z*.095],hall?.072:.042);
    }
  }
  // Construction platform with split boards, lashings and an access ladder.
  const floor=h*.737;
  for(const z of [-depth,depth]){
    beam([span,0,z],[span,h+.13,z],.053);
    beam([span-.087,0,z],[span-.12,h*.61,z*.59],.046);
    beam([span-.252,floor-.083,z],[span+.176,floor-.083,z],.038);
    if(close)parts.push({geometry:cyl(.066,.065,.09,span,h-.016,z,6),tile:T.Rope,color:rope});
  }
  beam([span,h,depth],[span,h,-depth],.033);
  beam([span+.058,.044,depth],[span+.058,h*.84,-depth],.04,0x966d4d);
  for(let i=0;i<3;i++)parts.push({geometry:box(.126,.051,d*.94,span-.144+.132*i,floor,.03*Math.sin(i*3),0,0,.032*i),tile:T.Timber,color:i===1?0x99774e:timber});
  if(close||stage!=="roof"){
    const ladder=span-.112;
    for(const side of [-.152,.152])beam([ladder+side,0,depth+.382],[ladder+side,floor+.19,depth-.08],.028);
    for(let i=1;i<6;i++)beam([ladder-.173,i*floor/6,depth+.37-i*.069],[ladder+.173,i*floor/6,depth+.37-i*.069],.022,rope);
  }
  parts.push({geometry:box(.017,.32,.49,span+.039,h-.142,.045),tile:T.Cloth,team:true});
  return parts;
}

/** Assemble the walls, rafters and covering from the real final model. Omit
 * finish work until the simulation has accepted the last builder's stroke. */
export function unfinished(parts:Age1Part[],id:string,stage:"frame"|"roof"):Age1Part[] {
  const cover=stage==="roof";
  const limit=id==="home_base"?1.94:id==="dwelling"?1.11:id==="granary_silo"?1.57:1.32;
  return parts.filter(({tile,geometry})=>{
    if(tile===T.Banner||tile===T.Fire)return false;
    geometry.computeBoundingBox();
    const b=geometry.boundingBox!;
    const mid=(b.max.y+b.min.y)/2;
    if(id==="farm_plot")return mid<.17 || (cover && b.min.z<.18);
    if(id==="palisade_wall")return b.min.x<(cover?.33:-.02);
    if(cover){
      if(tile===T.Cloth||tile===T.PlasterBand&&mid>limit)return false;
      if(tile===T.Thatch && mid>limit+.065 && b.min.x>-.02)return false;
      return true;
    }
    if(tile===T.Thatch||tile===T.Cloth||tile===T.StretchedHide&&mid>limit)return false;
    if(mid>limit && tile!==T.Timber && tile!==T.Logs)return false;
    if(id==="home_base"||id==="dwelling")return mid<limit;
    return tile===T.Timber||b.min.y<limit*.83;
  });
}
