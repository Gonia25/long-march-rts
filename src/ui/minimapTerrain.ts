/** Player-observed minimap terrain only. The original unclipped color math
 * remains the same; mutable fog/terrain/elevation inputs are copied so a
 * reused native buffer or a rewind cannot retain a stale visible pixel. */
const palette = [
  [153,139,84], [43,105,159], [88,152,174], [47,90,52], [198,168,103],
] as const;

function paintCell(i:number,w:number,light:number,t:number,lift:number,north:number,d:Uint8ClampedArray):void {
  const k=i*4;
  d[k+3]=255;
  if(!light){
    const grid=((i%w)%16===0||Math.floor(i/w)%16===0)?5:0;
    d[k]=20+grid;d[k+1]=29+grid;d[k+2]=25+grid;
  }else{
    const color=palette[t]??palette[0];
    const ambient=(Math.imul(i+7,0x194ed563)>>>28)-7;
    const shade=(light===1?.53:1)*(1+lift*.028);
    const ridge=(lift-north)*13+ambient;
    d[k]=(color[0]+ridge)*shade;d[k+1]=(color[1]+ridge)*shade;d[k+2]=(color[2]+ridge)*shade;
  }
}

export class MinimapTerrainPainter {
  private pixels:Uint8ClampedArray|undefined;
  private width=0;
  private height=0;
  private fog:Uint8Array|undefined;
  private terrain:Uint8Array|undefined;
  private elevation:Uint8Array|undefined;

  /** Called on exactly the existing map-revision cadence. Return false only
   * when the current pixel buffer already represents this observed map. */
  update(w:number,h:number,terrain:Uint8Array,elevation:Uint8Array|undefined,fog:Uint8Array|undefined,d:Uint8ClampedArray):boolean {
    const n=w*h;
    const valid=terrain.length===n&&(!elevation||elevation.length===n)&&(!fog||fog.length===n)&&d.length===n*4;
    const reuse=valid&&this.pixels===d&&this.width===w&&this.height===h&&this.terrain!==undefined&&
      (this.fog===undefined)===(fog===undefined)&&(this.elevation===undefined)===(elevation===undefined);
    let changed=!reuse;
    const oldTerrain=this.terrain,oldFog=this.fog,oldElevation=this.elevation;
    // Normal map dimensions and native byte planes are word-aligned. Skip
    // four unchanged pixels together, including the ridge's upstream row.
    // Widths/offsets that cannot share those lanes retain the exact scalar
    // path. The endian interpretation is irrelevant to equality comparisons.
    if(reuse&&fog&&elevation&&oldTerrain&&oldFog&&oldElevation&&
        ((w|fog.byteOffset|terrain.byteOffset|elevation.byteOffset|oldFog.byteOffset|oldTerrain.byteOffset|oldElevation.byteOffset)&3)===0){
      const words=n>>>2,stride=w>>>2;
      const a=new Uint32Array(fog.buffer,fog.byteOffset,words),b=new Uint32Array(terrain.buffer,terrain.byteOffset,words),c=new Uint32Array(elevation.buffer,elevation.byteOffset,words);
      const pa=new Uint32Array(oldFog.buffer,oldFog.byteOffset,words),pb=new Uint32Array(oldTerrain.buffer,oldTerrain.byteOffset,words),pc=new Uint32Array(oldElevation.buffer,oldElevation.byteOffset,words);
      for(let j=0;j<words;j++){
        if(a[j]===pa[j]&&b[j]===pb[j]&&c[j]===pc[j]&&(j<stride||c[j-stride]===pc[j-stride]))continue;
        for(let i=j*4,end=i+4;i<end;i++){
          const light=fog[i]!,t=terrain[i]!,lift=elevation[i]!,north=i>=w?elevation[i-w]!:lift;
          if(light===oldFog[i]&&t===oldTerrain[i]&&lift===oldElevation[i]&&north===(i>=w?oldElevation[i-w]:oldElevation[i]))continue;
          paintCell(i,w,light,t,lift,north,d);changed=true;
        }
      }
    }else{
      for(let i=0;i<n;i++){
        const light=fog?.[i]??2,t=terrain[i]??0,lift=elevation?.[i]??0,north=elevation?.[i-w]??lift;
        if(reuse&&light===(oldFog?.[i]??2)&&t===oldTerrain![i]&&lift===(oldElevation?.[i]??0)&&
            north===(oldElevation?.[i-w]??oldElevation?.[i]??0))continue;
        paintCell(i,w,light,t,lift,north,d);changed=true;
      }
    }
    this.pixels=d;this.width=w;this.height=h;
    if(!valid){this.terrain=this.elevation=this.fog=undefined;return true;}
    // Avoid allocating a new buffer each revision. North affects the cell
    // below an elevation change; it is checked above even with fixed fog.
    if(this.terrain?.length===n)this.terrain.set(terrain);else this.terrain=terrain.slice();
    if(elevation){if(this.elevation?.length===n)this.elevation.set(elevation);else this.elevation=elevation.slice();}
    else this.elevation=undefined;
    if(fog){if(this.fog?.length===n)this.fog.set(fog);else this.fog=fog.slice();}
    else this.fog=undefined;
    return changed;
  }
}
