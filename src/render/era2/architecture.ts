import type { MeshKit } from "../meshes";
import type { ArchitectureSetId, SnapshotBuilding } from "../types";
import { PalisadeLayout } from "../age1/palisade";
import { Masonry } from "./masonry";
import { dawnBuilders } from "./dawnBuilders";
import { civicBuilders } from "./civicBuilders";
import { industrialBuilders } from "../era3_4/industrialBuilders";
import { arcologyBuilders, greenhouse, nanoClinic } from "../era5_6/arcology";
import { buildRetained } from "./retained";

export { createEraBuildingMaterial } from "./masonryMaterial";
export { retainedStyle } from "./retained";

type Builder = (m:Masonry)=>void;
const designs: Readonly<Record<string,Builder>> = {
  ...dawnBuilders,
  ...civicBuilders,
  ...industrialBuilders,
  ...arcologyBuilders,
};

export function hasEraBuilding(id:string):boolean {
  return Object.hasOwn(designs,id);
}

/** The draw owns its kit, with the same index-prefix shadows and compact
 * attributes as the original regional structures. Strategic views retain
 * the low-poly volume. No third geometry or atlas is needed. */
export function buildEraBuilding(
  id:string, w:number, d:number, architecture:ArchitectureSetId, evolution?:number, retained?:number,
): MeshKit {

  const upgraded=evolution===5 || evolution===6;
  const construct:Builder|undefined = upgraded && id==="farm_plot" ? m=>greenhouse(m,evolution===6) :
    upgraded && id==="field_clinic" ? m=>nanoClinic(m,evolution===6) :
    retained!==undefined ? m=>buildRetained(m,id,retained) :
    hasEraBuilding(id) ? designs[id] : undefined;
  if(!construct)throw new Error("Unknown era building "+id);
  const bake=(fine:boolean)=>{
    const mesh=new Masonry(fine,architecture);
    construct(mesh);
    const result=mesh.build();
    // Retain the native lot while giving the passage clearance for the
    // larger actual actor silhouettes of later eras. No collision change.
    if(id==="wall_gate"){const age=retained??2;result.scale(1,age>=14?2.15:age>=9?1.82:1.55,1);result.computeBoundingBox();result.computeBoundingSphere();}
    result.name=id+" @ "+w+"x"+d+(fine?" close":" combat");
    return result;
  };
  const combat=bake(false);
  return { close:bake(true), combat, strategic:combat };
}

/** Reuse the same fog-safe edge matching, with separate membership for
 * each material. Manufactured capstones and force fields meet level at an
 * edge, without the hewn palisade's deliberately uneven stake heights. */
export class EraWallLayout {
  private readonly runs=new Map([
    ["stone_wall",new PalisadeLayout()],
    ["concrete_wall",new PalisadeLayout()],
    ["energy_wall",new PalisadeLayout()],
  ]);

  prepare(buildings:readonly SnapshotBuilding[],buildingIdByTypeIndex:readonly string[]):void {
    for(const [id,row] of this.runs)row.prepare(buildings,buildingIdByTypeIndex.indexOf(id));
  }

  get(id:string,slot:number){
    const run=this.runs.get(id)?.get(slot);
    if(run)for(const matrix of run.panels){
      matrix.elements[1]=0;
      matrix.elements[5]=1;
    }
    return run;
  }
}
