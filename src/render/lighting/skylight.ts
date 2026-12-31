import * as THREE from "three";
import { hash2,fade,lerp } from "../terrain/noise";

/** A small seamless sky field in world coordinates. Fold the streaks of
 * high cloud into the field once, leaving one filtered tap per frame pixel. */
export function skyTile():THREE.DataTexture {
  const size=128;
  const bytes=new Uint8Array(size*size);
  function clouds(x:number,y:number,n:number){
    const ix=Math.floor(x*n),iy=Math.floor(y*n),u=fade(x*n-ix),v=fade(y*n-iy);
    const key=(a:number,b:number)=>hash2(a%n,b%n,173+n);
    return lerp(lerp(key(ix,iy),key(ix+1,iy),u),lerp(key(ix,iy+1),key(ix+1,iy+1),u),v);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const value=clouds(u,v,4)*.60+clouds(u,v,8)*.26+clouds(u,v,16)*.10+clouds(u,v,32)*.04;
    // Integer frequencies in both axes preserve the wrap. Cross winds
    // soften the long, flat shelves of the first octave.
    const high=clouds(v,u,11)*.7+clouds(v,u,23)*.3;
    bytes[y*size+x]=Math.round(255*Math.max(0,Math.min(1,value+.246*(high-.5))));
  }
  const texture=new THREE.DataTexture(bytes,size,size,THREE.RedFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export type LightPreset="noon"|"amber"|"blue";

export const skyFragment=/* glsl */ `
uniform vec2 uTexel;
varying vec2 vOvercast;
varying float vSpan;
uniform sampler2D uClouds;

uniform float uSky;
uniform float uLens;
float lightness(vec3 rgb){return dot(rgb,vec3(.24,.62,.14));}
vec3 antialias(vec3 v){
  // Four diagonal samples. Bias the filter along the edge, grading
  // dark steps by relative contrast so thin shafts survive in shade.
  vec2 d=.667*uTexel;
  vec3 a=texture2D(tDiffuse,vUv-d).rgb;
  vec3 b=texture2D(tDiffuse,vUv+d).rgb;
  vec3 c=texture2D(tDiffuse,vUv+vec2(-d.x,d.y)).rgb;
  vec3 e=texture2D(tDiffuse,vUv+vec2(d.x,-d.y)).rgb;

  float l=lightness(v), l1=lightness(a),l2=lightness(b),l3=lightness(c),l4=lightness(e);
  float nearL=min(min(l1,l2),min(l3,l4)),farL=max(max(l1,l2),max(l3,l4));
  float contrast=max(farL,l)-min(nearL,l);
  float slopeA=abs(l1-l2),slopeB=abs(l3-l4);
  float along=.5+.38*(slopeB-slopeA)/(.02+max(slopeA,slopeB));
  vec3 mean=.5*mix(c+e,a+b,along);
  float edge=smoothstep(.057,.32,contrast/(.20+farL));
  float line=smoothstep(.056,.31,abs(l-lightness(mean))/(.067+l+lightness(mean)));
  float weight=(.161+.364*line)*edge;
  return max(v+(mean-v)*weight,vec3(0.));
}
vec3 cloudLight(vec3 rgb){
  float cloud=texture2D(uClouds,vOvercast).r;
  float veil=smoothstep(.389,.752,cloud);
  float light=lightness(rgb);
  // Keep the fire and golden highlights luminous even in passing shade.
  float flame=smoothstep(.35,.76,rgb.r-rgb.b)*smoothstep(.41,.84,rgb.r);
  vec3 sky=mix(vec3(1.182,1.098,.972),vec3(.71,.768,.876),veil);
  vec3 color=rgb*mix(vec3(1.),sky,1.-flame);
  // Atmospheric depth depends on visible ground span. Keep it subtle
  // when the view is tight and keep hidden terrain fully occluded.
  float air=smoothstep(.25,1.08,vUv.y)*vSpan;
  vec3 haze=mix(vec3(.402,.327,.241),vec3(.235,.255,.305),veil);
  color=mix(color,haze,air*.143*smoothstep(.006,.063,light));
  // These two moods are only used by the player's still camera.
  if(uSky==0.)return color;
  float warmth=smoothstep(.018,.26,light);
  vec3 amber=color*mix(vec3(.86,.74,.77),vec3(1.18,.92,.72),warmth);
  vec3 dusk=rgb*mix(vec3(.27,.40,.65),vec3(.45,.63,.94),warmth)+vec3(.002,.003,.009);
  dusk=mix(dusk,rgb*vec3(1.18,.89,.76),flame);
  color=mix(color,amber,max(uSky,0.));
  color=mix(color,dusk,max(-uSky,0.));
  return color;
}
`;
