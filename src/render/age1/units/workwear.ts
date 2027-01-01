import { Color, SkinnedMesh, type Mesh, type ShaderMaterial } from "three";
import { MAX_PLAYERS } from "../../../sim/world/capacity";
import type { SnapshotBuilding, SnapshotEntity } from "../../types";
import { ORDER_GATHER, ORDER_SEEK_LAST } from "./selectAnim";

// Only the already filtered building list can establish an owner’s period.
// Start afresh each frame so rewinds, fog and pre-age records can’t inherit
// a future costume. Bits 0–2 and the fractional badge still belong to Hearth.
export class Workwear {
  private readonly periods=new Uint8Array(MAX_PLAYERS);

  read(buildings:readonly SnapshotBuilding[]):void {
    this.periods.fill(0);
    for(const b of buildings) {
      const age=b.ownerAge;
      if(age && age>=4 && age<=18) this.periods[b.owner]=Math.floor((age-1)/3)*8;
    }
  }

  forOwner(owner:number,actor?:SnapshotEntity):number {
    const dye=this.periods[owner]??0;
    const cargo=actor?.carryResource;
    if(cargo===undefined || !Number.isInteger(cargo) || cargo<0 || cargo>5)return dye;
    // The packed high bits describe only the currently visible job or
    // bundle. Empty-handed walkers revert to a closed, plain leather tab.
    const working=actor?.orderType===ORDER_GATHER || actor?.orderType===ORDER_SEEK_LAST;
    const loaded=(actor?.carryAmount??0)>0;
    return working || loaded ? dye+64*(cargo+1)+(loaded?512:0) : dye;
  }
}

// One unsigned byte per worker vertex, shared by the original distance
// lists. Four bits identify a panel, four preserve the sculpted folds.
const Sleeve=1, Coat=2, Apron=3, Cuff=4, Crown=5, Peak=6, Pack=7, Binding=8, Steel=9, Grip=10;
function panel(id:number, weight=1):number {
  return id*16+Math.max(0,Math.min(15,Math.round((weight-.3)*10)));
}

/** Classify the bind-space pattern once. A raised hand, bent knee or
 * tilted head must keep its own material throughout every action. */
export function workPanel(part:Mesh,i:number,y:number,skin:number,hair:number,red:number,mask:number):number {
  switch(part.name) {
    case "Portrait":
      // The eyes, beard, braid and both facial profiles remain intact.
      if(hair>.4 && y>.106 && y<.246) return panel(y<.163 ? Peak : Crown,.8+Math.min(.47,red*12));
      break;
    case "CreelContents": return panel(12);
    case "Creel": return panel(y>.171 || y<-.174 ? Binding : Pack);
    case "Tool": return panel(mask< -1.5 ? Steel : Grip);
    case "Fitted": {
      if(!(part instanceof SkinnedMesh)) break;
      // A badge cut is separate from all palette rows, including the
      // tool edge. Its texels supply the colour and use the pack joint.
      if(mask===-1)return panel(11);
      const joint=part.skeleton.bones[part.geometry.getAttribute("skinIndex").getX(i)]?.name??"";
      if(joint.startsWith("Hand")||joint==="Neck"||joint==="Head") break;
      if(joint.startsWith("Forearm")) return panel(skin>.5 ? Sleeve : Cuff,.53+red*1.46);
      if(joint.startsWith("UpperArm")) return panel(Sleeve,.43+red*1.64);
      if(joint.startsWith("Foot")||y<.349) return panel(Cuff,.5+red*1.5);
      if(y<.99) return panel(Apron,.32+red*2.39);
      // Do not re-colour the belt, brooch or diagonal team sash.
      if(mask>.9 || y<1.045) break;
      return panel(Coat,.34+red*2.57);
    }
  }
  return 0;
}

/** The tiny articulated crowd meshes use the same dyes on joint rings. */
export function crowdPanel(joint:string,y:number):number {
  if(joint==="Head") return y>.15 ? panel(Crown) : 0;
  if(joint==="ToolPivot") return panel(y>.3 ? Steel : Grip);
  if(joint==="Chest") return y<.2 ? panel(Coat) : 0;
  if(joint.startsWith("UpperArm")||joint.startsWith("Forearm")) return panel(Sleeve);
  if(joint.startsWith("Hand")) return 0;
  if(joint.startsWith("Foot")) return panel(Cuff);
  return panel(Apron);
}

// Smock, vest, apron, boot, cap, brim, pack, binding, blade and handle.
// Work gloves leave the thumb and fingertips free to grasp the actual tool.
const palettes=[
  [0xdcc59c,0xb79865,0x865035,0x603621,0xbb773f,0x764827,0xb77840,0xe0ad5c,0xc2986b,0x95572e],
  [0xd1cab5,0x59646c,0x604037,0x483028,0x755039,0x422f2c,0x85613a,0xa59268,0xd1d2cc,0x784530],
  [0xc4ae86,0x506477,0x39475a,0x382f2a,0xf5ad3a,0xb96b23,0x6b765c,0xd1ad60,0xd8ded9,0x57422b],
  [0x556c79,0xd2d3bc,0x334354,0x202631,0xd9dfda,0x249990,0x51697b,0x6ad5c5,0xbdedea,0x424657],
  [0xc9bada,0x6c5f91,0x312f49,0x262235,0xf0e6ce,0x8b66bc,0x6c627f,0xb78ef1,0xe1cffd,0x3e374f],
];
let pigments:Float32Array|undefined;

/** Enable the later-period shader only on first use of this worker batch.
 * All periods, sexes and teams use the same program and texture layout. */
export function enableWorkwear(material:ShaderMaterial):void {
  if(material.defines.WORK_CREW) return;
  pigments??=new Float32Array(palettes.flat().flatMap(c=>new Color(c).toArray()));
  material.uniforms.uWorkPalette={value:pigments};
  material.defines.WORK_CREW=1;
  material.needsUpdate=true;
}
