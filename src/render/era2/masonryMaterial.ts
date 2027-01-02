import {GATE_DECL,GATE_MOTION} from "../gatePresentation";
import * as THREE from "three";
import { BUILDING_WEAR, BUILDING_SETTLE } from "../buildingWear";
import { createAge1BuildingMaterial } from "../age1/material";
import { sunFilter } from "../lighting/sunFilter";
import { mechanicalMotion } from "./architecturalMotion";
import { S } from "./masonry";
export { eraDepth } from "./architecturalMotion";

/** Shares the structural vertex path, baked shelter, team seals, repair data and
 * shadow kernel with the Hearth. One colour tap supplies weathering and relief.
 * No extra draws for hot windows, emitter housings, glass or insignia. */
const masonryFragment = /* glsl */ `
#include <common>
#include <packing>
uniform bool receiveShadow;
${sunFilter}
#include <shadowmask_pars_fragment>
uniform sampler2D uAtlas;
uniform sampler2D uFlags;
uniform float uHasFlags;
uniform float uShadowLift;
uniform float uTime;
uniform float uPulse;
uniform vec3 uSunDir;
flat varying vec3 vColor;
flat varying vec4 vFinish;
flat varying vec4 vInk;
varying vec4 vLocal;
varying vec4 vSheet;
#ifdef HEARTH_LIGHT
  varying vec3 vLight;
#else
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
#endif

${BUILDING_WEAR}
// A luminous face already supplies its own colour. It needs no sun
// comparisons, relief derivatives or layer of stone under the ornament.
// The material index is flat across each triangle.
bool luminous(int id,vec2 t,out vec3 rgb){
  switch (id) {
  case ${S.Nucleus}: {
    // Two drifting shells of filaments. Sphere UVs are used only for the
    // latitude. The XZ basis closes the meridian at every orientation.
    vec3 q=normalize(vLocal.xyz-vec3(0.,3.48,0.));
    float f=sin(7.*dot(q,vec3(.58,.8,-.4))+.81*uTime+sin(q.z*5.-uTime));
    float field=sin(q.x*6.-q.z*3.+f*1.7-.41*uTime)*cos(q.y*8.+q.z*4.-f+uTime*.61);
    float arc=1.-smoothstep(.011,.104,abs(field));
    float field2=1.-smoothstep(.0,.063,abs(f+field*.29));
    float rim=1.-abs(dot(q,vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)));
    float hot=.5+.5*sin(uTime*1.58);
    rgb=mix(vec3(.049,.009,.201),vec3(.448,.062,.987),.5+.47*field);
    rgb+=vec3(.925,.672,1.)*(arc+.58*field2+rim*rim+.12*hot);
    rgb+=vec3(.304,.063,.76)*(1.-smoothstep(.0,.51,abs(field)));
    break;
  }
  case ${S.Current}: {
    float wave=.5+.5*cos(t.x*25.133+vLocal.y*4.1-uTime*2.7);
    float line=1.-smoothstep(.09,.48,abs(t.y-.5));
    float ticks=smoothstep(.41,.49,abs(fract(t.x*32.)-.5));
    rgb=vColor*(.39+.74*line+.54*wave+.34*ticks)+vec3(.24,.23,.55)*(wave*line+ticks*.35);
    break;
  }
  case ${S.Stars}: {
    vec2 grid=t*vec2(12.,7.);
    vec2 d=abs(fract(grid)-.5);
    float meridian=smoothstep(.439,.483,max(d.x,d.y));
    float star=1.-smoothstep(.025,.121,length(fract(grid*vec2(1.5,2.)+.07*sin(uTime))-.5));
    rgb=vec3(.017,.041,.093)+vec3(.09,.334,.487)*meridian+
      vec3(.99,.702,.407)*star*(.84+.16*cos(uTime*2.+t.y*37.));
    break;
  }
  case ${S.Clock}: {
    vec2 p=(t-.5)*2.;
    float r=length(p);
    float angle=atan(p.y,p.x);
    float markings=smoothstep(.59,.84,cos(12.*angle))*smoothstep(.64,.73,r);
    float minute=uTime*.104-1.11;
    vec2 hand=vec2(cos(minute),sin(minute));
    float longHand=(1.-smoothstep(.03,.065,abs(dot(p,vec2(hand.y,-hand.x)))))*step(-.17,dot(p,hand))*step(r,.765);
    float shortHand=(1.-smoothstep(.04,.087,abs(dot(p,vec2(.8,.6)))))*step(.0,dot(p,vec2(-.6,.8)))*step(r,.52);
    vec3 dial=mix(vec3(.91,.646,.307),vec3(.055,.032,.011),max(markings,max(longHand,shortHand)));
    rgb=mix(dial,vec3(.325,.161,.045),max(1.-smoothstep(.09,.12,r),smoothstep(.829,.873,r)));
    break;
  }
  case ${S.Lamp}: {
    float pearl=1.-smoothstep(.12,.49,length(t-.5));
    rgb=vColor*(.45+.84*pearl)*(.96+.12*sin(uTime*1.75+vLocal.x+vLocal.z))+.121*pearl;
    break;
  }
  case ${S.Wisp}: {
    float helix=.5+.5*sin(t.x*18.85+vLocal.y*8.-uTime*2.7);
    rgb=vColor*mix(.19,1.66,helix*helix)+vec3(.219,.265,.334)*helix;
    break;
  }
  case ${S.Globe}: {
    // Chart on the observatory's hovering celestial sphere. Continuous in
    // longitude, with shifting clouds, coastlines and brass graticules.
    float longitude=t.x*6.2831853+uTime*.246;
    float latitude=(t.y-.5)*3.141593;
    vec3 q=vec3(cos(longitude)*cos(latitude),sin(latitude),sin(longitude)*cos(latitude));
    float ridge=sin(5.*q.x+4.*q.y+sin(q.z*7.))+cos(7.*q.z-2.*q.y);
    ridge+=.46*sin(13.*q.z+9.*q.x)*cos(16.*q.y);
    float land=smoothstep(.08,.27,ridge);
    float coast=1.-smoothstep(.02,.179,abs(ridge-.119));
    float cloud=smoothstep(.774,.991,sin(24.*q.y+sin(q.x*6.+uTime*.31))*cos(4.*q.z));
    vec2 grid=abs(sin(vec2(longitude*6.,latitude*6.)));
    float arc=1.-smoothstep(.008,.127,min(grid.x,grid.y));
    rgb=mix(vec3(.016,.118,.322),vec3(.082,.514,.347),land);
    rgb=mix(rgb,vec3(.977,.634,.227),max(coast,.68*arc));
    vec3 n=normalize(vLocal.xyz-vec3(0.,4.919,0.));
    float rim=1.-abs(dot(n,vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)));
    float day=.23+1.06*smoothstep(-.37,.91,dot(n,uSunDir));
    rgb=(rgb+vec3(.63,.722,.814)*cloud)*day+vec3(.097,.378,.581)*rim*rim;
    break;
  }
  case ${S.Sweep}: {
    // Self-contained phosphor ornament. Only UV and time, no map data.
    vec2 q=(t-.5)*2.;
    float ring=length(q);
    float arc=1.-smoothstep(.02,.067,abs(fract(ring*2.813)-.5));
    float ray=dot(q,vec2(cos(.75*uTime),sin(.75*uTime)))/max(.001,ring);
    float grid=1.-smoothstep(.011,.052,min(abs(q.x),abs(q.y)));
    rgb=vec3(.015,.077,.068)+vec3(.096,.717,.351)*
      (.19*grid+.43*arc+smoothstep(.886,1.,ray))*(1.-smoothstep(.839,.989,ring));
    break;
  }
  case 18: {
    // Fire through the vaulted door. Only this narrow opening pays for
    // the moving heat, with no translucent smoke plane or particle emitter.
    float fuel = t.y-.25*abs(t.x*2.-1.);
    float plume = fuel+.087*sin(t.x*19.+uTime*4.)+.068*cos(t.x*29.-t.y*4.-uTime*5.2);
    rgb = vec3(.079,.021,.004)+vec3(1.,.215,.014)*smoothstep(.02,.56,plume)*uPulse;
    rgb += vec3(.883,.657,.097)*smoothstep(.378,.737,plume);
    break;
  }
  default: return false;
  }
  return true;
}

void displaySurface(int id,vec3 rgb,float pigment){
  if (vFinish.z>.04 && vLocal.y>.04 && id!=14) {
    bool powered = id==6 || id==7 || id==16 || id==12 || id==${S.Nucleus} ||
      id==${S.Current} || id==${S.Tier} || id==${S.Cycler} || id==${S.Wisp};
    rgb = weatherShell(rgb,vLocal.xyz,vFinish,pigment,powered,vInk.w>.5);
  }
  #ifdef HEARTH_UNGRADED
    rgb = mix(rgb,vec3(dot(rgb,vec3(.29,.59,.12))),.12)*vec3(.91,.947,.99);
  #endif
  gl_FragColor = vec4(rgb+uShadowLift,1.);
  #include <colorspace_fragment>
}

vec3 shadeFacade(int id, vec2 t, out float fleck) {
  vec3 glow;
  if (id>=${S.Forge} && luminous(id,t,glow)) {
    fleck=0.;
    if(vFinish.z>.04 && vLocal.y>.04) fleck=texture2D(uAtlas,vSheet.xy,-.18).g;
    return glow;
  }
  vec3 paint = texture2D(uAtlas,vSheet.xy,-.18).rgb;
  float visibility = getShadowMask();
  float reflection = 0.;
  bool metallic = id==5 || id==8 || id==10 || id==11 || id==13;
  #ifdef HEARTH_LIGHT
    float up = vLight.x;
    float direct = vLight.y*visibility;
    float ao = vLight.z;
    if (metallic) reflection = .052*smoothstep(.67,.97,direct);
  #else
    vec3 N = normalize(vWorldNormal);
    vec3 V = vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
    // Extract shallow courses from the sampled surface. Back off at a distance.
    float height = paint.g * (id==19?0.:id==3 || id==4 ? .051 : metallic ? .008 : .018);
    vec3 dx = dFdx(vWorldPos), dy = dFdy(vWorldPos);
    vec3 tangent = cross(dy,N), bitangent = cross(N,dx);
    float det = dot(dx,tangent);
    vec3 gradient = (tangent*dFdx(height)+bitangent*dFdy(height))*sign(det)/max(abs(det),.000001);
    float nearDetail = 1.-smoothstep(.001,.008,min(dot(dx,dx),dot(dy,dy)));
    N = normalize(N-nearDetail*gradient*inversesqrt(1.+3.4*dot(gradient,gradient)));
    float up = N.y;
    float direct = max(0.,dot(N,uSunDir))*visibility;
    float ao = mix(.43,1.,smoothstep(-.03,.47,vLocal.y));
    if (metallic) {
      float h = max(0.,dot(N,normalize(V+uSunDir)));
      float lobe = h*h*h*h;
      lobe *= lobe;
      float edge = 1.-abs(dot(N,V));
      reflection = (.16*lobe*lobe+.057*edge*edge)*direct;
    }
  #endif
  ao *= vLocal.w;
  // A dirt line where damp soil meets concrete, stone, timber and iron.
  float grime = (1.-smoothstep(.0,.285,vLocal.y+.11*paint.g))*.32;
  paint *= 1.-grime*vec3(.58,.77,.95);
  fleck=paint.g;
  vec3 sky = mix(vec3(.194,.152,.118),vec3(.443,.512,.63),up*.5+.5);
  vec3 light = sky*mix(.76,1.,visibility)+vec3(1.53,1.322,1.036)*direct;
  vec3 base = paint*vColor;
  if (id==14) {
    // The banner cell, its movement and the hem stay in step with home standards.
    float cell = mod(vFinish.w,16.);
    vec2 st = (t-vec2(.5,.43))*vec2(1.31,1.6)+.5;
    vec2 uv = (vec2(mod(cell,4.),floor(cell*.25))+clamp(st,.012,.988))*.25;
    float crest = uHasFlags>.5 ? texture2D(uFlags,uv,-.3).a : 0.;
    float piping = 1.-smoothstep(.016,.047,abs(min(t.x,1.-t.x)-.062));
    float folds=.91+.105*cos(t.x*12.566+.47*sin(uTime*2.+t.y*4.));
    float hem=1.-smoothstep(.011,.033,abs(t.y-.903));
    base = mix(vInk.rgb*1.25,vec3(.95,.666,.252),max(crest,.78*max(hem,piping)))*(.53+paint.g)*folds;
  } else if (vInk.w>.5) {
    base = mix(base,vInk.rgb*(.62+1.07*paint.g),2.*vInk.w-1.);
  }
  vec3 rgb = (base*light + vec3(1.,.901,.718)*reflection)*ao*vFinish.y;
  // Edge rolls use the existing material coordinates. Carry the bevel in
  // the paint down to a pixel and save the polygons for silhouettes.
  if(metallic || id==3 || id==4 || id==9) {
    vec2 gap=min(t,1.-t);
    float edge=1.-smoothstep(.0,.034,min(gap.x,gap.y));
    float ledge=1.-smoothstep(.0,.085,t.y);
    rgb*=1.-edge*.24;
    rgb+=vec3(.98,.79,.53)*(.045*edge+.08*ledge)*ao*(.3+direct);
  }
  // The shield has a hard edge, the cores and furnace windows only light
  // their own surface. Preserve contrast even against a bright stone wall.
  if(id>=${S.Cascade}){
  switch (id) {
  case ${S.Cascade}: {
    // Narrow streams part over the weir, meet the pool with a foamy heel.
    float x=t.x+.011*sin(19.*t.y-6.*uTime+vLocal.x*8.);
    float run=t.y*(1.72-.72*t.y)-uTime*1.25;
    float thread=sin(x*109.+sin(34.*x+run*7.))*.19+sin(x*35.+run*5.)*.18;
    float lightRun=sin(run*36.+sin(x*48.)*3.);
    float froth=smoothstep(.72,1.02,t.y+.07*thread+.063*lightRun)+.38*(1.-smoothstep(.0,.22,t.y));
    rgb=mix(vec3(.016,.14,.217),vec3(.32,.68,.76),.44+thread+.17*lightRun);
    rgb+=vec3(.73,.88,.92)*(froth+.38*smoothstep(.34,.51,thread+.18*lightRun));
    rgb*=.73+.27*visibility;
    break;
  }
  case ${S.Pool}: {
    vec2 p=t-vec2(.5,.07);
    float rings=sin(42.*length(p)-uTime*5.2);
    float eddy=sin(vLocal.x*4.+vLocal.z*6.+1.3*uTime);
    float waves=sin(vLocal.x*6.+vLocal.z*37.+1.86*uTime+eddy*2.7)*cos(vLocal.z*9.-vLocal.x*8.+1.03*uTime);
    float crest=smoothstep(.79,1.18,waves+.26*rings+.51*(paint.g-.43));
    float shore=smoothstep(.0,.11,min(min(t.x,1.-t.x),min(t.y,1.-t.y)));
    rgb=vColor*vec3(.05,.32,.38)*(.68+.12*rings+.18*waves+.24*paint.g)*(.65+.35*shore);
    rgb+=(.067*(1.-shore)+.77*crest)*vec3(.83,.94,1.)*vColor.b;
    rgb*=.52+.48*visibility;
    break;
  }
  case ${S.AqueductFall}: {
    // Existing three fitted spillways, each with its own local flow.
    float bottom=vLocal.y-.855*(1.-t.y);
    float tier=1.+step(.76,bottom)+step(1.63,bottom);
    float speed=1.09+.085*tier;
    float phase=tier*.47;
    float x=t.x+.014*sin(17.*t.y-5.3*uTime+phase*2.7);
    float run=t.y*(1.64-.64*t.y)-speed*uTime+phase;
    float thread=sin(x*79.+sin(29.*x+run*6.4))*.17+sin(x*31.+run*4.8)*.16;
    float streak=sin(run*29.+sin(x*43.+phase)*2.1);
    float heel=smoothstep(.70,1.02,t.y+.085*thread+.045*streak);
    float crest=.32*(1.-smoothstep(.0,.18,t.y));
    rgb=mix(vec3(.016,.14,.217),vec3(.32,.68,.76),.44+thread+.13*streak);
    rgb+=vec3(.73,.88,.92)*(heel+crest+.28*smoothstep(.31,.53,thread+.16*streak));
    rgb*=.73+.27*visibility;
    break;
  }
  case ${S.AqueductBasin}: {
    // Receiving pool rear edge is the actual lower spillway lip.
    float tier=1.+step(.76,vLocal.y)+step(1.63,vLocal.y);
    float depth=mix(.78,.394,step(1.5,tier));
    float phase=tier*.47;
    float side=(t.x-.5)*1.25;
    vec2 p=vec2(side,t.y*depth);
    float radius=length(vec2(p.x*.62,p.y));
    float rings=sin(42.*radius-uTime*(5.1+.22*tier)+phase*3.1);
    float lace=.5+.5*sin(p.x*37.+sin(24.*p.y-uTime*3.4+phase)*1.9);
    float heel=exp(-19.*p.y)*(.24+.58*lace);
    float waves=sin(vLocal.x*6.+vLocal.z*33.+1.72*uTime+phase)*cos(vLocal.z*9.-vLocal.x*8.+1.03*uTime);
    float shore=smoothstep(.0,.11,min(min(t.x,1.-t.x),min(t.y,1.-t.y)));
    float sheen=smoothstep(.78,1.13,waves+.27*rings+.4*(paint.g-.43));
    rgb=vColor*vec3(.05,.32,.38)*(.70+.12*rings+.15*waves+.24*paint.g)*(.65+.35*shore);
    rgb+=vec3(.83,.94,1.)*vColor.b*(.61*sheen+.61*heel+.04*(1.-shore));
    rgb*=.52+.48*visibility;
    break;
  }
  case ${S.Arcade}: {
    vec2 p=vec2(fract(t.x*3.)-.5,t.y);
    float d=length(vec2(p.x,max(0.,.388-p.y)*1.21));
    float lintel=1.-smoothstep(.31,.36,d);
    float opening=(1.-smoothstep(.229,.261,d))*(1.-smoothstep(.824,.865,p.y));
    float lamp=smoothstep(.28,.99,p.y)*(.63+.18*sin(uTime*1.37+floor(t.x*3.)*2.5+vLocal.x*.6));
    float lead=smoothstep(.014,.032,abs(p.x))*smoothstep(.007,.027,abs(p.y-.588));
    vec3 pane=vec3(.021,.012,.008)+vec3(.98,.418,.081)*lamp*(.31+.69*lead);
    float sill=1.-smoothstep(.014,.056,abs(p.y-.873));
    rgb=mix(rgb*(1.+.38*lintel+.39*sill),pane,opening);
    break;
  }
  case ${S.Compass}: case ${S.Target}: {
    vec2 p=t*2.-1.;
    float r=length(p);
    float mark=step(.448,fract(r*2.81));
    if(id==${S.Compass}){
      vec2 q=abs(p);
      float point=min(q.x,q.y)*4.2+max(q.x,q.y);
      float rose=min(point,abs(q.x-q.y)*4.5+q.x+q.y);
      mark=max(1.-smoothstep(.82,.92,rose),smoothstep(.72,.76,r)*(1.-smoothstep(.84,.9,r)));
    }
    rgb=mix(base*.87,mix(base,vec3(.88,.514,.159),.66),max(mark,1.-smoothstep(.13,.21,r)))*light*ao;
    break;
  }
  case ${S.Chevron}: {
    float stripe=smoothstep(.42,.52,fract((t.x+t.y*.18)*6.));
    rgb=mix(vec3(.034,.026,.014),vec3(.84,.443,.046),stripe)*light*ao*(.78+.22*paint.g);
    break;
  }
  case ${S.Meadow}: {
    rgb*=1.+.107*sin(vLocal.x*9.+vLocal.z*4.-uTime*1.9);
    break;
  }
  case ${S.Tier}: case ${S.Cycler}: {
    // Inlay, window courses and reflected light share the tapered shell.
    // No four additional cylinders per tier for trim and emitters.
    bool core=id==${S.Tier};
    float band=abs(t.y-.56);
    float line=1.-smoothstep(.084,.122,band);
    float trim=1.-smoothstep(.01,.048,min(abs(t.y-.19),abs(t.y-.88)));
    float wave=.5+.5*cos(t.x*25.133+vLocal.y*4.1-uTime*2.7);
    float bars=smoothstep(.12,.22,abs(fract(t.x*72.)-.5));
    vec3 hue=core?vec3(.298,.037,.923):vec3(.98,.437,.108);
    vec3 shell=mix(base*vec3(.113,.087,.134),base*vec3(.937,.503,.21),trim);
    rgb=shell*light*ao+vec3(.051)*reflection;
    rgb+=hue*((.166+.89*bars)*line+.28*(1.-smoothstep(.0,.28,band)))*(.61+wave*.74);
    rgb+=line*wave*wave*bars*vec3(.24,.193,.36);
    break;
  }
  case ${S.Turbine}: {
    vec2 p=t*2.-1.;
    float r=length(p);
    float angle=atan(p.y,p.x)-uTime*.621;
    float spoke=1.-smoothstep(.117,.284,abs(sin(angle*5.)));
    float rim=1.-smoothstep(.066,.095,abs(r-.762));
    float cog=smoothstep(.76,.80,r)*smoothstep(.023,.16,cos(angle*16.));
    float brass=max(max(cog,rim),max(spoke,1.-smoothstep(.17,.254,r)));
    rgb=mix(base*.11,base*vec3(1.,.633,.293),brass)*light*ao;
    rgb+=vec3(.132,.043,.005)*(1.-brass);
    break;
  }
  case ${S.Guard}: {
    vec2 q=vec2(abs(t.x-.5),t.y);
    float brow=1.-smoothstep(.037,.069,abs(q.y+q.x*.64-.459));
    float beak=1.-smoothstep(.0,.038,abs(q.y+q.x*2.11-.837));
    float feather=smoothstep(.43,.58,sin(42.*(q.y-q.x*.54)))*smoothstep(.417,.478,q.y);
    float ink=max(max(brow,beak),feather*.48);
    rgb=mix(base*.17,vec3(.891,.431,.105),ink)*light*ao;
    rgb+=vec3(.687,.349,.052)*(1.-smoothstep(.018,.049,length(q-vec2(.151,.444))));
    break;
  }
  case ${S.Register}: {
    float x=fract(t.x*5.);
    float bar=smoothstep(.1,.157,x)*(1.-smoothstep(.844,.89,x));
    float h=.34+.22*cos(floor(t.x*5.)*7.);
    rgb=mix(base*.086,vColor*1.35,bar*smoothstep(h,h+.066,t.y));
    break;
  }
  case ${S.Weave}: {
    float billow=.5+.5*sin(vLocal.z*12.-uTime*2.+vLocal.x*1.7);
    rgb*=.84+.28*billow;
    break;
  }
  case ${S.CapsuleGlass}: {
    vec2 grid=abs(fract(t*vec2(7.,2.))-.5);
    float pane=smoothstep(.083,.163,min(grid.x,grid.y*3.));
    float glint=1.-smoothstep(.021,.119,abs(fract(t.x*2.+t.y*.239-uTime*.073)-.5));
    vec3 glass=vec3(.011,.068,.096)+vec3(.056,.184,.198)*(1.-t.y)+vec3(.143,.147,.152)*glint;
    rgb=mix(base*.127,glass,pane);
    break;
  }
  case ${S.Checker}: {
    vec2 q=floor(t*vec2(6.,2.));
    rgb*=mix(vec3(.077),vec3(1.158,.851,.279),mod(q.x+q.y,2.));
    break;
  }
  case ${S.Stencil}: {
    // Repeated cast-in yard mark. No random or simulated section state.
    vec2 q=abs((t-vec2(.285,.5))*vec2(2.,1.));
    float zero=max(q.x,q.y);
    float ink=smoothstep(.166,.226,zero)*(1.-smoothstep(.308,.365,zero));
    float seven=1.-smoothstep(.041,.085,abs(t.x+.19*t.y-.838));
    seven=max(seven,1.-smoothstep(.051,.092,abs(t.y-.224)));
    ink=max(ink,seven*step(.541,t.x)*step(t.x,.87)*step(.162,t.y)*step(t.y,.84));
    rgb*=mix(vec3(.21,.202,.18),vec3(1.36,1.116,.762),ink);

    break;
  }
  }
  }else if (id==16) {
    vec2 uv = (t-.5)*vec2(6.283185,3.141593);
    float day = sin(uv.x*2.+uTime*.59);
    float field = sin(uv.y*5.+day*1.35+uTime*.36)*cos(uv.x*3.-uv.y*3.-uTime*.441);
    float arc = 1.-smoothstep(.021,.119,abs(field));
    #ifdef HEARTH_LIGHT
      float rim = smoothstep(.18,.50,abs(t.y-.5));
    #else
      float rim = 1.-abs(dot(N,V));
      rim *= rim;
    #endif
    float cloud = .5+.5*cos(uv.x+uv.y*2.7-uTime*.46);
    rgb = mix(vec3(.032,.014,.135),vec3(.137,.196,.873),cloud);
    rgb += vec3(.535,.675,1.)*arc + vec3(.621,.66,1.11)*rim;
  } else if (id==19) {
    // Civic glazing: tint the same metal atlas cell with a broad cool-sky
    // reflection and a fine dark mullion. Opaque, no cubemap, texture fetch,
    // translucent ordering or extra draw; the real sun/contact shadow stays.
    #ifdef HEARTH_LIGHT
      float rim = .42+.44*max(0.,up);
    #else
      float edge = clamp(1.-abs(dot(N,V)),0.,1.);
      float rim = .20+.80*edge*edge;
    #endif
    float horizon = smoothstep(.10,.92,1.-t.y);
    float mullion = smoothstep(.010,.037,min(fract(t.x*3.),1.-fract(t.x*3.)));
    vec3 pane = mix(vec3(.039,.075,.106),vec3(.245,.351,.410),.19+.57*horizon+.21*rim);
    pane *= mix(.66,1.,mullion)*(1.+.14*(paint.g-.5));
    rgb = mix(base*light,pane,.79)*ao*vFinish.y;
    rgb += vec3(.142,.179,.192)*rim*direct*.34;
  } else if (id==6) {
    float curtain=.5+.5*sin(uTime*1.58+t.y*5.7+t.x*7.3);
    rgb = paint*(1.03+.34*curtain)+vec3(.084,.014,.136)*curtain+vec3(.011,.031,.057);
  } else if (id==7) {
    // Bright rolled highlights sit inside the emitter rather than bleeding
    // over the housing or drawing a separate additive sprite.
    float core = smoothstep(.51,1.,paint.b);
    rgb = base*(1.23+.131*sin(uTime*2.25+vLocal.y*2.55))+vec3(.184,.225,.274)*core*vColor.b;
  } else if (id==12) {
    rgb = base*(.841+.242*uPulse);
  } else if (id==11) {
    rgb += base*.145;
  }
  return rgb;
}
void main() {
  int id=int(vFinish.x);
  float pigment;
  vec3 rgb=shadeFacade(id,vSheet.zw,pigment);
  // One common exit. Inlining the damage and display conversion in
  // both branches needlessly doubles their instruction footprint.
  displaySurface(id,rgb,pigment);
}
`;

