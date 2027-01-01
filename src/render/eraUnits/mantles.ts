import { BREATHE, Form, SIDES, dye, tint, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Costume, Look } from "./wardrobe";


// The same loom pattern appears on a monarch's train and caparison.
// This is an accent layer. Team dye stays on sleeves, borders and lining.
const patterns:readonly Surface[]=[
  Surface.Mantle, Surface.Palmette, Surface.Palmette, Surface.Wings, Surface.Star,
  Surface.Laurel, Surface.Knot, Surface.Rosette, Surface.Wings, Surface.Check,
  Surface.Star, Surface.Wings, Surface.Sun, Surface.Check, Surface.Knot,
  Surface.Rosette, Surface.Orbit, Surface.Star, Surface.Orbit,
];
export function embroidery(l:Look):Surface {
  switch(l.id) {
    case "merc_veiled_blade": case "merc_apothecary_hitman": case "merc_venom_hitman": return Surface.Laurel;
    case "heavy_crossbow": case "merc_silenced_hitman": case "phase_sniper":
    case "merc_sellsword_pike": case "modern_sniper": return Surface.Check;
    case "scout_rider": case "bio_restorer": case "halberdier": case "singularity_vanguard": return Surface.Palmette;
    case "cataphract": case "temple_oracle": case "alloy_phalanx": case "merc_desert_raider": return Surface.Sun;
    case "singularity_harmonizer": case "elder_prophet": return Surface.Rosette;
    case "singularity_harbinger": case "merc_singularity_saboteur": return Surface.Orbit;
    default: return patterns[l.period]!;
  }
}

type Strip=[Point,Point,number,number][];
const heralds=new Map<string,number>([
  ["legionary",0xc12721],["alloy_phalanx",0x9d1e22],["bastion_swordsman",0x242b3d],
  ["temple_oracle",0x0c726d],["storm_caller",0x425377],["elder_prophet",0xaea287],["field_chaplain",0x451934],
  ["heavy_crossbow",0x95513a],["hero_a5",0xbd1928],["hero_a6",0x254588],["hero_a7",0x1d3771],
  ["hero_a8",0x172b52],["hero_a13",0x522d49],["hero_a14",0x24656a],["hero_a15",0x883b77],
  ["hero_a16",0x114656],["hero_a17",0x302147],["hero_a18",0x17295a],
  ["merc_apothecary_hitman",0x5c2865],["merc_silenced_hitman",0x292531],
  ["merc_contract_marksman",0x665145],["merc_venom_hitman",0x42364d],
  ["merc_void_corsair",0x64358b],["sharpshooter",0x495339],["modern_sniper",0x48543a],
  ["phase_sniper",0x54436e],["singularity_vanguard",0x38305c],
]);
const short=new Set(["alloy_phalanx","legionary","heavy_crossbow","merc_silenced_hitman","merc_contract_marksman"]);
const shredded=new Set(["modern_sniper","rail_sniper","merc_phantom_saboteur","singularity_harbinger"]);

