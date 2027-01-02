/** Authored fictional game impact art. Render-only: poses, tint, opacity and
 * composition consume an already-observed event. No simulation or damage. */
import * as T from "three";

export type SpectacleKind="silo"|"orbital"|"stealth"|"harbinger";
export interface SpectacleEvent {kind:SpectacleKind;x:number;z:number;reach:number;seed:number}
type Pose={x:number;y:number;z:number;w:number;h:number;alpha:number;color:T.Color;mode:number;seed:number;depth:number};
type Active=SpectacleEvent&{age:number};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const rand=(seed:number)=>{let x=seed|0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296;};
const palette:Record<SpectacleKind,[number,number,number,number,number]> = {
  silo:[0xffedb5,0xff7c25,0xa43a18,0x5d504a,0x272326],
  orbital:[0xffefda,0x8e40ff,0xd7314e,0x57317a,0x271b37],
  stealth:[0xffe1a1,0xf89a42,0xae4a24,0x666266,0x333139],
  harbinger:[0xfff8cc,0xffbe66,0xe868ff,0x8062a4,0x372b70],
};
const LIFE:Record<SpectacleKind,number>={silo:4.85,orbital:4.45,stealth:3.1,harbinger:3.65};
const MAX_EVENTS=4, PER_EVENT=128, CAPACITY=MAX_EVENTS*PER_EVENT, ARC_CAPACITY=MAX_EVENTS*8*10;
const cloudVS=`
attribute vec3 puffData;
varying vec2 p;
varying vec3 tint;
varying vec3 data;
void main(){
  vec4 c=modelViewMatrix*instanceMatrix[3];
  c.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
  gl_Position=projectionMatrix*c;p=uv*2.-1.;tint=instanceColor;data=puffData;
}`;
const cloudFS=`
varying vec2 p;
varying vec3 tint;
varying vec3 data;
float hash(vec2 v){vec3 h=fract(vec3(v.xyx)*.1031);h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
  float d=length(p);
  vec2 q=p*4.4+vec2(data.y*17.,data.y*11.);
  float coarse=n(q*.57), detail=n(q*1.72), grain=n(q*5.1);
  float texture=coarse*.52+detail*.32+grain*.16;
  float edge=d+(texture-.49)*.53;
  // Irregular lit billows with dark recesses and a crisp-but-soft boundary.
  float a=1.-smoothstep(.36,1.04,edge);
  a*=.68+.37*smoothstep(.22,.67,texture);
  float recess=smoothstep(.31,.67,texture);
  float relief=.35+.95*recess+.20*max(0.,p.y)-.10*max(0.,-p.y);
  vec3 c=tint*relief;
  if(data.z>3.5){
    // The cinematic families use deeper light/shadow and an extra fine
    // fold frequency: soft volume with jagged microstructure, not beads.
    float fold=n(q*3.1+vec2(detail*.58,-coarse*.6));
    float fine=n(q*8.6+vec2(fold*1.7,-detail));
    float f=texture*.72+fold*.19+fine*.09;
    float rim=d+(f-.5)*.51;
    float bulge=sqrt(max(0.,1.-d*d));
    float light=.18+.88*bulge+.26*p.y-.08*p.x;
    float depth=smoothstep(.22,.74,f);
    a=(1.-smoothstep(.48,1.08,rim))*(.84+.16*depth);
    c=tint*(.31+light*.61+.66*depth);
    if(data.z>5.5){
      // Long, mottled smoke wisps: transparency changes within each fold.
      a*=smoothstep(.27,.53,f)*(.60+.40*bulge);
      c=tint*(.50+.55*depth+.18*p.y);
    }else if(data.z>4.5){
      // Hot veins and pockets over darker billows; bright gold in recesses,
      // irregular high-detail rims rather than opaque yellow balls.
      float vein=smoothstep(.34,.75,f)*(.74+.26*bulge);
      float rimfire=smoothstep(.56,.82,fold)*(.70+.30*fine);
      c=tint*(.44+.98*light)+vec3(1.,.51,.10)*(vein*.96+rimfire*.44);
      a*=.78+.22*depth;
    }
  } else if(data.z>2.5){
    // Luminous, marbled interior, not flat yellow disks.
    float vein=smoothstep(.44,.82,texture)*(.58+.42*(1.-d));
    c=tint*(.42+.85*recess)+vec3(1.,.48,.10)*vein*.78;
  } else if(data.z>0.5){
    a=pow(1.-smoothstep(.04,1.,d),data.z>1.5?1.8:1.04);
    c=tint*(1.12+.32*(1.-d));
  }
  gl_FragColor=vec4(c,a*data.x);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const glowVS=`
