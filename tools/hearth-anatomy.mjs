/**
 * Adapt the original forearm, elbow, knee, ankle and knuckle courses to
 * each of the six fitted Hearth outfits. Only this offline tailor calls
 * the source sculptor. Each outfit still ships one animated skin.
 */
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Sculpture, arm, leg, boot, clenched, pair } from "./scorpion-limbs.mjs";

export const complexions={
  civilian:0xad6c48, civilian_f:0xb97851, clubman:0x9b593c,
  rock_slinger:0xb4744e, trail_scout:0x98583e, hearth_shaman:0xa6694c,
};
// Upper arm, thigh, hand, shoe, wrist leather, binding and shoulder.
const build={
  civilian:[.955,.99,.99,1.02,0x583522,0xbd935d,0x9a704d],
  civilian_f:[.742,.901,.844,.909,0x754533,0xe0b274,0xb28d6b],
  clubman:[1.12,1.105,1.072,1.07,0x4b2922,0xb25631,0],
  rock_slinger:[.863,.927,.939,.968,0x673b2b,0xd89d56,0],
  trail_scout:[.908,.947,.97,.95,0x774e32,0xdbb579,0x826344],
  hearth_shaman:[.824,.89,.911,.96,0x6f3825,0xd1a04f,0x8b5949],
};
const sat=x=>Math.max(0,Math.min(1,x));