/** The first opening can race the image decoder. Keep the readable courses,
 * panes and glow even there, or permanently if the offline image is missing.
 * This 16 KiB palette is disposed as soon as the painted one is available. */
function palette(): THREE.DataTexture {
  const colours = [
    0xb77b5c, 0xdac7a4, 0x8f684a, 0xbbae98,
    0x857968, 0xb1afb1, 0x286f99, 0xe9f3ff,
    0xc0bebb, 0xa59f93, 0xb0a492, 0x669365,
    0xffac53, 0x71757b, 0xb89558, 0x45474c,
  ];
  const texels = new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++) {
    const id=(x>>4)+(y>>4)*4;
    const rgb=colours[id]!,u=x%16,v=y%16;
    let k=.98+.044*Math.sin(x*7+y*11);
    if(id===12)k=(u%4===1||v%4===1 ? .27 : 1)*(.27+.062*v);
    else if(id===3||id===4||id===9)k*=v%4===0||(u+2*(v>>2))%7===0?.77:1;
    else if(id===2||id===13||id===0||id===14)k*=u%3===1?.72:1;
    else if(id===7)k*=1-.024*Math.abs(7-v);
    else if(id===6)k*=v%4===1||u%4===1?1.3:.73;
    const i=4*(x+64*y);
    texels[i]=Math.min(255,(rgb>>16)*k);
    texels[i+1]=Math.min(255,((rgb>>8)&255)*k);
    texels[i+2]=Math.min(255,(rgb&255)*k);
    texels[i+3]=255;
  }
  const texture = new THREE.DataTexture(texels,64,64);
  texture.flipY = true;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createEraBuildingMaterial(
  source: THREE.ShaderMaterial,
  baseUrl: string,
  onLoaded?: (texture: THREE.Texture) => void,
): THREE.ShaderMaterial {
  const material = createAge1BuildingMaterial(!source.defines.HEARTH_UNGRADED, !!source.defines.HEARTH_LIGHT);
  material.name = "Era masonry";
  material.defines.MASONRY_PAINT=1;
  // Open-bottom roofs cast their silhouette from the sun-facing side.
  material.shadowSide = THREE.FrontSide;
  material.vertexShader=material.vertexShader.replace("// MASONRY_MOTION",mechanicalMotion + BUILDING_SETTLE);
  material.fragmentShader = masonryFragment;
  const uniforms = material.uniforms;
  for (const key of ["uTime","uPulse","uSunDir","uFlags","uHasFlags"]) uniforms[key] = source.uniforms[key]!;
  let sheet: THREE.Texture = palette();
  uniforms.uAtlas!.value=sheet;
  let disposed=false;
  material.addEventListener("dispose",()=>{ disposed=true; sheet.dispose(); });
  if (typeof document !== "undefined") {
    new THREE.TextureLoader().load(baseUrl+"assets/eras/masonry.webp",texture=>{
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = source.defines.HEARTH_LIGHT ? 1 : 2;
      texture.needsUpdate = true;
      sheet.dispose();
      sheet=texture;
      uniforms.uAtlas!.value=sheet;
      onLoaded?.(sheet);
    }, undefined, () => { /* retain the swatches */ });
  }
  return material;
}

/** A lazy gate-only shader reusing the exact masonry atlas and uniforms. */
export function createGateMaterial(masonry:THREE.ShaderMaterial):THREE.ShaderMaterial {
 const m=masonry.clone();m.uniforms=masonry.uniforms;m.name="Era masonry gates";m.defines.GATE_MOTION=1;
 m.vertexShader=m.vertexShader.replace("attribute vec2 finish;", "attribute vec2 finish;\n"+GATE_DECL).replace("vec4 local = vec4(position, 1.);","vec4 local = vec4(position, 1.);\n"+GATE_MOTION);
 return m;
}
