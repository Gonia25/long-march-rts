import { TerrainId, type TerrainMapView } from "../../terrain/types";
import type { RenderSnapshot, RenderCatalog } from "../../types";
import { villageHutsForHomes } from "../villageLayout";

interface Point { x:number; z:number }
interface Exclusion extends Point { r:number }

/** Presentation-only grazers. Never place a herd in the middle of a lodge
 * when a starting food site happens to sit under the home footprint. */
export class Pasture {
  private exclusion: Exclusion[] = [];
  private lodges: Point[] = [];
  private view?:TerrainMapView;
  private buildings = "";

  setTerrain(view: TerrainMapView) {
    this.view = view;
    this.buildings = "";
  }

  update(snapshot:RenderSnapshot,catalog:RenderCatalog): boolean {
    const key=snapshot.buildings.map(b=>[b.typeIndex,b.tileX,b.tileY].join("/")).join(",");
    if (key===this.buildings) return false;
    this.buildings=key;
    const buildings=snapshot.buildings.map(b=>{
      const id=catalog.buildingIdByTypeIndex[b.typeIndex]??catalog.buildings[b.typeIndex]?.id??"";
      const def=catalog.buildings.find(d=>d.id===id);
      return {id,tileX:b.tileX,tileY:b.tileY,footprintW:def?.footprintW??1,footprintH:def?.footprintH??1};
    });
    this.lodges=[];
    this.exclusion=buildings.map(b=>{
      const x=b.tileX+b.footprintW/2,z=b.tileY+b.footprintH/2;
      if (b.id==="home_base") this.lodges.push({x,z});
      return {x,z,r:Math.max(b.footprintW,b.footprintH)*.6+.53};
    });
    for(const hut of villageHutsForHomes(buildings,this.view??null))
      this.exclusion.push({x:hut.tileX+1,z:hut.tileY+1,r:1.75});
    return true;
  }

  open(x:number,z:number) {
    const view=this.view;
    if (view) {
      if(x<.6||z<.6||x>=view.width-.6||z>=view.height-.6)return false;
      const tile=view.tiles[Math.floor(z)*view.width+Math.floor(x)];
      if(tile===TerrainId.Water||tile===TerrainId.Ford)return false;
    }
    return !this.exclusion.some(b=>(b.x-x)**2+(b.z-z)**2<b.r*b.r);
  }

  locate(x:number,z:number,i:number,herd:readonly Point[]):Point|undefined {
    const home=this.lodges.find(b=>(b.x-x)**2+(b.z-z)**2<12);
    if(home){
      // A meadow on the side of the courtyard, clear of the main approach.
      const offset=[[-6.73,2.45],[-3.72,7.36],[-1.15,9.56],[-3.67,9.42]][i%4]!;
      x=home.x+offset[0]!;
      z=home.z+offset[1]!;
    }
    for(let n=0;n<=12;n++){
      const a=n*2.39996+i,r=.81*Math.sqrt(n);
      const tx=x+r*Math.sin(a),tz=z+r*Math.cos(a);
      if(this.open(tx,tz)&&!herd.some(b=>(b.x-tx)**2+(b.z-tz)**2<2.1)) return {x:tx,z:tz};
    }
    return;
  }
}