// Waist length, reach, flare, off-centre fold, two corner lifts and
// the contrast edging. Mounted capes need to clear the horse's tail.
type Cut=[hem:number,reach:number,flare:number,fold:number,left:number,right:number,edge:number];
const cuts:Record<string,Cut>={
  storm_caller:[.246,-.411,.491,-.022,.122,.179,0x8f98a9],
  temple_oracle:[.12,-.386,.421,.077,.219,.071,0xd59946],
  elder_prophet:[.154,-.509,.432,-.125,.123,.097,0x85693d],
  field_chaplain:[.487,-.283,.286,.013,.05,.129,0x9e6b3e],
  merc_apothecary_hitman:[.248,-.428,.346,.133,.48,.016,0x8a496d],
  merc_venom_hitman:[.352,-.409,.36,-.259,.032,.284,0x553053],
  merc_silenced_hitman:[.54,-.395,.357,.176,.115,-.084,0xa69a67],
  merc_contract_marksman:[.386,-.462,.41,-.226,.072,.167,0xb5a771],
  modern_sniper:[.277,-.464,.507,.11,.107,.178,0x415138],
  sharpshooter:[.323,-.364,.424,-.096,.218,.019,0x9b6e37],
  hero_a2: [.291,-.357,.418,-.176,.276,.066,0xf5dfb6],
  hero_a3: [.128,-.498,.539, .065,.109,.284,0xc17d52],
  hero_a4: [.103,-.618,.576,-.237,.254,.059,0xe44938],
  hero_a5: [.096,-1.21,.638,-.423,.023,.393,0xc5272d],
  hero_a6: [.178,-.883,.566,-.467,.201,.329,0x263e86],
  hero_a7: [.067,-.556,.561,-.039,.091,.149,0x682038],
  hero_a8: [.218,-.846,.502,-.333,.003,.361,0x972d26],
  hero_a9: [.32,-.341,.376,-.029,.026,.004,0x121f3a],
  hero_a10:[.561,-.231,.278, .049,.172,.051,0x76513a],
  hero_a11:[.693,-.291,.307, .027,.038,.081,0x3e3822],
  hero_a13:[.423,-.426,.379,-.158,.166,.341,0x3b4665],
  hero_a14:[.311,-.365,.389,.15,.168,.018,0x284e45],
  hero_a15:[.124,-.581,.543,-.217,.158,.204,0xb5799c],
  hero_a16:[.093,-.486,.44,.138,.132,.321,0x8ccabd],
  hero_a17:[.068,-.591,.601,-.136,.101,.089,0x99584d],
  hero_a18:[.144,-.67,.577,-.203,.061,.239,0xdacb91],
};

// Warm lining, exposed in the front fold of each royal train. The
// service dress at 12 carries a field pack instead of a cape.
const satin:readonly number[]=[
  0,0,0xe4bd7d,0xa04029,0xbc3527,0xc5292c,0x424d99,0x9f2636,0xaf312e,
  0x80402d,0x865738,0x726346,0,0x8c385a,0x236465,0xae4985,0x238589,0x563463,0xe5cd99,
];

/** A true turned lining for the court cut. Each position is evaluated
 * on the same deep pleat, including the embroidery and its backing.
 * The high shoulder and low, heavy corner have different fall lines. */
