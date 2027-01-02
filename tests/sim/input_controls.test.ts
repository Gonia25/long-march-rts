import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCALE } from "../../src/sim/math/fixed";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { loadControlsConfig } from "../../src/input/controlsConfig";
import { villageReport } from "../../src/ui/village";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { createDawnRuntime,stepDawnRuntime } from "../../src/sim/simWorker";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { enqueueTrain } from "../../src/sim/systems/production";
import { playerReport } from "../../src/sim/world/playerLedger";
import { enqueueCommand,setPlayerStock,getPlayerStock } from "../../src/sim/worldState";
import { refundableTails } from "../../src/input/productionBatch";
import { homeOrderSelection,residentReleaseMessage,ReleasedResidentArrivals,homeFeedbackLane } from "../../src/input/homeOrders";
import { InputController } from "../../src/input/InputController";
import { CameraStub, OrthoPickStub, PlacementStub } from "../../src/input/stubs";
import { IsometricCameraController } from "../../src/render/IsometricCameraController";
import type { PlayerCommand, InputBuildingView, InputEntityView, InputWorldView, KeySample, PointerSample } from "../../src/input/types";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadBundleFromDisk(): DataBundleInput {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return bundle as unknown as DataBundleInput;
}

function pointer(
  partial: Partial<PointerSample> & Pick<PointerSample, "x" | "y" | "timeMs">,
): PointerSample {
  return {
    pointerId: 1,
    pointerType: "touch",
    button: 0,
    buttons: 1,
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...partial,
  };
}

interface Harness {
  registry: DataRegistry;
  camera: CameraStub;
  controller: InputController;
  world: InputWorldView;
  pick: OrthoPickStub;
  tap: (x: number, y: number, timeMs: number) => void;
  drag: (points: Array<{ x: number; y: number }>, t0: number, pointerType?:PointerSample["pointerType"]) => void;
}

function makeHarness(world: InputWorldView, onOrders?:(orders:PlayerCommand[])=>void): Harness {
  const registry = DataRegistry.fromBundle(loadBundleFromDisk());
  const config = loadControlsConfig(registry);
  const tiny = registry.maps.sizes.find((s) => s.id === "tiny") ?? registry.maps.sizes[0];
  if (tiny === undefined) throw new Error("maps.json missing sizes");
  world.mapWidth = tiny.width_tiles;
  world.mapHeight = tiny.height_tiles;

  const pick = new OrthoPickStub({
    viewportWidth: 1024,
    viewportHeight: 768,
    pixelsPerTile: 16,
    lookAt: { x: 20, y: 20 },
  });
  pick.setWorld(world);
  const camera = new CameraStub(pick, config.zoomDefaultTiles, config.zoomMinTiles, config.zoomMaxTiles);
  const controller = new InputController({
    registry,
    playerId: 0,
    getWorld: () => world,
    pick,
    camera,
    placement: new PlacementStub(registry),
    ...(onOrders?{onOrders}:{}),
  });

  const tap = (x: number, y: number, timeMs: number): void => {
    const screen = pick.project(x, y);
    controller.pointerDown(pointer({ x: screen.x, y: screen.y, timeMs }));
    controller.pointerUp(pointer({ x: screen.x, y: screen.y, timeMs: timeMs + 10, buttons: 0 }));
  };

  const drag = (points: Array<{ x: number; y: number }>, t0: number, pointerType:PointerSample["pointerType"]="touch"): void => {
    const first = points[0];
    if (first === undefined) return;
    const s0 = pick.project(first.x, first.y);
    controller.pointerDown(pointer({ x: s0.x, y: s0.y, timeMs: t0,pointerType }));
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (p === undefined) continue;
      const s = pick.project(p.x, p.y);
      controller.pointerMove(pointer({ x: s.x, y: s.y, timeMs: t0 + i * 8,pointerType }));
    }
    const last = points[points.length - 1];
    if (last === undefined) return;
    const s1 = pick.project(last.x, last.y);
    controller.pointerUp(pointer({ x: s1.x, y: s1.y, timeMs: t0 + points.length * 8, buttons: 0,pointerType }));
  };

  return { registry, camera, controller, world, pick, tap, drag };
}

function unit(
  slot: number,
  typeId: string,
  x: number,
  y: number,
  owner = 0,
  idle = true,
): InputEntityView {
  return { slot, owner, typeId, x, y, hp: 10, hpMax: 10, idle, alive: true };
}

function building(
  slot: number,
  typeId: string,
  tileX: number,
  tileY: number,
  owner = 0,
  hp = 100,
  hpMax = 100,
): InputBuildingView {
  return { slot, owner, typeId, tileX, tileY, hp, hpMax, alive: true };
}

function baseWorld(entities: InputEntityView[], buildings: InputBuildingView[] = []): InputWorldView {
  return {
    tick: 4,
    playerId: 0,
    mapWidth: 0,
    mapHeight: 0,
    age: 2,
    pop: 6,
    popCap: 25,
    stocks: { food: 0, water: 0, wood: 0, stone: 0, gold: 0, copper: 0 },
    incomePerMin: {},
    powerGenerated: 0,
    powerUsed: 0,
    entities,
    buildings,
    resources: [
      {
        slot: 0,
        resourceId: "gold",
        tileX: 24,
        tileY: 18,
        remaining: DataRegistry.fromBundle(loadBundleFromDisk()).resources.types.find((t) => t.id === "gold")
          ?.site_capacity ?? 0,
        alive: true,
      },
    ],
    lastAlert: { x: 40, y: 12 },
  };
}

