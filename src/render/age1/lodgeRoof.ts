import { Age1AtlasTile as T } from "./atlas";
import type { Age1Part } from "./geometry";
import { sheet } from "./lodgeJoinery";
import type { ArchitectureSetId } from "../types";
import { HOMELAND } from "./traditions";

const {sin,cos,PI} = Math;
type Ring = [r:number,y:number];

/** Build the courses together. The top of each mat tucks behind its
 * neighbour, following the same warped edge right over the doorway. */
export function lodgeRoof(parts:Age1Part[], region:ArchitectureSetId, hall:boolean, close:boolean) {
  const local=HOMELAND[region], tent=region==="Steppe-Nomad";
  const [base,first,second,peak] = hall ? local.hall : local.hut;
  const profile:Ring[] = hall ? [
    [base![0]+(tent?.11:.18),base![1]+(tent?.19:.226)],
    [first![0]+.096, first![1]+.068],
    [second![0]+.116, second![1]-.031],
    [.247,local.vent-.048],
  ] : [
    [base![0]+.094,base![1]+.095],
    [(first![0]+second![0])*.589,(first![1]+second![1])*.5-.008],
    [.13,peak![1]+.03],
  ];
  const last=profile.length-1;
  const locks=hall ? (close?36:24) : (close?18:12);
  const grain=(hall?.064:.039)*(tent?.41:1);
  const thickness=(hall?.134:.074)*(tent?.58:1);
  const xyz:number[]=[], uv:number[]=[], indices:number[]=[], normals:number[]=[];

  function rim(a:number,j:number):Ring {
    const [r,y]=profile[j]!;
    if(j===last) return [r,y];
    const front=Math.max(0,cos(a)),back=Math.max(0,-cos(a));
    const lift=hall ? (j===0?.487:j===1?.103:0) : j===0?.145:0;
    const edge=sin(6*a+j)*.77+.57*cos(13*a+1.1)+.24*cos(11*a+y);
    const sag=sin(17*a+j*5)*.58+.39*cos(7*a)+.47*cos(5*a+j);
    return [
      r+grain*edge+front**18*lift*.109-(hall && j===0?back**4*.115:0),
      y+grain*sag+front**16*lift,
    ];
  }
  if(tent){
    // Hide is tensioned over the frame rather than laid in loose reeds.
    // Follow five existing radial seams and leave the doorway clear.
    const ties:number[]=[],tex:number[]=[],faces:number[]=[];
    const w=hall?.036:.022;
    for(let i=1;i<6;i++){
      const a=2*PI*i/6,x=sin(a),z=cos(a);
      for(let j=-1;j<=last;j++){
        const [r,y]:Ring=j<0 ? (hall?[2.048,1.452]:[1.072,.891]) : rim(a,j);
        const k=ties.length/3;
        for(const s of [-1,1]){
          ties.push((r+.014)*x+s*w*z,y+.013,(r+.014)*z-s*w*x);
          tex.push(s>0?1:0,(j+1)/(last+1));
        }
        if(j<last)faces.push(k,k+1,k+2, k+1,k+3,k+2);
      }
    }
    parts.push({geometry:sheet(ties,tex,faces),tile:T.Rope,color:0x90603d});
  }

  for(let course=0;course<last;course++) {
    const rows=close && hall && !tent && course===0 ? [0,.35,1] : [0,1];
    const repeat=last-course+1;
    const strips=locks/repeat;
    const inset=course+1===last ? 0 : thickness;
    const start=xyz.length/3;
    for(let section=0; section<repeat;section++){
      for(let i=0;i<=strips;i++) {
        const id=section*strips+i, a=2*PI*id/locks;
        const x=sin(a), z=cos(a);
        const [r,y]=rim(a,course), [top,h]=rim(a,course+1);
        const pitch=(r-top+inset)/Math.max(.22,h-y);
        const bend=sin(6*a+course)+.5*cos(13*a+1.1);
        const k=xyz.length/3;
        for(const t of rows) {
          const weight=1-t;
          const lip=thickness*.28*sin(PI*t);
          const radius=r*weight+(top-inset)*t+lip;
          const up=pitch*(t===0?.646:1.11);
          const nx=x+.117*z*bend*weight, nz=z-.117*x*bend*weight;
          const len=Math.hypot(nx,up,nz);
          xyz.push(radius*x,y*weight+(h+.16*inset)*t,radius*z);
          uv.push(i/strips,t);
          normals.push(nx/len,up/len,nz/len);
        }
        if(i===0)continue;
        const prev=k-rows.length;
        for(let j=0;j<rows.length-1;j++) {
          const p=prev+j, q=k+j;
          indices.push(p,q,p+1, q,q+1,p+1);
        }
      }
    }
    // The regional clay or pale inlay follows the actual hem, including
    // the lifted entrance. The strip rides just proud of the mat.
    if(course===1 && (region==="Ashlar-Imperial" || region==="Luminous-Cyber")){
      const clay=region==="Ashlar-Imperial";
      const trim:number[]=[], tex:number[]=[], faces:number[]=[];
      for(let i=0;i<=locks;i++){
        const k=start+(i+Math.min(repeat-1,Math.floor(i/strips)))*rows.length;
        for(const t of [0,.157]){
          for(let j=3*k;j<3*k+3;j++){
            trim.push(xyz[j]!*(1-t)+xyz[j+3]!*t+.023*normals[j]!);
          }
          tex.push(i/locks,t/.157);
        }
        const p=i*2;
        if(i<locks)faces.push(p,p+2,p+1, p+2,p+3,p+1);
      }
      parts.push({geometry:sheet(trim,tex,faces),tile:clay?T.Daub:T.Stone,color:clay?0xdf7039:0x94dacf});
    }
    // Uneven split reed tips break the edge against the sky and next
    // course. The roots share vertices with the main surface.
    if(!tent && (close || course===0)) {
      for(let i=0;i<locks;i++) {
        const left=start+rows.length*(i+Math.floor(i/strips)), right=left+rows.length;
        const split=close && (hall ? course<2 : course===0 && i%3===1);
        const lean=sin(i*5.1+course)*.082;
        const teeth=split ? [.216+lean,.52+lean,.83+lean] : [.51+lean*2.94];
        let prior=left;
        for(const [j,t] of teeth.entries()) {
          const phase=course*5+i*2.62+j*1.02;
          const reach=grain*(j===1?.46:1.87+.84*sin(phase)+.57*cos(phase*2.15));
          const drift=grain*.43*cos(phase*4.08);
          const tip=xyz.length/3;
          const angle=2*PI*(i+t)/locks;
          for(let m=0;m<3;m++) {
            const delta=m===1 ? -reach :
              m===0 ? reach*.276*sin(angle)+drift*cos(angle) : reach*.276*cos(angle)-drift*sin(angle);
            xyz.push(xyz[left*3+m]!*(1-t)+xyz[right*3+m]!*t+delta);
            normals.push(normals[left*3+m]!);
          }
          uv.push((i%strips+t)/strips,.016);
          if(!split)indices.push(left,tip,right);
          else if(j===1)indices.push(left,prior,tip, left,tip,right);
          else if(j===2)indices.push(prior,tip,right);
          prior=tip;
        }
      }
    }
  }
  parts.push({geometry:sheet(xyz,uv,indices,normals),tile:tent?T.StretchedHide:T.Thatch,color:local.thatch});
  smokeRing(parts,hall?local.vent:peak![1]+.056,hall,close);
}

