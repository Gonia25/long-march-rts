import * as THREE from "three";

type Item = { readonly x: number; readonly z: number; readonly scale: number };
type Cell<T> = { x: number; z: number; scale: number; items: T[] };
const SIDE = 12;

interface CameraWindow {
  projection:THREE.Matrix4;
  inverse:THREE.Matrix4;
  combined:THREE.Matrix4;
  frustum:THREE.Frustum;
  planes:Float64Array;
  valid:boolean;
}
const cameraWindows=new WeakMap<THREE.Camera,CameraWindow>();
/** All static scatter batches see the same camera. Compare complete
 * matrices (not object identity) and share the exact combined frustum. */
function cameraWindow(camera:THREE.Camera):CameraWindow{
  let view=cameraWindows.get(camera);
  if(!view){
    view={projection:new THREE.Matrix4(),inverse:new THREE.Matrix4(),combined:new THREE.Matrix4(),
      frustum:new THREE.Frustum(),planes:new Float64Array(24),valid:false};
    cameraWindows.set(camera,view);
  }
  if(!view.valid||!view.projection.equals(camera.projectionMatrix)||!view.inverse.equals(camera.matrixWorldInverse)){
    view.valid=true;view.projection.copy(camera.projectionMatrix);view.inverse.copy(camera.matrixWorldInverse);
    view.combined.multiplyMatrices(view.projection,view.inverse);
    view.frustum.setFromProjectionMatrix(view.combined);
    for(let i=0;i<6;i++){
      const plane=view.frustum.planes[i]!,o=i*4;
      view.planes[o]=plane.normal.x;view.planes[o+1]=plane.normal.y;view.planes[o+2]=plane.normal.z;view.planes[o+3]=plane.constant;
    }
  }
  return view;
}
/** Identical six plane dot products to Three's intersectsSphere. */
function sphereVisible(p:Float64Array,x:number,y:number,z:number,radius:number):boolean{
  const limit=-radius;
  for(let i=0;i<24;i+=4)if(p[i]!*x+p[i+1]!*y+p[i+2]!*z+p[i+3]!<limit)return false;
  return true;
}

/**
 * An InstancedMesh's one bounding sphere otherwise covers the entire map.
 * Retain the immutable placement list while uploading only visible instances.
 * A second bound includes off-camera trees that cast shadows onto visible turf.
 */
export class ScatterWindow<T extends Item> {
  private all: readonly T[] = [];
  private cells: Cell<T>[] = [];
  private readonly visible: T[] = [];
  private readonly last = new THREE.Matrix4();

  private dirty = true;
  private unculled = false;
  private shadows = false;

  set(items: readonly T[]): void {
    // The woodland lists stay immutable until a tree is felled.
    if (this.all === items) return;
    this.all = items;
    this.dirty = true;
    this.cells.length = 0;
    if (items.length < 512) return;
    // Large maps can carry thousands of trees. Reject entire stands
    // before visiting individual crowns when the camera moves.
    const grid = new Map<number, Cell<T>>();
    for (const item of items) {
      const col = Math.floor(item.x / SIDE), row = Math.floor(item.z / SIDE);
      const key = col + row * 65536;
      let cell = grid.get(key);
      if (!cell) {
        cell = {x:(col+.5)*SIDE, z:(row+.5)*SIDE, scale:0, items:[]};
        grid.set(key,cell);
        this.cells.push(cell);
      }
      cell.items.push(item);
      cell.scale = Math.max(cell.scale,item.scale);
    }
  }

  update(camera: THREE.Camera | undefined, radius: number, height: number, shadows: boolean): readonly T[] | undefined {
    if (!camera) {
      if (!this.dirty && this.unculled) return;
      this.unculled = true;
      this.dirty = false;
      return this.all;
    }
    const view=cameraWindow(camera),planes=view.planes;
    const rebuild = this.dirty || this.unculled || shadows !== this.shadows;
    if (!rebuild && this.last.equals(view.combined)) return undefined;
    this.unculled = false;
    this.shadows = shadows;
    this.last.copy(view.combined);
    let count = 0;
    let changed = rebuild;
    this.dirty = false;
    // At ground level the furthest extent is a projected shadow plus
    // its bounding radius. Never clip a lit edge at a cell boundary.
    const reach = radius + height * (shadows ? 1.28 : .5);
    for (let k=0; k<Math.max(1,this.cells.length); k++) {
      const cell = this.cells[k];
      if (cell) {
        if(!sphereVisible(planes,cell.x,0,cell.z,SIDE*Math.SQRT1_2+.25+reach*cell.scale))continue;
      }
      for (const item of cell?.items ?? this.all) {
        const h = height * item.scale;
        const r=radius*item.scale+.25;
        if (!sphereVisible(planes,item.x,h*.5,item.z,r)) {
          if (!shadows) continue;
          // LightingRig projects away from (-.74,.66,.38).
          if(!sphereVisible(planes,item.x+.561*h,0,item.z-.288*h,r+.64*h))continue;
        }
        changed ||= this.visible[count] !== item;
        this.visible[count++] = item;
      }
    }
    changed ||= count !== this.visible.length;
    this.visible.length = count;
    return changed ? this.visible : undefined;
  }
}