describe("controls.json bindings", () => {
  it("loads filter names, double-tap interval, long-press, zoom, and idle flags from data", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const cfg = loadControlsConfig(registry);
    expect(cfg.filterToggles).toEqual(["All", "Military", "Civilians"]);
    expect(cfg.filterDefault).toBe("All");
    expect(cfg.doubleTapIntervalMs).toBe(
      (registry.controls.touch_controls as { double_tap_unit: { max_interval_ms: number } }).double_tap_unit
        .max_interval_ms,
    );
    expect(cfg.controlGroupLongPressMs).toBe(
      (registry.controls.touch_controls as { control_groups: { long_press_ms: number } }).control_groups.long_press_ms,
    );
    expect(cfg.zoomMinTiles).toBe((registry.controls.camera as { zoom_min_tiles: number }).zoom_min_tiles);
    expect(cfg.zoomMaxTiles).toBe((registry.controls.camera as { zoom_max_tiles: number }).zoom_max_tiles);
    expect(cfg.autoGatherWhenIdle).toBe(false);
    expect(cfg.abilityDrag).toBe(false);
    expect(cfg.dragToBuildWalls).toBe(true);
    expect(cfg.controlGroupSlots).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("filter bar double-tap and drag-select", () => {
  it("double-tap selects all of that type on screen under All, and all military on screen under Military", () => {
    const world = baseWorld([
      unit(0, "clubman", 18, 18),
      unit(1, "clubman", 19, 18),
      unit(2, "rock_slinger", 20, 19),
      unit(3, "civilian", 21, 18),
      unit(4, "clubman", 80, 80),
    ]);
    const h = makeHarness(world);
    const interval = h.controller.config.doubleTapIntervalMs;

    h.tap(18, 18, 1000);
    h.tap(18, 18, 1000 + interval - 1);
    expect(h.controller.getState().selectedUnits.slice().sort((a, b) => a - b)).toEqual([0, 1]);

    h.controller.setFilter("Military");
    h.tap(20, 19, 2000);
    h.tap(20, 19, 2000 + interval - 1);
    expect(h.controller.getState().selectedUnits.slice().sort((a, b) => a - b)).toEqual([0, 1, 2]);
  });

  it("rectangle and lasso drag-select respect the Civilians filter", () => {
    const world = baseWorld([
      unit(0, "civilian", 16, 16),
      unit(1, "civilian", 17, 17),
      unit(2, "clubman", 16.5, 16.5),
    ]);
    const h = makeHarness(world);
    h.controller.setFilter("Civilians");
    h.drag(
      [
        { x: 15, y: 15 },
        { x: 18.5, y: 18.5 },
      ],
      10,"mouse",
    );
    expect(h.controller.getState().selectedUnits.slice().sort((a, b) => a - b)).toEqual([0, 1]);

    h.controller.hudAction({ type: "toggleLasso" });
    h.drag(
      [
        { x: 15, y: 15 },
        { x: 18, y: 15 },
        { x: 18, y: 18 },
        { x: 15, y: 18 },
        { x: 15, y: 15 },
      ],
      80,
    );
    expect(h.controller.getState().selectedUnits.slice().sort((a, b) => a - b)).toEqual([0, 1]);
  });
});

describe("control groups long-press vs tap vs double-tap", () => {
  it("saves on long-press, selects on tap, and jumps camera on double-tap", () => {
    const world = baseWorld([unit(0, "clubman", 18, 18), unit(1, "clubman", 22, 21)]);
    const h = makeHarness(world);
    const longPress = h.controller.config.controlGroupLongPressMs;
    const interval = h.controller.config.doubleTapIntervalMs;

    h.tap(18, 18, 70);
    expect(h.controller.getState().selectedUnits).toEqual([0]);

    h.controller.hudAction({ type: "groupDown", slot: 1, timeMs: 100 });
    h.controller.advanceTime(100 + longPress);
    h.controller.hudAction({ type: "groupUp", slot: 1, timeMs: 100 + longPress + 5 });
    expect(h.controller.getState().controlGroups[0]).toEqual([0]);

    h.tap(22, 21, 700);
    expect(h.controller.getState().selectedUnits).toEqual([1]);

    h.controller.hudAction({ type: "groupDown", slot: 1, timeMs: 800 });
    h.controller.hudAction({ type: "groupUp", slot: 1, timeMs: 800 + Math.floor(longPress / 3) });
    expect(h.controller.getState().selectedUnits).toEqual([0]);

    const jumpsBefore = h.controller.drainCameraIntents().filter((c) => c.type === "jump").length;
    const secondDown = 800 + Math.floor(longPress / 3) + 20;
    h.controller.hudAction({ type: "groupDown", slot: 1, timeMs: secondDown });
    h.controller.hudAction({
      type: "groupUp",
      slot: 1,
      timeMs: secondDown + Math.floor(interval / 4),
    });
    const jumps = h.controller.drainCameraIntents().filter((c) => c.type === "jump");
    expect(jumpsBefore).toBe(0);
    expect(jumps.length).toBeGreaterThan(0);
    expect(jumps[0]).toMatchObject({ type: "jump", x: 18, y: 18 });
  });
});

describe("wall drag, multi-build, and idle multi-select", () => {
  it("tap-and-drag wall placement emits a build command per traced segment on release", () => {
    const world = baseWorld([unit(0, "civilian", 18, 18)]);
    const h = makeHarness(world);
    h.tap(18, 18, 10);
    h.controller.hudAction({ type: "beginPlace", buildingId: "stone_wall" });
    h.drag(
      [
        { x: 20, y: 20 },
        { x: 23, y: 20 },
      ],
      40,
    );
    const commands = h.controller.drainCommands();
    const builds = commands.filter((c) => c.type === "build");
    expect(builds.length).toBeGreaterThanOrEqual(4);
    expect(builds.every((c) => c.type === "build" && c.buildingId === "stone_wall")).toBe(true);
    expect(builds.map((c) => (c.type === "build" ? c.x : 0))).toEqual(
      builds.map((_, i) => Math.round((20 + i) * SCALE)),
    );
  });

  it("multi-build queues spots until checkmark confirm or X cancel", () => {
    const world = baseWorld([unit(0, "civilian", 18, 18)]);
    const h = makeHarness(world);
    h.tap(18, 18, 10);
    h.controller.hudAction({ type: "toggleMultiBuild" });
    h.controller.hudAction({ type: "beginPlace", buildingId: "war_camp" });
    h.tap(22, 22, 30);
    h.tap(26, 22, 50);
    expect(h.controller.getState().queuedFoundations).toHaveLength(2);
    expect(h.controller.drainCommands()).toHaveLength(0);

    h.controller.hudAction({ type: "cancelMultiBuild" });
    expect(h.controller.getState().queuedFoundations).toHaveLength(0);
    expect(h.controller.getState().multiBuild).toBe(false);
    expect(h.controller.drainCommands()).toHaveLength(0);

    h.controller.hudAction({ type: "toggleMultiBuild" });
    h.controller.hudAction({ type: "beginPlace", buildingId: "war_camp" });
    h.tap(22, 22, 80);
    h.tap(26, 24, 100);
    h.controller.hudAction({ type: "confirmMultiBuild" });
    const builds = h.controller.drainCommands().filter((c) => c.type === "build");
    expect(builds).toHaveLength(2);
    expect(builds[0]).toMatchObject({ type: "build", buildingId: "war_camp" });
  });

  it("multi-select idle civilians selects every idle civilian on the map and shows cancel", () => {
    const world = baseWorld([
      unit(0, "civilian", 18, 18, 0, true),
      unit(1, "civilian", 70, 70, 0, true),
      unit(2, "civilian", 19, 19, 0, false),
      unit(3, "clubman", 20, 20, 0, true),
    ]);
    const h = makeHarness(world);
    h.controller.hudAction({ type: "idleCiv" });
    expect(h.controller.getState().selectedUnits).toHaveLength(1);
    expect(h.controller.getState().showCancelDeselect).toBe(false);

    h.controller.hudAction({ type: "toggleMultiSelectIdle" });
    h.controller.hudAction({ type: "idleCiv" });
    expect(h.controller.getState().selectedUnits.slice().sort((a, b) => a - b)).toEqual([0, 1]);
    expect(h.controller.getState().showCancelDeselect).toBe(true);

    h.controller.hudAction({ type: "cancelDeselect" });
    expect(h.controller.getState().selectedUnits).toEqual([]);
    expect(h.controller.getState().showCancelDeselect).toBe(false);
    expect(h.controller.drainCommands()).toEqual([]);
  });
});

describe("village overview",()=>{
  it("finds a surviving worker after the Hearth falls and preserves their orders",()=>{
    const busy=unit(4,"civilian",20,22,0,false);
    const free=unit(5,"civilian",32,30);
    const enemy=unit(3,"civilian",23,21,1);
    const army=unit(2,"clubman",10,8);
    const h=makeHarness(baseWorld([army,enemy,busy,free]));
    h.controller.hudAction({type:"home"});
    expect(h.controller.getState().selectedUnits).toEqual([5]);
    expect(h.camera.getLookAt()).toEqual({x:32,y:30});
    free.alive=false;
    h.controller.hudAction({type:"home"});
    expect(h.controller.getState().selectedUnits).toEqual([4]);
    h.controller.hudAction({type:"focusUnit",slot:enemy.slot});
    expect(h.controller.getState().selectedUnits).toEqual([4]);
    busy.alive=false;
    h.controller.hudAction({type:"home"});
    expect(h.controller.getState().selectedUnits).toEqual([2]);
    expect(h.controller.drainCommands()).toEqual([]);
  });

  it("separates carried goods from delivered income and counts only local survivors",()=>{
    const returning={...unit(0,"civilian",21,24,0,false),carryAmount:9,carryResource:2,orderType:12};
    const builder={...unit(5,"civilian",20,20,0,false),orderType:11};
    const h=makeHarness(baseWorld([returning,builder,unit(8,"civilian",19,21),unit(3,"hero_a1",17,18),
      {...returning,owner:1,slot:2},{...returning,alive:false,slot:6}]));
    h.world.report={jobs:{0:2},workshops:{0:{ready:true,occupants:2,queue:[
      {kind:"unit",id:"hero_a1",left:3,seconds:10},
    ]}},learned:[]};
    const view=villageReport(h.registry,h.world);
    expect(view.teams.get("wood")).toEqual([0]);
    expect(view.cargo.wood).toBe(9);
    expect(view.count("workers")).toBe(3);
    expect(view.count("builders")).toBe(1);
    expect(view.count("army")).toBe(1);
    expect(view.count("idle")).toBe(1);
    expect(view.residents).toBe(2);
    expect(view.reserved).toBe(3);
    expect(view.tip).toContain("Hearth");
    expect(h.world.stocks.wood).toBe(0);
  });
});

describe("context tap commands", () => {
  it("keeps pinch zoom level until a deliberate twist, and lets Home cancel an in-progress turn",()=>{
    const h=makeHarness(baseWorld([]));
    const finger=(x:number,y:number,timeMs:number,pointerId=2)=>pointer({x,y,timeMs,pointerId});
    h.controller.pointerDown(finger(200,280,0,1));
    h.controller.pointerDown(finger(400,280,1));
    const zoom=h.camera.getZoomTiles();
    h.controller.pointerMove(finger(450,296,20));
    expect(h.camera.northRadians).toBe(0);
    expect(h.camera.getZoomTiles()).toBeLessThan(zoom);
    h.controller.pointerMove(finger(360,410,40));
    h.controller.pointerMove(finger(320,480,60));
    expect(h.camera.northRadians).toBeGreaterThan(.1);
    h.controller.pointerUp(finger(320,480,70));
    h.controller.pointerUp(finger(200,280,80,1));
    const key=(name:string)=>({key:name,code:name,repeat:false,timeMs:110,altKey:false,metaKey:false,ctrlKey:false,shiftKey:false});
    h.controller.keyDown(key("Home"));
    h.controller.keyDown(key("e"));
    h.controller.advanceTime(160,50);
    expect(h.camera.northRadians).toBeGreaterThan(0);
    h.controller.keyDown(key("Home"));
    h.controller.advanceTime(210,50);
    expect(h.camera.northRadians).toBe(0);
    expect(h.controller.drainCommands()).toHaveLength(0);
  });
  it("inspects visible rivals without issuing orders and forgets them outside sight",()=>{
    const rival=unit(4,"rock_slinger",29,18,1);
    const hut=building(3,"dwelling",31,18,1);
    const world=baseWorld([unit(0,"civilian",18,18),rival],[hut]);
    const h=makeHarness(world);
    h.tap(29,18,10);
    expect(h.controller.getState().observed).toMatchObject({kind:"unit",slot:4,owner:1});
    expect(h.controller.getState().selectedUnits).toHaveLength(0);
    expect(h.controller.drainCommands()).toHaveLength(0);
    world.entities=world.entities.filter(e=>e.owner===0);
    world.tick++;
    expect(h.controller.getState().observed).toBeNull();
    h.tap(31.3,18.3,500);
    expect(h.controller.getState().observed).toMatchObject({kind:"building",slot:3});
    expect(h.controller.getState().selectedBuildings).toHaveLength(0);
    h.tap(18,18,1000);
    expect(h.controller.getState().observed).toBeNull();
    h.tap(31.3,18.3,1250);
    expect(h.controller.drainCommands()[0]).toMatchObject({type:"attack",targetKind:"building",targetId:3});
  });
  it("inspects nonhostile targets while retaining the selected force and produces only hostile attack orders",()=>{
    const ally=unit(4,"rock_slinger",29,18,1);
    const neutral=building(3,"dwelling",31,18,2);
    const world=baseWorld([unit(0,"clubman",18,18),ally],[neutral]);
    world.playerRelations=["Ally","Ally","Neutral"];
    const h=makeHarness(world);
    h.tap(18,18,10);h.tap(29,18,100);
    expect(h.controller.getState().observed).toMatchObject({kind:"unit",slot:4,owner:1});
    expect(h.controller.getState().selectedUnits).toEqual([0]);
    expect(h.controller.drainCommands()).toEqual([]);
    const click=pointer({...h.pick.project(31.3,18.3),pointerType:"mouse",timeMs:200,button:2});
    h.controller.pointerDown(click);h.controller.pointerUp({...click,buttons:0,timeMs:210});
    expect(h.controller.getState().observed).toMatchObject({kind:"building",slot:3,owner:2});
    expect(h.controller.getState().selectedUnits).toEqual([0]);
    expect(h.controller.drainCommands()).toEqual([]);
    // A real worker update, not lobby colour/team, changes eligibility.
    world.playerRelations=["Ally","Ally","Enemy"];world.tick++;
    h.tap(31.3,18.3,500);
    expect(h.controller.getState().observed).toBeNull();
    expect(h.controller.drainCommands()).toMatchObject([{type:"attack",targetKind:"building",targetId:3,entityIds:[0]}]);
  });
  it("accepts right-click delivery at a supply outpost",()=>{
    const worker={...unit(0,"civilian",18,18),carryAmount:4,carryResource:0};
    const world=baseWorld([worker],[building(1,"supply_outpost",12,12)]);
    world.report={workshops:{},learned:[]};
    const h=makeHarness(world);
    h.tap(18,18,0);
    const event=pointer({...h.pick.project(12.2,12.2),pointerType:"mouse",timeMs:60,button:2});
    h.controller.pointerDown(event);
    h.controller.pointerUp({...event,timeMs:80,buttons:0});
    expect(h.controller.drainCommands()).toMatchObject([{type:"deliver",buildingSlot:1,entityIds:[0]}]);
  });

  it("can request an early load without permanently settling the worker",()=>{
    const worker={...unit(0,"civilian",18,18),carryAmount:4,carryResource:0};
    const w=baseWorld([worker],[building(1,"home_base",12,12),building(2,"timber_yard",20,18)]);
    w.report={workshops:{},learned:[]};
    const h=makeHarness(w);
    h.tap(18,18,0);
    worker.carryResource=h.registry.resources.types.findIndex(r=>r.id==="food");
    h.controller.hudAction({type:"deliver"});
    expect(h.controller.drainCommands()[0]).toMatchObject({type:"deliver",buildingSlot:1,entityIds:[0]});
    worker.carryResource=h.registry.resources.types.findIndex(r=>r.id==="wood");
    h.controller.hudAction({type:"deliver"});
    expect(h.controller.drainCommands()[0]).toMatchObject({type:"deliver",buildingSlot:2,entityIds:[0]});
    worker.carryAmount=0;
    const point=h.pick.project(12.2,12.2);
    const event=pointer({...point,pointerType:"mouse",timeMs:60,button:2});
    h.controller.pointerDown(event);
    h.controller.pointerUp({...event,timeMs:80,buttons:0});
    expect(h.controller.drainCommands().some(c=>c.type==="populate")).toBe(false);
  });
  it("issues move, attack, gather, repair, and populate from context taps", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const dwelling = registry.buildingsById.get("dwelling");
    const home = registry.buildingsById.get("home_base");
    if (dwelling === undefined || home === undefined) throw new Error("missing building defs");
    const world = baseWorld(
      [unit(0, "civilian", 18, 18), unit(1, "clubman", 30, 18, 1)],
      [
        building(0, "dwelling", 21, 18, 0, Math.floor(dwelling.hp / 2), dwelling.hp),
        building(1, "home_base", 12, 12, 0, home.hp, home.hp),
      ],
    );
    const h = makeHarness(world);

    h.tap(18, 18, 10);
    h.tap(19, 22, 40);
    expect(h.controller.drainCommands()[0]).toMatchObject({ type: "move" });

    h.tap(18, 18, 70);
    h.tap(30, 18, 100);
    expect(h.controller.drainCommands()[0]).toMatchObject({ type: "attack", targetId: 1, targetKind: "unit" });

    h.tap(18, 18, 130);
    h.tap(24.2, 18.2, 160);
    expect(h.controller.drainCommands()[0]).toMatchObject({ type: "gather", siteId: 0 });

    h.tap(18, 18, 190);
    h.tap(21.2, 18.2, 220);
    expect(h.controller.drainCommands()[0]).toMatchObject({ type: "repair", buildingSlot: 0 });

    h.tap(18, 18, 250);
    h.tap(12.2, 12.2, 280);
    expect(h.controller.drainCommands()[0]).toMatchObject({ type: "populate", buildingSlot: 1 });
  });
});

describe("tactical map",()=>{
  it("keeps ordinary map navigation separate from remote orders",()=>{
    const world=baseWorld([unit(3,"clubman",18,18)]);
    const {tap,controller:c}=makeHarness(world);
    tap(18,18,0);
    c.hudAction({type:"minimapTap",nx:.4,ny:.25});
    c.hudAction({type:"minimapDrag",nx:.75,ny:.5});
    expect(c.drainCommands()).toEqual([]);
    expect(c.drainCameraIntents().filter(x=>x.type==="jump")).toHaveLength(2);
    c.hudAction({type:"mapOrder",order:"move",nx:1,ny:-.1});
    c.hudAction({type:"attackMove"});
    c.hudAction({type:"mapOrder",order:"attackMove",nx:.5,ny:.25});
    expect(c.drainCommands()).toMatchObject([
      {type:"move",entityIds:[3],x:SCALE*(world.mapWidth-.5),y:SCALE*.5},
      {type:"attackMove",entityIds:[3],x:SCALE*world.mapWidth*.5,y:SCALE*world.mapHeight*.25},
    ]);
    expect(c.getState().attackMoveArmed).toBe(false);
    expect(c.drainCameraIntents()).toEqual([]);
    c.hudAction({type:"pauseMenu"});
    c.hudAction({type:"mapOrder",order:"move",nx:.25,ny:.3});
    expect(c.drainCommands()).toEqual([]);
  });
  it("only sets a rally point for a selected training site",()=>{
    const world=baseWorld([],[building(2,"home_base",16,16),building(3,"dwelling",23,23)]);
    const {controller:c,tap}=makeHarness(world);
    const order={type:"mapOrder",order:"rally",nx:.5,ny:.25} as const;
    c.hudAction(order);
    tap(23.5,23.5,1);
    c.hudAction(order);
    tap(16.5,16.5,1500);
    c.drainCommands();
    c.hudAction({...order,nx:NaN});
    c.hudAction(order);
    expect(c.drainCommands()).toMatchObject([{type:"rally",buildingSlot:2,x:SCALE*world.mapWidth*.5,y:SCALE*world.mapHeight*.25}]);
  });
});

function key(name:string,timeMs:number,modifiers:Partial<KeySample>={}):KeySample {
  return {key:name,code:name,repeat:false,timeMs,altKey:false,metaKey:false,ctrlKey:false,shiftKey:false,...modifiers};
}

function mouse(h:Harness,x:number,y:number,timeMs:number,button=0,shiftKey=false):PointerSample {
  return pointer({...h.pick.project(x,y),pointerType:"mouse",timeMs,button,shiftKey});
}

function click(h:Harness,sample:PointerSample):void {
  h.controller.pointerDown(sample);
  h.controller.pointerUp({...sample,buttons:0,timeMs:sample.timeMs+10});
}

describe("Corrected solo patrol input",()=>{
  it("only arms an explicitly enabled corrected solo match, preserves selection and sends one native waypoint",()=>{
    const world=baseWorld([unit(0,"clubman",18,18),unit(1,"clubman",19,18)]);
    const h=makeHarness(world),c=h.controller;h.tap(18,18,0);h.tap(18,18,100);
    c.hudAction({type:"patrol"});expect(c.getState().patrolArmed).toBe(false);expect(c.drainCommands()).toEqual([]);
    world.gameplayRulesVersion=2;
    c.hudAction({type:"patrol"});expect(c.getState().patrolArmed).toBe(false);
    world.patrolAvailable=true;
    c.hudAction({type:"patrol"});expect(c.getState().patrolArmed).toBe(true);
    c.hudAction({type:"minimapTap",nx:.5,ny:.5});expect(c.getState().patrolArmed).toBe(true);
    const start=pointer({...h.pick.project(30,27),timeMs:200});
    c.pointerDown(start);c.pointerMove({...start,x:start.x+70,timeMs:230});c.pointerUp({...start,x:start.x+70,timeMs:240,buttons:0});
    expect(c.getState().patrolArmed).toBe(true);expect(c.drainCommands()).toEqual([]);
    h.tap(30,27,300);expect(c.drainCommands()).toMatchObject([{type:"patrol",entityIds:[0,1]}]);
    expect(c.getState().patrolArmed).toBe(false);expect(c.getState().selectedUnits).toEqual([0,1]);
    c.hudAction({type:"patrol"});c.hudAction({type:"hold"});expect(c.getState().patrolArmed).toBe(false);
    expect(c.drainCommands()).toMatchObject([{type:"holdPosition",entityIds:[0,1]}]);
    c.hudAction({type:"mapOrder",order:"patrol",nx:.6,ny:.5});expect(c.drainCommands()).toMatchObject([{type:"patrol",entityIds:[0,1]}]);
    world.patrolAvailable=false;
    c.hudAction({type:"mapOrder",order:"patrol",nx:.6,ny:.5});expect(c.drainCommands()).toEqual([]);
  });
  it("replacing or canceling patrol aim never sends an unintended order",()=>{
    const world=baseWorld([unit(0,"clubman",18,18)]);world.gameplayRulesVersion=2;world.patrolAvailable=true;
    const h=makeHarness(world),c=h.controller;h.tap(18,18,0);c.hudAction({type:"patrol"});
    click(h,mouse(h,25,25,200,2));expect(c.getState().patrolArmed).toBe(false);expect(c.drainCommands()).toEqual([]);
    c.hudAction({type:"patrol"});c.hudAction({type:"attackMove"});
    expect(c.getState().patrolArmed).toBe(false);expect(c.getState().attackMoveArmed).toBe(true);
    h.tap(29,29,260);expect(c.drainCommands()).toMatchObject([{type:"attackMove",entityIds:[0]}]);
    c.hudAction({type:"patrol"});c.hudAction({type:"stop"});expect(c.getState().patrolArmed).toBe(false);
    expect(c.drainCommands()).toMatchObject([{type:"stop",entityIds:[0]}]);
  });
});

describe("Marked solo Home Orders controls",()=>{
  it("uses only actual marked authority for toggle, clear rally, and Home Base resident release",()=>{
    const world=baseWorld([],[building(0,"home_base",18,18),building(1,"home_base",30,18)]);
    world.report={learned:[],workshops:{
      0:{ready:true,occupants:3,queue:[],autoGather:false,rally:{x:25,y:25}},
      1:{ready:true,occupants:2,queue:[],autoGather:false},
    }};
    const h=makeHarness(world),c=h.controller;h.tap(18.5,18.5,0);
    const toggle=()=>c.hudAction({type:"toggleAutoGather",slot:0});
    const clear=()=>c.hudAction({type:"clearRally"});
    const release=()=>c.hudAction({type:"releaseResidents",slot:0});
    world.homeOrdersAvailable=true;toggle();clear();release();expect(c.drainCommands()).toEqual([]);
    world.gameplayRulesVersion=2;world.homeOrdersAvailable=false;toggle();clear();release();expect(c.drainCommands()).toEqual([]);
    world.homeOrdersAvailable=true;
    toggle();expect(c.drainCommands()).toMatchObject([{type:"autoGather",buildingSlot:0,enabled:true}]);
    // Display and commands use the actual reported flag, never optimistic state.
    expect(homeOrderSelection(h.registry,world,[0]).home?.report.autoGather).toBe(false);
    world.report.workshops[0]!.autoGather=true;
    expect(homeOrderSelection(h.registry,world,[0]).home?.report.autoGather).toBe(true);
    toggle();clear();release();
    expect(c.drainCommands()).toMatchObject([{type:"autoGather",buildingSlot:0,enabled:false},{type:"clearRally",buildingSlot:0},{type:"releaseResidents",buildingSlot:0}]);
    delete world.report.workshops[0]!.rally;world.report.workshops[0]!.occupants=0;
    clear();release();expect(c.drainCommands()).toEqual([]);
    c.hudAction({type:"toggleAutoGather",slot:1});c.hudAction({type:"releaseResidents",slot:1});expect(c.drainCommands()).toEqual([]);
  });
  it("clears every selected ready rally-capable building with an actual rally, never a foreign or unfinished one",()=>{
    const world=baseWorld([],[building(0,"war_camp",18,18),building(1,"war_camp",30,18),building(2,"war_camp",36,18),building(3,"war_camp",42,18,1),building(4,"war_camp",48,18)]);
    world.gameplayRulesVersion=2;world.homeOrdersAvailable=true;
    world.report={learned:[],workshops:{0:{ready:true,occupants:0,queue:[],rally:{x:20,y:20}},1:{ready:true,occupants:0,queue:[],rally:{x:22,y:22}},2:{ready:true,occupants:0,queue:[]},3:{ready:true,occupants:0,queue:[],rally:{x:25,y:25}},4:{ready:false,occupants:0,queue:[],rally:{x:26,y:26}}}};
    const h=makeHarness(world);h.tap(18.5,18.5,0);h.tap(18.5,18.5,100);
    h.controller.hudAction({type:"clearRally"});
    expect(h.controller.drainCommands()).toMatchObject([{type:"clearRally",buildingSlot:0},{type:"clearRally",buildingSlot:1}]);
    h.controller.hudAction({type:"releaseResidents",slot:0});h.controller.hudAction({type:"toggleAutoGather",slot:0});expect(h.controller.drainCommands()).toEqual([]);
    expect(residentReleaseMessage(2,1)).toBe("Released 2 civilians · 1 civilian remains housed; move workers clear and retry");
    expect(residentReleaseMessage(0,3)).toBe("No free exit or unit space · 3 civilians remain housed");
    expect(residentReleaseMessage(1,0)).toBe("Released 1 civilian");
  });
});

describe("Home Base release notification continuity",()=>{
  it("suppresses only exact acknowledged old resident identities once, not other paid births",()=>{
    const arrivals=new ReleasedResidentArrivals();
    arrivals.remember([12,15]);
    expect(arrivals.consume(16)).toBe(false); // simultaneous real new recruit
    expect(arrivals.consume(12)).toBe(true);
    expect(arrivals.consume(12)).toBe(false);
    arrivals.forgetDeaths(new Set([15]));
    expect(arrivals.consume(15)).toBe(false); // subsequently reused native slot
    arrivals.remember([23]);arrivals.clear();expect(arrivals.consume(23)).toBe(false);
  });
  it("gives genuine background production its own lane while an explicit release is visible",()=>{
    expect(homeFeedbackLane("release",false)).toBe("order");
    expect(homeFeedbackLane("progress",true)).toBe("progress");
    expect(homeFeedbackLane("progress",false)).toBe("order");
    expect(homeFeedbackLane("order",true)).toBe("order"); // a new user action supersedes
  });
});

describe("Touch terrain navigation",()=>{
  it("pans empty ground without losing the selection or ordering on release; small tap still moves",()=>{
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18)]));const c=h.controller;h.tap(18,18,0);
    const start=pointer({...h.pick.project(28,27),timeMs:30});const before=h.camera.getLookAt();
    c.pointerDown(start);c.pointerMove({...start,x:start.x+4,timeMs:40});expect(h.camera.getLookAt()).toEqual(before);
    c.pointerMove({...start,x:start.x+75,y:start.y+40,timeMs:50});c.pointerUp({...start,x:start.x+80,y:start.y+42,timeMs:60,buttons:0});
    expect(h.camera.getLookAt()).not.toEqual(before);expect(c.getState().selectedUnits).toEqual([0]);expect(c.drainCommands()).toEqual([]);
    const tapGround=pointer({...h.pick.project(30,27),timeMs:100});c.pointerDown(tapGround);c.pointerUp({...tapGround,x:tapGround.x+3,timeMs:115,buttons:0});
    expect(c.drainCommands()).toMatchObject([{type:"move",entityIds:[0]}]);
  });
  it("coasts a fast touch flick at most 54 pixels, then stops; fresh taps and slow releases never drift",()=>{
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18)]));const c=h.controller;h.tap(18,18,0);
    const flick=(t:number,releaseDelay=10)=>{
      const start=pointer({...h.pick.project(28,27),timeMs:t});
      c.pointerDown(start);c.pointerMove({...start,x:start.x+70,timeMs:t+30});
      c.pointerMove({...start,x:start.x+120,timeMs:t+50});
      c.pointerUp({...start,x:start.x+120,timeMs:t+50+releaseDelay,buttons:0});
      c.drainCameraIntents();
    };
    flick(100);const afterRelease=h.camera.getLookAt();
    for(let i=1;i<=12;i++)c.advanceTime(160+i*20,20);
    const pans=c.drainCameraIntents().filter(x=>x.type==="pan");
    expect(pans.length).toBeGreaterThan(1);
    expect(pans.reduce((sum,p)=>sum+Math.hypot(p.dx,p.dy),0)).toBeCloseTo(54);
    expect(h.camera.getLookAt()).not.toEqual(afterRelease);
    const atRest=h.camera.getLookAt();c.advanceTime(500,20);expect(h.camera.getLookAt()).toEqual(atRest);
    expect(c.getState().selectedUnits).toEqual([0]);expect(c.drainCommands()).toEqual([]);
    flick(600);c.advanceTime(680,20);const stopped=h.camera.getLookAt();
    const tapGround=pointer({...h.pick.project(30,27),timeMs:685});c.pointerDown(tapGround);c.advanceTime(695,10);
    c.pointerUp({...tapGround,timeMs:705,buttons:0});c.advanceTime(735,30);
    expect(h.camera.getLookAt()).toEqual(stopped);expect(c.drainCommands()).toMatchObject([{type:"move",entityIds:[0]}]);
    flick(800,120);const slow=h.camera.getLookAt();c.advanceTime(990,20);expect(h.camera.getLookAt()).toEqual(slow);expect(c.drainCommands()).toEqual([]);
    flick(1000);c.hudAction({type:"minimapTap",nx:.5,ny:.5});const jumped=h.camera.getLookAt();c.advanceTime(1080,20);
    expect(h.camera.getLookAt()).toEqual(jumped);
    flick(1200);const background=h.camera.getLookAt();c.advanceTime(1600,400);expect(h.camera.getLookAt()).toEqual(background);
  });
  it("keeps mouse edge scrolling responsive and wheel zoom bounded",()=>{
    const h=makeHarness(baseWorld([]));const c=h.controller;const before=h.camera.getLookAt();
    c.pointerMove(pointer({pointerType:"mouse",timeMs:20,x:1,y:384,buttons:0}));c.advanceTime(40,20);
    expect(h.camera.getLookAt().x).toBeLessThan(before.x);
    c.cancelGesture();const stopped=h.camera.getLookAt();c.advanceTime(60,20);expect(h.camera.getLookAt()).toEqual(stopped);
    for(let i=0;i<100;i++)c.wheel(1000);expect(h.camera.getZoomTiles()).toBe(c.config.zoomMaxTiles);
    for(let i=0;i<100;i++)c.wheel(-1000);expect(h.camera.getZoomTiles()).toBe(c.config.zoomMinTiles);
    c.wheel(100);expect(h.camera.getZoomTiles()).toBeGreaterThan(c.config.zoomMinTiles);expect(c.drainCommands()).toEqual([]);
  });
  it("honors a coalesced swipe release and leaves an armed Advance untouched",()=>{
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18)]));const c=h.controller;h.tap(18,18,0);c.hudAction({type:"attackMove"});
    const start=pointer({...h.pick.project(28,27),timeMs:30});const before=h.camera.getLookAt();c.pointerDown(start);c.pointerUp({...start,x:start.x+80,timeMs:60,buttons:0});
    expect(h.camera.getLookAt()).not.toEqual(before);expect(c.getState().attackMoveArmed).toBe(true);expect(c.drainCommands()).toEqual([]);
    h.tap(30,28,100);expect(c.drainCommands()).toMatchObject([{type:"attackMove",entityIds:[0]}]);
  });
});