function train(f:Form,l:Look,mounted:boolean,h:number,z:number,flare:number,side:number,
  field:number,border:number,left:number,right:number):void {
  const p=l.period, compact=p===10 || p===11;
  const split=p===8 || p===9 || p===13;
  const forward=p===15 || p===16 || p===18;
  const fold=p===5?-.36:p===6?-.304:p===8?-.297:side;
  const gold=compact?0xb49863:p===18?0xffdf98:p===16?0xa9d8d4:l.trim;
  const lining=satin[p]!;
  const ink=p===3?0x63251f:p===4?0x962525:field;
  const n=mounted || compact?13:15;
  const rise=[0,.028,.084,.236,.439,.639,.834,.938,1];
  const end=(i:number,j:number):Point=>{
    const t=rise[j]!,u=i*2/(n-1)-1;
    const a=Math.abs(u),corner=a*a;
    const loose=1-t, bow=Math.sin(t*Math.PI);
    const roll=Math.cos((mounted?1.921:2.272)*Math.PI*u+.871*loose+1.031*t);
    const scoop=Math.max(0,1-a*2.92);
    const width=.251+(flare-.251)*loose+
      (mounted?.071:compact?.011:forward?.091:.047)*bow;
    const x=fold*Math.pow(loose,1.23)+width*u-.063*bow*(mounted?1:.58)+
      .028*Math.sin(u*4.2+t*4)*bow;
    const lift=corner*(u<0?left:right)+.022*roll+
      (split?.21*scoop*scoop:forward?-.048*scoop:0)+
      (mounted?.132*(u<0?bow:0):0);
    const y=h+t*(1.279-h)+lift*loose+.042*(.56-corner)*t;
    const body=1.03-.027*Math.cos(2.32*Math.PI*u);
    const seam=-.152+.128*corner;
    const gap=z+corner*(mounted?.235:forward?.127:.074)-.038;
    const depth=seam+(gap-seam)*Math.pow(loose,mounted?.811:1.122)*body+
      roll*(.027+.047*loose+.031*bow)-.069*bow+.062*Math.sin(2.17*u+1.69*t)*bow;
    return [x,y,depth];
  };
  const root=f.mark;
  // Kept as two continuous fields with turned edges. The outside runs
  // towards -Z and the lining towards +Z. Reuse their UV borders.
  for(const inside of [false,true]) {
    f.surface=Surface.Mantle;
    for(let j=0;j<rise.length;j++)for(let i=0;i<n;i++){
      const [x,y,d]=end(i,j),u=i/(n-1),t=rise[j]!;
      const brim=i===0 || i===n-1 || j===0;
      const welt=i===1 || i===n-2 || j===1;
      const foldLight=.965+(inside?.243:.162)*Math.cos((mounted?3.842:4.544)*Math.PI*u-.73+t*.45);
      // The lining shows above and below the fold as it lifts behind
      // the shoulder. Carry the livery on a woven hem band, the deep
      // neckline and narrow outer returns, leaving a panel of satin.
      const braid=j===2 || j>=7 || (inside?i===n-3:i===2 || i===n-3);
      const innerEdge=inside && j>2 && j<7 && (i===3 || i===4);
      const cream=welt && (j===1 || i===1 && (p===5 || p===7 || p===18));
      const cloth=inside?innerEdge?tint(lining,i===3?1.174:.894):lining:ink;
      const extra=!inside && j>2 && j<7 && (i===n-2 || i===1 || j===6 && i>2 && i<n-3);
      const color=brim?tint(border,.845):cream?tint(gold,.872):
        braid || extra?dye(tint(cloth,j===2?1.274:1.139),inside?4:3):cloth;
      const mark=f.vertex(x,y,d+(inside?.025:0),color,
        (inside?.969:1.028)*foldLight,BREATHE,u,t,Surface.Mantle,brim?3:0);
      if(!i || !j)continue;
      if(inside)f.patch([mark-n-1,mark-n,mark-1,mark-1,mark-n,mark]);
      else f.patch([mark-n-1,mark-1,mark-n,mark-1,mark,mark-n]);
    }
  }
  const dim=n*rise.length;
  const close=(a:number,b:number)=>f.patch([a,b,b+dim,b+dim,a+dim,a]);
  for(let i=1;i<n;i++){
    close(root+i-1,root+i);
    close(root+dim-n+i,root+dim-n+i-1);
  }
  for(let j=1;j<rise.length;j++){
    close(root+j*n,root+(j-1)*n);
    close(root+j*n-1,root+(j+1)*n-1);
  }
  // Use the real weave over the broad lower hem on horseback, and a
  // raised field between the shoulder blades on foot. Every point is
  // stitched through its corresponding pleat to avoid a floating decal.
  const j0=mounted?2:3,j1=mounted?4:6;
  const lo=mounted?2:4,hi=n-1-lo,span=hi-lo+1;
  const motif=embroidery(l);
  for(let j=j0;j<=j1;j++)for(let i=lo;i<=hi;i++){
    const [x,y,d]=end(i,j);
    const trim=j===j0 || j===j1;
    const raised=trim?tint(ink,1.043):tint(ink,1.524);
    const a=f.vertex(x,y,d-.012,raised,.97,BREATHE,(i-lo)/(hi-lo),
      (j-j0)/(j1-j0),motif,0);
    if(j>j0 && i>lo)f.patch([a-span-1,a-1,a-span,a-1,a,a-span]);
  }
  if(p>=15){
    f.surface=Surface.Grain;
    // Set glass rivets into the open hem. Their positions differ on
    // the two sides and travel with the cloth, including at full stride.
    for(let i=2;i<n-1;i+=2){
      const [x,y,d]=end(i,1);
      const r=i===(n-1)*.5?.032:.019;
      f.panel([[x-r,y,d-.02],[x,y+r,d-.04],[x+r,y,d-.02],[x,y-r,d-.04]],
        i%4===0?gold:l.glass);
    }
  }
  f.drape(root,1.274,1.274-h);
}

