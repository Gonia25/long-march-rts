/** Frozen old full-map renderer mask scalar oracle (64f6322). */
export function paintShroud(cells:Uint8Array,width:number,height:number,pixels:Uint8Array,scratch:Uint8Array):void {
  for(let i=0;i<cells.length;i++) pixels[i]=cells[i]===2?255:cells[i]===1?116:0;
  for(let pass=0;pass<2;pass++){
    for(let y=0;y<height;y++) {
      const start=y*width,end=start+width-1;
      for (let x=0;x<width;x++) {
        const i=start+x;
        const left=pixels[Math.max(start,i-1)]!,right=pixels[Math.min(i+1,end)]!;
        scratch[i]=pass===0?Math.max(left,pixels[i]!,right):(left+2*pixels[i]!+right)>>2;
      }
    }
    for(let y=0;y<height;y++) {
      const start=y*width,up=Math.max(start-width,0),down=Math.min(start+width,(height-1)*width);
      for (let x=0;x<width;x++) {
        const a=scratch[up+x]!,b=scratch[start+x]!,c=scratch[down+x]!;
        pixels[start+x]=pass===0?Math.max(a,b,c):(a+2*b+c)>>2;
      }
    }
  }
}

/** Pre-filter the broad diagonal haze when exploration changes. The four
 * taps are 1.5 tiles from the centre, so their bilinear texel weights
 * separate into two short box filters. Preserve clamping at the map rim.
 * The simulation's three visibility states never pass through this filter.
 */
function feather(pixels: Uint8Array, width: number, height: number, tmp: Uint8Array): void {
  for (let y=0; y<height; y++) {
    const a=y*width, b=a+width-1;
    for (let i=a; i<=b; i++) {
      tmp[i]=(pixels[Math.max(a,i-2)]! + pixels[Math.max(a,i-1)]! +
        pixels[Math.min(b,i+1)]! + pixels[Math.min(b,i+2)]! + 2) >> 2;
    }
  }
  for (let y=0; y<height; y++) {
    const a=Math.max(0,y-2)*width, b=Math.max(0,y-1)*width;
    const c=Math.min(height-1,y+1)*width, d=Math.min(height-1,y+2)*width;
    for (let x=0; x<width; x++) {
      const i=y*width+x;
      const corners=tmp[a+x]!+tmp[b+x]!+tmp[c+x]!+tmp[d+x]!;
      pixels[i]=Math.round(.65*pixels[i]!+.0875*corners);
    }
  }
}


export function oldShroudMask(cells:Uint8Array,width:number,height:number,pixels:Uint8Array,scratch:Uint8Array):void{paintShroud(cells,width,height,pixels,scratch);feather(pixels,width,height,scratch);}
