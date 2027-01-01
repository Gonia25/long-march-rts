import { Form, OPEN, SIDES, TOP, dye, tint, type Point } from "./form";
import { Surface } from "./surfaces";
import { enamel } from "./filigree";
import type { Look } from "./wardrobe";
import { seam } from "./vesselForm";

const oak=0x95633b, walnut=0x4e2c1c, flax=0xeed195, vermilion=0x9a2a18;
type Face=(x:number,y:number)=>Point;

/** Sign painting in sail coordinates. Divide at the central crease
 * so each side follows the wind in the canvas below it. */
function device(f:Form,id:string,at:Face,fore:boolean,ink:number):void {
  const ivory=0xffeac0, gold=0xe6a43d;
  if(!f.close){
    // At army scale use the broad strokes of the same device. They
    // share the cloth's two-column interpolation and its wind pose.
    if(id==="heavy_quadrireme"){
      enamel(f,"z",[at(0,.162),at(.662,.5),at(0,.837),at(-.662,.5)],ivory);
    }else if(id==="frigate"){
      const E=at(.184,.5), W=at(-.184,.5);
      enamel(f,"z",[E,at(0,.914),W,at(0,.086)],ink);
      const near=(x:number,y:number):Point=>{
        const [u,v,z]=at(x,y);
        return [u,v,z+.013];
      };
      enamel(f,"z",[near(.809,.5),near(0,.603),near(-.809,.5),near(0,.397)],0x2c5173);
    }else for(const s of SIDES){
      const p=(x:number,y:number):Point=>at(x*s,y);
      if(id==="war_galleon")enamel(f,"z",[p(0,.28),p(.468,.357),p(.892,.847),p(0,.572)],ink);
      else if(id==="war_trireme")enamel(f,"z",[p(.021,.221),p(.545,.306),p(.806,.813),p(.452,.71)],ink);
      else if(id==="troop_galley")enamel(f,"z",[p(0,.799),p(.733,.41),p(.443,.324),p(0,.562)],ink);
      else enamel(f,"z",[p(0,.221),p(.632,.341),p(.839,.786),p(.163,.521)],ink);
    }
    return;
  }
  if(id==="war_galleon"||id==="frigate"){
    // The long courses carry a full device. Echo it on the shorter
    // forward mast, sharing vertices through each coloured centre.
    const mark=(x:number,y:number,c:number)=>f.vertex(...at(x,y),c,1,f.pose,.5,.5,Surface.Grain);
    const royal=id==="war_galleon";
    const heart=mark(0,.5,royal?0x731610:0x233b54);
    const north=mark(0,royal?.899:.93,royal?gold:ink);
    const south=royal?heart:mark(0,.07,ink);
    for(const s of SIDES){
      const face=(a:number,b:number,c:number)=>s<0?f.triangle(a,c,b):f.triangle(a,b,c);
      if(royal){
        const wing=mark(.531*s,.52,ink), tip=mark(.829*s,.864,ink);
        const neck=mark(.165*s,.683,ink), root=mark(.225*s,.335,0x7b1610);
        face(heart,wing,tip);
        face(heart,tip,neck);
        face(heart,neck,north);
        face(heart,root,wing);
        if(!fore){
          const tail=mark(.396*s,.179,ink), fork=mark(.089*s,.107,ink);
          face(heart,fork,root);
          face(fork,tail,root);
        }
      }else{
        const head=mark(.221*s,.603,ink), foot=mark(.221*s,.397,ink);
        const west=mark(.732*s,.5,0x4577a9);
        face(heart,head,north);
        face(heart,west,head);
        face(heart,foot,west);
        face(heart,south,foot);
        if(!fore)for(const t of SIDES){
          enamel(f,"z",[at(.17*s,.5+t*.087),at(.489*s,.5+t*.297),at(.241*s,.5+t*.021)],gold);
        }
      }
    }
    return;
  }
  for(const s of SIDES){
    const p=(x:number,y:number):Point=>at(x*s,y);
    if(id==="war_trireme"){
      // Two coils rising out of a single azure wave.
      enamel(f,"z",[p(0,.121),p(.481,.246),p(.694,.5),p(.303,.387),p(0,.309)],ink);
      enamel(f,"z",[p(.326,.502),p(.679,.5),p(.543,.751),p(.211,.834)],ink);
      enamel(f,"z",[p(.018,.441),p(.179,.588),p(.019,.736)],gold);
    }else if(id==="heavy_quadrireme"){
      for(const t of SIDES){
        enamel(f,"z",[p(.005,.5+t*.194),p(.005,.5+t*.337),
          p(.515,.5),p(.316,.5)],ivory);
        enamel(f,"z",[p(.218,.5+t*.371),p(.547,.5+t*.253),
          p(.743,.5),p(.569,.5)],gold);
      }
    }else if(id==="troop_galley"){
      enamel(f,"z",[p(0,.808),p(.707,.509),p(.312,.5),p(0,.601)],ink);
      enamel(f,"z",[p(0,.464),p(.628,.214),p(.303,.173),p(0,.257)],0x985222);
    }else{
      // Reed and copper petals fan from the foot of the river sail.
      enamel(f,"z",[p(.042,.499),p(.478,.538),p(.846,.784),p(.419,.695)],ink);
      enamel(f,"z",[p(.003,.509),p(.223,.662),p(0,.912)],0xb86122);
      enamel(f,"z",[p(0,.164),p(.428,.258),p(.763,.464),p(.057,.426)],ink);
    }
  }
}

