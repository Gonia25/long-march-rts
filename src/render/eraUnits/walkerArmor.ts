import { OPEN, type Form, type Motion, type Section } from "./form";
import { Surface } from "./surfaces";

/** Chased plates run across the torso and out along the shoulders.
 * Each contour stores its own unfolding, from the dark inner return to
 * the broad raised edge. The stepped boot has a projecting toe, the
 * arm a sharp forward keel and the chest a flat bed for the crest. */
const cuts={
  strut:[[.892,.947,.93,1.086],[.771,-.926,.31,.694],[-.937,-.884,.912,.767],[-.846,.887,.164,1.041]],
  greave:[[.744,.947,.973,1.054],[.989,-.849,.393,.67],[-.943,-.905,.966,.704],[-.686,.887,.038,.99]],
  tendon:[[.963,-.451,.967,.732],[-.818,-.687,.461,.536],[-.024,1,.046,1.164]],
  helm:[[.99,.073,.968,.93],[.561,-.877,.48,.686],[-.704,-.793,.921,.73],
    [-.917,.337,.026,.919],[-.018,1,.484,1.168]],
  arm:[[1,.066,.961,.88],[.084,-.911,.417,.581],[-.907,.032,.029,.843],[-.08,1,.5,1.213]],
  chest:[[.968,-.41,.95,.681],[.43,-.936,.247,.699],[-.43,-.936,.748,.741],
    [-.968,-.41,.031,.681],[-.667,.821,.097,1.116],[.667,.821,.903,1.116]],
  mantle:[[-.794,-.115,.874,.643],[.29,-.953,.046,.867],[.968,.041,.437,1.232],[.097,1,.931,.874]],
} as const;

/** All points use the normal March joint weights. Mirroring the whole
 * section, including its triangular mitres, keeps the ridges bilateral. */
export function armour(f:Form,s:number,cut:keyof typeof cuts,rows:Section[],
    tile=Surface.Casing,caps=OPEN):void {
  const ring=cuts[cut],lateral=cut==="mantle";
  let last=f.mark,n=0;
  for(let j=0;j<rows.length;j++){
    const [x,y,z,w,d,ink,pose]=rows[j]!;
    const count=w===0&&d===0?1:ring.length;
    const first=f.mark;
    for(let i=0;i<count;i++) {
      const [a,b,u,shade]=ring[i]!;
      // Keep recessed sockets matte. A bright reflected horizon across
      // these dark joints would erase the gap under the next plate.
      const socket=((ink>>8)&255)<65&&(cut==="strut"||cut==="greave"||cut==="tendon");
      f.vertex(s*(lateral?x:x+a*w),lateral?y+a*w:y,z+b*d,ink,count===1?1:shade,
        pose,count===1?.491:u,.018+.964*j/(rows.length-1),tile,socket?0:2);
    }
    if(n)for(let i=0;i<Math.max(n,count);i++){
      const a=last+i%n,b=last+(i+1)%n,c=first+i%count,d=first+(i+1)%count;
      if(n>1)f.triangle(s>0?a:b,s>0?b:a,c);
      if(count>1)f.triangle(s>0?b:d,s>0?d:b,c);
    }
    if((j===0&&(caps&2))||(j===rows.length-1&&(caps&1))) {
      const reverse=j===0?s>0:s<0;
      for(let i=1;i<count-1;i++) {
        if(reverse)f.triangle(first,first+i+1,first+i);
        else f.triangle(first,first+i,first+i+1);
      }
    }
    last=first;
    n=count;
  }
}

type Pin=[x:number,y:number,z:number,pose?:Motion];
const projection=[[.5,.018],[.974,.499],[.5,.982],[.026,.499],[.47,.5]] as const;

/** A folded, kite-cut facing. The pointed ends bite into the underlying
 * shell. Each corner can follow its own end of a moving joint. Order on
 * the right side is foot, outer edge, tip, inner edge, central ridge. */
export function facet(f:Form,s:number,points:[Pin,Pin,Pin,Pin,Pin],
    root:number,edge:number,ridge:number,tile=Surface.Casing):void {
  const first=f.mark;
  for(let i=0;i<points.length;i++) {
    const [x,y,z,pose]=points[i]!;
    const [u,v]=projection[i]!;
    f.vertex(s*x,y,z,i===0?root:i===4?ridge:edge,i===3?.824:1,pose,u,v,tile,2);
  }
  for(let i=0;i<4;i++) {
    const a=first+i,b=first+(i+1)%4;
    f.triangle(s>0?a:b,s>0?b:a,first+4);
  }
}
