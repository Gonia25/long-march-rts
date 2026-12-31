/**
 * Procedural Age 1 trees, rocks, ferns, grass, and reeds.
 * Original geometry; bark/rock albedo maps are CC0 (see docs/ASSETS_LICENSE.md).
 */

import * as THREE from "three";
import { hash2 } from "./noise";
import { environmentFog } from "./environmentFog";
import type { ScatterInstance } from "./types";

export type EnvLod = "close" | "combat" | "strategic";

export interface FoliageKit {
  close: THREE.BufferGeometry;
  combat: THREE.BufferGeometry;
  strategic: THREE.BufferGeometry;
}

function paint(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = geometry.index !== null ? geometry.toNonIndexed() : geometry;
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (geo.getAttribute("normal") === undefined) geo.computeVertexNormals();
  if (geo.getAttribute("uv") === undefined) {
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return geo;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertexCount = 0;
  for (const geo of parts) vertexCount += geo.getAttribute("position").count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  let offset = 0;
  for (const geo of parts) {
    const pos = geo.getAttribute("position");
    const nrm = geo.getAttribute("normal");
    const col = geo.getAttribute("color");
    const uv = geo.getAttribute("uv");
    for (let i = 0; i < pos.count; i++) {
      const v = offset + i;
      positions[v * 3] = pos.getX(i);
      positions[v * 3 + 1] = pos.getY(i);
      positions[v * 3 + 2] = pos.getZ(i);
      normals[v * 3] = nrm.getX(i);
      normals[v * 3 + 1] = nrm.getY(i);
      normals[v * 3 + 2] = nrm.getZ(i);
      colors[v * 3] = col.getX(i);
      colors[v * 3 + 1] = col.getY(i);
      colors[v * 3 + 2] = col.getZ(i);
      uvs[v * 2] = uv.getX(i);
      uvs[v * 2 + 1] = uv.getY(i);
    }
    offset += pos.count;
    geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
}

function cone(r: number, h: number, x: number, y: number, z: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
}

function sphere(r: number, x: number, y: number, z: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2));
  g.translate(x, y, z);
  return g;
}

function billboard(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return paint(g, color);
}

export function buildLeafyTreeKit(): FoliageKit {
  const close = merge([
    paint(cyl(0.07, 0.14, 1.15, 0, 0.57, 0, 7), 0x6a4528),
    paint(sphere(0.58, 0.02, 1.42, 0.02, 8), 0x4f9a38),
    paint(sphere(0.46, 0.34, 1.52, 0.12, 7), 0x6cb84a),
    paint(sphere(0.42, -0.32, 1.46, -0.14, 7), 0x3f8a32),
    paint(sphere(0.36, 0.08, 1.78, -0.1, 6), 0x86c85a),
    paint(sphere(0.28, -0.12, 1.68, 0.22, 6), 0x4d8c36),
    paint(sphere(0.22, 0.22, 1.88, 0.04, 5), 0x7cbc52),
  ]);
  const combat = merge([
    paint(cyl(0.08, 0.14, 1.05, 0, 0.52, 0, 5), 0x6a4528),
    paint(sphere(0.68, 0, 1.48, 0, 6), 0x3f7a30),
    paint(sphere(0.4, 0.28, 1.62, 0.1, 5), 0x5a9a3c),
    paint(sphere(0.32, -0.22, 1.7, -0.08, 5), 0x6eae48),
  ]);
  return { close, combat, strategic: billboard(1.7, 2.5, 0x3f7a30) };
}

export function buildPineTreeKit(): FoliageKit {
  const close = merge([
    paint(cyl(0.06, 0.12, 0.95, 0, 0.47, 0, 6), 0x5a3a24),
    paint(cone(0.7, 0.95, 0, 1.15, 0, 8), 0x244e2c),
    paint(cone(0.54, 0.85, 0, 1.62, 0, 7), 0x2f6234),
    paint(cone(0.38, 0.75, 0, 2.08, 0, 7), 0x3a7340),
    paint(cone(0.22, 0.55, 0, 2.48, 0, 6), 0x45804a),
  ]);
  const combat = merge([
    paint(cyl(0.07, 0.12, 0.85, 0, 0.42, 0, 5), 0x5a3a24),
    paint(cone(0.64, 1.45, 0, 1.4, 0, 6), 0x244e2c),
    paint(cone(0.38, 0.85, 0, 2.05, 0, 5), 0x3a7340),
  ]);
  return { close, combat, strategic: billboard(1.35, 2.7, 0x244e2c) };
}

