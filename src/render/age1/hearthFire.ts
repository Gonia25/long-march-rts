/** Lodge fire, rising embers and cooking smoke. Effects are anchored to
 * the actual pit and roof vent. The larger materials carry their own glow. */
import * as THREE from "three";
import { buildingSurface } from "../combatArt";
import { isAge1BuildingId } from "./buildings";
import { HOMELAND } from "./traditions";
import type { ArchitectureSetId, GraphicsQualityPreset, RenderCatalog, RenderSnapshot } from "../types";
import { firePitGeometry } from "./hearthStones";
import { surfaceNoise } from "../terrain/surfaceNoise";
import { hearthEffect } from "./combustion";
import { SCALE } from "../../sim/math/fixed";

const MAX_HEARTHS = 8;
const MAX_FLAMES = MAX_HEARTHS + 80;
const PIT_OFFSET = 2.179 / Math.SQRT2;

export class HearthFireLayer {
  readonly group = new THREE.Group();
  private readonly pits: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly eddies = surfaceNoise();
  private readonly flame = hearthEffect(false,MAX_FLAMES,this.eddies);
  private readonly smoke = hearthEffect(true,MAX_FLAMES,this.eddies);
  private readonly matrix = new THREE.Matrix4();
  // Share one small list of visible pits across the animated materials.
  // No shadow-casting point lights or unfiltered map data.
  readonly radiance = {
    uPits: {value: Array.from({length:MAX_HEARTHS}, () => new THREE.Vector3())},
    uLitPits: {value:0},
    uPulse: {value:1},
  };
  private elapsed = 0;
  private readonly low:boolean;

