/**
 * In-game scenario / map editor.
 * Terrain, resources, starts, and triggers round-trip through scenario JSON APIs.
 */

import {
  createScenarioFromMap,
  exportScenarioJson,
  paintScenarioTerrain,
  type ScenarioFile,
  type ScenarioTrigger,
} from "../sim/serialization/index";
import { readEditorScenario } from "./scenarioLaunch";
import type { DataRegistry } from "../sim/data/registry";
import { Terrain } from "../sim/world/tileMap";
import { applyTheme } from "./theme/applyTheme";
import { createButton, createPanel } from "./theme/widgets";
import type { ThemeEraId } from "./theme/types";
import type { ScreenMount, UiData } from "./screens/types";

export interface ScenarioEditorEvents {
  onBack(): void;
  onPlay(scenarioJson: string): void;
}

const TERRAIN_BRUSHES: Array<{ id: number; label: string; color: string }> = [
  { id: Terrain.Grass, label: "Grass", color: "#6f8f4e" },
  { id: Terrain.Water, label: "Water", color: "#2b7de9" },
  { id: Terrain.Ford, label: "Ford", color: "#7eb6d9" },
  { id: Terrain.Forest, label: "Forest", color: "#2f5a32" },
  { id: Terrain.Riverbank, label: "Riverbank", color: "#c2b280" },
];

export class ScenarioEditorScreen implements ScreenMount {
  private readonly data: UiData;
  private readonly registry: DataRegistry;
  private readonly events: ScenarioEditorEvents;
  private readonly doc: Document;
  private readonly era: ThemeEraId;
  private root: HTMLElement | null = null;
  private scenario: ScenarioFile;
  private brush = Terrain.Grass as number;
  private paintingPointer: number|null=null;
  private paintedTiles=new Set<number>();
  private startPlayer=0;
  private importGeneration=0;
  private status="";
  private statusError=false;

  constructor(
    data: UiData,
    registry: DataRegistry,
    events: ScenarioEditorEvents,
    era: ThemeEraId = "medieval",
    documentRef?: Document,
  ) {
    this.data = data;
    this.registry = registry;
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
    const sizeId = data.mapSizes.find((size) => size.id === "tiny")?.id ?? data.mapSizes[0]?.id ?? "tiny";
    const typeId = data.mapTypes.find((type) => type.id === "river_valley")?.id ?? data.mapTypes[0]?.id ?? "river_valley";
    this.scenario = createScenarioFromMap(registry, 1, sizeId, typeId, 2, "Custom Scenario");
  }

  getScenario(): ScenarioFile {
    return this.scenario;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen";
    screen.dataset.testid = "screen-scenario-editor";
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner";
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.textContent = "Scenario Editor";
    inner.append(title);
    const status=this.doc.createElement("p");
    status.dataset.testid="editor-status";
    status.setAttribute("role","status");
    status.textContent=this.status;
    status.dataset.error=String(this.statusError);
    inner.append(status);
    inner.append(this.renderToolbar());
    inner.append(this.renderCanvas());
    inner.append(this.renderTriggers());
    const actions = this.doc.createElement("div");
    actions.className = "lm-screen-actions";
    const back = createButton(this.doc, "Back", { testId: "editor-back" });
    back.addEventListener("click", () => this.events.onBack());
    const play = createButton(this.doc, "Play Scenario", { primary: true, testId: "editor-play" });
    play.addEventListener("click", () => {
      try {this.events.onPlay(exportScenarioJson(this.scenario));}
      catch(error){this.notice(error instanceof Error?error.message:"Scenario cannot be started.",true);}
    });
    actions.append(back, play);
    inner.append(actions);
    screen.append(inner);
    host.append(screen);
    this.root = screen;
    this.draw();
  }

  unmount(): void {
    this.importGeneration++;
    this.paintingPointer=null;
    this.paintedTiles.clear();
    this.root?.remove();
    this.root = null;
  }

  private renderToolbar(): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const name = this.doc.createElement("input");
    name.value = this.scenario.name;
    name.dataset.testid = "editor-name";
    name.addEventListener("input", () => {
      this.scenario.name = name.value;
    });

    const size = this.doc.createElement("select");
    size.dataset.testid = "editor-size";
    for (const option of this.data.mapSizes) {
      const el = this.doc.createElement("option");
      el.value = option.id;
      el.textContent = option.name;
      if (option.id === this.scenario.sizeId) el.selected = true;
      size.append(el);
    }
    const type = this.doc.createElement("select");
    type.dataset.testid = "editor-type";
    for (const option of this.data.mapTypes) {
      const el = this.doc.createElement("option");
      el.value = option.id;
      el.textContent = option.name;
      if (option.id === this.scenario.typeId) el.selected = true;
      type.append(el);
    }
    const generate = createButton(this.doc, "Generate", { testId: "editor-generate" });
    generate.addEventListener("click", () => {
      this.scenario = createScenarioFromMap(this.registry, Date.now() >>> 0, size.value, type.value, 2, name.value);
      this.startPlayer=0;
      this.notice("Map generated.");
      this.remount();
    });

