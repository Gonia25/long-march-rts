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
      return stitch?255:seam || (v>=117 && v<131)?101:221+grain*13+wave*27;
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
      const tone=shade(lane,x%158-12,y-8);
      sheet.data[i]=tone;
      sheet.data[i+1]=tone;
      sheet.data[i+2]=tone;
      sheet.data[i+3]=255;
    }
    ink.putImageData(sheet,12,6);
    ink.translate(0,-776);
    drawPins(ink);
    swatches=strip;
  }
  ctx.drawImage(swatches,0,776);
}