/** A folded back panel with a turned hem and a deep reveal. The two
 * faces share a silhouette with independent light and shade. */
export function mantle(f:Form,l:Look,role:Costume,mounted=false):void {
  const {id,period:p}=l;
  const royal=role==="leader", long=royal || role==="oracle" || role==="avatar";
  const blade=id==="bastion_swordsman";
  const shortCut=short.has(id);
  const half=shortCut || !long && role!=="marksman" && !mounted;
  const tattered=shredded.has(id);
  const fan=royal && p>=15 || role==="avatar" || id==="singularity_vanguard" || id==="singularity_harbinger";
  const coat=royal && p>=8 && p<=14;
  const flared=p===15 || p===18;
  if(id==="hero_a12") {
    // A compact laced field pack, with a bright turned flap.
    const pack=f.mark;
    f.surface=Surface.Webbing;
    f.loft("y",[[0,.771,-.139,.166,.113,0x5c4d2e],[0,1.141,-.162,.189,.123,0x977f58],
      [0,1.236,-.159,.156,.106,0xc2ab77]],f.inspection?10:f.close?4:3);
    if(f.close) {
      f.surface=Surface.Tunic;
      f.ribbon([[[.151,1.027,-.257],[-.17,1.029,-.326],l.lining,l.lining],
        [[.133,1.161,-.271],[-.132,1.159,-.274],dye(l.cloth,4),l.cloth],
        [[.17,1.254,-.278],[-.16,1.253,-.273],l.trim,l.trim]],false);
    }
    f.drape(pack,1.212,.431);
    return;
  }
  const cut=cuts[id], split=id==="hero_a9" || id==="hero_a8";
  const h=cut?cut[0]:shortCut?.641:blade?.195:coat?p===13?.539:.276:long?fan?.072:.132:.378;
  const z=cut?cut[1]:blade?-.494:coat?p===13?-.439:-.316:long?fan?-.529:-.477:-.362;
  const flare=cut?cut[2]:blade?.474:coat?p===13?.408:.352:flared?.593:fan?p===17?.653:.493:long?.453:.414;
  const side=cut?cut[3]:blade?-.234:half?.244:coat?p===13?-.136:.012:fan?p===16?.096:-.093:-.049;
  const field=heralds.get(id) ?? (role==="avatar" ? 0x695282 : role==="marksman" ? l.lining : l.cloth);
  const main=royal && (p>=13 || p===2 || p===7 || p===8)?dye(field,1):
    royal || blade || shortCut || id.startsWith("merc_")?field:role==="oracle"?dye(field,3):dye(field,2);
  const hem=cut?cut[6]:id==="singularity_harbinger"?0xda58f1 : fan?p===18?0xffe6bc:p===17?0xffba57:l.glass : blade?0xece3c8 : long || mounted?l.trim:tint(field,1.71);
  if(f.inspection && royal)return train(f,l,mounted,h,z,flare,side,field,hem,cut?.[4]??.118,cut?.[5]??.142);
  const border=dye(tint(field,1.28),3);
  const topL:Point=[blade?-.373:half?-.137:-.246,1.246,-.061], topR:Point=[blade?.122:.246,1.241,-.058];
  const lead:Point=[side-flare,h+(cut?cut[4]:half?.198:fan?.012:.091),z+(fan?.236:mounted?.274:.113)];
  const trail:Point=[side+flare,h+(cut?cut[5]:fan?p===18?.092:.271:blade?.032:.129),z+(mounted?.297:.073)];
  const start=f.mark;
  f.pose=BREATHE;
  f.surface=Surface.Mantle;
  if(!f.close) {
    if(half && !blade) f.fabric([topL,topR,trail],main);
    else f.ribbon([[lead,trail,hem,main],[topL,topR,main,main]]);
  } else {
    // A single, continuous design between two turned pleats. The outer
    // fold echoes a shield's chevron or the angular cut of a tech collar.
    const bottom:Point[]=[];
    const middle:Point[]=[];
    const upper:Point[]=[];
    const offset=mounted?side*.477:coat?0:side*.39;
    for(const s of SIDES) {
      const shoulder=s<0?topL:topR, edge=s<0?lead:trail;
      const lift=split?.183:mounted && s<0?.18:cut?s>0?.032:.068:fan?.046*s:s<0?.039:-.008;
      const seam:Point=[side+s*flare*(split?.283:.541),h+lift,z-(mounted?.138:.068)];
      const waist=cut?h+(1.261-h)*(mounted?.527:.617):fan?.689:.833;
      const pleat:Point=[offset+s*(half?.126:fan?.283:.221),waist,z*(fan?.77:cut?.719:.627)-.047];
      const ridge:Point=[shoulder[0]*.624,1.27,-.116];
      const roll:Point=cut
        ?[offset+s*flare*(mounted?.853:coat?.915:.82),waist-.118+s*.039,z*(mounted?.31:.338)+.036]
        :[shoulder[0]*(fan?2.11:1.494)+side*.607,fan?.591:.763+s*.041,z*.593+.081];
      if(mounted && s<0) {
        // The free corner billows above the haunch. The pleat beneath
        // it dips towards the tail, keeping a visible thickness in profile.
        roll[0]-=.151;
        roll[1]+=p===8?.293:.42;
        roll[2]-=.112;
        pleat[1]-=.139;
        pleat[2]-=.143;
      }
      bottom.push(seam); middle.push(pleat); upper.push(ridge);
      f.surface=mounted && s<0?embroidery(l):Surface.Mantle;
      f.ribbon([[seam,edge,main,cut && !coat ? l.trim:hem],[pleat,roll,tint(main,.71),hem],
        [ridge,shoulder,main,cut && s<0?hem:border]]);
      if(mounted && s<0) {
        f.surface=Surface.Grain;
        f.fabric([edge,[edge[0]-.086,edge[1]+.299,edge[2]+.095],roll],l.trim);
      }
      if(blade && s<0) {
        f.surface=Surface.Grain;
        f.ribbon([[[-.528,.27,-.595],[-.673,.298,-.434],hem,hem],
          [[-.299,.842,-.436],[-.473,.772,-.303],0xefe3c1,hem],
          [[-.242,1.265,-.164],[-.379,1.242,-.161],hem,hem]],false);
      }
      if(tattered || fan){
        const tip:Point=[side+s*(flare+(fan?.083:.121)),h+(tattered?.058:.118*s+.164),z-(fan?.049:.219)];
        f.surface=fan?embroidery(l):Surface.Pelt;
        f.ribbon([[tip,[tip[0]-.043*s,tip[1]+.047,tip[2]-.015],hem,field],
          [[edge[0]*.789,edge[1]+.088,edge[2]-.167],[edge[0]+s*.132,edge[1]+.233,edge[2]-.081],tint(field,.86),border],
          [pleat,roll,field,hem]]);
      }
    }
    f.surface=royal || blade || role==="oracle" || tattered || id.startsWith("merc_") ? embroidery(l) : Surface.Mantle;
    // Lay the brighter face toward the rear.
    f.ribbon([[bottom[1]!,bottom[0]!,tint(main,1.18),main],
      [middle[1]!,middle[0]!,main,tint(main,1.186)],[upper[1]!,upper[0]!,border,main]]);
    if(long || blade) {
      f.surface=Surface.Gaiter;
      const edge=cut && !coat ? l.trim:hem;
      const lip=split?.118:mounted?.012:-.017;
      f.ribbon([[[bottom[1]![0]-.03,h+lip,z-.108],[bottom[0]![0]-.036,h+lip-.028,z-.097],edge,border],
        [bottom[1]!,bottom[0]!,edge,edge]],!blade);
    }
  }
  f.drape(start,1.27,1.27-h);
}

