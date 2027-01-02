import type {ReceiptChoreography} from "./signatureRecipe";
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
/** Scratch values: scaleX, scaleY, local outward scale, local vertical drift,
 * local rotation, opacity envelope. Pure display-only local choreography. */
export function sampleReceiptLocalMotion(r:ReceiptChoreography,t:number,ordinal:number,n:number,out:Float32Array):void {
 const delay=r.stagger*ordinal;
 if(t<delay||!Number.isFinite(t)){out[0]=out[1]=out[2]=1;out[3]=out[4]=out[5]=0;return;}
 const u=clamp((t-delay)/Math.max(.5,1-delay),0,1),peak=Math.sin(Math.PI*u),late=u*u;
 const side=n===1?1:(ordinal-(n-1)*.5)*2/Math.max(1,n-1),twist=r.twist;
 let x=1+r.pulse*peak,y=1+r.pulse*peak,s=1,dy=r.lift*u,a=0;
 switch(r.mode){
  case "fold": x=(1+r.pulse*peak)*(1-.80*late);y=(1+.08*peak)*(1-.30*late);s=1-r.spread*late;a=twist*peak*side;break;
  case "peel": x=(1+.1*peak)*(1-.58*late);y=(1+r.pulse*peak)*(1-.33*late);s=1+r.spread*u;a=twist*u*side;break;
  case "stitch": x=(.73+.27*peak)*(1-.43*late);y=(1+r.pulse*peak)*(1-.53*late);s=1+r.spread*(1-u)*.58-r.spread*u;a=twist*(1-u);break;
  case "shear": x=(1+r.pulse*peak)*(1-.49*late);y=(1+.1*peak)*(1-.76*late);s=1+r.spread*peak;a=twist*side*u;break;
  case "curl": x=(1+.20*peak)*(1-.66*late);y=(1+r.pulse*peak)*(1-.70*late);s=1-r.spread*late;a=twist*side*peak;dy*=.55;break;
  case "pinch": x=(1+r.pulse*peak)*(1-.86*late);y=(1+.08*peak)*(1-.80*late);s=1-r.spread*late;a=twist*late*side;break;
  case "fan": x=(.70+.30*peak)*(1-.38*late);y=(1+r.pulse*peak)*(1-.55*late);s=1+r.spread*u;a=twist*peak*side;dy*=.75;break;
  case "drop": x=(1+.1*peak)*(1-.69*late);y=(1+r.pulse*peak)*(1-.49*late);s=1+r.spread*late;a=twist*u;dy=r.lift*late;break;
  case "ripple": x=(1+r.pulse*Math.sin(Math.PI*2*u))*(1-.46*late);y=(1+.12*peak)*(1-.50*late);s=1+r.spread*peak;a=twist*peak;break;
  case "rosette": x=(.72+.28*peak)*(1-.71*late);y=(.82+r.pulse*peak)*(1-.64*late);s=1+r.spread*peak-r.spread*late;a=twist*peak*side;break;
  case "shiver": x=(1+.10*peak)*(1-.63*late);y=(1+r.pulse*peak)*(1-.65*late);s=1+r.spread*peak;a=twist*Math.sin(Math.PI*3*u)*.64;break;
  case "veil": x=(1+r.pulse*peak)*(1-.83*late);y=(1+.22*peak)*(1-.28*late);s=1-r.spread*late;a=twist*side*peak;dy=r.lift*u;break;
 }
 out[0]=clamp(x,.09,1.4);out[1]=clamp(y,.09,1.4);out[2]=clamp(s,.5,1.5);out[3]=clamp(dy,-.12,.12);out[4]=clamp(a,-.72,.72);out[5]=u>=1?0:Math.min(1,.76+u*7)*(1-u)*(1-u);
}
