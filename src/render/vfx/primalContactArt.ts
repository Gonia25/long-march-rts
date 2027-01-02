/** Exact Primal receiver-only decorative shapes; no game mechanics. */
import type {Surface} from "../combatArt";
import type {ParticlePool,RibbonKind} from "./particles";
export const PRIMAL_RECEIPT_SIGNATURES=Object.freeze({
  clubman:["Knot Burst","Heel Silt"],
  hero_a1:["Scorpion Sun Notch","Hierakonpolis Clay Seal"],
  rock_slinger:["Pebble Cradle","Dust Thumbprint"],
  spiked_ram_cart:["Timber Saddle Burst","Wheel-Ash Fold"],
  trail_scout:["Trail Notch","Leaf-Dust Stitch"],
} as const);
export type PrimalReceiptId=keyof typeof PRIMAL_RECEIPT_SIGNATURES;
type MaterialParticle=Parameters<ParticlePool["scatter"]>[0];
export function paintPrimalReceipt(pool:ParticlePool,low:boolean,id:PrimalReceiptId,surface:Surface,
    x:number,y:number,z:number,nx:number,nz:number,loss:number,removed:boolean,seed:number){
  const guarded=surface==="guard"||surface==="armor"||surface==="machine";
  const wood=surface==="wood"||surface==="woodHull";
  const stone=surface==="stone"||surface==="concrete"||surface==="earth";
  const wet=surface==="water"||surface==="woodHull"||surface==="metalHull"||surface==="sub";
  const chip:MaterialParticle=wood?"wood":stone?"mortar":wet?"spray":guarded?"alloy":"fibre";
  const cloud:MaterialParticle=wet?"spray":stone?"chalk":"powder";
  const finish:MaterialParticle=wet?"spray":wood?"wood":"grit";
  const s=.80+.25*Math.max(0,Math.min(1,loss)),side=seed&1?1:-1,tx=-nz*side,tz=nx*side;
  const mark=(kind:RibbonKind,a:number,b:number,h:number,A:number,B:number,H:number,power:number)=>
    pool.ribbon(kind,x+(nx*a+tx*b)*s,y+h*s,z+(nz*a+tz*b)*s,
    x+(nx*A+tx*B)*s,y+H*s,z+(nz*A+tz*B)*s,power*s);
  const spend=(kind:MaterialParticle,baseY:number,count:number,st:number,power:number,turn:number)=>
    pool.scatter(kind,x,baseY,z,nx*.78+tx*turn,nz*.78+tz*turn,count,seed+st,power*s);
  const settleY=wet?.11:wood||stone||guarded?y*.68:.075;
  const local=(kind:MaterialParticle,count:number,st:number,power:number)=>spend(kind,settleY,count,st,power,-.28);
  switch(id){
    case "clubman":
      // Rough broad knot burst and low unequal neutral silt scallop.
      mark("scree",.01,-.28,.17,.19,-.03,.04,.99);
      if(!low){mark("scree",.19,-.03,.04,.09,.25,.19,.77);mark("scree",.03,-.12,-.06,.20,.13,.09,.56);}
      spend(chip,y+.04,low?1:2,3,.94,.46);
      spend(cloud,y+.045,1,13,.83,-.31);
      local(finish,removed&&!low?2:1,39,removed?1.13:.64);
      return;
    case "hero_a1":
      // Scorpion Sun Notch: staggered ochre spokes and compact clay fold.
      mark(guarded?"streak":"scree",.015,-.22,.19,.18,-.045,.04,1.08);
      if(!low){mark("scree",.04,-.02,.08,.19,.23,.22,.85);mark("scree",.065,-.145,.035,.16,.17,.01,.58);}
      spend(chip,y+.07,low?1:2,17,.98,-.38);
      spend(cloud,y+.02,1,43,.71,.44);
      local(finish,removed&&!low?2:1,73,removed?1.09:.67);
      return;
    case "rock_slinger":
      // Pebble Cradle: the lifted compact uneven catch. Dust Thumbprint:
      // a short, lower offset returning curve, visible in both detail tiers.
      const rim=wet?"wake":"scree";
      mark(rim,.025,-.18,.09,.15,.025,.18,.77);
      mark(rim,.11,-.16,-.02,.024,.10,-.065,.66);
      if(!low){mark(rim,.15,.025,.18,.05,.16,.035,.62);mark(rim,.024,.10,-.065,.09,.18,.015,.48);}
      spend(stone?"mortar":wet?"spray":"grit",y+.025,low?1:2,11,.70,.29);
      spend(cloud,y+.01,1,31,.64,-.33);
      if(!low)local(finish,1,57,removed?.98:.56);
      return;
    case "spiked_ram_cart":
      // Timber Saddle Burst: local broad rough split; Wheel-Ash Fold below.
      mark("scree",.04,-.31,.14,.23,.03,.19,1.13);
      if(!low){mark("scree",.05,-.27,.065,.17,.29,.02,.93);mark("scree",.085,.06,.02,.24,.21,.23,.64);}
      spend(chip,y+.05,low?1:2,19,1.12,-.49);
      spend(cloud,y+.02,1,61,.96,.35);
      local(finish,removed&&!low?2:1,91,removed?1.22:.73);
      return;
    case "trail_scout":
      // Modest twig-colored angled notch and very small leaf-dust stitch.
      mark("scree",.02,-.16,.11,.11,.045,.02,.64);
      if(!low)mark("scree",.11,.045,.02,.04,.16,.08,.44);
      spend(chip,y+.025,low?1:2,5,.54,.35);
      spend(cloud,y+.035,1,19,.49,-.41);
      local(finish,removed&&!low?3:1,47,removed?.83:.44);
      return;
  }
}
