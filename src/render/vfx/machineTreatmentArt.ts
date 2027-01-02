import { SCALE } from "../../sim/math/fixed";
import type { SnapshotEntity } from "../types";
import type { MotifElement,VisualMotifRecipe } from "../signatures/signatureRecipe";
import type { MotifEffects } from "../signatures/motifEffects";
import type { ParticlePool } from "./particles";

// Source and recipient are the exact visible native successful treatment pair.
// This art does not encode medical mechanisms, range, HP, orders or targeting.
const petal=(angle:number,i:number):MotifElement=>({kind:i%2?"arc":"facet",offset:[Math.cos(angle)*(.20+i%3*.012),Math.sin(angle)*.19+.105],scale:[i%2?.103:.061,.161+i%3*.012],rotation:angle-Math.PI/2,start:-.82+i*.07,span:1.75+i%3*.13,width:i%2?.055:.035,opacity:i%2?.72:.58,palette:i%2?"cyan":"cloth"});
const blossom=[0,1,2,3,4,5].map(i=>petal(i*Math.PI/3+([.08,-.13,.06,.12,-.09,.03][i]!),i));
// Original exact six-petal motif, not a second contact. Two soft translucent
// porcelain/mint folds open in small staggered groups and settle down; there
// are no opaque beige plates or independent status/area indicators. Narrow
// alternating ivory folds and curved mint edges remain visible at the
// ordinary camera without covering the actual treated actor.
const first:VisualMotifRecipe={name:"Origami Repair Blossom",description:"Six porcelain petals unfold in two contrasting crowns at the genuine treated receiver.",shapeId:"origami_crown_a",anchor:"receiver",elements:blossom.slice(0,3),fadeFraction:.81,receiptMaterial:"glass",receiptChoreography:{mode:"rosette",life:.47,stagger:.09,spread:.24,twist:.31,lift:.019,pulse:.22}};
const second:VisualMotifRecipe={...first,shapeId:"origami_crown_b",elements:blossom.slice(3),receiptDelay:.045,receiptChoreography:{mode:"fold",life:.43,stagger:.11,spread:.22,twist:-.28,lift:.017,pulse:.18}};
const arc=(x:number,y:number,rotation:number,palette:MotifElement["palette"],scale:readonly[number,number],start:number,span:number):MotifElement=>({kind:"arc",offset:[x,y],scale,rotation,start,span,width:.10,opacity:.72,palette});
// The original atlas locates these two exclusive decorations on the actual
// caregiver's own visible case/chest, not the receiving actor. Existing
// separate receiver motifs and the exact native successful treatment stay.
const leaf:VisualMotifRecipe={name:"Glass-Garden Knot",description:"Two offset jade and ivory glasslike folds interlock on the visible Bio Restorer's own local case, only during a genuine completed treatment.",shapeId:"glass_knot",anchor:"source",elements:[arc(-.105,.075,-.65,"cyan",[.22,.31],.35,2.4),arc(.115,.065,.51,"cloth",[.20,.31],.85,2.2)],fadeFraction:.76,receiptMaterial:"glass",receiptChoreography:{mode:"curl",life:.44,stagger:.07,spread:.25,twist:.30,lift:.019,pulse:.16}};
const weave:VisualMotifRecipe={name:"Harmonic Watermark",description:"Three concentric pearl-green leaf edges weave across the visible Harmonizer's own local chest on actual completed treatment.",shapeId:"harmonic_watermark",anchor:"source",elements:[arc(-.12,.13,-.74,"cloth",[.27,.13],.15,2.4),arc(.12,.13,.74,"cyan",[.27,.13],.6,2.4),arc(0,.245,0,"cloth",[.15,.22],.3,2.5)],fadeFraction:.95,receiptMaterial:"glass",receiptChoreography:{mode:"rosette",life:.52,stagger:.11,spread:.28,twist:-.22,lift:.023,pulse:.20}};
export function paintMachineTreatment(kind:"nano_medic"|"bio_restorer"|"singularity_harmonizer",source:SnapshotEntity,recipient:SnapshotEntity,sourceY:number,targetY:number,tick:number,particles:ParticlePool,motifs:MotifEffects):void {
 const x=source.posX/SCALE,z=source.posY/SCALE,X=recipient.posX/SCALE,Z=recipient.posY/SCALE;
 const scale=Math.max(.85,Math.min(1.45,targetY));
 if(kind==="nano_medic"){
   particles.ribbon("treatmentMint",x,sourceY,z,X,targetY,Z,1.18);
   particles.ribbon("treatmentPearl",x,sourceY+.025,z,X,targetY+.025,Z,1);
   motifs.emit(first,X,targetY,Z,scale);motifs.emit(second,X,targetY,Z,scale);
   for(let i=1;i<=3;i++){const f=i/4;particles.scatter("recovery",x+(X-x)*f,sourceY+(targetY-sourceY)*f,z+(Z-z)*f,0,0,1,tick+i,.43);}
 }else if(kind==="bio_restorer"){
   motifs.emit(leaf,x,sourceY+.06,z,Math.max(.75,Math.min(1.10,sourceY)),source.facing/SCALE);particles.ribbon("treatmentJade",x,sourceY,z,X,targetY,Z,.86);
   particles.scatter("recovery",X,targetY,Z,0,0,1,tick+recipient.slot,.70);
 }else{
   motifs.emit(weave,x,sourceY+.07,z,Math.max(.75,Math.min(1.10,sourceY)),source.facing/SCALE);particles.ribbon("treatmentPearl",x,sourceY,z,X,targetY+.06,Z,1.48);
   particles.ribbon("treatmentMint",x,sourceY-.07,z,X,targetY-.07,Z,.60);
   particles.scatter("recovery",X,targetY+.18,Z,0,0,1,tick+recipient.slot,.45);
 }
}