describe("Hearth field selection",()=>{
  it("recognizes a closed lasso ending at its origin, without issuing a move",()=>{
    const h=makeHarness(baseWorld([
      unit(3,"civilian",18,18),unit(9,"clubman",22,20),unit(1,"rock_slinger",18,19,1),
    ]));
    h.tap(22,20,0);
    h.controller.hudAction({type:"toggleLasso"});
    h.drag([{x:16,y:16},{x:20,y:16},{x:20,y:20},{x:16,y:20},{x:16,y:16}],20);
    expect(h.controller.getState().selectedUnits).toEqual([3]);
    expect(h.controller.drainCommands()).toEqual([]);
  });

  it("keeps a drag rectangular through small corrections, then extends it with Shift",()=>{
    const h=makeHarness(baseWorld([
      unit(0,"clubman",17,19),unit(1,"civilian",19,17),unit(2,"rock_slinger",22,20),
    ]));
    h.drag([{x:16,y:16},{x:18,y:18},{x:17.9,y:18.1},{x:20,y:20}],0,"mouse");
    expect(h.controller.getState().selectedUnits).toEqual([0,1]);
    // Coalescing can leave only the start and end events.
    h.controller.pointerDown(mouse(h,21,19,90,0,true));
    h.controller.pointerUp(mouse(h,23,21,120,0,true));
    expect(h.controller.getState().selectedUnits).toEqual([0,1,2]);
    click(h,mouse(h,19,17,150,0,true));
    expect(h.controller.getState().selectedUnits).toEqual([0,2]);
    expect(h.controller.drainCommands()).toEqual([]);
  });

  it("selects the moving villager pressed under the finger but drops a vanished target",()=>{
    const ally=unit(4,"civilian",18,18), enemy=unit(6,"clubman",22,20,1);
    const h=makeHarness(baseWorld([ally,enemy]));
    const press=pointer({...h.pick.project(18,18),timeMs:30});
    h.controller.pointerDown(press);
    ally.x+=1;
    h.controller.pointerUp({...press,x:press.x+4,timeMs:110});
    expect(h.controller.getState().selectedUnits).toEqual([4]);
    const attack=pointer({...h.pick.project(22,20),timeMs:200});
    h.controller.pointerDown(attack);
    enemy.alive=false;
    h.controller.pointerUp({...attack,timeMs:250});
    expect(h.controller.getState().selectedUnits).toEqual([4]);
    expect(h.controller.drainCommands()).toEqual([]);
  });

  it("does not retarget a touch when a fallen unit slot changes hands",()=>{
    const pressed=unit(6,"civilian",22,20);
    const h=makeHarness(baseWorld([unit(1,"clubman",18,18),pressed]));
    h.tap(18,18,0);
    const touch=pointer({...h.pick.project(22,20),timeMs:90});
    h.controller.pointerDown(touch);
    Object.assign(pressed,unit(6,"rock_slinger",45,48,1));
    h.world.tick++;
    h.controller.pointerUp({...touch,timeMs:190});
    expect(h.controller.getState().selectedUnits).toEqual([1]);
    expect(h.controller.drainCommands()).toEqual([]);
  });

  it("never interprets separate orders or Shift toggles as a double tap",()=>{
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18),unit(2,"clubman",19,19)]));
    h.tap(18,18,0);
    h.tap(20,21,50);
    h.tap(18,18,110);
    expect(h.controller.getState().selectedUnits).toEqual([0]);
    click(h,mouse(h,18,18,140,0,true));
    expect(h.controller.getState().selectedUnits).toEqual([]);
    expect(h.controller.drainCommands()).toMatchObject([{type:"move",entityIds:[0]}]);
  });

  it("cycles to the next idle slot after the previous worker starts work",()=>{
    const first=unit(0,"civilian",19,19);
    const h=makeHarness(baseWorld([first,unit(3,"civilian",26,19),unit(4,"civilian",30,19)]));
    h.controller.hudAction({type:"idleCiv"});
    expect(h.controller.getState().selectedUnits).toEqual([0]);
    first.idle=false;
    h.world.tick++;
    h.controller.hudAction({type:"idleCiv"});
    expect(h.controller.getState()).toMatchObject({selectedUnits:[3],idleCivilianCount:2});
    expect(h.camera.getLookAt()).toEqual({x:26,y:19});
  });

  it("dispatches a different free worker on each rapid deposit tap before a new snapshot",()=>{
    const h=makeHarness(baseWorld([
      unit(6,"civilian",20,18),unit(9,"civilian",23,18),unit(4,"civilian",25,18,1),
      unit(2,"rock_slinger",25,18),unit(1,"civilian",25,18,0,false),
    ]));
    const order={type:"assignIdle",siteId:0} as const;
    for(let i=0;i<3;i++)h.controller.hudAction(order);
    expect(h.controller.drainCommands()).toMatchObject([
      {type:"gather",siteId:0,entityIds:[9]},{type:"gather",siteId:0,entityIds:[6]},
    ]);
    // Unacknowledged or rejected commands do not permanently reserve anyone.
    h.world.tick+=5;
    h.controller.hudAction(order);
    expect(h.controller.drainCommands()).toMatchObject([{type:"gather",siteId:0,entityIds:[9]}]);
  });
});

