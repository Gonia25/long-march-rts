import { Form,BREATHE } from "./form";
import { Surface } from "./surfaces";
/** Original Atlas historical hero V4 identities. Preserve existing royal
 * close geometry; extend only the missing distance representations. */
export const ORIGINAL_V4_HERO_TRIM=Object.freeze({
 hero_a2:"A memorable original double-colored royal crest linking two geometric motifs into one crown-like symbol",
 hero_a3:"A large stylized ornamental winged-rosette motif embroidered across the back of ancient royal cloak",
 hero_a4:"A beautifully original star pattern woven through the fabric on the upper back of the Hellenistic-inspired hero cloak",
 hero_a5:"A striking golden laurel-and-geometry motif across the outer cape hem, drawn in original decorative style",
 hero_a6:"A dramatic gold-inlaid royal helmet ornament with original three-lobed crest clearly distinguishing hero from every other knight",
 hero_a7:"An ornate original floral geometric embroidered pattern across the upper robe back, richly visible at normal zoom",
 hero_a8:"A distinctive small ornamental campaign medallion suspended below collar",
 hero_a9:"A tiny three-circle gold brooch prominently placed at coat front",
 hero_a11:"A bright asymmetric embroidered patch on upper sleeve",
 hero_a12:"A distinctive pale geometric patch over chest pocket",
});
type XY=readonly [number,number];type Part={points:readonly XY[];ink:number;faces?:readonly number[]};
const GOLD=0xeec873,IVORY=0xf4e4bc;
const poly=(ink:number,...points:XY[]):Part=>({ink,points});
const diamond=(ink:number,x:number,y:number,w:number,h:number)=>poly(ink,[x-w,y],[x,y-h],[x+w,y],[x,y+h]);
// Four separate tapered rays retain the star contour within four faces.
const star=(ink:number):Part[]=>[poly(ink,[-.027,.027],[0,.144],[.027,.027]),poly(ink,[.027,.027],[.144,0],[.027,-.027]),poly(ink,[-.027,-.027],[0,-.144],[.027,-.027]),poly(ink,[-.027,.027],[-.144,0],[-.027,-.027])];
const winged:Part[]=[diamond(GOLD,0,0,.045,.086),poly(0xeed6aa,[-.05,.025],[-.183,.10],[-.14,-.045]),poly(0xeed6aa,[.05,.025],[.183,.10],[.14,-.045])];
const flower:Part[]=[poly(0xf1df9b,[0,.024],[-.094,.157],[.053,.12]),poly(0xd3a65b,[.028,0],[.162,.082],[.12,-.079]),poly(0xf1df9b,[0,-.024],[.072,-.146],[-.081,-.132]),poly(0xd3a65b,[-.028,0],[-.151,-.061],[-.119,.094])];
const laurel:Part[]=[poly(GOLD,[-.044,-.11],[-.165,-.025],[-.095,.035]),poly(GOLD,[-.079,.024],[-.155,.132],[-.035,.112]),poly(GOLD,[.044,-.11],[.165,-.025],[.095,.035]),poly(GOLD,[.079,.024],[.155,.132],[.035,.112])];
/** Cape motif fits local native cloak triangles and drape pose. The close
 * robe already has its original period embroidery; only combat/far add. */
const shapes:Record<string,{a:XY;b:XY;parts:Part[]}>= {
   hero_a3:{a:[.03,.96],b:[.09,1.055],parts:winged},
   hero_a4:{a:[-.07,.97],b:[.10,1.065],parts:star(0xffcc71)},
   hero_a7:{a:[.02,.96],b:[.11,1.05],parts:flower},
   hero_a5:{a:[-.21,.70],b:[0,0],parts:laurel},
 };
export function atlasHeroCape(f:Form,id:string,from:number,to:number,strategic=false):boolean{
 if(f.close&&!strategic)return false;
 const r=shapes[id];if(!r||strategic&&id==="hero_a5")return false;
 return f.fitSurfaceArtwork(from,to,strategic?r.b:r.a,r.parts,true);
}
/** Historic front insignia already present in close/combat heroic kit. */
export function atlasHeroFrontFar(f:Form,id:string,from:number,to:number):boolean{
 switch(id){
  case "hero_a9":return f.fitSurfaceArtwork(from,to,[.043,1.15],[-.075,0,.075].map(x=>poly(GOLD,[x-.029,-.027],[x+.029,-.027],[x,.037])));
  case "hero_a11":return f.fitSurfaceArtwork(from,to,[-.13,1.11],[diamond(0xe5bd90,0,0,.073,.092)]);
  case "hero_a12":return f.fitSurfaceArtwork(from,to,[-.09,1.13],[diamond(0xffebce,0,0,.08,.063)]);
 }
 return false;
}
export function atlasHeroCrownFar(f:Form,id:string,from:number,to:number):boolean{
 if(id!=="hero_a2")return false;
 return f.fitSurfaceArtwork(from,to,[0,1.53],[poly(0xc74536,[-.088,-.078],[0,-.032],[-.034,.137]),poly(IVORY,[0,-.032],[.088,-.078],[.027,.137])]);
}
/** Mounted strategic proxies have the same head/torso silhouette and omit
 * detailed attire. Keep motif under the 18→20 triangle allotment. The crest
 * adds two gold side lobes around the original gold apex; the Roman cape
 * joins its existing rider shoulders and uses the existing Laurel swatch. */
export function atlasMountedHeroFar(f:Form,id:string,from:number,to:number):boolean{
 if(id==="hero_a8")return f.fitSurfaceArtwork(from,to,[0,1.51],[diamond(GOLD,0,0,.065,.077)]);
 if(id!=="hero_a5"&&id!=="hero_a6")return false;
 const surface=f.surface,pose=f.pose;f.pose=BREATHE;
 if(id==="hero_a5"){
   const start=f.mark;f.surface=Surface.Laurel;
   f.fabric([[-.13,1.66,-.20],[.13,1.66,-.20],[-.19,1.12,-.59]],0xe3ad59);
   f.drape(start,1.66,.54);
 }else{
   f.surface=Surface.Grain;
   f.panel([[-.028,2.025,-.015],[-.12,2.08,.015],[-.036,1.94,.04]],GOLD);
   f.panel([[.028,2.025,-.015],[.036,1.94,.04],[.12,2.08,.015]],GOLD);
 }
 f.surface=surface;f.pose=pose;return true;
}
