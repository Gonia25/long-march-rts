import {describe,expect,it} from "vitest";
import {bakeGroundContact} from "./groundContact";
import {clamp01,fade} from "./noise";
import {SPLAT_SCALE} from "./splatMap";
import type {BuildingStamp,SplatMaps,Age1EnvironmentLayout} from "./types";
import type {PropResource} from "../age1/props/layout";

const empty:Age1EnvironmentLayout={leafyTrees:[],oakTrees:[],pineTrees:[],rocks:[],stumps:[],ferns:[],grassClumps:[],reeds:[]};
type Maps=Pick<SplatMaps,"splat1"|"width"|"height">;
type Stamp=BuildingStamp & {id?:string};
function reference(maps:Maps,b:Stamp,site:PropResource,directional:boolean):void {
  const shade=(x:number,z:number,rx:number,rz:number,intensity:number,core:number)=>{
    const ix=x*SPLAT_SCALE,iy=z*SPLAT_SCALE,w=rx*SPLAT_SCALE,h=rz*SPLAT_SCALE;
    const left=Math.max(0,Math.floor(ix-w)),right=Math.min(maps.width-1,Math.ceil(ix+w));
    const top=Math.max(0,Math.floor(iy-h)),bottom=Math.min(maps.height-1,Math.ceil(iy+h));
    for(let j=top;j<=bottom;j++){
      const dz2=((j+.5-iy)/h)**2;
      for(let i=left;i<=right;i++){
        const d2=((i+.5-ix)/w)**2+dz2;if(d2>=1)continue;
        const k=4*(j*maps.width+i)+3,penumbra=fade(clamp01((1-d2)/(1-core*core)));
        maps.splat1[k]=Math.min(maps.splat1[k]!,Math.round(255*(.92-intensity*penumbra)));
      }
    }
  };
  const x=b.tileX+b.footprintW*.5,z=b.tileY+b.footprintH*.5,w=b.footprintW*.5,d=b.footprintH*.5;
  const h=b.centralHearth?3.5:Math.min(2.8,1.1+Math.max(w,d)),cast=directional?.15:.568;
  shade(x+h*.50,z-h*.26,w*1.17+.24,d*1.17+.24,cast,.84);
  shade(x+h*.78,z-h*.40,w*.87+.28,d*.87+.28,cast*.98,.75);
  shade(x+h,z-h*.51,w*.46+.28,d*.46+.28,cast*.91,.57);
  if(!directional){
    shade(x+h*.23,z-h*.12,w+.26,d+.26,.53,.88);
    if(b.centralHearth||!("id" in b)||b.id==="dwelling"){const yaw=b.yaw??0;shade(x+Math.sin(yaw)*d,z+Math.cos(yaw)*d,.59,.57,.74,.56);}
  }
  shade(x,z,w+.88,d+.88,.49,.48);shade(x,z,w+.43,d+.43,.78,.72);
  const sx=site.tileX+.5,sz=site.tileY+.5;
  if(site.resourceIndex===1)shade(sx+.06,sz,.81,.73,.63,.49);
  else if(site.resourceIndex>=3){shade(sx+.41,sz-.14,.91,.69,.5,.59);shade(sx,sz,.86,.86,.74,.53);}
}
describe("exact cached contact brushes",()=>{
  it("matches the scalar pixel oracle even at large coordinates, fractional footprints, edges and varied existing occlusion",()=>{
    const width=384*SPLAT_SCALE,height=96*SPLAT_SCALE,length=width*height*4;
    const a:Maps={width,height,splat1:new Uint8Array(length)},b:Maps={width,height,splat1:new Uint8Array(length)};
    const pattern=Uint8Array.from({length},(_,i)=>(i*31)&255);
    for(let i=0;i<240;i++){
      const stamp:Stamp={tileX:i%17===0?-1:(i*173)%384+(i%3)*.125,tileY:i%23===0?-2:(i*31)%96+(i%5)*.1,
        footprintW:1+i%7+(i%4)*.25,footprintH:1+i%5+(i%3)*.125,centralHearth:i%9===0,yaw:i%3===0?.79:i%7*.11,id:i%2?"dwelling":"wall"};
      const site={tileX:(i*191)%384,tileY:(i*41)%96,resourceIndex:i%6};
      if(i%2){a.splat1.set(pattern);b.splat1.set(pattern);}else{a.splat1.fill(255);b.splat1.fill(255);}
      const directional=i%3===1;
      reference(a,stamp,site,directional);bakeGroundContact(b,[stamp],empty,undefined,[site],directional);
      expect(Buffer.from(a.splat1).equals(Buffer.from(b.splat1))).toBe(true);
    }
  });
});
