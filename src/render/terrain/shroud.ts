import * as THREE from "three";

type GroundPoint={x:number;y:number};

/** Separate rendering mask. Entity visibility always uses the hard simulation
 * boundary. Spread the visible edge a little so a unit's head is not hidden
 * when its feet are just inside the last visible row. */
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
    let dirty=false;
    for(let i=0;i<fog.length;i++) if(fog[i]!==this.cells[i]) {dirty=true;break;}
    if(!dirty) return;
    this.lastView=undefined;
    this.cells.set(fog);
    paintShroud(fog,width,height,this.pixels,this.scratch);
    feather(this.pixels,width,height,this.scratch);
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