/** A fluted root collar and a bright axe cut stay readable from every
 * angle. The strategic mesh keeps the top, even when viewed edge-on. */
export function buildStumpKit(): FoliageKit {
  const stump = (n: number, close: boolean, far: boolean): THREE.BufferGeometry => {
    const trunk = new THREE.CylinderGeometry(.195,.256,.35,n,far ? 1 : 2,true);
    const parts = [paint(trunk.translate(0,.141,0),0x92633e)];
    const cut = (r: number, inside: number, tone: number) => {
      const face = inside ? new THREE.RingGeometry(inside,r,n) : new THREE.CircleGeometry(r,n);
      parts.push(paint(face.rotateX(-Math.PI/2).rotateY(-Math.PI/2).translate(0,.316,0),tone));
    };
    if (!far) cut(.195,.163,0x714527);
    if (close) {
      cut(.163,.112,0xffcf87);
      cut(.112,.088,0xb8773f);
    }
    cut(close ? .088 : far ? .195 : .163,0,0xf4b969);
    for (const part of parts) {
      const pos = part.getAttribute("position"), colors = part.getAttribute("color");
      for (let i=0;i<pos.count;i++) {
        const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
        const rib = Math.cos(5*Math.atan2(x,z));
        const flare = y < 0 ? 1.24+.46*rib : 1;
        const height = y>.3 ? y+.093*x+.015*Math.sin(x*27+z*13) : y;
        pos.setXYZ(i,x*flare,height,z*flare);
        if (part === parts[0]) {
          const shade = .47+1.6*y + rib*.19;
          colors.setXYZ(i,colors.getX(i)*shade,colors.getY(i)*shade,colors.getZ(i)*shade);
        }
      }
      part.computeVertexNormals();
    }
    if (close) {
      for (let i=0;i<6;i++) {
        const a=i*2.4, r=.37+.092*Math.cos(i*1.67);
        const chip=new THREE.ConeGeometry(.049,.147+.074*Math.sin(i),3,1,true);
        chip.rotateX(Math.PI/2).rotateY(a*1.76).scale(1,.39,1);
        parts.push(paint(chip.translate(r*Math.sin(a),.023,r*Math.cos(a)),i%2 ? 0xf5c181 : 0xbd8959));
      }
    }
    return merge(parts);
  };
  return {close:stump(10,true,false), combat:stump(7,false,false), strategic:stump(5,false,true)};
}

/** Weathered outcrops cut into asymmetrical rings. Each ring shares one
 * silhouette across its faces, even where the stone splits into a ledge.
 * The open base is buried. The ridge and two smaller stones together stay
 * within the original 64 triangle budget for a close placement. */
function stone(sides: number, seed: number, rx: number, rz: number, height: number, ledge: boolean): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const root: THREE.Vector3[] = [], shoulder: THREE.Vector3[] = [], ridge: THREE.Vector3[] = [];
  const cap = new THREE.Vector3(-.23*rx, height, .14*rz);
  for (let i = 0; i < sides; ++i) {
    const t = (i + .38*hash2(i,seed,43)) * 2*Math.PI/sides;
    const radius = .76 + .37*hash2(seed,i,75);
    const x = Math.cos(t)*rx*radius, z = Math.sin(t)*rz*radius;
    // Broad weathered shoulders tip towards one end of each slab.
    // Continue that plane through the bevel at the nearest zoom.
    const slope = -.115*x/rx + .058*z/rz;
    const y = height*(.40 + slope + .24*hash2(i,seed,5));
    root.push(new THREE.Vector3(x*1.31, -.16, z*1.34));
    shoulder.push(new THREE.Vector3(x*.87, y, z*.87));
    if (ledge) {
      const inset = .48 + .26*hash2(i,seed,3);
      ridge.push(new THREE.Vector3(x*inset-.054, height*(.81+slope*.63+.11*hash2(i,seed,55)), z*inset+.024));
    }
  }
  const rings = ledge ? [root, shoulder, ridge] : [root, shoulder];
  const top = rings[rings.length - 1]!;
  for (let i = 0; i < sides; ++i) {
    const j = (i+1)%sides;
    for (let r = 1; r < rings.length; ++r) {
      const lower = rings[r-1]!, upper = rings[r]!;
      points.push(lower[i]!,upper[i]!,lower[j]!, upper[i]!,upper[j]!,lower[j]!);
    }
    points.push(top[i]!, cap, top[j]!);
  }
  const g = new THREE.BufferGeometry().setFromPoints(points);
  g.computeVertexNormals();
  const normals = g.getAttribute("normal");
  const tilt = new THREE.Vector3(), n = new THREE.Vector3();
  const colors = new THREE.BufferAttribute(new Float32Array(points.length*3),3);
  const uv = new THREE.BufferAttribute(new Float32Array(points.length*2),2);
  for (let i = 0; i < points.length; ++i) {
    const {x,y,z} = points[i]!;
    // Soften the weather side but retain sharp cleavage across the rim.
    tilt.set(x/rx, Math.max(.025,y/height-.19), z/rz).normalize();
    n.fromBufferAttribute(normals,i);
    // Project each face on its dominant plane before blending the normals.
    // A single inclined projection stretched side grain into long stripes.
    const topFace = Math.abs(n.y) > Math.max(Math.abs(n.x),Math.abs(n.z));
    const u = !topFace && Math.abs(n.x)>Math.abs(n.z) ? z : x;
    const v = topFace ? z : y;
    uv.setXY(i, u*.35 + v*.13, v*.38 - u*.125);
    n.lerp(tilt,.6).normalize();
    normals.setXYZ(i,n.x,n.y,n.z);
    const cover = THREE.MathUtils.smoothstep(y, -.04, height*.88);
    colors.setXYZ(i,.26+.91*cover,.23+.90*cover,.19+.91*cover);
  }
  g.setAttribute("uv",uv);
  g.setAttribute("color",colors);
  return g;
}