    const brushes = this.doc.createElement("div");
    brushes.className = "lm-toggles";
    for (const brush of TERRAIN_BRUSHES) {
      const btn = createButton(this.doc, brush.label, { testId: `editor-brush-${brush.label.toLowerCase()}` });
      btn.addEventListener("click", () => {
        this.brush = brush.id;
      });
      brushes.append(btn);
    }

    const elevUp = createButton(this.doc, "Raise", { testId: "editor-raise" });
    elevUp.addEventListener("click", () => {
      this.brush = -1;
    });
    const elevDown = createButton(this.doc, "Lower", { testId: "editor-lower" });
    elevDown.addEventListener("click", () => {
      this.brush = -2;
    });

    const resource = this.doc.createElement("select");
    resource.dataset.testid = "editor-resource";
    for (const res of this.data.resources) {
      const el = this.doc.createElement("option");
      el.value = res.id;
      el.textContent = res.name;
      resource.append(el);
    }
    const placeSite = createButton(this.doc, "Place Resource", { testId: "editor-place-resource" });
    placeSite.addEventListener("click", () => {
      this.brush = 100 + this.data.resources.findIndex((entry) => entry.id === resource.value);
    });
    const player=this.doc.createElement("select");
    player.dataset.testid="editor-start-player";
    player.setAttribute("aria-label","Player starting location");
    const cap=this.registry.maps.sizes.find(s=>s.id===this.scenario.sizeId)?.max_players??2;
    this.startPlayer=Math.max(0,Math.min(this.startPlayer,cap-1));
    for(let i=0;i<cap;i++){
      const option=this.doc.createElement("option");option.value=String(i);
      option.textContent="Player "+(i+1);
      option.selected=i===this.startPlayer;
      player.append(option);
    }
    player.addEventListener("change",()=>{this.startPlayer=Number(player.value);});
    const placeStart = createButton(this.doc, "Place Start", { testId: "editor-place-start" });
    placeStart.addEventListener("click", () => {
      this.brush = 200;
      this.notice("Tap a clear tile for Player "+(this.startPlayer+1)+"'s Home Base.");
    });