  constructor(quality: GraphicsQualityPreset) {
    this.low=quality==="low";
    const pitMat = new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,emissive:0x1e0800,emissiveIntensity:.75});
    // Let the hot side of the ring catch the flame. The stones are
    // modelled in pit space, so this also works on the ungraded preset.
    pitMat.onBeforeCompile = shader => {
      shader.uniforms.uPulse=this.radiance.uPulse;
      shader.vertexShader="varying float vHeat;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec3 lamp=vec3(0.,.30,0.)-position;
        vHeat=max(0.,dot(normal,normalize(lamp)))/(1.+12.*dot(lamp,lamp));`);
      shader.fragmentShader="varying float vHeat; uniform float uPulse;\n"+shader.fragmentShader
        .replace("#include <opaque_fragment>",`
          outgoingLight+=vec3(1.22,.497,.082)*vHeat*uPulse;
          #include <opaque_fragment>`);
    };
    this.pits = new THREE.InstancedMesh(firePitGeometry(), pitMat, MAX_HEARTHS);
    this.pits.receiveShadow=quality!=="low";

    this.pits.count=0;
    this.group.add(this.pits,this.flame,this.smoke);
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog, regions:readonly ArchitectureSetId[]=[],
                vents:readonly THREE.Vector3[]=[]): void {
    let pits=0,flames=0,smoke=0;
    let accents:Array<{x:number;y:number;z:number;size:number;kind:number}>|undefined;
    // Reserve room for every actual hearth and damage plume. Remaining
    // capacity is shared by atmospheric accents and industrial exhaust.
    const accent=(x:number,y:number,z:number,size:number,kind=.80)=>{
      if((accents?.length??0)<MAX_FLAMES)(accents??=[]).push({x,y,z,size,kind});
    };
    for(const building of snapshot.buildings) {
      if(building.buildProgress<SCALE)continue;
      const id=catalog.buildingIdByTypeIndex[building.typeIndex]??catalog.buildings[building.typeIndex]?.id;
      if(!id)continue;
      if(!isAge1BuildingId(id)){
        const def=catalog.buildings[building.typeIndex];
        if(!def || building.hp<=0)continue;
        const x=building.tileX+def.footprintW*.5,z=building.tileY+def.footprintH*.5;
        if(id==="wonder_singularity_core")accent(x,3.48,z,1.49,3);
        else if(id==="wonder_grand_aqueduct" && !this.low)accent(x+1.52,.341,z+1.695,.359,4);
        else if(building.hp>.64*building.hpMax){
          if(id==="armor_foundry" && (building.ownerAge??10)<13){
            accent(x-1.534,3.64,z-.715,.592);
            if(!this.low)accent(x-1.536,3.127,z-1.382,.492);
          }else if(id==="power_plant" && (building.ownerAge??10)<13){
            accent(x+.826,3.432,z-.846,.562);
            if(!this.low)accent(x+.896,2.973,z-.091,.481);
          }else if(id==="war_crucible" && (building.ownerAge??4)===4)accent(x,2.486,z-.156,.386,.65);
        }
        continue;
      }
      const hp=building.hpMax>0?building.hp/building.hpMax:1;
      if(id!=="home_base" && id!=="sanctuary" && hp>.64)continue;
      const def=catalog.buildings[building.typeIndex];
      const w=def?.footprintW??4,d=def?.footprintH??4;
      const x=building.tileX+w/2,z=building.tileY+d/2;
      // The offering bowl uses the existing flame batch. Leave room
      // for every great hall, and yield to damage effects as it burns.
      if (id==="sanctuary" && hp>.64 && (building.ownerAge??1)<4) {
        if (flames<MAX_FLAMES-MAX_HEARTHS) {
          this.flame.setMatrixAt(flames++, this.matrix.makeScale(.594,1,.594).setPosition(x,.245,z+1.2));
        }
        continue;
      }
      const hall=id==="home_base";
      // Industrial civic works have two actual chimneys, unlike the
      // earlier smoke collar. Reserve modest ambient steam only after all
      // damage and cooking effects; no new material or emitter batch.
      if(hall && building.ownerAge===9 && hp>.64){
        accent(x-1.30,3.257,z-1.01,.47);
        accent(x+1.30,3.257,z-1.01,.47);
      }
      const ancient=(building.ownerAge??1)<4;
      const region=HOMELAND[regions[building.owner]??"Hearth-Timber"];
      if(hall && ancient && pits<MAX_HEARTHS) {
        this.radiance.uPits.value[pits]!.set(x+PIT_OFFSET,.57,z+PIT_OFFSET);
        this.pits.setMatrixAt(pits++,this.matrix.makeTranslation(x+PIT_OFFSET,.16,z+PIT_OFFSET));
        this.flame.setMatrixAt(flames++,this.matrix.makeTranslation(x+PIT_OFFSET+.053,.454,z+PIT_OFFSET+.053));
        const vent=region.vent-.02;
        this.matrix.makeTranslation(x,hp<.4?vent*.834:vent,z);
        this.matrix.elements[5]=1+Math.max(0,1-1.6*hp)*.84;
        this.smoke.setMatrixAt(smoke++,this.matrix);
      }
      // Scorch, smoulder and open flames share the two existing draw calls.
      // No damage fire on unfinished sites or structures hidden by fog.
      if(hp>.64 || hp<=0 || smoke>=MAX_FLAMES-MAX_HEARTHS)continue;
      if(buildingSurface(id,building.ownerAge)!=="wood")continue;
      const severe=hp<.4;
      const strength=(.64-hp)/.64;
      const radius=.34+strength*.67;
      // The hall faces diagonally into the valley. Rotate the burst on the
      // broken (-X) rafters into world space before placing the two flames.
      // Keep the flame tips just above the roof at every level of damage.
      const hut=id==="dwelling";
      const height=hall ? region.vent : hut ? region.hut[2]![1]+.28 :
        w===1 ? 1.1 : id==="granary_silo" ? 1.8 : 1.43;
      const sourceY=height*(severe?.68:.82);
      const px=x-w*(hall?.14:.24),pz=z+d*(hall?.337:.22);
      this.smoke.setMatrixAt(smoke++,this.matrix.makeScale(.48+strength*.75,1.74+.21*strength,1).setPosition(px,sourceY,pz));
      if(hp<.50 && flames<MAX_FLAMES-MAX_HEARTHS) {
        this.flame.setMatrixAt(flames++,this.matrix.makeScale(radius*1.52,2,1).setPosition(px,sourceY,pz));
        if(severe && !this.low && w>1 && flames<MAX_FLAMES-MAX_HEARTHS) {
          this.flame.setMatrixAt(flames++,this.matrix.makeScale(radius*1.28,2,1)
            .setPosition(x+w*.377,height*.696,z+d*(hall?.04:.19)));
        }
      }
    }
    // Only houses generated from the current, visibility-filtered
    // settlement may cook. Reserve the budget for real damage first.
    if (pits) for (const vent of vents) {
      if (smoke>=MAX_FLAMES) break;
      const size=.57+.092*Math.sin(vent.x*7.16+vent.z*5.38);
      this.smoke.setMatrixAt(smoke++,this.matrix.makeScale(size,.5,1).setPosition(vent));
    }
    if(accents)for(const vent of accents){
      if(smoke>=MAX_FLAMES)break;
      this.smoke.setMatrixAt(smoke++,this.matrix.makeScale(vent.size,vent.kind,vent.size).setPosition(vent.x,vent.y,vent.z));
    }
    // Clear prior locations immediately on a fog or ownership change.
    for(let i=pits;i<this.radiance.uLitPits.value;i++) this.radiance.uPits.value[i]!.set(0,0,0);
    this.radiance.uLitPits.value=pits;
    this.pits.count=pits;
    this.flame.count=flames;
    this.smoke.count=smoke;
    for(const mesh of [this.pits,this.flame,this.smoke]){
      mesh.visible=mesh.count>0;
      if(!mesh.count)continue;
      // InstancedMesh bounds must follow the active prefix. Allow the
      // sprites to turn towards the camera and lean away from the vent.
      mesh.computeBoundingSphere();
      if (mesh!==this.pits) mesh.boundingSphere!.radius+=3.4;
      mesh.frustumCulled=true;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
    }
  }

  update(dtSec:number):void{
    this.elapsed+=Math.max(0,dtSec);
    this.smoke.material.uniforms.uTime!.value=this.elapsed;
    this.flame.material.uniforms.uTime!.value=this.elapsed;
    this.radiance.uPulse.value=1+.11*Math.sin(this.elapsed*9.3)+.066*Math.sin(this.elapsed*16.1);
    this.pits.material.emissiveIntensity=this.radiance.uPulse.value;
  }
  drawCalls():number {return +!!this.pits.count + +!!this.flame.count + +!!this.smoke.count;}
  dispose():void{
    this.eddies.dispose();
    for(const mesh of [this.pits,this.flame,this.smoke]){
      mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
    }
  }
}

export function hearthCountFromSnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): number {
  return snapshot.buildings.filter(b=>(catalog.buildingIdByTypeIndex[b.typeIndex]??catalog.buildings[b.typeIndex]?.id)==="home_base").length;
}