export function buildRockKit(): FoliageKit {
  const close = merge([
    stone(7,1,.49,.39,.398,true),
    stone(4,3,.236,.17,.21,false).rotateY(.46).translate(.392,0,-.214),
    stone(4,5,.161,.137,.137,false).rotateY(-.32).translate(-.32,0,.293),
  ]);
  const combat = merge([stone(6,1,.51,.39,.398,false)]);
  const strategic = merge([stone(5,1,.52,.40,.398,false)]);
  return { close, combat, strategic };
}

function crossedPlanes(width: number, height: number, color: number): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(width, height);
  a.translate(0, height * 0.5, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  return merge([paint(a, color), paint(b, color)]);
}

export function buildFernKit(): FoliageKit {
  return {
    close: crossedPlanes(0.95, 0.72, 0x3d7a38),
    combat: crossedPlanes(0.88, 0.66, 0x3d7a38),
    strategic: crossedPlanes(0.8, 0.58, 0x3d7a38),
  };
}

export function buildGrassKit(): FoliageKit {
  return {
    close: crossedPlanes(0.72, 0.52, 0x5a8a3a),
    combat: crossedPlanes(0.66, 0.48, 0x5a8a3a),
    strategic: crossedPlanes(0.58, 0.42, 0x5a8a3a),
  };
}

export function buildReedKit(): FoliageKit {
  const close = merge([
    paint(cyl(0.015, 0.02, 0.85, -0.06, 0.42, 0.02, 4), 0x6a7a38),
    paint(cyl(0.015, 0.02, 0.95, 0.05, 0.47, -0.03, 4), 0x5d7034),
    paint(cyl(0.012, 0.018, 0.7, 0.0, 0.35, 0.07, 4), 0x738444),
    paint(cone(0.04, 0.16, -0.06, 0.9, 0.02, 4), 0x8a7040),
    paint(cone(0.04, 0.16, 0.05, 1.0, -0.03, 4), 0x8a7040),
  ]);
  return { close, combat: close.clone(), strategic: crossedPlanes(0.25, 0.9, 0x6a7a38) };
}

