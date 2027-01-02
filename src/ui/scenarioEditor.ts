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
import {parseFootprint} from "../sim/world/dataAccess";
import {MAX_SCENARIO_DECORATIONS,type DecorationKind,type ScenarioDecoration} from "../scenarioDecorations";
import {actorContains,actorFootprint,checkScenarioActor,MAX_AUTHORED_ACTORS,type ScenarioActor} from "../scenarioActors";
import {connectedPavingLine,paintScenarioPaving,MAX_AUTHORED_PAVERS,type PavingBrush,type ScenarioPaving,type TilePoint} from "../scenarioPaving";
import {TERRAIN_CHOICES,isTerrainThemeChoice,resolveTerrainTheme} from "../terrainThemes";
import {loadLocalDesigns,saveLocalDesign,deleteLocalDesign} from "./scenarioDesigns";
import {createPortrait} from "./hud/icons";
import "./scenarioEditor.css";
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
  private decorBrush:DecorationKind|"erase"|null=null;
  private decorBefore:ScenarioDecoration[]|undefined;
  private decorStrokeChanged=false;
  private readonly decorUndo:Array<ScenarioDecoration[]|undefined>=[];
  private actorBrush:Pick<ScenarioActor,"kind"|"id">|"erase"|null=null;
  private actorOwner=0;
  private actorCategory:"units"|"heroes"|"mercenaries"|"buildings"="units";
  private actorBefore:ScenarioActor[]|undefined;
  private actorStrokeChanged=false;
  private readonly actorUndo:Array<ScenarioActor[]|undefined>=[];
  private mapZoom=1;
  private terrainBefore=new Map<number,readonly [number,number]>();
  private priorSites:ScenarioFile["sites"]|undefined;
  private priorStarts:ScenarioFile["starts"]|undefined;
  private readonly terrainUndo:Array<{tiles:Map<number,readonly [number,number]>;sites:ScenarioFile["sites"];starts:ScenarioFile["starts"]}>=[];
  private pavingBrush:PavingBrush|null=null;
  private pavingWidth=1;
  private pavingLast:TilePoint|undefined;
  private pavingBefore:ScenarioPaving|undefined;
  private pavingStrokeChanged=false;
  private readonly pavingUndo:Array<ScenarioPaving|undefined>=[];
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

  restoreDraft(scenario:ScenarioFile):void {this.scenario=scenario;this.notice("Returned to "+scenario.name+". Edit or test play again.");}

  getScenario(): ScenarioFile {
    return this.scenario;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen lm-scenario-editor";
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
    const workspace=this.doc.createElement("div");workspace.className="lm-editor-workspace";
    const tools=this.doc.createElement("div");tools.className="lm-editor-tools";tools.append(this.renderToolbar(),this.renderTriggers());
    const map=this.renderCanvas();map.classList.add("lm-editor-map");workspace.append(tools,map);inner.append(workspace);
    const actions = this.doc.createElement("div");
    actions.className = "lm-screen-actions";
    const back = createButton(this.doc, "Back", { testId: "editor-back" });
    back.addEventListener("click", () => this.events.onBack());
    const play = createButton(this.doc, "Test Play Scenario", { primary: true, testId: "editor-play" });
    play.addEventListener("click", () => {
      try {this.events.onPlay(exportScenarioJson(this.scenario));}
      catch(error){this.notice(error instanceof Error?error.message:"Scenario cannot be started.",true);}
    });
    // Export stays within reach after a touch stroke without scrolling the
    // independent palette; a static footer cannot cover the map canvas.
    const share=tools.querySelector<HTMLButtonElement>("[data-testid='editor-export']");
    if(share)actions.append(share);
    actions.append(back, play);
    inner.append(actions);
    screen.append(inner);
    host.append(screen);
    this.root = screen;
    this.refreshPavingControls();
    this.draw();
  }

  unmount(): void {
    this.importGeneration++;
    this.paintingPointer=null;
    this.paintedTiles.clear();
    this.pavingLast=undefined;this.pavingStrokeChanged=false;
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
    const startAge=this.doc.createElement("select");
    startAge.dataset.testid="editor-start-age";startAge.setAttribute("aria-label","Scenario starting age");
    const defaultAge=this.doc.createElement("option");defaultAge.value="";defaultAge.textContent="Starting age: Game default";startAge.append(defaultAge);
    for(const age of this.data.ages){const option=this.doc.createElement("option");option.value=String(age.id);option.textContent="Starting age: "+age.id+". "+age.name;startAge.append(option);}
    startAge.value=this.scenario.startAge===undefined?"":String(this.scenario.startAge);
    startAge.addEventListener("change",()=>{if(startAge.value==="")delete this.scenario.startAge;else this.scenario.startAge=Number(startAge.value);this.actorBrush=null;this.notice("Scenario starting age updated.");this.remount();});
    const landscape=this.doc.createElement("select");landscape.dataset.testid="editor-landscape";landscape.setAttribute("aria-label","Landscape style");
    const autoStyle=this.doc.createElement("option");autoStyle.value="";autoStyle.textContent="Landscape: Match starting age (default)";landscape.append(autoStyle);
    for(const style of TERRAIN_CHOICES){if(style.id==="auto_age")continue;const option=this.doc.createElement("option");option.value=style.id;option.textContent="Landscape: "+style.name;landscape.append(option);}
    landscape.value=this.scenario.terrainTheme==="auto_age"?"":this.scenario.terrainTheme??"";landscape.addEventListener("change",()=>{if(isTerrainThemeChoice(landscape.value))this.scenario.terrainTheme=landscape.value;else delete this.scenario.terrainTheme;this.notice("Landscape style updated.");this.draw();});
    const generate = createButton(this.doc, "Generate", { testId: "editor-generate" });
    generate.addEventListener("click", () => {
      this.scenario = createScenarioFromMap(this.registry, Date.now() >>> 0, size.value, type.value, 2, name.value);
      if(startAge.value!=="")this.scenario.startAge=Number(startAge.value);
      if(isTerrainThemeChoice(landscape.value))this.scenario.terrainTheme=landscape.value;
      this.startPlayer=0;
      this.pavingUndo.length=0;this.actorUndo.length=0;this.terrainUndo.length=0;this.decorUndo.length=0;
      this.notice("Map generated.");
      this.remount();
    });

    const brushes = this.doc.createElement("div");
    brushes.className = "lm-toggles";
    for (const brush of TERRAIN_BRUSHES) {
      const btn = createButton(this.doc, brush.label, { testId: `editor-brush-${brush.label.toLowerCase()}` });
      btn.addEventListener("click", () => {
        this.brush = brush.id;this.pavingBrush=null;this.actorBrush=null;this.decorBrush=null;this.refreshPavingControls();
      });
      brushes.append(btn);
    }

    const elevUp = createButton(this.doc, "Raise", { testId: "editor-raise" });
    elevUp.addEventListener("click", () => {
      this.brush = -1;this.pavingBrush=null;this.actorBrush=null;this.decorBrush=null;this.refreshPavingControls();
    });
    const elevDown = createButton(this.doc, "Lower", { testId: "editor-lower" });
    elevDown.addEventListener("click", () => {
      this.brush = -2;this.pavingBrush=null;this.actorBrush=null;this.decorBrush=null;this.refreshPavingControls();
    });

    const resource = this.doc.createElement("select");
    resource.dataset.testid = "editor-resource";
    for (const res of this.data.resources) {
      const el = this.doc.createElement("option");
      el.value = res.id;
      el.textContent = res.name;
      resource.append(el);
    }
    for(const [id,label] of [["aquifer","Aquifer · well site"],["deer","Deer · food"],["sheep","Sheep · food"]] as const){const option=this.doc.createElement("option");option.value=id;option.textContent=label;resource.append(option);}
    const placeSite = createButton(this.doc, "Place Resource", { testId: "editor-place-resource" });
    placeSite.addEventListener("click", () => {
      this.brush = resource.value==="aquifer"?150:resource.value==="deer"?151:resource.value==="sheep"?152:100 + this.data.resources.findIndex((entry) => entry.id === resource.value);this.pavingBrush=null;this.actorBrush=null;this.decorBrush=null;this.refreshPavingControls();
    });
    const eraseResource=createButton(this.doc,"Erase resource",{testId:"editor-erase-resource"});eraseResource.addEventListener("click",()=>{this.brush=-3;this.pavingBrush=null;this.actorBrush=null;this.decorBrush=null;this.refreshPavingControls();this.notice("Tap resource tiles to erase them.");});
    const undoTerrain=createButton(this.doc,"Undo terrain / resource / start edit",{testId:"editor-undo-terrain"});undoTerrain.disabled=!this.terrainUndo.length;undoTerrain.addEventListener("click",()=>{const edit=this.terrainUndo.pop();if(!edit)return;for(const [i,[t,e]] of edit.tiles){this.scenario.tiles[i]=t;this.scenario.elevation[i]=e;}this.scenario.sites=edit.sites;this.scenario.starts=edit.starts;undoTerrain.disabled=!this.terrainUndo.length;this.refreshActorOwners();this.draw();this.notice("Last terrain, resource or starting-location edit undone.");});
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
      this.brush = 200;this.pavingBrush=null;this.actorBrush=null;this.decorBrush=null;this.refreshPavingControls();
      this.notice("Tap a clear tile for Player "+(this.startPlayer+1)+"'s Home Base.");
    });

    const saveDesign=createButton(this.doc,"Save design on this device",{testId:"editor-save-design"});
    const saved=this.doc.createElement("select");saved.dataset.testid="editor-saved-designs";saved.setAttribute("aria-label","Saved scenario designs");
    const fillSaved=()=>{saved.replaceChildren();const blank=this.doc.createElement("option");blank.value="";blank.textContent="Saved designs…";saved.append(blank);try{for(const design of loadLocalDesigns(this.doc.defaultView?.localStorage)){const option=this.doc.createElement("option");option.value=design.name;option.textContent=design.name;saved.append(option);}}catch{/* unavailable browser storage is reported on explicit use */}};fillSaved();
    saveDesign.addEventListener("click",()=>{try{saveLocalDesign(this.doc.defaultView?.localStorage,this.scenario);fillSaved();saved.value=this.scenario.name.trim()||"Untitled";this.notice("Design saved on this device.");}catch(error){this.notice(error instanceof Error?error.message:"Design could not be saved.",true);}});
    const loadDesign=createButton(this.doc,"Load selected design",{testId:"editor-load-design"});loadDesign.addEventListener("click",()=>{try{const design=loadLocalDesigns(this.doc.defaultView?.localStorage).find(d=>d.name===saved.value);if(!design)throw new Error("Select a saved design first.");this.scenario=readEditorScenario(this.registry,design.json);this.pavingUndo.length=0;this.actorUndo.length=0;this.terrainUndo.length=0;this.decorUndo.length=0;this.startPlayer=0;this.notice("Loaded "+design.name+".");this.remount();}catch(error){this.notice(error instanceof Error?error.message:"Design could not be loaded.",true);}});
    const deleteDesign=createButton(this.doc,"Delete selected saved design",{testId:"editor-delete-design"});
    deleteDesign.addEventListener("click",()=>{
      const selected=saved.value;
      if(!selected){this.notice("Select a saved design first.",true);return;}
      if(!this.doc.defaultView?.confirm("Delete the saved design “"+selected+"” from this device? Your open draft is not affected."))return;
      try{if(!deleteLocalDesign(this.doc.defaultView?.localStorage,selected))throw new Error("Saved design was not found.");fillSaved();this.notice("Deleted saved design "+selected+".");}
      catch(error){this.notice(error instanceof Error?error.message:"Design could not be deleted.",true);}
    });
    const shareLabel=this.doc.createElement("p");shareLabel.textContent="Optional: share a map with a friend or import one. Files are not needed to design or play.";
    const eraseStart=createButton(this.doc,"Erase selected start",{testId:"editor-erase-start"});eraseStart.addEventListener("click",()=>{const owner=this.startPlayer;if(this.scenario.actors?.some(a=>a.playerId===owner)){this.notice("Erase that player’s authored assets before removing the starting location.",true);return;}if(!this.scenario.starts.some(s=>s.playerId===owner))return;this.terrainUndo.push({tiles:new Map(),sites:this.scenario.sites,starts:this.scenario.starts});if(this.terrainUndo.length>20)this.terrainUndo.shift();this.scenario.starts=this.scenario.starts.filter(s=>s.playerId!==owner);undoTerrain.disabled=false;this.refreshActorOwners();this.draw();this.notice("Selected starting location removed. Place it again or undo.");});
    const exportBtn = createButton(this.doc, "Export JSON", { testId: "editor-export" });
    const exportDesign=():void=>{
      const blob = new Blob([exportScenarioJson(this.scenario)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = this.doc.createElement("a");
      link.href = url;
      link.download = `${this.scenario.name.replace(/\s+/g, "_")}.json`;
      // Keep the real download URL alive until the browser has consumed it.
      // Chromium touch/pointer interactions can defer download dispatch.
      this.doc.body.appendChild(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1200);
    };
    // Chromium can suppress the compatibility click immediately after a
    // captured touch stroke, even when the next button tap has genuine
    // pointerdown/up events. Complete an intentional touch tap directly on
    // its trusted pointerup; retain ordinary keyboard/mouse click handling.
    let exportTouch:{id:number;x:number;y:number}|undefined;
    let handledTouchClick=false;
    exportBtn.addEventListener("pointerdown",event=>{
      handledTouchClick=false;exportTouch=undefined;
      if(event.isTrusted&&event.pointerType==="touch"&&event.isPrimary&&event.button===0)
        exportTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
    });
    exportBtn.addEventListener("pointermove",event=>{
      if(exportTouch?.id===event.pointerId&&Math.hypot(event.clientX-exportTouch.x,event.clientY-exportTouch.y)>12)
        exportTouch=undefined;
    });
    exportBtn.addEventListener("pointercancel",()=>{exportTouch=undefined;});
    exportBtn.addEventListener("pointerup",event=>{
      const touch=exportTouch;exportTouch=undefined;
      if(!touch||!event.isTrusted||event.pointerId!==touch.id||event.pointerType!=="touch"||
        Math.hypot(event.clientX-touch.x,event.clientY-touch.y)>12)return;
      const rect=exportBtn.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)return;
      handledTouchClick=true;exportDesign();
    });
    exportBtn.addEventListener("click",event=>{
      if(handledTouchClick&&event.detail>0){handledTouchClick=false;return;}
      handledTouchClick=false;exportDesign();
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
        this.pavingUndo.length=0;this.actorUndo.length=0;this.terrainUndo.length=0;this.decorUndo.length=0;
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

    const pavingPanel=this.doc.createElement("div");pavingPanel.className="lm-toggles";
    pavingPanel.setAttribute("role","group");pavingPanel.setAttribute("aria-label","Road and plaza brushes");
    const pavingChoices:ReadonlyArray<{id:PavingBrush;label:string}>=[
      {id:"road",label:"Road"},{id:"boulevard",label:"Road + sidewalks"},{id:"sidewalk",label:"Sidewalk"},
      {id:"plaza",label:"Plaza"},{id:"erase",label:"Erase paving"},
    ];
    for(const choice of pavingChoices){
      const button=createButton(this.doc,choice.label,{testId:`editor-pave-${choice.id}`});
      button.dataset.pavingBrush=choice.id;button.setAttribute("aria-pressed",String(this.pavingBrush===choice.id));
      button.addEventListener("click",()=>{this.pavingBrush=choice.id;this.actorBrush=null;this.decorBrush=null;this.refreshPavingControls();this.notice(choice.label+" brush: tap or drag on clear dry terrain.");});
      pavingPanel.append(button);
    }
    const width=this.doc.createElement("select");width.dataset.testid="editor-pave-width";width.setAttribute("aria-label","Paving brush width");
    for(const n of [1,3,5]){const opt=this.doc.createElement("option");opt.value=String(n);opt.textContent=n+" tile"+(n===1?"":"s")+" wide";opt.selected=this.pavingWidth===n;width.append(opt);}
    width.addEventListener("change",()=>{this.pavingWidth=Number(width.value);});
    const auto=createButton(this.doc,"Automatic city roads",{testId:"editor-pave-auto"});
    auto.setAttribute("aria-pressed",String(this.scenario.paving?.auto??true));
    auto.addEventListener("click",()=>{
      this.pushPavingUndo(this.scenario.paving);
      this.scenario.paving={auto:!(this.scenario.paving?.auto??true),cells:this.scenario.paving?.cells??[]};
      this.refreshPavingControls();this.notice(this.scenario.paving.auto?"Automatic civic roads may fill unused cells during play.":"Manual layout only: automatic civic roads are off.");
    });
    const undo=createButton(this.doc,"Undo paving",{testId:"editor-pave-undo"});undo.disabled=!this.pavingUndo.length;
    undo.addEventListener("click",()=>{
      if(!this.pavingUndo.length)return;
      const previous=this.pavingUndo.pop();if(previous===undefined)delete this.scenario.paving;else this.scenario.paving=previous;
      this.refreshPavingControls();this.draw();this.notice("Last paving edit undone.");
    });
    const budget=this.doc.createElement("span");budget.dataset.testid="editor-pave-count";
    budget.textContent=(this.scenario.paving?.cells.length??0)+" / "+MAX_AUTHORED_PAVERS+" custom tiles";
    pavingPanel.append(width,auto,undo,budget);
    const pavingHint=this.doc.createElement("p");pavingHint.textContent="Roads and plazas are visual: units and buildings keep normal gameplay rules. Painted styles advance with your age. First custom stroke disables automatic roads unless you turn them on.";
    panel.append(name, size, type, startAge, landscape, generate, saveDesign,saved,loadDesign,deleteDesign,brushes, elevUp, elevDown, resource, placeSite, eraseResource,player, placeStart,eraseStart,undoTerrain,this.renderActorPalette(),this.renderDecorationPalette(),pavingPanel,pavingHint,shareLabel,exportBtn, importInput);
    return panel;
  }

  private pushPavingUndo(previous:ScenarioPaving|undefined):void{
    this.pavingUndo.push(previous);if(this.pavingUndo.length>20)this.pavingUndo.shift();
  }

  private refreshPavingControls():void{
    for(const el of this.root?.querySelectorAll<HTMLButtonElement>("[data-paving-brush]")??[])el.setAttribute("aria-pressed",String(el.dataset.pavingBrush===this.pavingBrush));
    const auto=this.root?.querySelector<HTMLButtonElement>("[data-testid='editor-pave-auto']");if(auto)auto.setAttribute("aria-pressed",String(this.scenario.paving?.auto??true));
    const undo=this.root?.querySelector<HTMLButtonElement>("[data-testid='editor-pave-undo']");if(undo)undo.disabled=!this.pavingUndo.length;
    const place=this.root?.querySelector<HTMLButtonElement>("[data-testid=editor-place-actor]");if(place)place.setAttribute("aria-pressed",String(!!this.actorBrush&&this.actorBrush!=="erase"));
    const erase=this.root?.querySelector<HTMLButtonElement>("[data-testid=editor-erase-actor]");if(erase)erase.setAttribute("aria-pressed",String(this.actorBrush==="erase"));
    const actorUndo=this.root?.querySelector<HTMLButtonElement>("[data-testid=editor-undo-actor]");if(actorUndo)actorUndo.disabled=!this.actorUndo.length;
    const actorCount=this.root?.querySelector<HTMLElement>("[data-testid=editor-actor-count]");if(actorCount)actorCount.textContent=(this.scenario.actors?.length??0)+" / "+MAX_AUTHORED_ACTORS+" authored assets";
    for(const button of this.root?.querySelectorAll<HTMLButtonElement>("[data-decor-brush]")??[])button.setAttribute("aria-pressed",String(button.dataset.decorBrush===this.decorBrush));
    const decorUndo=this.root?.querySelector<HTMLButtonElement>("[data-testid=editor-undo-decor]");if(decorUndo)decorUndo.disabled=!this.decorUndo.length;
    const decorCount=this.root?.querySelector<HTMLElement>("[data-testid=editor-decoration-count]");if(decorCount)decorCount.textContent=(this.scenario.decorations?.length??0)+" / "+MAX_SCENARIO_DECORATIONS+" decorative tiles";
    const count=this.root?.querySelector<HTMLElement>("[data-testid='editor-pave-count']");if(count)count.textContent=(this.scenario.paving?.cells.length??0)+" / "+MAX_AUTHORED_PAVERS+" custom tiles";
  }

  private refreshActorOwners():void {const select=this.root?.querySelector<HTMLSelectElement>("[data-testid=editor-actor-owner]");if(!select)return;select.replaceChildren();for(const start of this.scenario.starts){const option=this.doc.createElement("option");option.value=String(start.playerId);option.textContent="Owner: Player "+(start.playerId+1);select.append(option);}select.value=String(this.actorOwner);if(!select.value){this.actorOwner=this.scenario.starts[0]?.playerId??0;select.value=String(this.actorOwner);}}

  private renderActorPalette():HTMLElement {
    const panel=createPanel(this.doc,this.era);const heading=this.doc.createElement("h2");heading.textContent="Native units, heroes, mercenaries and buildings";
    const hint=this.doc.createElement("p");hint.textContent="Choose a player and a native design, then tap a clear map tile. Starting assets are already built. No files or resource payment needed for authoring.";
    const owner=this.doc.createElement("select");owner.dataset.testid="editor-actor-owner";owner.setAttribute("aria-label","Actor owner");for(const start of this.scenario.starts){const option=this.doc.createElement("option");option.value=String(start.playerId);option.textContent="Owner: Player "+(start.playerId+1);owner.append(option);}owner.value=String(this.actorOwner);if(!owner.value){this.actorOwner=this.scenario.starts[0]?.playerId??0;owner.value=String(this.actorOwner);}owner.addEventListener("change",()=>{this.actorOwner=Number(owner.value);});
    const category=this.doc.createElement("select");category.dataset.testid="editor-actor-category";category.setAttribute("aria-label","Asset palette category");for(const [value,name] of [["units","Units"],["heroes","Heroes"],["mercenaries","Mercenaries"],["buildings","Buildings"]] as const){const option=this.doc.createElement("option");option.value=value;option.textContent=name;category.append(option);}category.value=this.actorCategory;
    const search=this.doc.createElement("input");search.dataset.testid="editor-actor-search";search.setAttribute("aria-label","Search native asset palette");search.placeholder="Search assets…";
    const assets=this.doc.createElement("select");assets.dataset.testid="editor-actor-id";assets.setAttribute("aria-label","Native asset to place");
    const preview=this.doc.createElement("div");preview.className="lm-editor-asset-preview";preview.dataset.testid="editor-asset-preview";
    const updatePreview=()=>{preview.replaceChildren();const def=this.actorCategory==="buildings"?this.registry.buildingsById.get(assets.value):this.registry.unitsById.get(assets.value)??this.registry.mercenariesById.get(assets.value);if(!def){preview.textContent="No matching native assets at this age.";return;}
      const portrait=createPortrait(this.doc,def.id,def.name);const info=this.doc.createElement("div"),name=this.doc.createElement("strong"),detail=this.doc.createElement("span");name.textContent=def.name;detail.textContent="Age "+("unlock_age" in def?def.unlock_age:def.age)+("footprint" in def?" · "+def.footprint+" footprint":" · "+(def.armor_class==="naval_hull"?"Water":def.armor_class==="air_unit"?"Air":"Land")+" unit");info.append(name,detail);preview.append(portrait,info);};assets.addEventListener("change",updatePreview);
    const fill=()=>{const age=this.scenario.startAge??this.data.lobby.start_age.default,query=search.value.trim().toLowerCase();const rows=this.actorCategory==="buildings"?this.registry.buildings:this.actorCategory==="mercenaries"?this.registry.mercenaries:this.registry.units.filter(u=>(u.upgrade_line==="hero_warrior"||u.id.startsWith("hero_"))===(this.actorCategory==="heroes"));const selected=assets.value;assets.replaceChildren();for(const def of rows.filter(d=>("unlock_age" in d?d.unlock_age<=age&&age<d.obsolete_age:d.age<=age)&&(!query||d.name.toLowerCase().includes(query)||d.id.toLowerCase().includes(query))).sort((a,b)=>a.name.localeCompare(b.name))){const option=this.doc.createElement("option");option.value=def.id;option.textContent=def.name+" · Age "+("unlock_age" in def?def.unlock_age:def.age);assets.append(option);}if([...assets.options].some(o=>o.value===selected))assets.value=selected;updatePreview();};fill();
    category.addEventListener("change",()=>{this.actorCategory=category.value as typeof this.actorCategory;this.actorBrush=null;fill();this.refreshPavingControls();});search.addEventListener("input",fill);
    const place=createButton(this.doc,"Place selected asset",{testId:"editor-place-actor"});place.addEventListener("click",()=>{if(!assets.value){this.notice("Choose a native asset in the list.",true);return;}this.actorBrush={kind:this.actorCategory==="buildings"?"building":"unit",id:assets.value};this.pavingBrush=null;this.decorBrush=null;this.refreshPavingControls();this.notice("Tap or drag across clear tiles to place the selected asset.");});
    const erase=createButton(this.doc,"Erase asset",{testId:"editor-erase-actor"});erase.addEventListener("click",()=>{this.actorBrush="erase";this.pavingBrush=null;this.decorBrush=null;this.refreshPavingControls();this.notice("Tap any part of an authored asset to erase it.");});
    const undo=createButton(this.doc,"Undo asset edit",{testId:"editor-undo-actor"});undo.addEventListener("click",()=>{if(!this.actorUndo.length)return;const previous=this.actorUndo.pop();if(previous===undefined)delete this.scenario.actors;else this.scenario.actors=previous;this.refreshPavingControls();this.draw();this.notice("Last asset edit undone.");});undo.disabled=!this.actorUndo.length;
    const count=this.doc.createElement("span");count.dataset.testid="editor-actor-count";count.textContent=(this.scenario.actors?.length??0)+" / "+MAX_AUTHORED_ACTORS+" authored assets";
    panel.append(heading,hint,owner,category,search,assets,preview,place,erase,undo,count);return panel;
  }

  private renderDecorationPalette():HTMLElement {
    const panel=createPanel(this.doc,this.era),heading=this.doc.createElement("h2");heading.textContent="Place landscape decorations";const note=this.doc.createElement("p");note.textContent="Native decorative stones, ferns and grass. They do not block units or add harvestable resources.";const buttons=this.doc.createElement("div");buttons.className="lm-toggles";
    for(const [kind,label] of [["rock","Decorative stone"],["fern","Fern clump"],["grass","Ornamental grass"],["erase","Erase decoration"]] as const){const button=createButton(this.doc,label,{testId:"editor-decor-"+kind});button.dataset.decorBrush=kind;button.setAttribute("aria-pressed",String(this.decorBrush===kind));button.addEventListener("click",()=>{this.decorBrush=kind;this.actorBrush=null;this.pavingBrush=null;this.refreshPavingControls();this.notice(label+": tap clear ground.");});buttons.append(button);}
    const undo=createButton(this.doc,"Undo decoration edit",{testId:"editor-undo-decor"});undo.disabled=!this.decorUndo.length;undo.addEventListener("click",()=>{if(!this.decorUndo.length)return;const value=this.decorUndo.pop();if(value===undefined)delete this.scenario.decorations;else this.scenario.decorations=value;this.refreshPavingControls();this.draw();this.notice("Last decoration edit undone.");});
    const count=this.doc.createElement("span");count.dataset.testid="editor-decoration-count";count.textContent=(this.scenario.decorations?.length??0)+" / "+MAX_SCENARIO_DECORATIONS+" decorative tiles";panel.append(heading,note,buttons,undo,count);return panel;
  }

  private pavingAllowed(): (x:number,y:number)=>boolean {
    const w=this.scenario.width,blocked=new Set<number>();
    for(const site of this.scenario.sites)blocked.add(site.tileY*w+site.tileX);
    const fp=parseFootprint(this.registry.buildingsById.get("home_base")?.footprint??"4x4");
    for(const start of this.scenario.starts)for(let y=0;y<fp.h;y++)for(let x=0;x<fp.w;x++)blocked.add((start.tileY+y)*w+start.tileX+x);
    for(const actor of this.scenario.actors??[]){if(actor.kind!=="building")continue;const fp=actorFootprint(this.registry,actor);for(let y=0;y<fp.h;y++)for(let x=0;x<fp.w;x++)blocked.add((actor.tileY+y)*w+actor.tileX+x);}
    return (x,y)=>{const i=y*w+x,t=this.scenario.tiles[i];return (t===Terrain.Grass||t===Terrain.Riverbank)&&(this.scenario.elevation[i]??3)<3&&!blocked.has(i);};
  }

  private renderCanvas(): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const canvas = this.doc.createElement("canvas");
    canvas.dataset.testid = "editor-canvas";canvas.setAttribute("aria-label","Scenario map; tap or drag to paint selected items");
    const scale=512*this.mapZoom/Math.max(this.scenario.width,this.scenario.height);
    canvas.width=Math.max(1,Math.round(this.scenario.width*scale));
    canvas.height=Math.max(1,Math.round(this.scenario.height*scale));
    if(this.mapZoom===1){
      // Fit the complete logical map into the visible workspace at default
      // zoom. A clipped canvas makes bottom/edge taps select another control.
      canvas.classList.add("lm-editor-fit");
      canvas.style.width="auto";canvas.style.height="auto";
      canvas.style.maxWidth="100%";
    }else{
      canvas.style.width=canvas.width+"px";canvas.style.maxWidth=canvas.width+"px";
    }
    panel.style.overflow="auto";
    canvas.style.imageRendering = "pixelated";
    canvas.style.touchAction = "none";
    const paintAt = (event: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor(((event.clientX - rect.left) / rect.width) * this.scenario.width);
      const y = Math.floor(((event.clientY - rect.top) / rect.height) * this.scenario.height);
      if(x<0||y<0||x>=this.scenario.width||y>=this.scenario.height)return;
      if(this.decorBrush){
        const key=y*this.scenario.width+x;if(this.paintedTiles.has(key))return;this.paintedTiles.add(key);const previous=this.scenario.decorations??[],rest=previous.filter(d=>d.tileX!==x||d.tileY!==y);
        if(this.decorBrush==="erase"){if(rest.length===previous.length)return;this.scenario.decorations=rest;}
        else{if(!this.pavingAllowed()(x,y)||this.scenario.paving?.cells.some(c=>c.tileX===x&&c.tileY===y)){this.notice("Choose clear ground away from a road or building.",true);return;}if(rest.length>=MAX_SCENARIO_DECORATIONS){this.notice("Decoration limit reached.",true);return;}this.scenario.decorations=[...rest,{kind:this.decorBrush,tileX:x,tileY:y}].sort((a,b)=>a.tileY-b.tileY||a.tileX-b.tileX);}
        this.decorStrokeChanged=true;this.refreshPavingControls();this.draw();this.notice("Decorations updated.");return;
      }
      if(this.actorBrush){
        const key=y*this.scenario.width+x;if(this.paintedTiles.has(key))return;this.paintedTiles.add(key);
        const previous=this.scenario.actors??[];
        if(this.actorBrush==="erase"){const next=previous.filter(a=>!actorContains(this.registry,a,x,y));if(next.length===previous.length)return;this.scenario.actors=next;}
        else{const actor={...this.actorBrush,playerId:this.actorOwner,tileX:x,tileY:y};const reason=previous.length>=MAX_AUTHORED_ACTORS?"Scenario actor limit reached.":checkScenarioActor(this.registry,this.scenario,actor);if(reason){this.notice(reason,true);return;}this.scenario.actors=[...previous,actor];}
        this.actorStrokeChanged=true;this.refreshPavingControls();this.draw();this.notice("Starting assets updated.");return;
      }
      if(this.pavingBrush){
        const point={x,y};const track=this.pavingLast?connectedPavingLine(this.pavingLast,point):[point];this.pavingLast=point;
        const result=paintScenarioPaving(this.scenario.paving,this.scenario.width,this.scenario.height,track,this.pavingBrush,this.pavingWidth,this.pavingAllowed());
        if(result.changed&&result.paving){this.scenario.paving=result.paving;this.pavingStrokeChanged=true;this.refreshPavingControls();this.draw();}
        if(result.atLimit)this.notice("Custom paving limit reached. Erase tiles to make room.",true);
        else if(result.blocked)this.notice("Some tiles were blocked by water, forest, elevation, resources or a Home Base.");
        else if(result.changed)this.notice("Paving layout updated.");
        return;
      }
      const tile=y*this.scenario.width+x;
      if(this.paintedTiles.has(tile))return;
      this.paintedTiles.add(tile);
      this.terrainBefore.set(tile,[this.scenario.tiles[tile]!,this.scenario.elevation[tile]!]);
      this.applyBrush(x, y);
      this.draw();
    };
    canvas.addEventListener("pointerdown", (event) => {
      if(this.paintingPointer!==null||event.button!==0)return;
      this.paintingPointer=event.pointerId;
      this.paintedTiles.clear();
      this.pavingLast=undefined;this.pavingBefore=this.scenario.paving;this.pavingStrokeChanged=false;
      this.decorBefore=this.scenario.decorations;this.decorStrokeChanged=false;this.actorBefore=this.scenario.actors;this.actorStrokeChanged=false;this.terrainBefore.clear();this.priorSites=this.scenario.sites;this.priorStarts=this.scenario.starts;
      try{canvas.setPointerCapture(event.pointerId);}catch{/* synthetic test input */}
      paintAt(event);
    });
    canvas.addEventListener("pointermove", (event) => {
      // One tap moves one start; do not generate starts while dragging.
      if (this.paintingPointer===event.pointerId && (this.pavingBrush!==null||this.actorBrush!==null||this.decorBrush!==null||this.brush!==200))paintAt(event);
    });
    const finish=(event:PointerEvent):void=>{
      if(this.paintingPointer!==event.pointerId)return;
      this.paintingPointer=null;
      this.paintedTiles.clear();
      if(this.pavingStrokeChanged)this.pushPavingUndo(this.pavingBefore);
      if(this.decorStrokeChanged){this.decorUndo.push(this.decorBefore);if(this.decorUndo.length>20)this.decorUndo.shift();}
      else if(this.actorStrokeChanged){this.actorUndo.push(this.actorBefore);if(this.actorUndo.length>20)this.actorUndo.shift();}
      else if(this.terrainBefore.size&&this.priorSites&&this.priorStarts){this.terrainUndo.push({tiles:new Map(this.terrainBefore),sites:this.priorSites,starts:this.priorStarts});if(this.terrainUndo.length>20)this.terrainUndo.shift();const undo=this.root?.querySelector<HTMLButtonElement>("[data-testid=editor-undo-terrain]");if(undo)undo.disabled=false;}
      this.pavingStrokeChanged=false;this.pavingLast=undefined;this.refreshPavingControls();
      if(canvas.hasPointerCapture?.(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener("pointerup",finish);
    canvas.addEventListener("pointercancel",finish);
    canvas.addEventListener("lostpointercapture",finish);
    const zoomLabel=this.doc.createElement("label");zoomLabel.textContent="Editor zoom ";const zoom=this.doc.createElement("select");zoom.dataset.testid="editor-zoom";zoom.setAttribute("aria-label","Map editor zoom");for(const value of [1,2,3]){const option=this.doc.createElement("option");option.value=String(value);option.textContent=value+"×";zoom.append(option);}zoom.value=String(this.mapZoom);zoom.addEventListener("change",()=>{this.mapZoom=Number(zoom.value);this.remount();});zoomLabel.append(zoom);panel.append(zoomLabel,canvas);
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
    if(this.brush===-3){this.scenario.sites=this.scenario.sites.filter(site=>site.tileX!==x||site.tileY!==y);return;}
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
      this.refreshActorOwners();this.notice("Player "+(playerId+1)+" start placed.");
      return;
    }
    if (this.brush >= 100) {
      const kindOverride=this.brush===150?"aquifer":this.brush===151?"deer":this.brush===152?"sheep":undefined;
      const res=kindOverride?this.data.resources.find(r=>r.id===(kindOverride==="aquifer"?"water":"food")):this.data.resources[this.brush-100];if(!res)return;
      const terrain=this.scenario.tiles[y*this.scenario.width+x],fp=parseFootprint(this.registry.buildingsById.get("home_base")?.footprint??"4x4");
      if(this.scenario.starts.some(h=>x>=h.tileX&&x<h.tileX+fp.w&&y>=h.tileY&&y<h.tileY+fp.h)||this.scenario.actors?.some(a=>actorContains(this.registry,a,x,y))){this.notice("Keep starting bases and authored assets clear of resource sites.",true);return;}
      if(terrain===Terrain.Water||terrain===Terrain.Ford||(terrain===Terrain.Forest&&res.id!=="wood")){this.notice("This resource needs clear dry terrain.",true);return;}
      const def = this.registry.resources.types.find((entry) => entry.id === res.id);
      this.scenario.sites = this.scenario.sites.filter((site) => !(site.tileX === x && site.tileY === y));
      this.scenario.sites.push({
        resourceId: res.id,
        tileX: x,
        tileY: y,
        remaining: def?.site_capacity ?? 0,
        kind: kindOverride??(res.id === "food" ? "forage" : res.id === "water" ? "spring" : res.id),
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
    const theme=resolveTerrainTheme(this.scenario.terrainTheme??"auto_age",this.scenario.startAge??this.data.lobby.start_age.default);
    const palette:Record<string,readonly string[]>={classical:["#b0a36e","#357aab","#72abc4","#526846","#d1a878"],medieval:["#718752","#2e6e9a","#6097a9","#304c34","#ab8c58"],wartime:["#8d8a76","#405f71","#6f91a0","#4b5445","#9b8a76"],modern:["#7f9565","#3a8ab1","#71b2c2","#3d6745","#bbaa82"],lunar:["#aba9ab","#46556e","#78859c","#727c76","#c0bec0"],mars:["#b67852","#4f6172","#8494a2","#755c3f","#d0a079"],singularity:["#779795","#2e6481","#659eae","#355a52","#a6b0a4"]};
    const art=palette[theme];
    for (let y = 0; y < this.scenario.height; y++) {
      for (let x = 0; x < this.scenario.width; x++) {
        const terrain = this.scenario.tiles[y * this.scenario.width + x] ?? Terrain.Grass;
        const brush = TERRAIN_BRUSHES.find((entry) => entry.id === terrain);
        ctx.fillStyle = art?.[terrain]??brush?.color??"#6f8f4e";
        ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
      }
    }
    const paintAllowed=this.pavingAllowed();
    for(const cell of this.scenario.paving?.cells??[]){
      ctx.fillStyle=cell.kind==="road"?"#9c8b72":cell.kind==="sidewalk"?"#d7c7a6":"#c4a172";
      if(paintAllowed(cell.tileX,cell.tileY))ctx.fillRect(cell.tileX*sx,cell.tileY*sy,Math.ceil(sx),Math.ceil(sy));
      else{ctx.strokeStyle="#d5725b";ctx.lineWidth=1;ctx.strokeRect(cell.tileX*sx+.5,cell.tileY*sy+.5,Math.max(1,sx-1),Math.max(1,sy-1));}
    }
    const resourceColors:Record<string,string>={food:"#f0bb68",water:"#5ac5e2",wood:"#365828",stone:"#c8d0d5",gold:"#f6df54",copper:"#cb8351"};
    for (const site of this.scenario.sites) {
      ctx.fillStyle=resourceColors[site.resourceId]??"#f0d78c";ctx.fillRect(site.tileX*sx,site.tileY*sy,Math.max(2,sx),Math.max(2,sy));
      if(this.mapZoom>=2){ctx.strokeStyle="#332c22";ctx.lineWidth=.8;ctx.strokeRect(site.tileX*sx+.4,site.tileY*sy+.4,Math.max(1,sx-.8),Math.max(1,sy-.8));}
    }
    for(const decor of this.scenario.decorations??[]){ctx.fillStyle=decor.kind==="rock"?"#a3a6a8":decor.kind==="fern"?"#204f28":"#b0c477";ctx.beginPath();ctx.arc((decor.tileX+.5)*sx,(decor.tileY+.5)*sy,Math.max(1.5,sx*.4),0,Math.PI*2);ctx.fill();}
    for(const actor of this.scenario.actors??[]){const fp=actorFootprint(this.registry,actor);ctx.fillStyle=["#598bff","#ed5f56","#e4be4d","#5dba5b","#b58de8","#e38d45","#4bc5cc","#f092b3"][actor.playerId]??"#eee";if(actor.kind==="building"){ctx.fillRect(actor.tileX*sx,actor.tileY*sy,Math.max(3,fp.w*sx),Math.max(3,fp.h*sy));ctx.strokeStyle="#eee";ctx.lineWidth=1;ctx.strokeRect(actor.tileX*sx,actor.tileY*sy,Math.max(3,fp.w*sx),Math.max(3,fp.h*sy));}else{ctx.beginPath();const cx=(actor.tileX+.5)*sx,cy=(actor.tileY+.5)*sy,r=Math.max(2,sx*.42);if(actor.id.startsWith("hero_")){ctx.moveTo(cx,cy-r);ctx.lineTo(cx+r,cy);ctx.lineTo(cx,cy+r);ctx.lineTo(cx-r,cy);ctx.closePath();}else ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#eee";ctx.lineWidth=.75;ctx.stroke();}}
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