describe("Hearth desktop orders",()=>{
  it("routes Shift shortcuts through the live command buttons only once and respects pause",()=>{
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18)]));
    const requests:number[]=[];
    const c=new InputController({
      registry:h.registry,playerId:0,getWorld:()=>h.world,pick:h.pick,camera:h.camera,
      requestCommandSlot:index=>requests.push(index),
    });
    c.hudAction({type:"focusUnit",slot:0});
    c.keyDown(key("Q",10,{shiftKey:true}));
    c.keyDown(key("Q",90,{shiftKey:true,repeat:true}));
    c.keyDown(key("D",120,{shiftKey:true}));
    c.keyDown(key("V",160,{shiftKey:true}));
    c.hudAction({type:"pauseMenu"});
    c.keyDown(key("S",200,{shiftKey:true}));
    c.hudAction({type:"toggleLasso"});
    expect(c.getState().lassoMode).toBe(true);
    expect(requests).toEqual([0,6,11]);
    expect(c.drainCommands()).toEqual([]);
  });

  it("keeps camera and browser shortcuts separate from the command grid",()=>{
    const h=makeHarness(baseWorld([unit(9,"civilian",20,20)],[building(3,"home_base",16,16)]));
    const c=h.controller;
    h.tap(16.5,16.5,0);
    for(const k of ["w","d","a","s"]) {
      const before=h.camera.getLookAt();
      c.keyDown(key(k,40));
      c.advanceTime(70,30);
      c.keyUp(key(k,80));
      expect(h.camera.getLookAt()).not.toEqual(before);
    }
    c.keyDown(key("q",90,{ctrlKey:true}));
    c.keyDown(key("w",100,{metaKey:true}));
    expect(c.drainCommands()).toEqual([]);
    c.keyDown(key("Q",120,{shiftKey:true}));
    expect(c.drainCommands()).toMatchObject([{type:"train",unitId:"civilian",buildingSlot:3}]);
    c.keyDown(key("b",160));
    expect(c.getState().selectedUnits).toEqual([9]);
    c.keyDown(key("w",200));
    expect(c.getState().placement).toBeNull();
    c.keyUp(key("w",210));
    c.keyDown(key("W",230,{shiftKey:true}));
    expect(c.getState().placement?.buildingId).toBe("granary_silo");
  });

  it("right-click cancels a placement or armed attack, then moves without losing selection",()=>{
    const h=makeHarness(baseWorld([unit(0,"civilian",18,18)]));
    const c=h.controller;
    h.tap(18,18,0);
    c.hudAction({type:"beginPlace",buildingId:"war_camp"});
    click(h,mouse(h,21,20,100,2));
    expect(c.getState().placement).toBeNull();
    c.keyDown(key("a",120));
    expect(c.getState().attackMoveArmed).toBe(true);
    click(h,mouse(h,21,20,200,2));
    expect(c.getState().attackMoveArmed).toBe(false);
    click(h,mouse(h,21,20,250,2));
    expect(c.drainCommands()).toMatchObject([{type:"move",entityIds:[0],x:21*SCALE,y:20*SCALE}]);
  });

  it("uses ground coordinates within map bounds and only rallies ready training buildings",()=>{
    const h=makeHarness(baseWorld([],[building(0,"dwelling",20,16),building(1,"home_base",16,16)]));
    const c=h.controller;
    h.world.report={workshops:{1:{ready:false,occupants:0,queue:[]}},learned:[]};
    h.tap(20.5,16.5,0);
    h.tap(20,18,120);
    h.tap(16.5,16.5,200);
    h.tap(20,18,230);
    expect(c.drainCommands()).toEqual([]);
    h.world.report.workshops[1]!.ready=true;
    h.camera.jumpToWorld(0,0);
    click(h,mouse(h,-3,8,300,2));
    expect(c.drainCommands()).toMatchObject([{type:"rally",buildingSlot:1,x:SCALE*.5,y:SCALE*8}]);
    h.tap(24.2,18.3,400);
    expect(c.drainCommands()).toMatchObject([{type:"rally",buildingSlot:1,x:SCALE*24.5,y:SCALE*18.5}]);
  });

  it("supports a direct Hearth-to-farm rally without reselecting the farm",()=>{
    const h=makeHarness(baseWorld([],[building(1,"home_base",16,16),building(2,"farm_plot",20,20)]));
    h.world.resources=[{slot:4,resourceId:"food",siteKind:8,tileX:21,tileY:21,remaining:100,alive:true}];
    h.tap(16.5,16.5,0);
    click(h,mouse(h,20.5,20.5,100,2));
    expect(h.controller.getState()).toMatchObject({selectedBuildings:[1],selectedSite:4});
    expect(h.controller.drainCommands()).toMatchObject([{type:"rally",buildingSlot:1,x:SCALE*21.5,y:SCALE*21.5}]);
  });

  it("cancels a held group on blur and ignores input until play resumes",()=>{
    const h=makeHarness(baseWorld([unit(2,"clubman",18,18),unit(4,"rock_slinger",22,20)]));
    const c=h.controller;
    h.tap(18,18,10);
    c.keyDown(key("1",40,{ctrlKey:true}));
    h.tap(22,20,90);
    c.hudAction({type:"groupDown",slot:1,timeMs:125});
    c.cancelGesture();
    c.advanceTime(820);
    c.hudAction({type:"groupUp",slot:1,timeMs:840});
    c.hudAction({type:"pauseMenu"});
    c.keyDown(key("s",980));
    h.tap(25,24,1070);
    c.hudAction({type:"stop"});
    c.keyDown(key("F3",1100));
    expect(c.getState()).toMatchObject({pausedMenu:false,selectedUnits:[4]});
    c.keyDown(key("1",1200));
    expect(c.getState().selectedUnits).toEqual([2]);
    expect(c.drainCommands()).toEqual([]);
  });

  it("clears a stale queued plan if the last builder dies mid-gesture",()=>{
    const worker=unit(2,"civilian",18,18);
    const h=makeHarness(baseWorld([worker]));
    const c=h.controller;
    h.tap(18,18,0);
    c.hudAction({type:"beginPlace",buildingId:"war_camp"});
    const tap=pointer({...h.pick.project(21.3,19.8),timeMs:40});
    c.pointerDown(tap);
    worker.alive=false;
    h.world.tick++;
    expect(c.getState()).toMatchObject({selectedUnits:[],placement:null,queuedFoundations:[]});
    c.pointerUp({...tap,timeMs:120});
    expect(c.drainCommands()).toEqual([]);
  });
});

