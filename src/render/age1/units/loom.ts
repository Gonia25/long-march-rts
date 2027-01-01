import { faceRelief } from "../../characterRelief";
import { drawPins } from "./costume";

/** One shared sheet of original material studies in the empty space
 * below the equipment. The folds, light and seams stay on the garment
 * as it turns. No noise calculations or extra samplers in the draw. */
let swatches: HTMLCanvasElement | undefined;
const {sin,cos,abs,exp} = Math;
const falloff=(d:number)=>exp(-d*d);

function shade(lane:number, u:number, v:number) {
  const grain=sin(u*5.79+v*.147)*cos(v*5.37-u*2.67);
  const wave=cos(u*.317+sin(u*.13+v*.062)*.43);
  switch(lane) {
    case 1: {
      // Double row of ochre stitches with herringbone between.
      const peak=120+abs(u%16-8);
      const seam=abs(v-115)<2||abs(v-132)<3;
      const stitch=abs(v-peak)<2.4||seam&&cos(u*.95)>.0;
      const cord=cos(.558*u+.012*v+1.11*sin(.056*v+.26*u));
      const roll=1-abs(sin(.138*u+.84*sin(.039*v+.17*u)));
      const pleat=203+grain*17+wave*36+cord*16+32*roll*roll;
      return stitch?255:seam || (v>=117 && v<131)?101:pleat;
    }
    case 2: {
      // Edge bindings, wear and shadow on the turned leather.
      const edge=Math.min(u,132-u);
      const sew=abs(edge-12)<3 && sin(v*.59)>.07;
      return sew?253:edge<7?87:207+grain*18+wave*7+sin(v*.45+u*.04)*11;
    }
    case 3: {
      // Overlapping pelts. Taper from the root of each lock down to
      // broken pale tips. Break up the vertical flow between layers.
      const w=u+.043*v+2.38*sin(v*.062+u*.105);
      const tooth=abs((w+200)%10-5);
      const clump=sin(.487*w+.9*sin(.12*v+u*.45));
      const lock=cos(v*.123+.876*tooth+.79*sin(w*.106));
      return 188+clump*33+lock*23+sin(w*2.748)*24+grain*23+v*.113;
    }
    case 4: {
      // Muscle planes in the chest, flank and scapula. Both sides
      // meet on the sternum and spine, with no duplicated UV seam.
      const rib=82-.013*(u-17)**2;
      const hollow=falloff((v-rib)/4)*falloff((u-18)/25);
      const collar=falloff((v-43+.34*u)/4)*falloff(u/33);
      const side=falloff((u-57+.23*(v-60))/7)*falloff((v-59)/36);
      const back=falloff((v-60-.64*(u-100))/4)*falloff((u-108)/23);
      return 248+5*grain-42*hollow-24*collar-34*side-22*back;
    }
    case 5: {
      // Cross-bound greaves. The deeper shadow faces the ankle.
      const winding=(v+u*.37+220)%22;
      const tie=(v-u*.43+216)%54;
      if(tie<5) return 247;
      if(tie<8) return 78;
      return 146+grain*18+sin(u*.21)*10+winding*4;
    }
    default:return 255;
  }
}

export function drawWeave(ctx:CanvasRenderingContext2D):void {
  if(!swatches) {
    const strip=document.createElement("canvas");
    strip.width=1024;
    strip.height=248;
    const ink=strip.getContext("2d")!;
    ink.fillStyle="#fff";
    ink.fillRect(0,0,strip.width,strip.height);
    const sheet=ink.createImageData(948,160);
    for(let y=0;y<160;y++) for(let x=0;x<sheet.width;x++) {
      const i=4*(y*sheet.width+x),lane=Math.floor(x/158);
      const tone=lane===0
        ? Math.min(255,1.34*faceRelief(55*Math.max(0,Math.min(1,(x-12)/132)),55*Math.max(0,Math.min(1,1-(y-8)/144))))
        : shade(lane,x%158-12,y-8);
      sheet.data[i]=tone;
      sheet.data[i+1]=tone;
      sheet.data[i+2]=tone;
      if(lane===0){
        const horizontal=abs(x-78)*55/132, height=(152-y)*55/144;
        const flush=falloff((horizontal-16)/6)*falloff((height-26)/5);
        const lip=falloff(horizontal/7)*falloff((height-12)/1.9);
        const brow=falloff((horizontal-11)/7)*falloff((height-36)/4);
        sheet.data[i+1]=tone*(1-.092*flush-.244*lip-.036*brow);
        sheet.data[i+2]=tone*(1-.137*flush-.209*lip+.058*brow);
      }
      sheet.data[i+3]=255;
    }
    ink.putImageData(sheet,12,6);
    // The four knuckles run across the strip over the binding. The
    // folds fade on the back of the hand, leaving a broad plane.
    const pads=ink.createImageData(54,18);
    for(let y=0;y<18;y++)for(let x=0;x<54;x++){
      const i=(54*y+x)*4, turn=(y-9)/8;
      const s=x-6+turn*turn*1.6;
      const crease=falloff((s-10)/1.51)+falloff((s-20)/1.59)+falloff((s-31.2)/1.57);
      const tone=248-8*cos(s*.6)-(54-25*turn)*crease;
      pads.data[i]=tone;
      pads.data[i+1]=tone-10*crease;
      pads.data[i+2]=tone-14*crease;
      pads.data[i+3]=255;
    }
    ink.putImageData(pads,964,3);
    // Overlapping turns of a stitched hide cuff. Outside the turned
    // edges a white gutter leads into the hand or upper arm.
    for(let y=14;y<=79;y++)for(let x=-6;x<=49;x++) {
      const t=(y+x*.27)%17;
      const binding=y<20 || y>74;
      const knot=abs(x-16)<1.4 && y%9>3;
      const gray=knot?251:binding?(y%4===1?151:231):
        t<1.7?112:t<4?245:183+t*2+13*cos(x*.57+y*1.7);
      ink.fillStyle="rgb("+gray+","+gray+","+gray+")";
      ink.fillRect(970+x,23+y,1,1);
    }
    // The small return under the cuff carries combed hair and beard.
    // End well above the white swatch at (1005,929).
    for(let y=117;y<=145;y++)for(let x=964;x<=1014;x++){
      const s=x+.126*y+1.28*sin(x*.53+y*.328);
      const grey=216+18*sin(s*1.487)+21*cos(s*.688)+9*sin(s*2.53+y*.28);
      ink.fillStyle="rgb("+grey+","+grey+","+grey+")";
      ink.fillRect(x,y,1,1);
    }
    ink.translate(0,-776);
    drawPins(ink);
    swatches=strip;
  }
  ctx.drawImage(swatches,0,776);
}
