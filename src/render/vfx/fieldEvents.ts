import type { ImpactEvent } from "../../sim/world/fieldEvents";
import type { ParticlePool } from "./particles";

/** World-space impulses in the existing instanced particle budget. The
 * actual rule radius controls the distribution. No full-screen passes. */
export function fieldImpact(pool:ParticlePool,event:ImpactEvent):void{
  const {x,y:z,radius,kind,tick}=event;
  const seed=(tick*7477 + Math.floor(x*971+z*103))|0;
  const earth=kind==="seismic" || kind==="tremor";
  const sun=kind==="warhead" || kind==="flare" || kind==="ashfall";
  const gale=kind==="gale";
  const spores=kind==="blight";
  const gravity=kind==="gravity";
  const impact=kind==="warhead";
  const height=kind==="intercept"?2.25:.2;
  if(sun || kind==="ion" || kind==="intercept"){
    const cold=!sun;
    pool.ribbon(cold?"pulse":"streak",x-.58,height+5.3,z+.4,x,height,z,impact?5:1.55);
    pool.scatter(cold?"ion":"flash",x,height,z,0,0,5,seed,1.64);
    if(impact)pool.spawn("smoke",x,.65,z,6,1.2);
  }
  const count=impact?16:10;
  for(let i=0;i<count;i++){
    const phase=i*Math.PI*2/count + seed%41;
    const dx=Math.cos(phase),dz=Math.sin(phase);
    const d=radius*(.2+((seed>>>i)&15)/32);
    const px=x+dx*d,pz=z+dz*d;
    if(earth){
      pool.ribbon("scree",px,.075,pz,px+dx*.48,.088,pz+dz*.59,.82);
      pool.scatter("powder",px,.18,pz,dx,dz,2,seed+i,1.42);
      pool.scatter("grit",px,.08,pz,dx,dz,1,seed-i,1.15);
    }else if(gale || spores){
      pool.scatter(spores?"recovery":"powder",px,.56,pz,-dz,dx,2,seed+i,gale?2.6:.4);
      if(gale)pool.ribbon("scuff",px,.12,pz,px-dz*.84,.13,pz+dx*.84,.98);
    }else if(sun){
      pool.scatter("slag",px,.19,pz,dx,dz,2,seed+i,impact?1.95:.92);
      pool.scatter("soot",px,.24,pz,dx,dz,1,seed-i,1.33);
    }else {
      pool.scatter(gravity?"plasma":"ion",px,height,pz,-dx,-dz,2,seed+i,.94);
      pool.ribbon(gravity?"beam":"filament",px,height,pz,x+dx*d*.38,height+.7,z+dz*d*.38,.54);
    }
  }
}