describe("Interrupted and coalesced construction",()=>{
  it("finishes a timber palisade at the release tile even without a pointermove",()=>{
    const h=makeHarness(baseWorld([unit(1,"civilian",18,18)]));
    const c=h.controller;
    h.tap(18,18,0);
    c.hudAction({type:"beginPlace",buildingId:"palisade_wall"});
    c.pointerDown(pointer({...h.pick.project(20.2,20.2),timeMs:10}));
    c.pointerUp(pointer({...h.pick.project(23.2,20.2),timeMs:40}));
    expect(c.drainCommands()).toMatchObject([20,21,22,23].map(x=>({
      type:"build",buildingId:"palisade_wall",x:x*SCALE,y:20*SCALE,
    })));
  });

  it("abandons a draft wall when pinching or losing capture but keeps confirmed plan entries",()=>{
    const h=makeHarness(baseWorld([unit(1,"civilian",18,18)]));
    const c=h.controller;
    h.tap(18,18,0);
    c.hudAction({type:"toggleMultiBuild"});
    c.hudAction({type:"beginPlace",buildingId:"war_camp"});
    h.tap(15,15,20);
    c.hudAction({type:"beginPlace",buildingId:"palisade_wall"});
    const touch=(id:number,x:number,timeMs:number)=>pointer({x,y:420,pointerId:id,timeMs});
    c.pointerDown(touch(1,420,100));
    c.pointerMove(touch(1,515,120));
    expect(c.getState().placement!.tiles.length).toBeGreaterThan(2);
    c.pointerDown(touch(2,740,130));
    c.pointerMove(touch(2,810,140));
    c.pointerUp(touch(2,810,150));
    c.pointerMove(touch(1,550,160));
    c.pointerUp(touch(1,550,170));
    expect(c.getState().placement?.tiles).toEqual([{buildingId:"war_camp",tileX:15,tileY:15}]);
    c.pointerDown(touch(1,450,180));
    c.cancelGesture();
    c.pointerUp(touch(1,460,200));
    expect(c.drainCommands()).toEqual([]);
    c.hudAction({type:"confirmMultiBuild"});
    expect(c.drainCommands()).toMatchObject([{type:"build",buildingId:"war_camp"}]);
  });
});

