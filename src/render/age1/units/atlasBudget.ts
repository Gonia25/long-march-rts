import type { GraphicsQualityPreset } from "../../types";
import type { BakedVat } from "./bake";

/** Apply after strategic colors have been sampled from the master sheet and
 * before WebGL uploads it. UVs stay normalized. Pose and normal samples are
 * deliberately left untouched at every quality level. */
export function displayAtlas(vat:BakedVat,quality:GraphicsQualityPreset): void {
  const atlas=vat.hearth?.atlas;
  if(!atlas || quality==="high")return;
  const side=quality==="low"?512:768;
  const src=atlas.image as HTMLCanvasElement;
  if(src.width<=side)return;
  const dest=document.createElement("canvas");
  dest.width=dest.height=side;
  const ctx=dest.getContext("2d");
  if(!ctx)return;
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(src,0,0,side,side);
  atlas.image=dest;
  atlas.needsUpdate=true;
}

export function unitTextureBytes(vat:BakedVat):number {
  const bytes=(vat.texture.image.data?.byteLength??0)+(vat.normalTexture.image.data?.byteLength??0);
  const image=vat.hearth?.atlas.image as HTMLCanvasElement|undefined;
  return bytes+(image?Math.ceil(image.width*image.height*4*4/3):0);
}
