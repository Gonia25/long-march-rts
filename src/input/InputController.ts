/**
 * Touch-first + PC mouse/keyboard controller.
 * Bindings, timings, zoom bounds, and filter names come from `/data/controls.json`.
 * Emits lockstep `PlayerCommand[]`; selection and camera stay client-side.
 */

import { trainsHere,footSoldier,fortCapacity } from "../sim/data/forts";
import { homeOrderSelection } from "./homeOrders";
import { productionBatch,fairProductionOrder,refundableTails,reserveProjectedTraining,type TrainingProjection } from "./productionBatch";
import { availableMercenaries } from "../sim/data/mercenaryRoster";
import type { DataRegistry } from "../sim/data/registry";
import type { PlayerCommand } from "../sim/types";
import { isHerdSite } from "../sim/world/siteDisplay";
import { clampZoomTiles, loadControlsConfig, type ControlsConfig } from "./controlsConfig";
import {
  buildingDamaged,
  entityPassesFilter,
  idleCivilians,
  idleMilitary,
  isMilitaryType,
  isCivilianType,
  isPopulateBuilding,
  populateTarget,
  isWallBuilding,
  selectedCivilians,
} from "./classify";
import { distSq, midpoint, pathIsCurving, pointInPolygon, pointInRect, rectFromPoints } from "./geometry";
import { PlacementStub } from "./stubs";
import type {
  CameraAdapter,
  CameraIntent,
  HudAction,
  InputControllerOptions,
  InputHudState,
  InputWorldView,
  KeySample,
  PickAdapter,
  PickHit,
  PlacementPreview,
  PlacementValidator,
  PointerSample,
  QueuedFoundation,
  ScreenPoint,
  SelectionFilter,
  TilePoint,
} from "./types";
import { toFixed } from "./types";

interface ActivePointer {
  sample: PointerSample;
  start: ScreenPoint;
  last: ScreenPoint;
  pressed?: PickHit;
  dragging?: boolean;
  subject?: { owner: number; typeId: string };
}

interface GroupPress {
  slot: number;
  downMs: number;
  receivedMs: number;
  saved: boolean;
}