    const exportBtn = createButton(this.doc, "Export JSON", { primary: true, testId: "editor-export" });
    exportBtn.addEventListener("click", () => {
      const blob = new Blob([exportScenarioJson(this.scenario)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = this.doc.createElement("a");
      link.href = url;
      link.download = `${this.scenario.name.replace(/\s+/g, "_")}.json`;
      link.click();
      URL.revokeObjectURL(url);
    });
    const importInput = this.doc.createElement("input");
    importInput.type = "file";
    importInput.accept = "application/json";
    importInput.dataset.testid = "editor-import";
    importInput.addEventListener("change", () => {
      const file = importInput.files?.[0];
      if (file === undefined) return;
      const generation=++this.importGeneration;
      this.notice("Reading scenario…");
      const play=this.root?.querySelector<HTMLButtonElement>("[data-testid='editor-play']");
      if(play)play.disabled=true;
      void file.text().then((text) => {
        if(generation!==this.importGeneration)return;
        const imported=readEditorScenario(this.registry,text);
        this.scenario=imported;
        this.startPlayer=0;
        this.notice("Imported "+imported.name+".");
        this.remount();
      }).catch(error=>{
        if(generation===this.importGeneration){
          if(play)play.disabled=false;
          this.notice("Import failed: "+(error instanceof Error?error.message:"Could not read the file."),true);
        }
      });
    });

    panel.append(name, size, type, generate, brushes, elevUp, elevDown, resource, placeSite, player, placeStart, exportBtn, importInput);
    return panel;
  }

  private renderCanvas(): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const canvas = this.doc.createElement("canvas");
    canvas.dataset.testid = "editor-canvas";
    const scale=512/Math.max(this.scenario.width,this.scenario.height);
    canvas.width=Math.max(1,Math.round(this.scenario.width*scale));
    canvas.height=Math.max(1,Math.round(this.scenario.height*scale));
    canvas.style.width = "100%";
    canvas.style.maxWidth = canvas.width+"px";
    canvas.style.imageRendering = "pixelated";
    canvas.style.touchAction = "none";
    const paintAt = (event: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor(((event.clientX - rect.left) / rect.width) * this.scenario.width);
      const y = Math.floor(((event.clientY - rect.top) / rect.height) * this.scenario.height);
      if(x<0||y<0||x>=this.scenario.width||y>=this.scenario.height)return;
      const tile=y*this.scenario.width+x;
      if(this.paintedTiles.has(tile))return;
      this.paintedTiles.add(tile);
      this.applyBrush(x, y);
      this.draw();
    };
    canvas.addEventListener("pointerdown", (event) => {
      if(this.paintingPointer!==null||event.button!==0)return;
      this.paintingPointer=event.pointerId;
      this.paintedTiles.clear();
      try{canvas.setPointerCapture(event.pointerId);}catch{/* synthetic test input */}
      paintAt(event);
    });
    canvas.addEventListener("pointermove", (event) => {
      // One tap moves one start; do not generate starts while dragging.
      if (this.paintingPointer===event.pointerId && this.brush!==200)paintAt(event);
    });
    const finish=(event:PointerEvent):void=>{
      if(this.paintingPointer!==event.pointerId)return;
      this.paintingPointer=null;
      this.paintedTiles.clear();
      if(canvas.hasPointerCapture?.(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener("pointerup",finish);
    canvas.addEventListener("pointercancel",finish);
    canvas.addEventListener("lostpointercapture",finish);
    panel.append(canvas);
    return panel;
  }

  private renderTriggers(): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const heading = this.doc.createElement("h2");
    heading.textContent = "Triggers";
    const list = this.doc.createElement("ul");
    list.dataset.testid = "editor-triggers";
    for (const trigger of this.scenario.triggers) {
      const item = this.doc.createElement("li");
      item.textContent = `${trigger.when} → ${trigger.then}${trigger.text !== undefined ? `: ${trigger.text}` : ""}`;
      list.append(item);
    }
    const add = createButton(this.doc, "Add Timer Victory", { testId: "editor-add-trigger" });
    add.addEventListener("click", () => {
      const trigger: ScenarioTrigger = {
        id: `trig_${this.scenario.triggers.length + 1}`,
        when: "timer",
        then: "victory",
        tick: this.scenario.width,
        playerId: 0,
      };
      this.scenario.triggers.push(trigger);
      this.remount();
    });
    panel.append(heading, list, add);
    return panel;
  }

  private applyBrush(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.scenario.width || y >= this.scenario.height) return;
    if (this.brush === -1 || this.brush === -2) {
      const i = y * this.scenario.width + x;
      const current = this.scenario.elevation[i] ?? 1;
      this.scenario.elevation[i] = this.brush === -1 ? Math.min(255,current + 1) : Math.max(0, current - 1);
      return;
    }
    if (this.brush >= 200) {
      const playerId=this.startPlayer;
      this.scenario.starts = this.scenario.starts.filter((start) => start.playerId !== playerId);
      this.scenario.starts.push({ playerId, tileX: x, tileY: y });
      this.scenario.starts.sort((a,b)=>a.playerId-b.playerId);
      this.notice("Player "+(playerId+1)+" start placed.");
      return;
    }
    if (this.brush >= 100) {
      const res = this.data.resources[this.brush - 100];
      if (res === undefined) return;
      const def = this.registry.resources.types.find((entry) => entry.id === res.id);
      this.scenario.sites = this.scenario.sites.filter((site) => !(site.tileX === x && site.tileY === y));
      this.scenario.sites.push({
        resourceId: res.id,
        tileX: x,
        tileY: y,
        remaining: def?.site_capacity ?? 0,
        kind: res.id === "food" ? "forage" : res.id === "water" ? "spring" : res.id,
      });
      return;
    }
    paintScenarioTerrain(this.scenario, x, y, this.brush);
  }

  private draw(): void {
    const canvas = this.root?.querySelector<HTMLCanvasElement>("[data-testid='editor-canvas']");
    if (canvas === null || canvas === undefined) return;
    const ctx = canvas.getContext("2d");
    if (ctx === null) return;
    const sx = canvas.width / this.scenario.width;
    const sy = canvas.height / this.scenario.height;
    for (let y = 0; y < this.scenario.height; y++) {
      for (let x = 0; x < this.scenario.width; x++) {
        const terrain = this.scenario.tiles[y * this.scenario.width + x] ?? Terrain.Grass;
        const brush = TERRAIN_BRUSHES.find((entry) => entry.id === terrain);
        ctx.fillStyle = brush?.color ?? "#6f8f4e";
        ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
      }
    }
    ctx.fillStyle = "#f0d78c";
    for (const site of this.scenario.sites) {
      ctx.fillRect(site.tileX * sx, site.tileY * sy, Math.max(2, sx), Math.max(2, sy));
    }
    for (const start of this.scenario.starts) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(start.tileX * sx, start.tileY * sy, Math.max(3, sx * 4), Math.max(3, sy * 4));
      ctx.fillStyle="#333333";
      ctx.font="bold "+Math.max(9,Math.ceil(sy*2.5))+"px sans-serif";
      ctx.fillText(String(start.playerId+1),start.tileX*sx+2,start.tileY*sy+Math.max(9,sy*3));
    }
  }

  private notice(text:string,error=false):void{
    this.status=text;this.statusError=error;
    const label=this.root?.querySelector<HTMLElement>("[data-testid='editor-status']");
    if(label){label.textContent=text;label.dataset.error=String(error);}
  }

  private remount(): void {
    const host = this.root?.parentElement;
    if (host !== null && host !== undefined) this.mount(host);
  }
}