/** Streamer attached to a neck, a saddle or a standard. Width and
 * position are model-space values so its fixed edge stays with the host. */
export function streamer(f:Form,at:Point,length:number,width:number,ink:number,lining:number,
  spread=.21,pattern=Surface.Mantle):void {
  const [x,y,z]=at, start=f.mark;
  const cloth:Strip=[
    [at,[x+.01,y-width,z-.008],ink,lining],
    [[x+spread*.63,y+.083,z-length*.49],[x+spread*.69,y-width+.042,z-length*.49],ink,ink],
    [[x+spread,y-.098,z-length],[x+spread+.045,y-.103-width*.8,z-length*.87],lining,ink],
  ];
  f.surface=pattern;
  if(f.close)f.ribbon(cloth);
  else f.fabric([at,cloth[0]![1],cloth[2]![0]],ink);
  f.drape(start,z,length,"flag");
}

/** Raised star, medal or inset enamel on the visible front of a garment. */
export function badge(f:Form,at:Point,r:number,metal:number,field:number,tile=Surface.Star):void {
  const [x,y,z]=at;
  f.surface=tile;
  if(f.inspection){
    r*=.68;
    // Turned repoussé rim, inset enamel and a smooth frontal projection.
    // The crest stays on its existing clasp or moving shoulder joint.
    const n=10;
    const root=f.mark;
    for(let j=0;j<3;j++){
      for(let i=0;i<n;i++){
        const t=i*2*Math.PI/n;
        const w=j===0?.919:j===1?.965:.791;
        const a=Math.cos(t)*w,b=Math.sin(t)*w;
        const colour=j===0?tint(metal,.551):j===1?metal:field;
        const lift=r*(j===0?-.176:j===1?.094:.142);
        const v=f.vertex(x+a*r,y+b*r,z+lift-b*.018,colour,1+.182*b,f.pose,
          .5+.482*a,.5+.482*b,tile,j===2?0:3);
        if(!j)continue;
        const p=i+1===n?v-n+1:v+1;
        f.patch([v-n,p-n,v,p-n,p,v]);
      }
    }
    const mid=f.vertex(x,y,z+.207*r,field,1.093,f.pose,.5,.5,tile,2);
    for(let i=0;i<n;i++)f.triangle(root+2*n+i,root+2*n+(i+1)%n,mid);
    return;
  }
  if(f.close){
    const start=f.mark;
    for(let i=0;i<6;i++){
      const a=Math.cos(i*Math.PI/3),b=Math.sin(i*Math.PI/3);
      f.vertex(x+a*r,y+b*r,z-.014*b,i%3?metal:field,
        1+.129*b,f.pose,.5+.491*a,.5+.491*b,tile,2);
    }
    const rise=f.vertex(x,y,z+.019,field,1.181,f.pose,.5,.5,tile,3);
    for(let i=0;i<6;i++)f.triangle(start+i,start+(i+1)%6,rise);
    return;
  }
  f.ribbon([[[x-r*.66,y-r,z],[x+r*.66,y-r,z],metal,metal],
    [[x-r,y,z+.016],[x+r,y,z+.016],field,field],
    [[x-r*.66,y+r,z-.015],[x+r*.66,y+r,z-.015],metal,metal]],false);
}