const PC_GROUP_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export class InputController {
  readonly config: ControlsConfig;
  private readonly registry: DataRegistry;
  private readonly playerId: number;
  private readonly getWorld: () => InputWorldView;
  private readonly pick: PickAdapter;
  private readonly camera: CameraAdapter;
  private readonly placement: PlacementValidator;
  private readonly onOrders:InputControllerOptions["onOrders"];
  private readonly requestSettlement:(()=>void)|undefined;
  private readonly requestCommandSlot:InputControllerOptions["requestCommandSlot"];

  private filter: SelectionFilter;
  private lassoMode = false;
  private multiSelectIdle = false;
  private multiBuild = false;
  private aiming:{action:import("./types").TargetedAction;source:number}|null=null;
  private attackMoveArmed = false;
  private patrolArmed = false;
  private selectedUnits: number[] = [];
  private selectedBuildings: number[] = [];
  private commands: PlayerCommand[] = [];
  private cameraIntents: CameraIntent[] = [];
  private lastCommands: PlayerCommand[] = [];
  private showCancelDeselect = false;
  private pausedMenu = false;
  private selectedSite:number|null=null;
  private observed:NonNullable<InputHudState["observed"]>|null=null;
  private placementError="";
  private lastReconciledTick=-1;
  private lastEntities?: InputWorldView["entities"];
  private idleCivilianCount=0;
  private idleMilitaryCount=0;
  private lastMouse:ScreenPoint|null=null;

  private readonly groups: number[][];
  private groupPress: GroupPress | null = null;
  private lastGroupTap: { slot: number; timeMs: number } | null = null;
  private lastKeyGroupTap: { slot: number; timeMs: number } | null = null;

  private lastUnitTap: { slot: number; timeMs: number; additive: boolean } | null = null;
  private trainBatchKey="";
  private trainBatchCursor=0;
  private projectedTraining:TrainingProjection|null=null;
  private lastBuildingTap: { slot: number; timeMs: number; typeId: string; tileX:number; tileY:number } | null = null;
  private pointers = new Map<number, ActivePointer>();
  private dragPath: ScreenPoint[] = [];
  private dragKind: "none" | "select" | "wall" | "place" | "minimap" | "camera" | "touch-pan" = "none";
  private cameraPending=false;
  private touchFlick:{vx:number;vy:number;time:number}|null=null;
  private touchCoast:{vx:number;vy:number;remaining:number;released:number}|null=null;
  private pinchStartDist = 0;
  private pinchStartZoom = 0;
  private twoFingerMid: ScreenPoint | null = null;
  private pinchAngle=0;
  private twisting=false;
  private queuedRotation=0;
  private wallStart: TilePoint | null = null;
  private wallTiles: TilePoint[] = [];
  private placingBuildingId: string | null = null;
  private placementRotation = 0;
  private queuedFoundations: QueuedFoundation[] = [];
  private idleCivCursor = -1;
  private idleMilCursor = -1;
  private readonly idleRequests = new Map<number, number>();
  private keysDown = new Set<string>();
  private lastNowMs = 0;
  private lastPointer: ScreenPoint | null = null;

  private boundTarget: HTMLElement | Window | null = null;
  private readonly onDomPointerLeave=(event:Event):void=>{
    if(this.pointers.size)return;
    this.lastPointer=null;
    if((event as PointerEvent).pointerType==="mouse")this.lastMouse=null;
  };
  private readonly onOtherSurface = (ev:PointerEvent):void=>{
    // Crossing the world/HUD boundary with another finger must never turn
    // the first press into a move, attack, or foundation on release.
    if(ev.target!==this.boundTarget)this.stopTouchCoast();
    if(this.pointers.size && ev.target!==this.boundTarget && ev.pointerType==="touch")this.cancelGesture();
  };
  private readonly onDomPointerDown = (ev: PointerEvent): void => {
    if(ev.isTrusted && ev.pointerType==="touch" && !ev.isPrimary && !this.pointers.size)return;
    if (this.pausedMenu) return;
    if (ev.currentTarget instanceof HTMLElement && ev.currentTarget.hasPointerCapture !== undefined) {
      try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch { /* Synthetic event */ }
    }
    this.pointerDown(fromPointerEvent(ev));
  };
  private readonly onDomPointerMove = (ev: PointerEvent): void => {
    // Recover lasso bends even when a slow frame coalesced the whole turn.
    if((this.dragKind==="select" || this.dragKind==="place") && this.pointers.has(ev.pointerId)) {
      for(const point of ev.getCoalescedEvents?.()??[])this.pointerMove(fromPointerEvent(point));
    }
    this.pointerMove(fromPointerEvent(ev),true);
  };
  private readonly onDomPointerUp = (ev: PointerEvent): void => {
    this.pointerUp(fromPointerEvent(ev));
  };
  private readonly onDomCancel = (): void => this.cancelGesture();
  private readonly onDomLost = (event: PointerEvent): void => {
    // Implicit capture release follows pointerup. Only an unexpected loss
    // should retire an incomplete gesture.
    if (this.pointers.has(event.pointerId)) this.cancelGesture();
  };

  cancelGesture(): void {
    this.stopTouchCoast();
    this.aiming=null;
    this.cameraPending=false;
    this.pointers.clear();
    this.keysDown.clear();
    this.dragKind = "none";
    this.dragPath = [];
    this.twoFingerMid = null;
    this.twisting=false;
    this.queuedRotation=0;
    this.lastPointer = null;
    this.lastMouse = null;
    this.wallStart = null;
    this.wallTiles = [];
    this.groupPress = null;
    this.lastUnitTap = null;
    this.lastBuildingTap=null;
    this.lastGroupTap = this.lastKeyGroupTap = null;
  }

  private readonly onDomWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    const scale = ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? this.pick.viewport().height : 1;
    this.wheel(ev.deltaY * scale, { x: ev.clientX, y: ev.clientY });
  };
  private readonly onDomKeyDown = (ev: KeyboardEvent): void => {
    if (ev.isComposing || ev.defaultPrevented ||
        document.querySelector('[data-testid="screen-options"],dialog[open]')) return;
    const target=ev.target;
    if (target instanceof HTMLElement && (target.isContentEditable ||
        target.closest("input,select,textarea,[role=textbox],[role=slider]") ||
        (ev.code==="Space" && target.closest("button,[role=button]")))) return;
    if (ev.key === "Escape" && !ev.repeat) {
      if (!this.pausedMenu && (this.placingBuildingId !== null || this.multiBuild || this.attackMoveArmed || this.patrolArmed || this.aiming)) {
        this.cancelGesture();
        this.cancelPlacement();
        this.aiming=null;
        this.attackMoveArmed=false;this.patrolArmed=false;
      } else {
        this.hudAction({ type: "pauseMenu" });
      }
      return;
    }
    if (this.pausedMenu && !matchHotkey(this.config.pcHotkeys.tacticalPause, fromKeyEvent(ev))) return;
    const sample=fromKeyEvent(ev);
    if((!ev.metaKey && !ev.ctrlKey && ["tab"," ","arrowup","arrowdown","arrowleft","arrowright","home","f1","f2","f3","f4"].includes(normalizeKey(sample))) ||
        (ev.ctrlKey && !ev.altKey && digitSlot(sample)!==null)){
      ev.preventDefault();
    }
    this.keyDown(sample);
  };
  private readonly onDomKeyUp = (ev: KeyboardEvent): void => {
    this.keyUp(fromKeyEvent(ev));
  };

  constructor(options: InputControllerOptions) {
    this.registry = options.registry;
    this.playerId = options.playerId;
    this.getWorld = options.getWorld;
    this.pick = options.pick;
    this.camera = options.camera;
    this.onOrders=options.onOrders;
    this.requestSettlement=options.requestSettlement;
    this.requestCommandSlot=options.requestCommandSlot;
    this.placement = options.placement ?? new PlacementStub(options.registry);
    this.config = loadControlsConfig(options.registry);
    this.filter = this.config.filterDefault;
    this.groups = PC_GROUP_SLOTS.map(() => []);
    this.camera.setZoomTiles(this.config.zoomDefaultTiles);
  }

  bindDom(target: HTMLElement | Window): void {
    this.unbindDom();
    this.boundTarget = target;
    if(target instanceof HTMLElement)window.addEventListener("pointerdown",this.onOtherSurface,true);
    target.addEventListener("pointerdown", this.onDomPointerDown as EventListener);
    target.addEventListener("pointerleave",this.onDomPointerLeave);
    target.addEventListener("pointermove", this.onDomPointerMove as EventListener);
    target.addEventListener("pointerup", this.onDomPointerUp as EventListener);
    target.addEventListener("pointercancel", this.onDomCancel as EventListener);
    target.addEventListener("lostpointercapture", this.onDomLost as EventListener);
    target.addEventListener("wheel", this.onDomWheel as EventListener, { passive: false });
    const keyTarget: Window | HTMLElement = target instanceof HTMLElement ? window : target;
    keyTarget.addEventListener("keydown", this.onDomKeyDown as EventListener);
    keyTarget.addEventListener("keyup", this.onDomKeyUp as EventListener);
  }

  unbindDom(): void {
    const target = this.boundTarget;
    if (target === null) return;
    if(target instanceof HTMLElement)window.removeEventListener("pointerdown",this.onOtherSurface,true);
    target.removeEventListener("pointerdown", this.onDomPointerDown as EventListener);
    target.removeEventListener("pointerleave",this.onDomPointerLeave);
    target.removeEventListener("pointermove", this.onDomPointerMove as EventListener);
    target.removeEventListener("pointerup", this.onDomPointerUp as EventListener);
    target.removeEventListener("pointercancel", this.onDomCancel as EventListener);
    target.removeEventListener("lostpointercapture", this.onDomLost as EventListener);
    target.removeEventListener("wheel", this.onDomWheel as EventListener);
    const keyTarget: Window | HTMLElement = target instanceof HTMLElement ? window : target;
    keyTarget.removeEventListener("keydown", this.onDomKeyDown as EventListener);
    keyTarget.removeEventListener("keyup", this.onDomKeyUp as EventListener);
    this.boundTarget = null;
    this.cancelGesture();
  }

  reservePlannedWorkers(slots:ReadonlySet<number>){
    this.idleRequests.clear();
    const tick=this.getWorld().tick;
    for(const slot of slots)this.idleRequests.set(slot,tick);
  }

  drainCommands(): PlayerCommand[] {
    const out = this.commands;
    this.commands = [];
    this.lastCommands = out;
    return out;
  }

  drainCameraIntents(): CameraIntent[] {
    const out = this.cameraIntents;
    this.cameraIntents = [];
    return out;
  }

  /** Only called after receiving the restored world's first visible snapshot. */
  restoreGroups(saved:ReadonlyArray<readonly number[]>):void {
    const living=new Set(this.getWorld().entities.filter(u=>u.owner===this.playerId && u.alive).map(u=>u.slot));
    for(let i=0;i<this.groups.length;i++) {
      this.groups[i]=[...new Set(saved[i]??[])].filter(slot=>living.has(slot));
    }
  }

  getState(): InputHudState {
    const world = this.getWorld();
    if (this.lastReconciledTick!==world.tick || this.lastEntities!==world.entities) {
      this.lastReconciledTick=world.tick;
      this.lastEntities=world.entities;
      // The HUD, camera and game loop share a snapshot. Count idle units
      // and prune dead selections in one pass, once for that snapshot.
      this.idleCivilianCount=this.idleMilitaryCount=0;
      const living=this.selectedUnits.length || this.groups.some(g=>g.length)?new Set<number>():null;
      for (const e of world.entities) {
        if(!e.alive || e.owner!==this.playerId)continue;
        living?.add(e.slot);
        if(!e.idle)continue;
        if(isCivilianType(this.registry,e.typeId))this.idleCivilianCount++;
        else if(isMilitaryType(this.registry,e.typeId))this.idleMilitaryCount++;
      }
      if (living) {
        this.selectedUnits=this.selectedUnits.filter(s=>living.has(s));
        for (let i=0;i<this.groups.length;i++) if (this.groups[i]?.length) this.groups[i]=this.groups[i]!.filter(s=>living.has(s));
      }
      this.selectedBuildings=this.selectedBuildings.filter(s=>world.buildings.some(b=>b.slot===s && b.alive && b.owner===this.playerId));
      if (this.aiming && !(this.aiming.action==="launch"?this.selectedBuildings:this.selectedUnits).includes(this.aiming.source))
        this.aiming=null;
      if (!this.selectedUnits.length) {
        this.attackMoveArmed=false;this.patrolArmed=false;
        this.showCancelDeselect=false;
      }
      if ((this.placingBuildingId!==null || this.multiBuild) &&
          !selectedCivilians(this.registry,world,this.selectedUnits).length) this.cancelPlacement();
      if (this.selectedSite!==null && !world.resources.some(r=>r.slot===this.selectedSite && r.alive)) this.selectedSite=null;
    }
    const target=this.observed;
    if(target) {
      // Inspect a visible rival without making it part of the command selection.
      // Closing sight or reusing its slot invalidates the card immediately.
      const list=target.kind==="unit"?world.entities:world.buildings;
      const relation=world.playerRelations?.[target.owner];
      const concurrentInspection=target.nonHostileTap && (relation==="Ally" || relation==="Neutral");
      if((this.selectedUnits.length && !concurrentInspection) || this.selectedBuildings.length || this.selectedSite!==null ||
        !list.some(it=>it.alive && it.slot===target.slot && it.owner===target.owner && it.typeId===target.typeId))
        this.observed=null;
    }
    return {
      observed:this.observed,
      selectedSite:this.selectedSite,
      placementError:this.placementError,
      dragPath:this.dragKind==="select" && this.primary()?.dragging ? this.dragPath : [],
      pressedUnit:this.pressedUnit(),
      filter: this.filter,
      lassoMode: this.lassoMode,
      multiSelectIdle: this.multiSelectIdle,
      multiBuild: this.multiBuild,
      ...(this.aiming?{armedAction:this.aiming.action}:{}),
      attackMoveArmed: this.attackMoveArmed,
      patrolArmed: this.patrolArmed&&world.gameplayRulesVersion===2&&world.patrolAvailable===true&&this.selectedUnits.length>0,
      selectedUnits: [...this.selectedUnits],
      selectedBuildings: [...this.selectedBuildings],
      idleCivilianCount: this.idleCivilianCount,
      idleMilitaryCount: this.idleMilitaryCount,
      showCancelDeselect: this.showCancelDeselect,
      controlGroups: this.groups.map((g) => [...g]),
      placement: this.currentPlacementPreview(),
      queuedFoundations: [...this.queuedFoundations],
      commandPanelVisible: this.selectedUnits.length > 0 || this.selectedBuildings.length > 0,
      pausedMenu: this.pausedMenu,
      lastCommands: [...this.lastCommands],
    };
  }

  get menuOpen():boolean {return this.pausedMenu;}

  getLastEventTimeMs(): number {
    return this.lastNowMs;
  }

  getPlacementRotation(): number {
    return this.placementRotation;
  }

  setFilter(filter: SelectionFilter): void {
    this.filter = filter;
  }

  advanceTime(timeMs:number, elapsedMs=16.67):void {
    this.lastNowMs=timeMs;
    if(this.pausedMenu) return;
    this.flushCamera();
    this.maybeFireLongPress(timeMs);
    if(this.pointers.size===0) {
      this.advanceTouchCoast(timeMs,elapsedMs);
      this.applyEdgeScroll(elapsedMs);
      if(Math.abs(this.queuedRotation)>.0001){
        const limit=Math.min(elapsedMs,50)*Math.PI/1000;
        const turn=Math.max(-limit,Math.min(limit,this.queuedRotation));
        this.camera.rotateBy(turn);
        this.queuedRotation-=turn;
      }
    }
  }

  private primary():ActivePointer|undefined {
    return this.pointers.values().next().value;
  }

  private pressedUnit():number|null {
    if(this.dragKind!=="select" || this.attackMoveArmed || this.patrolArmed)return null;
    const active=this.primary();
    if(!active || active.dragging || active.pressed?.kind!=="unit")return null;
    const slot=active.pressed.slot, subject=active.subject;
    return subject && this.getWorld().entities.some(u=>u.alive && u.slot===slot &&
      u.owner===subject.owner && u.typeId===subject.typeId) ? slot : null;
  }

  private trackSlop(active:ActivePointer,sample:PointerSample):void {
    const threshold=sample.pointerType==="touch" ? (active.pressed?.kind==="unit"?14:9) :
      sample.pointerType==="pen"?5:this.dragKind==="none"?6:3;
    if(distSq(active.start,sample)>threshold*threshold)active.dragging=true;
  }

  pointerDown(sample: PointerSample): void {
    if(this.pausedMenu || this.pointers.has(sample.pointerId))return;
    if(sample.pointerType==="mouse" && ![0,1,2].includes(sample.button))return;
    if(sample.pointerType==="pen" && sample.button!==0)return;
    this.stopTouchCoast();
    this.flushCamera();
    const first=this.primary();
    if(first && (sample.pointerType!=="touch" || first.sample.pointerType!=="touch")){
      this.cancelGesture();
      return;
    }
    this.groupPress=null;
    this.lastGroupTap=this.lastKeyGroupTap=null;
    if(sample.pointerType==="mouse" && sample.button===2 && (this.placingBuildingId!==null || this.multiBuild || this.attackMoveArmed || this.patrolArmed || this.aiming)){
      this.cancelGesture();
      this.cancelPlacement();
      this.aiming=null;
      this.attackMoveArmed=false;this.patrolArmed=false;
      return;
    }
    this.lastNowMs = sample.timeMs;
    this.lastPointer=sample.pointerType==="mouse"?{x:sample.x,y:sample.y}:null;
    const pointer: ActivePointer = {
      sample,
      start: { x: sample.x, y: sample.y },
      last: { x: sample.x, y: sample.y },
    };
    this.pointers.set(sample.pointerId, pointer);

    if (this.touchPointerCount() >= 2) {
      this.aiming=null;
      this.beginTwoFingerCamera();
      return;
    }

    if (sample.pointerType === "mouse" && sample.button === 1) {
      this.lastUnitTap=null;this.lastBuildingTap=null;
      this.lastMouse=null;
      this.dragKind = "camera";
      return;
    }

    this.placementError="";
    if (this.placingBuildingId !== null && isWallBuilding(this.registry, this.placingBuildingId) && this.config.dragToBuildWalls) {
      const hit = this.placementHit(sample);
      this.wallStart = { tileX: hitTileX(hit), tileY: hitTileY(hit) };
      this.wallTiles = [{ ...this.wallStart }];
      this.dragKind = "wall";
      this.dragPath = [{ x: sample.x, y: sample.y }];
      return;
    }

    if (this.placingBuildingId !== null) {
      this.lastMouse={x:sample.x,y:sample.y};
      this.dragKind = "place";
      return;
    }

    // Use the silhouette the player actually pressed, including right-click
    // attacks. A moving target may have travelled by the time of release.
    const hit=this.pick.pick(sample.x,sample.y,sample.pointerType);
    pointer.pressed=hit;
    if(hit.kind==="unit" || hit.kind==="building") {
      const world=this.getWorld();
      const list=hit.kind==="unit"?world.entities:world.buildings;
      const target=list.find(entry=>entry.slot===hit.slot && entry.alive);
      if(hit.owner!==undefined && hit.typeId) {
        pointer.subject={owner:hit.owner,typeId:hit.typeId};
      } else if(target)pointer.subject={owner:target.owner,typeId:target.typeId};
    }
    if(this.aiming){ this.dragKind="none"; return; }
    // Empty terrain is a direct one-finger camera surface on touch. A tap
    // still reaches the pressed ground/order; explicit Lasso and desktop
    // box selection retain their established selection paths.
    if(sample.pointerType==="touch"&&hit.kind==="ground"&&!this.lassoMode){
      this.dragKind="touch-pan";
      this.lastMouse=null;
      return;
    }
    if (sample.pointerType !== "mouse" || sample.button === 0) {
      this.dragKind = "select";
      this.dragPath = [pointer.start];
    } else this.dragKind = "none";
  }

  pointerMove(sample: PointerSample, batchCamera=false): void {
    if(this.pausedMenu) return;
    if(sample.pointerType!=="touch")this.stopTouchCoast();
    const active = this.pointers.get(sample.pointerId);
    if(!active && (sample.pointerType==="touch" || this.pointers.size))return;
    this.lastMouse=this.dragKind==="camera"||this.dragKind==="touch-pan"?null:{x:sample.x,y:sample.y};
    this.lastNowMs = sample.timeMs;
    this.lastPointer=sample.pointerType==="mouse"?{x:sample.x,y:sample.y}:null;
    if (active === undefined) return;
    const prev = active.last,previousTime=active.sample.timeMs;
    active.last = { x: sample.x, y: sample.y };
    active.sample = sample;

    if (this.touchPointerCount() >= 2) {
      // The browser reports each fingertip separately. Applying a pinch
      // after just the first point can cause a false twist or zoom at a limit.
      this.cameraPending=true;
      if(!batchCamera)this.flushCamera();
      return;
    }

    if(this.dragKind==="touch-pan"){
      const wasDragging=active.dragging===true;
      this.trackSlop(active,sample);
      if(active.dragging){
        this.panTouch(wasDragging?prev:active.start,sample);
        const dt=sample.timeMs-previousTime,dx=sample.x-prev.x,dy=sample.y-prev.y;
        if(dt>0&&dt<=90&&(dx||dy)){
          const scale=Math.min(1/dt,.6/Math.hypot(dx,dy));
          this.touchFlick={vx:dx*scale,vy:dy*scale,time:sample.timeMs};
        }else if(dt>90)this.touchFlick=null;
      }
      return;
    }
    if (this.dragKind === "camera") {
      if (sample.pointerType!=="mouse") return;
      const dx = sample.x - prev.x;
      const dy = sample.y - prev.y;
      if(sample.altKey) {
        this.camera.rotateBy(dx*Math.PI/540);
        return;
      }
      this.camera.panByScreen(dx, dy);
      this.cameraIntents.push({ type: "pan", dx, dy });
      return;
    }

    if (this.dragKind === "wall" && this.wallStart !== null) {
      this.updateWallEnd(sample);
      return;
    }

    this.trackSlop(active,sample);
    if(this.dragKind==="place"){
      this.lastMouse=active.dragging?null:active.start;
      return;
    }
    if (this.dragKind === "select") {
      if(distSq(this.dragPath[this.dragPath.length-1]!,sample)>=4) this.dragPath.push(active.last);
    }
  }

  pointerUp(sample: PointerSample): void {
    this.lastNowMs = sample.timeMs;
    const active = this.pointers.get(sample.pointerId);
    if (!active) return;
    if(this.dragKind==="camera" && this.touchPointerCount()>=2) {
      if(distSq(active.last,sample)>0) {
        active.last={x:sample.x,y:sample.y};
        this.cameraPending=true;
      }
      this.flushCamera();
    }
    this.pointers.delete(sample.pointerId);
    const wasDragging=active.dragging===true;
    this.trackSlop(active,sample);
    if(this.dragKind==="touch-pan"){
      // A loaded browser may deliver only down and the final release. Pan
      // the missing tail once, never reinterpret a swipe as a ground order.
      if(active.dragging){
        this.panTouch(wasDragging?active.last:active.start,sample);
        const flick=this.touchFlick;
        if(flick&&sample.timeMs>=flick.time&&sample.timeMs-flick.time<=70&&Math.hypot(flick.vx,flick.vy)>=.25){
          this.touchCoast={vx:flick.vx,vy:flick.vy,remaining:180,released:sample.timeMs};
        }
      }else this.handleTap(sample,active);
      this.touchFlick=null;
      this.dragKind="none";
      return;
    }

    if (this.dragKind === "camera") {
      // A third finger or a lifted finger must never turn a pinch into a
      // tap or a stale wall. Rebase a replacement pair from its own span.
      if(this.touchPointerCount()>=2) this.beginTwoFingerCamera();
      else if(this.pointers.size===0) {
        this.dragKind="none";
        this.twoFingerMid=null;
        this.lastPointer=null;
      }
      return;
    }

    if (this.dragKind === "wall") {
      this.updateWallEnd(sample);
      this.finishWallPlacement();
      this.dragKind = "none";
      return;
    }

    if (this.dragKind === "place") {
      // A standard building is tap-only. Do not let a swipe place one
      // at its far end, or move a valid preview over a tile boundary.
      if(active.dragging)this.lastMouse=null;
      else this.finishStandardOrMultiPlace(active.start);
      this.dragKind = "none";
      return;
    }

    if (this.dragKind === "select") {
      // Coalesced input can supply only down and up. A closed lasso ends
      // where it started, so the farthest excursion decides tap vs drag.
      if(distSq(this.dragPath[this.dragPath.length-1]!,sample)>0)this.dragPath.push({x:sample.x,y:sample.y});
      if(active.dragging) {
        this.lastUnitTap=null;this.lastBuildingTap=null;
        this.applySelection(this.dragMembers(),sample.shiftKey);
        this.dragKind="none";
        this.dragPath=[];
        return;
      }
    }

    this.dragKind = "none";
    this.dragPath = [];
    if(!active.dragging)this.handleTap(sample,active);
  }

  wheel(deltaY: number, anchor?:ScreenPoint): void {
    this.stopTouchCoast();
    if(!Number.isFinite(deltaY) || !deltaY || this.pausedMenu || this.pointers.size)return;
    const current = this.camera.getZoomTiles();
    // Keep fine trackpad scrolls proportional instead of treating every
    // tiny event as a full wheel detent.
    const next = clampZoomTiles(current+Math.max(-3,Math.min(3,deltaY/100)),this.config);
    if (next === current) return;
    this.lastUnitTap=null;this.lastBuildingTap=null;
    const ground=anchor && this.pick.ground?.(anchor.x,anchor.y);
    this.camera.setZoomTiles(next);
    if (anchor && ground) this.anchorCamera(ground,anchor);
    this.cameraIntents.push({ type: "zoom", tiles: next });
  }

  keyDown(sample: KeySample): void {
    this.stopTouchCoast();
    this.lastNowMs = sample.timeMs;
    const key = normalizeKey(sample);
    if (sample.repeat) return;
    const hotkeys = this.config.pcHotkeys;
    if (matchHotkey(hotkeys.tacticalPause, sample)) {
      this.cancelGesture();
      this.pausedMenu = !this.pausedMenu;
      return;
    }
    if(this.pausedMenu)return;
    this.lastUnitTap=null;this.lastBuildingTap=null;
    const groupSlot=digitSlot(sample);
    if(groupSlot!==null && !sample.altKey) {
      if(this.pointers.size)this.cancelGesture();
      if(sample.ctrlKey || sample.metaKey) this.saveGroup(groupSlot);
      else this.handleKeyGroup(groupSlot,sample.timeMs);
      return;
    }
    this.lastGroupTap=this.lastKeyGroupTap=null;
    // Keep browser shortcuts and Alt+middle mouse free of grid actions.
    if(sample.altKey || sample.ctrlKey || sample.metaKey)return;
    const gridIndex=this.config.commandGrid.findIndex(k=>k.toLowerCase()===key);
    if (sample.shiftKey && gridIndex>=0) {
      if(this.requestCommandSlot)this.requestCommandSlot(gridIndex);
      else this.activateCommandSlot(gridIndex);
      return;
    }
    if(key==="q" || key==="e"){
      this.queuedRotation+=(key==="q"?-1:1)*Math.PI/4;
      return;
    }
    if (matchHotkey(hotkeys.filterAll, sample)) {
      this.filter = "All";
      return;
    }
    if (matchHotkey(hotkeys.filterMilitary, sample)) {
      this.filter = "Military";
      return;
    }
    if (matchHotkey(hotkeys.filterCivilians, sample)) {
      this.filter = "Civilians";
      return;
    }
    if (matchHotkey(hotkeys.idleCivilian, sample)) {
      this.cycleIdle("civ");
      return;
    }
    if (matchHotkey(hotkeys.idleMilitary, sample)) {
      this.cycleIdle("mil");
      return;
    }
    if (matchHotkey(hotkeys.jumpLastAlert, sample)) {
      this.jumpAlert();
      return;
    }
    if (matchHotkey(hotkeys.resetCameraNorth, sample)) {
      this.queuedRotation=0;
      this.camera.resetNorth();
      this.cameraIntents.push({ type: "resetNorth" });
      return;
    }
    if (matchHotkey(hotkeys.buildMenu, sample)) {
      // The HUD opens the build grid automatically for a civilian selection.
      // Jump to an available builder instead of bringing up an empty panel.
      const world=this.getWorld();
      const group=selectedCivilians(this.registry,world,this.selectedUnits);
      if(group.length) {
        this.selectedUnits=group;
        this.selectedBuildings=[];
        this.aiming=null;
        this.attackMoveArmed=false;this.patrolArmed=false;
        this.selectedSite=null;
      }else {
        const builder=idleCivilians(this.registry,world)[0]??world.entities.find(u=>
          u.alive && u.owner===this.playerId && isCivilianType(this.registry,u.typeId));
        if(builder)this.focusUnit(builder.slot);
      }
      return;
    }
    if (matchHotkey(hotkeys.populateGarrison, sample)) {
      if(this.requestSettlement)this.requestSettlement();
      else this.issuePopulateSelected();
      return;
    }

    if (this.selectedUnits.length > 0) {
      if (matchHotkey(hotkeys.attackMove, sample)) {
        this.cancelPlacement();
        this.aiming=null;
        this.attackMoveArmed = true;this.patrolArmed=false;
        return;
      }
      if (matchHotkey(hotkeys.stop, sample)) {
        this.emitStop();
        return;
      }
      if (matchHotkey(hotkeys.holdPosition, sample)) {
        this.emitHold();
        return;
      }
    }

    if (["arrowup","arrowdown","arrowleft","arrowright","w","a","s","d"].includes(key)) {
      this.keysDown.add(key);
      return;
    }
    if (gridIndex >= 0) {
      // Preserve direct legacy build/train bindings. Shift is required to
      // reach the other dock actions, such as refunding a production order.
      this.activateCommandSlot(gridIndex);
    }
  }

  keyUp(sample: KeySample): void {
    this.keysDown.delete(normalizeKey(sample));
  }

  hudAction(action: HudAction): void {
    this.stopTouchCoast();
    // Options can change the lasso preference while play is suspended.
    if (this.pausedMenu && action.type!=="pauseMenu" && action.type!=="toggleLasso")return;
    if(this.pointers.size && action.type!=="filter" && action.type!=="toggleLasso")this.cancelGesture();
    this.lastUnitTap=null;this.lastBuildingTap=null;
    if(action.type!=="ability")this.aiming=null;
    if (action.type!=="groupDown" && action.type!=="groupUp") this.lastGroupTap=this.lastKeyGroupTap=null;
    switch (action.type) {
      case "cancelGroupPress":
        this.groupPress=null;
        break;
      case "selectType": {
        const ids=new Set(this.selectedUnits);
        const matches=this.getWorld().entities.filter(u=>ids.has(u.slot) && u.alive &&
          u.owner===this.playerId && u.typeId===action.typeId);
        if(matches.length){
          this.observed=null;
          this.selectedUnits=matches.map(u=>u.slot);
          this.selectedBuildings=[];
          this.selectedSite=null;
          this.cancelPlacement();
          this.aiming=null;
          this.attackMoveArmed=false;this.patrolArmed=false;
          if(matches.length===ids.size){
            const sx=matches.reduce((n,u)=>n+u.x,0),sy=matches.reduce((n,u)=>n+u.y,0);
            this.camera.jumpToWorld(sx/matches.length,sy/matches.length);
          }
        }
        break;
      }
      case "keepSelection": {
        this.observed=null;
        const world=this.getWorld();
        const slots=new Set(this.selectedUnits);
        this.selectedSite=null;
        this.cancelPlacement();
        this.selectedBuildings=[];
        this.selectedUnits=world.entities.filter(u=>u.owner===this.playerId && u.alive && slots.has(u.slot)
          && entityPassesFilter(this.registry,u,action.filter)).map(u=>u.slot);
        break;
      }
      case "filter":
        this.filter = action.filter;
        break;
      case "toggleLasso":
        this.lassoMode = !this.lassoMode;
        break;
      case "toggleMultiSelectIdle":
        this.multiSelectIdle = !this.multiSelectIdle;
        break;
      case "toggleMultiBuild":
        this.multiBuild = !this.multiBuild;
        if (!this.multiBuild) this.queuedFoundations = [];
        break;
      case "focusUnit":
        this.focusUnit(action.slot);
        break;
      case "home": {
        const world=this.getWorld();
        const ours=world.buildings.filter(b=>b.alive && b.owner===this.playerId);
        const home=ours.find(b=>b.typeId==="home_base");
        // Nomad openings and the loss of the town must not leave the shortcut dead.
        // Prefer a free builder, then a busy one, then the remaining settlement.
        if(!home){
          const survivors=world.entities.filter(u=>u.alive && u.owner===this.playerId);
          const worker=idleCivilians(this.registry,world)[0] ??
            survivors.find(u=>isCivilianType(this.registry,u.typeId));
          const target=worker??(!ours.length?survivors[0]:undefined);
          if(target){this.focusUnit(target.slot); break;}
        }
        const b=home??ours.find(s=>s.typeId==="supply_outpost")??ours[0];
        if (!b) break;
        this.observed=null;
        this.selectedSite=null;
        this.cancelPlacement();
        this.aiming=null;
        this.attackMoveArmed=false;this.patrolArmed=false;
        this.selectedUnits=[];
        this.selectedBuildings=[b.slot];
        const offset=home?2.7:1;
        this.camera.jumpToWorld(b.tileX+offset,b.tileY+offset);
        break;
      }
      case "deliver":
        this.issueDelivery();
        break;
      case "sortie":
        if(this.selectedBuildings.includes(action.slot))this.emitPopulate([],action.slot);
        break;
      case "toggleAutoGather": {
        const world=this.getWorld(),home=homeOrderSelection(this.registry,world,this.selectedBuildings).home;
        if(home?.slot===action.slot)this.emit({type:"autoGather",tick:world.tick,playerId:this.playerId,buildingSlot:home.slot,enabled:!home.report.autoGather});
        break;
      }
      case "clearRally": {
        const world=this.getWorld(),view=homeOrderSelection(this.registry,world,this.selectedBuildings);
        for(const buildingSlot of view.clearSlots)this.emit({type:"clearRally",tick:world.tick,playerId:this.playerId,buildingSlot});
        break;
      }
      case "releaseResidents": {
        const world=this.getWorld(),home=homeOrderSelection(this.registry,world,this.selectedBuildings).home;
        if(home?.slot===action.slot&&home.report.occupants>0)this.emit({type:"releaseResidents",tick:world.tick,playerId:this.playerId,buildingSlot:home.slot});
        break;
      }
      case "populate":
        this.issuePopulateSelected();
        break;
      case "locate": {
        this.observed=null;
        const world=this.getWorld();
        const base=world.buildings.find(b=>b.owner===this.playerId && b.alive && b.typeId==="home_base");
        const origin=base?{x:base.tileX+2,y:base.tileY+2}:this.camera.getLookAt();
        const distance=(x:number,y:number)=>(x-origin.x)**2+(y-origin.y)**2;
        // Start nearest the Hearth and cycle through known *visible* deposits.
        // Looking never sends a worker, buys a unit or changes the rally point.
        const nearby=world.resources.filter(r=>r.alive && r.remaining>0 && r.resourceId===action.resourceId)
          .sort((a,b)=>distance(a.tileX+.5,a.tileY+.5)-distance(b.tileX+.5,b.tileY+.5)||a.slot-b.slot);
        // Offer the nearest berry patch, herd and hunt before visiting each
        // individual sheep. All deposits remain in the cycle.
        const sources=action.resourceId==="food"?cycleFood(nearby):nearby;
        const index=sources.findIndex(r=>r.slot===this.selectedSite);
        const site=sources[index+1]??sources[0];
        this.selectedSite=site?.slot??null;
        if(site) this.camera.jumpToWorld(site.tileX+.5,site.tileY+.5);
        break;
      }
      case "dismissSite":
        this.observed=null;
        this.selectedSite=null;
        break;
      case "staff": {
        const world=this.getWorld();
        const b=world.buildings.find(b=>b.slot===action.buildingSlot && b.alive && b.owner===this.playerId);
        const info=world.report?.workshops[action.buildingSlot];
        if(b && this.selectedBuildings[0]===b.slot && info?.ready && info.occupants<(info.capacity??0) &&
            idleCivilians(this.registry,world).some(u=>u.slot===action.entitySlot)){
          this.emitPopulate([action.entitySlot],b.slot);
        }
        break;
      }
      case "assignIdle": {
        const world=this.getWorld();
        const target=world.resources.find(r=>r.slot===action.siteId && r.alive && r.remaining>0);
        if (!target) break;
        // A fast double tap can precede both the next animation frame and
        // the worker's next packet. Reserve the first free worker briefly
        // so each tap dispatches a different villager.
        for(const [slot,tick] of this.idleRequests) {
          if (world.tick<tick || world.tick-tick>3) this.idleRequests.delete(slot);
        }
        const distance=(x:number,y:number)=>(x-target.tileX-.5)**2+(y-target.tileY-.5)**2;
        let closest=Infinity, slot=-1;
        for(const u of idleCivilians(this.registry,world)) {
          if(action.workerSlot!==undefined && action.workerSlot!==u.slot)continue;
          if(this.idleRequests.has(u.slot))continue;
          const d=distance(u.x,u.y);
          if (d<closest) {closest=d;slot=u.slot;}
        }
        if (slot>=0) {
          this.idleRequests.set(slot,world.tick);
          this.emit({type:"gather",tick:world.tick,playerId:this.playerId,entityIds:[slot],siteId:target.slot});
        }
        break;
      }
      case "cancelDeselect":
        this.observed=null;
        this.selectedSite=null;
        this.cancelPlacement();
        this.aiming=null;
        this.attackMoveArmed=false;this.patrolArmed=false;
        this.selectedUnits = [];
        this.selectedBuildings = [];
        this.showCancelDeselect = false;
        break;
      case "ability": {
        const {source,action:key}=action;
        if(!(key==="launch"?this.selectedBuildings:this.selectedUnits).includes(source))break;
        this.cancelPlacement();
        this.attackMoveArmed=false;this.patrolArmed=false;
        this.aiming=this.aiming?.action===key && this.aiming.source===source ? null : {action:key,source};
        break;
      }
      case "attackMove":
        this.cancelPlacement();
        this.aiming=null;
        this.attackMoveArmed = this.selectedUnits.length > 0 && !this.attackMoveArmed;
        this.patrolArmed=false;
        break;
      case "patrol":
        if(!this.canPatrol())break;
        this.cancelPlacement();
        this.aiming=null;
        this.attackMoveArmed=false;
        this.patrolArmed=!this.patrolArmed;
        break;
      case "idleCiv":
        this.cycleIdle("civ");
        break;
      case "idleMil":
        this.cycleIdle("mil");
        break;
      case "alert":
        this.jumpAlert();
        break;
      case "groupDown":
        this.groupPress = {
          slot: action.slot, downMs: action.timeMs,
          receivedMs: action.receivedMs ?? action.timeMs, saved: false,
        };
        this.lastNowMs = action.timeMs;
        break;
      case "groupUp":
        this.finishGroupPress(action.slot, action.timeMs);
        break;
      case "beginPlace":
        this.beginPlacement(action.buildingId);
        break;
      case "rotatePlacement":
        this.placementRotation = (this.placementRotation + 1) % 4;
        break;
      case "confirmMultiBuild":
        this.confirmMultiBuild();
        break;
      case "cancelMultiBuild":
        this.cancelPlacement();
        break;
      case "commandSlot":
        this.activateCommandSlot(action.index);
        break;
      case "train":
        this.emitTrain(action.unitId);
        break;
      case "cancelLast": {
        const buildingSlot = this.selectedBuildings[0];
        if (buildingSlot !== undefined && action.expectedLength > 0) {
          this.emit({ type: "cancelLast", tick: this.getWorld().tick, playerId: this.playerId,
            buildingSlot, expectedLength: action.expectedLength });
        }
        break;
      }
      case "cancelGroupLast": {
        const world=this.getWorld();
        const current=refundableTails(this.registry,world,this.selectedBuildings);
        for(const tail of action.tails){
          if(current.some(t=>t.buildingSlot===tail.buildingSlot&&t.expectedLength===tail.expectedLength&&t.id===tail.id&&t.kind===tail.kind))
            this.emit({type:"cancelLast",tick:world.tick,playerId:this.playerId,buildingSlot:tail.buildingSlot,expectedLength:tail.expectedLength});
        }
        break;
      }
      case "research":
        this.emitResearch(action.techId);
        break;
      case "ageUp":
        this.emitAgeUp();
        break;
      case "stop":
        this.emitStop();
        break;
      case "stance":
        if(this.selectedUnits.length) this.emit({
          type:"stance",tick:this.getWorld().tick, playerId:this.playerId,
          stance:action.stance,entityIds:[...this.selectedUnits],
        });
        break;
      case "hold":
        this.emitHold();
        break;
      case "pauseMenu":
        this.cancelGesture();
        this.pausedMenu = !this.pausedMenu;
        break;
      case "mapOrder": {
        if(this.pausedMenu || this.placingBuildingId!==null || !Number.isFinite(action.nx) || !Number.isFinite(action.ny))break;
        const world=this.getWorld();
        const x=action.nx*world.mapWidth;
        const y=action.ny*world.mapHeight;
        if(action.order==="rally") {
          this.rally(x,y);
        } else if(this.selectedUnits.length) {
          this.emitDestination(action.order,x,y);
          this.aiming=null;
          this.attackMoveArmed=false;this.patrolArmed=false;
          this.selectedSite=null;
        }
        break;
      }
      case "minimapTap":
        this.jumpMinimap(action.nx, action.ny);
        break;
      case "minimapDrag":
        this.jumpMinimap(action.nx, action.ny);
        break;
      default: {
        const _exhaustive: never = action;
        return _exhaustive;
      }
    }
  }

  beginMinimapDrag(): void {
    this.dragKind = "minimap";
  }

  private rallyToDeposit(siteId:number): boolean {
    const world=this.getWorld();
    const site=world.resources.find(s=>s.alive && s.slot===siteId && s.remaining>0);
    // The production system recognizes stationary deposits at their exact
    // tile centers. Herds wander and an underground aquifer needs a well.
    if(!site || isHerdSite(site.siteKind) || site.siteKind===2) return false;
    return this.rally(site.tileX+.5,site.tileY+.5,true);
  }

  private rally(x:number,y:number,workersOnly=false):boolean {
    const world=this.getWorld();
    const point=orderPoint(x,y,world);
    if(!point)return false;
    let sent=false;
    for (const slot of this.selectedBuildings) {
      const b=world.buildings.find(b=>b.slot===slot && b.owner===this.playerId && b.alive);
      if(!b || (workersOnly && b.typeId!=="home_base") || world.report?.workshops[slot]?.ready===false ||
         !(this.registry.units.some(u=>trainsHere(this.registry,b.typeId,u,world.age))||availableMercenaries(this.registry,b.typeId,world.age).length>0))continue;
      this.emit({type:"rally",tick:world.tick,playerId:this.playerId,buildingSlot:slot,...point});
      sent=true;
    }
    return sent;
  }

  private handleTap(sample: PointerSample, pointer: ActivePointer): void {
    const context=sample.pointerType==="mouse" && sample.button===2;
    const hit=pointer.pressed??this.pick.pick(sample.x,sample.y);
    if(pointer.pressed && (hit.kind==="unit" || hit.kind==="building")) {
      // Simulation slots can be recycled between press and release. A tap
      // on a lost worker must not attack a different player's new recruit.
      const world=this.getWorld(), subject=pointer.subject;
      const list=hit.kind==="unit"?world.entities:world.buildings;
      if(!subject || !list.some(t=>t.alive && t.slot===hit.slot &&
        t.owner===subject.owner && t.typeId===subject.typeId &&
        (hit.kind!=="building" || hit.tileX===undefined ||
          ("tileX" in t && t.tileX===hit.tileX && t.tileY===hit.tileY)))){
        this.lastUnitTap=null;this.lastBuildingTap=null;
        return;
      }
    }
    this.selectedSite=null;
    this.observed=null;
    if (context || hit.kind!=="unit" || this.attackMoveArmed || this.patrolArmed) this.lastUnitTap=null;
    if (context || hit.kind!=="building" || this.attackMoveArmed || this.patrolArmed || this.aiming) this.lastBuildingTap=null;
    if (this.aiming) {
      const target=this.aiming;
      this.aiming=null;
      const world=this.getWorld();
      const point=orderPoint(hit.x,hit.y,world);
      const stamp={tick:world.tick,playerId:this.playerId};
      if(target.action==="garrison"){
        if(hit.kind==="building")this.garrison(world,hit.slot);
      }else if(target.action==="embark"){
        if(hit.kind==="unit")this.board(world,hit.slot);
      }else if(target.action==="land"){
        if(point)this.emit({type:"land",transport:target.source,...stamp,...point});
      }else if(point)this.emit({type:"ability",action:target.action,source:target.source,...stamp,...point});
      return;
    }
    if ((this.attackMoveArmed||this.patrolArmed) && this.selectedUnits.length > 0) {
      if(!this.patrolArmed||this.canPatrol())this.emitDestination(this.patrolArmed?"patrol":"attackMove",hit.x,hit.y);
      this.aiming=null;
      this.attackMoveArmed=false;this.patrolArmed=false;
      return;
    }
    if (hit.kind==="resource") {
      const site=this.getWorld().resources.find(r=>r.alive && r.slot===hit.slot && r.remaining>0);
      if(!site)return;
      this.selectedSite=hit.slot;
      if (!this.selectedUnits.length) {
        if(this.rallyToDeposit(hit.slot)) return;
        this.selectedBuildings=[];
        return;
      }
    }
    if (!context && hit.kind==="unit") {
      this.handleUnitTap(hit.slot,sample.timeMs,sample.shiftKey);
    } else if (!context && hit.kind==="building") {
      this.handleBuildingTap(hit.slot,sample.timeMs,sample.shiftKey);
    } else if (this.selectedUnits.length || this.selectedBuildings.length) {
      this.handleContext(sample,hit);
    } else {
      this.showCancelDeselect=false;
    }
  }

  private handleUnitTap(slot: number, timeMs: number, additive: boolean): void {
    const world = this.getWorld();
    const entity = world.entities.find((e) => e.slot === slot && e.alive);
    if (entity === undefined) {this.lastUnitTap=null;this.lastBuildingTap=null;return;}

    if (entity.owner !== this.playerId) {
      this.lastUnitTap=null;this.lastBuildingTap=null;
      if (this.selectedUnits.length > 0) {
        this.emitAttack(slot, "unit");
      } else {
        this.selectedBuildings=[];
        this.observed={kind:"unit",slot,owner:entity.owner,typeId:entity.typeId};
      }
      return;
    }

    const last = this.lastUnitTap;
    const isDouble =
      last !== null && last.slot === slot && last.additive===additive && timeMs>=last.timeMs &&
      timeMs - last.timeMs <= this.config.doubleTapIntervalMs;
    this.lastUnitTap = isDouble?null:{slot,timeMs,additive};

    if (isDouble) {
      this.selectDoubleTap(entity.typeId,additive);
      return;
    }

    if (additive) {
      this.selectedUnits=this.selectedUnits.includes(slot)
        ? this.selectedUnits.filter(id=>id!==slot)
        : [...this.selectedUnits,slot];
    } else {
      this.selectedUnits = [slot];
    }
    this.selectedBuildings = [];
    this.showCancelDeselect = false;
  }

  private handleBuildingTap(slot: number, timeMs:number, additive: boolean): void {
    const world = this.getWorld();
    const building = world.buildings.find((b) => b.slot === slot && b.alive);
    if (building === undefined) {this.lastBuildingTap=null;return;}
    if (building.owner !== this.playerId) {
      this.lastBuildingTap=null;
      if (this.selectedUnits.length > 0) this.emitAttack(slot, "building");
      else {
        this.selectedBuildings=[];
        this.observed={kind:"building",slot,owner:building.owner,typeId:building.typeId};
      }
      return;
    }
    if (this.selectedUnits.length > 0) {
      this.lastBuildingTap=null;
      const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
      if (civilians.length > 0) {
        if (buildingDamaged(building)) {
          this.emitRepair(civilians, slot);
          return;
        }
        const site = this.productionSite(building);
        if (site!==undefined) {
          this.selectedSite=site;
          this.emit({type:"gather",tick:world.tick,playerId:this.playerId,entityIds:civilians,siteId:site});
          return;
        }
        // In single player a tap opens production. Only an explicit,
        // confirmed Populate command assigns a permanent resident.
        if (!world.report && isPopulateBuilding(this.registry, building.typeId)) {
          this.emitPopulate(civilians, slot);
          return;
        }
      }
    }
    this.selectedUnits=[];
    this.showCancelDeselect=false;
    const last=this.lastBuildingTap;
    const ready=world.report?.workshops[slot]?.ready!==false;
    const production=ready && (this.registry.units.some(u=>trainsHere(this.registry,building.typeId,u,world.age) &&
      !(world.sovereign && u.upgrade_line==="hero_warrior")) ||
      availableMercenaries(this.registry,building.typeId,world.age).length>0);
    const isDouble=!additive && production && last?.slot===slot && last.typeId===building.typeId &&
      last.tileX===building.tileX && last.tileY===building.tileY &&
      timeMs>=last.timeMs && timeMs-last.timeMs<=this.config.doubleTapIntervalMs;
    this.lastBuildingTap=additive || !production || isDouble ? null :
      {slot,timeMs,typeId:building.typeId,tileX:building.tileX,tileY:building.tileY};
    if (isDouble) {
      // Map-wide matching own, completed production buildings. Keep the
      // tapped building primary for existing research/refund/portrait actions.
      this.selectedBuildings=[slot,...world.buildings.filter(b=>b.slot!==slot && b.alive &&
        b.owner===this.playerId && b.typeId===building.typeId && world.report?.workshops[b.slot]?.ready!==false)
        .map(b=>b.slot).sort((a,b)=>a-b)];
    } else if (additive) {
      this.selectedBuildings=this.selectedBuildings.includes(slot)
        ? this.selectedBuildings.filter(id=>id!==slot)
        : [...this.selectedBuildings,slot];
    } else {
      this.selectedBuildings = [slot];
    }
  }

  private productionSite(building:{typeId:string;tileX:number;tileY:number}):number|undefined {
    const kind=building.typeId==="farm_plot"?8:building.typeId==="water_well"?9:0;
    if (!kind) return;
    return this.getWorld().resources.find(r=>r.alive && r.remaining>0 && r.siteKind===kind &&
        r.tileX>=building.tileX && r.tileX<building.tileX+2 && r.tileY>=building.tileY && r.tileY<building.tileY+2)?.slot;
  }

  private garrison(world:InputWorldView,slot:number):boolean{
    const fort=world.buildings.find(b=>b.alive && b.slot===slot && b.owner===this.playerId);
    if(!fort || !fortCapacity(this.registry,fort.typeId) || world.report?.workshops[slot]?.ready===false)return false;
    const selection=new Set(this.selectedUnits);
    const troops=world.entities.filter(u=>selection.has(u.slot) && u.owner===this.playerId &&
      footSoldier(this.registry.unitsById.get(u.typeId)));
    if(!troops.length)return false;
    this.emitPopulate(troops.map(u=>u.slot),slot);
    return true;
  }

  private board(world:InputWorldView,transport:number):boolean {
    const boat=world.entities.find(e=>e.slot===transport && e.alive && e.owner===this.playerId);
    if(!boat || this.registry.unitsById.get(boat.typeId)?.upgrade_line!=="naval_transport" ||
      this.selectedUnits.includes(transport))return false;
    this.emit({type:"embark",transport,entityIds:[...this.selectedUnits],tick:world.tick,playerId:this.playerId});
    return true;
  }

  private handleContext(sample: PointerSample, hit:PickHit): void {
    const world = this.getWorld();
    if (this.selectedBuildings.length > 0 && this.selectedUnits.length === 0) {
      if (hit.kind==="ground") this.rally(hit.x,hit.y);
      if (hit.kind==="building") {
        const b=world.buildings.find(b=>b.slot===hit.slot && b.alive && b.owner===this.playerId);
        const site=b && world.report?.workshops[b.slot]?.ready!==false ? this.productionSite(b) : undefined;
        if(site!==undefined && this.rallyToDeposit(site))this.selectedSite=site;
      }
      return;
    }
    if (this.selectedUnits.length === 0) return;

    if (hit.kind === "unit") {
      const entity = world.entities.find((e) => e.slot === hit.slot && e.alive);
      if (entity?.owner===this.playerId && this.board(world,hit.slot)) return;
      if (entity !== undefined && entity.owner !== this.playerId) {
        this.emitAttack(hit.slot, "unit");
        return;
      }
    }
    if (hit.kind === "building") {
      const building = world.buildings.find((b) => b.slot === hit.slot && b.alive);
      if (building !== undefined && building.owner !== this.playerId) {
        this.emitAttack(hit.slot, "building");
        return;
      }
      if (building !== undefined && building.owner === this.playerId) {
        if(this.garrison(world,building.slot))return;
        const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
        if (civilians.length > 0 && buildingDamaged(building)) {
          this.emitRepair(civilians, building.slot);
          return;
        }
        const site=this.productionSite(building);
        if (civilians.length && site!==undefined) {
          this.selectedSite=site;
          this.emit({type:"gather",tick:world.tick,playerId:this.playerId,entityIds:civilians,siteId:site});
          return;
        }
        if (civilians.length > 0 && (isPopulateBuilding(this.registry, building.typeId) ||
            (world.report && building.typeId==="supply_outpost"))) {
          if(!world.report) {
            this.emitPopulate(civilians, building.slot);
            return;
          }
          // Right-clicking a friendly roof must never consume the workforce.
          // An empty-handed group may be moving onto the ground behind a roof.
          const carrying=world.entities.some(e=>civilians.includes(e.slot) && (e.carryAmount??0)>0);
          if(carrying)this.issueDelivery(building.slot);
          else {
            const ground=this.pick.ground?.(sample.x,sample.y);
            if(ground?.kind==="ground")this.emitDestination("move",ground.x,ground.y);
          }
          return;
        }
      }
    }
    if (hit.kind === "resource") {
      const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
      if (civilians.length > 0) {
        this.emit({
          type: "gather",
          tick: world.tick,
          playerId: this.playerId,
          entityIds: civilians,
          siteId: hit.slot,
        });
        return;
      }
    }
    this.emitDestination("move",hit.x,hit.y);
  }

  private selectDoubleTap(typeId: string, additive:boolean): void {
    const world = this.getWorld();
    const frame=this.pick.selectionFrame?.();
    const militaryAll =
      this.filter === "Military" && isMilitaryType(this.registry, typeId) && this.config.militaryFilterSelectsAllMilitary;
    const selected: number[] = [];
    for (const entity of world.entities) {
      if (!entity.alive || entity.owner !== this.playerId) continue;
      if (!militaryAll && entity.typeId!==typeId) continue;
      if (entityPassesFilter(this.registry,entity,this.filter) && (frame?frame.visible(entity):this.pick.isOnScreen(entity.x,entity.y))) {
        selected.push(entity.slot);
      }
    }
    this.applySelection(selected,additive);
  }

  /** Existing selection rings show the pending set without changing the
   * HUD, triggering speech, or making the preview eligible for orders. */
  previewSelection():number[]|undefined {
    const pointer=this.primary();
    if(this.dragKind!=="select" || !pointer?.dragging)return;
    const next=this.dragMembers();
    return pointer.sample.shiftKey ? [...new Set([...this.selectedUnits,...next])] : next;
  }

  private dragMembers():number[] {
    const world = this.getWorld();
    const useLasso = this.lassoMode || pathIsCurving(this.dragPath);
    const start = this.dragPath[0];
    const end = this.dragPath[this.dragPath.length - 1];
    if (start === undefined || end === undefined) return [];
    const frame=this.pick.selectionFrame?.();
    const rect = rectFromPoints(start, end);
    if(useLasso) for(const p of this.dragPath){
      rect.minX=Math.min(rect.minX,p.x);
      rect.maxX=Math.max(rect.maxX,p.x);
      rect.minY=Math.min(rect.minY,p.y);
      rect.maxY=Math.max(rect.maxY,p.y);
    }
    const selected: number[] = [];
    for (const entity of world.entities) {
      if (!entity.alive || entity.owner !== this.playerId) continue;
      if (!entityPassesFilter(this.registry, entity, this.filter)) continue;
      const screen=frame ? frame.point(entity) : this.pick.project(entity.x,entity.y);
      if(!screen || !pointInRect(screen,rect))continue;
      if(!useLasso || pointInPolygon(screen,this.dragPath))selected.push(entity.slot);
    }
    return selected;
  }

  private applySelection(selected:number[],additive:boolean):void {
    this.aiming=null;
    this.attackMoveArmed=false;this.patrolArmed=false;
    this.observed=null;
    this.selectedSite=null;
    this.selectedUnits = additive?[...new Set([...this.selectedUnits,...selected])]:selected;
    this.selectedBuildings = [];
    this.showCancelDeselect = false;
  }

  private finishGroupPress(slot: number, timeMs: number): void {
    const press = this.groupPress;
    this.groupPress = null;
    if (press === null || press.slot !== slot) return;
    if (press.saved || timeMs - press.downMs >= this.config.controlGroupLongPressMs) {
      if (!press.saved) this.saveGroup(slot);
      return;
    }
    const last = this.lastGroupTap;
    const isDouble = last !== null && last.slot === slot && timeMs >= last.timeMs && timeMs - last.timeMs <= this.config.doubleTapIntervalMs;
    this.lastGroupTap = isDouble?null:{ slot, timeMs };
    if (isDouble) {
      this.jumpToGroup(slot);
      return;
    }
    this.selectGroup(slot);
  }

  private maybeFireLongPress(timeMs: number): void {
    const press = this.groupPress;
    if (press === null || press.saved) return;
    // During a busy frame a whole tap can be waiting in the input queue.
    // Start the live hold indicator when we actually receive the down.
    // On release, always use the physical gesture duration (above).
    if (timeMs - press.receivedMs >= this.config.controlGroupLongPressMs) {
      this.saveGroup(press.slot);
      press.saved = true;
    }
  }

  private handleKeyGroup(slot: number, timeMs: number): void {
    const last = this.lastKeyGroupTap;
    const isDouble = last !== null && last.slot === slot && timeMs >= last.timeMs && timeMs - last.timeMs <= this.config.doubleTapIntervalMs;
    this.lastKeyGroupTap = isDouble?null:{ slot, timeMs };
    if (isDouble) {
      this.jumpToGroup(slot);
      return;
    }
    this.selectGroup(slot);
  }

  private saveGroup(slot: number): void {
    const index = slot - 1;
    if (index < 0 || index >= this.groups.length) return;
    this.groups[index] = [...this.selectedUnits];
    this.lastGroupTap=this.lastKeyGroupTap=null;
  }

  private selectGroup(slot: number): void {
    const index = slot - 1;
    const group = this.groups[index];
    if (!group?.length) return;
    this.cancelPlacement();
    this.observed=null;
    this.selectedSite=null;
    this.aiming=null;
    this.attackMoveArmed=false;this.patrolArmed=false;
    this.selectedUnits = [...group];
    this.selectedBuildings = [];
    this.showCancelDeselect = false;
  }

  private jumpToGroup(slot: number): void {
    const index = slot - 1;
    const group = this.groups[index];
    if (group === undefined || group.length === 0) return;
    const world = this.getWorld();
    let sx = 0;
    let sy = 0;
    let n = 0;
    const selected=new Set(group);
    for (const entity of world.entities) {
      if (!entity.alive || entity.owner!==this.playerId || !selected.has(entity.slot)) continue;
      sx += entity.x;
      sy += entity.y;
      n += 1;
    }
    if (n === 0) return;
    const x = sx / n;
    const y = sy / n;
    this.camera.jumpToWorld(x, y);
    this.cameraIntents.push({ type: "jump", x, y });
    this.selectGroup(slot);
  }

  private focusUnit(slot:number):void {
    const unit=this.getWorld().entities.find(u=>u.slot===slot && u.owner===this.playerId && u.alive);
    if(!unit) return;
    this.cancelPlacement();
    this.observed=null;
    this.selectedSite=null;
    this.aiming=null;
    this.attackMoveArmed=false;this.patrolArmed=false;
    this.selectedBuildings=[];
    this.selectedUnits=[slot];
    this.showCancelDeselect=false;
    this.camera.jumpToWorld(unit.x,unit.y);
    this.cameraIntents.push({type:"jump",x:unit.x,y:unit.y});
  }

  private cycleIdle(kind: "civ" | "mil"): void {
    const world = this.getWorld();
    const list = kind === "civ" ? idleCivilians(this.registry, world) : idleMilitary(this.registry, world);
    if (list.length === 0) return;
    this.cancelPlacement();
    this.aiming=null;
    this.attackMoveArmed=false;this.patrolArmed=false;
    this.observed=null;
    this.selectedSite=null;
    if (this.multiSelectIdle && this.config.multiSelectToggle) {
      this.selectedUnits = list.map((e) => e.slot);
      this.selectedBuildings = [];
      this.showCancelDeselect = true;
      return;
    }
    // Follow the last slot, not the last array index. Assigning a worker
    // removes them from the idle list before the next tap.
    const cursor=kind==="civ"?this.idleCivCursor:this.idleMilCursor;
    const entity=list.find(e=>e.slot>cursor)??list[0]!;
    if (kind==="civ") this.idleCivCursor=entity.slot;
    else this.idleMilCursor=entity.slot;
    this.focusUnit(entity.slot);
  }

  private jumpAlert(): void {
    const alert = this.getWorld().lastAlert;
    if (alert === null) return;
    this.camera.jumpToWorld(alert.x, alert.y);
    this.cameraIntents.push({ type: "jump", x: alert.x, y: alert.y });
  }

  private jumpMinimap(nx: number, ny: number): void {
    const world = this.getWorld();
    const x = nx * world.mapWidth;
    const y = ny * world.mapHeight;
    this.camera.jumpToWorld(x, y);
    this.cameraIntents.push({ type: "jump", x, y });
  }

  private beginPlacement(buildingId: string): void {
    if(!selectedCivilians(this.registry,this.getWorld(),this.selectedUnits).length)return;
    this.aiming=null;
    this.attackMoveArmed=false;this.patrolArmed=false;
    this.selectedSite=null;
    this.lastUnitTap=null;this.lastBuildingTap=null;
    this.placingBuildingId = buildingId;
    this.placementError="";
    this.lastMouse=null;
    this.wallStart = null;
    this.wallTiles = [];
  }

  private updateWallEnd(sample:ScreenPoint):void {
    if(this.wallStart===null)return;
    const hit=this.placementHit(sample);
    const end={tileX:hitTileX(hit),tileY:hitTileY(hit)};
    const last=this.wallTiles.at(-1);
    if(last && end.tileX===last.tileX && end.tileY===last.tileY)return;
    this.wallTiles=this.placement.traceWallSegment(this.wallStart,end);
  }

  private problem(f:QueuedFoundation, previous:readonly QueuedFoundation[],world:InputWorldView):string {
    if(this.placement.problem) return this.placement.problem(f,previous,world);
    return this.placement.validateBuildingPlacement(f.buildingId,f.tileX,f.tileY,world) ? "" : "Blocked · choose a clear site";
  }

  private finishStandardOrMultiPlace(sample: ScreenPoint): void {
    const buildingId = this.placingBuildingId;
    if (buildingId === null) return;
    const hit = this.placementHit(sample);
    const tileX = hitTileX(hit);
    const tileY = hitTileY(hit);
    const world = this.getWorld();
    const problem=this.problem({buildingId,tileX,tileY},this.queuedFoundations,world);
    if (problem) {
      this.placementError=problem;
      this.lastMouse={x:sample.x,y:sample.y};
      return;
    }
    if (this.multiBuild) {
      this.queuedFoundations = [...this.queuedFoundations, { buildingId, tileX, tileY }];
      this.lastMouse=null;
      return;
    }
    this.emitBuild(buildingId, tileX, tileY);
    this.placingBuildingId = null;
  }

  private finishWallPlacement(): void {
    const buildingId = this.placingBuildingId;
    if (buildingId === null) return;
    const world = this.getWorld();
    const line:QueuedFoundation[]=[];
    const plan=[...this.queuedFoundations];
    let lastIssue="";
    for (const tile of this.wallTiles) {
      const proposed={buildingId,...tile};
      const issue=this.problem(proposed,plan,world);
      if(issue) {lastIssue=issue;continue;}
      line.push(proposed);
      plan.push(proposed);
    }
    this.wallStart=null;
    this.wallTiles=[];
    this.lastMouse=null;
    if(!line.length) { this.placementError=lastIssue; return; }
    if(this.multiBuild) {
      this.queuedFoundations=plan;
    } else {
      for(const f of line) this.emitBuild(f.buildingId,f.tileX,f.tileY);
      this.placingBuildingId=null;
    }
  }

  private confirmMultiBuild(): void {
    const world=this.getWorld();
    if(!this.queuedFoundations.length) return;
    const ready:QueuedFoundation[]=[];
    for(const f of this.queuedFoundations) {
      const problem=this.problem(f,ready,world);
      if(problem) {this.placementError=problem;return;}
      ready.push(f);
    }
    for (const f of ready) this.emitBuild(f.buildingId, f.tileX, f.tileY);
    this.queuedFoundations = [];
    this.placingBuildingId = null;
    this.multiBuild = false;
  }

  private cancelPlacement(): void {
    this.queuedFoundations = [];
    this.placingBuildingId = null;
    this.wallStart = null;
    this.wallTiles = [];
    this.multiBuild = false;
    this.placementError="";
    this.lastMouse=null;
  }

  private placementHit(point:ScreenPoint):PickHit {
    return this.pick.ground?.(point.x,point.y)??this.pick.pick(point.x,point.y);
  }

  private currentPlacementPreview(): PlacementPreview | null {
    const buildingId = this.placingBuildingId;
    if (buildingId === null) return null;
    const world = this.getWorld();
    const tiles=[...this.queuedFoundations,...this.wallTiles.map(t=>({...t,buildingId}))];
    if (!this.wallTiles.length && this.lastMouse && this.pick.ground) {
      const hover=this.placementHit(this.lastMouse);
      tiles.push({buildingId,tileX:hitTileX(hover),tileY:hitTileY(hover)});
    }
    const total:Record<string,number>={};
    const planned:QueuedFoundation[]=[];
    const valid=tiles.map(t=>{
      if(this.problem(t,planned,world)) return false;
      planned.push(t);
      const cost=this.registry.buildingsById.get(t.buildingId)?.cost;
      if(!cost)return false;
      for(const [key,n] of Object.entries(cost)) total[key]=(total[key]??0)+n;
      return true;
    });
    if(!planned.length) Object.assign(total,this.registry.buildingsById.get(buildingId)?.cost);
    return {buildingId,tiles,valid,total,stoneCost:total.stone??0,woodCost:total.wood??0};
  }

  private activateCommandSlot(index: number): void {
    const world = this.getWorld();
    if (this.selectedBuildings.length > 0) {
      const building = world.buildings.find((b) => b.slot === this.selectedBuildings[0] && b.alive && b.owner===this.playerId);
      if (!building || world.report?.workshops[building.slot]?.ready===false) return;
      const trainable = this.registry.units.filter(
        (u) => trainsHere(this.registry,building.typeId,u,world.age) && !(world.sovereign && u.upgrade_line==="hero_warrior"),
      );
      const recruits = [...trainable, ...availableMercenaries(this.registry,building.typeId,world.age)];
      const unit = recruits[index];
      if (unit !== undefined) {
        this.emitTrain(unit.id);
        return;
      }
      const techs = this.registry.technologies.filter(
        (t) => t.building_id === building.typeId && t.age <= world.age,
      );
      const tech = techs[index - recruits.length];
      if (tech !== undefined) this.emitResearch(tech.id);
      return;
    }
    if (this.selectedUnits.length && selectedCivilians(this.registry, world, this.selectedUnits).length===this.selectedUnits.length) {
      const hasHearth=world.buildings.some(b=>b.owner===this.playerId && b.alive && b.typeId==="home_base");
      const buildable = this.registry.buildings.filter((b) => b.age <= world.age && (!hasHearth || b.id !== "home_base"));
      const building = buildable[index];
      if (building !== undefined) this.beginPlacement(building.id);
    }
  }

  private issueDelivery(only?:number):void {
    const world=this.getWorld();
    const selected=new Set(selectedCivilians(this.registry,world,this.selectedUnits));
    const trips=new Map<number,number[]>();
    for(const u of world.entities) {
      if(!selected.has(u.slot) || (u.carryAmount??0)<1)continue;
      const resource=this.registry.resources.types[u.carryResource??-1]?.id;
      let best=Infinity,chosen=-1;
      for(const b of world.buildings){
        if(!b.alive || b.owner!==this.playerId || (only!==undefined && b.slot!==only) ||
          world.report?.workshops[b.slot]?.ready===false)continue;
        if(b.typeId!=="home_base" && b.typeId!=="supply_outpost" &&
           !(resource==="food" && b.typeId==="granary_silo") &&
           !(resource==="wood" && b.typeId==="timber_yard"))continue;
        const def=this.registry.buildingsById.get(b.typeId);
        const size=def?.footprint.split("x").map(Number);
        const d=Math.hypot(u.x-b.tileX-(size?.[0]??2)/2,u.y-b.tileY-(size?.[1]??2)/2);
        if(d<best){ best=d;chosen=b.slot; }
      }
      if(chosen<0)continue;
      const group=trips.get(chosen)??[];
      group.push(u.slot);
      trips.set(chosen,group);
    }
    for(const [buildingSlot,entityIds] of trips)this.emit({
      type:"deliver",tick:world.tick,playerId:this.playerId,buildingSlot,entityIds,
    });
  }

  private issuePopulateSelected(): void {
    const world = this.getWorld();
    const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
    if (civilians.length === 0) return;
    const target=populateTarget(this.registry,world);
    if (target === undefined) return;
    this.emitPopulate(civilians, target.slot);
  }

  private canPatrol():boolean {
    const world=this.getWorld();
    return world.gameplayRulesVersion===2&&world.patrolAvailable===true&&this.selectedUnits.length>0;
  }

  private emitDestination(type:"move"|"attackMove"|"patrol",x:number,y:number):void {
    if(type==="patrol"&&!this.canPatrol())return;
    const world = this.getWorld();
    const point=orderPoint(x,y,world);
    if(!point)return;
    this.emit({
      type,
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
      ...point,
    });
  }

  private emitAttack(targetId: number, targetKind: "unit" | "building"): void {
    const world = this.getWorld();
    const target=(targetKind==="unit"?world.entities:world.buildings).find(t=>t.slot===targetId && t.alive);
    const relation=target && world.playerRelations?.[target.owner];
    // The native simulation rejects attacks on neutral and allied actors.
    // Retain the selected force/current order and inspect the actor instead
    // of inventing a red attack marker for a rejected command.
    if(target && (relation==="Ally" || relation==="Neutral")){
      this.observed={kind:targetKind,slot:target.slot,owner:target.owner,typeId:target.typeId,nonHostileTap:true};
      return;
    }
    this.emit({
      type: "attack",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
      targetId,
      targetKind,
    });
  }

  private emitRepair(entityIds: readonly number[], buildingSlot: number): void {
    const world = this.getWorld();
    this.emit({
      type: "repair",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...entityIds],
      buildingSlot,
    });
  }

  private emitPopulate(entityIds: readonly number[], buildingSlot: number): void {
    const world = this.getWorld();
    this.emit({
      type: "populate",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...entityIds],
      buildingSlot,
    });
  }

  private emitBuild(buildingId: string, tileX: number, tileY: number): void {
    const world = this.getWorld();
    const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
    if (!civilians.length) return;
    this.emit({
      type: "build",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: civilians,
      buildingId,
      x: toFixed(tileX),
      y: toFixed(tileY),
    });
  }

  private emitStop(): void {
    if (this.selectedUnits.length === 0) return;
    this.aiming=null;
    this.attackMoveArmed=false;this.patrolArmed=false;
    const world = this.getWorld();
    this.emit({
      type: "stop",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
    });
  }

  private emitHold(): void {
    if (this.selectedUnits.length === 0) return;
    this.aiming=null;
    this.attackMoveArmed=false;this.patrolArmed=false;
    const world = this.getWorld();
    this.emit({
      type: "holdPosition",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
    });
  }

  private trainingProjection(world:InputWorldView):TrainingProjection|undefined {
    if(!world.report){this.projectedTraining=null;return undefined;}
    if(this.projectedTraining?.report!==world.report)this.projectedTraining={report:world.report,stocks:{...world.stocks},queued:new Map()};
    return this.projectedTraining;
  }

  trainBatchEstimate(unitId:string){
    const world=this.getWorld();
    return productionBatch(this.registry,world,this.selectedBuildings,unitId,this.trainingProjection(world));
  }

  private emitTrain(unitId: string): void {
    const world = this.getWorld(),projection=this.trainingProjection(world);
    const {candidates,affordable,cost}=productionBatch(this.registry,world,this.selectedBuildings,unitId,projection);
    const key=unitId+":"+candidates.join(",");
    if(key!==this.trainBatchKey){this.trainBatchKey=key;this.trainBatchCursor=0;}
    const {order,cursor}=fairProductionOrder(world,candidates,affordable,this.trainBatchCursor,projection);
    this.trainBatchCursor=cursor;
    if(projection)reserveProjectedTraining(world,projection,order,affordable,cost);
    // The worker still admits and charges each existing command. Only the
    // order under a shared shortage changes, favoring less busy buildings.
    for(const slot of order)this.emit({type:"train",tick:world.tick,playerId:this.playerId,buildingSlot:slot,unitId});
  }

  private emitResearch(techId: string): void {
    const slot = this.selectedBuildings[0];
    if (slot === undefined) return;
    const world = this.getWorld();
    this.emit({
      type: "research",
      tick: world.tick,
      playerId: this.playerId,
      buildingSlot: slot,
      techId,
    });
  }

  private emitAgeUp(): void {
    const world = this.getWorld();
    if (world.age >= (world.endAge??18)) return;
    const slot = world.buildings.find(b=>b.typeId==="home_base" && b.alive && b.owner===this.playerId)?.slot;
    if (slot === undefined) return;
    this.emit({
      type: "ageUp",
      tick: world.tick,
      playerId: this.playerId,
      buildingSlot: slot,
    });
  }

  private emit(command: PlayerCommand): void {
    const batch=this.commands;
    batch.push(command);
    const send=this.onOrders;
    if (send && batch.length===1) {
      // Finish the current gesture (a wall may span many tiles), then send
      // before the next paint. A manually drained batch cannot be sent twice.
      queueMicrotask(()=>{
        if(this.commands===batch)send(this.drainCommands());
      });
    }
  }

  private stopTouchCoast():void {
    this.touchFlick=this.touchCoast=null;
  }

  private advanceTouchCoast(timeMs:number,elapsedMs:number):void {
    const coast=this.touchCoast;
    if(!coast)return;
    // A flick is a tiny presentation-only tail. A background-tab frame
    // gap or a fresh input must never move the camera unexpectedly.
    if(!Number.isFinite(elapsedMs)||elapsedMs<0||elapsedMs>100||timeMs-coast.released>220||this.keysDown.size){
      this.stopTouchCoast();return;
    }
    const dt=Math.min(elapsedMs,coast.remaining);
    const fraction=(coast.remaining-dt/2)/180;
    coast.remaining-=dt;
    this.panTouch({x:0,y:0},{x:coast.vx*dt*fraction,y:coast.vy*dt*fraction});
    if(coast.remaining<=0)this.stopTouchCoast();
  }

  private panTouch(from:ScreenPoint,to:ScreenPoint):void {
    this.lastUnitTap=null;this.lastBuildingTap=null;
    const dx=to.x-from.x,dy=to.y-from.y;
    if(!dx&&!dy)return;
    this.camera.panByScreen(dx,dy);
    this.cameraIntents.push({type:"pan",dx,dy});
  }

  private touchPointerCount(): number {
    let n = 0;
    for (const p of this.pointers.values()) {
      if (p.sample.pointerType === "touch") n += 1;
    }
    return n;
  }

  private beginTwoFingerCamera(): void {
    this.dragKind = "camera";
    this.dragPath = [];
    this.lastMouse=null;
    this.lastUnitTap=null;this.lastBuildingTap=null;
    this.wallStart=null;
    this.wallTiles=[];
    const pts = this.touchPoints();
    if (pts.length < 2) return;
    const a = pts[0];
    const b = pts[1];
    if (a === undefined || b === undefined) return;
    this.pinchStartDist = Math.max(distanceSafe(a, b), 1);
    this.pinchStartZoom = this.camera.getZoomTiles();
    this.pinchAngle=Math.atan2(b.y-a.y,b.x-a.x);
    this.twisting=false;
    this.queuedRotation=0;
    this.twoFingerMid = midpoint(a, b);
  }

  // Use the actual projection so zoom and yaw work on rotated maps and
  // non-native resolution canvases. No simulation coordinates change.
  private anchorCamera(ground:PickHit, point:ScreenPoint):void {
    const p=this.pick.project(ground.x,ground.y);
    const dx=point.x-p.x,dy=point.y-p.y;
    if(Math.abs(dx)+Math.abs(dy)<.0001)return;
    this.camera.panByScreen(dx,dy);
    this.cameraIntents.push({type:"pan",dx,dy});
  }

  private flushCamera(): void {
    if(!this.cameraPending)return;
    this.cameraPending=false;
    const pts = this.touchPoints();
    if (pts.length < 2) return;
    const a = pts[0];
    const b = pts[1];
    if (a === undefined || b === undefined) return;
    const mid = midpoint(a, b);
    const prev=this.twoFingerMid??mid;
    const ground=this.pick.ground?.(prev.x,prev.y);
    this.lastMouse=null;
    this.twoFingerMid = mid;
    const dist = Math.max(distanceSafe(a, b), 1);
    // A dead zone keeps ordinary two-finger panning and pinching level.
    // Normalize across the +/- pi boundary, including near-vertical drags.
    const angle=Math.atan2(b.y-a.y,b.x-a.x);
    const delta=Math.atan2(Math.sin(angle-this.pinchAngle),Math.cos(angle-this.pinchAngle));
    if(dist<72 || this.pinchStartDist<72) this.pinchAngle=angle;
    else if(this.twisting || Math.abs(delta)>.29){
      this.camera.rotateBy(this.twisting?delta:delta-Math.sign(delta)*.29);
      this.twisting=true;
      this.pinchAngle=angle;
    }
    const zoom=this.pinchStartZoom * (this.pinchStartDist / dist);
    const next = clampZoomTiles(zoom, this.config);
    if (next!==this.camera.getZoomTiles()) {
      this.camera.setZoomTiles(next);
      this.cameraIntents.push({ type: "zoom", tiles: next });
    }
    // At a zoom limit, a reversal should work immediately. The user
    // shouldn't have to retrace the excess distance between their fingers.
    if (next!==zoom) {
      this.pinchStartDist=dist;
      this.pinchStartZoom=next;
    }
    if(ground)this.anchorCamera(ground,mid);
    else {
      const dx=mid.x-prev.x,dy=mid.y-prev.y;
      this.camera.panByScreen(dx,dy);
      this.cameraIntents.push({type:"pan",dx,dy});
    }
  }

  private touchPoints(): ScreenPoint[] {
    const pts: ScreenPoint[] = [];
    for (const p of this.pointers.values()) {
      if (p.sample.pointerType === "touch") pts.push(p.last);
    }
    return pts;
  }

  private applyEdgeScroll(elapsedMs:number):void {
    if(!this.lastPointer && !this.keysDown.size) return;
    const view = this.pick.viewport();
    const edge=view.width*.56*Math.min(50,elapsedMs)/1000;
    let dx=0,dy=0;
    const p=this.lastPointer;
    if(p){
      if(p.x<=8) dx=edge;
      if(p.x>=view.width-8) dx=-edge;
      if(p.y<=8) dy=edge;
      if(p.y>=view.height-8) dy=-edge;
    }
    const panKeys = this.keysDown;
    if (panKeys.has("w") || panKeys.has("arrowup")) dy = edge;
    if (panKeys.has("s") && this.selectedUnits.length === 0) dy = -edge;
    if (panKeys.has("arrowdown")) dy = -edge;
    if (panKeys.has("a") && this.selectedUnits.length === 0) dx = edge;
    if (panKeys.has("arrowleft")) dx = edge;
    if (panKeys.has("d") || panKeys.has("arrowright")) dx = -edge;
    if (dx !== 0 || dy !== 0) {
      this.camera.panByScreen(dx, dy);
    }
  }
}

