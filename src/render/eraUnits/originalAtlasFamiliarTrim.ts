import { Form,BREATHE } from "./form";
import { Surface } from "./surfaces";
/** Original Atlas V4 visual-only marks for familiar historical roles.
 * These are costume and prop paint, no functional modifications. */
export const ORIGINAL_V4_FAMILIAR_TRIM=Object.freeze({
 legionary:"A deeply carved original laurel motif on the shield border and matching helmet crest accent, forming a cohesive visual identity",
 heavy_crossbow:"A distinctive narrow checkerboard strip along the decorative edge of the large crossbow body, visible without magnification",
 line_musketeer:"A prominent small banner-shaped patch displaying a regiment's invented geometric insignia",
 breech_rifleman:"A small original railway-inspired chevron badge on cap",
 heavy_mg:"A simple bright checker strip around crew equipment panel",
 bazooka_squad:"A narrow double-chevron cloth patch visible on back",
 modern_sniper:"A small asymmetrical reflective clasp on cloak shoulder",
 assault_marine:"A small striking illuminated-looking visor accent designed for game identification",
 smg_trooper:"A bold small geometric insignia on front waist pocket",
 autocannon_squad:"A broad dark-blue inverted triangle across upper back",
});
type XY=readonly [number,number];type Part={points:readonly XY[];ink:number;faces?:readonly number[]};
const GOLD=0xd7ae72,IVORY=0xf5dfb1;
const poly=(ink:number,...points:XY[]):Part=>({ink,points});
const diamond=(ink:number,x:number,y:number,w:number,h:number)=>poly(ink,[x-w,y],[x,y-h],[x+w,y],[x,y+h]);
// Two compact dark/light painted cells in the distant texture proxy.
function checkerTwo(w:number,h:number):Part[]{return [poly(IVORY,[-w,-h],[w,-h],[w,0],[-w,0]),poly(0x584d3a,[-w,0],[w,0],[w,h],[-w,h])];}
const chevron=(ink:number,y:number):Part=>({ink,points:[[-.105,y+.024],[0,y-.045],[.105,y+.024],[.079,y+.058],[0,y+.009]],faces:[0,1,4,1,2,4,2,3,4]});
export function atlasFamiliarBody(f:Form,id:string,from:number,to:number,strategic=false):boolean{
 switch(id){
  case "line_musketeer":if(f.close&&!strategic)return false;return f.fitSurfaceArtwork(from,to,strategic?[-.08,1.10]:[-.09,1.08],[poly(0xdfc689,[-.065,.10],[0,.10],[0,-.091],[-.065,-.047]),poly(0xad463b,[0,.10],[.055,.10],[.055,-.047],[0,-.091])]);
  case "bazooka_squad":return f.fitSurfaceArtwork(from,to,strategic?[0,1.08]:[0,1.06],[chevron(IVORY,.065),chevron(0xd7ae79,-.065)],true);
  case "modern_sniper":return f.fitSurfaceArtwork(from,to,strategic?[.11,1.10]:[.12,1.18],[diamond(0xd7dbe0,0,0,.061,.053)],true);
  case "smg_trooper":return f.fitSurfaceArtwork(from,to,strategic?[.08,.88]:[.055,.98],[poly(0xd8bc80,[-.074,-.057],[.068,-.057],[0,.086])]);
  case "autocannon_squad":return f.fitSurfaceArtwork(from,to,strategic?[0,1.11]:[0,1.11],[poly(0x31558c,[-.14,.083],[.14,.083],[0,-.142])],true);
 }
 return false;
}
export function atlasFamiliarHead(f:Form,id:string,from:number,to:number,strategic=false):boolean{
 if(f.close&&!strategic)return false;
 if(id==="legionary"&&strategic)return f.fitSurfaceArtwork(from,to,[0,1.53],[poly(GOLD,[-.036,-.055],[.036,-.055],[0,.075])]);
 if(id==="breech_rifleman")return f.fitSurfaceArtwork(from,to,strategic?[0,1.48]:[0,1.54],[poly(0xefcb87,[-.067,.046],[0,-.037],[.067,.046],[0,.012])]);
 if(id==="assault_marine")return f.fitSurfaceArtwork(from,to,strategic?[0,1.39]:[0,1.42],[poly(0xa6e9d7,[-.079,-.027],[.079,-.027],[.065,.028],[-.065,.028])]);
 return false;
}
export function atlasFamiliarEquipment(f:Form,id:string,from:number,to:number,strategic=false):boolean{
 if(f.close&&!strategic)return false;
 if(id==="heavy_crossbow"&&strategic)return f.fitSurfaceArtwork(from,to,[-.145,.40],checkerTwo(.035,.12),false,true);
 if(id==="heavy_mg")return f.fitSurfaceArtwork(from,to,strategic?[-.145,.50]:[-.13,.44],checkerTwo(.064,.102),false,true);
 return false;
}
/** Simplified existing Roman shield silhouette omitted at strategic LOD.
 * Reuses the native guard channel; no additional collision/gameplay actor. */
export function legionaryShieldFar(f:Form):void{
 const pose=f.pose,surface=f.surface,start=f.mark;f.pose=BREATHE;f.surface=Surface.Laurel;
 f.panel([[.14,.615,.38],[.49,.64,.34],[.49,1.35,.34],[.14,1.32,.38]],0xc15437);
 f.articulate(start,"guard",1.232,.042);f.pose=pose;f.surface=surface;
}
