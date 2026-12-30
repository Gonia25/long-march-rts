import * as THREE from "three";

/** A time-continuous fire and plume. Each uses one world-anchored quad, so
 * changing zoom or panning never resets the smoke or the rising embers. */
const vertexShader = /* glsl */ `
varying vec2 vLocal;
varying float vSeed;
void main(){
  vec4 origin = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
  origin.xy += position.xy;
  vLocal = uv;
  vSeed = dot(instanceMatrix[3].xz, vec2(.17, .114));
  gl_Position = projectionMatrix * origin;
}
`;

const noise = /* glsl */ `
uniform float uTime;
varying vec2 vLocal;
varying float vSeed;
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
  float d=1.-abs(x)*3.1-p.y*1.32+(n-.53)*1.24;
  float fuel=smoothstep(-.145,.057,p.y-.46*x*x+.048*(n-.5))*(1.-smoothstep(.58,1.02,y));
  float core=smoothstep(.01,.63,d)*fuel;
  float halo=exp(-dot(p-vec2(0.,.20),p-vec2(0.,.20))*8.5)*(.58+.34*heat);
  vec3 col=vec3(1.,.232,.013)*halo;
  col+=vec3(1.,.185,.004)*smoothstep(-.053,.052,d)*fuel;
  col+=vec3(1.,.85,.13)*core;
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
  float wind=.48*y*y+.13*y*sin(t*1.36+y*6.)+.042*sin(t*3.-y*8.);
  vec2 flow=vec2(x*4.7,y*5.-t*1.78);
  float n=noise2(flow);
  float density=.51*n+.3*noise2(flow*2.19+n)+.19*noise2(flow*4.37);
  float width=.065+.377*y;
  float lateral=(x-wind-(n-.5)*width*1.2)/width;
  float mask=exp(-lateral*lateral*1.9);
  mask*=smoothstep(.0,.125,y)*(1.-smoothstep(.39,1.,y));
  mask*=smoothstep(0.,.17,min(vLocal.x,1.-vLocal.x));
  vec3 rgb=mix(vec3(.24,.219,.19),vec3(.87,.864,.85),density);
  gl_FragColor=vec4(rgb,mask*(.31+.46*density)*smoothstep(.14,.55,density));
  #include <colorspace_fragment>
}
`;

export function hearthEffect(smoke:boolean, capacity:number) {
  const geo = smoke ? new THREE.PlaneGeometry(3.12,2.77) : new THREE.PlaneGeometry(1.83,1.52);
  geo.translate(0, smoke ? 1.36 : .32,0);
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
