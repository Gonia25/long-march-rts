import { trainsHere,footSoldier,fortCapacity } from "../sim/data/forts";
import { ACTION_NAMES, ACTION_DETAILS, type SpecialAction } from "../sim/data/actions";
import { watchBanner } from "./firstWatch";
import { tetherTime, trainingQuote, trainingFlags, constructionSeconds } from "../sim/data/advances";
import { hearthUnitStats, hearthBuildingStats } from "../sim/data/hearthBonuses";
import { SIM_TICK_HZ } from "../sim/world/clock";
/**
 * Age 1 carved-wood HUD: illustrated resource icons, Hearth Age emblem,
 * portrait + command grid, carved minimap, and notification toasts.
 * Layout copy and control labels come from DataRegistry / controls.json.
 */

import { availableMercenaries } from "../sim/data/mercenaryRoster";
import type { DataRegistry } from "../sim/data/registry";
import type { InputController } from "../input/InputController";
import { homeOrderSelection,residentReleaseMessage,ReleasedResidentArrivals,homeFeedbackLane,type FeedbackKind } from "../input/homeOrders";
import { refundableTails } from "../input/productionBatch";
import { idleCivilians, isCivilianType, isMilitaryType, isPopulateBuilding, populateTarget, powerUnlockAge, selectedCivilians } from "../input/classify";
import { ageRequirement, blocked, clockText, costLine, hearthOwner, shownStat, orderName, shortName, siteName, siteStock } from "./hearth";
import type { InputHudState, InputWorldView, SelectionFilter } from "../input/types";
import { manualEntries,paintEntry,type ManualSection } from "./hearthManual";
import { HUD_CSS, HUD_STYLE_ID } from "./hudStyles";
import { drawMinimap, minimapNormFromEvent } from "./minimap";
import { mapRelationDescription } from "./hud/mapRelationColors";
import { openFieldMap, type FieldMap } from "./fieldMap";
import { ObjectiveRibbon } from "./objectiveRibbon";
import { fieldIcon } from "./hud/fieldIcons";
import { groupHealth, healthDetails, healthPct, type UnitHealth } from "./hud/selectionReadout";
import { openVillage,type IdleWorkTransport } from "./village";
import { applyTheme, setThemeEra, themeEraFromAge } from "./theme";
const resourceCard=(id:string)=>import.meta.env.BASE_URL+"assets/age1/portraits/"+id+".webp";
import { createAgeEmblem, createCommandIcon, createPopIcon, createPortrait } from "./hud/icons";
import { ensureCarvedPanelStyles } from "./carvedPanel";

export type HudLayoutKind = "ipad_landscape" | "phone_landscape";

export interface GameHUDOptions {
  onPlan?:()=>void;
  idleWorkPreview?:IdleWorkTransport;
  registry: DataRegistry;
  controller: InputController;
  getWorld: () => InputWorldView;
  document?: Document;
}

export class GameHUD {
  private readonly registry: DataRegistry;
  private readonly onPlan:(()=>void)|undefined;
  private readonly idleWorkPreview:IdleWorkTransport|undefined;
  private readonly controller: InputController;
  private readonly getWorld: () => InputWorldView;
  private readonly doc: Document;
  private root: HTMLElement | null = null;
  private layout: HudLayoutKind = "ipad_landscape";
  private expandRates = false;
  private minimapPointer: number | null = null;
  private groupHold:{button:HTMLButtonElement;id:number;x:number;y:number}|undefined;
  private readonly clearPointers=():void=>{
    this.minimapPointer=null;
    this.clearGroup();
    this.clearPeek();
  };
  private clearGroup():void {
    if(!this.groupHold)return;
    delete this.groupHold.button.dataset.holding;
    this.groupHold=undefined;
    this.controller.hudAction({type:"cancelGroupPress"});
  }
  private raf = 0;
  private mapSurface?:HTMLCanvasElement;
  private mapRect:InputWorldView["viewport"];
  private mapRelations:InputWorldView["playerRelations"];
  private mapTick=-1;
  private fieldMap:FieldMap|undefined;
  private watch:ReturnType<typeof watchBanner>|undefined;
  private objective:ObjectiveRibbon|undefined;
  private village: ((world:InputWorldView)=>boolean)|undefined;
  private lastAbilityTick=-1;
  private commandSignature = "";
  private researchReport:InputWorldView["report"];
  private pendingResearch=new Set<string>();
  private queueSignature = "";
  private topSignature = "";
  private portraitSignature = "";
  private groupHealthSource:InputWorldView["entities"]|undefined;
  private groupHealthSignature="";
  private groupReadout:UnitHealth|undefined;
  private groupHealthRows:ReadonlyMap<string,UnitHealth>=new Map();
  private lastAttack = -1;
  private toastUntil = 0;
  private help="";
  private lastDelivery=-1;
  private pressedUntil=0;
  private confirmedSite="";
  private homeRow:HTMLElement|null=null;
  private homeRowReport:InputWorldView["report"]=undefined;
  private homeRowSelection="";
  private homeReleasePending=new Map<number,{tick:number;seen:number}>();
  private readonly releasedResidents=new ReleasedResidentArrivals();
  private peek:HTMLElement|null=null;
  private peekTimer:number|undefined;
  private pendingClock=0;
  private previousOrders = new Map<number,string>();
  private previousUnits = new Map<number,string>();
  private previousResearch = new Set<string>();
  private hasLiveReport=false;
  private lastTick=-1;
  private selectedInfo="";
  private statusSignature="";

  constructor(options: GameHUDOptions) {
    this.registry = options.registry;
    this.onPlan=options.onPlan;
    this.idleWorkPreview=options.idleWorkPreview;
    this.controller = options.controller;
    this.getWorld = options.getWorld;
    this.doc = options.document ?? document;
  }

