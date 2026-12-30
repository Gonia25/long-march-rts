import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCALE } from "../../src/sim/math/fixed";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { loadControlsConfig } from "../../src/input/controlsConfig";
import { villageReport } from "../../src/ui/village";
import { InputController } from "../../src/input/InputController";
import { CameraStub, OrthoPickStub, PlacementStub } from "../../src/input/stubs";
import type { InputBuildingView, InputEntityView, InputWorldView, PointerSample } from "../../src/input/types";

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
  drag: (points: Array<{ x: number; y: number }>, t0: number) => void;
}

function makeHarness(world: InputWorldView): Harness {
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
  });

  const tap = (x: number, y: number, timeMs: number): void => {
    const screen = pick.project(x, y);
    controller.pointerDown(pointer({ x: screen.x, y: screen.y, timeMs }));
    controller.pointerUp(pointer({ x: screen.x, y: screen.y, timeMs: timeMs + 10, buttons: 0 }));
  };

  const drag = (points: Array<{ x: number; y: number }>, t0: number): void => {
    const first = points[0];
    if (first === undefined) return;
    const s0 = pick.project(first.x, first.y);
    controller.pointerDown(pointer({ x: s0.x, y: s0.y, timeMs: t0 }));
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (p === undefined) continue;
      const s = pick.project(p.x, p.y);
      controller.pointerMove(pointer({ x: s.x, y: s.y, timeMs: t0 + i * 8 }));
    }
    const last = points[points.length - 1];
    if (last === undefined) return;
    const s1 = pick.project(last.x, last.y);
    controller.pointerUp(pointer({ x: s1.x, y: s1.y, timeMs: t0 + points.length * 8, buttons: 0 }));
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
      10,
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
