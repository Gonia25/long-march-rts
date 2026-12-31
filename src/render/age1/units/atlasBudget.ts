import type { GraphicsQualityPreset } from "../../types";
import type { BakedVat } from "./bake";

/** Fitted humans only use the sheet for small props, seams and clasps.
 * The largest embedded prop is 384px, exactly 3/4 of the finished atlas.
 * Keep the full painted timber sheet on the ram. UVs stay normalized. */
export function displayAtlas(vat:BakedVat,quality:GraphicsQualityPreset,fitted:boolean): void {
  const atlas=vat.hearth?.atlas;
  if(!atlas)return;
  const side=fitted ? (quality==="low"?384:512) : quality==="low"?512:quality==="high"?1024:768;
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
