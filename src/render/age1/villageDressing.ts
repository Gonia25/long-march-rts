/** Visual-only huts. Collisions and build sites remain in the village plan. */
import * as THREE from "three";
import type { ArchitectureSetId, GraphicsQualityPreset, LodTier, RenderCatalog, RenderSnapshot } from "../types";
import type { TerrainMapView } from "../terrain/types";
import { SCALE } from "../../sim/math/fixed";
import { HOMELAND } from "./traditions";
import { shelterShadows } from "./shelter";
import { buildAge1BuildingKit } from "./buildings";
import { villageHutsForHomes, type VillageHome, type VillageHut } from "./villageLayout";
import { writeInstanceTeamColors } from "../shaders";
import { ScatterWindow } from "../terrain/scatterWindow";
type ObservedHome = VillageHome & { lit: boolean; town: boolean; dawnAge:number };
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
  readonly vents: THREE.Vector3[] = [];
  private readonly window = new ScatterWindow<Placed>();
  private readonly clusters = new Map<string,Cluster>();
  private readonly dawnAges:number[]=[];
  private readonly dummy = new THREE.Object3D();
  private mapView: TerrainMapView | null = null;
  private homes: ObservedHome[] = [];
  private placed: VillageHut[] = [];
  private readonly towns = new Set<number>();
  private regions:ArchitectureSetId[]=[];
  private tier:LodTier="close";

  constructor(private readonly material: THREE.Material, private readonly quality: GraphicsQualityPreset) {}

  private cluster(region:ArchitectureSetId,dawnAge:number):Cluster {
    const key=dawnAge===1?region:region+"::dawn"+dawnAge;
    const current=this.clusters.get(key);
    if(current) return current;
    // A single visible settlement still uses one draw, including all its doors,
    // ropes, local roof shapes, crown ornaments and team-color cloth.
    const {close,combat,strategic}=buildAge1BuildingKit("dwelling",2,2,"complete",region,true,dawnAge);
    strategic.dispose();
    const colors=new THREE.InstancedBufferAttribute(new Float32Array(MAX_HUTS*3),3);
    close.setAttribute("instanceTeamColor",colors);
    combat.setAttribute("instanceTeamColor",colors);
    const mesh=new THREE.InstancedMesh(this.quality==="low"||this.tier!=="close"?combat:close,this.material,MAX_HUTS);
    shelterShadows(mesh);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.castShadow=this.quality!=="low"&&this.tier!=="strategic";
    mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.visible=false;
    this.group.add(mesh);
    const cluster={mesh,colors,close,combat,owners:[]};
    this.clusters.set(key,cluster);
    return cluster;
  }

  setMapView(view: TerrainMapView): void {
    this.mapView=view;
    this.rebuild();
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog, regions:readonly ArchitectureSetId[]=[]):void {
    // This runs on every simulation packet. Reuse unchanged observations
    // (including foundations) without searching the catalogue or laying
    // out hundreds of roofs as individual units move.
    let changed=this.regions.length!==regions.length ||
      this.regions.some((v,i)=>v!==regions[i]);
    let count=0;
    for(const building of snapshot.buildings){
      const {owner,typeIndex,tileX,tileY}=building;
      const entry=catalog.buildings[typeIndex];
      const id=catalog.buildingIdByTypeIndex[typeIndex]??entry?.id;
      if(id===undefined)continue;
      const town=id==="home_base" && (building.ownerAge??1)>=4;
      const lit=id==="home_base" && !town && building.buildProgress>=SCALE;
      const dawnAge=id==="home_base" && (building.ownerAge===2||building.ownerAge===3)?building.ownerAge:1;
      const prior=this.homes[count++];
      if(prior && prior.owner===owner && prior.lit===lit && prior.town===town && prior.dawnAge===dawnAge &&
        prior.id===id && prior.tileX===tileX && prior.tileY===tileY)continue;
      const def=entry?.id===id ? entry : catalog.buildings.find(b=>b.id===id);
      this.homes[count-1]={id,owner,lit,town,dawnAge,tileX,tileY,footprintW:def?.footprintW??1,footprintH:def?.footprintH??1};
      changed=true;
    }
    if(!changed && count===this.homes.length)return;
    this.homes.length=count;
    this.towns.clear();this.dawnAges.length=0;
    for(const home of this.homes)if(home.town)this.towns.add(home.owner??0);else if(home.id==="home_base")this.dawnAges[home.owner??0]=home.dawnAge;
    this.regions=regions.slice();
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
    this.vents.length=0;
    this.clusters.clear();
    this.group.clear();
  }

  private rebuild(): void {
    this.placed=villageHutsForHomes(this.homes,this.mapView,this.homes);
    // Pick cooking fires by roof location, never camera order. Bake
    // their mouths with the very same lean, pitch and regional ridge.
    this.vents.length = 0;
    const lit = new Set(this.homes.filter(h=>h.lit).map(h=>h.owner));
    for (const hut of this.placed) {
      if (!lit.has(hut.owner)) continue;
      if (Math.sin(hut.tileX*3.91 + hut.tileY*6.84) < .32) continue;
      const roof = HOMELAND[this.regions[hut.owner ?? 0] ?? "Hearth-Timber"].hut;
      this.placeHut(hut);
      this.vents.push(new THREE.Vector3(0,roof[3]![1]+.056,0).applyMatrix4(this.dummy.matrix));
    }
    this.window.set(this.placed.map(h=>({...h,x:h.tileX+1,z:h.tileY+1})));
    this.fill(this.placed);
  }

  private placeHut(hut: VillageHut): void {
    const x=hut.tileX+1, z=hut.tileY+1;
    // Squatter family lodges and taller sleeping huts share one indexed
    // draw. The instance matrix also deforms the depth pass, so the
    // leaning crown casts exactly the same shadow as its roof.
    const shape=Math.sin(x*5.216+z*2.85);
    const pitch=Math.sin(z*4.13+x*.83);
    this.dummy.position.set(x,0,z);
    this.dummy.rotation.set(0,hut.yaw,0);
    this.dummy.scale.set(hut.scale*(.97-.071*pitch),hut.scale*(1.014+.163*pitch),hut.scale*(.984-.044*shape));
    this.dummy.updateMatrix();
    this.dummy.matrix.elements[4]=.056*shape;
    this.dummy.matrix.elements[6]=.047*pitch;
  }

  private fill(visible: readonly VillageHut[]): void {
    for(const {mesh,owners} of this.clusters.values()){
      mesh.count=0;
      owners.length=0;
    }
    for(const hut of visible){
      const owner=hut.owner??0;
      if(this.towns.has(owner))continue; // rendered with the owner’s dwellings
      const {mesh,owners}=this.cluster(this.regions[owner]??"Hearth-Timber",this.dawnAges[owner]??1);
      if(mesh.count>=MAX_HUTS)continue;
      owners.push(owner);
      this.placeHut(hut);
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
