import * as THREE from "three";

/** A time-continuous fire and plume. Each uses one world-anchored quad, so
 * changing zoom or panning never resets the smoke or the rising embers. */
const vertexShader = /* glsl */ `
varying vec2 vLocal;
varying float vSeed;
varying float vSoot;
void main(){
  vec4 origin = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
  origin.xy += position.xy*instanceMatrix[0][0];
  vSoot=clamp(instanceMatrix[1][1]-1.,0.,1.);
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
float hash(vec2 p){
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise2(vec2 uv) {
  vec2 i=floor(uv), f=fract(uv);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
`;

const flame = noise + /* glsl */ `
void main(){
  float t=uTime+vSeed;
  vec2 p=vec2((vLocal.x-.5)*2., vLocal.y*1.63-.48);
  float heat=noise2(vec2(p.x*8., p.y*3.-t*3.4));
  float bend=sin(t*5.7+p.y*8.)*.057 + .037*sin(t*9.-p.y*14.);
  float y=clamp(p.y,0.,1.);
  float x=p.x+(bend+.33*(heat-.5))*(.2+1.23*y);
  vec2 flow=vec2(x*13.,p.y*6.-t*4.8);
  float n=.66*noise2(flow)+.34*noise2(flow*2.7+1.25);
  float fork=heat-.5;
  float tongue=abs(x+.19-.18*y-.06*sin(9.*t+6.*y));
  float d=max(.82-abs(x)*3.65-p.y*1.53+(n-.53)*1.09,
              .39-tongue*3.1-p.y*1.26+fork*.91);
  float fuel=smoothstep(-.145,.057,p.y-.46*x*x+.048*(n-.5))*(1.-smoothstep(.58,1.02,y));
  float core=smoothstep(.01,.63,d)*fuel;
  float halo=exp(-dot(p-vec2(0.,.12),p-vec2(0.,.12))*8.5)*(.46+.31*heat);
  halo*=smoothstep(-.24,-.05,p.y);
  vec3 col=vec3(.89,.165,.003)*halo;
  col+=vec3(1.,.155,.002)*smoothstep(-.053,.052,d)*fuel;
  col+=vec3(1.,.72,.079)*core;
  col+=vec3(.61,.67,.40)*smoothstep(.48,.95,d)*fuel;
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
void main(){
  float t = uTime*.57+vSeed;
  float y=vLocal.y;
  float x=(vLocal.x-.5)*1.83;
  float wind=.38*y*y+.14*y*sin(t*1.36+y*6.)+.042*sin(t*3.-y*8.);
  vec2 flow=vec2(x*4.7,y*5.-t*1.78);
  float n=noise2(flow);
  float density=.51*n+.3*noise2(flow*2.19+n)+.19*noise2(flow*4.37);
  float width=.068+.54*y+vSoot*(.078+.14*y);
  float lateral=(x-wind-(n-.5)*width*1.2)/width;
  float mask=exp(-lateral*lateral*1.9);
  mask*=smoothstep(.0,.125,y)*(1.-smoothstep(.39,1.,y));
  mask*=smoothstep(0.,.17,min(vLocal.x,1.-vLocal.x));
  vec3 rgb=mix(vec3(.31,.294,.284),vec3(.84,.86,.92),density);
  rgb=mix(rgb,vec3(.047,.031,.023)*(.52+density*1.32),vSoot);
  gl_FragColor=vec4(rgb,mask*(.47+.61*density)*smoothstep(.12,.53,density));
  #include <colorspace_fragment>
}
`;

export function hearthEffect(smoke:boolean, capacity:number) {
  const geo = smoke ? new THREE.PlaneGeometry(3.19,3.36) : new THREE.PlaneGeometry(1.62,1.38);
  geo.translate(0, smoke ? 1.58 : .322,0);
  const material = new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0}},vertexShader,fragmentShader:smoke ? plume : flame,
    transparent:true,depthWrite:false,blending:smoke?THREE.NormalBlending:THREE.AdditiveBlending,
    toneMapped:false,
  });
  const mesh = new THREE.InstancedMesh(geo,material,capacity);
  mesh.count=0;
  mesh.frustumCulled=false;
  mesh.renderOrder=smoke?4:3;
  return mesh;
}