  private readonly villageKeys=(event:KeyboardEvent):void=>{
    if(this.onPlan&&event.key.toLowerCase()==="p"&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&
       !event.repeat&&!this.fieldMap&&!this.village&&!event.isComposing&&!this.doc.querySelector("dialog[open],.lm-screen")&&
       !(event.target instanceof HTMLElement&&event.target.closest("input,textarea,select,[contenteditable=true]"))){
      event.preventDefault();event.stopPropagation();this.onPlan();return;
    }
    const mapOpen=this.root?.querySelector(".lm-survey");
    const toggle=event.key.toLowerCase()==="m"&&!event.ctrlKey&&!event.altKey&&!event.metaKey;
    if(mapOpen){
      event.stopPropagation();
      if(!event.repeat && (event.key==="Escape"||toggle)){
        event.preventDefault();
        this.fieldMap?.close();
      }
      if(event.key==="Tab"){
        const available=Array.from(mapOpen.querySelectorAll<HTMLButtonElement>("button:not([disabled]):not([hidden])"));
        const index=available.indexOf(this.doc.activeElement as HTMLButtonElement);
        event.preventDefault();
        available[(index+available.length+(event.shiftKey?-1:1))%available.length]?.focus();
      }
      return;
    }
    if(!this.village && toggle && !event.repeat && !this.controller.getState().pausedMenu
        && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement)
        && !this.doc.querySelector("dialog[open],.lm-screen")){
      event.stopPropagation();
      this.root?.querySelector<HTMLButtonElement>('[data-testid="map-expand"]')?.click();
    }
    if(!this.village)return;
    const modal=this.root?.querySelector(".lm-village-shade");
    if(!modal)return;
    event.stopPropagation();
    if(event.key==="Escape"){
      event.preventDefault();
      modal.remove();
      this.root?.querySelector<HTMLButtonElement>("[data-testid='hud-pop']")?.focus({preventScroll:true});
    }
  };

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ era: "ancient", root: this.doc.documentElement, document: this.doc });
    const fallback = this.controller.config.phoneMinimapPx * 4;
    this.layout = this.detectLayout(host.clientWidth || fallback * 2, host.clientHeight || fallback * 2);
    this.ensureStyles();
    const root = this.doc.createElement("div");
    root.className = "lm-hud";
    root.dataset.testid = "game-hud";
    host.append(root);
    this.root = root;
    this.doc.defaultView?.addEventListener("keydown",this.villageKeys,true);
    this.doc.defaultView?.addEventListener("blur",this.clearPointers);
    const stop = (ev: Event): void => {
      ev.stopPropagation();
    };
    root.addEventListener("pointerdown", stop);
    root.addEventListener("pointerup", stop);
    root.addEventListener("pointermove", stop);
    root.addEventListener("pointercancel", stop);
    root.addEventListener("wheel", stop);
    this.render();
    this.tick();
  }

  unmount(): void {
    this.doc.defaultView?.removeEventListener("keydown",this.villageKeys,true);
    this.doc.defaultView?.removeEventListener("blur",this.clearPointers);
    this.clearPointers();
    this.fieldMap?.close();
    this.fieldMap=undefined;
    this.watch=undefined;
    this.objective=undefined;
    this.village=undefined;
    this.clearPeek();
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.minimapPointer = null;
    this.root?.remove();
    this.root = null;
  }

  setLayout(layout: HudLayoutKind): void {
    if (layout===this.layout) return;
    this.clearPointers();
    this.layout = layout;
    this.commandSignature=this.topSignature=this.portraitSignature=this.statusSignature=this.selectedInfo="";
    this.render();
  }

  detectLayout(width: number, height: number): HudLayoutKind {
    const phoneCeiling = this.controller.config.phoneMinimapPx * 4;
    return Math.min(width, height) <= phoneCeiling ? "phone_landscape" : "ipad_landscape";
  }

  update(): void {
    if (this.root === null) return;
    this.sync();
  }

  private tick = (): void => {
    const state=this.controller.getState();
    if(state.pausedMenu && (this.minimapPointer!==null || this.groupHold))this.clearPointers();
    if (!state.pausedMenu) this.sync(state);
    else if(this.fieldMap){this.fieldMap.close();this.fieldMap=undefined;}
    else if(this.village){
      this.root?.querySelector(".lm-village-shade")?.remove();
      this.village=undefined;
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private ensureStyles(): void {
    if (this.doc.getElementById(HUD_STYLE_ID) === null) {
      const style = this.doc.createElement("style");
      style.id = HUD_STYLE_ID;
      style.textContent = HUD_CSS;
      this.doc.head.append(style);
    }
    ensureCarvedPanelStyles(this.doc);
  }

  private render(): void {
    const root = this.root;
    if (root === null) return;
    const cfg = this.controller.config;
    const phone = this.layout === "phone_landscape";
    root.className = phone ? "lm-hud lm-phone" : "lm-hud";
    const village=root.querySelector(".lm-village-shade");
    this.fieldMap?.close();
    this.fieldMap=undefined;
    this.watch=undefined;
    this.objective=undefined;
    root.replaceChildren();

    const top = this.doc.createElement("div");
    top.className = "lm-top";
    top.dataset.testid = "hud-top-bar";
    top.title = phone ? cfg.hudLayouts.phoneTopBar : cfg.hudLayouts.ipadTopBar;
    top.addEventListener("click", () => {
      if (!phone) return;
      this.expandRates = !this.expandRates;
      root.classList.toggle("lm-expand-rates", this.expandRates);
    });
    root.append(top);

    const bl = this.doc.createElement("div");
    bl.className = "lm-bottom-left";
    bl.dataset.testid = "hud-bottom-left";
    root.append(bl);

    const wrap = this.doc.createElement("div");
    wrap.className = "lm-minimap-wrap";
    const canvas = this.doc.createElement("canvas");
    canvas.className = "lm-minimap";
    canvas.dataset.testid = "minimap";
    const size = phone ? cfg.phoneMinimapPx : Math.max(168, cfg.phoneMinimapPx + cfg.zoomMinTiles);
    const density = Math.min(2, this.doc.defaultView?.devicePixelRatio ?? 1);
    canvas.width = Math.round(size * density);
    canvas.height = Math.round(size * density);
    canvas.setAttribute("aria-label", "Map · tap or drag to move the camera");
    canvas.title = "Tap or drag to move the camera · right click to order · M for field map";
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    wrap.append(canvas);
    this.bindMinimap(canvas);
    this.attachBorderButtons(wrap, phone);
    bl.append(wrap);

    const center = this.doc.createElement("div");
    center.className = "lm-center";
    center.dataset.testid = "hud-filter-groups";
    const pill = this.doc.createElement("div");
    pill.className = "lm-pill";
    pill.dataset.testid = "selection-filter-bar";
    for (const filter of cfg.filterToggles) {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.dataset.filter = filter;
      btn.dataset.testid = `filter-${filter.toLowerCase()}`;
      btn.textContent = phone ? filter.slice(0, 3) : filter;
      btn.title=filter==="Military"?"Military · double-tap a soldier to select the visible army":filter==="Civilians"?"Civilians · selection filter":"All units · selection filter";
      btn.addEventListener("click", () => this.controller.hudAction({ type: "filter", filter }));
      pill.append(btn);
    }
    const lasso = this.doc.createElement("button");
    lasso.type = "button";
    lasso.dataset.testid = "lasso-toggle";
    lasso.textContent = "Lasso";
    lasso.setAttribute("aria-label","Lasso selection");
    lasso.title="Touch: off pans empty ground · on draws a group selection";
    lasso.addEventListener("click", () => this.controller.hudAction({ type: "toggleLasso" }));
    pill.append(lasso);
    const multiIdle = this.doc.createElement("button");
    multiIdle.type = "button";
    multiIdle.dataset.testid = "multi-select-idle";
    multiIdle.textContent = "Multi";
    multiIdle.title="Multi idle selection · Workers or Army selects all idle units when on";
    multiIdle.setAttribute("aria-label","Select all idle workers or troops when Multi is on");
    multiIdle.addEventListener("click", () => this.controller.hudAction({ type: "toggleMultiSelectIdle" }));
    pill.append(multiIdle);
    center.append(pill);

    const groups = this.doc.createElement("div");
    groups.className = "lm-groups";
    groups.dataset.testid = "control-groups";
    for (const slot of cfg.controlGroupSlots) {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.dataset.group = String(slot);
      btn.dataset.testid = "group-"+slot;
      btn.title="Hold to save selection · tap to select · double tap to center";
      btn.textContent = String(slot);
      btn.style.setProperty("--hold-ms",cfg.controlGroupLongPressMs+"ms");
      const cancel=(ev:PointerEvent)=>{
        if(this.groupHold?.id===ev.pointerId && this.groupHold.button===btn)this.clearGroup();
      };
      btn.addEventListener("pointercancel",cancel);
      btn.addEventListener("lostpointercapture",cancel);
      btn.addEventListener("contextmenu",event=>event.preventDefault());
      btn.addEventListener("pointerdown", (ev) => {
        if(ev.button!==0 || (ev.isTrusted&&!ev.isPrimary) || this.groupHold)return;
        ev.preventDefault();
        if(ev.isTrusted) {
          try {btn.setPointerCapture(ev.pointerId);} catch {return;}
        }
        this.groupHold={button:btn,id:ev.pointerId,x:ev.clientX,y:ev.clientY};
        btn.dataset.holding="true";
        this.controller.hudAction({ type: "groupDown", slot, timeMs: ev.timeStamp, receivedMs: performance.now() });
      });
      const moved=(ev:PointerEvent)=>{
        const h=this.groupHold;
        if(!h || h.id!==ev.pointerId || h.button!==btn)return true;
        if(Math.hypot(h.x-ev.clientX,h.y-ev.clientY)<=16)return false;
        this.clearGroup();
        return true;
      };
      btn.addEventListener("pointermove",moved);
      btn.addEventListener("pointerup", (ev) => {
        if(moved(ev))return;
        this.groupHold=undefined;
        delete btn.dataset.holding;
        this.controller.hudAction({ type: "groupUp", slot, timeMs: ev.timeStamp });
      });
      groups.append(btn);
    }
    const expand=this.doc.createElement("button");
    expand.type="button";expand.dataset.testid="map-expand";
    expand.title="Field map · M";
    expand.className="lm-map-expand";
    expand.setAttribute("aria-label","Open field map");
    expand.setAttribute("aria-keyshortcuts","M");
    expand.append(fieldIcon(this.doc,"expand"));
    expand.addEventListener("click",()=>{
      this.fieldMap?.close();
      this.controller.cancelGesture();
      this.fieldMap=openFieldMap(root,this.registry,this.controller,this.getWorld,text=>this.notice(text));
      this.fieldMap.update(this.getWorld(),this.controller.getState());
    });
    groups.append(expand);
    center.append(groups);
    bl.append(center);

    const dock = this.doc.createElement("div");
    dock.className = "lm-command-dock lm-hidden";
    dock.dataset.testid = "hud-command-dock";
    const portrait = this.doc.createElement("div");
    portrait.className = "lm-portrait";
    portrait.dataset.testid = "hud-portrait";
    dock.append(portrait);
    const right = this.doc.createElement("div");
    right.className = "lm-right";
    right.dataset.testid = "hud-command-panel";
    dock.append(right);
    root.append(dock);

    const cancel = this.doc.createElement("button");
    cancel.type = "button";
    cancel.className = "lm-cancel lm-hidden";
    cancel.dataset.testid = "cancel-deselect";
    cancel.textContent = "Cancel / Deselect";
    cancel.addEventListener("click", () => this.controller.hudAction({ type: "cancelDeselect" }));
    root.append(cancel);

    const place = this.doc.createElement("div");
    place.className = "lm-place-actions lm-hidden";
    place.dataset.testid = "multi-build-actions";
    const check = this.doc.createElement("button");
    check.type = "button";
    check.dataset.testid = "multi-build-confirm";
    check.textContent = "✓";
    check.setAttribute("aria-label","Confirm building plan");
    check.addEventListener("click", () => this.controller.hudAction({ type: "confirmMultiBuild" }));
    const cancelPlace = this.doc.createElement("button");
    cancelPlace.type = "button";
    cancelPlace.dataset.testid = "multi-build-cancel";
    cancelPlace.textContent = "X";
    cancelPlace.addEventListener("click", () => this.controller.hudAction({ type: "cancelMultiBuild" }));
    const rotate = this.doc.createElement("button");
    rotate.type = "button";
    rotate.dataset.testid = "rotate-placement";
    rotate.textContent = "⟳";
    rotate.addEventListener("click", () => this.controller.hudAction({ type: "rotatePlacement" }));
    place.append(rotate, check, cancelPlace);
    root.append(place);

    const toasts = this.doc.createElement("div");
    toasts.className = "lm-toasts";
    toasts.dataset.testid = "hud-toasts";
    root.append(toasts);

    const site=this.doc.createElement("aside");
    site.dataset.testid="site-card";
    site.className="lm-site lm-hidden";
    const text=this.doc.createElement("span");
    text.dataset.testid="site-label";
    const assign=this.doc.createElement("button");
    assign.type="button";
    assign.dataset.testid="site-assign";
    assign.addEventListener("click",()=>{
      const slot=this.controller.getState().selectedSite;
      if(slot!=null) this.controller.hudAction({type:"assignIdle",siteId:slot});
    });
    const close=this.doc.createElement("button");
    close.type="button";
    close.textContent="×";
    close.setAttribute("aria-label","Close resource details");
    close.addEventListener("click",()=>this.controller.hudAction({type:"dismissSite"}));
    const art=this.doc.createElement("img");
    art.alt="";
    art.draggable=false;
    art.className="lm-site-art";
    site.append(art,text,assign,close);
    root.append(site);
    const scout=this.doc.createElement("aside");
    scout.dataset.testid="observed-card";
    scout.className="lm-site lm-observed lm-hidden";
    const details=this.doc.createElement("span");
    details.dataset.testid="observed-details";
    const dismiss=this.doc.createElement("button");
    dismiss.type="button";
    dismiss.textContent="×";
    dismiss.setAttribute("aria-label","Close inspection");
    dismiss.addEventListener("click",()=>this.controller.hudAction({type:"dismissSite"}));
    scout.append(details,dismiss);
    root.append(scout);
    if(village)root.append(village);

    this.sync();
  }

  private attachBorderButtons(wrap: HTMLElement, phone: boolean): void {
    const buttons = this.controller.config.minimapButtons;
    const wanted = phone ? buttons.filter((b) => b.id === "btn_attack_move" || b.id === "btn_idle_civ") : buttons;
    wanted.forEach((def, i) => {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "lm-border-btn";
      btn.dataset.testid = def.id;
      const caption=this.doc.createElement("span");
      caption.className="lm-order-label";
      caption.textContent=def.id==="btn_idle_civ"?"Workers":def.id==="btn_idle_mil"?"Army":def.label;
      btn.append(fieldIcon(this.doc,def.id),caption);
      btn.title = def.action;
      btn.style.left = "calc(100% + 6px)";
      btn.style.top = "calc(" + (100 * i / wanted.length) + "% + 1px)";
      btn.style.height = "calc(" + (100 / wanted.length) + "% - 3px)";
      btn.setAttribute("aria-label", def.action);
      btn.addEventListener("click", () => this.onBorder(def.id));
      wrap.append(btn);

      if (def.id === "btn_idle_civ" || def.id === "btn_idle_mil") {
        const badge = this.doc.createElement("span");
        badge.className = "lm-idle-badge";
        badge.dataset.testid = def.id === "btn_idle_civ" ? "idle-civ-count" : "idle-mil-count";
        badge.textContent = "0";
        btn.append(badge);
      }
    });
  }

  private onBorder(id: string): void {
    const state=this.controller.getState();
    if (id === "btn_attack_move") {
      this.controller.hudAction({ type: "attackMove" });
      if(!state.selectedUnits.length)this.notice("Select units first, then tap Advance");
    }
    if (id === "btn_idle_civ") {
      this.controller.hudAction({ type: "idleCiv" });
      if(!state.idleCivilianCount){
        const world=this.getWorld();
        const exists=world.entities.some(u=>u.owner===world.playerId && u.alive && isCivilianType(this.registry,u.typeId));
        this.notice(exists?"No idle workers · tap population to find working civilians":"No civilians available");
      }
    }
    if (id === "btn_idle_mil") {
      this.controller.hudAction({ type: "idleMil" });
      if(!state.idleMilitaryCount){
        const world=this.getWorld();
        const exists=world.entities.some(u=>u.owner===world.playerId && u.alive && isMilitaryType(this.registry,u.typeId));
        this.notice(exists?"No idle troops · use Military, then double-tap a visible soldier":"No idle troops · train military units first");
      }
    }
    if (id === "btn_alert_jump") {
      this.controller.hudAction({ type: "alert" });
      if(!this.getWorld().lastAlert)this.notice("No combat alert yet");
    }
  }

  private bindMinimap(canvas: HTMLCanvasElement): void {
    let lastX=0,lastY=0;
    const jump = (ev: PointerEvent, drag: boolean): void => {
      if(drag && ev.clientX===lastX && ev.clientY===lastY)return;
      lastX=ev.clientX;
      lastY=ev.clientY;
      const n = minimapNormFromEvent(canvas, ev);
      this.controller.hudAction(drag ? { type: "minimapDrag", nx: n.x, ny: n.y } : { type: "minimapTap", nx: n.x, ny: n.y });
    };
    canvas.addEventListener("contextmenu",ev=>ev.preventDefault());
    canvas.addEventListener("pointerdown", (ev) => {
      if(ev.button===2 && this.minimapPointer===null){
        ev.preventDefault();
        const state=this.controller.getState();
        if(state.placement || (!state.selectedBuildings.length&&!state.selectedUnits.length))return;
        const p=minimapNormFromEvent(canvas,ev);
        this.controller.hudAction({type:"mapOrder",order:state.selectedBuildings.length?"rally":
          state.patrolArmed?"patrol":state.attackMoveArmed?"attackMove":"move",nx:p.x,ny:p.y});
        return;
      }
      if (this.minimapPointer !== null || ev.button !== 0 || (ev.isTrusted&&!ev.isPrimary)) return;
      ev.preventDefault();
      this.minimapPointer = ev.pointerId;
      if(ev.isTrusted) {
        try {canvas.setPointerCapture(ev.pointerId);} catch {this.minimapPointer=null;return;}
      }
      jump(ev, false);
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (ev.pointerId !== this.minimapPointer) return;
      jump(ev, true);
    });
    const end = (ev: PointerEvent): void => {
      if (ev.pointerId === this.minimapPointer) this.minimapPointer = null;
    };
    canvas.addEventListener("pointerup", ev=>{
      if(ev.pointerId===this.minimapPointer)jump(ev,true);
      end(ev);
    });
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("lostpointercapture", end);
  }

  private sync(state=this.controller.getState()): void {
    const root = this.root;
    if (root === null) return;
    const world = this.getWorld();
    setThemeEra(this.doc.documentElement, themeEraFromAge(world.age, this.registry.ages));
    this.syncTop(root, world);
    if(world.report?.prologue)(this.watch??=watchBanner(root))(world.report.prologue,world.tick);
    else if(this.objective)this.objective.update(world);
    else if(world.report?.objective || world.report?.laterObjective || world.gameModeId==="sovereign_hero" ||
        (world.endAge===1&&world.gameModeId==="deathmatch")) this.objective=new ObjectiveRibbon(root,this.controller,this.getWorld);
    if(this.fieldMap){
      if(root.querySelector(".lm-survey"))this.fieldMap.update(world,state);
      else this.fieldMap=undefined;
    }
    if(this.village && !this.village(world)) this.village=undefined;
    this.syncFilter(root, state.filter);
    this.syncIdle(root, state.idleCivilianCount, state.idleMilitaryCount);
    const alert=root.querySelector<HTMLElement>("[data-testid='btn_alert_jump']");
    if (alert) alert.dataset.alert=String(!!world.exploration?.alert && world.tick-world.exploration.alert.tick<200);
    const cancel = root.querySelector<HTMLElement>("[data-testid='cancel-deselect']");
    cancel?.classList.toggle(
      "lm-hidden",
      !(state.showCancelDeselect || state.selectedUnits.length > 0 || state.selectedBuildings.length > 0),
    );
    const place = root.querySelector<HTMLElement>("[data-testid='multi-build-actions']");
    place?.classList.toggle("lm-hidden", !(state.multiBuild || state.placement !== null));
    const confirm=place?.querySelector<HTMLButtonElement>("[data-testid='multi-build-confirm']");
    if(confirm) {
      confirm.hidden=!state.multiBuild;
      confirm.disabled=!state.queuedFoundations.length;
    }
    this.syncCommandPanel(root,world,state);
    const result=world.era?.result;
    if(result && this.lastAbilityTick!==result.tick){
      this.lastAbilityTick=result.tick;
      this.notice(result.text);
    }
    for(const button of root.querySelectorAll<HTMLButtonElement>("button[data-ability]")){
      const action=button.dataset.ability as SpecialAction;
      const timer=world.era?.cooldowns[button.dataset.source!]??0;
      const armed=state.armedAction===action;
      const caption=timer?timer+"s":ACTION_NAMES[action];
      const label=button.querySelector("span");
      if(label && label.textContent!==caption)label.textContent=caption;
      if(button.getAttribute("aria-disabled")!==String(!!timer)){
        button.setAttribute("aria-disabled",String(!!timer));
        button.style.opacity=timer?"0.75":"";
      }
      if(button.dataset.armed!==String(armed)){
        button.dataset.armed=String(armed);
        button.setAttribute("aria-pressed",String(armed));
      }
    }
    // Both existing attack-move controls represent a single pending order.
    for(const attack of root.querySelectorAll<HTMLElement>('[data-testid="btn_attack_move"],[data-testid="cmd-attack-move"]')){
      if(attack.dataset.armed===String(state.attackMoveArmed))continue;
      attack.dataset.armed=String(state.attackMoveArmed);
      attack.setAttribute("aria-pressed",String(state.attackMoveArmed));
    }
    const patrol=root.querySelector<HTMLElement>('[data-testid="cmd-patrol"]');
    if(patrol)this.syncToggle(patrol,!!state.patrolArmed);
    const multiBuild=root.querySelector<HTMLElement>('[data-testid="multi-build-toggle"]');
    if(multiBuild && multiBuild.getAttribute("aria-pressed")!==String(state.multiBuild)){
      multiBuild.dataset.active=String(state.multiBuild);
      multiBuild.setAttribute("aria-pressed",String(state.multiBuild));
    }
    this.syncPortrait(root,world,state);
    this.syncActivity(root,world,state);
    this.syncToasts(root, world);
    const canvas = root.querySelector<HTMLCanvasElement>("[data-testid='minimap']");
    // Keep camera gestures at display rate. Stationary cameras need new
    // terrain and blips only when the simulation advances.
    if (canvas && (this.mapSurface!==canvas || this.mapTick!==world.tick || this.mapRect!==world.viewport || this.mapRelations!==world.playerRelations)) {
      const ctx = canvas.getContext("2d");
      if (ctx !== null) {
        this.mapSurface=canvas;
        this.mapTick=world.tick;
        this.mapRect=world.viewport;
        this.mapRelations=world.playerRelations;
        const legend=mapRelationDescription(world);
        const aria="Map · tap or drag to move the camera · "+legend;
        if(canvas.getAttribute("aria-label")!==aria)canvas.setAttribute("aria-label",aria);
        const title="Tap or drag to move the camera · right click to order · M for field map · "+legend;
        if(canvas.title!==title)canvas.title=title;
        drawMinimap(ctx, canvas.width, canvas.height, world, this.registry);
      }
    }
    for (const slot of this.controller.config.controlGroupSlots) {
      const btn = root.querySelector<HTMLElement>(`[data-testid='group-${slot}']`);
      const group = state.controlGroups[slot - 1] ?? [];
      if(btn){
        const recalled=!!group.length && group.length===state.selectedUnits.length &&
          group.every((id,i)=>state.selectedUnits[i]===id);
        if(btn.dataset.recalled!==String(recalled))btn.dataset.recalled=String(recalled);
      }
      if(btn && btn.dataset.count!==String(group.length)){
        btn.dataset.active=String(group.length>0);
        btn.dataset.count=String(group.length);
        btn.setAttribute("aria-label","Control group "+slot+" · "+group.length+" units");
      }
    }
    const multi = root.querySelector<HTMLElement>("[data-testid='multi-select-idle']");
    if (multi !== null) this.syncToggle(multi,state.multiSelectIdle);
    const lasso = root.querySelector<HTMLElement>("[data-testid='lasso-toggle']");
    if (lasso !== null) this.syncToggle(lasso,state.lassoMode);
  }

  private syncTop(root: HTMLElement, world: InputWorldView): void {
    const top = root.querySelector<HTMLElement>("[data-testid='hud-top-bar']");
    if (top === null) return;
    const signature = `${world.age}|${world.pop}|${world.popCap}|${world.powerGenerated}|${world.powerUsed}|${this.registry.resources.types
      .map((res) => `${world.stocks[res.id] ?? 0}:${world.incomePerMin[res.id] ?? 0}`)
      .join(",")}`;
    if (signature === this.topSignature && top.childElementCount > 0) return;
    this.topSignature = signature;
    // Retain button identity while cargo arrives, including between pointerdown
    // and pointerup. Replacing buttons during income ticks used to lose taps.
    if(top.childElementCount>0 && top.dataset.age===String(world.age)){
      for(const res of this.registry.resources.types){
        const cell=top.querySelector<HTMLButtonElement>("[data-testid='res-"+res.id+"']");
        if(!cell) continue;
        const stock=String(world.stocks[res.id]??0),rate="+"+(world.incomePerMin[res.id]??0)+"/min";
        const amount=cell.querySelector("b")!,income=cell.querySelector("small")!;
        if(amount.textContent!==stock) amount.textContent=stock;
        if(income.textContent!==rate) income.textContent=rate;
      }
      const pop=top.querySelector<HTMLElement>(".lm-pop-chip span");
      if(pop){
        pop.textContent=world.pop+"/"+world.popCap;
        if(pop.parentElement)pop.parentElement.dataset.full=String(world.pop>=world.popCap);
      }
      const fill=top.querySelector<HTMLElement>(".lm-power span");
      if(fill) fill.style.width=Math.min(100,world.powerUsed/Math.max(1,world.powerGenerated)*100)+"%";
      return;
    }
    top.dataset.age=String(world.age);
    top.replaceChildren();
    for (const res of this.registry.resources.types) {
      const cell = this.doc.createElement("button");
      cell.type="button";
      cell.className = "lm-res";
      cell.dataset.testid = `res-${res.id}`;
      cell.dataset.resource=res.id;
      cell.title = "Find "+res.name+" · tap again to cycle";
      cell.addEventListener("click",event=>{
        event.stopPropagation();
        this.controller.hudAction({type:"locate",resourceId:res.id});
        if(this.controller.getState().selectedSite===null) this.notice("No "+res.name.toLowerCase()+" in sight · scout further");
      });
      const deposit=this.doc.createElement("img");
      deposit.src=resourceCard(res.id);
      deposit.alt=res.name;
      deposit.draggable=false;
      deposit.className="lm-icon";
      cell.append(deposit);
      const label = this.doc.createElement("span");
      label.className = "lm-res-name";
      label.textContent = res.name;
      cell.append(label);
      const amount = this.doc.createElement("b");
      amount.textContent = String(world.stocks[res.id] ?? 0);
      const rate = this.doc.createElement("small");
      const income = world.incomePerMin[res.id] ?? 0;
      rate.textContent = `+${income}/min`;
      cell.append(amount, rate);
      top.append(cell);
    }

    const ageDef = this.registry.agesById.get(world.age);
    const age = this.doc.createElement("button");
    age.type="button";
    age.title="Find your Hearth or a surviving builder";
    age.addEventListener("click",()=>this.controller.hudAction({type:"home"}));
    age.className = "lm-age-chip";
    age.dataset.testid = "hud-age";
    age.append(createAgeEmblem(this.doc,world.age));
    const ageLabel = this.doc.createElement("span");
    ageLabel.textContent = ageDef?.name ?? String(world.age);
    age.append(ageLabel);
    top.append(age);

    const pop = this.doc.createElement("button");
    pop.type="button";
    pop.title="Village workforce, housing and deliveries";
    pop.dataset.full=String(world.pop>=world.popCap);
    pop.addEventListener("click",()=>{
      if(!root.querySelector(".lm-village-shade")){
        this.village=openVillage(root,this.registry,this.controller,this.getWorld,this.idleWorkPreview);
      }
    });
    pop.className = "lm-pop-chip";
    pop.dataset.testid = "hud-pop";
    pop.append(createPopIcon(this.doc));
    const popLabel = this.doc.createElement("span");
    popLabel.textContent = `${world.pop}/${world.popCap}`;
    pop.append(popLabel);
    top.append(pop);

    const ageUp = this.doc.createElement("button");
    ageUp.type = "button";
    ageUp.className = "lm-age-up";
    ageUp.dataset.testid = "hud-age-up";
    ageUp.textContent = "Age-Up";
    const next=this.registry.agesById.get(world.age+1);
    if (world.age < (world.endAge??18) && next) {
      ageUp.title=next.name+" · "+costLine(next.cost);
      ageUp.addEventListener("click", () => {
        const warning=ageRequirement(this.registry,this.getWorld());
        if(warning) this.notice(warning);
        else this.controller.hudAction({type:"ageUp"});
      });
      top.append(ageUp);
    }
    const timer=this.onPlan?this.doc.createElement("button"):this.doc.createElement("time");
    if(this.onPlan){
      timer.setAttribute("type","button");
      timer.title="Pause to give orders · P";
      timer.setAttribute("aria-label","Pause or resume tactical orders");
      timer.addEventListener("click",ev=>{ev.stopPropagation();this.onPlan?.();});
    }
    timer.className="lm-clock";
    timer.dataset.testid="match-clock";
    const stamp=this.doc.createElement("span");stamp.textContent=clockText(world.tick);timer.append(stamp);
    top.append(timer);

    if (world.age >= powerUnlockAge(this.registry)) {
      const bar = this.doc.createElement("div");
      bar.className = "lm-power";
      bar.dataset.testid = "hud-power";
      const fill = this.doc.createElement("span");
      const denom = Math.max(world.powerGenerated, 1);
      fill.style.width = `${Math.min(100, (world.powerUsed / denom) * 100)}%`;
      bar.append(fill);
      top.append(bar);
    }

    const menu = this.doc.createElement("button");
    menu.type = "button";
    menu.className = "lm-match-menu";
    menu.dataset.testid = "hud-menu";
    menu.textContent = "Menu";
    menu.addEventListener("click", () => this.controller.hudAction({ type: "pauseMenu" }));
    top.append(menu);
  }

  private syncToggle(el:HTMLElement,value:boolean):void {
    const next=String(value);
    if(el.dataset.active!==next)el.dataset.active=next;
    if(el.getAttribute("aria-pressed")!==next)el.setAttribute("aria-pressed",next);
  }
  private syncFilter(root: HTMLElement, filter: SelectionFilter): void {
    for (const toggle of this.controller.config.filterToggles) {
      const btn = root.querySelector<HTMLElement>(`[data-testid='filter-${toggle.toLowerCase()}']`);
      if (btn !== null) this.syncToggle(btn,toggle===filter);
    }
  }

  private syncIdle(root: HTMLElement, civ: number, mil: number): void {
    const civBadge = root.querySelector<HTMLElement>("[data-testid='idle-civ-count']");
    if (civBadge && civBadge.textContent!==String(civ)) civBadge.textContent = String(civ);
    const milBadge = root.querySelector<HTMLElement>("[data-testid='idle-mil-count']");
    if (milBadge && milBadge.textContent!==String(mil)) milBadge.textContent = String(mil);
  }

  private notice(text:string,kind:FeedbackKind="order"):void {
    const host=this.root?.querySelector<HTMLElement>("[data-testid='hud-toasts']");
    if(!host) return;
    const current=host.querySelector<HTMLElement>(".lm-feedback");
    const lane=homeFeedbackLane(kind,current?.dataset.feedbackKind==="release");
    if(lane==="progress")host.querySelector(".lm-progress-feedback")?.remove();
    else if(kind==="release" && current?.dataset.feedbackKind==="progress"){
      // A paid recruit already announced just before this response is
      // still valid. Preserve its remaining display time in the side lane.
      host.querySelector(".lm-progress-feedback")?.remove();
      current.classList.remove("lm-feedback");
      current.classList.add("lm-progress-feedback");
      current.dataset.testid="production-feedback";
    }else{
      current?.remove();
      if(kind==="progress")host.querySelector(".lm-progress-feedback")?.remove();
    }
    const toast=this.doc.createElement("div");
    toast.className="lm-toast "+(lane==="progress"?"lm-progress-feedback":"lm-feedback");
    toast.dataset.testid=lane==="progress"?"production-feedback":"order-feedback";
    toast.dataset.feedbackKind=kind;
    toast.setAttribute("role","status");
    toast.textContent=text;
    host.append(toast);
    window.setTimeout(()=>toast.remove(),3100);
  }

  private clearPeek():void {
    if(this.peekTimer!==undefined) window.clearTimeout(this.peekTimer);
    this.peekTimer=undefined;
    this.peek?.remove();
    this.peek=null;
  }

  private iconButton(testId:string,iconId:string,title:string,onClick:()=>void,detail="",caption?:string):HTMLButtonElement {
    const btn=this.doc.createElement("button");
    btn.type="button";
    btn.dataset.testid=testId;
    btn.title=title+(detail?" · "+detail:"");
    btn.setAttribute("aria-label",title);
    const label=this.doc.createElement("span");
    label.textContent=caption??shortName(iconId,title);
    btn.append(createCommandIcon(this.doc,iconId,title),label);
    const show=()=>{this.help=btn.title;};
    const clear=()=>{if(this.help===btn.title)this.help="";};
    btn.addEventListener("pointerenter",show);
    btn.addEventListener("pointerleave",clear);
    btn.addEventListener("pointercancel",clear);
    btn.addEventListener("focus",show);
    btn.addEventListener("blur",clear);
    const section:ManualSection|undefined=testId.startsWith("train-")?"Units":
      testId.startsWith("build-")?"Buildings":testId.startsWith("research-")?"Research":undefined;
    let inspected=false;
    let pointerCommandConsumed=false;
    if(section){
      const inspectMs=390;
      let origin:{x:number;y:number;id:number;timeMs:number}|undefined;
      const cancel=()=>{origin=undefined;this.clearPeek();clear();};
      const release=(event:PointerEvent)=>{
        if(origin?.id===event.pointerId){
          // Event time reflects the physical gesture, unlike a timer which
          // can fire before an already-queued release on a busy renderer.
          const elapsed=event.timeStamp-origin.timeMs;
          if(elapsed>=0 && elapsed<inspectMs){
            // Some touch browsers suppress the click after a visually long
            // hold, although its delayed release timestamp proves it was a
            // short tap. Recover only this unmoved, primary trusted release.
            const rect=btn.getBoundingClientRect();
            const recover=inspected && btn.isConnected && event.isTrusted && event.isPrimary && event.pointerType==="touch" &&
              event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom;
            inspected=false;
            if(recover){pointerCommandConsumed=true;onClick();}
          }else if(elapsed>=inspectMs && !inspected)
            inspected=manualEntries(this.registry,section,this.getWorld()).some(r=>r.icon===iconId);
        }
        cancel();
      };
      btn.addEventListener("pointermove",event=>{
        if(origin && event.pointerId===origin.id && Math.hypot(event.clientX-origin.x,event.clientY-origin.y)>10) {
          inspected=true;
          cancel();
        }
      });
      btn.addEventListener("contextmenu",event=>event.preventDefault());
      btn.addEventListener("pointerdown",event=>{
        if(event.button!==0) return;
        this.clearPeek();
        inspected=false;
        pointerCommandConsumed=false;
        origin={x:event.clientX,y:event.clientY,id:event.pointerId,timeMs:event.timeStamp};
        this.peekTimer=window.setTimeout(()=>{
          if(!btn.isConnected || !this.root) return;
          const entry=manualEntries(this.registry,section,this.getWorld()).find(r=>r.icon===iconId);
          if(!entry) return;
          inspected=true;
          this.peek=this.doc.createElement("aside");
          this.peek.dataset.testid="command-info";
          this.peek.className="lm-inspect";
          const dock=btn.closest<HTMLElement>(".lm-command-dock");
          if(dock) this.peek.style.bottom=(window.innerHeight-dock.getBoundingClientRect().top+9)+"px";
          paintEntry(this.peek,entry);
          this.root.append(this.peek);
        },inspectMs);
      });
      btn.addEventListener("pointercancel",cancel);
      btn.addEventListener("pointerleave",cancel);
      btn.addEventListener("pointerup",release);
      btn.addEventListener("lostpointercapture",cancel);
    }
    btn.addEventListener("click",event=>{
      this.clearPeek();
      clear();
      if(pointerCommandConsumed && (event.detail!==0 || (event instanceof PointerEvent && event.pointerType==="touch"))){
        pointerCommandConsumed=false;return;
      }
      if(inspected && event.detail!==0){inspected=false;return;}
      onClick();
    });
    return btn;
  }

  /** Keyboard commands use the same live cost checks, confirmations and
   * notices as taps. A group recall can precede this in the same frame. */
  activateCommandSlot(index:number):void {
    if(!this.root || this.village || this.fieldMap)return;
    const state=this.controller.getState();
    if(!state.commandPanelVisible || state.pausedMenu)return;
    this.syncCommandPanel(this.root,this.getWorld(),state);
    this.root.querySelectorAll<HTMLButtonElement>(".lm-cmd > button")[index]?.click();
  }

  private abilityButton(action:SpecialAction,source:number,typeId:string):HTMLButtonElement{
    const key=(action==="launch"?"b":"u")+source;
    const name=ACTION_NAMES[action];
    const spec=this.registry.unitsById.get(typeId)?.calamities?.find(c=>c.id===action);
    const detail=spec ? [ACTION_DETAILS[action],spec.radius+"t radius",spec.damage?spec.damage+" dmg":"",
      spec.seconds?spec.seconds+"s":""].filter(Boolean).join(" · ") :
      this.registry.buildingsById.get(typeId)?.function??ACTION_DETAILS[action];
    const button=this.iconButton("cmd-"+action,"order-"+action,name,()=>{
      const era=this.getWorld().era;
      if(action!=="launch" && era?.calamities===false)return this.notice("Calamities disabled in this match");
      if(era?.cooldowns[key])return this.notice(name+" · "+era.cooldowns[key]+"s remaining");
      this.controller.hudAction({type:"ability",source,action});
      this.notice(this.controller.getState().armedAction ? name+" · tap a target" : name+" · cancelled");
    },detail,name);
    button.dataset.ability=action;
    button.dataset.source=key;
    return button;
  }

  private syncCommandPanel(root:HTMLElement,world:InputWorldView,state:InputHudState):void {
    this.syncHomeReleaseFeedback(world);
    const visible=state.commandPanelVisible;
    const panel=root.querySelector<HTMLElement>("[data-testid='hud-command-panel']");
    const dock=root.querySelector<HTMLElement>("[data-testid='hud-command-dock']");
    if (!panel) return;
    const slot=state.selectedBuildings[0];
    const building=world.buildings.find(b=>b.slot===slot);
    const workshop=slot===undefined?undefined:world.report?.workshops[slot];
    // Training already distributes an order to every eligible selected building.
    // Show the union of their completed production rosters so the primary
    // portrait (a research hall, dwelling, or a foundation) cannot hide a
    // legal recruit at another selected building. Research and
    // strategic abilities deliberately retain their primary-building scope.
    const selectedBuildingIds=new Set(state.selectedBuildings);
    const productionTypes=selectedBuildingIds.size?[...new Set(world.buildings.filter(b=>selectedBuildingIds.has(b.slot) &&
      b.alive && b.owner===world.playerId && world.report?.workshops[b.slot]?.ready!==false)
      .map(b=>b.typeId))].sort():[];
    const home=world.buildings.find(b=>b.owner===world.playerId && b.alive && b.typeId==="home_base");
    const settlement=world.gameplayRulesVersion===2&&world.buildings.some(b=>b.alive&&b.owner===world.playerId&&isPopulateBuilding(this.registry,b.typeId));
    const ids=new Set(state.selectedUnits);
    const defending=ids.size>0 && !world.entities.some(u=>ids.has(u.slot) && u.stance!==1);
    const civIndex=hearthOwner(world);
    // A casualty, queue tick or Multi toggle must not replace the control
    // under a finger or reset a command grid the player just scrolled.
    const civilians=selectedCivilians(this.registry,world,state.selectedUnits);
    const mixed=civilians.length>0 && civilians.length<state.selectedUnits.length;
    const discounts=trainingFlags(world.report?.learned);
    const caster=world.age>=2 && ids.size===1 ? world.entities.find(e=>ids.has(e.slot)) : undefined;
    const actions=caster && this.registry.unitsById.get(caster.typeId)?.calamities;
    const aboard=caster ? world.era?.cargo[caster.slot]??0 : 0;
    const sheltered=slot!==undefined?world.era?.garrison[slot]??0:0;
    const fort=world.age>=3 && ids.size && world.entities.some(u=>ids.has(u.slot) && footSoldier(this.registry.unitsById.get(u.typeId)))?
      world.buildings.find(b=>b.owner===world.playerId && b.alive && world.report?.workshops[b.slot]?.ready!==false &&
        fortCapacity(this.registry,b.typeId)>0):undefined;
    const transport=ids.size && world.age>1 && !aboard && world.entities.some(e=>{
      if(!ids.has(e.slot))return false;
      const def=this.registry.unitsById.get(e.typeId)??this.registry.mercenariesById.get(e.typeId);
      return def && def.armor_class!=="air_unit" && def.armor_class!=="naval_hull";
    }) ? world.entities.find(e=>e.alive && e.owner===world.playerId && !ids.has(e.slot) &&
      this.registry.unitsById.get(e.typeId)?.upgrade_line==="naval_transport") : undefined;
    const selection=!civilians.length && ids.size ? "army" : state.selectedUnits.join(",");
    const signature=[
      civIndex,defending,home?.slot,settlement,world.patrolAvailable,world.homeOrdersAvailable,visible,world.age,world.era?.tether,selection,state.selectedBuildings.join(","),
      this.layout,discounts,workshop?.ready,building?.typeId,productionTypes.join(","),actions && caster?.slot,actions && caster?.typeId,sheltered,fort?.typeId,aboard,transport?.typeId,aboard && caster?.slot,
    ].join("|");
    dock?.classList.toggle("lm-hidden",!visible);
    if(signature===this.commandSignature) {
      this.syncHomeOrdersRow(panel,world,state);
      if(slot!==undefined && (workshop?.ready||state.selectedBuildings.length>1)){
        const grid=panel.querySelector<HTMLElement>(".lm-cmd");
        if(grid)this.syncQueue(grid,world,slot,civIndex,state.selectedBuildings);
      }
      return;
    }
    this.queueSignature="";
    this.commandSignature=signature;
    this.statusSignature=this.help="";
    this.confirmedSite="";
    this.clearPeek();
    panel.replaceChildren();
    if(!visible) return;
    const grid=this.doc.createElement("div");
    grid.className="lm-cmd";
    const passage=()=>{
      if(transport || (aboard && caster)){
        const action=transport?"embark":"land";
        const name=transport?"Board":"Land · "+aboard;
        const detail=transport?"Tap a friendly transport":"Tap the landing shore";
        grid.append(this.iconButton("cmd-"+action,"order-"+action,name,()=>{
          const source=this.controller.getState().selectedUnits[0];
          if(source===undefined)return;
          this.controller.hudAction({type:"ability",source,action});
          this.notice(this.controller.getState().armedAction ? detail : name+" · cancelled");
        },detail,name));
      }
    };
    this.pressedUntil=0;
    if(civilians.length>0 && !mixed){
      grid.dataset.mode="build";
      for(const b of this.registry.buildings.filter(b=>b.age<=world.age && (world.wonders!==false||b.category!=="wonder") && (!home || b.id!=="home_base"))){
        const build=this.iconButton("build-"+b.id,b.id,b.name,()=>{
          const now=this.getWorld();
          if(b.id==="farm_plot" && !now.buildings.some(x=>x.typeId==="granary_silo" &&
            x.owner===now.playerId && x.alive && now.report?.workshops[x.slot]?.ready)) {
            return this.notice("Build a Granary before planting a Farm");
          }
          const missing=blocked(now,undefined,b.cost);
          if(missing) return this.notice(missing);
          this.controller.hudAction({type:"beginPlace",buildingId:b.id});
        },costLine(b.cost)+" · "+shownStat(constructionSeconds(this.registry,world.report?.learned,b.id,hearthBuildingStats(this.registry,civIndex,b).seconds))+"s");
        build.dataset.contentAge=String(b.age);
        grid.append(build);
      }
      const multi=this.iconButton("multi-build-toggle","multi","Multi-build",()=>this.controller.hudAction({type:"toggleMultiBuild"}),"Place several foundations, then confirm","Multi");
      multi.dataset.active=String(state.multiBuild);
      const settle=this.iconButton("cmd-populate","home_base","Populate",()=>{
        const now=this.getWorld(),corrected=now.gameplayRulesVersion===2;
        const target=corrected?populateTarget(this.registry,now):undefined;
        if(corrected&&!target){this.confirmedSite="";return this.notice("No available settlement space");}
        const key=target?"populate:"+target.slot:"hearth";
        if(this.confirmedSite!==key || performance.now()>this.pressedUntil){
          this.confirmedSite=key;
          this.pressedUntil=performance.now()+3600;
          this.notice(target?"Tap Populate again to settle available workers at "+(this.registry.buildingsById.get(target.typeId)?.name??"the settlement"):
            "Tap Populate again to permanently settle "+civilians.length+" at the Hearth");
          return;
        }
        this.pressedUntil=0;
        this.controller.hudAction({type:"populate"});
      },settlement?"Settle workers at an available settlement":"Permanently settle the selected workers at the Hearth","Populate");
      grid.append(multi);
      if(home||settlement) grid.append(settle);
      passage();
    } else if (building && slot!==undefined) {
      grid.dataset.mode="produce";
      if(workshop?.ready!==false){
        if(sheltered)grid.append(this.iconButton("cmd-sortie","order-sortie","Deploy infantry",()=>{
          this.controller.hudAction({type:"sortie",slot});
        },"Release the garrison onto free ground","Deploy · "+sheltered));
        if(building.typeId==="strategic_silo") grid.append(this.abilityButton("launch",slot,building.typeId));
      }
      for(const u of this.registry.units.filter(u=>productionTypes.some(type=>trainsHere(this.registry,type,u,world.age)) && !(world.sovereign && u.upgrade_line==="hero_warrior"))){
        const quote=trainingQuote(this.registry,civIndex,u,discounts);
        const train=this.iconButton("train-"+u.id,u.id,"Train "+u.name,()=>{
          const now=this.getWorld();
          const selected=this.controller.getState().selectedBuildings;
          const candidates=now.buildings.filter(b=>selected.includes(b.slot) && b.owner===now.playerId &&
            b.alive && trainsHere(this.registry,b.typeId,u,now.age));
          const warnings=candidates.map(b=>blocked(now,b.slot,quote.cost,u.pop));
          if(!warnings.includes("")) return this.notice(warnings[0]??"Select a production building");
          const batch=this.controller.trainBatchEstimate(u.id);
          if(batch.affordable<batch.candidates.length)this.notice("Estimated supplies cover "+batch.affordable+" of "+batch.candidates.length+" eligible buildings · least busy first");
          this.controller.hudAction({type:"train",unitId:u.id});
        },costLine(quote.cost)+" · "+shownStat(quote.ticks*tetherTime(this.registry,u,!!world.era?.tether)/SIM_TICK_HZ)+"s"+
          (state.selectedBuildings.length>1?" · One per eligible selected building":" · Double-tap building to select matching production"),shortName(u.id,u.name));
        train.dataset.contentAge=String(u.age);
        grid.append(train);
      }
      const mercenaries=new Map(productionTypes.flatMap(type=>availableMercenaries(this.registry,type,world.age)).map(merc=>[merc.id,merc]));
      for(const merc of mercenaries.values()){
        const quote=trainingQuote(this.registry,civIndex,merc,discounts);
        const recruit=this.iconButton("train-"+merc.id,merc.id,"Recruit "+merc.name,()=>{
          const now=this.getWorld();
          const selected=this.controller.getState().selectedBuildings;
          const candidates=now.buildings.filter(b=>selected.includes(b.slot) && b.owner===now.playerId &&
            b.alive && availableMercenaries(this.registry,b.typeId,now.age).some(m=>m.id===merc.id));
          const warnings=candidates.map(b=>blocked(now,b.slot,quote.cost,merc.pop));
          if(!warnings.includes("")) return this.notice(warnings[0]??"Select a production building");
          const batch=this.controller.trainBatchEstimate(merc.id);
          if(batch.affordable<batch.candidates.length)this.notice("Estimated supplies cover "+batch.affordable+" of "+batch.candidates.length+" eligible buildings · least busy first");
          this.controller.hudAction({type:"train",unitId:merc.id});
        },costLine(quote.cost)+" · "+shownStat(quote.ticks/SIM_TICK_HZ)+"s"+
          (state.selectedBuildings.length>1?" · One per eligible selected building":" · Double-tap building to select matching production"),shortName(merc.id,merc.name));
        recruit.dataset.contentAge=String(merc.unlock_age);
        grid.append(recruit);
      }
      if(workshop?.ready!==false){
        for(const t of this.registry.technologies.filter(t=>t.building_id===building.typeId && t.age<=world.age)){
          const btn=this.iconButton("research-"+t.id,t.id,"Research "+t.name,()=>{
            const warning=blocked(this.getWorld(),slot,t.cost,0,t.id);
            if(warning) return this.notice(warning);
            this.controller.hudAction({type:"research",techId:t.id});
          },t.effect+" · "+costLine(t.cost)+" · "+t.research_time_s+"s",shortName(t.id,t.name));
          btn.dataset.technology=t.id;
          btn.dataset.contentAge=String(t.age);
          grid.append(btn);
        }
        if(workshop?.capacity){
          const c=workshop.capacity;
          const purpose=building.typeId==="home_base" ? "Deliveries from within 4 tiles gain a bonus rounded to whole supplies" :
            "Fill all "+c+" places to improve deliveries";
          grid.append(this.iconButton("staff-idle","civilian","Settle a worker",()=>{
            const world=this.getWorld();
            const w=world.report?.workshops[slot];
            if(!w?.ready || w.occupants>=c)return this.notice("No free places");
            const distance=(x:number,y:number)=>(x-building.tileX-1)**2+(y-building.tileY-1)**2;
            const nearest=idleCivilians(this.registry,world).sort((a,b)=>distance(a.x,a.y)-distance(b.x,b.y))[0];
            if(!nearest)return this.notice("No idle workers");
            const key=slot+"-"+nearest.slot;
            if(this.confirmedSite!==key || performance.now()>this.pressedUntil){
              this.confirmedSite=key;
              this.pressedUntil=performance.now()+3600;
              return this.notice(world.homeOrdersAvailable&&building.typeId==="home_base"?"Tap Settle again · one idle worker will stay here until ungarrisoned":"Tap Settle again · one idle worker will stay here permanently");
            }
            this.confirmedSite="";
            this.controller.hudAction({type:"staff",buildingSlot:slot,entitySlot:nearest.slot});
          },purpose,"Settle +1"));
        }
      }
      if(workshop?.ready||state.selectedBuildings.length>1)this.syncQueue(grid,world,slot,civIndex,state.selectedBuildings);
      if (!grid.childElementCount) {
        const summary=this.doc.createElement("p");
        summary.className="lm-workshop";
        summary.textContent=workshop?.ready===false?"Under construction":this.registry.buildingsById.get(building.typeId)?.function.split(".")[0]??"";
        grid.append(summary);
      }
    } else if(state.selectedUnits.length>0){
      grid.dataset.mode="orders";
      if(fort)grid.append(this.iconButton("cmd-garrison","order-garrison","Garrison",()=>{
        const source=this.controller.getState().selectedUnits[0];
        if(source===undefined)return;
        this.controller.hudAction({type:"ability",source,action:"garrison"});
        this.notice(this.controller.getState().armedAction?"Tap a friendly fort":"Garrison · cancelled");
      },"Shelter infantry inside a fort. They are lost if the fort falls.","Garrison"));
      passage();
      if(caster && actions)for(const spec of actions)grid.append(this.abilityButton(spec.id,caster.slot,caster.typeId));
      if(mixed) {
        grid.append(
          this.iconButton("cmd-military","clubman","Select soldiers",()=>this.controller.hudAction({type:"keepSelection",filter:"Military"}),"Keep only the selected soldiers","Soldiers · "+(state.selectedUnits.length-civilians.length)),
          this.iconButton("cmd-workers","civilian","Select workers",()=>this.controller.hudAction({type:"keepSelection",filter:"Civilians"}),"Keep only the selected workers","Workers · "+civilians.length),
        );
      }
      grid.append(
        this.iconButton("cmd-stop","stop","Stop",()=>this.controller.hudAction({type:"stop"})),
        this.iconButton("cmd-hold","hold","Hold",()=>this.controller.hudAction({type:"hold"})),
        this.iconButton("cmd-attack-move","attack-move","Attack-move",()=>this.controller.hudAction({type:"attackMove"}),"Tap ground to advance and engage"),
      );
      if(world.gameplayRulesVersion===2&&world.patrolAvailable)grid.append(this.iconButton("cmd-patrol","patrol","Patrol",()=>{
        this.controller.hudAction({type:"patrol"});
      },"Tap a destination to patrol back and forth","Patrol"));
      if(!mixed){
        const guard=this.iconButton("cmd-guard","guard","Guard",()=>{
          this.controller.hudAction({type:"stance",stance:defending?"aggressive":"defensive"});
          this.notice(defending?"Pursue enemies at full distance":"Guard · engage only nearby threats");
        },defending?"Resume full pursuit":"Only engage close enemies",defending?"Guarding":"Guard");
        guard.setAttribute("aria-pressed",String(defending));
        grid.append(guard);
      }
    }
    grid.querySelectorAll<HTMLButtonElement>(":scope > button").forEach((button,index)=>this.bindShortcut(button,index));
    const status=this.doc.createElement("div");
    status.className="lm-activity";
    status.dataset.testid="work-status";
    panel.append(grid);
    if(world.homeOrdersAvailable&&slot!==undefined){panel.append(this.createHomeOrdersRow());this.syncHomeOrdersRow(panel,world,state);}
    const entries=[...grid.querySelectorAll<HTMLButtonElement>("[data-content-age]")];
    const latest=Math.max(0,...entries.map(b=>Number(b.dataset.contentAge)));
    const workerOnly=civilians.length>0&&!mixed;
    const hasLatest=latest>1&&entries.length>(grid.dataset.mode==="build"?12:8);
    if(workerOnly||hasLatest){
      const footer=this.doc.createElement("div");
      footer.className="lm-command-footer";
      footer.append(status);
      if(workerOnly)footer.append(this.createWorkerStop());
      if(hasLatest){
        const jump=this.doc.createElement("button");
        jump.type="button";jump.dataset.testid="command-latest";jump.textContent="Latest";
        jump.title="Scroll to newest available age (no order issued)";
        jump.setAttribute("aria-label",jump.title);
        jump.addEventListener("click",()=>{
          const target=entries.find(button=>Number(button.dataset.contentAge)===latest);
          if(!target)return;
          // Scroll this command grid only; leave camera, selection and hotkeys unchanged.
          grid.scrollTop+=target.getBoundingClientRect().top-grid.getBoundingClientRect().top;
        });
        footer.append(jump);
      }
      panel.append(footer);
    }else panel.append(status);
  }

  private createWorkerStop():HTMLButtonElement {
    const stop=this.doc.createElement("button");
    stop.type="button";
    stop.dataset.testid="cmd-stop";
    stop.className="lm-worker-stop";
    stop.textContent="Stop";
    stop.title="Stop the selected workers' current orders";
    stop.setAttribute("aria-label",stop.title);
    stop.onclick=()=>this.controller.hudAction({type:"stop"});
    return stop;
  }

  private createHomeOrdersRow():HTMLElement {
    const row=this.doc.createElement("div");row.className="lm-home-orders";row.dataset.testid="home-orders";row.setAttribute("role","group");row.setAttribute("aria-label","Production and resident controls");
    const button=(id:string,label:string,click:()=>void)=>{
      const b=this.doc.createElement("button");b.type="button";b.dataset.testid=id;b.textContent=label;b.onclick=click;row.append(b);return b;
    };
    button("clear-rally","Clear Rally",()=>this.controller.hudAction({type:"clearRally"}));
    button("home-auto-gather","Auto work OFF",()=>{
      const slot=this.controller.getState().selectedBuildings[0];
      if(slot!==undefined)this.controller.hudAction({type:"toggleAutoGather",slot});
    });
    button("ungarrison","Ungarrison",()=>{
      const world=this.getWorld(),home=homeOrderSelection(this.registry,world,this.controller.getState().selectedBuildings).home;
      if(!home||home.report.occupants<=0)return;
      this.homeReleasePending.set(home.slot,{tick:world.tick,seen:home.report.lastRelease?.tick??-1});
      this.controller.hudAction({type:"releaseResidents",slot:home.slot});
    });
    return row;
  }

  private syncHomeOrdersRow(panel:HTMLElement,world:InputWorldView,state:InputHudState):void {
    const row=panel.querySelector<HTMLElement>('[data-testid="home-orders"]');
    if(!row)return;
    const key=state.selectedBuildings.join(",")+":"+world.age+":"+world.homeOrdersAvailable;
    if(this.homeRow===row&&this.homeRowReport===world.report&&this.homeRowSelection===key)return;
    this.homeRow=row;this.homeRowReport=world.report;this.homeRowSelection=key;
    const view=homeOrderSelection(this.registry,world,state.selectedBuildings),home=view.home?.report;
    row.hidden=view.producers.length===0;
    const clear=row.querySelector<HTMLButtonElement>('[data-testid="clear-rally"]')!;
    clear.disabled=view.clearSlots.length===0;
    clear.textContent="Clear Rally"+(view.clearSlots.length>1?" · "+view.clearSlots.length:"");
    clear.title="Clear the manual rally point for the selected production buildings. Units already ordered keep their assignments.";
    clear.setAttribute("aria-label",clear.textContent??"Clear Rally");
    const auto=row.querySelector<HTMLButtonElement>('[data-testid="home-auto-gather"]')!;
    auto.hidden=!home;auto.disabled=!home;
    const enabled=home?.autoGather===true;
    auto.textContent=enabled&&home?.rally?"Auto ON · rally wins":"Auto work "+(enabled?"ON":"OFF");
    auto.setAttribute("aria-pressed",String(enabled));
    auto.title="New paid civilians look for reachable work only when there is no manual rally. If none is available, they stay idle."+
      (enabled&&home?.rally?" Manual rally currently overrides Auto Work. Clear Rally to allow it.":"");
    auto.setAttribute("aria-label",auto.textContent+". "+auto.title);
    const release=row.querySelector<HTMLButtonElement>('[data-testid="ungarrison"]')!;
    const count=home?.occupants??0;
    release.hidden=count<=0;release.disabled=count<=0;
    release.textContent="Ungarrison · "+count;
    release.title="Release stationed civilians to available exits. Blocked residents stay housed and can be released after moving workers clear. Released workers are idle.";
    release.setAttribute("aria-label",release.textContent+". "+release.title);
  }

  private syncHomeReleaseFeedback(world:InputWorldView):void {
    if(!world.homeOrdersAvailable){this.homeReleasePending.clear();this.releasedResidents.clear();return;}
    this.observeHomeOrderReport(world.report,world.tick);
  }

  /** Observe actual worker acknowledgments immediately, even when a slow
   * renderer skips the frame containing the ephemeral resident result. */
  observeHomeOrderReport(report:InputWorldView["report"],tick:number,confirmedDeaths?:ReadonlySet<number>):void {
    this.releasedResidents.forgetDeaths(confirmedDeaths);
    if(!this.homeReleasePending.size)return;
    for(const [slot,pending] of this.homeReleasePending){
      const result=report?.workshops[slot]?.lastRelease;
      if(result&&result.tick>pending.seen&&result.tick>=pending.tick){
        this.homeReleasePending.delete(slot);
        this.releasedResidents.remember(result.releasedSlots);
        this.notice(residentReleaseMessage(result.released,result.remaining),"release");
      }else if(tick-pending.tick>120)this.homeReleasePending.delete(slot);
    }
  }

  private bindShortcut(button:HTMLButtonElement,index:number):void {
    const key=this.controller.config.commandGrid[index];
    if(!key || button.hasAttribute("aria-keyshortcuts"))return;
    button.setAttribute("aria-keyshortcuts","Shift+"+key);
    button.title+=" · Shift+"+key;
  }

  private syncQueue(grid:HTMLElement,world:InputWorldView,slot:number,civIndex:number,selected:readonly number[]):void {
    const workshop=world.report?.workshops[slot];
    if(this.researchReport!==world.report){
      this.researchReport=world.report;
      this.pendingResearch=new Set(Object.values(world.report?.workshops??{}).flatMap(w=>
        w.queue.filter(q=>q.kind==="tech").map(q=>q.id)));
    }
    // The synchronous command-panel pass already reconciled this selection.
    // Avoid allocating another full HUD state (groups, placement, actors).
    const tails=refundableTails(this.registry,world,selected);
    const signature=[world.report?.learned.join(","),[...this.pendingResearch].sort().join(","),
      workshop?.queue.map(q=>q.kind+":"+q.id).join(","),tails.map(t=>[t.buildingSlot,t.expectedLength,t.id,t.kind].join(":")).join(",")].join("|");
    if(signature===this.queueSignature)return;
    this.queueSignature=signature;
    for(const btn of grid.querySelectorAll<HTMLButtonElement>("[data-technology]")){
      const id=btn.dataset.technology!;
      const known=world.report?.learned.includes(id);
      const pending=this.pendingResearch.has(id);
      btn.dataset.study=known?"learned":pending?"pending":"available";
      btn.setAttribute("aria-disabled",String(!!(known||pending)));
    }
    // Refund depends on the precise queue tail. Retire that button only,
    // preserving pointer capture and native scrolling on all stable cells.
    grid.querySelector('[data-testid="queue-cancel"]')?.remove();
    grid.querySelector(".lm-refund-placeholder")?.remove();
    let refundVisible=false;
    const tail=workshop?.queue.at(-1);
    if(selected.length>1&&tails.length){
      const button=this.iconButton("queue-cancel","cancelLast","Refund group",()=>this.controller.hudAction({type:"cancelGroupLast",tails}),
        "Cancel the last visible refundable order at each of "+tails.length+" selected buildings","Refund · "+tails.length);
      this.bindShortcut(button,grid.childElementCount);grid.append(button);refundVisible=true;
    }else if(workshop && tail && (tail.kind==="unit" || tail.kind==="tech")){
      const unit=tail.kind==="unit"?this.registry.unitsById.get(tail.id)??this.registry.mercenariesById.get(tail.id):undefined;
      const order=unit??this.registry.technologiesById.get(tail.id);
      const refund=unit?trainingQuote(this.registry,civIndex,unit,tail.trainingFlags??0).cost:order?.cost;
      const expectedLength=workshop.queue.length;
      if(order && tails.some(t=>t.buildingSlot===slot) && refund) {
        const refundButton=this.iconButton("queue-cancel","cancelLast","Cancel "+order.name,()=>{
          this.controller.hudAction({type:"cancelLast",expectedLength});
        },"Cancel "+order.name+" at selected primary building · Refund "+costLine(refund),"Refund");
        this.bindShortcut(refundButton,grid.childElementCount);
        grid.append(refundButton);
        refundVisible=true;
      }
    }
    // A refund can appear exactly when a recruit is tapped. Reserve its
    // inert grid cell so the dock never shifts under a subsequent touch.
    const canRefund=world.buildings.some(b=>selected.includes(b.slot)&&b.alive&&b.owner===world.playerId&&world.report?.workshops[b.slot]?.ready&&
      (this.registry.units.some(u=>(world.gameplayRulesVersion===2||u.age===1) && trainsHere(this.registry,b.typeId,u,world.age))||
       (world.gameplayRulesVersion===2&&availableMercenaries(this.registry,b.typeId,world.age).length>0)||
       this.registry.technologies.some(t=>(world.gameplayRulesVersion===2?t.age<=world.age:t.age===1) && t.building_id===b.typeId)));
    if(canRefund && !refundVisible){
      const spacer=this.doc.createElement("span");
      spacer.className="lm-refund-placeholder";
      spacer.setAttribute("aria-hidden","true");
      grid.append(spacer);
    }
  }

  private productionWait(world:InputWorldView,head:import("../sim/world/playerLedger").ProductionOrder):"population"|"space" {
    const unit=head.kind==="unit" ? this.registry.unitsById.get(head.id)??this.registry.mercenariesById.get(head.id):undefined;
    return unit && world.pop+unit.pop>world.popCap?"population":"space";
  }

  private syncActivity(root:HTMLElement,world:InputWorldView,state:InputHudState):void {
    if (this.pendingClock !== Math.floor(world.tick/20)) {
      this.pendingClock=Math.floor(world.tick/20);
      const clock=root.querySelector("[data-testid='match-clock'] span");
      if(clock) clock.textContent=clockText(world.tick);
    }
    const marker=state.observed;
    const card=root.querySelector<HTMLElement>("[data-testid='observed-card']");
    if(card){
      const target=marker && (marker.kind==="unit"?world.entities:world.buildings).find(x=>x.slot===marker.slot);
      card.classList.toggle("lm-hidden",!target);
      if(marker && target) {
        const unit=marker.kind==="unit"?this.registry.unitsById.get(marker.typeId):undefined;
        const def=unit??this.registry.mercenariesById.get(marker.typeId)??this.registry.buildingsById.get(marker.typeId);
        const label=def?.name??marker.typeId;
        const civ=this.registry.civilizations[world.playerCivs?.[marker.owner]??-1]?.name??"Player "+(marker.owner+1);
        const identity=[marker.kind,marker.slot,marker.typeId,marker.owner].join("/");
        if(card.dataset.identity!==identity){
          card.dataset.identity=identity;
          card.querySelector("svg")?.remove();
          card.prepend(createPortrait(this.doc,marker.typeId,label,marker.slot));
        }
        const status=card.querySelector<HTMLElement>("[data-testid='observed-details']")!;
        const reach=unit?hearthUnitStats(this.registry,hearthOwner(world,marker.owner),unit).range:0;
        const relation=world.playerRelations?.[marker.owner];
        const prefix=relation?relation+(relation==="Enemy"?" · ":" (not hostile) · "):"";
        const text=prefix+civ+" · "+label+" · "+target.hp+" / "+target.hpMax+" HP"+
          (reach>1?" · Range "+shownStat(reach):"");
        if(status.textContent!==text)status.textContent=text;
      }
    }
    const site=world.resources.find(r=>r.slot===state.selectedSite);
    const siteInfo=site?[site.slot,site.workers,site.remaining,state.idleCivilianCount].join("|"):"";
    if(siteInfo!==this.selectedInfo){
      this.selectedInfo=siteInfo;
      const card=root.querySelector<HTMLElement>("[data-testid='site-card']");
      card?.classList.toggle("lm-hidden",!site);
      if(card && site) {
        const picture=card.querySelector<HTMLImageElement>(".lm-site-art")!;
        const icon=resourceCard(site.siteKind===10?"sheep":site.siteKind===11||site.siteKind===13?"deer":site.resourceId);
        if(picture.getAttribute("src")!==icon) picture.src=icon;
        const info=card.querySelector<HTMLElement>("[data-testid='site-label']")!;
        info.textContent=siteName(site)+" · "+siteStock(site)+" · "+(site.workers??0)+((site.workers??0)===1?" worker":" workers");
        const assign=card.querySelector<HTMLButtonElement>("[data-testid='site-assign']")!;
        assign.disabled=state.idleCivilianCount===0;
        assign.textContent=assign.disabled?"No idle workers":"+ Idle worker";
      }
    }
    if(this.lastTick!==world.tick){
      const delivery=world.report?.lastDelivery;
      if(delivery && delivery.tick>this.lastDelivery) {
        this.lastDelivery=delivery.tick;
        const id=this.registry.resources.types[delivery.index]?.id;
        if(id && world.tick-delivery.tick<6){
          const cell=root.querySelector<HTMLElement>("[data-testid='res-"+id+"']");
          cell?.animate?.([{boxShadow:"inset 0 0 14px #eaba67"},{boxShadow:"inset 0 0 0 transparent"}],{duration:750});
        }
      }
      if(world.report){
        // The HUD mounts before the first live snapshot (also on restore).
        // Establish the roster baseline before claiming anything was trained.
        const hadLiveReport=this.hasLiveReport;
        if(world.entities.some(u=>u.owner===world.playerId && u.alive)||world.buildings.some(b=>b.owner===world.playerId && b.alive))this.hasLiveReport=true;
        for(const id of world.report.learned){
          if(hadLiveReport && !this.previousResearch.has(id)) this.notice("Researched · "+(this.registry.technologiesById.get(id)?.name??id),"progress");
        }
        this.previousResearch=new Set(world.report.learned);
        for(const [key,w] of Object.entries(world.report.workshops)){
          const slot=Number(key),prev=this.previousOrders.get(slot);
          const now=w.ready?w.queue[0]?.id??"":"building";
          if(prev==="building" && w.ready){
            const b=world.buildings.find(b=>b.slot===slot);
            if(b) this.notice((this.registry.buildingsById.get(b.typeId)?.name??"Structure")+" complete","progress");
          }
          this.previousOrders.set(slot,now);
        }
        // A shorter queue can also be a refund. Only announce actual arrivals.
        const current=new Map<number,string>();
        for(const u of world.entities) {
          if(!u.alive || u.owner!==world.playerId) continue;
          const released=this.releasedResidents.consume(u.slot);
          if(hadLiveReport && !released && this.previousUnits.get(u.slot)!==u.typeId){
            const name=this.registry.unitsById.get(u.typeId)?.name??this.registry.mercenariesById.get(u.typeId)?.name;
            if(name) this.notice(name+" ready","progress");
          }
          current.set(u.slot,u.typeId);
        }
        this.previousUnits=current;
      }
      this.lastTick=world.tick;
    }
    if(!state.commandPanelVisible) return;
    const slot=state.selectedBuildings[0];
    const b=world.buildings.find(b=>b.slot===slot);
    const w=slot===undefined?undefined:world.report?.workshops[slot];
    const head=w?.queue[0];
    let status="",progress=0;
    if(state.placement){
      const def=this.registry.buildingsById.get(state.placement.buildingId);
      const n=state.placement.valid.filter(Boolean).length;
      const label=state.multiBuild
        ? state.queuedFoundations.length+" planned"
        : (n>1?n+" × ":"")+(def?.name??"Build");
      status=state.placementError||(label+" · "+costLine(state.placement.total??def?.cost??{}));
    }else if(this.help) status=this.help;
    else if(state.armedAction) status=state.armedAction==="embark"?"Board · tap a transport":
      state.armedAction==="land"?"Land · tap the shore":state.armedAction==="garrison"?"Garrison · tap a fort":ACTION_NAMES[state.armedAction]+" · tap a target";
    else if(state.patrolArmed) status="Patrol · choose a destination";
    else if(state.attackMoveArmed) status="Advance · choose a destination";
    else if(state.selectedBuildings.length>1){
      const workshops=state.selectedBuildings.map(id=>world.report?.workshops[id]).filter(x=>x?.ready);
      const queued=workshops.reduce((sum,w)=>sum+(w?.queue.length??0),0);
      const heads=workshops.flatMap(w=>w?.queue[0]?[w.queue[0]]:[]);
      const active=heads.filter(head=>head.left>0);
      const waiting=heads.filter(head=>head.left<=0);
      const popLimited=waiting.filter(head=>this.productionWait(world,head)==="population").length;
      const waitingSpace=waiting.length-popLimited;
      status=state.selectedBuildings.length+" buildings · "+active.length+" active · "+queued+" queued"+
        (active.length?" · Next "+Math.ceil(Math.min(...active.map(head=>head.left)))+"s":"")+
        (waitingSpace?" · "+waitingSpace+" waiting for space":"")+
        (popLimited?" · "+popLimited+" pop-limited":"");
    }else if(b && w && !w.ready) {
      progress=b.progress??0;
      status="Building · "+Math.floor(100*progress)+"%";
    }else if(w && head){
      progress=1-head.left/Math.max(1,head.seconds);
      const waiting=w.queue.slice(1).map(q=>orderName(this.registry,q));
      status=orderName(this.registry,head)+" · "+(head.left>0?Math.ceil(head.left)+"s":this.productionWait(world,head)==="population"?"Population limit":"Waiting for space")+
        (waiting.length?" · Next "+waiting.slice(0,2).join(", ")+(waiting.length>2?" +"+(waiting.length-2):""):"");
    }else if(b){
      const detail=b.hp+" / "+b.hpMax+" HP";
      const train=this.registry.units.some(u=>trainsHere(this.registry,b.typeId,u,world.age))||availableMercenaries(this.registry,b.typeId,world.age).length>0;
      const site=w?.rally && b.typeId==="home_base" ? world.resources.find(r=>r.alive &&
        r.tileX+.5===w.rally!.x && r.tileY+.5===w.rally!.y):undefined;
      const rally=site ? " · New workers → "+siteName(site) : w?.rally ? " · Rally set"
        : b.typeId==="home_base"?" · Rally on ground or a resource":" · Tap ground to rally";
      const residents=w?.capacity && (w.occupants || !train)
        ? " · "+w.occupants+"/"+w.capacity+" settled"+(w.bonus?" · +"+w.bonus+"%":""):"";
      status=detail+residents+(train?rally:"");
    }else if(state.selectedUnits.length===1){
      const unit=world.entities.find(u=>u.slot===state.selectedUnits[0]);
      const cargo=unit?.carryAmount??0;
      const passengers=unit && world.era?.cargo[unit.slot];
      const fishing=unit && this.registry.unitsById.get(unit.typeId)?.upgrade_line==="naval_eco";
      const verb=({10:"Gathering",11:"Building",12:"Delivering",13:"Settling",15:"Boarding",17:"Landing",18:"Fishing",19:"Delivering fish",1:"Moving",2:"Attacking",3:"Advancing",4:"Holding",6:"Patrolling"} as Record<number,string>)[unit?.orderType??0];
      if(unit)status=unit.hp+" / "+unit.hpMax+" HP · "+(verb??(unit.idle?"Idle":"Active"))+
        (passengers?" · "+passengers+" aboard":fishing && unit?.idle?" · Move to open water to fish":"")+
        (cargo?" · "+cargo+" "+(this.registry.resources.types[unit.carryResource??-1]?.name??""):"");
    }else status=state.selectedUnits.length+" selected"+(this.groupReadout?" · "+healthDetails(this.groupReadout):"");
    const signature=status+"|"+Math.floor(progress*100);
    if(signature!==this.statusSignature){
      this.statusSignature=signature;
      const strip=root.querySelector<HTMLElement>("[data-testid='work-status']");
      if(strip){
        strip.textContent=status;
        strip.style.setProperty("--done",Math.max(0,Math.min(100,Math.floor(progress*100)))+"%");
      }
    }
  }

  private updatePortraitHealth(health: HTMLElement, hp:number, hpMax:number, label:string): void {
    const ratio=hpMax<=0?0:Math.max(0,Math.min(1,hp/hpMax));
    const fill=health.querySelector("span");
    const width=`${ratio*100}%`;
    if(fill && fill.style.width!==width)fill.style.width=width;
    const description=label+" · "+hp+" / "+hpMax+" HP";
    if(health.getAttribute("aria-label")!==description){
      health.setAttribute("role","img");
      health.setAttribute("aria-label",description);
      health.title=description;
    }
  }

  private syncRosterHealth(portrait:HTMLElement):void {
    for(const button of portrait.querySelectorAll<HTMLButtonElement>('.lm-multi-portraits button')){
      const id=button.dataset.testid?.slice(5);
      const row=id?this.groupHealthRows.get(id):undefined;
      if(!row)continue;
      const name=this.registry.unitsById.get(id!)?.name??this.registry.mercenariesById.get(id!)?.name??id;
      const action=this.groupHealthRows.size===1?"Center":"Select";
      const title=action+" · "+row.count+" × "+name+" · "+healthDetails(row);
      if(button.title!==title){button.title=title;button.setAttribute("aria-label",title);}
      const percent=healthPct(row)+"%";
      if(button.style.getPropertyValue("--roster-health")!==percent)button.style.setProperty("--roster-health",percent);
      const condition=row.critical?"critical":row.wounded?"wounded":"healthy";
      if(button.dataset.health!==condition)button.dataset.health=condition;
    }
  }

  private syncPortrait(root: HTMLElement, world: InputWorldView,state:InputHudState): void {
    const portrait = root.querySelector<HTMLElement>("[data-testid='hud-portrait']");
    if (portrait === null) return;
    const selected=new Set(state.selectedUnits);
    const units = world.entities.filter((entity) => selected.has(entity.slot));
    const building = world.buildings.find((b) => b.slot === state.selectedBuildings[0]);
    const canDeliver = units.length===1 && units[0]?.typeId==="civilian" &&
      (units[0]?.carryAmount??0)>0 && units[0]?.orderType!==12;
    const signature=units.length>1 ? units.map(u=>u.slot+":"+u.typeId).join(",")
      : [canDeliver,units[0]?.slot,units[0]?.typeId,building?.slot,building?.typeId,state.selectedBuildings.join(",")].join("|");
    const changedGroup=units.length>1 && (world.entities!==this.groupHealthSource || signature!==this.groupHealthSignature);
    if(changedGroup){
      const health=groupHealth(units,world.playerId);
      this.groupHealthSource=world.entities;
      this.groupHealthSignature=signature;
      this.groupReadout=health.all;
      this.groupHealthRows=health.byType;
    }else if(units.length<=1){
      this.groupReadout=undefined;this.groupHealthSignature="";this.groupHealthSource=undefined;
    }
    if (signature === this.portraitSignature && portrait.childElementCount > 0) {
      if(changedGroup)this.syncRosterHealth(portrait);
      const health=portrait.querySelector<HTMLElement>(".lm-hp");
      const unit=units.length===1?units[0]:undefined;
      if(health && unit){
        const name=this.registry.unitsById.get(unit.typeId)?.name??this.registry.mercenariesById.get(unit.typeId)?.name??unit.typeId;
        this.updatePortraitHealth(health,unit.hp,unit.hpMax,name);
      }else if(health && building){
        const name=this.registry.buildingsById.get(building.typeId)?.name??building.typeId;
        this.updatePortraitHealth(health,building.hp,building.hpMax,(state.selectedBuildings.length>1?"Primary building: ":"")+name);
      }
      return;
    }
    this.portraitSignature = signature;
    portrait.replaceChildren();
    if (units.length > 1) {
      const grid = this.doc.createElement("div");
      grid.className = "lm-multi-portraits";
      grid.dataset.testid = "hud-multi-portraits";
      const roster=new Map<string,{first:number; count:number}>();
      for(const unit of units){
        const row=roster.get(unit.typeId);
        if(row)row.count++;
        else roster.set(unit.typeId,{first:unit.slot,count:1});
      }
      grid.dataset.single=String(roster.size===1);
      for(const [typeId,{first,count}] of roster){
        const name=this.registry.unitsById.get(typeId)?.name??this.registry.mercenariesById.get(typeId)?.name??typeId;
        const btn=this.doc.createElement("button");
        btn.type="button";
        btn.dataset.testid="pick-"+typeId;
        btn.title=(roster.size===1?"Center":"Select")+" · "+count+" × "+name;
        btn.setAttribute("aria-label",btn.title);
        const amount=this.doc.createElement("span");
        amount.className="lm-roster-count";
        amount.textContent=String(count);
        const label=this.doc.createElement("span");
        label.className="lm-roster-name";
        label.textContent=name;
        btn.append(createPortrait(this.doc,typeId,name,first),label,amount);
        btn.addEventListener("click",()=>this.controller.hudAction({type:"selectType",typeId}));
        grid.append(btn);
      }
      portrait.append(grid);
      this.syncRosterHealth(portrait);
      return;
    }
    if (units.length === 1) {
      const unit = units[0];
      if (unit === undefined) return;
      const def = this.registry.unitsById.get(unit.typeId) ?? this.registry.mercenariesById.get(unit.typeId);
      portrait.append(createPortrait(this.doc, unit.typeId, def?.name ?? unit.typeId, unit.slot));
      const name = this.doc.createElement("div");
      name.className = "lm-portrait-name";
      name.textContent = def?.name ?? unit.typeId;
      const hp = this.doc.createElement("div");
      hp.className = "lm-hp";
      hp.dataset.testid = "hud-portrait-hp";
      hp.append(this.doc.createElement("span"));
      this.updatePortraitHealth(hp,unit.hp,unit.hpMax,def?.name??unit.typeId);
      if(canDeliver) {
        const deliver=this.doc.createElement("button");
        deliver.type="button";
        deliver.className="lm-deliver";
        deliver.dataset.testid="cmd-deliver";
        deliver.textContent="Deliver";
        deliver.title="Deliver this load now, then resume gathering";
        deliver.addEventListener("click",()=>this.controller.hudAction({type:"deliver"}));
        portrait.append(deliver,hp);
      }else portrait.append(name, hp);
      return;
    }
    if (building !== undefined) {
      const def = this.registry.buildings.find((b) => b.id === building.typeId);
      const local=this.registry.civilizations[hearthOwner(world,building.owner)];
      if(building.typeId==="home_base"&&local){
        const art=this.doc.createElement("img");
        art.src=import.meta.env.BASE_URL+"assets/age1/regions/"+local.id+".webp";
        art.className="lm-home-likeness";art.alt=local.name;art.draggable=false;
        portrait.append(art);
      }else portrait.append(createPortrait(this.doc, building.typeId, def?.name ?? building.typeId));
      const name = this.doc.createElement("div");
      name.className = "lm-portrait-name";
      const count=state.selectedBuildings.length;
      const selectedBuildings=new Set(state.selectedBuildings);
      const mixed=count>1 && world.buildings.some(b=>selectedBuildings.has(b.slot) && b.typeId!==building.typeId);
      const buildingName=def?.name ?? building.typeId;
      name.textContent = mixed?count+" buildings":(count>1?count+" × ":"")+buildingName;
      if(count>1)name.title="Primary building: "+buildingName;
      const hp = this.doc.createElement("div");
      hp.className = "lm-hp";
      hp.append(this.doc.createElement("span"));
      this.updatePortraitHealth(hp,building.hp,building.hpMax,(count>1?"Primary building: ":"")+buildingName);
      portrait.append(name, hp);
    }
  }

  private syncToasts(root: HTMLElement, world: InputWorldView): void {
    const host = root.querySelector<HTMLElement>("[data-testid='hud-toasts']");
    if (host === null) return;
    const attack = world.exploration?.alert;
    if (!attack || attack.tick === this.lastAttack || world.tick - attack.tick > 20) return;
    this.lastAttack = attack.tick;
    const now = typeof performance === "undefined" ? Date.now() : performance.now();
    const priority = attack.target === "building";
    const old = host.querySelector<HTMLElement>(".lm-alarm");
    if (now < this.toastUntil && !(priority && old?.dataset.target === "unit")) return;
    this.toastUntil = now + 6500;
    old?.remove();
    const toast = this.doc.createElement("button");
    toast.className = "lm-toast lm-alarm";
    toast.dataset.testid = "hud-toast";
    toast.dataset.target = attack.target;
    toast.textContent = (priority ? "Village under attack" : "Forces under attack") + "  ·  View";
    toast.addEventListener("click", () => {
      this.controller.hudAction({ type: "alert" });
      toast.remove();
    });
    host.append(toast);
    window.setTimeout(() => toast.remove(), 3950);
  }
}
