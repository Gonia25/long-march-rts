import { Form, SIDES, dye, tint } from "./form";
import { Surface } from "./surfaces";
import { endplate, seam } from "./vesselForm";
import type { Look } from "./wardrobe";

// Stations use fractions of the silhouette. The deck
// crown, stern and stem can all change while the original mast, house and
// deck-accessory sockets stay in exactly the same places.
type Lines=[
  transom:number, sternRise:number, haunch:number, shoulder:number,
  breadth:number, bowRise:number, rake:number, rail:number, deck:number
];
const lines:Record<string,Lines>={
  river_galley:        [.29,.109,-.527,.507,.839,.134,.168,0xd37e36,0xba8753],
  fishing_boat:        [.53,.067,-.415,.367,.921,.101,.109,0xe7c989,0x996236],
  troop_galley:        [.73,.058,-.629,.621,.931,.123,.183,0x388695,0xc19157],
  war_trireme:         [.19,.188,-.47,.58,.956,.087,.033,0x356097,0xb58043],
  heavy_quadrireme:    [.48,.147,-.573,.592,.947,.066,.059,0xb83729,0xb7844b],
  war_galleon:         [.69,.157,-.489,.558,.934,.134,.194,0xd9a04b,0xb38554],
  frigate:             [.57,.064,-.511,.444,.93,.066,.163,0xd2c396,0x916640],
  steam_transport:     [.76,.021,-.631,.571,.968,.068,.046,0xe7d6b1,0xaa835e],
  ironclad:            [.55,.012,-.394,.532,.91,.037,.019,0xd9924b,0x73614c],
  steam_trawler:       [.74,.044,-.492,.363,.934,.078,.133,0xefe3ba,0xae8b67],
  gunboat_destroyer:   [.47,.022,-.677,.517,.966,.079,.162,0xc6d5d0,0x636c72],
  dreadnought_bb:      [.64,.034,-.61,.603,.929,.061,.046,0xdcd2af,0x997b5c],
  fleet_carrier:       [.73,0,-.738,.64,.939,0,.061,0xb7c5bd,0x3f4854],
  missile_destroyer:   [.743,.014,-.573,.386,.927,.104,.224,0xacc6df,0x667589],
  supercarrier:        [.81,0,-.797,.631,.956,0,.116,0x8ea4b7,0x474e5b],
  auto_harvester_ship: [.47,.097,-.373,.303,.927,.092,.141,0xe9ddab,0x74b095],
  railgun_cruiser:     [.46,.132,-.633,.571,.89,.109,.291,0x4ad6ed,0x2c5468],
  drone_carrier:       [.663,0,-.703,.612,.868,0,.194,0xd4adf0,0x473255],
  orbital_corvette:    [.924,.187,-.692,.241,.756,.122,.211,0x9667d3,0x343743],
  plasma_sea_fortress: [.65,.094,-.731,.718,.964,.123,.079,0xd4ac5d,0x494463],
};
type Station=[beam:number,z:number,height:number];