describe("Isometric camera gestures",()=>{
  it.each([1,.5])("anchors a rotated playfield under fingers and the wheel at render scale %s",scale=>{
    const world=baseWorld([]), registry=DataRegistry.fromBundle(loadBundleFromDisk());
    const width=1366,height=1024;
    const view=new IsometricCameraController(loadControlsConfig(registry),width*scale,height*scale);
    view.jumpToWorld(30,40);
    view.setYawDeg(322);
    const ground=(sx:number,sy:number)=>{
      const hit=view.pickWorld({x:2*sx/width-1,y:1-2*sy/height})!;
      return {kind:"ground" as const,x:hit.x,y:hit.z,tileX:hit.tileX,tileY:hit.tileY};
    };
    const project=(x:number,y:number)=>{
      const p=view.worldToScreen(x,0,y);
      return {x:p.x/scale,y:p.y/scale};
    };
    const c=new InputController({
      registry,playerId:0,getWorld:()=>world,
      pick:{ground,pick:ground,project,isOnScreen:()=>true,viewport:()=>({width,height})},
      camera:{
        getZoomTiles:()=>view.getZoomTiles(),setZoomTiles:n=>view.setZoomTiles(n),
        panByScreen:(dx,dy)=>view.panScreen(dx*scale,dy*scale),
        jumpToWorld:(x,y)=>view.jumpToWorld(x,y),resetNorth:()=>view.resetNorth(),
        getLookAt:()=>({x:view.getTarget().x,y:view.getTarget().z}),
        rotateBy:radians=>view.rotateBy(radians*180/Math.PI),
      },
    });
    const finger=(pointerId:number,x:number,y:number,timeMs:number)=>pointer({pointerId,x,y,timeMs});
    const anchor=ground(300,220);
    c.pointerDown(finger(1,180,220,10));
    c.pointerDown(finger(2,420,220,20));
    c.pointerMove(finger(1,150,180,30));
    c.pointerMove(finger(2,490,320,40));
    // Both touches moved. The original ground anchor must now project to
    // the new midpoint, despite simultaneous zoom, rotation and panning.
    expect(view.getZoomTiles()).toBeLessThan(36);
    expect(view.getYawDeg()).toBeGreaterThan(322);
    expect(project(anchor.x,anchor.y).x).toBeCloseTo(320,5);
    expect(project(anchor.x,anchor.y).y).toBeCloseTo(250,5);
    c.pointerUp(finger(2,490,320,50));
    c.pointerUp(finger(1,150,180,60));
    const underPointer=ground(1090,710), zoom=view.getZoomTiles();
    c.wheel(-5,{x:1090,y:710});
    expect(view.getZoomTiles()).toBeCloseTo(zoom-.05);
    expect(project(underPointer.x,underPointer.y).x).toBeCloseTo(1090,5);
    expect(project(underPointer.x,underPointer.y).y).toBeCloseTo(710,5);
    expect(c.drainCommands()).toEqual([]);
  });

  it("accepts a replacement finger, reverses from a zoom limit, and preserves an inspected site",()=>{
    const h=makeHarness(baseWorld([]));
    const c=h.controller;
    h.tap(24.5,18.5,0);
    const touch=(pointerId:number,x:number,timeMs:number)=>pointer({x,y:200,timeMs,pointerId});
    c.pointerDown(touch(1,180,100));
    c.pointerDown(touch(2,360,110));
    c.pointerMove(touch(2,620,130));
    expect(h.camera.getZoomTiles()).toBe(c.config.zoomMinTiles);
    c.pointerMove(touch(2,590,160));
    expect(h.camera.getZoomTiles()).toBeGreaterThan(c.config.zoomMinTiles);
    const before=h.camera.getZoomTiles();
    c.pointerDown(touch(3,260,180));
    c.pointerUp(touch(1,180,190));
    expect(h.camera.getZoomTiles()).toBe(before);
    c.pointerMove(touch(3,281,210));
    expect(h.camera.getZoomTiles()).toBeGreaterThan(before);
    c.pointerUp(touch(3,281,230));
    c.pointerUp(touch(2,590,245));
    expect(c.getState().selectedSite).toBe(0);
    expect(c.drainCommands()).toEqual([]);
  });
});

import {planCrew, crewPreview} from "../../src/input/crews";
describe("Village work detail",()=>{
  function crewHarness(){
    const units=Array.from({length:6},(_,i)=>unit(i,"civilian",18+i,18));
    const h=makeHarness(baseWorld(units,[building(0,"home_base",17,17)]));
    h.world.age=h.world.endAge=1;
    h.world.resources=["food","wood","wood","stone","water","food","food","water"].map((resourceId,i)=>({
      slot:i,tileX:15+i,tileY:17,siteKind:[6,7,7,3,12,10,11,2][i]!,resourceId,remaining:9999,alive:true,
    }));
    return h;
  }
  it("dispatches each civilian once and avoids wildlife and raw aquifers",()=>{
    const h=crewHarness();
    const jobs=planCrew(h.registry,h.world,()=>0);
    expect(crewPreview(jobs)).toBe("2 food · 2 wood · 1 water · 1 stone");
    expect(new Set(jobs.map(j=>j.siteId))).toEqual(new Set([0,1,2,3,4]));
    for(let i=0;i<2;i++)for(const j of jobs)h.controller.hudAction({type:"assignIdle",...j});
    const orders=h.controller.drainCommands();
    expect(orders).toHaveLength(6);
    expect(orders.map(o=>o.type==="gather"&&o.entityIds[0]).sort()).toEqual([0,1,2,3,4,5]);
  });
  it("leaves far away, active and laden workers alone, accounts for current jobs and skips saturated sites",()=>{
    const h=crewHarness();
    h.world.entities[0]!.idle=false;
    const list=()=>planCrew(h.registry,h.world,id=>id==="food"?1:0);
    expect(crewPreview(list())).toBe("1 food · 2 wood · 1 water · 1 stone");
    h.world.entities[1]!.x=80;
    h.world.entities[2]!.carryAmount=12;
    h.world.entities[3]!.owner=1;
    h.world.resources[3]!.workers=6;
    expect(list().map(j=>j.workerSlot).sort()).toEqual([4,5]);
    expect(crewPreview(list())).toBe("1 wood · 1 water");
    h.world.buildings[0]!.progress=.5;
    expect(list()).toEqual([]);
  });
});

describe("Rapid battle input",()=>{
  it("releases each gesture in its own microtask and keeps a whole wall together",async()=>{
    const orders:PlayerCommand[][]=[];
    const h=makeHarness(baseWorld([unit(5,"civilian",18,18)]),batch=>orders.push(batch));
    h.tap(18,18,5);
    h.controller.hudAction({type:"beginPlace",buildingId:"palisade_wall"});
    h.drag([{x:20,y:21},{x:23,y:21}],20);
    expect(orders).toEqual([]);
    await Promise.resolve();
    expect(orders).toHaveLength(1);
    expect(orders[0]?.map(c=>c.type)).toEqual(["build","build","build","build"]);
    h.tap(18,23,60);
    await Promise.resolve();
    h.tap(19,24,85);
    await Promise.resolve();
    expect(orders.map(g=>g.length)).toEqual([4,1,1]);
    expect(h.controller.drainCommands()).toEqual([]);
  });

  it("won't build regular foundations by dragging away, even if the finger returns",()=>{
    const h=makeHarness(baseWorld([unit(0,"civilian",18,18)]));
    h.tap(18,18,0);
    const c=h.controller;
    c.hudAction({type:"beginPlace",buildingId:"dwelling"});
    const start={x:23.9,y:21.9};
    h.drag([start,{x:28,y:26},start],20);
    expect(c.drainCommands()).toEqual([]);
    expect(c.getState().placement?.buildingId).toBe("dwelling");
    c.hudAction({type:"toggleMultiBuild"});
    h.drag([start,{x:28,y:26}],60);
    expect(c.getState().queuedFoundations).toEqual([]);
    h.drag([start,{x:24.1,y:22.1}],90);
    expect(c.getState().queuedFoundations).toEqual([{buildingId:"dwelling",tileX:23,tileY:21}]);
    c.hudAction({type:"confirmMultiBuild"});
    c.hudAction({type:"confirmMultiBuild"});
    expect(c.drainCommands()).toMatchObject([{type:"build",x:23*SCALE,y:21*SCALE}]);
  });

  it("keeps the pressed target through touch drift, drops duplicate releases and clears the preview on cancel",()=>{
    const foe=unit(4,"clubman",25,19,1);
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18),foe]));
    h.tap(18,18,0);
    const c=h.controller;
    const press=pointer({...h.pick.project(25,19),timeMs:40});
    c.pointerDown(press);
    foe.x+=1;
    c.pointerDown({...press,x:press.x+40});
    c.pointerMove({...press,x:press.x+11,timeMs:60});
    expect(c.getState()).toMatchObject({pressedUnit:4,dragPath:[]});
    const release={...press,x:press.x+11,timeMs:80,buttons:0};
    c.pointerUp(release);
    c.pointerUp(release);
    expect(c.drainCommands()).toMatchObject([{type:"attack",targetKind:"unit",targetId:4,entityIds:[0]}]);
    c.pointerDown({...press,x:press.x+16,timeMs:90});
    c.cancelGesture();
    expect(c.getState().pressedUnit).toBeNull();
    c.pointerUp(release);
    expect(c.drainCommands()).toEqual([]);
  });

  it("keeps a moving right-click target instead of sending a move to its vacant tile",()=>{
    const foe=unit(2,"rock_slinger",22,20,1);
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18),foe]));
    h.tap(18,18,0);
    const press=mouse(h,22,20,60,2);
    h.controller.pointerDown(press);
    foe.x+=2;
    h.controller.pointerUp({...press,buttons:0,timeMs:85});
    expect(h.controller.drainCommands()).toMatchObject([{type:"attack",targetId:2}]);
  });

  it("samples both fingers together to avoid false rotation on parallel pans and flushes before lift",()=>{
    const h=makeHarness(baseWorld([unit(3,"clubman",18,18)]));
    h.tap(18,18,0);
    const c=h.controller;
    const touch=(pointerId:number,x:number,y:number,timeMs:number)=>pointer({x,y,timeMs,pointerId});
    c.pointerDown(touch(1,180,200,100));
    c.pointerDown(touch(2,290,200,110));
    const zoom=h.camera.getZoomTiles();
    c.pointerMove(touch(1,180,250,120),true);
    c.pointerMove(touch(2,290,250,121),true);
    c.advanceTime(135);
    expect(h.camera.northRadians).toBe(0);
    expect(h.camera.getZoomTiles()).toBe(zoom);
    c.pointerUp(touch(2,330,250,145));
    expect(h.camera.getZoomTiles()).toBeLessThan(zoom);
    c.pointerUp(touch(1,180,250,150));
    expect(c.drainCommands()).toEqual([]);
    expect(c.getState().selectedUnits).toEqual([3]);
  });

  it("cancels mixed pen and touch contacts without creating a drag, order or double tap",()=>{
    const h=makeHarness(baseWorld([unit(3,"clubman",18,18)]));
    h.tap(18,18,0);
    const c=h.controller;
    const a=pointer({pointerId:4,x:550,y:385,timeMs:40,pointerType:"pen"});
    const b=pointer({pointerId:5,x:400,y:428,timeMs:49});
    c.pointerDown(a);c.pointerDown(b);c.pointerUp(a);c.pointerUp(b);
    expect(c.getState().selectedUnits).toEqual([3]);
    expect(c.drainCommands()).toEqual([]);
  });

  it("does not overwrite a saved group when a busy frame delays a quick tap or cancellation",()=>{
    const h=makeHarness(baseWorld([unit(3,"clubman",18,18),unit(4,"rock_slinger",22,20)]));
    const c=h.controller;
    h.tap(18,18,0);
    c.keyDown(key("1",40,{ctrlKey:true}));
    h.tap(22,20,90);
    c.hudAction({type:"groupDown",slot:1,timeMs:100,receivedMs:850});
    c.advanceTime(860);
    c.hudAction({type:"cancelGroupPress"});
    c.advanceTime(1500);
    expect(c.getState()).toMatchObject({selectedUnits:[4]});
    expect(c.getState().controlGroups[0]).toEqual([3]);
    c.hudAction({type:"groupDown",slot:1,timeMs:1550,receivedMs:2200});
    c.advanceTime(2220);
    c.hudAction({type:"groupUp",slot:1,timeMs:1630});
    expect(c.getState().selectedUnits).toEqual([3]);
    h.tap(22,20,2250);
    c.hudAction({type:"groupDown",slot:1,timeMs:2300,receivedMs:3000});
    c.hudAction({type:"groupUp",slot:1,timeMs:2300+c.config.controlGroupLongPressMs});
    expect(c.getState().controlGroups[0]).toEqual([4]);
  });

  it("previews only matching allies and leaves the real selection alone until release",()=>{
    const h=makeHarness(baseWorld([unit(3,"clubman",18,18),unit(4,"civilian",22,20),
      unit(7,"clubman",21,21,1),unit(8,"rock_slinger",24,20)]));
    const c=h.controller;
    h.tap(22,20,0);
    c.setFilter("Military");
    c.pointerDown(pointer({...h.pick.project(17,17),timeMs:50,pointerType:"mouse"}));
    const end=pointer({...h.pick.project(25,22),timeMs:70,pointerType:"mouse"});
    c.pointerMove(end);
    expect(c.previewSelection()).toEqual([3,8]);
    expect(c.getState().selectedUnits).toEqual([4]);
    c.pointerUp({...end,timeMs:85,buttons:0});
    expect(c.previewSelection()).toBeUndefined();
    expect(c.getState().selectedUnits).toEqual([3,8]);
    expect(c.drainCommands()).toEqual([]);
  });

  it("rejects a recycled building slot, a target lost to fog and a dragged context click",()=>{
    const foe=unit(4,"clubman",25,19,1);
    const wall=building(8,"palisade_wall",20,18,1);
    const h=makeHarness(baseWorld([unit(0,"clubman",18,18),foe],[wall]));
    h.tap(18,18,0);
    const c=h.controller;
    const r=mouse(h,25,19,100,2);
    c.pointerDown(r);
    c.pointerMove({...r,x:r.x+26,timeMs:110});
    c.pointerUp({...r,timeMs:130,buttons:0});
    const press=pointer({...h.pick.project(25,19),timeMs:200});
    c.pointerDown(press);
    h.world.entities=h.world.entities.filter(e=>e.slot!==4);
    c.pointerUp({...press,timeMs:210,buttons:0});
    h.pick.pick=()=>({kind:"building",slot:8,tileX:20,tileY:18,x:20.5,y:18.5,owner:1,typeId:wall.typeId});
    c.pointerDown({...press,timeMs:300});
    wall.tileX=30;
    c.pointerUp({...press,timeMs:310,buttons:0});
    expect(c.drainCommands()).toEqual([]);
    expect(c.getState().selectedUnits).toEqual([0]);
  });
});

