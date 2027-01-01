import * as THREE from "three";

/** A time-continuous fire and plume. Each uses one world-anchored quad, so
 * changing zoom or panning never resets the smoke or the rising embers. */
const vertexShader = /* glsl */ `
varying vec2 vLocal;
varying float vSeed;
varying float vSoot;
void main(){
  vec4 origin = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
  #ifdef OPEN_FLAME
    // Second quad in the same instance. Depth-test the faint pool of
    // light against feet, walls and stones. Roof fires never cast a pool.
    if(position.z > .5){
      vLocal=uv;
      vSeed=dot(instanceMatrix[3].xz, vec2(.17, .114));
      vSoot=-1.;
      // The small offering fire stands lower and casts a shorter glow.
      float size=instanceMatrix[0][0];
      vec3 poolPos=instanceMatrix[3].xyz+vec3((position.x-.053)*size,
        .027-instanceMatrix[3].y,(position.y-.053)*size);
      gl_Position = instanceMatrix[1][1]>1.5 ? vec4(2.,2.,2.,1.) :
        projectionMatrix * modelViewMatrix * vec4(poolPos,1.);
      return;
    }
  #endif
  vSoot=instanceMatrix[1][1]-1.;
  // The lens is centred on its nucleus. Plumes rise above their source.
  origin.xy += vec2(position.x,position.y-(vSoot==2.?1.58:0.))*instanceMatrix[0][0];
  vLocal = uv;
  vSeed = dot(instanceMatrix[3].xz, vec2(.17, .114));
  gl_Position = projectionMatrix * origin;
}
`;

const noise = /* glsl */ `
uniform float uTime;
varying vec2 vLocal;
varying float vSeed;
varying float vSoot;
// One small mipmapped field replaces sixteen dependent corner
// hashes per smoke pixel. Keep the wind in world time across zooms.
uniform sampler2D uEddies;
float noise2(vec2 uv) {
  return texture2D(uEddies,(uv+.5)/128.).r;
}
`;

const flame = noise + /* glsl */ `
void main(){
  float t=uTime+vSeed;
  if(vSoot<0.){
    vec2 r=vLocal*2.-1.;
    float pulse=1.+.11*sin(uTime*9.3)+.066*sin(uTime*16.1);
    float spill=1.-smoothstep(.0,.96,dot(r,r));
    gl_FragColor=vec4(vec3(.29,.08,.008)*pulse*spill*spill,1.);
    #include <colorspace_fragment>
    return;
  }
  vec2 p=vec2((vLocal.x-.5)*2., vLocal.y*1.63-.48);
  float heat=noise2(vec2(p.x*6.3, p.y*3.-t*3.4));
  float bend=sin(t*5.7+p.y*8.)*.076 + .045*sin(t*9.-p.y*14.);
  float y=clamp(p.y,0.,1.);
  float x=p.x+(bend+.33*(heat-.5))*(.2+1.23*y);
  vec2 flow=vec2(x*13.,p.y*6.-t*4.8);
  float n=.66*noise2(flow)+.34*noise2(flow*2.7+1.25);
  float fork=heat-.5;
  float tongue=abs(x+.19-.18*y-.06*sin(9.*t+6.*y));
  float flare=sin(t*9.3)*.084+sin(t*16.1)*.043;
  float d=max(.89+flare-abs(x)*3.31-p.y*1.295+(n-.53)*1.17,
              .59-tongue*3.1-p.y*1.16+fork*.93);
  float split=abs(x-.23+.17*y-.12*fork);
  d=max(d,.39-split*3.18-p.y*1.34+.72*(n-.46));
  float fuel=smoothstep(-.145,.057,p.y-.46*x*x+.048*(n-.5))*(1.-smoothstep(.58,1.02,y));
  float core=smoothstep(.01,.63,d)*fuel;
  float halo=exp(-dot(p-vec2(0.,.12),p-vec2(0.,.12))*8.5)*(.46+.31*heat);
  halo*=smoothstep(-.24,-.05,p.y);
  vec3 col=vec3(.937,.134,.002)*halo;
  col+=vec3(1.,.155,.002)*smoothstep(-.053,.052,d)*fuel;
  col+=vec3(1.,.69,.084)*core;
  col+=vec3(.68,.71,.46)*smoothstep(.47,.94,d)*fuel;
  float ash=0.;
  for(int j=0;j<7;j++){
    float s=float(j)*.714;
    float age=fract(t*(.67+.1*fract(7.*s))+s);
    vec2 k=vec2(.26*sin(s*9.15)+.132*age*sin(age*7.+s*14.)+.13*age,.102+age*.925);
    float ember=length((p-k)*vec2(1.,.49));
    ash+= (1.-smoothstep(.007,.022,ember))*(1.-age)*1.62;
  }
  col+=vec3(1.,.48,.055)*ash;
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}
`;

