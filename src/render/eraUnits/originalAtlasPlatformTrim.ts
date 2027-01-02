import type { Form } from "./form";
/** Original Atlas V4 high-angle marks. Only fitted decorative paint, never
 * any additional actor, functional marking, equipment or event. Existing
 * close/combat art is retained wherever already individually authored. */
type XZ=readonly [number,number];type Part={points:readonly XZ[];ink:number;faces?:readonly number[]};
interface Trim{name:string;anchor:XZ;far:XZ;combat?:XZ;existingClose?:boolean;existingCombat?:boolean;parts:readonly Part[];farParts?:readonly Part[]}
const ivory=0xf2e5bb, ochre=0xffc64a, blue=0x5c9be2;
const poly=(ink:number,...points:XZ[]):Part=>({ink,points});
const diamond=(ink:number,x:number,z:number,w:number,h:number)=>poly(ink,[x-w,z],[x,z-h],[x+w,z],[x,z+h]);
// Five-point asymmetric V, triangulated without crossing its concavity.
const chevron=(ink:number,w:number,h:number):Part=>({ink,points:[[-w,-h*.30],[0,h],[w,-h*.30],[w*.67,-h],[0,h*.25],[-w*.67,-h]],faces:[0,1,4,0,4,5,1,2,3,1,3,4]});
const lightning:Part={ink:ochre,points:[[-.13,-.11],[.11,-.14],[.025,-.025],[.145,-.025],[-.12,.15],[-.035,.035]],faces:[0,1,2,0,2,5,2,3,4,2,4,5]};
const compass:Part={ink:ivory,points:[[0,.137],[.034,.035],[.118,0],[.034,-.035],[0,-.137],[-.034,-.035],[-.118,0],[-.034,.035]],faces:[0,1,7,1,2,3,3,4,5,5,6,7,1,3,5,1,5,7]};
export const ORIGINAL_V4_PLATFORM_TRIM:Readonly<Record<string,Trim>>=Object.freeze({
  biplane_fighter:{name:"A memorable diagonal lightning-shaped upper-wing graphic",existingClose:true,existingCombat:true,anchor:[.47,.25],far:[.45,.17],parts:[lightning]},
  prop_interceptor:{name:"A distinctive stylized shield insignia on top of fuselage",anchor:[0,-.43],combat:[0,-.39],far:[0,-.35],parts:[poly(0xe4c181,[-.073,-.08],[.073,-.08],[.063,.028],[0,.10],[-.063,.028])]},
  supersonic_jet:{name:"A striking original two-color downward chevron across wings",existingClose:true,existingCombat:true,anchor:[0,-.23],far:[0,-.18],parts:[poly(0x243b62,[-.37,-.24],[-.06,.02],[-.10,.11],[-.44,-.13]),poly(ivory,[.37,-.24],[.06,.02],[.10,.11],[.44,-.13])]},
  stealth_fighter:{name:"A striking diamond-shaped livery motif near rear upper surface",anchor:[.17,-.28],combat:[.14,-.27],far:[.14,-.20],parts:[diamond(0x93acc0,0,0,.135,.17)]},
  medium_ap_tank:{name:"Unmistakable diagonal chevron paint across upper hull",existingClose:true,existingCombat:true,anchor:[0,.12],far:[0,.12],parts:[{ink:ivory,points:[[-.24,-.085],[-.09,-.155],[.24,.19],[.11,.16],[.09,.025]],faces:[0,1,4,1,2,4,2,3,4]}]},
  landship_tank:{name:"A large original geometric pennant painted on upper facade",existingClose:true,existingCombat:true,anchor:[0,.34],far:[0,.28],parts:[poly(ivory,[-.26,-.12],[0,-.12],[0,.20]),poly(0x647783,[0,-.12],[.26,-.12],[0,.20])]},
  main_battle_tank:{name:"A contrasting original blue slash above rear flank, visible from high angle",existingClose:true,existingCombat:true,anchor:[.20,-.35],far:[.20,-.35],parts:[poly(blue,[-.14,-.095],[-.07,-.15],[.14,.095],[.07,.15])]},
  fleet_carrier:{name:"A large white geometric orientation pattern across deck, not functional markings",existingClose:true,existingCombat:true,anchor:[0,.69],far:[0,.62],parts:[chevron(ivory,.28,.19),poly(0xe7d8bb,[-.024,-.45],[.024,-.45],[.024,-.16],[-.024,-.16])]},
  supercarrier:{name:"A striking geometric pattern running the width of stern exterior",existingClose:true,anchor:[0,-1.03],combat:[0,-1.03],far:[0,-1.02],parts:[poly(0xabd0e7,[-.31,-.085],[0,.115],[-.31,.11]),poly(0xdec7a0,[0,.115],[.31,-.085],[.31,.11]),poly(0x7899ba,[-.11,-.15],[.11,-.15],[0,.02])]},
  nuclear_sub:{name:"A pale original compass-like emblem on upper shell",existingClose:true,anchor:[0,.73],combat:[0,.73],far:[0,.56],parts:[compass]},
});
export function atlasPlatformTrim(f:Form,id:string,strategic=false):boolean{
  const r=ORIGINAL_V4_PLATFORM_TRIM[id];if(!r||!strategic&&(f.close?r.existingClose:r.existingCombat))return false;
  return f.fitSurfaceArtwork(0,f.mark,strategic?r.far:f.close?r.anchor:r.combat??r.anchor,strategic?r.farParts??r.parts:r.parts,false,true);
}