describe("Tap targeting in the existing command panel",()=>{
  it("never casts on a drag or interrupted pinch, issues one order on a tap and keeps the selection",()=>{
    const {controller,tap,drag}=makeHarness(baseWorld([unit(3,"storm_caller",20,20)]));
    tap(20,20,10);
    const arm=()=>controller.hudAction({type:"ability",source:3,action:"tremor"});
    arm();
    drag([{x:22,y:21},{x:29,y:22}],110);
    expect(controller.drainCommands()).toEqual([]);
    controller.pointerDown(pointer({x:510,y:370,timeMs:400}));
    controller.pointerDown(pointer({x:580,y:410,timeMs:410,pointerId:2}));
    controller.cancelGesture();
    expect(controller.getState().armedAction).toBeUndefined();
    expect(controller.drainCommands()).toEqual([]);
    arm();
    tap(24,20,600);
    expect(controller.drainCommands()).toMatchObject([{type:"ability",action:"tremor",source:3}]);
    expect(controller.getState().selectedUnits).toEqual([3]);
    expect(controller.getState().armedAction).toBeUndefined();
  });

  it("keeps a silo armed across a tick but never on a lost selection",()=>{
    const world=baseWorld([], [building(4,"strategic_silo",20,20)]);
    world.age=18;
    const {controller,tap}=makeHarness(world);
    tap(20.5,20.5,10);
    controller.hudAction({type:"ability",action:"launch",source:4});
    world.tick++;
    expect(controller.getState().armedAction).toBe("launch");
    world.buildings[0]!.alive=false;
    world.tick++;
    expect(controller.getState().armedAction).toBeUndefined();
    expect(controller.drainCommands()).toEqual([]);
  });
});

describe("Transport commands use the normal tap contract",()=>{
  it("selects normally and only boards or lands when explicitly targeted",()=>{
    const w=baseWorld([unit(2,"civilian",20,20),unit(4,"log_ferry",22,20)]);
    w.age=4;
    const {controller,tap}=makeHarness(w);
    tap(20,20,0);
    tap(22,20,400);
    expect(controller.getState().selectedUnits).toEqual([4]);
    expect(controller.drainCommands()).toEqual([]);
    tap(20,20,800);
    controller.hudAction({type:"ability",action:"embark",source:2});
    tap(22,20,1200);
    expect(controller.drainCommands()).toMatchObject([{type:"embark",transport:4,entityIds:[2]}]);
    tap(22,20,1600);
    controller.hudAction({type:"ability",action:"land",source:4});
    tap(25,20,2000);
    expect(controller.drainCommands()).toMatchObject([{type:"land",transport:4}]);
    expect(controller.getState().armedAction).toBeUndefined();
  });
});

it("addresses a completed fort using the existing Garrison command without redirecting an ordinary tap",()=>{
  const w=baseWorld([unit(3,"copper_axeman",20,20)],[building(4,"timber_fort",24,20)]);
  w.age=3;
  const {tap,controller}=makeHarness(w);
  tap(20,20,0);
  controller.hudAction({type:"ability",action:"garrison",source:3});
  tap(24.5,20.5,500);
  expect(controller.drainCommands()).toMatchObject([{type:"populate",entityIds:[3],buildingSlot:4}]);
  tap(24.5,20.5,1000);
  expect(controller.getState().selectedBuildings).toEqual([4]);
  controller.hudAction({type:"sortie",slot:4});
  expect(controller.drainCommands()).toMatchObject([{type:"populate",entityIds:[],buildingSlot:4}]);
});