const plume = noise + /* glsl */ `
// Bounded caustics on the same translucent, depth-tested quad as steam.
// No scene copy or full-screen sampling. The vanes can pass in front.
vec4 lens(vec2 p,float t){
  float radius=length(p);
  vec2 q=p/max(radius,.001);
  float caustic=sin(q.x*4.+t)*cos(q.y*6.-t*.7);
  float flare=pow(max(0.,q.y+.12*q.x),8.);
  float halo=radius-.837+.031*caustic;
  float ray=1.-smoothstep(.0,.013,abs(halo));
  float prismatic=1.-smoothstep(.009,.051,abs(halo+.029*q.x));
  float corona=1.-smoothstep(.0,.147,abs(radius-.363-.013*sin(uTime*1.58)));
  float glow=1.-smoothstep(.0,.159,abs(halo));
  float shimmer=.49+.47*sin(11.*q.x-4.*q.y+t*1.13);
  vec3 fringe=mix(vec3(.697,.265,1.),vec3(.371,.712,1.),.5+.5*caustic);
  vec3 hue=mix(fringe,vec3(1.,.592,.293),shimmer*glow);
  float light=corona*.49+(ray*.74+prismatic*.28+glow*.19)*(.12+.84*shimmer)*(.51+.49*flare);
  return vec4(hue+ray*.376,min(1.,light));
}
vec4 atmosphere(){
  float t=uTime*.57+vSeed;
  if(vSoot==2.)return lens((vLocal-.5)*vec2(2.,2.107),t);
  if(vSoot==3.){
    // Fine, cool spray over a spillway. Water itself is solid geometry.
    float y=vLocal.y;
    float x=(vLocal.x-.5)*2.;
    float plume=max(.0,noise2(vec2(x*7.,y*6.-t*3.))-.37);
    float coverage=(1.-smoothstep(.07,.88,dot(vec2(x,y*1.3),vec2(x,y*1.3))))*smoothstep(.0,.1,y);
    return vec4(.755,.921,1.,plume*coverage);
  }
  float damage=max(vSoot,0.);
  float wisp=max(-2.*vSoot,0.);
  float y=vLocal.y;
  float x=(vLocal.x-.5)*1.91;
  float wind=.526*y*y+.17*y*sin(t*1.36-y*6.)+.029*sin(t*3.-y*8.);
  // Upwind rim fades into suspended ash in the lee of the plume.
  float gust=.5+.5*sin(t*2.25-y*8.);
  vec2 flow=vec2(x*4.7,y*5.-t*1.78);
  float n=noise2(flow);
  // Warped, rising rolls of smoke above each vent. Let clear air
  // break through as the plume widens and cools.
  vec2 eddy=flow*2.14+1.37*vec2(n,noise2(flow+.82));
  float roll=noise2(eddy);
  float density=.395*n+.36*roll+.245*noise2(eddy*2.28+roll);
  float width=.091+(.61+.138*gust)*y+damage*(.078+.14*y);
  float lateral=(x-wind-(n-.5)*width*1.2)/width;
  float mask=exp(-lateral*lateral*1.9);
  mask*=smoothstep(.0,.125,y)*(1.-smoothstep(.43,1.,y));
  mask*=smoothstep(0.,.17,min(vLocal.x,1.-vLocal.x));
  float backlight=smoothstep(.07,.89,density-.31*lateral);
  vec3 rgb=mix(vec3(.126,.137,.161),vec3(.68,.631,.584),backlight);
  rgb=mix(rgb,vec3(.047,.031,.023)*(.52+density*1.32),damage);
  float lit=smoothstep(.48,.72,density+.12*gust);
  rgb+=vec3(.112,.071,.026)*lit*(1.-damage);
  mask*=1.-wisp*(.35+.23*gust);
  return vec4(rgb,mask*(.266+.55*density+.262*damage)*smoothstep(.167,.65,density));
}
void main(){
  gl_FragColor=atmosphere();
  #include <colorspace_fragment>
}
`;

export function hearthEffect(smoke:boolean, capacity:number, eddies:THREE.Texture) {
  const geo = smoke ? new THREE.PlaneGeometry(3.19,3.36).translate(0,1.58,0)
                    : new THREE.BufferGeometry();
  if (!smoke) {
    // Upright .81 half-width flame and a horizontal light of radius 1.48.
    geo.setAttribute("position", new THREE.Float32BufferAttribute([
      -.81,-.368,0, .81,-.368,0, -.81,1.012,0, .81,1.012,0,
      -1.48,-1.48,1, 1.48,-1.48,1, -1.48,1.48,1, 1.48,1.48,1,
    ],3));
    geo.setAttribute("uv",new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1, 0,0,1,0,0,1,1,1],2));
    geo.setIndex([0,1,2,2,1,3, 4,6,5,5,6,7]);
  }
  const material = new THREE.ShaderMaterial({
    defines:smoke ? {} : {OPEN_FLAME:1},
    uniforms:{uTime:{value:0},uEddies:{value:eddies}},vertexShader,fragmentShader:smoke ? plume : flame,
    transparent:true,depthWrite:false,blending:smoke?THREE.NormalBlending:THREE.AdditiveBlending,
    toneMapped:false,
  });
  const mesh = new THREE.InstancedMesh(geo,material,capacity);
  mesh.count=0;
  mesh.frustumCulled=false;
  mesh.renderOrder=smoke?4:3;
  return mesh;
}
