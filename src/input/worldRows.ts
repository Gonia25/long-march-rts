import type {DataRegistry} from "../sim/data/registry";
import {SCALE} from "../sim/math/fixed";
import type {RenderSnapshot} from "../render/types";
import type {InputBuildingView,InputResourceView} from "./types";

/** Interpolation copies the actor list only; buildings and deposits belong
 * to the completed worker snapshot. Materialize those immutable UI rows once
 * per source list, rather than again on every 60/120Hz interpolated frame. */
export class StaticWorldRows {
  private buildingSource:RenderSnapshot["buildings"]|undefined;
  private resourceSource:RenderSnapshot["resources"]|undefined;
  private buildingRows:readonly InputBuildingView[]=[];
  private resourceRows:readonly InputResourceView[]=[];
  constructor(private readonly registry:DataRegistry){}
  buildings(source:RenderSnapshot["buildings"]|undefined):readonly InputBuildingView[] {
    if(this.buildingSource===source)return this.buildingRows;
    this.buildingSource=source;
    return this.buildingRows=source?.map(building=>({
      slot:building.slot,owner:building.owner,typeId:this.registry.buildings[building.typeIndex]?.id??"home_base",
      tileX:building.tileX,tileY:building.tileY,hp:building.hp,hpMax:building.hpMax,
      progress:building.buildProgress/SCALE,alive:true,
    }))??[];
  }
  resources(source:RenderSnapshot["resources"]|undefined):readonly InputResourceView[] {
    if(this.resourceSource===source)return this.resourceRows;
    this.resourceSource=source;
    return this.resourceRows=source?.map(site=>({
      slot:site.slot,resourceId:this.registry.resources.types[site.resourceIndex]?.id??"food",
      siteKind:site.siteKind??0,workers:site.workers??0,tileX:site.tileX,tileY:site.tileY,
      remaining:site.remaining,alive:true,
    }))??[];
  }
}