function cloth(f:Form,l:Look,z:number,base:number,w:number,h:number,upper=false):void {
  const {id}=l, fore=z>0;
  const red=id==="heavy_quadrireme", white=id==="frigate", escort=id==="war_trireme";
  const copper=id==="river_galley", troop=id==="troop_galley", royal=id==="war_galleon";
  const trim=red?0xa53828:escort?0x214b75:white?0x264061:royal?vermilion:copper?0xa84920:0x2c666e;
  const field=white?0xfff5db:red?0xebbc73:escort?0xe8eddb:royal?0xffdda0:flax;
  const foot=(troop?1.012:copper?.727:royal?1.052:white?.961:.9)*w;
  const head=(troop?.61:copper?1.081:royal?.859:white?.776:.925)*w;
  const fabric=f.mark;
  // Slacken the centre of the foot and bow both leeches into the
  // wind. Keep the head taut along the actual yard. The lining shares
  // all stations and is darker under the top sail.
  const width=f.close&&!upper?3:2;
  const steps=upper&&!f.close?2:3;
  const points:Point[]=[];
  for(let back=0;back<2;back++){
    for(let j=0;j<steps;j++){
      const start=f.mark, r=j/(steps-1);
      for(let i=0;i<width;i++){
        const u=i/(width-1), x=u*2-1, centre=1-Math.abs(x);
        const half=r===0?foot:r===1?head:w;
        const lift=r===0?centre*.082:r===1?1:.49-centre*.02;
        const depth=r===1?0:r===0?.057+centre*.059:.172+centre*.083;
        const pt:Point=[x*half+.029*h*(1-r),base+h*lift,z+h*depth];
        if(!back)points.push(pt);
        const edge=r===0?dye(tint(field,.63),2):r===1?field:centre?field:tint(field,.863);
        const color=red&&(centre||!f.close)?trim:upper&&royal&&r===0?dye(0x95371a,3):back&&centre&&r===0?trim:edge;
        f.vertex(...pt,color,(back?.889:1)*(centre?1.061:.971),f.pose,u,r,Surface.Canvas);
      }
      if(j)seam(f,start-width,start,width,back===1);
    }
  }
  if(!upper){
    // Barycentric interpolation on the *same* triangles as the cloth
    // keeps marks at their embroidered edge in wind and at rest.
    const at:Face=(x,y)=>{
      const a=x<0||width===2?0:1,b=y<.5?0:1;
      const u=(x+1)*(width-1)*.5-a,v=y*2-b;
      const corner=a+width*b;
      const flip=u+v>1, p=points[corner+(flip?width+1:0)]!;
      const q=points[corner+1]!,r=points[corner+width]!;
      const mix=(k:0|1|2)=>p[k]+(q[k]-p[k])*(flip?1-v:u)+(r[k]-p[k])*(flip?1-u:v);
      return [mix(0),mix(1),mix(2)+.021+h*.033];
    };
    device(f,id,at,fore,trim);
  }
  f.drape(fabric,base+h,h);
  f.surface=Surface.Timber;
  if(f.close)f.shaft([-head*1.082,base+h,z],[head*1.082,base+h,z],.023,oak,.019,walnut,3,OPEN);
}

export function rig(f:Form,l:Look,z:number,h:number,w:number):void {
  const swift=l.id==="frigate";
  f.shaft([0,.234,z],[0,h+.184,z],f.close?.046:.061,walnut,f.close?.021:0,oak,3,TOP);
  if(l.period>=7){
    cloth(f,l,z,.574,w,(h-.569)*.551);
    cloth(f,l,z,h-(h-.556)*.398,w*(swift?.778:.732),(h-.556)*.398,true);
  }else if(l.id==="fishing_boat"){
    f.shaft([-.433,.539,z],[.163,h+.064,z],.036,walnut,.021,oak,3,OPEN);
    f.surface=Surface.Canvas;
    const sail=f.mark;
    f.fabric([[-.415,.583,z],[-.132,1.012,z+.023],[.503,.648,z+.146]],dye(0x285775,2));
    f.fabric([[-.132,1.012,z+.023],[.149,h,z],[.503,.648,z+.146]],flax);
    f.fabric([[-.415,.583,z],[-.329,.724,z+.051],[.503,.649,z+.156]],0xee8e38);
    f.drape(sail,h,h-.583);
  }else cloth(f,l,z,.648,w,h-.648);
  const flag=f.mark;
  f.surface=Surface.Canvas;
  f.fabric([[0,h+.171,z],[0,h-.038,z],[.061,h+.078,z-(swift?.672:.479)]],dye(l.cloth,5));
  if(f.close&&swift)f.fabric([[0,h+.064,z],[0,h-.066,z],[.128,h-.13,z-.713]],0xffefce);
  f.drape(flag,z,swift?.71:.479,"flag");
  f.surface=Surface.Timber;
  if(f.close)for(const s of SIDES)f.shaft([s*w*.579,.343,z-.389],[0,h,z],.018,walnut,0,walnut,3,OPEN);
}