export function hull(f:Form,l:Look,w:number,z:number,height:number,ink:number):void {
  const [stern,lift,aft,fore,width,rise,rake,trim,deck]=lines[l.id]!;
  const wood=l.period<=8, sail=l.period>=7&&wood, carrier=l.model==="carrier";
  const future=l.period>=14, drifter=l.id==="auto_harvester_ship";
  const broad=l.id==="troop_galley"||l.id==="heavy_quadrireme"||l.id==="ironclad";
  const deckTile=wood||l.model==="steamer"||l.id==="dreadnought_bb"?Surface.Timber:Surface.Skin;
  const sideTile=sail?Surface.Rib:wood?Surface.Timber:carrier?Surface.Port:Surface.Skin;
  const rows:Station[]=[
    [w*stern,-z,height+lift],[w,z*aft,height],[w*width,z*fore,height],[0,z,height+rise],
  ];
  if(!f.close){
    // A shared 14-point rail joins the lid into the chines. Carriers
    // have their own integrated weather deck in flightDeck.ts.
    for(let j=0;j<rows.length;j++){
      const [x,d,h]=rows[j]!, u=.016+.96*j/(rows.length-1);
      const start=f.mark;
      if(x>0){
        const rakeZ=j===0?d+z*rake*.54:d;
        const paint=j===1||j===2?dye(deck,1):deck;
        const water=dye(ink,1);
        f.vertex(x*.749,-.012,rakeZ,water,.431,f.pose,u,.029,deckTile);
        f.vertex(x,h,d,paint,1.149,f.pose,u,.106,deckTile);
        f.vertex(-x,h,d,paint,1.011,f.pose,u,.902,deckTile);
        f.vertex(-x*.749,-.012,rakeZ,water,.381,f.pose,u,.974,deckTile);
        if(j===0)endplate(f,start,4,true);
        else{
          seam(f,start-4,start,2);
          seam(f,start-3,start+1,2);
          seam(f,start-2,start+2,2);
        }
      }else{
        const p=start-4;
        f.vertex(0,-.012,d-z*rake,ink,.476,f.pose,1,.551,deckTile);
        f.vertex(0,h,d,trim,1.132,f.pose,1,.5,deckTile);
        f.patch([p,p+1,start,p+1,start+1,start,p+2,p+3,start+1,p+3,start,start+1]);
        f.triangle(p+1,p+2,start+1);
      }
    }
    f.surface=wood?Surface.Timber:Surface.Alloy;
    return;
  }
  if(w>.36||drifter)rows.splice(2,0,[w*(drifter?1.17:future?1.088:1.048),z*(future?-.083:.036),height]);

  // No buried lid under the carrier's full flight deck. The continuous
  // plank or plate runs all the way out to the curved point of the bow.
  if(!carrier) {
    for(let j=0;j<rows.length;j++){
      const [x,d,h]=rows[j]!;
      const start=f.mark, v=.052+.895*j/(rows.length-1);
      const paint=j===0?tint(deck,.673):j===rows.length-1?trim:deck;
      if(x===0){
        f.vertex(0,h,d,paint,1,f.pose,v,.5,deckTile);
        f.triangle(start-2,start-1,start);
      }else{
        for(const s of SIDES)f.vertex(-s*x,h,d,paint,s<0?.971:1.062,f.pose,v,s<0?.939:.061,deckTile);
        if(j)seam(f,start-2,start,2);
      }
    }
  }
  // The chine leans out from the water. Keep its darkest edge in
  // shadow, with a narrow, strongly lit return at the cap rail.
  const cap=broad?.122:sail?.079:future?.129:.092;
  const count=3;
  for(const s of SIDES){
    for(let j=0;j<rows.length;j++){
      const [x,d,h]=rows[j]!, u=.037+.926*j/(rows.length-1);
      const last=j===rows.length-1, first=j===0;
      const start=f.mark;
      const rakeZ=last?d-z*rake:first?d+z*rake*.54:d;
      const hullColor=first?dye(tint(ink,.722),1):last?tint(ink,.877):dye(ink,1);
      f.vertex(s*x*(wood?.713:.827),-.012,rakeZ,hullColor,.478,f.pose,u,.023,sideTile);
      f.vertex(s*x*(future?1.068:1.017),h-cap,last?d-z*rake*.243:d,
        last?trim:ink,1.111,f.pose,u,sail?.888:.725,sideTile);
      const rail=first?dye(trim,1):last?l.trim:dye(trim,2);
      f.vertex(s*x,h,d,rail,last?1:1.183,f.pose,u,.985,sideTile);
      if(j)seam(f,start-count,start,count,s<0);
    }
  }
  // The shaded stern closes across both sides. Keep a distinct planar
  // normal on the carved gallery and a softer return into the chine.
  const widthAft=w*stern, y=height+lift;
  const patch=f.mark;
  const tile=wood?Surface.Knot:future?Surface.Port:Surface.Skin;
  for(const s of SIDES){
    const u=s>0?.974:.026;
    f.vertex(s*widthAft*(wood?.713:.827),-.012,-z+z*rake*.54,ink,.587,f.pose,u,.021,tile);
    f.vertex(s*widthAft*(future?1.068:1.017),y-cap,-z,ink,1,f.pose,u,.72,tile);
    f.vertex(s*widthAft,y,-z,dye(trim,2),1.06,f.pose,u,.979,tile);
  }
  seam(f,patch,patch+count,count);
  f.surface=wood?Surface.Timber:Surface.Alloy;
}
