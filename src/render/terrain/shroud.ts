import * as THREE from "three";

type GroundPoint={x:number;y:number};

/** Separate rendering mask. Entity visibility always uses the hard simulation
 * boundary. Spread the visible edge a little so a unit's head is not hidden
 * when its feet are just inside the last visible row. */
export function paintShroud(cells:Uint8Array,width:number,height:number,pixels:Uint8Array,scratch:Uint8Array):void {
  for(let i=0;i<cells.length;i++) pixels[i]=cells[i]===2?255:cells[i]===1?116:0;
  // Interior pixels need no clamp per tap. Split the two passes so the
  // inner loops perform exactly the same integer max/blur on direct lanes.
  for(let y=0;y<height;y++){
    const a=y*width,b=a+width-1;
    if(width===1){scratch[a]=pixels[a]!;continue;}
    scratch[a]=Math.max(pixels[a]!,pixels[a+1]!);
    for(let i=a+1;i<b;i++)scratch[i]=Math.max(pixels[i-1]!,pixels[i]!,pixels[i+1]!);
    scratch[b]=Math.max(pixels[b-1]!,pixels[b]!);
  }
  for(let y=0;y<height;y++){
    const a=y*width,u=Math.max(0,y-1)*width,d=Math.min(height-1,y+1)*width;
    for(let x=0;x<width;x++)pixels[a+x]=Math.max(scratch[u+x]!,scratch[a+x]!,scratch[d+x]!);
  }
  for(let y=0;y<height;y++){
    const a=y*width,b=a+width-1;
    if(width===1){scratch[a]=pixels[a]!;continue;}
    scratch[a]=(3*pixels[a]!+pixels[a+1]!)>>2;
    for(let i=a+1;i<b;i++)scratch[i]=(pixels[i-1]!+2*pixels[i]!+pixels[i+1]!)>>2;
    scratch[b]=(pixels[b-1]!+3*pixels[b]!)>>2;
  }
  for(let y=0;y<height;y++){
    const a=y*width,u=Math.max(0,y-1)*width,d=Math.min(height-1,y+1)*width;
    for(let x=0;x<width;x++)pixels[a+x]=(scratch[u+x]!+2*scratch[a+x]!+scratch[d+x]!)>>2;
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
    const first=Math.min(b+1,a+2),last=Math.max(first,b-1);
    const border=(i:number)=> (pixels[Math.max(a,i-2)]!+pixels[Math.max(a,i-1)]!+pixels[Math.min(b,i+1)]!+pixels[Math.min(b,i+2)]!+2)>>2;
    for(let i=a;i<first;i++)tmp[i]=border(i);
    for(let i=first;i<last;i++)tmp[i]=(pixels[i-2]!+pixels[i-1]!+pixels[i+1]!+pixels[i+2]!+2)>>2;
    for(let i=last;i<=b;i++)tmp[i]=border(i);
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

/** All rendering filters, still independent from authoritative tile visibility. */
export function paintShroudMask(cells:Uint8Array,width:number,height:number,pixels:Uint8Array,scratch:Uint8Array):void {
  paintShroud(cells,width,height,pixels,scratch);feather(pixels,width,height,scratch);
}

/** A changed raw cell can influence only four cells in each direction:
 * one dilation, one blur, then the feather's two-cell taps. Repaint the
 * affected rectangle with four further input cells, matching full-map
 * clamping at the real edges. Keep bounded crop scratch only for compact
 * edits; widespread battles use the original full pass. */
export class ShroudPainter {
  private raw=new Uint8Array();
  private filtered=new Uint8Array();
  private temp=new Uint8Array();
  update(fog:Uint8Array,previous:Uint8Array,width:number,height:number,pixels:Uint8Array,scratch:Uint8Array):boolean {
    if(fog.length<16384){
      for(let i=0;i<fog.length;i++)if(fog[i]!==previous[i]){
        previous.set(fog);paintShroudMask(fog,width,height,pixels,scratch);return true;
      }
      return false;
    }
    // A dense map edit should immediately use the original full pass,
    // rather than paying to bound every changed texel. Samples only choose
    // the implementation; unsampled changes are still scanned exactly.
    let dirtySamples=0;
    const stride=Math.max(1,fog.length>>>5);
    for(let i=0,s=0;i<fog.length&&s<32;i+=stride,s++)if(fog[i]!==previous[i]&&++dirtySamples>=8){
      previous.set(fog);paintShroudMask(fog,width,height,pixels,scratch);return true;
    }
    let left=width,right=-1,top=height,bottom=-1;
    function inspect(i:number):void {
      if(fog[i]===previous[i])return;
      const y=Math.floor(i/width),x=i-y*width;
      if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;
    }
    let i=0;
    if(((fog.byteOffset|previous.byteOffset)&3)===0){
      const words=fog.length>>>2,a=new Uint32Array(fog.buffer,fog.byteOffset,words),b=new Uint32Array(previous.buffer,previous.byteOffset,words);
      for(let w=0;w<words;w++)if(a[w]!==b[w]){const k=w*4;inspect(k);inspect(k+1);inspect(k+2);inspect(k+3);}
      i=words*4;
    }
    for(;i<fog.length;i++)inspect(i);
    if(right<left)return false;
    previous.set(fog);
    const l=Math.max(0,left-4),r=Math.min(width,right+5),t=Math.max(0,top-4),b=Math.min(height,bottom+5);
    const cl=Math.max(0,l-4),cr=Math.min(width,r+4),ct=Math.max(0,t-4),cb=Math.min(height,b+4);
    const cw=cr-cl,ch=cb-ct,n=cw*ch;
    if(n*3>fog.length){paintShroudMask(fog,width,height,pixels,scratch);return true;}
    if(this.raw.length<n){this.raw=new Uint8Array(n);this.filtered=new Uint8Array(n);this.temp=new Uint8Array(n);}
    const raw=this.raw.subarray(0,n),filtered=this.filtered.subarray(0,n),temp=this.temp.subarray(0,n);
    for(let y=ct;y<cb;y++)raw.set(fog.subarray(y*width+cl,y*width+cr),(y-ct)*cw);
    paintShroudMask(raw,cw,ch,filtered,temp);
    for(let y=t;y<b;y++){
      const offset=(y-ct)*cw+l-cl;
      pixels.set(filtered.subarray(offset,offset+r-l),y*width+l);
    }
    return true;
  }
}

/** Single translucent pass. The projection is the same affine transform
 * used by the minimap, even when rotated or zoomed to an edge. */
export class Shroud {
  private readonly origin=new THREE.Vector2();
  private readonly across=new THREE.Vector2();
  private readonly down=new THREE.Vector2();
  private readonly size=new THREE.Vector2();
  private texture:THREE.DataTexture|undefined;
  private lastView: readonly GroundPoint[] | undefined;
  private cells=new Uint8Array();
  private scratch=new Uint8Array();
  private pixels=new Uint8Array();
  private readonly painter=new ShroudPainter();
  private readonly material=new THREE.ShaderMaterial({
    uniforms:{
      mask:{value:null}, mapSize:{value:this.size}, origin:{value:this.origin},
      across:{value:this.across}, down:{value:this.down},
    },
    vertexShader:`
      uniform vec2 origin,across,down;
      varying vec2 ground;
      void main(){
        ground=origin+uv.x*across+(1.-uv.y)*down;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D mask;
      uniform vec2 mapSize;
      varying vec2 ground;
      void main(){
        vec2 st=ground/mapSize;
        vec2 edge=min(ground,mapSize-ground);
        float here=texture2D(mask,st).r;
        float v=here*smoothstep(-.03,.82,min(edge.x,edge.y));
        float alpha=1.-smoothstep(.0,1.08,v)*1.018;
        if(alpha<.005) discard;
        vec3 smoke=mix(vec3(.006,.010,.011),vec3(.048,.062,.078),v);
        gl_FragColor=vec4(smoke,clamp(alpha,0.,1.));
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
  });
  readonly mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material);
  constructor(){
    this.mesh.name="Exploration";
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.renderOrder=2000;
  }

  observe(fog:Uint8Array,width:number,height:number):void{
    if(fog.length!==width*height) return;
    if(!this.texture || this.size.x!==width || this.size.y!==height){
      this.texture?.dispose();
      this.size.set(width,height);
      this.pixels=new Uint8Array(width*height);
      this.scratch=new Uint8Array(width*height);
      this.cells=new Uint8Array(width*height).fill(255);
      this.texture=new THREE.DataTexture(this.pixels,width,height,THREE.RedFormat);
      this.texture.magFilter=this.texture.minFilter=THREE.LinearFilter;
      this.texture.unpackAlignment=1;
      this.material.uniforms.mask!.value=this.texture;
    }
    if(!this.painter.update(fog,this.cells,width,height,this.pixels,this.scratch))return;
    this.lastView=undefined;
    this.texture.needsUpdate=true;
  }

  project(corners:readonly GroundPoint[]):void {
    const [a,b,,d]=corners;
    if(!a || !b || !d || !this.texture) {
      this.lastView=undefined;
      this.mesh.visible=false;
      return;
    }
    // The camera owns an immutable footprint until a pan, rotation,
    // resize or zoom. Re-test coverage when either input changes.
    if (corners===this.lastView) return;
    this.lastView=corners;
    this.origin.set(a.x,a.y);
    this.across.set(b.x-a.x,b.y-a.y);
    this.down.set(d.x-a.x,d.y-a.y);
    // A completely explored replay has no veil to draw. Test a
    // conservative rectangle including the bilinear sampling margin.
    const {x:w,y:h}=this.size;
    const x=a.x+this.across.x+this.down.x, y=a.y+this.across.y+this.down.y;
    const l=Math.floor(Math.min(a.x,b.x,d.x,x)-.5), r=Math.ceil(Math.max(a.x,b.x,d.x,x)-.5);
    const t=Math.floor(Math.min(a.y,b.y,d.y,y)-.5), u=Math.ceil(Math.max(a.y,b.y,d.y,y)-.5);
    this.mesh.visible=true;
    if (l<1 || r>=w-1 || t<1 || u>=h-1) return;
    for(let j=t;j<=u;j++) for(let i=j*w+l;i<=j*w+r;i++) {
      if(this.pixels[i]!==255)return;
    }
    this.mesh.visible=false;
  }
  dispose():void{
    this.texture?.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
  }
}