export function createFoliageMaterial(options: {
  map?: THREE.Texture;
  wind: number;
  roughness?: number;
  alphaMap?: THREE.Texture;
}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: options.map ?? null,
    alphaMap: options.alphaMap ?? null,
    transparent: options.alphaMap !== undefined,
    alphaTest: options.alphaMap !== undefined ? 0.35 : 0,
    side: THREE.DoubleSide,
  });
  const timeUniform = { value: 0 };
  const windUniform = { value: options.wind };
  material.userData.uTime = timeUniform;
  material.userData.uWind = windUniform;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = environmentFog(shader.fragmentShader);
  };
  // The rock kit is the single opaque, textured scatter batch. Its map
  // also supplies fine veins, rough lichen and the darker damp foot.
  if (options.map && !options.alphaMap && options.wind === 0) {
    // Open at the buried base. Only the exterior can catch or cast light.
    material.side = material.shadowSide = THREE.FrontSide;
    material.customProgramCacheKey = () => "hearth-river-stone";
    material.onBeforeCompile = shader => {
      shader.vertexShader = "varying vec3 vRock;\n" +
        shader.vertexShader.replace("#include <uv_vertex>", `
          #include <uv_vertex>
          float seed = fract(dot(instanceMatrix[3].xz, vec2(.39,.731)));
          vMapUv += vec2(seed,fract(seed*7.81));
          vRock = vec3(position.y,normal.y,seed);
        `);
      shader.fragmentShader = "varying vec3 vRock;\n" +
        environmentFog(shader.fragmentShader).replace("#include <map_fragment>", `
          vec3 bed = texture2D(map,vMapUv,-.18).rgb;
          float vein = texture2D(map,mat2(1.57,1.19,-1.19,1.57)*vMapUv,-.24).g;
          // Darken the foot along a broken waterline. Lichen catches
          // in the coarse grain but leaves the highest chips exposed.
          float dry = smoothstep(.002,.19,vRock.x + .47*(vein-.26));
          float moss = smoothstep(.13,.31, vRock.z*.17 + vein*1.36 - bed.g - vRock.x*.35);
          vec3 rock = clamp((bed-.266)*1.23 + .21 + .81*(vein-.26),.059,.76);
          rock *= mix(vec3(1.09,1.02,.94), vec3(.76,.82,.91),vRock.z);
          rock += vec3(.31,.28,.238)*smoothstep(.307,.427,vein)*smoothstep(.28,.81,vRock.y);
          rock = mix(rock,vec3(.125,.139,.05)*(.48+vein*1.91),moss*.83);
          diffuseColor.rgb *= rock * mix(vec3(.35,.33,.32),vec3(1.),dry);
        `);
    };
  }
  if (options.wind > 0) {
    material.customProgramCacheKey = () => `age1-foliage-wind-${options.wind}`;
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = environmentFog(shader.fragmentShader);
      shader.uniforms.uTime = timeUniform;
      shader.uniforms.uWind = windUniform;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <common>",
        `#include <common>\nuniform float uTime;\nuniform float uWind;`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 instPos = vec3(0.0);
      #endif
      float canopy = smoothstep(0.35, 1.4, transformed.y);
      float sway = sin(uTime * 1.15 + instPos.x * 0.35 + instPos.z * 0.27) * uWind * canopy * max(transformed.y, 0.0);
      transformed.x += sway;
      transformed.z += sway * 0.45;`,
      );
    };
  }
  if(options.wind>=.03 && options.wind<=.06) {
    const windShader = material.onBeforeCompile;
    material.onBeforeCompile=(sh,r)=>{
      windShader.call(material,sh,r);
      sh.vertexShader = "varying vec3 vLeafCoord;\n"+sh.vertexShader.replace("#include <project_vertex>", "vLeafCoord=position+vec3(instPos.x,0.,instPos.z);\n#include <project_vertex>");
      sh.fragmentShader = `
        varying vec3 vLeafCoord;
        float scatterRand(vec2 p) {
           vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
           a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
        }
        float crown(vec2 p){
          vec2 b=floor(p),u=fract(p);u=u*u*(3.-2.*u);
          return mix(mix(scatterRand(b),scatterRand(b+vec2(1.,0.)),u.x),mix(scatterRand(b+vec2(0.,1.)),scatterRand(b+1.),u.x),u.y);
        }
      `+sh.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec2 st = vec2(vLeafCoord.x-vLeafCoord.z, vLeafCoord.y*.91-(vLeafCoord.x+vLeafCoord.z)*.62);
        float lights = crown(st*3.1)*.34 + crown(st*8.)*.35 + crown(st*28.)*.31;
        vec2 cell = st*12.0; vec2 mid=fract(cell)-.5;
        float tip=smoothstep(.15,.43, .47-length(mid*vec2(.81,1.22))) * smoothstep(.47,.92,scatterRand(floor(cell)));
        float leafVal=clamp((lights-.24)*2.1+.30*tip,0.,1.);
        if(diffuseColor.g > diffuseColor.r*.9 && vLeafCoord.y>.35){
          vec3 tone=vec3(.017,.036,.012)+vec3(.181,.259,.095)*pow(leafVal,2.);
          float h = smoothstep(.0,3.8,vLeafCoord.y);
          diffuseColor.rgb=tone*(.60+h*.79)*mix(vec3(.58,.68,.56),vec3(1.13,1.04,.98),smoothstep(.085,.43,diffuseColor.g));
          diffuseColor.rgb+=tip*vec3(.19,.21,.091)*leafVal;
          if(lights < .28)discard;
        } else {diffuseColor.rgb*=.41+lights*.50;}
      `);
    }
  }
  return material;
}