function fromPointerEvent(ev: PointerEvent): PointerSample {
  const pointerType: PointerSample["pointerType"] =
    ev.pointerType === "touch" || ev.pointerType === "pen" ? ev.pointerType : "mouse";
  return {
    pointerId: ev.pointerId,
    pointerType,
    x: ev.clientX,
    y: ev.clientY,
    button: ev.button,
    buttons: ev.buttons,
    timeMs: ev.timeStamp,
    shiftKey: ev.shiftKey,
    ctrlKey: ev.ctrlKey,
    altKey: ev.altKey,
    metaKey: ev.metaKey,
  };
}

function fromKeyEvent(ev: KeyboardEvent): KeySample {
  return {
    key: ev.key,
    code: ev.code,
    timeMs: ev.timeStamp,
    repeat: ev.repeat,
    shiftKey: ev.shiftKey,
    ctrlKey: ev.ctrlKey,
    altKey: ev.altKey,
    metaKey: ev.metaKey,
  };
}

function normalizeKey(sample: KeySample): string {
  return sample.key.toLowerCase();
}

function matchHotkey(binding: string, sample: KeySample): boolean {
  const parts = binding.split("+").map((p) => p.trim());
  const keyPart = parts[parts.length - 1];
  if (keyPart === undefined) return false;
  const needShift = parts.some((p) => p.toLowerCase() === "shift");
  const needCtrl = parts.some((p) => p.toLowerCase() === "ctrl");
  if (needShift !== sample.shiftKey) return false;
  if (needCtrl !== (sample.ctrlKey || sample.metaKey)) return false;
  if (parts.some((p) => p.toLowerCase() === "alt") !== sample.altKey) return false;
  const want = keyPart.toLowerCase();
  const got = sample.key.toLowerCase();
  if (want === "tab") return got === "tab";
  if (want === "space") return got === " " || got === "space" || sample.code === "Space";
  if (want === "home") return got === "home";
  return got === want;
}

