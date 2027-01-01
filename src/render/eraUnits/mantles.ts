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
  hero_a2: [.291,-.357,.418,-.176,.276,.066,0xf5dfb6],
  hero_a3: [.128,-.498,.539, .065,.109,.284,0xc17d52],
  hero_a4: [.103,-.618,.576,-.237,.254,.059,0xe44938],
  hero_a5: [.109,-1.145,.672,-.475,.014,.452,0xc5272d],
  hero_a6: [.178,-.883,.566,-.467,.201,.329,0x263e86],
  hero_a7: [.067,-.556,.561,-.039,.091,.149,0x682038],
  hero_a8: [.262,-.843,.512,-.366,.003,.387,0x972d26],
  hero_a9: [.32,-.341,.376,-.029,.026,.004,0x121f3a],
  hero_a10:[.561,-.231,.278, .049,.172,.051,0x76513a],
  hero_a11:[.693,-.291,.307, .027,.038,.081,0x3e3822],
};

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
    f.loft("y",[[0,.771,-.138,.179,.119,0x5c4d2e],[0,1.141,-.196,.212,.133,0xa08459],
      [0,1.253,-.183,.178,.099,0xcdaf7d]],f.close?4:3);
    if(f.close) {
      f.surface=Surface.Tunic;
      f.ribbon([[[.177,1.027,-.327],[-.17,1.029,-.326],l.lining,l.lining],
        [[.179,1.181,-.338],[-.168,1.179,-.345],dye(l.cloth,4),l.cloth],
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
  const main=royal && (p>=13 || p===2 || p===7 || p===8) ? dye(field,1) : royal || blade || shortCut || id.startsWith("merc_") ? field : dye(field,2);
  const hem=cut?cut[6]:id==="singularity_harbinger"?0xda58f1 : fan?p===18?0xffe6bc:p===17?0xffba57:l.glass : blade?0xece3c8 : long || mounted?l.trim:tint(field,1.71);
  const border=dye(tint(field,1.28),3);
  const topL:Point=[blade?-.412:half?-.1:-.312,1.253,-.099], topR:Point=[blade?.122:.31,1.245,-.083];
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
      const lift=split?.183:mounted && s<0?.18:cut?s>0?.032:.068:fan?.046*s:.068;
      const seam:Point=[side+s*flare*(split?.283:.541),h+lift,z-(mounted?.138:.068)];
      const waist=cut?h+(1.261-h)*(mounted?.527:.617):fan?.689:.833;
      const pleat:Point=[offset+s*(half?.126:fan?.283:.221),waist,z*(fan?.77:cut?.719:.627)-.047];
      const ridge:Point=[shoulder[0]*.741,1.304,-.128];
      const roll:Point=cut
        ?[offset+s*flare*(mounted?.853:coat?.915:.82),waist-.118+s*.039,z*(mounted?.31:.338)+.036]
        :[shoulder[0]*(fan?1.831:1.291)+side*.639,fan?.591:.752,z*.647+.054];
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
  f.ribbon([[[x-r*.66,y-r,z],[x+r*.66,y-r,z],metal,metal],
    [[x-r,y,z+.016],[x+r,y,z+.016],field,field],
    [[x-r*.66,y+r,z-.015],[x+r*.66,y+r,z-.015],metal,metal]],false);
}
