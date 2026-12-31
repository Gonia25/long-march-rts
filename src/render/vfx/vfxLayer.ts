/**
 * Age 1 battlefield VFX: fire/smoke, walk dust, projectiles, hit puffs, death fade,
 * construction scaffolds, team-color selection rings, health bars, and order markers.
 * Reads render snapshots and client selection; never mutates simulation state.
 */

import * as THREE from "three";
import { selectionBand } from "./selectionBand";
import { SCALE } from "../../sim/math/fixed";
import { teamColorRgb } from "../teamColors";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity } from "../types";
import {
  buildingCenter,
  detectDeaths,
  detectHits,
  detectSlingShots,
  slingOrigin,
  slingPose,
  swings,
  swingAt,
  wallPoint,
  type Swing,
  detectWalkDust,
  entityTile,
  isConstructing,
  projectileArc,
} from "./detect";
import { isAge1BuildingId } from "../age1/buildings";
import { Age1Clip } from "../age1/units/clips";
import { BuildingDebris } from "./debris";
import { ContactEffects, contactRadius } from "./contact";
import { ParticlePool } from "./particles";
import { isAge1RenderedUnit } from "../age1/units/meshes";
import { age1IdleSpread } from "../age1/units/spread";

const MAX_RINGS = 512;
const MAX_BARS = 512;
const MAX_MARKERS = 24;
const MAX_SCAFFOLD = 256;
const MAX_SHOTS = 64;
const MAX_GHOSTS = 48;

export interface VfxSelection {
  units: readonly number[];
  buildings: readonly number[];
}

export interface OrderMarker {
  x: number;
  z: number;
  kind: "move" | "attack";
}

interface Shot {
  alive: boolean;
  t: number;
  duration: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  stone: boolean;
  sling: boolean;
  releaseSlot: number | undefined;
  flight: import("../types").SlingRelease | undefined;
}

interface Ghost {
  alive: boolean;
  x: number;
  z: number;
  life: number;
  r: number;
  g: number;
  b: number;
}

function ringGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(0.42, 0.58, 24);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class VfxLayer {
  readonly group = new THREE.Group();
  private readonly particles: ParticlePool;
  private readonly debris: BuildingDebris;
  private readonly contacts: ContactEffects;
  private readonly arrivals = new Map<number, { x: number; z: number }>();
  private readonly rings: THREE.InstancedMesh;
  private readonly bars: THREE.InstancedMesh;
  private readonly barFill: THREE.InstancedMesh;
  private readonly heals: THREE.InstancedMesh;
  private readonly healed = new Map<number,number>();
  private readonly healBars = new Map<number,number>();
  private readonly markers: THREE.InstancedMesh;
  private readonly scaffold: THREE.InstancedMesh;
  private readonly shots: THREE.InstancedMesh;
  private readonly stoneShadows: THREE.InstancedMesh;
  private readonly ghosts: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private prev: RenderSnapshot | null = null;
  private previousTick: RenderSnapshot | null = null;
  private readonly strides = new Map<number, number>();
  private selection: VfxSelection = { units: [], buildings: [] };
  private pendingMarkers: OrderMarker[] = [];
  private liveMarkers: Array<OrderMarker & { life: number }> = [];
  private readonly shotPool: Shot[];
  private readonly ghostPool: Ghost[];
  private fireAcc = 0;
  private catalog: RenderCatalog | null = null;
  private unitRanges: number[] = [];
  private readonly lowQuality: boolean;
  private slingerIndex = -1;

  constructor(qualityLow: boolean) {
    this.lowQuality = qualityLow;
    this.particles = new ParticlePool(qualityLow ? 384 : 1024);
    this.debris=new BuildingDebris(qualityLow?64:160);
    this.contacts = new ContactEffects(this.particles, this.debris, qualityLow);
    this.group.add(this.particles.mesh,this.debris.mesh);

    this.rings = new THREE.InstancedMesh(
      ringGeometry(),
      selectionBand(),
      MAX_RINGS,
    );
    this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 3), 3);
    this.rings.frustumCulled = false;
    this.rings.count = 0;
    this.rings.renderOrder = 2;

    const barGeo = new THREE.PlaneGeometry(0.9, 0.1);
    this.bars = new THREE.InstancedMesh(
      barGeo,
      new THREE.MeshBasicMaterial({ color: 0x1a120c, depthWrite: false, side: THREE.DoubleSide }),
      MAX_BARS,
    );
    this.barFill = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.86, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false, side: THREE.DoubleSide }),
      MAX_BARS,
    );
    this.barFill.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BARS * 3), 3);
    this.bars.frustumCulled = false;
    this.barFill.frustumCulled = false;
    this.bars.count = 0;
    this.barFill.count = 0;
    this.bars.renderOrder = 5;
    this.barFill.renderOrder = 6;
    // One small green plus per active recovery. The bar supplies the depth
    // and camera-facing transform, even if the player rotates the view.
    const cross=new THREE.Shape();
    cross.moveTo(-.5,-.17);
    for(const [x,y] of [[-.17,-.17],[-.17,-.5],[.17,-.5],[.17,-.17],[.5,-.17],[.5,.17],
      [.17,.17],[.17,.5],[-.17,.5],[-.17,.17],[-.5,.17]] as const) cross.lineTo(x,y);
    cross.closePath();
    this.heals=new THREE.InstancedMesh(new THREE.ShapeGeometry(cross),
      new THREE.MeshBasicMaterial({color:0x79ffad,depthWrite:false,transparent:true,opacity:.94}),32);
    this.heals.name="Shaman care";
    this.heals.frustumCulled=false;
    this.heals.count=0;
    this.heals.renderOrder=7;

    this.markers = new THREE.InstancedMesh(
      ringGeometry(),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
      MAX_MARKERS,
    );
    this.markers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MARKERS * 3), 3);
    this.markers.frustumCulled = false;
    this.markers.count = 0;

    this.scaffold = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.08, 1.1, 0.08),
      new THREE.MeshLambertMaterial({ color: 0x8a5a32 }),
      MAX_SCAFFOLD,
    );
    this.scaffold.frustumCulled = false;
    this.scaffold.count = 0;

    this.shots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.12, 6, 5),
      new THREE.MeshLambertMaterial({ color: 0xcbb998, flatShading: true }),
      MAX_SHOTS,
    );
    // A flat, soft shadow makes a fast moving sling stone readable against
    // grass. Only pay for the extra batch while a projectile is in flight.
    this.stoneShadows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
      new THREE.ShaderMaterial({
        transparent:true, depthWrite:false,
        vertexShader:`
          varying vec2 tex;
          void main(){
            tex = uv * 2. - 1.;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec2 tex;
          void main(){
            gl_FragColor = vec4(.018,.012,.007, .42 * (1. - smoothstep(.08,1.,dot(tex,tex))));
            #include <colorspace_fragment>
          }`,
      }),MAX_SHOTS);
    this.stoneShadows.name="Projectile shadows";
    this.stoneShadows.frustumCulled=false;
    this.stoneShadows.count=0;
    this.shots.frustumCulled = false;
    this.shots.count = 0;

    this.ghosts = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.7, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
      MAX_GHOSTS,
    );
    this.ghosts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GHOSTS * 3), 3);
    this.ghosts.frustumCulled = false;
    this.ghosts.count = 0;

    this.group.add(this.rings, this.bars, this.barFill, this.heals, this.markers, this.scaffold, this.shots, this.stoneShadows, this.ghosts);

    this.shotPool = Array.from({ length: MAX_SHOTS }, () => ({
      alive: false,
      t: 0,
      duration: 0.45,
      fromX: 0,
      fromZ: 0,
      toX: 0,
      toZ: 0,
      stone: false,
      sling: false,
      releaseSlot: undefined,
      flight:undefined,
    }));
    this.ghostPool = Array.from({ length: MAX_GHOSTS }, () => ({
      alive: false,
      x: 0,
      z: 0,
      life: 0,
      r: 1,
      g: 1,
      b: 1,
    }));
  }

  setCatalog(catalog: RenderCatalog): void {
    this.catalog = catalog;
    this.slingerIndex = catalog.unitIdByTypeIndex.indexOf("rock_slinger");
  }

  setUnitRanges(ranges: readonly number[]): void {
    this.unitRanges = [...ranges];
  }

  setSelection(selection: VfxSelection): void {
    this.selection = selection;
  }

  pushMarker(marker: OrderMarker): void {
    this.pendingMarkers.push(marker);
  }

  /** A time jump is not a simultaneous death or impact for every missing unit. */
  resetPlayback():void {
    this.prev=this.previousTick=null;
    this.contacts.clear();
    this.arrivals.clear();
    this.strides.clear();this.healed.clear();this.healBars.clear();
    this.pendingMarkers.length=this.liveMarkers.length=0;
    for(const shot of this.shotPool)shot.alive=false;
    for(const ghost of this.ghostPool)ghost.alive=false;
    this.fireAcc=0;
    this.particles.step(30);
    this.debris.step(30);
  }

  ingest(snapshot: RenderSnapshot,draw=true): void {
    const catalog = this.catalog;
    const ranges =
      this.unitRanges.length > 0
        ? this.unitRanges
        : catalog === null
          ? []
          : catalog.units.map((unit) => (/sling|bow|shaman|caller|galley/i.test(unit.id) ? 5.5 : 1));

    if (this.previousTick && snapshot.tick < this.previousTick.tick) this.resetPlayback();
    const tickChanged = this.prev === null || this.prev.tick !== snapshot.tick;
    if (tickChanged) {
      // Retire stones at the authoritative tick, before processing damage.
      // The target might have died early or disappeared into fog.
      this.arrivals.clear();
      for (const shot of this.shotPool) {
        const flight = shot.flight;
        if (!shot.alive || !flight) continue;
        if (snapshot.tick >= flight.due) {
          this.arrivals.set(flight.building ? -1 - flight.target : flight.target, { x: shot.fromX, z: shot.fromZ });
          shot.alive = false;
        } else if (!(flight.building ? snapshot.buildings : snapshot.entities).some(t => t.slot === flight.target)) {
          shot.alive = false;
        }
      }
      const strikes = swings(this.previousTick, snapshot, ranges, this.slingerIndex);
      if (this.previousTick) this.buildingWork(this.previousTick, snapshot, strikes);
      const slingTargets = new Set<number>();
      const offset = (e: SnapshotEntity) => age1IdleSpread(catalog?.unitIdByTypeIndex[e.typeIndex] ?? "",
        e.slot, e.orderType ?? 0, e.animBits ?? 0);
      for (const shot of detectSlingShots(this.previousTick, snapshot, this.slingerIndex,catalog?.buildings)) {
        const shift = offset(shot.from);
        const destination = shot.victim ? offset(shot.victim) : undefined;
        const origin = slingOrigin(shot.from.posX / SCALE + shift.dx,
          shot.from.posY / SCALE + shift.dz, shot.from.facing / SCALE);
        this.spawnShot(origin.x, origin.z, shot.x + (destination?.dx ?? 0), shot.z + (destination?.dz ?? 0), true, shot.from.slot,shot.flight);
        if (!shot.flight && shot.victim) slingTargets.add(shot.victim.slot);
      }
      for (const hit of detectHits(this.previousTick, snapshot, ranges, strikes)) {
        if (slingTargets.has(hit.target.slot)) continue;
        const shift = offset(hit.target);
        const x = hit.x + shift.dx, z = hit.z + shift.dz;
        const stone = this.arrivals.get(hit.target.slot);
        const source = catalog?.unitIdByTypeIndex[hit.sourceType];
        const cart = catalog?.unitIdByTypeIndex[hit.target.typeIndex] === "spiked_ram_cart";
        this.contacts.strike(x, z, hit.x - (stone?.x ?? hit.fromX), hit.z - (stone?.z ?? hit.fromZ),
          snapshot.tick + hit.target.slot * 37, cart, !!stone, source === "spiked_ram_cart" || source === "hero_a1");
        // Keep the generic ranged fallback for later ages. A nearby shaman
        // or unfired sling is not evidence that a stone was launched.
        if (!stone && hit.ranged && hit.sourceType !== this.slingerIndex &&
          catalog?.unitIdByTypeIndex[hit.sourceType] !== "hearth_shaman") this.spawnShot(hit.fromX, hit.fromZ, x, z, true);
      }
      for (const death of detectDeaths(this.previousTick, snapshot)) {
        const id = catalog?.unitIdByTypeIndex[death.typeIndex] ?? catalog?.units[death.typeIndex]?.id;
        if (!id || !isAge1RenderedUnit(id)) {
          this.particles.spawn("dust", death.x, .15, death.z, 3, .45);
          this.spawnGhost(death.x, death.z, death.owner);
          continue;
        }
        const shift = offset(death.entity);
        const x = death.x + shift.dx, z = death.z + shift.dz;
        const cart = id === "spiked_ram_cart";
        const seed = snapshot.tick + death.entity.slot * 37;
        const stone = this.arrivals.get(death.entity.slot);
        const source = stone ?? swingAt(strikes, death.owner, death.x, death.z);
        if (!slingTargets.has(death.entity.slot)) {
          this.contacts.strike(x, z, death.x - (source?.x ?? death.x), death.z - (source?.z ?? death.z),
            seed, cart, !!stone, true);
        }
        this.contacts.fall(death.entity, x, z, cart, seed);
      }
      // Compare worker poses only, never the interpolated subframes between them.
      const dust = detectWalkDust(this.previousTick, snapshot, this.strides, this.lowQuality ? 1.55 : 0.775);
      for (const step of dust) this.particles.spawn("dust", step.x, 0.11, step.z, 1, 0.12);
      this.previousTick = snapshot;
    }

    this.prev = snapshot;
    if(draw) this.rebuildOverlays(snapshot);
  }

  showSigns(on:boolean):void {
    for(const mesh of [this.rings,this.bars,this.barFill,this.markers,this.heals]){
      mesh.visible=on&&mesh.count>0;
    }
  }

  update(dtMs: number, camera: THREE.Camera): void {
    const dt = dtMs / 1000;
    this.fireAcc += dt;
    const snap = this.prev;
    if (snap !== null && this.fireAcc >= (this.lowQuality ? 0.12 : 0.06)) {
      this.fireAcc = 0;
      this.emitAmbient(snap);
    }
    this.contacts.step(dt);
    this.stepShots(dt);
    this.particles.step(dt);
    this.debris.step(dt);
    this.stepGhosts(dt);
    this.stepMarkers(dt);
    this.faceBars(camera);
  }

  dispose(): void {
    this.particles.dispose();
    this.debris.dispose();
    for (const mesh of [this.rings, this.bars, this.barFill, this.heals, this.markers, this.scaffold, this.shots, this.stoneShadows, this.ghosts]) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }

  liveParticleCount(): number {
    return this.particles.liveCount();
  }

  private buildingWork(before: RenderSnapshot, now: RenderSnapshot, strikes: readonly Swing[]):void{
    const catalog=this.catalog;
    if(!catalog) return;
    const buildings=new Map(now.buildings.map(b=>[b.slot,b]));
    for(const old of before.buildings) {
      const current=buildings.get(old.slot);
      const destroyed=!current && now.destroyedBuildings?.has(old.slot);
      if(!destroyed && (!current || (current.hp===old.hp && old.buildProgress===current.buildProgress)))continue;
      const def=catalog.buildings[old.typeIndex];
      const width=def?.footprintW??2,depth=def?.footprintH??2;
      const {x,z}=buildingCenter(old,width,depth);
      const r=.5*Math.max(width,depth);
      if(destroyed){
        const seed=now.tick+old.slot*37;
        this.debris.collapse(x,z,r,seed);
        for(let i=0;i<6;i++) {
          const a=i*Math.PI/3,px=x+Math.sin(a)*r*.58,pz=z+Math.cos(a)*r*.58;
          this.particles.spawn("dust",px,.07,pz,3,r);
          this.particles.spawn("smoke",px,.24,pz,2,.61);
          this.particles.spawn("splinter",px,.47,pz,2,.7);
          if(!this.lowQuality)this.particles.spawn("ember",px,.37,pz,1,.48);
        }
      } else if(current) {
        const a=old.slot*.8+now.tick*1.41;
        const px=x+Math.sin(a)*width*.46,pz=z+Math.cos(a)*depth*.46;
        if (current.hp < old.hp && current.hpMax === old.hpMax && current.owner === old.owner && current.typeIndex === old.typeIndex) {
          const stone = this.arrivals.get(-1 - old.slot);
          const swing = swingAt(strikes, old.owner, old.tileX, old.tileY, width, depth);
          const ram = swing && catalog.unitIdByTypeIndex[swing.source.typeIndex] === "spiked_ram_cart";
          const seed = now.tick + old.slot * 37;
          if (ram && swing) {
            // The collision box starts under the cart's hood. The authored
            // spike extends to 1.84 tiles at contact, its collar to 1.45.
            const e = swing.source;
            const shift = age1IdleSpread("spiked_ram_cart", e.slot, e.orderType ?? 0, e.animBits ?? 0);
            this.contacts.timber(swing.x + shift.dx + 1.52 * swing.dx, swing.z + shift.dz + 1.52 * swing.dz,
              -swing.dx, -swing.dz, seed, true, false);
          } else {
            const source = stone ?? swing;
            const wall = source ? wallPoint(source.x, source.z, old, width, depth) : { x: px, z: pz };
            this.contacts.timber(wall.x, wall.z, source ? source.x - wall.x : px - x,
              source ? source.z - wall.z : pz - z, seed, false, !!stone);
          }
        }
        if(isConstructing(old) && current.buildProgress>old.buildProgress) {
          if(!isConstructing(current)) {
            this.particles.spawn("dust",x,.09,z,12,r*2.15);
          } else if((now.tick+old.slot)%(this.lowQuality?6:3)===0) {
            this.particles.spawn("dust",px,.10,pz,2,.45);
            this.particles.spawn("splinter",px,.30,pz,1,.24);
          }
        }
      }
    }
    // HP recovery is authoritative. A nearby shaman provides context, a
    // friendly unit merely standing beside a priest does not light up.
    for(const [slot,tick] of this.healed) if(now.tick-tick>14)this.healed.delete(slot);
    const healers=now.entities.filter(e=>catalog.unitIdByTypeIndex[e.typeIndex]==="hearth_shaman");
    if(!healers.length)return;
    const allied=new Map(before.entities.map(e=>[e.slot,e]));
    for(const e of now.entities) {
      const old=allied.get(e.slot);
      if(!old || old.typeIndex!==e.typeIndex || old.owner!==e.owner || e.hp<=old.hp) continue;
      const p=entityTile(e);
      if(healers.some(h=>h.slot!==e.slot && h.owner===e.owner && (h.posX-e.posX)**2+(h.posY-e.posY)**2<=(SCALE*7.6)**2)) {
        const last=this.healed.get(e.slot);
        if(last===undefined || now.tick-last>=8) {
          this.healed.set(e.slot,now.tick);
          this.particles.spawn("heal",p.x,1.1,p.z,this.lowQuality?1:3,.52);
        }
      }
    }
  }

  private emitAmbient(snapshot: RenderSnapshot): void {
    const catalog = this.catalog;
    for (const building of snapshot.buildings) {
      const id = catalog?.buildingIdByTypeIndex[building.typeIndex] ?? catalog?.buildings[building.typeIndex]?.id;
      const def = catalog?.buildings.find((b) => b.id === id);
      const pose = buildingCenter(building, def?.footprintW ?? 2, def?.footprintH ?? 2);
      // The Hearth already has a vent plume and doorway fire. Save the
      // particle budget for the construction perimeter and actual damage.
      const ratio = building.hpMax <= 0 ? 1 : building.hp / building.hpMax;
      if (ratio < .45 && !isConstructing(building)) {
        const extent=Math.max(1,def?.footprintW??1);
        const x=pose.x+extent*.21, z=pose.z-extent*.10;
        if (!id || !isAge1BuildingId(id)) {
          this.particles.spawn("fire",x,.56+extent*.29,z,2,.48);
          this.particles.spawn("smoke",x,.87+extent*.37,z,2,.35);
        }
        if(!this.lowQuality)this.particles.spawn("ember",x,.83+extent*.36,z,1,.64);
      }
    }
  }

  private rebuildOverlays(snapshot: RenderSnapshot): void {
    const selectedUnits = new Set(this.selection.units);
    const selectedBuildings = new Set(this.selection.buildings);
    let ringN = 0;
    let barN = 0;
    this.healBars.clear();
    const catalog = this.catalog;

    for (const entity of snapshot.entities) {
      const pose = entityTile(entity);
      const unitId = catalog?.unitIdByTypeIndex[entity.typeIndex] ?? catalog?.units[entity.typeIndex]?.id ?? "";
      const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
      const selected = selectedUnits.has(entity.slot);
      if (selected && ringN < MAX_RINGS) {
        this.dummy.position.set(pose.x + spread.dx, 0.04, pose.z + spread.dz);
        this.dummy.rotation.set(0, 0, 0);
        const span=unitId==="spiked_ram_cart"?1.8:1;
        this.dummy.scale.set(span, 1, span);
        this.dummy.updateMatrix();
        this.rings.setMatrixAt(ringN, this.dummy.matrix);
        const rgb = teamColorRgb(entity.owner);
        this.color.setRGB(rgb.r, rgb.g, rgb.b);
        this.rings.setColorAt(ringN, this.color);
        ringN += 1;
      }
      const healed=this.healed.get(entity.slot);
      if ((selected || entity.hp < entity.hpMax || healed!==undefined) && barN < MAX_BARS) {
        if(healed!==undefined)this.healBars.set(barN,Math.max(0,snapshot.tick-healed));
        const height = unitId === "spiked_ram_cart" ? 1.5 : isAge1RenderedUnit(unitId) ? 1.96 : 1.15;
        this.writeBar(barN, pose.x + spread.dx, height, pose.z + spread.dz, entity.hp, entity.hpMax);
        barN += 1;
      }
    }

    let scaffoldN = 0;
    for (const building of snapshot.buildings) {
      const id = catalog?.buildingIdByTypeIndex[building.typeIndex] ?? catalog?.buildings[building.typeIndex]?.id;
      const def = catalog?.buildings.find((b) => b.id === id);
      const fw = def?.footprintW ?? 2;
      const fh = def?.footprintH ?? 2;
      const pose = buildingCenter(building, fw, fh);
      const selected = selectedBuildings.has(building.slot);
      if (selected && ringN < MAX_RINGS) {
        this.dummy.position.set(pose.x, 0.05, pose.z);
        this.dummy.scale.set(Math.max(fw, fh) * 0.85, 1, Math.max(fw, fh) * 0.85);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.rings.setMatrixAt(ringN, this.dummy.matrix);
        const rgb = teamColorRgb(building.owner);
        this.color.setRGB(rgb.r, rgb.g, rgb.b);
        this.rings.setColorAt(ringN, this.color);
        ringN += 1;
      }
      if ((selected || building.hp < building.hpMax) && barN < MAX_BARS) {
        // Keep the meter just clear of the roof as the structure rises.
        const height=id==="home_base"?4.4:id==="farm_plot"?.9:Math.min(3.55,1.05+Math.max(fw,fh)*.5);
        this.writeBar(barN,pose.x,.46+height*Math.min(1,building.buildProgress/SCALE),pose.z,building.hp,building.hpMax);
        barN += 1;
      }
      if (isConstructing(building) && scaffoldN + 4 <= MAX_SCAFFOLD) {
        const posts = [
          [building.tileX + 0.15, building.tileY + 0.15],
          [building.tileX + fw - 0.15, building.tileY + 0.15],
          [building.tileX + 0.15, building.tileY + fh - 0.15],
          [building.tileX + fw - 0.15, building.tileY + fh - 0.15],
        ] as const;
        const rise = 0.35 + 0.65 * Math.min(1, building.buildProgress / SCALE);
        for (const post of posts) {
          this.dummy.position.set(post[0], rise * 0.55, post[1]);
          this.dummy.scale.set(1, rise, 1);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.updateMatrix();
          this.scaffold.setMatrixAt(scaffoldN, this.dummy.matrix);
          scaffoldN += 1;
        }
      }
    }

    this.rings.count = ringN;
    this.rings.visible = ringN > 0;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor !== null) this.rings.instanceColor.needsUpdate = true;
    this.bars.count = barN;
    this.barFill.count = barN;
    this.bars.visible = barN > 0;
    this.barFill.visible = barN > 0;
    this.bars.instanceMatrix.needsUpdate = true;
    this.barFill.instanceMatrix.needsUpdate = true;
    if (this.barFill.instanceColor !== null) this.barFill.instanceColor.needsUpdate = true;
    this.scaffold.count = scaffoldN;
    this.scaffold.visible = scaffoldN > 0;
    this.scaffold.instanceMatrix.needsUpdate = true;
  }

  private writeBar(index: number, x: number, y: number, z: number, hp: number, hpMax: number): void {
    const ratio = hpMax <= 0 ? 0 : Math.max(0, Math.min(1, hp / hpMax));
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.bars.setMatrixAt(index, this.dummy.matrix);
    this.dummy.position.set(x - 0.43 * (1 - ratio), y, z + 0.01);
    this.dummy.scale.set(Math.max(0.04, ratio), 1, 1);
    this.dummy.updateMatrix();
    this.barFill.setMatrixAt(index, this.dummy.matrix);
    if (ratio > 0.55) this.color.setRGB(0.35, 0.78, 0.32);
    else if (ratio > 0.28) this.color.setRGB(0.9, 0.72, 0.22);
    else this.color.setRGB(0.82, 0.22, 0.18);
    this.barFill.setColorAt(index, this.color);
  }

  private faceBars(camera: THREE.Camera): void {
    this.heals.count=0;
    // Local right must remain parallel to the screen, even during map yaw.
    for (let i = 0; i < this.bars.count; i++) {
      this.barFill.getMatrixAt(i, this.dummy.matrix);
      const ratio = Math.hypot(this.dummy.matrix.elements[0]!, this.dummy.matrix.elements[1]!, this.dummy.matrix.elements[2]!);
      this.bars.getMatrixAt(i, this.dummy.matrix);
      this.dummy.position.setFromMatrixPosition(this.dummy.matrix);
      this.dummy.quaternion.copy(camera.quaternion);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.bars.setMatrixAt(i, this.dummy.matrix);
      const age=this.healBars.get(i);
      if(age!==undefined && this.heals.count<32) {
        this.dummy.translateX(.59);
        this.dummy.translateY(age*.009);
        this.dummy.scale.setScalar(.28-.005*age);
        this.dummy.updateMatrix();
        this.heals.setMatrixAt(this.heals.count++,this.dummy.matrix);
        this.bars.getMatrixAt(i,this.dummy.matrix);
        this.dummy.position.setFromMatrixPosition(this.dummy.matrix);
        this.dummy.scale.setScalar(1);
      }
      this.dummy.translateX(-.43 * (1 - ratio));
      this.dummy.translateZ(.012);
      this.dummy.scale.x = ratio;
      this.dummy.updateMatrix();
      this.barFill.setMatrixAt(i, this.dummy.matrix);
    }
    this.heals.visible=this.heals.count>0;
    for (const mesh of [this.bars, this.barFill, this.heals]) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  timberImpact(x:number,z:number):void {
    this.particles.spawn("dust",x,.075,z,this.lowQuality?3:9,.95);
    this.particles.spawn("splinter",x,.36,z,this.lowQuality?2:6,.65);
  }

  workImpact(clip: Age1Clip, x: number, z: number): void {
    if (clip === Age1Clip.Water) {
      this.particles.spawn("droplet", x, .15, z, this.lowQuality ? 3 : 7, .23);
      return;
    }
    if (clip === Age1Clip.Hunt) this.particles.spawn("chaff", x, .42, z, this.lowQuality ? 1 : 3, .19);
    else if (clip !== Age1Clip.Mine && clip !== Age1Clip.Chop && clip !== Age1Clip.Build) return;
    if (clip === Age1Clip.Chop) this.particles.spawn("splinter",x,.59,z,this.lowQuality?1:3,.12);
    if (clip === Age1Clip.Mine) this.particles.spawn("spark", x, .38, z, this.lowQuality ? 1 : 3, .11);
    this.particles.spawn("dust", x, .11, z, this.lowQuality ? 1 : 2, .14);
  }

  private spawnShot(fromX: number, fromZ: number, toX: number, toZ: number, stone: boolean, releaseSlot?: number, flight?:import("../types").SlingRelease): void {
    const slot = this.shotPool.find((shot) => !shot.alive) ?? this.shotPool[0];
    if (slot === undefined) return;
    slot.alive = true;
    slot.t = 0;
    const distance = Math.hypot(toX - fromX, toZ - fromZ);
    slot.sling = releaseSlot !== undefined;
    slot.flight=flight;
    slot.duration = flight ? (flight.due-flight.tick)/20 : slot.sling ? .075 + .027 * distance : .38 + .04 * distance;
    slot.releaseSlot = releaseSlot;
    slot.fromX = fromX;
    slot.fromZ = fromZ;
    slot.toX = toX;
    slot.toZ = toZ;
    slot.stone = stone;
  }

  private stepShots(dt: number): void {
    let n = 0;
    for (const shot of this.shotPool) {
      if (!shot.alive) continue;
      // The visible pose may be interpolated behind the worker tick. Launch
      // from that pose exactly once, including on slow displays.
      if (shot.releaseSlot !== undefined) {
        const from = this.prev?.entities.find(e => e.slot === shot.releaseSlot);
        if (from && from.typeIndex === this.slingerIndex) {
          const shift = age1IdleSpread("rock_slinger", from.slot, from.orderType ?? 0, from.animBits ?? 0);
          const origin = slingOrigin(from.posX / SCALE + shift.dx, from.posY / SCALE + shift.dz, from.facing / SCALE);
          shot.fromX = origin.x;
          shot.fromZ = origin.z;
        }
        shot.releaseSlot = undefined;
      } else shot.t += dt / shot.duration;
      const flight=shot.flight;
      if (flight && this.prev) {
        const ticks=flight.due-flight.tick;
        const age=this.prev.tick-flight.tick;
        // Interpolate up to the next tick. Pause, fast game speed and late
        // frames all converge on the authoritative impact, never before it.
        shot.t=Math.max(age/ticks,Math.min(shot.t,(age+.999)/ticks));
        const victim=!flight.building && this.prev.entities.find(e=>e.slot===flight.target);
        if(victim) {
          const id = this.catalog?.unitIdByTypeIndex[victim.typeIndex] ?? "";
          const shift = age1IdleSpread(id, victim.slot, victim.orderType ?? 0, victim.animBits ?? 0);
          const dx = victim.posX / SCALE - shot.fromX, dz = victim.posY / SCALE - shot.fromZ;
          // Aim at the tunic or shield where the confirmed burst appears.
          const fraction = Math.min(.8, contactRadius(id === "spiked_ram_cart") / (Math.hypot(dx, dz) || 1));
          shot.toX = victim.posX / SCALE + shift.dx - dx * fraction;
          shot.toZ = victim.posY / SCALE + shift.dz - dz * fraction;
        }
      }
      if (shot.t >= 1) {
        shot.alive = false;
        // Unannotated recordings inferred this cast from an earlier HP loss.
        if (!flight && shot.sling) this.contacts.strike(shot.toX, shot.toZ, shot.toX - shot.fromX,
          shot.toZ - shot.fromZ, this.prev?.tick ?? 0, false, true, false);
        else if (!flight) this.particles.spawn("dust", shot.toX, 0.2, shot.toZ, 3, 0.25);
        continue;
      }
      const pose = shot.sling ? slingPose(shot.t, shot.fromX, shot.fromZ, shot.toX, shot.toZ, .88)
        : projectileArc(shot.t, shot.fromX, shot.fromZ, shot.toX, shot.toZ, shot.stone ? 1.4 : .9);
      if (shot.sling && shot.t > 0) {
        const tail = slingPose(shot.t - .12, shot.fromX, shot.fromZ, shot.toX, shot.toZ, .88);
        this.particles.trace(pose, tail);
      }
      this.dummy.position.set(pose.x, pose.y, pose.z);
      if (shot.sling) this.dummy.scale.set(.75, .65, .69);
      else this.dummy.scale.setScalar(shot.stone ? 0.7 : 1.1);
      this.dummy.rotation.set(shot.t * 6, shot.t * 4, 0);
      this.dummy.updateMatrix();
      this.shots.setMatrixAt(n, this.dummy.matrix);
      this.dummy.position.set(pose.x + pose.y * .18, .04, pose.z - pose.y * .12);
      this.dummy.rotation.set(0,0,0);
      const width = .20 + pose.y * .07;
      this.dummy.scale.set(width,1,width);
      this.dummy.updateMatrix();
      this.stoneShadows.setMatrixAt(n,this.dummy.matrix);
      n += 1;
    }
    for (const mesh of [this.shots, this.stoneShadows]) {
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, n * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private spawnGhost(x: number, z: number, owner: number): void {
    const slot = this.ghostPool.find((ghost) => !ghost.alive) ?? this.ghostPool[0];
    if (slot === undefined) return;
    const rgb = teamColorRgb(owner);
    slot.alive = true;
    slot.x = x;
    slot.z = z;
    slot.life = 0.7;
    slot.r = rgb.r;
    slot.g = rgb.g;
    slot.b = rgb.b;
  }

  private stepGhosts(dt: number): void {
    let n = 0;
    for (const ghost of this.ghostPool) {
      if (!ghost.alive) continue;
      ghost.life -= dt;
      if (ghost.life <= 0) {
        ghost.alive = false;
        continue;
      }
      const fade = ghost.life / 0.7;
      this.dummy.position.set(ghost.x, 0.35 * fade, ghost.z);
      this.dummy.scale.set(1, fade, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.ghosts.setMatrixAt(n, this.dummy.matrix);
      this.color.setRGB(ghost.r * fade, ghost.g * fade, ghost.b * fade);
      this.ghosts.setColorAt(n, this.color);
      n += 1;
    }
    this.ghosts.count = n;
    this.ghosts.visible = n > 0;
    this.ghosts.instanceMatrix.needsUpdate = true;
    if (this.ghosts.instanceColor !== null) this.ghosts.instanceColor.needsUpdate = true;
  }

  private stepMarkers(dt: number): void {
    for (const marker of this.pendingMarkers) {
      this.liveMarkers.push({ ...marker, life: 0.85 });
    }
    this.pendingMarkers = [];
    this.liveMarkers = this.liveMarkers.filter((marker) => {
      marker.life -= dt;
      return marker.life > 0;
    });
    let n = 0;
    for (const marker of this.liveMarkers) {
      if (n >= MAX_MARKERS) break;
      const pulse = 0.8 + (1 - marker.life / 0.85) * 0.7;
      this.dummy.position.set(marker.x, 0.06, marker.z);
      this.dummy.scale.set(pulse, 1, pulse);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.markers.setMatrixAt(n, this.dummy.matrix);
      if (marker.kind === "attack") this.color.setRGB(0.9, 0.25, 0.18);
      else this.color.setRGB(0.35, 0.85, 0.4);
      this.markers.setColorAt(n, this.color);
      n += 1;
    }
    this.markers.count = n;
    this.markers.visible = n > 0;
    this.markers.instanceMatrix.needsUpdate = true;
    if (this.markers.instanceColor !== null) this.markers.instanceColor.needsUpdate = true;
  }
}