// Select whole rings, including the end poles. The patella and elbow
// share their binding and clearance at every distance.
const lower={
  arm:[[0,2,4,6,7,10,12],[0,2,4,6,10,12],[0,2,6,10,12]],
  calf:[[0,1,3,6],[0,1,3,6],[0,2,4,6]],
  knee:[[0,2,3,4],[0,2,3,4],[0,2,4]],
  boot:[[0,1,2,5,6],[0,2,5,6],[0,2,4,6]],
  palm:[[0,1,3,5],[0,2,5],[0,2,5]],
  thumb:[[],[],[]], band:[[0,1],[],[]],
};
class Outfit extends Sculpture {
  cuts=[[],[],[]];
  constructor(bones,role){
    super(1,bones);
    this.role=role;
    this.profile=build[role];
    this.skinTone=complexions[role];
  }
  loft(rows,count,sample,offset=0){
    const part=this.part==="arm" && rows.length===2 ? "band" :
      this.part==="leg" ? (rows[0].pole?"calf":"knee") :
      this.part==="palm" && rows.length===3 ? "thumb" : this.part;
    if(part==="band" && this.role!=="clubman")return;
    this.section=part;
    if(part==="arm"){
      // Roll the cap inwards over the shoulder instead of closing it
      // at the widest ring. The sleeve follows the same muscle seam.
      rows.splice(-1,0,[1.455,.205,-.004,.069,.067,.985,this.skinTone]);
      rows[9]=[1.347,.247,.004,.079,.085,.986,this.skinTone];
      rows[10]=[1.404,.225,.001,.091,.092,1.082,this.skinTone];
    }
    const rings=[];
    const first=this.points.length/3;
    super.loft(rows,count,(row,u,v,i,k)=>{
      this.row=row;
      this.col=i;
      this.u=u;
      this.v=v;
      const index=sample(row,u,v,i,k);
      (rings[k]??=[]).push(index);
      return index;
    },offset);
    for(let tier=0;tier<3;tier++){
      const ids=this.cuts[tier], n=Math.min(count,tier===0?5:tier===1?4:3);
      const emit=(a,b,c)=>this.mirror?ids.push(a,c,b):ids.push(a,b,c);
      let last;
      for(const k of lower[part][tier]){
        const ring=rings[k];
        // Preserve the planted edge of the moccasin as well as its instep.
        const ix=part==="boot" && n===4?[0,1,2,4]:part==="boot" && n===3?[0,1,3]:null;
        const next=ring.length===1?ring:Array.from({length:n},(_,i)=>ring[ix?.[i]??Math.round(i*count/n)]);
        if(last)for(let j=0;j<n;j++){
          const a=last[j%last.length],b=last[(j+1)%last.length];
          const c=next[j%next.length],d=next[(j+1)%next.length];
          if(a!==b)emit(a,b,c);
          if(c!==d)emit(c,b,d);
        }
        last=next;
      }
    }
    if(this.points.length/3===first)throw Error("Empty anatomical section "+part);
  }
  vertex(x,y,z,ink,light,binding,surface=0,tile="plain",u=.5,v=.5) {
    const [upper,thigh,hand,shoe,cuff,edge,coat]=this.profile;
    const {section,side,row,role}=this;
    const hunter=role==="rock_slinger", elder=role==="hearth_shaman";
    const worker=role.startsWith("civilian");
    let lane=0,cloth=0,dye=0;
    if(section==="arm"){
      const [h,cx,cz]=row;
      const sleeve=coat!==0 && h>1.303;
      const factor=upper+(sleeve?.084:0);
      // Remove the king's display-only left-hand extension. Keep the
      // wrist on its own Hand joint and fit the cap inside the new tunic.
      y+=(side>0?.035*sat((1.157-h)/.237):0);
      x=side*cx+(x-side*cx)*factor;
      z=cz+(z-cz)*factor;
      if(h>1.36) {
        x-=side*(1-upper)*.064*sat((h-1.36)/.065);
        y+=sleeve?.004:0;
        y-=.023*this.u*sat((h-1.36)/.041);
        x-=side*.009*sat((h-1.367)/.04);
      }
      if(worker && h>1.147){
        x-=side*(role==="civilian_f"?.014:.006)*sat((h-1.147)/.184);
      }
      // A short leather binding between the hand and the bend of the
      // elbow. Two blank margins on this strip keep dye off the skin.
      if(h>=.899 && h<1.11) {
        x+=side*this.u*.003;
        z+=this.v*.003;
      }
      if(h>=.934 && h<1.08){
        surface=0;
        ink=h<.95||h>1.07?0x906443:cuff;
        light*=h>.95&&h<1.07?1.82:1.17;
        if(hunter && side>0)ink=h<.95?0x9d6e3b:0x7d4f3c;
      } else if(sleeve) {
        ink=h<1.323?0x624634:coat;
        surface=0;
        cloth=worker?.926:.38;
        dye=worker?.493:elder?.27:.105;
        light*=side<0?1.59:1.06;
      } else {
        ink=this.skinTone;
        if(side<0 && h>1.15)light*=1+.51*sat((h-1.15)/.1);
        if(side>0 && h>1.27 && h<1.34)light*=1.22;
      }
    } else if(section==="band"){
      const [h,cx]=row;
      x=cx+1.10*(x-cx);
      z*=1.1;
      ink=h>1.30?0xbf8453:0x602e1b;
      surface=0;
    } else if(section==="palm"||section==="thumb"){
      // The paired hands have opposite thumb sides. Their positions
      // follow the original hand sockets, including the two-handed poses.
      x=side*(.401+(x-.399)*hand*1.13);
      y=.861+(y-.823)*hand*1.058;
      z=(side>0?.016:.028)+(z-.018)*hand*1.215;
      ink=this.skinTone;
      if(hunter && side<0 && y>.855 && section!=="thumb"){
        surface=0;ink=cuff;
      }
      if(section==="thumb"){
        light*=1.13;
      } else {
        // The dorsal ridge swells over the first two fingers. Soften
        // the heel where it turns back under the little finger.
        const ridge=sat((row[0]+.03)/.043)*sat((.048-row[0])/.019);
        const pad=sat(-this.v);
        y+=.006*ridge*pad;
        x-=side*.0045*ridge*this.u;
        light*=1.088+.096*pad;
      }
    } else if(section==="boot"){
      x=side*.17+(x-side*.17)*shoe;
      z*=.936+.12*(shoe-1);
      lane=2;
      u=.1+.8*u;v=.19+.74*v;
      if(ink===0x99765d)ink=hunter?0x93583c:0x895637;
      else if(ink===0xc8996b)ink=role==="civilian_f"?0xb5814d:0xa26741;
      else if(ink===0x94684e)ink=0x74452e;
    } else {
      const [h,cx,cz]=row;
      const mass=thigh+(h>.401&&h<.69?.027:0);
      x=side*cx+(x-side*cx)*mass;
      z=cz+(z-cz)*mass;
      if(section==="calf"){
        lane=5;
        ink=h<.126?cuff:h>.37?edge:role==="trail_scout"?0xc7a47e:0xb68860;
        v=1-v;
        light*=.98+.09*this.v;
      } else if(h>.402){
        ink=this.skinTone;
        // Let the skirt conceal the upper end during a long stride.
        if(h>.756){x*=.948; z*=.85; y+=.048;}
        if(worker || elder) {
          const fitted=sat((h-.49)/.13);
          x*=1-fitted*(role==="civilian"?.075:.195);
          z*=1-fitted*.185;
        }
      } else ink=cuff;
    }
    const i=super.vertex(x,y,z,ink,light,binding,surface);
    this.finish[4*i+3]=cloth;
    this.dye[i]=dye;
    this.uvs[2*i]=lane?(24+158*lane+132*u)/1024:1005/1024;
    this.uvs[2*i+1]=lane?(790+144*v)/1024:929/1024;
    if(section==="palm"){
      // Paint the creases along the actual width of the gripping hand.
      // A single strip serves both mirrored sides and all four cuts.
      this.uvs[2*i]=(970+42*sat(.5+10*row[0]))/1024;
      this.uvs[2*i+1]=(788-5*this.v)/1024;
    }
    if(section==="arm"){
      const t=.5-.476*this.v;
      this.uvs[2*i]=(970+42*t)/1024;
      this.uvs[2*i+1]=(799+92*sat((row[0]-.901)/.204))/1024;
    }
    return i;
  }
}

export function fitAnatomy(garment,bones,role) {
  const s=new Outfit(bones,role);
  for(const side of [-1,1]){
    s.side=side;
    s.mirror=side<0;
    const joints=pair(side);
    s.part="arm";arm(s,side,joints);
    s.part="leg";leg(s,side,joints);
    s.part="boot";boot(s,side,joints);
    s.part="palm";s.mirror=side>0;
    clenched(s,joints);
  }
  const offset=garment.attributes.position.count;
  const dressed=mergeGeometries([garment,s.geometry()]);
  dressed.userData.sections=garment.userData.sections;
  dressed.userData.limbCuts=s.cuts.map(indices=>indices.map(i=>offset+i));
  return dressed;
}