function digitSlot(sample: KeySample): number | null {
  if (sample.key >= "1" && sample.key <= "9") return Number(sample.key);
  const digit = sample.code.match(/^Digit([1-9])$/);
  if (digit !== null && digit[1] !== undefined) return Number(digit[1]);
  return null;
}

// A pitched camera can see past the playfield. Keep orders from both the
// world and tactical map inside the last tile even after fixed-point rounding.
function orderPoint(x:number,y:number,world:InputWorldView) {
  if(!Number.isFinite(x) || !Number.isFinite(y) || world.mapWidth<1 || world.mapHeight<1)return;
  return {
    x:toFixed(Math.max(.5,Math.min(world.mapWidth-.5,x))),
    y:toFixed(Math.max(.5,Math.min(world.mapHeight-.5,y))),
  };
}

function hitTileX(hit: PickHit): number {
  if (hit.kind === "ground") return hit.tileX;
  return Math.floor(hit.x);
}

function hitTileY(hit: PickHit): number {
  if (hit.kind === "ground") return hit.tileY;
  return Math.floor(hit.y);
}

function distanceSafe(a: ScreenPoint, b: ScreenPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function cycleFood<T extends {siteKind?:number}>(nearby:T[]):T[]{
  const groups=new Map<number,T[]>();
  for(const entry of nearby){
    const type=entry.siteKind===13?11:entry.siteKind??0;
    let group=groups.get(type);
    if(!group) groups.set(type,group=[]);
    group.push(entry);
  }
  const sources:T[]=[];
  const priority=[6,10,11,8];
  const order=[...priority,...[...groups.keys()].filter(kind=>!priority.includes(kind))];
  for(let i=0;sources.length<nearby.length;i++){
    for(const kind of order){
      const site=groups.get(kind)?.[i];
      if(site) sources.push(site);
    }
  }
  return sources;
}
