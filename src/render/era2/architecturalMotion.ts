import {GATE_DECL,GATE_MOTION} from "../gatePresentation";
import { FrontSide, MeshDepthMaterial, type ShaderMaterial } from "three";
import { BUILDING_SETTLE } from "../buildingWear";
import { Motion, S } from "./masonry";

/** The pivot for revolving ornaments is the building's central axis.
 * All timing comes from the same clock as the flags, including replay. */
export const mechanicalMotion = /* glsl */ `
  if(tile>=64.){
    float motion=floor(tile/32.);
    tile-=motion*32.;
    if(motion==${Motion.Hover}.) {
      local.y+=.057*sin(uTime*1.58);
    }else if(motion==${Motion.Breeze}.) {
      float sway=.039*sin(uTime*2.2+position.x*.75)+.018*sin(uTime*3.67-position.z);
      local.x+=sway;
      local.y+=.38*sway;
    }else if(motion==${Motion.Capsule}.) {
      float k=fract(uTime*.098+step(1.,position.y)*.5);
      float exposed=smoothstep(.0,.06,k)*(1.-smoothstep(.88,1.,k));
      local.y-=step(1.,position.y)*2.;
      local.xyz*=exposed;
      local.y+=2.04+5.21*k;
    }else{
      float angle=uTime*(motion==${Motion.Orbit}.?.276:motion==${Motion.Reverse}.?-.197:.75);
      float c=cos(angle),s=sin(angle);
      mat2 orbit=mat2(c,s,-s,c);
      local.xz=orbit*local.xz;
      N.xz=orbit*N.xz;
    }
  }
  if(tile==${S.Weave}.){
    float reach=smoothstep(.15,.55,position.y);
    local.x+=reach*(.041*sin(uTime*2.19-position.z*3.1-position.x*1.6)+.02*sin(3.2*uTime+position.z*7.));
  }else if(tile==${S.Nucleus}.){
    vec3 hub=vec3(0.,3.48,0.);
    local.xyz=hub+(local.xyz-hub)*(1.+.037*sin(uTime*1.58));
  }
`;

const depths=new WeakMap<ShaderMaterial,Map<boolean,MeshDepthMaterial>>();

/** Two shared depth programs: static shell and authored moving ornaments.
 * Both match the health-driven colour silhouette exactly. No extra draws. */
export function eraDepth(masonry:ShaderMaterial,moving=true):MeshDepthMaterial {
  let variants=depths.get(masonry);
  if(!variants){variants=new Map();depths.set(masonry,variants);}
  const found=variants.get(moving);if(found)return found;
  const gate=!!masonry.defines.GATE_MOTION;
  const depth=new MeshDepthMaterial({side:FrontSide,colorWrite:false});
  depth.onBeforeCompile=shader=>{
    shader.uniforms.uTime=masonry.uniforms.uTime!;
    shader.vertexShader="uniform float uTime; attribute vec2 finish; attribute vec4 instanceTeamColor;\n"+(gate?GATE_DECL:"")+shader.vertexShader
      .replace("#include <begin_vertex>",`
        #include <begin_vertex>
        float tile=finish.x;
        vec3 N=normal;
        vec4 local=vec4(position,1.);
        ${gate?GATE_MOTION:""}
        ${moving?mechanicalMotion:""}
        ${BUILDING_SETTLE}
        transformed=local.xyz;
      `);
  };
  depth.customProgramCacheKey=()=>gate?(moving?"era-gate-motion-v1":"era-gate-static-v1"):moving?"era-settle-motion-v1":"era-settle-static-v1";
  variants.set(moving,depth);
  masonry.addEventListener("dispose",()=>{
    variants.delete(moving);
    if(!variants.size)depths.delete(masonry);
    depth.dispose();
  });
  return depth;
}