describe("production building double-tap batch",()=>{
  it("selects only matching owned completed buildings map-wide, sends one each, skips full and destroyed",()=>{
    const world=baseWorld([],[building(0,"war_camp",18,18),building(1,"war_camp",60,60),
      building(2,"war_camp",20,18,1),building(3,"sling_grounds",22,18),building(4,"war_camp",24,18),
      building(5,"war_camp",26,18)]);
    world.report={learned:[],workshops:{
      0:{ready:true,occupants:0,queue:[]},1:{ready:true,occupants:0,queue:[]},
      3:{ready:true,occupants:0,queue:[]},4:{ready:false,occupants:0,queue:[]},
      5:{ready:true,occupants:0,queue:[]},
    }};
    const h=makeHarness(world);
    h.tap(18.5,18.5,0);
    expect(h.controller.getState().selectedBuildings).toEqual([0]);
    h.tap(18.5,18.5,100);
    expect(h.controller.getState().selectedBuildings).toEqual([0,1,5]);
    h.controller.hudAction({type:"train",unitId:"clubman"});
    h.controller.hudAction({type:"train",unitId:"clubman"});
    expect(h.controller.drainCommands().map(c=>c.type==="train"?c.buildingSlot:null)).toEqual([0,1,5,0,1,5]);
    world.report.workshops[0]!.queue=Array.from({length:100},()=>({id:"clubman",kind:"unit",left:10,seconds:10}));
    (world.buildings[5] as InputBuildingView).alive=false;
    h.controller.hudAction({type:"train",unitId:"clubman"});
    expect(h.controller.drainCommands().map(c=>c.type==="train"?c.buildingSlot:null)).toEqual([1]);
    h.controller.hudAction({type:"train",unitId:"rock_slinger"});
    expect(h.controller.drainCommands()).toEqual([]);
  });
  it("six camps: three train taps yield 18 orders and existing rally still applies to all six",()=>{
    const world=baseWorld([],[0,1,2,3,4,5].map(i=>building(i,"war_camp",18+i*4,18)));
    const h=makeHarness(world);
    h.tap(18.5,18.5,0);
    h.tap(18.5,18.5,100);
    expect(h.controller.getState().selectedBuildings).toEqual([0,1,2,3,4,5]);
    for(let i=0;i<3;i++)h.controller.hudAction({type:"train",unitId:"clubman"});
    expect(h.controller.drainCommands().map(c=>c.type==="train"?c.buildingSlot:null)).toEqual([
      0,1,2,3,4,5,0,1,2,3,4,5,0,1,2,3,4,5
    ]);
    h.tap(20.5,20.5,600);
    expect(h.controller.drainCommands().map(c=>c.type==="rally"?c.buildingSlot:null)).toEqual([0,1,2,3,4,5]);
  });
  it("shares limited supplies with the least busy producers and rotates equal queues",()=>{
    const world=baseWorld([],[building(0,"war_camp",18,18),building(1,"war_camp",24,18),building(2,"war_camp",30,18)]);
    world.stocks={food:50,water:0,wood:0,stone:0,gold:0,copper:0};
    world.report={learned:[],workshops:{0:{ready:true,occupants:0,queue:[]},1:{ready:true,occupants:0,queue:[]},2:{ready:true,occupants:0,queue:[]}}};
    const h=makeHarness(world);
    const unit=h.registry.unitsById.get("clubman")!;
    world.stocks={...unit.cost}; // Exactly one recruit per native stock snapshot.
    h.tap(18.5,18.5,0);h.tap(18.5,18.5,100);
    const order=()=>{h.controller.hudAction({type:"train",unitId:"clubman"});return h.controller.drainCommands().map(c=>c.type==="train"?c.buildingSlot:null);};
    expect(order()).toEqual([0,1,2]);world.report={...world.report};expect(order()).toEqual([1,2,0]);
    world.report={...world.report};world.report.workshops[2]!.queue=[{kind:"unit",id:"clubman",left:10,seconds:10}];
    expect(order()).toEqual([0,1,2]);
  });
  it("applies fair UI group orders to real native queues and restores both paid tails",()=>{
    const registry=DataRegistry.fromBundle(loadBundleFromDisk());
    const lobby=defaultSkirmishLobbyConfig(registry,12345);
    lobby.mapTypeId="river_valley";lobby.mapSizeId="tiny";lobby.gameModeId="deathmatch";lobby.endAge=2;
    const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
    const cx=rt.homeTileX+2,cy=rt.homeTileY+2,slots:number[]=[];
    for(let radius=5;radius<=16&&slots.length<3;radius++)for(let i=-radius;i<=radius&&slots.length<3;i++)
      for(const [x,y] of [[cx+i,cy-radius],[cx+i,cy+radius],[cx-radius,cy+i],[cx+radius,cy+i]]){
        const p=placeBuildingFoundation(rt.economy,0,"war_camp",x!,y!);
        if(p.ok&&p.slot!==undefined){slots.push(p.slot);if(slots.length<3)completeBuilding(rt.economy,p.slot);if(slots.length===3)break;}
      }
    expect(slots).toHaveLength(3);
    const primary=slots[0]!,secondary=slots[1]!,unfinished=slots[2]!,cost=registry.unitsById.get("clubman")!.cost;
    expect(enqueueTrain(rt.economy,0,primary,"clubman").ok).toBe(true);
    for(const [i,res] of registry.resources.types.entries())setPlayerStock(rt.world,0,i,cost[res.id as keyof typeof cost]??0);
    const w=baseWorld([],slots.map(slot=>building(slot,"war_camp",rt.world.buildings.tileX[slot]!,rt.world.buildings.tileY[slot]!)));
    w.endAge=2;w.age=rt.world.players.age[0]!;w.tick=rt.world.tick;w.report=playerReport(rt.economy);w.stocks={...cost};w.pop=rt.world.players.pop[0]!;w.popCap=rt.world.players.popCap[0]!;
    const h=makeHarness(w),p=w.buildings[0]!;
    h.tap(p.tileX+.5,p.tileY+.5,0);h.tap(p.tileX+.5,p.tileY+.5,100);
    h.controller.hudAction({type:"train",unitId:"clubman"});
    const orders=h.controller.drainCommands();expect(orders).toMatchObject([{type:"train",buildingSlot:secondary},{type:"train",buildingSlot:primary}]);
    for(const order of orders)enqueueCommand(rt.world,order);
    stepDawnRuntime(rt,"none");
    const count=()=>slots.map(s=>rt.economy.queues[s]?.length??0);
    expect(count()).toEqual([1,1,0]);
    w.tick=rt.world.tick;w.report=playerReport(rt.economy);
    const tails=refundableTails(registry,w,[primary,secondary,unfinished]);
    h.controller.hudAction({type:"cancelGroupLast",tails});
    const refunds=h.controller.drainCommands();expect(refunds).toMatchObject([{type:"cancelLast",buildingSlot:primary},{type:"cancelLast",buildingSlot:secondary}]);
    for(const refund of refunds)enqueueCommand(rt.world,refund);
    stepDawnRuntime(rt,"none");
    expect(count()).toEqual([0,0,0]);
    for(const [i,res] of registry.resources.types.entries())expect(getPlayerStock(rt.world,0,i)).toBe(2*(cost[res.id as keyof typeof cost]??0));
    // Two UI gestures before any fresh worker report: three funded units
    // across two camps, with one pre-existing paid unit in primary.
    expect(enqueueTrain(rt.economy,0,primary,"clubman").ok).toBe(true);
    const supplies=(n:number)=>{
      for(const [i,res] of registry.resources.types.entries())setPlayerStock(rt.world,0,i,n*(cost[res.id as keyof typeof cost]??0));
      w.stocks=Object.fromEntries(Object.entries(cost).map(([id,value])=>[id,n*(value??0)]));w.report=playerReport(rt.economy);w.tick=rt.world.tick;
    };
    supplies(3);
    const train=()=>{h.controller.hudAction({type:"train",unitId:"clubman"});return h.controller.drainCommands();};
    expect(h.controller.trainBatchEstimate("clubman").affordable).toBe(2);
    const first=train();expect(first).toMatchObject([{type:"train",buildingSlot:primary},{type:"train",buildingSlot:secondary}]);
    expect(h.controller.trainBatchEstimate("clubman").affordable).toBe(1);
    const second=train();expect(second).toMatchObject([{type:"train",buildingSlot:secondary},{type:"train",buildingSlot:primary}]);
    expect(h.controller.trainBatchEstimate("clubman").affordable).toBe(0);
    for(const order of [...first,...second])enqueueCommand(rt.world,order);
    stepDawnRuntime(rt,"none");expect(count()).toEqual([2,2,0]);
    for(const [i] of registry.resources.types.entries())expect(getPlayerStock(rt.world,0,i)).toBe(0);
    // A real fresh report restores the budget. Two fully funded rapid
    // groups retain old primary-first order and all four admissions.
    supplies(4);expect(h.controller.trainBatchEstimate("clubman").affordable).toBe(2);
    const third=train(),fourth=train();
    expect([...third,...fourth]).toMatchObject([{type:"train",buildingSlot:primary},{type:"train",buildingSlot:secondary},{type:"train",buildingSlot:primary},{type:"train",buildingSlot:secondary}]);
    for(const order of [...third,...fourth])enqueueCommand(rt.world,order);
    stepDawnRuntime(rt,"none");expect(count()).toEqual([4,4,0]);
  });
  it("group refunds address only selected visible native Primal tails and reject changed tails",()=>{
    const world=baseWorld([],[building(0,"war_camp",18,18),building(1,"war_camp",24,18),building(2,"war_camp",30,18)]);
    const q={kind:"unit",id:"clubman",left:10,seconds:10} as const;
    world.report={learned:[],workshops:{0:{ready:true,occupants:0,queue:[q]},1:{ready:true,occupants:0,queue:[q]},2:{ready:true,occupants:0,queue:[]}}};
    const h=makeHarness(world);h.tap(18.5,18.5,0);h.tap(18.5,18.5,100);
    const tails=[{buildingSlot:0,expectedLength:1,id:"clubman",kind:"unit"},{buildingSlot:1,expectedLength:1,id:"clubman",kind:"unit"},{buildingSlot:2,expectedLength:1,id:"clubman",kind:"unit"}] as const;
    world.report.workshops[1]!.queue=[{...q,id:"rock_slinger"}];
    h.controller.hudAction({type:"cancelGroupLast",tails});
    expect(h.controller.drainCommands()).toMatchObject([{type:"cancelLast",buildingSlot:0,expectedLength:1}]);
  });
  it("corrected populate action skips a known full base and retains legacy target preference",()=>{
    const world=baseWorld([unit(0,"civilian",18,18)],[building(0,"home_base",12,12),building(1,"granary_silo",30,18)]);
    world.report={learned:[],workshops:{0:{ready:true,occupants:5,capacity:5,queue:[]},1:{ready:true,occupants:0,capacity:3,queue:[]}}};
    const h=makeHarness(world);h.tap(18,18,0);h.controller.hudAction({type:"populate"});
    expect(h.controller.drainCommands()).toMatchObject([{type:"populate",buildingSlot:0}]);
    world.gameplayRulesVersion=2;
    h.controller.hudAction({type:"populate"});
    expect(h.controller.drainCommands()).toMatchObject([{type:"populate",buildingSlot:1}]);
    world.report.workshops[1]!.occupants=3;
    h.controller.hudAction({type:"populate"});
    expect(h.controller.drainCommands()).toEqual([]);
  });
  it("only corrected matches expose later unit, tech and mercenary refunds; age-up stays protected",()=>{
    const world=baseWorld([],[building(0,"war_camp",18,18),building(1,"war_camp",24,18),building(2,"war_camp",30,18),building(3,"home_base",36,18)]);
    const h=makeHarness(world);
    const unit=h.registry.units.find(u=>u.age>1)!,tech=h.registry.technologies.find(t=>t.age>1)!,merc=[...h.registry.mercenariesById.values()][0]!;
    const q=(kind:"unit"|"tech"|"age",id:string)=>({ready:true,occupants:0,queue:[{kind,id,left:10,seconds:10}]});
    world.report={learned:[],workshops:{0:q("unit",unit.id),1:q("tech",tech.id),2:q("unit",merc.id),3:q("age","2")}};
    expect(refundableTails(h.registry,world,[0,1,2,3])).toEqual([]);
    world.gameplayRulesVersion=2;
    expect(refundableTails(h.registry,world,[0,1,2,3]).map(t=>t.buildingSlot)).toEqual([0,1,2]);
  });
  it("does not turn a slow or interrupted tap into a batch",()=>{
    const world=baseWorld([],[building(0,"war_camp",18,18),building(1,"war_camp",20,18)]);
    const h=makeHarness(world);
    h.tap(18.5,18.5,0);
    h.tap(18.5,18.5,1000);
    expect(h.controller.getState().selectedBuildings).toEqual([0]);
    h.controller.hudAction({type:"filter",filter:"All"});
    h.tap(18.5,18.5,1100);
    expect(h.controller.getState().selectedBuildings).toEqual([0]);
    h.tap(18.5,18.5,1200);
    expect(h.controller.getState().selectedBuildings).toEqual([0,1]);
  });
});

it("civilian Stop uses the existing selected-unit command without disturbing other workers",()=>{
  const h=makeHarness(baseWorld([unit(0,"civilian",20,20,0,false),unit(1,"civilian",23,20,0,false)]));
  h.tap(20,20,100);
  expect(h.controller.getState().selectedUnits).toEqual([0]);
  h.controller.hudAction({type:"stop"});
  expect(h.controller.drainCommands()).toEqual([{type:"stop",tick:4,playerId:0,entityIds:[0]}]);
  expect(h.controller.getState().selectedUnits).toEqual([0]);
});