varying vec2 p;
varying vec3 tint;
void main(){
  vec4 c=modelViewMatrix*instanceMatrix[3];
  vec2 v=(modelViewMatrix*vec4(instanceMatrix[2].xyz,0.)).xy;
  float span=max(.00001,length(v));
  vec2 dir=v/span,side=vec2(dir.y,-dir.x);
  c.xy+=dir*position.y*span+side*position.x*instanceMatrix[0].x;
  gl_Position=projectionMatrix*c;p=uv*2.-1.;tint=instanceColor;
}`;
const glowFS=`
varying vec2 p;
varying vec3 tint;
void main(){
 float core=1.-smoothstep(.02,.19,abs(p.x));
 float glow=pow(1.-smoothstep(.05,1.,abs(p.x)),1.6);
 float taper=1.-smoothstep(.83,1.,abs(p.y));
 gl_FragColor=vec4(tint*(.7+1.6*core),(.40*glow+.29*core)*taper);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
/** Four fixed slots, one instanced billboard batch, one bounded arc batch,
 * and a bounded additive lightning halo batch.
 * Sizes are aesthetic envelopes expressed using the event's existing reach. */
export class SpectacleLayer {
  readonly mesh:T.InstancedMesh;
  readonly arcMesh:T.LineSegments;
  readonly glowMesh:T.InstancedMesh;
  private readonly event:Active[]=[];
  private readonly data=new T.InstancedBufferAttribute(new Float32Array(CAPACITY*3),3);
  private readonly matrix=new T.Matrix4();
  private readonly color=new T.Color();
  private readonly poses:Pose[]=Array.from({length:CAPACITY},()=>({x:0,y:0,z:0,w:0,h:0,alpha:0,color:new T.Color(),mode:0,seed:0,depth:0}));
  private readonly ordered:Pose[]=[];
  private readonly arcPosition=new T.BufferAttribute(new Float32Array(ARC_CAPACITY*6),3);
  private readonly arcColor=new T.BufferAttribute(new Float32Array(ARC_CAPACITY*6),3);
  private readonly glowMatrix=new T.Matrix4();
  private readonly glowTint=new T.Color();
  private count=0;private lines=0;private glows=0;
  constructor(group:T.Group,private readonly low:boolean,private readonly onHarbingerClosure?:(e:SpectacleEvent)=>void){
    const geo=new T.PlaneGeometry(1,1);geo.setAttribute("puffData",this.data);this.data.setUsage(T.DynamicDrawUsage);
    const mat=new T.ShaderMaterial({vertexShader:cloudVS,fragmentShader:cloudFS,transparent:true,depthWrite:false,side:T.DoubleSide});
    this.mesh=new T.InstancedMesh(geo,mat,CAPACITY);this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(CAPACITY*3),3);
    this.mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    this.mesh.name="Fictional impact billows";this.mesh.count=0;this.mesh.visible=false;this.mesh.frustumCulled=false;this.mesh.renderOrder=3;group.add(this.mesh);
    const arcs=new T.BufferGeometry();arcs.setAttribute("position",this.arcPosition);arcs.setAttribute("color",this.arcColor);
    this.arcPosition.setUsage(T.DynamicDrawUsage);this.arcColor.setUsage(T.DynamicDrawUsage);arcs.setDrawRange(0,0);
    this.arcMesh=new T.LineSegments(arcs,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.91,blending:T.AdditiveBlending,depthWrite:false}));
    this.arcMesh.name="Fictional impact accents";this.arcMesh.visible=false;this.arcMesh.frustumCulled=false;this.arcMesh.renderOrder=4;group.add(this.arcMesh);
    const glowMaterial=new T.ShaderMaterial({vertexShader:glowVS,fragmentShader:glowFS,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
    this.glowMesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),glowMaterial,ARC_CAPACITY);
    this.glowMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.glowMesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(ARC_CAPACITY*3),3);
    this.glowMesh.instanceColor.setUsage(T.DynamicDrawUsage);
    this.glowMesh.name="Fictional impact branching lightning halo";this.glowMesh.visible=false;this.glowMesh.count=0;this.glowMesh.frustumCulled=false;this.glowMesh.renderOrder=4;group.add(this.glowMesh);
  }
  start(event:SpectacleEvent):void{
    if(!(Number.isFinite(event.reach)&&event.reach>0&&Number.isFinite(event.x)&&Number.isFinite(event.z)&&Number.isFinite(event.seed)))return;
    if(this.event.length===MAX_EVENTS){
      // Preserve the longest, largest theatrical reveal when ordinary contact
      // decoration competes; recycle the oldest equivalent or smaller slot.
      let pick=-1;
      for(let i=0;i<this.event.length;i++){
        const e=this.event[i]!;
        if(e.reach<=event.reach&&(pick<0||e.age>this.event[pick]!.age))pick=i;
      }
      if(pick<0)return;this.event.splice(pick,1);
    }
    this.event.push({...event,age:0});
  }
  get activeCount(){return this.event.length;}
  reset(){this.event.length=0;this.mesh.count=0;this.mesh.visible=this.arcMesh.visible=this.glowMesh.visible=false;this.glowMesh.count=0;this.arcMesh.geometry.setDrawRange(0,0);}
  private puff(e:Active,cam:T.Camera,x:number,y:number,z:number,w:number,h:number,alpha:number,col:number,mode:number,seed:number,other?:number,mix=0){
    if(alpha<=.005||this.count>=CAPACITY)return;
    const p=this.poses[this.count++]!;
    p.x=e.x+x;p.y=y;p.z=e.z+z;p.w=w;p.h=h;p.alpha=clamp(alpha);p.color.setHex(col);if(other!==undefined)p.color.lerp(this.color.setHex(other),mix);p.mode=mode;p.seed=rand(seed);
    p.depth=cam.matrixWorldInverse.elements[2]! * p.x + cam.matrixWorldInverse.elements[6]! * p.y + cam.matrixWorldInverse.elements[10]! * p.z;
  }
  private boltSegment(x:number,y:number,z:number,X:number,Y:number,Z:number,tint:number,fade:number,width:number){
    if(this.lines>=ARC_CAPACITY)return;
    const c=this.color.setHex(tint).lerp(this.glowTint.setHex(0xf7ecff),.48).multiplyScalar(fade);
    const j=this.lines++*2;
    this.arcPosition.setXYZ(j,x,y,z);this.arcPosition.setXYZ(j+1,X,Y,Z);
    this.arcColor.setXYZ(j,c.r,c.g,c.b);this.arcColor.setXYZ(j+1,c.r,c.g,c.b);
    if(this.glows>=ARC_CAPACITY)return;
    const n=this.glows++;
    this.glowMatrix.set(width,0,X-x,(X+x)*.5,0,1,Y-y,(Y+y)*.5,0,0,Z-z,(Z+z)*.5,0,0,0,1);
    this.glowMesh.setMatrixAt(n,this.glowMatrix);
    this.glowMesh.setColorAt(n,this.glowTint.setHex(tint).multiplyScalar(fade));
  }
  private arc(e:Active,a:number,b:number,phase:number,fade:number){
    const r=e.reach,seed=e.seed+Math.floor(e.age*16)*97+a*113;
    let x=e.x+Math.cos(phase)*r*.11,z=e.z+Math.sin(phase)*r*.11,y=r*b;
    const tint=a%3===0?0xff416e:a%3===1?0x9752ff:0xbfa2ff;
    // One unmistakable angular spine, with two tapering side forks.
    // The light remains decorative around the confirmed recipient.
    for(let i=1;i<=5;i++){
      const n=i/5,theta=phase+(i%2===0?-.26:.28)+(rand(seed+i*11)-.5)*.24;
      const X=e.x+Math.cos(theta)*r*(.09+n*1.10),Z=e.z+Math.sin(theta)*r*(.09+n*1.10);
      const Y=r*(b+(n-.13)*.28+(i%2===0?-.16:.18)+(rand(seed+i*37)-.5)*.14);
      this.boltSegment(x,y,z,X,Y,Z,tint,fade,r*(.068-.018*n));
      if(i===2||i===3){
        const side=i===2?1:-1, fork=phase+side*(.57+rand(seed+i*13)*.45);
        const midX=X+Math.cos(fork)*r*.22,midZ=Z+Math.sin(fork)*r*.22,midY=Y+side*r*.30;
        const endX=midX+Math.cos(fork+side*.37)*r*.25,endZ=midZ+Math.sin(fork+side*.37)*r*.25,endY=midY-side*r*.16;
        this.boltSegment(X,Y,Z,midX,midY,midZ,tint,fade*.83,r*.040);
        this.boltSegment(midX,midY,midZ,endX,endY,endZ,tint,fade*.68,r*.027);
      }
      x=X;y=Y;z=Z;
    }
  }
  private corona(e:Active,angle:number,spread:number,fade:number,i:number){
    const r=e.reach,phase=e.seed*.007+e.age*.82;
    let x=e.x,z=e.z,y=r*.23;
    const c=this.color.setHex(i%2===0?0xffdda0:0xc2a1ff).multiplyScalar(fade);
    for(let j=1;j<=5;j++){
      const u=j/5,a=angle+u*.44,rad=r*spread*.84*Math.sin(u*Math.PI*.72);
      const X=e.x+Math.cos(a+phase)*rad,Z=e.z+Math.sin(a+phase)*rad;
      const Y=r*(.23+spread*.65*Math.sin(u*Math.PI*.91));
      const n=this.lines++*2;
      this.arcPosition.setXYZ(n,x,y,z);this.arcPosition.setXYZ(n+1,X,Y,Z);
      this.arcColor.setXYZ(n,c.r,c.g,c.b);this.arcColor.setXYZ(n+1,c.r,c.g,c.b);
      x=X;y=Y;z=Z;
    }
  }
  /** Individually authored, non-physical visual choreography. The crown
   * gains impressive height, never a new mechanical footprint. */
  private composeCinematic(e:Active,cam:T.Camera){
    const r=e.reach,t=e.age/LIFE[e.kind],p=palette[e.kind],fade=1-smooth(.64,1,t),grow=smooth(0,.41,t);
    const orbital=e.kind==="orbital",crown=e.kind!=="stealth";
    const heat=1-smooth(.24,.76,t),spread=.29+.71*grow,diffusion=1+.22*smooth(.64,1,t);
    const heading=rand(e.seed+99)*Math.PI*2;
    const H=crown?(orbital?1.84:1.75):1.24;
    const flash=1-smooth(.02,.18,t);
    this.puff(e,cam,0,r*(.15+.28*grow),0,r*(.56+spread),r*(.54+spread*.70),flash*.99,p[0],2,e.seed);
    // Warm flickering surface skirt, followed by dark soft eddies, leaving
    // most of the readable shape overhead instead of a large ground decal.
    const dustN=this.low?7:10;
    for(let i=0;i<dustN;i++){
      const q=e.seed+i*59,a=i/dustN*Math.PI*2+rand(q)*.34,rad=r*spread*(.43+.22*rand(q+13));
      this.puff(e,cam,Math.cos(a)*rad,r*(.07+.10*grow),Math.sin(a)*rad,r*(.34+.16*rand(q+7)),r*.24,fade*.61,p[3],6,q,p[4],1-heat);
      this.puff(e,cam,Math.cos(a)*rad*.90,r*.14,Math.sin(a)*rad*.9,r*.27,r*.19,heat*fade*.76,orbital?0xff5d2f:p[1],5,q+4);
    }
    // A tall, lean column with different core and surface lighting;
    // the crown sits distinctly over the tip of the stem.
    const stemN=this.low?13:19;
    for(let i=0;i<stemN;i++){
      const u=i/(stemN-1),q=e.seed+i*127,angle=rand(q)*Math.PI*2+e.age*.34;
      const h=r*(.14+(crown?H*.83:H)*grow*u);
      const width=r*(crown?(.14+.035*rand(q+11)):(.31-.105*u))*(1.15-.17*u);
      const drift=(crown?.095:.28)*r*grow*u*u;
      const shift=width*.44*rand(q+34),x=Math.cos(angle)*shift+Math.cos(heading)*drift,z=Math.sin(angle)*shift+Math.sin(heading)*drift;
      this.puff(e,cam,x,h,z,width*2.15*diffusion,width*(crown?2.45:2.13)*diffusion,fade*.94,p[2],4,q,p[4],1-heat);
      if(i%2===0)this.puff(e,cam,x*.85,h+.055*r,z*.85,width*1.48,width*1.98,fade*heat*.91,orbital&&i%4===0?0xff552c:p[1],5,q+31);
    }
    // Thin climbing tendrils, separated from the dense inner column.
    const tendrils=this.low?5:9;
    for(let i=0;i<tendrils;i++){
      const q=e.seed+i*267+711,u=(i+.45)/tendrils,a=rand(q)*Math.PI*2+e.age*.55;
      const h=r*(.25+H*.88*u*grow),rad=r*(crown?.16:.23)*spread*(.65+.65*rand(q+4));
      this.puff(e,cam,Math.cos(a)*rad,h,Math.sin(a)*rad,r*.22*diffusion,r*(.40+.25*rand(q+8))*diffusion,fade*.56,p[4],6,q,p[3],1-heat);
    }
    if(crown){
      const ringN=this.low?15:21;
      for(let i=0;i<ringN;i++){
        const q=e.seed+i*113+297,a=i/ringN*Math.PI*2+rand(q)*.43+e.age*.11;
        const rad=r*(.38+.28*rand(q+4))*spread*diffusion;
        const h=r*(.22+H*(.78+.19*rand(q+5))*grow);
        const w=r*(.22+.125*rand(q+7))*diffusion;
        const x=Math.cos(a)*rad,z=Math.sin(a)*rad;
        this.puff(e,cam,x,h,z,w*2.4,w*1.70,fade*.95,orbital&&i%3===0?0x743fd2:p[2],4,q,i%3===0?p[4]:p[3],1-heat);
        if(i%2===0)this.puff(e,cam,x*.89,h+.045*r,z*.89,w*1.51,w*1.24,fade*heat*.94,orbital?(i%4===0?0xff5b22:0xd43b76):p[1],5,q+21);
      }
      // Central rounded upper lobe and under-cap shadow make one readable
      // silhouette, not an array of colored balls.
      const fillN=this.low?6:9;
      for(let i=0;i<fillN;i++){
        const q=e.seed+i*773+663,a=i/fillN*Math.PI*2+e.age*.12,rad=r*.24*spread;
        const h=r*(.22+H*(.94+.08*rand(q))*grow),w=r*(.29+.09*rand(q+8))*diffusion;
        this.puff(e,cam,Math.cos(a)*rad,h,Math.sin(a)*rad,w*2.25,w*1.54,fade*.98,p[2],4,q,p[3],1-heat);
        if(i%3===0)this.puff(e,cam,Math.cos(a)*rad,h+.035*r,Math.sin(a)*rad,w*1.35,w*1.10,fade*heat*.90,orbital?0xff752b:0xff9a32,5,q+18);
      }
      const skirtN=this.low?4:7;
      for(let i=0;i<skirtN;i++){
        const a=i/skirtN*Math.PI*2+e.age*.14,q=e.seed+i*31+95,rad=r*.45*spread,h=r*(.19+H*.73*grow);
        this.puff(e,cam,Math.cos(a)*rad,h,Math.sin(a)*rad,r*.53*diffusion,r*.31*diffusion,fade*.78,p[4],4,q,p[3],1-heat);
      }
    }else{
      // Stealth's distinct narrow, asymmetric rising smoke plume and
      // textured fire lobes. It is taller, not a broader contact area.
      const n=this.low?9:14;
      for(let i=0;i<n;i++){
        const q=e.seed+i*137,a=rand(q)*Math.PI*2+heading,u=rand(q+3),rad=r*(.17+.28*rand(q+8))*spread;
        const h=r*(.25+H*u*grow),shift=r*.28*grow*u*u,w=r*(.22+.12*rand(q+12));
        const x=Math.cos(a)*rad+Math.cos(heading)*shift,z=Math.sin(a)*rad+Math.sin(heading)*shift;
        this.puff(e,cam,x,h,z,w*2.10*diffusion,w*1.9*diffusion,fade*.91,p[2],4,q,p[3],1-heat);
        if(i%2===0)this.puff(e,cam,x*.90,h+.05*r,z*.90,w*1.46,w*1.24,fade*heat*.86,0xff8a35,5,q+41);
      }
    }
    const sparks=this.low?10:17;
    for(let i=0;i<sparks;i++){
      const q=e.seed+i*541,a=rand(q)*Math.PI*2,d=r*(.15+(orbital?1.20:.79)*grow)*rand(q+31);
      const y=r*(.14+H*.85*Math.sin(Math.PI*clamp(t*1.17))*rand(q+6));
      const size=r*(.012+.019*rand(q+7));
      const brightness=fade*(.46+.53*rand(q+Math.floor(e.age*14)));
      this.puff(e,cam,Math.cos(a)*d,y,Math.sin(a)*d,size*2.7,size*(4.4+grow),brightness,orbital?(i%3===0?0xff7a31:0xc272ff):i%3===0?0xffe8b3:0xff7632,2,q);
    }
    if(orbital){
      const f=fade*(.55+.45*heat),count=this.low?4:8;
      for(let i=0;i<count;i++){
        const a=i/count*Math.PI*2;
        this.arc(e,i,.15+H*(.49+.30*rand(e.seed+i*997))*grow,a+t*.92,f);
      }
    }
  }
  private compose(e:Active,cam:T.Camera){
    if(e.kind==="harbinger")this.composeSolar(e,cam);else this.composeCinematic(e,cam);
  }
  private composeSolar(e:Active,cam:T.Camera){
    const r=e.reach,t=e.age/LIFE[e.kind],p=palette[e.kind],fade=1-smooth(.62,1,t),grow=smooth(0,.40,t);
    const crown=e.kind==="silo"||e.kind==="orbital",solar=e.kind==="harbinger";
    const heat=1-smooth(.18,.70,t),spread=.32+.68*grow;
    const high=e.kind==="orbital"?1.43:1;
    const stealth=e.kind==="stealth",heading=rand(e.seed+99)*Math.PI*2;
    const diffusion=1+smooth(.6,1,t)*.35;
    // Central arc of light gives way to silhouette and billowing volume.
    const flash=1-smooth(.025,.19,t);
    this.puff(e,cam,0,r*(.11+.18*grow),0,r*(.55+spread),r*(.52+spread*.65),flash*.97,p[0],2,e.seed);
    const dustN=this.low?10:14;
    for(let i=0;i<dustN;i++){
      const a=i/dustN*Math.PI*2+rand(e.seed+i*3)*.35,rad=r*spread*(.43+.28*rand(e.seed+i*61));
      this.puff(e,cam,Math.cos(a)*rad,r*(.08+.07*grow),Math.sin(a)*rad,r*(.36+.18*rand(i+e.seed)),r*.27,fade*.56,p[3],0,e.seed+i,p[4],1-heat);
      this.puff(e,cam,Math.cos(a)*rad*.86,r*.15,Math.sin(a)*rad*.86,r*.29,r*.21,heat*.72,p[1],3,e.seed-i);
    }
    // Irregular ascending stem and rounded crown. Stealth receives a low,
    // asymmetric fire fan instead; Harbinger an open radiant solar shape.
    const stemN=crown?(this.low?12:18):solar?8:6;
    for(let i=0;i<stemN;i++){
      const u=i/(stemN-1),q=e.seed+i*127,angle=rand(q)*Math.PI*2;
      const h=r*(.14+(crown?.98*high:solar?.59:.54)*grow*u);
      const width=r*(crown?.24:solar?.29:.48)*(1.12-.29*u);
      const shift=width*.43*rand(q+34);
      this.puff(e,cam,Math.cos(angle)*shift,h,Math.sin(angle)*shift,width*(1.8+.42*rand(q+11))*diffusion,width*1.76,fade*.82,p[2],0,q,p[4],1-heat);
      if(i%2===0)this.puff(e,cam,Math.cos(angle)*shift,h+.05*r,Math.sin(angle)*shift,width*1.25,width*1.46,fade*heat*.83,p[1],3,q+17);
    }
    const n=this.low?18:24;
    for(let i=0;i<n;i++){
      const q=e.seed+i*113+297,a=i/n*Math.PI*2+rand(q)*.52,k=.35+.56*rand(q+5);
      const width=r*(crown?.32:solar?.25:.31)*(.65+.44*rand(q+71));
      const rad=r*k*(crown?.76:solar?.76:.6)*spread*diffusion;
      const lateral=stealth?r*.24*grow:0;
      const x=Math.cos(a)*rad+Math.cos(heading)*lateral,z=Math.sin(a)*rad+Math.sin(heading)*lateral;
      const h=r*(crown?(.87+(.18+.29*rand(q+22))*grow)*grow*high:solar?(.42+.24*rand(q+22))*grow:(.19+.45*rand(q+22))*grow);
      this.puff(e,cam,x,h,z,width*2.36*diffusion,width*1.68*diffusion,fade*.90,p[2],0,q,i%3===0?p[4]:p[3],1-heat);
      if(i%2===0)this.puff(e,cam,x*.88,h+.04*r,z*.88,width*1.72,width*1.45,fade*(solar?.82:heat*.83),e.kind==="orbital"&&i%4===0?0xff6330:p[1],solar?2:3,q+9);
    }
    if(crown){
      const filling=this.low?5:9;
      for(let i=0;i<filling;i++){
        const q=e.seed+i*773+663,a=i/filling*Math.PI*2;
        const rad=r*.20*spread, h=r*(1.02+rand(q)*.24)*grow*high;
        const w=r*(.29+rand(q+8)*.13)*diffusion;
        this.puff(e,cam,Math.cos(a)*rad,h,Math.sin(a)*rad,w*2.2,w*1.6,fade*.83,p[2],0,q,p[3],1-heat);
      }
    }
    const sparks=this.low?9:15;
    for(let i=0;i<sparks;i++){
      const q=e.seed+i*541,a=rand(q)*Math.PI*2,d=r*(.15+(e.kind==="orbital"?1.18:.82)*grow)*rand(q+31);
      const y=r*(.16+high*.86*Math.sin(Math.PI*clamp(t*1.3))*rand(q+6));
      const size=r*(.025+.027*rand(q+7));
      this.puff(e,cam,Math.cos(a)*d,y,Math.sin(a)*d,size*2.5,size*(2.5+grow),fade*(.45+.53*rand(q+Math.floor(e.age*14))),e.kind==="orbital"&&i%3===0?0xff8439:p[i%3===0?0:1],2,q);
    }
    if(e.kind==="orbital"||solar){
      const f=fade*(.45+.55*heat);
      const count=this.low?4:8;
      for(let i=0;i<count;i++){
        const angle=i/count*Math.PI*2;
        if(solar)this.corona(e,angle,spread,f,i);
        else this.arc(e,i,.15+.85*grow*high,angle+t*2,f);
      }
    }
  }
  step(dt:number,cam:T.Camera){
    for(let i=this.event.length-1;i>=0;i--){const e=this.event[i]!,before=e.age;e.age+=Math.max(0,dt);
      if(e.age>=LIFE[e.kind])this.event.splice(i,1);
      else if(e.kind==="harbinger"&&before<3.0&&e.age>=3.0)this.onHarbingerClosure?.(e);
    }
    this.count=0;this.lines=0;this.glows=0;
    for(const e of this.event)this.compose(e,cam);
    // Stable per-cloud depth order, independent of observer angle. No
    // allocations or additional geometry generation in the render loop.
    const list=this.ordered;list.length=this.count;
    for(let i=0;i<this.count;i++)list[i]=this.poses[i]!;
    list.sort((a,b)=>a.depth-b.depth);
    for(let i=0;i<list.length;i++){
      const p=list[i]!;this.matrix.makeScale(p.w,p.h,1).setPosition(p.x,p.y,p.z);
      this.mesh.setMatrixAt(i,this.matrix);this.mesh.setColorAt(i,p.color);
      this.data.setXYZ(i,p.alpha,p.seed,p.mode);
    }
    this.mesh.count=this.count;this.mesh.visible=this.count>0;this.arcMesh.visible=this.lines>0;this.glowMesh.count=this.glows;this.glowMesh.visible=this.glows>0;
    if(this.count>0)this.mesh.instanceMatrix.needsUpdate=this.data.needsUpdate=true;
    if(this.count>0&&this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
    this.arcMesh.geometry.setDrawRange(0,this.lines*2);
    if(this.lines>0)this.arcPosition.needsUpdate=this.arcColor.needsUpdate=true;
    if(this.glows>0){this.glowMesh.instanceMatrix.needsUpdate=true;this.glowMesh.instanceColor!.needsUpdate=true;}
  }
  dispose(){this.reset();this.mesh.removeFromParent();this.arcMesh.removeFromParent();this.glowMesh.removeFromParent();this.mesh.dispose();this.glowMesh.dispose();this.glowMesh.geometry.dispose();(this.glowMesh.material as T.Material).dispose();this.mesh.geometry.dispose();this.arcMesh.geometry.dispose();(this.mesh.material as T.Material).dispose();(this.arcMesh.material as T.Material).dispose();}
}
