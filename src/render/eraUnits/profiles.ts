import { portrait as courtFace } from "./countenance";
import { BREATHE } from "./form";
import type { Cut } from "./anatomy";
import { Form, OPEN, SIDES, dye, tint, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

const HAIR=0x291e1c, JET=0x211920, COPPER=0x995125, HONEY=0xe6b670, INDIGO=0x243454;

// Local points in millimetres from the exposed Scorpion portrait.
// Three retained rows of the distance cut in scorpion-face.mjs. A
// continuous nose ridge, cheek plane and underslung jaw keep the face
// readable between headwear and the moving collar.
const portrait:readonly (readonly Point[])[]=[
  [[0,4,109],[48,16,91],[73,35,52],[59,18,-57],[0,9,-81]],
  [[0,51,136],[31,55,107],[85,68,28],[63,62,-76],[0,64,-111]],
  [[0,103,116],[52,105,101],[88,105,20],[65,137,-73],[0,137,-109]],
];
export function profile(f:Form,l:Look,c:Cut,z:number):void {
  if(f.inspection)return courtFace(f,l,c,z);
  const p=l.period, id=l.id;
  const jaw=c.soft?.836:c.broad?1.115:c.crouch?.884:c.royal?p===4?.841:p===10?.923:1.033:.989;
  const chin=p===9 || p===7 || p===3?-.017:id==="hero_a13"?.011:0;
  const bridge=c.soft?.876:id==="hero_a5" || id==="hero_a7"?1.12:p===2?.937:1;
  const hair=c.hair;
  const root=f.mark;
  f.surface=Surface.Face;
  const low=f.vertex(0,1.205,z-.028,tint(c.skin,.76),.821,BREATHE,.5,.04,Surface.Face,1);
  const row=root+1;
  // A short nape can end under a hood or helmet. Preserve full depth
  // below exposed curls and behind the temples of an uncovered head.
  const covered=!c.royal && (c.crouch || c.civil || id==="heavy_crossbow" || id==="flint_spearman");
  const n=covered?6:c.royal && (p===4 || p>=13) || id==="shortbowman" || id==="scout_rider" ? 8:7;
  for(let j=0;j<portrait.length;j++){
    const section=portrait[j]!;
    for(let k=0;k<n;k++) {
      const side=2*k>n?-1:1;
      const t=covered && k===3?4:side<0?n-k:k;
      const [x,y,d]=section[t]!;
      const cropped=t>=3;
      const nostril=j===1 && t===0;
      const deep=nostril?110+(d-110)*bridge*.846:d;
      const plane=j===0?jaw:j===1?c.soft?.964:1:1;
      const X=x*side*plane*.001493*(cropped && n===7?.912:1);
      const Y=1.308+(y+.054*(d-94))*.00157+(j===0?chin:0);
      const Z=z+(deep-.054*(y-60)-(cropped && n===7?11:0))*.001498;
      const ink=cropped?j===0?tint(c.skin,.812):hair:c.skin;
      const light=cropped?.859:j===0?.932:t===2?.838:j===1 && t===1?1.114:1.06;
      f.vertex(X,Y,Z,ink,light,BREATHE,t>=2?(side>0?.974:.026):.5+x*side/178,
        cropped?.017:(y+16)/151);
    }
    if(!j){
      for(let k=0;k<n;k++)f.triangle(row+(k+1)%n,row+k,low);
    } else {
      const mark=row+n*(j-1);
      for(let k=0;k<n;k++) {
        const a=mark+k,b=mark+(k+1)%n;
        f.triangle(a,b,a+n);f.triangle(b,b+n,a+n);
      }
    }
  }
}

/** Fit the skull, hairstyle and headwear as one fitted piece. The
 * pivot, plume and gaze bindings are inherited directly from March. */
export function seatHead(f:Form,l:Look,c:Cut,start:number):void {
  const width=(c.exo?.778:c.soft?.731:c.broad?.751:.739)*c.neck;
  const lift=(c.crouch?-.023:c.soft?.014:c.royal?.01:0)+(f.inspection?.047:f.close?.044:.009);
  const out=c.look-.047;
  const pitch=l.id==="shortbowman" || l.id==="composite_bow"?-.031:0;
  f.fit(start,.854,0,.218+lift,.009+out+pitch,width,.734);
  f.glance(start,0,.062+out+pitch);
}

/** A continuous arched moustache: wing, philtrum, opposite wing.
 * Tilt the return under the nose instead of drawing across the cheeks. */
function whiskers(f:Form,ink:number,z:number,fall:number,rise:number):void {
  f.surface=Surface.Pelt;
  const tip=(x:number):[Point,Point,number,number]=>[
    [x,1.353-fall,z-.056],[x,1.354-fall+rise*.54,z-.059],ink,tint(ink,1.12)];
  f.ribbon([tip(.116),[[0,1.35,z],[0,1.35+rise,z],ink,tint(ink,1.23)],tip(-.116)],false);
}

function brows(f:Form,ink:number,z:number,slant:number):void {
  if(f.inspection)return;
  f.surface=Surface.Pelt;
  for(const s of SIDES) {
    f.panel([[s*.013,1.432,z-.002],[s*.079,1.434+slant,z-.048],
      [s*.106,1.428+slant,z-.083],[s*.066,1.455+slant,z-.037],[s*.017,1.456,z]],ink,s<0);
  }
}

/** Everything from the temple down to the chin follows the neck hinge.
 * Loose ribbons and the tips of the headdresses have their own channels. */
export function coiffure(f:Form,l:Look):void {
  const p=l.period;
  if(!f.close) {
    if(p===3 || p===7 || p===9 || p===17){
      const ink=p===17?0x756859:p===7?JET:HAIR;
      f.loft("y",[[0,p===3?1.047:p===7?1.132:1.228,.228,0,0,ink],
        [0,1.366,.169,.116,.109,ink]],4,OPEN,Surface.Pelt);
    }
    return;
  }
  switch(p) {
    case 2:
      brows(f,JET,.246,.017);
      // Striped side lappets frame the bare cheeks. Each has a dark
      // return towards the nape, and the bottom ends in golden thread.
      f.surface=Surface.Scale;
      for(const s of SIDES) {
        const x=s*.15;
        const ink=dye(0x14697b,3);
        f.loft("y",[[x*1.191,1.217,.103,.049,.067,l.trim],
          [x,1.341,.052,.048,.081,ink],
          [x*.827,1.539,.047,.061,.125,dye(INDIGO,4)]],f.inspection?7:4,OPEN);
      }
      f.surface=Surface.Pelt;
      f.loft("y",[[0,1.194,.229,.024,.021,0xb8893b],[0,1.319,.2,.04,.031,JET]],4,OPEN);
      break;
    case 3: {
      brows(f,JET,.246,.011);
      // Rows of bronze rings between blocks of dark curls.
      f.loft("y",[[0,1.064,.304,.075,.062,0xbc8455],
        [0,1.104,.287,.101,.075,HAIR],[0,1.286,.202,.139,.111,JET],
        [0,1.362,.147,.146,.122,HAIR]],f.inspection?11:6,OPEN,Surface.Pelt);
      f.surface=Surface.Check;
      for(const y of [1.124,1.22]) {
        const x=y<1.17?.093:.108, z=y<1.17?.363:.327;
        f.ribbon([[[x,y,z-.063],[x,y+.025,z-.063],COPPER,l.trim],
          [[0,y-.029,z],[0,y,z],COPPER,l.trim],[[-x,y,z-.063],[-x,y+.025,z-.063],COPPER,l.trim]],false);
      }
      whiskers(f,0x21161c,.29,.034,.033);
      break;
    }
    case 4:
      // A curled forelock emerging from beneath each cheek plate.
      for(const s of SIDES) {
        f.surface=Surface.Pelt;
        f.loft("y",[[s*.113,1.264,-.002,0,0,COPPER],[s*.153,1.367,.03,.075,.087,HONEY],
          [s*.123,1.504,.039,.061,.113,0xaa7339]],4,OPEN);
        f.shaft([s*.102,1.503,.17],[s*.081,1.435,.194],.043,HONEY,0,COPPER,3,OPEN);
      }
      brows(f,0x6a462e,.231,.006);
      break;
    case 6:
      // Open visor, a steel nasal above a russet beard.
      f.loft("y",[[0,1.156,.264,0,0,COPPER],[0,1.301,.197,.133,.107,0x803618],
        [0,1.35,.162,.126,.104,COPPER]],f.inspection?8:4,OPEN,Surface.Pelt);
      f.surface=Surface.Helmet;
      f.ribbon([[[-.023,1.367,.278],[.023,1.367,.278],l.trim,l.trim],
        [[-.024,1.492,.261],[.024,1.492,.261],l.trim,l.trim],
        [[-.179,1.538,.173],[.179,1.538,.173],l.shell,l.shell]],false);
      break;
    case 7:
      f.loft("y",[[.027,1.126,.31,0,0,0x302020],[.01,1.258,.223,.118,.105,JET],
        [0,1.339,.143,.13,.121,0x352326]],f.inspection?10:6,OPEN,Surface.Pelt);
      for(const s of SIDES) {
        f.shaft([s*.122,1.439,.104],[s*.08,1.287,.218],.042,JET,.047,HAIR,3,OPEN);
      }
      whiskers(f,JET,.28,.021,.036);
      brows(f,JET,.246,.018);
      break;
    case 8:
      f.surface=Surface.Pelt;
      for(const s of SIDES)f.panel([[s*.119,1.342,.139],[s*.153,1.496,.061],
        [s*.101,1.503,.19]],HAIR,s<0);
      break;
    case 9:
      f.loft("y",[[0,1.226,.229,.072,.061,0x67544b],[0,1.295,.177,.154,.132,0x49332b],
        [0,1.348,.145,.153,.143,HAIR]],f.inspection?10:6,OPEN,Surface.Pelt);
      for(const s of SIDES)f.shaft([s*.132,1.465,.083],[s*.111,1.279,.207],.046,HAIR,.063,0x68544d,4,OPEN);
      whiskers(f,0x543829,.31,.033,.039);
      brows(f,HAIR,.264,.008);
      break;
    case 10:
      whiskers(f,JET,.26,.009,.022);
      brows(f,HAIR,.246,.021);
      for(const s of SIDES)f.shaft([s*.13,1.532,.052],[s*.111,1.406,.156],.042,0x5c4737,0,0x87674e,4,OPEN);
      break;
    case 11:
      brows(f,0x706044,.241,.006);
      // Helmet strap defined as a fine arc over the lower chin.
      f.surface=Surface.Gaiter;
      f.ribbon([[[.153,1.404,.11],[.16,1.431,.11],l.lining,l.lining],
        [[0,1.265,.217],[0,1.293,.218],l.lining,0xa37f50],
        [[-.151,1.38,.108],[-.16,1.412,.105],l.lining,l.lining]],false);
      break;
    case 12:
      f.surface=Surface.Grain;
      for(const s of SIDES) {
        const lens:[Point,Point,number,number][]=[[[s*.026,1.369,.249],[s*.024,1.431,.254],0x143745,0x1d1925],
          [[s*.086,1.367,.199],[s*.107,1.434,.184],0x2a6267,0x1d1925],
          [[s*.137,1.408,.142],[s*.154,1.428,.084],l.trim,l.lining]];
        f.ribbon(s>0?lens.reverse():lens,false);
      }
      break;
    case 17:
      f.loft("y",[[0,1.212,.233,0,0,0x8e7961],[0,1.362,.141,.129,.11,0x756859]],5);
      break;
  }
}
