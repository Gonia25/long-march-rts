import * as THREE from "three";

/** A narrow dyed band with a brass lip and four small points. All sizes,
 * including large buildings, share the same single-pass instanced material. */
export function selectionBand(){
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec3 vTint;
      varying vec2 vGround;
      varying float vRadius;
      void main(){
        vGround=position.xz;
        vRadius=length(instanceMatrix[0].xyz);
        vTint=pow(instanceColor,vec3(2.2));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 vTint;
      varying vec2 vGround;
      varying float vRadius;
      void main(){
        float r=length(vGround);
        float edge=max(.001,.57*fwidth(r));
        float w=clamp(.035/vRadius, .009, .045);
        float edgeScale=max(w,edge*.76);
        float offset=r-.50;
        float inner=abs(offset);
        float band=1.-smoothstep(edgeScale,edgeScale+edge,inner);
        float tick=abs(offset-.049)+min(abs(vGround.x),abs(vGround.y));
        float brass=1.-smoothstep(.030,.030+edge,tick);
        float rim=1.-smoothstep(w*.27,w*.27+edge,abs(offset-w*1.35));
        float border=1.-smoothstep(edgeScale*1.9,edgeScale*1.9+edge,inner);
        vec3 dye=vTint*vec3(.69,.75,.9)+vec3(.032,.026,.014);
        vec3 c=mix(vec3(.028,.014,.006),dye,band);
        c=mix(c,vec3(1.,.72,.24),max(brass,.72*rim));
        gl_FragColor=vec4(c,max(max(.79*border,band),max(brass,rim))*.96);
        #include <colorspace_fragment>
      }
    `,
  });
}
