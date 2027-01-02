import * as THREE from "three";
import { createHash } from "node:crypto";
import {describe,it,expect,vi} from "vitest";
import { TERRAIN_THEMES, type TerrainThemeId } from "../../terrainThemes";
import { groundDetail } from "./groundDetail";
import { GROUND_STYLES,groundThemeDetail,groundTerrainTheme,setGroundTerrainTheme,themeDecorativePlants } from "./groundThemes";
import { createTerrainMaterial } from "./terrainMaterial";
import { createLightMaterial } from "./lightGround";
import { disposeTextureSet,loadTerrainTextures } from "./textures";
import { buildSplatMaps } from "./splatMap";
import { TerrainId, type ScatterInstance, type TerrainMapView } from "./types";
const styled=TERRAIN_THEMES.map(x=>x.id).filter((x):x is Exclude<TerrainThemeId,"original">=>x!=="original");
const sha=(data:ArrayBufferView)=>createHash("sha256").update(new Uint8Array(data.buffer,data.byteOffset,data.byteLength)).digest("hex");
const compile=(material:THREE.Material)=>{
 const shader={...THREE.ShaderLib.lambert,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
 material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);return shader;
};

describe("Selectable presentation-only ground themes",()=>{
 it("authors eight objectively different signed microterrain maps with original hollow alpha retained",()=>{
  const base=groundDetail();const src=base.image.data! as Uint8Array;
  const before=sha(src);const hashes=new Set<string>();
  try{
   for(const id of styled){
    const a=groundThemeDetail(base,id),b=groundThemeDetail(base,id);
    try{
      const x=a.image.data! as Uint8Array,y=b.image.data! as Uint8Array;
      expect(a.image.width).toBe(512);expect(a.image.height).toBe(512);expect(a.generateMipmaps).toBe(true);
      expect(a.wrapS).toBe(base.wrapS);expect(a.wrapT).toBe(base.wrapT);expect(a.minFilter).toBe(base.minFilter);
      expect(sha(x)).toBe(sha(y));expect(sha(x)).not.toBe(before);hashes.add(sha(x));
      let changed=0,alphachanged=0;
      for(let k=0;k<x.length;k++){if(x[k]!==src[k]){changed++;if(k%4===3)alphachanged++;}}
      expect(changed).toBeGreaterThan(2000);expect(alphachanged).toBe(0);
      expect(GROUND_STYLES[id].colors).toHaveLength(14);expect(GROUND_STYLES[id].colors.flat().every(Number.isFinite)).toBe(true);
    }finally{a.dispose();b.dispose();}
   }
   expect(hashes.size).toBe(8);expect(sha(src)).toBe(before);
  }finally{base.dispose();}
 });
 it.each([false,true])("does not add shader texture samples or change original program source on original→theme→original (low=%s)",async low=>{
  const loader=vi.spyOn(THREE.TextureLoader.prototype,"loadAsync").mockRejectedValue(new Error("offline"));
  const textures=await loadTerrainTextures(low);
  const material=low?createLightMaterial(textures,32,28,{value:null},{value:0}):createTerrainMaterial(textures,32,28).material;
  try{
   const original=compile(material),key=material.customProgramCacheKey();
   expect(original.fragmentShader).not.toContain("uTerrainColors");
   expect(original.uniforms.uGroundDetail?.value).toBe(textures.groundDetail);
   expect(groundTerrainTheme(material)).toBe("original");
   const sampleCount=original.fragmentShader.match(/texture2D\(/g)?.length;
   const samplerCount=original.fragmentShader.match(/uniform sampler2D/g)?.length;
   let lastTexture:THREE.Texture|undefined;let previousDispose=0;let themedKey="";
   for(const id of styled){
    const version=material.version;
    if(lastTexture)lastTexture.addEventListener("dispose",()=>previousDispose++);
    expect(setGroundTerrainTheme(material,id)).toBe(true);
    expect(groundTerrainTheme(material)).toBe(id);
    expect(material.version).toBe(version+(themedKey?0:1));
    const shader=compile(material);
    themedKey ||= material.customProgramCacheKey();expect(material.customProgramCacheKey()).toBe(themedKey);
    expect(shader.fragmentShader).toContain("uniform vec3 uTerrainColors[14]");
    expect(shader.fragmentShader).toContain("float themeRows");
    expect(shader.fragmentShader).toContain("float themeVein");
    expect(shader.fragmentShader).toContain("uTerrainShape.x");
    expect(shader.fragmentShader).toContain("uTerrainShape.y");
    expect(shader.fragmentShader).toContain("uTerrainShape.z");
    if(!low)expect(shader.fragmentShader).toContain("uTerrainShape.w");
    expect(shader.fragmentShader.match(/texture2D\(/g)?.length).toBe(sampleCount);
    expect(shader.fragmentShader.match(/uniform sampler2D/g)?.length).toBe(samplerCount);
    expect(shader.vertexShader).toBe(original.vertexShader);
    expect(shader.uniforms.uGroundDetail?.value).not.toBe(textures.groundDetail);
    lastTexture=shader.uniforms.uGroundDetail!.value as THREE.Texture;
    expect(shader.uniforms.uTerrainColors?.value[0].toArray()).toEqual([...GROUND_STYLES[id].colors[0]!]);
    expect(setGroundTerrainTheme(material,id)).toBe(false);expect(material.version).toBe(version+(id===styled[0]?1:0));
   }
   expect(previousDispose).toBe(styled.length-1);
   const version=material.version;lastTexture!.addEventListener("dispose",()=>previousDispose++);
   expect(setGroundTerrainTheme(material,"original")).toBe(true);expect(material.version).toBe(version+1);
   expect(previousDispose).toBe(styled.length);
   expect(material.customProgramCacheKey()).toBe(key);
   const restored=compile(material);
   expect(restored.fragmentShader).toBe(original.fragmentShader);expect(restored.vertexShader).toBe(original.vertexShader);
   expect(restored.uniforms.uGroundDetail?.value).toBe(textures.groundDetail);
   let finalDisposed=false;
   setGroundTerrainTheme(material,"lunar");(compile(material).uniforms.uGroundDetail!.value as THREE.Texture).addEventListener("dispose",()=>finalDisposed=true);
   material.dispose();expect(finalDisposed).toBe(true);
  }finally{material.dispose();disposeTextureSet(textures);loader.mockRestore();}
 });
 it("leaves sim map bytes, splat/height masks, resource and plant source positions unchanged",()=>{
  const width=42,height=36,tiles=new Uint8Array(width*height),elevation=new Uint8Array(width*height),occupied=new Uint8Array(width*height);
  for(let z=0;z<height;z++){tiles[z*width+20]=TerrainId.Riverbank;tiles[z*width+21]=TerrainId.Water;tiles[z*width+22]=TerrainId.Water;tiles[z*width+23]=TerrainId.Riverbank;}
  for(let z=4;z<14;z++)for(let x=3;x<15;x++)tiles[z*width+x]=TerrainId.Forest;
  const map:TerrainMapView={width,height,tiles,elevation,occupied};const before=[sha(tiles),sha(elevation),sha(occupied)];
  const initial=buildSplatMaps(map);const masks=[sha(initial.splat0),sha(initial.splat1),sha(initial.heightMap)];
  const plants:ScatterInstance[]=Array.from({length:2000},(_,i)=>({x:(i%42)*.83+.23,z:Math.floor(i/42)*.73+.3,yaw:.3,scale:.8,kind:2}));
  const treeOriginal=plants.slice(0,40);const plantBefore=JSON.stringify(plants);
  expect(themeDecorativePlants(plants,"original","ferns")).toBe(plants);
  for(const id of styled){
   const ferns=themeDecorativePlants(plants,id,"ferns"),grass=themeDecorativePlants(plants,id,"grassClumps");
   expect(ferns.length).toBeLessThan(plants.length);expect(grass.length).toBeLessThan(plants.length);
   expect(themeDecorativePlants(plants,id,"ferns")).toBe(ferns);
   expect(ferns.every(p=>plants.includes(p))).toBe(true);expect(grass.every(p=>plants.includes(p))).toBe(true);
   if(id==="lunar"||id==="mars"||id==="wartime"){expect(ferns).toHaveLength(0);expect(grass).toHaveLength(0);}
  }
  expect(themeDecorativePlants(plants,"original","grassClumps")).toBe(plants);
  expect(JSON.stringify(plants)).toBe(plantBefore);expect(treeOriginal).toEqual(plants.slice(0,40));
  expect([sha(tiles),sha(elevation),sha(occupied)]).toEqual(before);
  const final=buildSplatMaps(map);expect([sha(final.splat0),sha(final.splat1),sha(final.heightMap)]).toEqual(masks);
 });
});
