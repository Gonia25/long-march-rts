import type { RenderSnapshot, SnapshotBuilding } from "../types";
import type { VillageHut } from "./villageLayout";

/**
 * Visible building instances are usually stationary for hundreds of ticks.
 * Keep a small copy of the placement inputs, since the snapshot decoder can
 * populate the same object again. Never retain a live world or fog buffer.
 */
export class BuildingInstances {
  private readonly previous:SnapshotBuilding[]=[];
  private civilizations:number[]=[];
  private plan:readonly VillageHut[]|undefined;

  reset():void {
    this.plan=undefined;
    this.previous.length=0;
  }

  changed(snapshot:RenderSnapshot,plan:readonly VillageHut[]):boolean {
    const {buildings,playerCivIndex}=snapshot;
    let dirty=this.plan!==plan || buildings.length!==this.previous.length;
    this.plan=plan;
    if(this.civilizations.length!==playerCivIndex.length ||
       playerCivIndex.some((id,i)=>this.civilizations[i]!==id)){
      this.civilizations=playerCivIndex.slice();
      dirty=true;
    }
    for(let i=0;i<buildings.length;i++){
      const old=this.previous[i], b=buildings[i]!;
      if(!old || old.slot!==b.slot || old.owner!==b.owner || old.ownerAge!==b.ownerAge || old.typeIndex!==b.typeIndex ||
         old.tileX!==b.tileX || old.tileY!==b.tileY || old.buildProgress!==b.buildProgress ||
         old.hp!==b.hp || old.hpMax!==b.hpMax || old.flags!==b.flags) {
        if(old) { Object.assign(old,b); if(b.ownerAge===undefined) delete old.ownerAge; }
        else this.previous.push({...b});
        dirty=true;
      }
    }
    this.previous.length=buildings.length;
    return dirty;
  }
}