/** Bent wood and individual windings, tilted and pinched where the
 * cords draw them in. The centre follows the existing smoke emitter. */
function smokeRing(parts:Age1Part[],vent:number,hall:boolean,close:boolean){
  const r=hall?.349:.191, count=hall?(close?14:10):(close?10:7);
  const winding=hall?(close?[0,2,5,7,10,12]:[0,2,5,8]):(close?[1,3,6,9]:[1,4]);
  const wood:number[]=[],grain:number[]=[],faces:number[]=[];
  const pit:number[]=[0,vent-r*.49,0],dark:number[]=[.5,.5],bowl:number[]=[];
  const cord:number[]=[],tex:number[]=[],ties:number[]=[];
  for(let i=0;i<=count;i++){
    const u=i/count, a=2*PI*u+.21;
    const x=sin(a), z=cos(a);
    const radius=r*(1+.076*sin(3*a+.3)+.074*cos(5*a-1.13)-.033*cos(2*a));
    const h=vent+r*(.046*sin(3*a+2)+.061*cos(4*a+1.4)+.074*sin(a+.25));
    const k=wood.length/3;
    wood.push(x*radius*.935,vent-r*.46,z*radius*.935,
      x*radius*1.065,h-r*.02,z*radius*1.065,
      x*radius*.641,h+r*.061,z*radius*.641);
    grain.push(.05,u,.55,u,.94,u);
    pit.push(x*radius*.641,h+r*.061,z*radius*.641);
    dark.push(.5+x*.45,.5+z*.45);
    if(i<count){
      faces.push(k,k+3,k+1, k+3,k+4,k+1, k+1,k+4,k+2, k+4,k+5,k+2);
      bowl.push(0,i+1,i+2);
    }
    if(!winding.includes(i))continue;
    const w=r*(.126+.046*cos(i*5.1));
    const lean=r*.113*sin(i+1);
    const j=cord.length/3;
    const band=(scale:number,y:number,v:number)=>{
      for(const s of [-1,1]){
        const t=s*w+v*lean;
        cord.push(radius*scale*x+z*t,h+r*y,radius*scale*z-x*t);
        tex.push(s>0?1:0,v);
      }
    };
    band(1.037,-.38,0);
    band(1.151,.049,.371);
    band(.857,.174,.683);
    band(.525,-.035,1);
    ties.push(j,j+1,j+2,j+1,j+3,j+2, j+2,j+3,j+4,j+3,j+5,j+4, j+4,j+5,j+6,j+5,j+7,j+6);
    if(close && i%3!==0){
      const side=i%2===0 ? r*.29 : -r*.32;
      cord.push(radius*1.37*x+z*side,h-r*.41,radius*1.37*z-x*side);
      tex.push(.53,0);
      ties.push(j+2,j+8,j+3);
    }
  }
  parts.push(
    {geometry:sheet(wood,grain,faces),tile:T.Timber,color:0xc3a680},
    {geometry:sheet(pit,dark,bowl),tile:T.Char,color:0x704533},
    {geometry:sheet(cord,tex,ties),tile:T.Rope,color:0xbb8b5c},
  );
}
