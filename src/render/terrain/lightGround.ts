import { stampWear } from "./trails";
import { hash2, valueNoise } from "./noise";
import { bakeGroundContact } from "./groundContact";
import { sampleWaterField, SPLAT_SCALE as S } from "./splatMap";
import { TerrainId, type Age1EnvironmentLayout, type BuildingStamp, type TerrainMapView } from "./types";
import type { Age1PropLayout } from "../age1/props/layout";

/**
 * Low preset. Bake tint, dirt, water and occlusion into one filtered texel.
 * This replaces the old tile mask without adding geometry or texture lookups.
 */
export function lightGround(view:TerrainMapView, stamps:readonly BuildingStamp[],
  layout:Age1EnvironmentLayout, props:Age1PropLayout){
  const width=view.width*S,height=view.height*S;
  const path=new Float32Array(width*height),dirt=new Float32Array(path.length);
  stampWear(path,dirt,view,S,stamps);
  const rgba=new Uint8Array(path.length*4);
  for(let z=0;z<height;z++) for(let x=0;x<width;x++) {
    const pos=z*width+x, tile=view.tiles[Math.floor(z/S)*view.width+Math.floor(x/S)];
    const noise=hash2(x,z,38);
    const wet=tile===TerrainId.Water, ford=tile===TerrainId.Ford, bank=tile===TerrainId.Riverbank;
    rgba[pos*4]=(tile===TerrainId.Forest?119:183)+noise*71;
    rgba[pos*4+1]=Math.min(255,255*Math.max(bank?.43+.33*noise:0,path[pos]??0,(dirt[pos]??0)*1.3));
    if(wet || ford || bank) {
      // The centre of a ford remains shallow even where the bank bends.
      const offset=noise*.23-.115;
      const water=sampleWaterField(view,(x+.5)/S-.5+offset,(z+.5)/S-.5-offset);
      const ripples=valueNoise((x+z)*.34,(z-x)*.91,23);
      rgba[pos*4]=Math.min(255,230*ripples+noise*52);
      rgba[pos*4+2]=Math.min(255,250*water);
    }
    rgba[pos*4+3]=240;
  }
  bakeGroundContact({width,height,splat1:rgba},stamps,{
    ...layout,rocks:[],grassClumps:[],ferns:[],reeds:[],
  },props);
  return {width,height,rgba};
}
