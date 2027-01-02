import type { Form } from "./form";
/** Original Master Visual & Movement Atlas V4-only additions. Art fitted to
 * existing surfaces and existing local motion. The strategic simplification
 * preserves the major motif, not microscopic texture detail. */
type XY=readonly [number,number];
type Part={points:readonly XY[];ink:number;faces?:readonly number[]};
interface Trim {name:string;anchor:XY;combat?:XY;far:XY;back?:boolean;arm?:boolean;existingClose?:boolean;parts:readonly Part[];farParts?:readonly Part[]}
const GOLD=0xd19b69, PALE=0xefe6cc;
const polygon=(ink:number,...points:XY[]):Part=>({ink,points});
const diamond=(ink:number,x:number,y:number,w:number,h:number):Part=>polygon(ink,[x-w,y],[x,y-h],[x+w,y],[x,y+h]);
const disc=(ink:number,x:number,y:number,w:number,h=w):Part=>polygon(ink,...Array.from({length:6},(_,i):XY=>[x+Math.cos(i*Math.PI/3)*w,y+Math.sin(i*Math.PI/3)*h]));
const ring=(n:number,r:number):Part[]=>Array.from({length:n},(_,i)=>{
  const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;
  const at=(ang:number,scale:number):XY=>[Math.cos(ang)*r*scale,Math.sin(ang)*r*scale];
  return polygon(i%2?0x29272b:GOLD,at(a,1),at(b,1),at(b,.48),at(a,.48));
});
const star:Part={ink:0xe6ccff,points:[[0,.111],[.027,.029],[.098,0],[.027,-.029],[0,-.111],[-.027,-.029],[-.098,0],[-.027,.029]],faces:[0,1,7,1,2,3,3,4,5,5,6,7,1,3,5,1,5,7]};
export const ORIGINAL_V4_TRIM:Readonly<Record<string,Trim>>=Object.freeze({
  field_chaplain:{existingClose:true,name:"A large original pale medallion across the prominent stole",anchor:[0,1.12],far:[0,1.15],parts:[disc(0xf6e6bc,0,0,.098)]},
  trauma_team:{existingClose:true,name:"A pale-blue diagonal band across back of uniform",anchor:[0,1.02],far:[0,1.07],back:true,parts:[polygon(0x9fe0ea,[-.14,-.132],[-.091,-.162],[.15,.124],[.101,.154])]},
  manpads_squad:{name:"A bright narrow diagonal band across upper chest",anchor:[0,1.13],far:[0,1.15],parts:[polygon(0x8dd6e2,[-.147,.10],[-.118,.141],[.15,-.086],[.121,-.126])]},
  rail_sniper:{name:"A sharp geometric contrast triangle along cloak edge",anchor:[-.13,.93],far:[-.10,1.03],back:true,parts:[polygon(0x92bde8,[-.075,.083],[.064,.041],[-.061,-.153])]},
  phase_sniper:{name:"A tiny original star-shaped light at shoulder crest",anchor:[.14,1.22],combat:[.10,1.12],far:[.08,1.04],parts:[star],farParts:[{...star,points:star.points.map(([x,y])=>[x*.72,y*.72] as const)}]},
  matchlock_gunner:{name:"A bright asymmetric embroidered sleeve emblem made of large original diamond patterns",anchor:[-.24,1.18],combat:[-.20,1.12],far:[-.14,1.12],arm:true,parts:[diamond(0xffdf83,0,.047,.046,.048),diamond(0xc15a37,-.006,-.047,.048,.045)]},
  bastion_swordsman:{name:"A remarkably recognizable dark oversized cloth mantle over one shoulder, embroidered with a large white heraldic slash",anchor:[-.13,1.02],far:[-.09,1.03],back:true,parts:[polygon(PALE,[-.113,.13],[-.062,.17],[.108,-.13],[.052,-.15])],farParts:[polygon(0x252738,[-.16,.18],[-.10,.17],[-.04,-.23]),polygon(PALE,[-.10,.17],[-.04,.15],[-.04,-.23]),polygon(0x252738,[-.04,.15],[.13,.08],[-.04,-.23])]},
  atgm_squad:{name:"A striking black-and-copper ring insignia on upper back",anchor:[0,1.13],far:[0,1.13],back:true,parts:ring(6,.105),farParts:ring(3,.13)},
  de_aa_squad:{name:"A striking small geometric crest centered on chest armor",anchor:[0,1.10],far:[0,1.12],parts:[polygon(0xcad3ec,[-.085,-.055],[-.07,.06],[0,.115],[.07,.06],[.085,-.055],[0,-.125])]},
  trench_rifleman:{name:"A three-bar canvas tab across the rear collar",anchor:[0,1.22],combat:[0,1.15],far:[0,1.18],back:true,parts:[...[-.073,0,.073].map((x,i)=>polygon(i===1?0xffdb9c:0xc2aa85,[x-.026,-.036],[x+.026,-.036],[x+.026,.036],[x-.026,.036]))]},
});
export function atlasTrim(f:Form,id:string,from:number,to:number,strategic=false,arm=false):boolean{
  const r=ORIGINAL_V4_TRIM[id];if(!r||(!strategic&&(!!r.arm!==arm||f.close&&r.existingClose)))return false;
  return f.fitSurfaceArtwork(from,to,strategic?r.far:f.close?r.anchor:r.combat??r.anchor,strategic?r.farParts??r.parts:r.parts,!!r.back);
}
