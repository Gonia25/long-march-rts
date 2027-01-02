import { SCALE } from "../../sim/math/fixed";
import type { SnapshotEntity } from "../types";
import type { MotifElement,VisualMotifRecipe } from "../signatures/signatureRecipe";
import type { MotifEffects } from "../signatures/motifEffects";
import type { ParticlePool } from "./particles";

// Source and recipient are the exact visible native successful treatment pair.
// This art does not encode medical mechanisms, range, HP, orders or targeting.
const petal=(angle:number,i:number):MotifElement=>({kind:"facet",offset:[Math.cos(angle)*.25,Math.sin(angle)*.25+.08],scale:[.145,.24],rotation:angle-Math.PI/2,start:0,span:1,width:.04,opacity:.74,palette:i%2?"cyan":"cloth"});
const blossom=[0,1,2,3,4,5].map(i=>petal(i*Math.PI/3,i));
const first:VisualMotifRecipe={name:"Origami Repair Blossom",description:"Six porcelain petals unfold in two contrasting crowns at the genuine treated receiver.",shapeId:"origami_crown_a",anchor:"receiver",elements:blossom.slice(0,3),fadeFraction:.81};
const second:VisualMotifRecipe={...first,shapeId:"origami_crown_b",elements:blossom.slice(3)};
const arc=(x:number,y:number,rotation:number,palette:MotifElement["palette"],scale:readonly[number,number],start:number,span:number):MotifElement=>({kind:"arc",offset:[x,y],scale,rotation,start,span,width:.10,opacity:.72,palette});
const leaf:VisualMotifRecipe={name:"Glass-Garden Knot",description:"Two offset jade and ivory glasslike folds interlock at the visible treated receiver.",shapeId:"glass_knot",anchor:"receiver",elements:[arc(-.12,.1,-.65,"cyan",[.28,.39],.35,2.4),arc(.14,.08,.51,"cloth",[.24,.4],.85,2.2)],fadeFraction:.76};
const weave:VisualMotifRecipe={name:"Harmonic Watermark",description:"Three luminous overlapping pearl leaves at the actual visible treatment receiver.",shapeId:"harmonic_watermark",anchor:"receiver",elements:[arc(-.16,.19,-.74,"cloth",[.34,.16],.15,2.4),arc(.16,.19,.74,"cyan",[.34,.16],.6,2.4),arc(0,.35,0,"cloth",[.19,.28],.3,2.5)],fadeFraction:.95};
export function paintMachineTreatment(kind:"nano_medic"|"bio_restorer"|"singularity_harmonizer",source:SnapshotEntity,recipient:SnapshotEntity,sourceY:number,targetY:number,tick:number,particles:ParticlePool,motifs:MotifEffects):void {
 const x=source.posX/SCALE,z=source.posY/SCALE,X=recipient.posX/SCALE,Z=recipient.posY/SCALE;
 const scale=Math.max(.85,Math.min(1.45,targetY));
 if(kind==="nano_medic"){
   particles.ribbon("treatmentMint",x,sourceY,z,X,targetY,Z,1.18);
   particles.ribbon("treatmentPearl",x,sourceY+.025,z,X,targetY+.025,Z,1);
   motifs.emit(first,X,targetY,Z,scale);motifs.emit(second,X,targetY,Z,scale);
   for(let i=1;i<=3;i++){const f=i/4;particles.scatter("recovery",x+(X-x)*f,sourceY+(targetY-sourceY)*f,z+(Z-z)*f,0,0,1,tick+i,.43);}
 }else if(kind==="bio_restorer"){
   motifs.emit(leaf,X,targetY,Z,scale);particles.ribbon("treatmentJade",x,sourceY,z,X,targetY,Z,.86);
   particles.scatter("recovery",X,targetY,Z,0,0,1,tick+recipient.slot,.70);
 }else{
   motifs.emit(weave,X,targetY,Z,scale);particles.ribbon("treatmentPearl",x,sourceY,z,X,targetY+.06,Z,1.48);
   particles.ribbon("treatmentMint",x,sourceY-.07,z,X,targetY-.07,Z,.60);
   particles.scatter("recovery",X,targetY+.18,Z,0,0,1,tick+recipient.slot,.45);
 }
}
