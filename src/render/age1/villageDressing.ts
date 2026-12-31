/** Visual-only huts. Collisions and build sites remain in the village plan. */
import * as THREE from "three";
import type { ArchitectureSetId, GraphicsQualityPreset, LodTier, RenderCatalog, RenderSnapshot } from "../types";
import type { TerrainMapView } from "../terrain/types";
import { buildAge1BuildingKit } from "./buildings";
import { villageHutsForHomes, type VillageHome, type VillageHut } from "./villageLayout";
import { writeInstanceTeamColors } from "../shaders";
import { ScatterWindow } from "../terrain/scatterWindow";
type Placed = VillageHut & {x:number;z:number};
const MAX_HUTS = 64;

interface Cluster {
  colors:THREE.InstancedBufferAttribute;
  mesh:THREE.InstancedMesh;
  close:THREE.BufferGeometry;
  combat:THREE.BufferGeometry;
  owners:number[];
}

export class VillageDressingLayer {
  readonly group = new THREE.Group();
  private readonly window = new ScatterWindow<Placed>();
  private readonly clusters = new Map<ArchitectureSetId,Cluster>();
  private readonly dummy = new THREE.Object3D();
  private mapView: TerrainMapView | null = null;
  private homes: VillageHome[] = [];
  private placed: VillageHut[] = [];
  private regions:ArchitectureSetId[]=[];
  private tier:LodTier="close";

  constructor(private readonly material: THREE.Material, private readonly quality: GraphicsQualityPreset) {}

  private cluster(region:ArchitectureSetId):Cluster {
    const current=this.clusters.get(region);
    if(current) return current;
    // A single visible settlement still uses one draw, including all its doors,
    // ropes, local roof shapes, crown ornaments and team-color cloth.
    const {close,combat,strategic}=buildAge1BuildingKit("dwelling",2,2,"complete",region);
    strategic.dispose();
    const colors=new THREE.InstancedBufferAttribute(new Float32Array(MAX_HUTS*3),3);
    close.setAttribute("instanceTeamColor",colors);
    combat.setAttribute("instanceTeamColor",colors);
    const mesh=new THREE.InstancedMesh(this.quality==="low"||this.tier!=="close"?combat:close,this.material,MAX_HUTS);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.castShadow=this.quality!=="low"&&this.tier!=="strategic";
    mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.visible=false;
    this.group.add(mesh);
    const cluster={mesh,colors,close,combat,owners:[]};
    this.clusters.set(region,cluster);
    return cluster;
  }

  setMapView(view: TerrainMapView): void {
    this.mapView=view;
    this.rebuild();
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog, regions:readonly ArchitectureSetId[]=[]):void {
    const next: VillageHome[]=[];
    for(const building of snapshot.buildings){
      const id=catalog.buildingIdByTypeIndex[building.typeIndex]??catalog.buildings[building.typeIndex]?.id;
      if(id===undefined)continue;
      const def=catalog.buildings.find(b=>b.id===id);
      next.push({id,owner:building.owner,tileX:building.tileX,tileY:building.tileY,
        footprintW:def?.footprintW??1,footprintH:def?.footprintH??1});
    }
    if(this.regions.length===regions.length && this.regions.every((v,i)=>v===regions[i]) &&
      next.length===this.homes.length && next.every((h,i)=>{
        const old=this.homes[i]!;
        return h.owner===old.owner && h.id===old.id && h.tileX===old.tileX && h.tileY===old.tileY;
      }))return;
    this.regions=regions.slice();
    this.homes=next;
    this.rebuild();
  }

  huts(): readonly VillageHut[] { return this.placed; }

  update(lodTier: LodTier, camera?: THREE.Camera): void {
    this.tier=lodTier;
    const shadows=this.quality!=="low"&&lodTier!=="strategic";
    for(const {mesh,close,combat} of this.clusters.values()) {
      mesh.castShadow=shadows;
      mesh.geometry=this.quality!=="low"&&lodTier==="close"?close:combat;
    }
    if(camera) {
      const visible=this.window.update(camera,1.72,2.68,shadows);
      if(visible)this.fill(visible);
    }
  }

  drawCalls(): number {
    let count=0;
    for(const {mesh} of this.clusters.values())if(mesh.count)count++;
    return count;
  }

  dispose(): void {
    for(const {mesh,close,combat} of this.clusters.values()){
      close.dispose();combat.dispose();mesh.dispose();
    }
    this.clusters.clear();
    this.group.clear();
  }

  private rebuild(): void {
    this.placed=villageHutsForHomes(this.homes,this.mapView,this.homes);
    this.window.set(this.placed.map(h=>({...h,x:h.tileX+1,z:h.tileY+1})));
    this.fill(this.placed);
  }

  private fill(visible: readonly VillageHut[]): void {
    for(const {mesh,owners} of this.clusters.values()){
      mesh.count=0;
      owners.length=0;
    }
    for(const hut of visible){
      const owner=hut.owner??0;
      const {mesh,owners}=this.cluster(this.regions[owner]??"Hearth-Timber");
      if(mesh.count>=MAX_HUTS)continue;
      owners.push(owner);
      const x=hut.tileX+1, z=hut.tileY+1;
      const shape=Math.sin(x*5.216+z*2.85);
      this.dummy.position.set(x,0,z);
      this.dummy.rotation.set(0,hut.yaw,0);
      this.dummy.scale.set(hut.scale*(1-.032*shape),hut.scale*(.994+.078*shape),hut.scale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count++,this.dummy.matrix);
    }
    for(const {mesh,owners,colors} of this.clusters.values()){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      writeInstanceTeamColors(colors,owners);
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
}
