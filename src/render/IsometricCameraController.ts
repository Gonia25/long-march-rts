/**
 * Classic 45° isometric camera. Pitch and zoom clamps are loaded from
 * `/data/controls.json` (`pitch_deg`, `zoom_min_tiles` .. `zoom_max_tiles`).
 */

import * as THREE from "three";
import type { CameraConfig, NdcPoint, WorldHit } from "./types";

const DEFAULT_YAW_DEG = 45;
const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class IsometricCameraController {
  readonly camera: THREE.OrthographicCamera;
  readonly config: CameraConfig;

  private zoomTiles: number;
  private photoPitch:number|undefined;
  private yawDeg: number;
  private targetX: number;
  private targetZ: number;
  private aspect: number;
  private viewWidth: number;
  private viewHeight: number;
  private bounds: {width: number; height: number} | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private readonly projected = new THREE.Vector3();

  constructor(config: CameraConfig, viewWidth: number, viewHeight: number) {
    this.config = config;
    this.zoomTiles = config.zoomDefaultTiles;
    this.yawDeg = DEFAULT_YAW_DEG;
    this.targetX = 0;
    this.targetZ = 0;
    this.viewWidth = Math.max(1, viewWidth);
    this.viewHeight = Math.max(1, viewHeight);
    this.aspect = this.viewWidth / this.viewHeight;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000);
    this.syncCamera();
  }

  getZoomTiles(): number {
    return this.zoomTiles;
  }

  getYawDeg(): number {
    return this.yawDeg;
  }

  getTarget(): { x: number; z: number } {
    return { x: this.targetX, z: this.targetZ };
  }

  getViewSize(): { width: number; height: number } {
    return { width: this.viewWidth, height: this.viewHeight };
  }

  setViewSize(width: number, height: number): void {
    this.viewWidth = Math.max(1, width);
    this.viewHeight = Math.max(1, height);
    this.aspect = this.viewWidth / this.viewHeight;
    this.syncCamera();
  }

  /** A paused local inspection never changes the match camera limits. */
  portraitPitch(degrees?:number):void {
    this.photoPitch=degrees===undefined||!Number.isFinite(degrees)?undefined:Math.min(64,Math.max(28,degrees));
    this.zoomTiles=this.clampZoom(this.zoomTiles);
    this.syncCamera();
  }

  getPitchDeg():number{return this.photoPitch??this.config.pitchDeg;}

  clampZoom(tiles: number): number {
    if (!Number.isFinite(tiles)) return this.config.zoomDefaultTiles;
    return Math.min(this.config.zoomMaxTiles, Math.max(this.photoPitch===undefined?this.config.zoomMinTiles:7, tiles));
  }

  setZoomTiles(tiles: number): void {
    this.zoomTiles = this.clampZoom(tiles);
    this.syncCamera();
  }

  zoomBy(deltaTiles: number): void {
    this.setZoomTiles(this.zoomTiles + deltaTiles);
  }

  pan(dxWorld: number, dzWorld: number): void {
    this.targetX += dxWorld;
    this.targetZ += dzWorld;
    this.syncCamera();
  }

  panScreen(dxPx: number, dyPx: number): void {
    const worldPerPixel = this.zoomTiles / this.viewWidth;
    const yaw = THREE.MathUtils.degToRad(this.yawDeg);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const rightX = cos;
    const rightZ = -sin;
    const forwardX = sin;
    const forwardZ = cos;
    // A downward screen drag carries the ground downward. The projected
    // depth axis is foreshortened by the sine of the camera pitch.
    const depth = dyPx / Math.max(.1, Math.sin(THREE.MathUtils.degToRad(this.getPitchDeg())));
    this.targetX -= (dxPx * rightX + depth * forwardX) * worldPerPixel;
    this.targetZ -= (dxPx * rightZ + depth * forwardZ) * worldPerPixel;
    this.syncCamera();
  }

  jumpToWorld(x: number, z: number): void {
    this.targetX = x;
    this.targetZ = z;
    this.syncCamera();
  }

  setYawDeg(yawDeg: number): void {
    this.yawDeg = ((yawDeg % 360) + 360) % 360;
    this.syncCamera();
  }

  rotateBy(deltaDeg: number): void {
    this.setYawDeg(this.yawDeg + deltaDeg);
  }

  resetNorth(): void {
    this.yawDeg = DEFAULT_YAW_DEG;
    this.syncCamera();
  }

  worldToNdc(x: number, y: number, z: number): NdcPoint {
    this.projected.set(x, y, z).project(this.camera);
    return { x: this.projected.x, y: this.projected.y };
  }

  worldToScreen(x: number, y: number, z: number): { x: number; y: number } {
    const ndc = this.worldToNdc(x, y, z);
    return {
      x: (ndc.x * 0.5 + 0.5) * this.viewWidth,
      y: (-ndc.y * 0.5 + 0.5) * this.viewHeight,
    };
  }

  pickWorld(ndc: NdcPoint): WorldHit | null {
    this.ndc.set(ndc.x, ndc.y);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(GROUND_PLANE, this.hit);
    if (hit === null) return null;
    return {
      x: hit.x,
      z: hit.z,
      tileX: Math.floor(hit.x),
      tileY: Math.floor(hit.z),
    };
  }

  pickWorldTile(ndc: NdcPoint): { tileX: number; tileY: number } | null {
    const hit = this.pickWorld(ndc);
    if (hit === null) return null;
    return { tileX: hit.tileX, tileY: hit.tileY };
  }

  setBounds(width: number, height: number): void {
    this.bounds = {width, height};
    this.syncCamera();
  }

  private footprint:Array<{x:number;y:number}>|undefined;

  /** Exact projected camera footprint. The minimap canvas clips edges at the map border. */
  groundCorners(): Array<{x:number; y:number}> {
    if(this.footprint)return this.footprint;
    const corners = [];
    for (const [x,y] of [[-1,1],[1,1],[1,-1],[-1,-1]] as const) {
      const p = this.pickWorld({x,y});
      if (p) corners.push({x:p.x,y:p.z});
    }
    this.footprint=corners;
    return corners;
  }

  private syncCamera(): void {
    this.footprint=undefined;
    if (this.bounds) {
      this.targetX = THREE.MathUtils.clamp(this.targetX, 0, this.bounds.width);
      this.targetZ = THREE.MathUtils.clamp(this.targetZ, 0, this.bounds.height);
    }
    const halfW = this.zoomTiles * 0.5;
    const halfH = halfW / this.aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.near = 0.1;
    this.camera.far = 4000;
    this.camera.updateProjectionMatrix();

    const pitch = THREE.MathUtils.degToRad(this.getPitchDeg());
    const yaw = THREE.MathUtils.degToRad(this.yawDeg);
    const distance = Math.max(80, this.zoomTiles * 2.4);
    const horiz = Math.cos(pitch) * distance;
    const height = Math.sin(pitch) * distance;
    this.camera.position.set(
      this.targetX + Math.sin(yaw) * horiz,
      height,
      this.targetZ + Math.cos(yaw) * horiz,
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.targetX, 0, this.targetZ);
    this.camera.updateMatrixWorld(true);
  }
}
