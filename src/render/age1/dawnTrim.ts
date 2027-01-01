/** New fittings stay clear of both hearth and vent. The entrance, thatch
 * courses, clan crest and silhouette of the original wall survive the
 * first two advances. Each addition joins the original indexed draw. */
import { Age1AtlasTile as T } from "./atlas";
import { HOMELAND } from "./traditions";
import { joinery, sides, type Joinery } from "./yardFrame";
import type { Age1Detail, Age1Part } from "./geometry";
import type { ArchitectureSetId } from "../types";

const shell=0xffe6bd;
const copper=0xff8a30;
const reed=0xffce77;

/** A sheaf tied to each entrance post, with the ears spreading above it. */
function harvest(frame:Joinery,hall:boolean,eave:number):void {
  const {beam,panel,close}=frame;
  const w=hall?1.312:.608;
  const z=hall?1.779:.936;
  const y=hall?eave+.821:eave+.218;
  const k=hall?1:.56;
  for(const s of sides){
    const x=s*w;
    beam([x+s*.067,0,z+.078],[x,y,z],.086*k,0xc89b65,T.Timber,.069*k);
    beam([x,y-.241*k,z],[x+.053*s*k,y+.483*k,z-.081*k],.179*k,reed,T.Wheat,.067*k,true,close?7:4);
    if(close)beam([x,y-.102*k,z],[x,y-.009*k,z],.183*k,shell,T.Rope,.179*k,false,6);
    for(const t of sides){
      panel([x,y-.043*k,z+.051*k],[x+t*.13*k,y+.03*k,z+.128*k],
        [x+t*.304*k,y+.391*k,z],[x+t*.113*k,y+.277*k,z+.047*k],T.Wheat,reed,t<0);
    }
    if(!hall || close){
      const e=x+s*.261*k;
      panel([x,eave-.15*k,z+.167*k],[e,eave-.188*k,z+.13*k],
        [e,eave+.149*k,z-.127*k],[x,eave+.147*k,z-.113*k],T.StretchedHide,0xf2bc69,s<0);
    }
  }
}

/** Faceted copper weather crown around the smoke collar. The cast
 * triangular blades face outwards leaving an open central aperture. */
function coronet(frame:Joinery,hall:boolean,y:number):void {
  const {sheet,close}=frame;
  const n=hall?8:6;
  const r=hall?.526:.342;
  const k=hall?1:.611;
  const base=y-.285*k;
  const xyz:number[]=[],uv:number[]=[],faces:number[]=[];
  for(let i=0;i<=n;i++){
    const a=2*Math.PI*i/n;
    const x=Math.sin(a),z=Math.cos(a);
    xyz.push(r*x,base-.162*k,r*z,.854*r*x,y+.037*k,.854*r*z);
    uv.push(i%2,0,i%2,1);
    if(i>0){
      const j=2*i;
      faces.push(j-2,j,j+1,j-2,j+1,j-1);
    }
  }
  sheet(xyz,uv,faces,T.Daub,copper);
  const points:number[]=[],texels:number[]=[],blades:number[]=[];
  for(let i=0;i<n;i++){
    const k0=i*6;
    const a=2*Math.PI*(i+.5)/n;
    const X=Math.sin(a),Z=Math.cos(a);
    const tip=y+k*(i%2?.191:.402);
    const j=points.length/3;
    points.push(...xyz.slice(k0+3,k0+6),...xyz.slice(k0+9,k0+12),
      X*r*1.043,tip,Z*r*1.043);
    texels.push(0,0,1,0,.5,1);
    blades.push(j,j+1,j+2);
    if(close){
      points.push(X*r*.716,tip-.055*k,Z*r*.716);
      texels.push(.5,.91);
      blades.push(j+1,j,j+3,j+2,j+1,j+3,j,j+2,j+3);
    }
  }
  sheet(points,texels,blades,T.Stone,0xffad25);
}

export function dawnTrim(detail:Age1Detail,hall:boolean,region:ArchitectureSetId,period:2|3):Age1Part[] {
  const frame=joinery(detail);
  const local=HOMELAND[region];
  const roof=hall?local.hall:local.hut;
  const eave=roof[0]![1]+(hall?.226:.095);
  if(period===2)harvest(frame,hall,eave);
  else {
    coronet(frame,hall,hall?local.vent:roof[roof.length-1]![1]+.081);
    // Two projecting mantle stones and lamp shutters flank the entrance.
    const k=hall?1:.52;
    for(const s of sides){
      const x=s*(hall?1.336:.632),z=hall?1.813:.966;
      const top=eave+.184*k;
      frame.beam([x,0,z],[x,top,z],.198*k,0xc48654,T.Daub,.159*k,false,detail==="close"?6:4);
      frame.beam([x,top-.128*k,z],[x,top+.062*k,z],.161*k,copper,T.Daub,.221*k,false,detail==="close"?6:4);
      frame.beam([x,top+.062*k,z],[x,top+.339*k,z],.221*k,0xffac25,T.Stone,.036*k,true,detail==="close"?6:4);
      if(detail==="close"){
        frame.panel([x-.129*k,.43*k,z+.214*k],[x+.129*k,.43*k,z+.214*k],
          [x+.13*k,top-.203*k,z+.192*k],[x-.13*k,top-.203*k,z+.192*k],T.PlasterBand,0xff1a09);
      }
    }
  }
  return frame.parts;
}
