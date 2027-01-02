import {Form,type Point,type Motion} from "./form";
import {Surface} from "./surfaces";
import {walkerProfile} from "./walkerProfiles";
/** Eight fitted, original fictional mechanical ornaments on existing opaque instances, with no separate draw or simulation input. */
export const MACHINE_ORNAMENTS=Object.freeze({
  aa_mech:{tag:-101,name:"Clockwork Orchard"},combat_walker:{tag:-102,name:"Foundry Footprint"},siege_walker:{tag:-103,name:"Basalt Bellows"},laser_aa_walker:{tag:-104,name:"Blueglass Vane"},swarm_titan:{tag:-105,name:"Petal Hive Lock"},plasma_suppressor:{tag:-106,name:"Tripod Sundial"},stellar_siege_titan:{tag:-107,name:"Stellar Cathedral Window"},singularity_colossus:{tag:-108,name:"Gravity Crown"},
} as const);
type Id=keyof typeof MACHINE_ORNAMENTS;
const P=(x:number,y:number,z:number):Point=>[x,y,z];const ivory=0xf5ebd8;
/** A fitted colored facet preserves the original 440/150 triangle budget. */
function bevel(f:Form,outline:Point[],centre:Point,pivot:Point,tag:number,colors:[number,number,number],scale:Point):void {
 const [sx,sy,sz]=scale;
 const point=(p:Point,ink:number,finish:0|1|2|3)=>{const pose:Motion=[(p[0]-pivot[0])*sx,(p[1]-pivot[1])*sy,tag/256];return f.vertex(p[0]*sx,p[1]*sy,p[2]*sz,ink,1,pose,.5,.5,Surface.Casing,finish);};
 const out=outline.map((p,i)=>point([p[0],p[1],p[2]+.012*(i===0?1:0)],i===0?colors[2]:i%2?colors[0]:colors[1],i===0?3:2));
 let signedArea=0;for(let i=0;i<outline.length;i++){const a=outline[i]!,b=outline[(i+1)%outline.length]!;signedArea+=a[0]*b[1]-b[0]*a[1];}
 for(let i=1;i+1<out.length;i++)f.triangle(out[0]!,out[signedArea>0?i:i+1]!,out[signedArea>0?i+1:i]!);void centre;
}
function strip(f:Form,points:Point[],width:number,pivot:Point,tag:number,colors:[number,number,number],scale:Point):void {
 for(let i=0;i+1<points.length;i++){const a=points[i]!,b=points[i+1]!;const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,w=width*(i===0||i===points.length-2?.72:1),nx=-dy*w/l,ny=dx*w/l;bevel(f,[P(a[0]+nx,a[1]+ny,a[2]),P(a[0]-nx,a[1]-ny,a[2]),P(b[0]-nx,b[1]-ny,b[2]),P(b[0]+nx,b[1]+ny,b[2])],P((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),pivot,tag,colors,scale);}
}
function facet(f:Form,x:number,y:number,z:number,w:number,h:number,pivot:Point,tag:number,colors:[number,number,number],scale:Point):void {bevel(f,[P(x-w,y,z),P(x-w*.55,y-h,z),P(x+w*.55,y-h,z),P(x+w,y,z),P(x+w*.55,y+h,z),P(x-w*.55,y+h,z)],P(x,y,z),pivot,tag,colors,scale);}
export function machineOrnament(f:Form,id:string):void {
 if(!(id in MACHINE_ORNAMENTS))return;const key=id as Id,tag=MACHINE_ORNAMENTS[key].tag;
 const fixed=key==="siege_walker"||key==="laser_aa_walker"||key==="plasma_suppressor";const q=fixed?1:walkerProfile(key).scale;const scale:Point=fixed?[1,1,1]:[q*.824,q,q*.883];
 switch(key){
 case "aa_mech":{const p=P(0,1.365,.402),c:[number,number,number]=[0x5d4930,0xcca55b,0xffe6a3];for(const [x,y,w,h] of [[-.102,1.32,.045,.055],[0,1.383,.057,.076],[.109,1.337,.045,.059]])facet(f,x!,y!,.414,w!,h!,p,tag,c,scale);break;}
 case "combat_walker":{const p=P(-.42,.51,.352),c:[number,number,number]=[0x593d2a,0xc1894b,0xffd18e];const n=f.close?5:3,arc:Point[]=[];for(let i=0;i<=n;i++){const a=Math.PI*.20+i/n*Math.PI*1.60;arc.push(P(p[0]+.117*Math.cos(a),p[1]+.125*Math.sin(a),p[2]+.012*Math.sin(a)));}strip(f,arc,.013,p,tag,c,scale);break;}
 case "siege_walker":{const p=P(0,.944,.657),c:[number,number,number]=[0x6a2f21,0xc4703e,0xffbc75];for(let i=0;i<(f.close?5:3);i++){const n=f.close?5:3,x=(i-(n-1)/2)*.092,w=.040,h=.118-.024*Math.abs(i-(n-1)/2);bevel(f,[P(x-w,.945-h,.653),P(x+w,.945-h*.81,.656),P(x+w,.945+h*.87,.657),P(x-w,.945+h,.655)],P(x,.945,.666),p,tag,c,scale);}break;}
 case "laser_aa_walker":{const p=P(.52,1.24,.375),c:[number,number,number]=[0x19354c,0x5898c4,0xd7f9ff];bevel(f,[P(.421,1.139,.381),P(.618,1.199,.391),P(.526,1.538,.372),P(.474,1.391,.397)],P(.505,1.281,.403),p,tag,c,scale);if(f.close)strip(f,[P(.493,1.247,.424),P(.514,1.420,.403),P(.526,1.524,.379)],.011,p,tag,[0x36576f,0x86c5de,ivory],scale);break;}
 case "swarm_titan":{const p=P(0,1.42,.566),c:[number,number,number]=[0x503047,0xbb815c,0xffe2b0];for(const [x,y,w,h] of [[-.195,1.392,.057,.058],[-.12,1.57,.056,.052],[.01,1.617,.055,.052],[.143,1.546,.052,.050],[.208,1.415,.057,.054]])bevel(f,[P(x!-w!,y!,.568),P(x!,y!-h!,.568),P(x!+w!,y!,.568),P(x!,y!+h!,.568)],P(x!,y!,.568),p,tag,c,scale);break;}
 case "plasma_suppressor":{const p=P(-.087,1.063,.055),c:[number,number,number]=[0x63384b,0xc48491,0xf7cf9f];for(let i=0;i<3;i++){const a=i*Math.PI*2/3-.2,ca=Math.cos(a),sa=Math.sin(a),x=p[0],y=p[1];strip(f,[P(x+.037*ca,y+.036*sa,.242),P(x+.108*ca,y+.108*sa,.252),P(x+.145*ca-.058*sa,y+.145*sa+.058*ca,.241)],.015,p,tag,c,scale);}break;}
 case "stellar_siege_titan":{const p=P(0,1.446,.56),c:[number,number,number]=[0x314d74,0x73c0dc,0xeaecff];const n=f.close?5:3;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*.076,h=.205-.037*Math.abs(i-(n-1)/2),y=1.53;bevel(f,[P(x-.021,y,.583),P(x+.021,y,.583),P(x+.018,y+h*.69,.548),P(x,y+h,.505),P(x-.018,y+h*.69,.548)],P(x,y+h*.45,.572),p,tag,c,scale);}break;}
 case "singularity_colossus":{const p=P(0,1.445,.59),c:[number,number,number]=[0x544a82,0x5ad9e3,0xf2eeff];for(const s of [-1,1]){strip(f,[P(s*.265,1.306,.471),P(s*.284,1.461,.495),P(s*.149,1.605,.566),P(s*.079,1.569,.588)],.018,p,tag,c,scale);}break;}
 }
}