export function setFoliageTime(material: THREE.Material, timeSec: number): void {
  const uniform = material.userData.uTime as { value: number } | undefined;
  if (uniform !== undefined) uniform.value = timeSec;
}

export function fillInstances(
  mesh: THREE.InstancedMesh,
  items: readonly ScatterInstance[],
  dummy: THREE.Object3D,
): void {
  const count = Math.min(items.length, mesh.instanceMatrix.count);
  // The baked trees and plants rotate towards the camera in the shader.
  // Their matrices need just a uniform scale and a translation. Every
  // instance starts at identity and these batches are never reoriented
  // on the CPU. Tint also comes from the root in the vertex shader.
  if (!Array.isArray(mesh.material) && mesh.material.userData.rootedCard) {
    const matrices = mesh.instanceMatrix;
    const m = matrices.array;
    const species = mesh.geometry.getAttribute("species");
    const sphere = mesh.boundingSphere ??= new THREE.Sphere();
    let left = Infinity, right = -Infinity, near = Infinity, far = -Infinity, tallest = 0;
    for (let i = 0; i < count; ++i) {
      const {x, z, scale, kind} = items[i]!;
      species?.setX(i, kind);
      const o = i * 16;
      m[o] = m[o+5] = m[o+10] = scale;
      m[o+12] = x;
      m[o+14] = z;
      left = Math.min(left,x);
      right = Math.max(right,x);
      near = Math.min(near,z);
      far = Math.max(far,z);
      tallest = Math.max(tallest,scale);
    }
    if (count) {
      // Bound all roots once, then allow for the full card, yaw and gust.
      // Avoid a second pass transforming a sphere for every single blade.
      const g = mesh.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const card = g.boundingSphere!;
      sphere.center.set((left+right)*.5, 0, (near+far)*.5);
      sphere.radius = .5*Math.hypot(right-left,far-near) + tallest * (card.radius*1.6 + card.center.length());
      if (species instanceof THREE.InstancedBufferAttribute) {
        species.clearUpdateRanges();
        species.addUpdateRange(0, count);
        species.needsUpdate = true;
      }
      matrices.clearUpdateRanges();
      matrices.addUpdateRange(0, count * 16);
      matrices.needsUpdate = true;
    } else sphere.makeEmpty();
    mesh.count = count;
    mesh.visible = count > 0;
    return;
  }
  const tint = new THREE.Color();
  const stone = mesh.name === "rocks";
  for (let i = 0; i < count; i++) {
    const item = items[i];
    if (item === undefined) continue;
    dummy.position.set(item.x, 0, item.z);
    dummy.rotation.set(0, item.yaw, 0);
    if (stone) {
      const a = hash2(item.x*91,item.z*91,12), b = hash2(item.x*39,item.z*39,14);
      // Let even adjacent ledges dip at slightly different angles, with
      // shallow slabs breaking the surface between upright outcrops.
      dummy.rotation.set((a-.5)*.18, item.yaw, (b-.5)*.24);
      const rise = item.kind === 2 ? .46 + b*.51 : .54 + b*.59;
      dummy.scale.set(1.04 + a*.21, rise, 1.09 - a*.24).multiplyScalar(item.scale);
    } else dummy.scale.setScalar(item.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const hue = 0.27 + ((item.kind * 0.013 + item.yaw * 0.02) % 0.05);
    const light = 0.78 + ((item.scale * 0.11 + item.x * 0.01) % 0.16);
    if (stone) tint.setRGB(light*.98,light,light*1.035);
    else tint.setHSL(hue, 0.22, light);
    mesh.setColorAt(i, tint);
  }
  mesh.count = count;
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (!attr || !count) continue;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
  mesh.computeBoundingSphere();
  mesh.frustumCulled = true;
  mesh.visible = count > 0;
}

export function geometryForLod(kit: FoliageKit, lod: EnvLod): THREE.BufferGeometry {
  if (lod === "close") return kit.close;
  if (lod === "combat") return kit.combat;
  return kit.strategic;
}

export function disposeKit(kit: FoliageKit): void {
  kit.close.dispose();
  kit.combat.dispose();
  kit.strategic.dispose();
}
