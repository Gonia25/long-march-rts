import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFogToSnapshot } from "../../src/render/visibleSnapshot";
import { decodeRenderSnapshot, encodeDecodedSnapshot } from "../../src/render/snapshot";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing, spawnCatalogBuilding, spawnCatalogUnit } from "../../src/sim/pathing";
import { decodeReplay, encodeReplay } from "../../src/sim/serialization/replay";
import { encodeLmr1Snapshot } from "../../src/sim/serialization/renderSnapshot";
import { stepMatch } from "../../src/sim/step";
import { killUnit, killBuilding } from "../../src/sim/systems/casualties";
import { localAbilityResult } from "../../src/sim/systems/eraActions";
import { cargoCount, transportCapacity } from "../../src/sim/systems/ferries";
import type { EmbarkCommand, LandCommand } from "../../src/sim/types";
import { NavalOrder } from "../../src/sim/world/navalOrders";
import { resourceIndex, wrapEconomySession } from "../../src/sim/world/session";
import { Terrain } from "../../src/sim/world/tileMap";
import { placeBuildingFoundation, completeBuilding } from "../../src/sim/world/placement";
import {
  computeSimStateHash64, createSimWorld, deserializeSimWorld, enqueueCommand, getPlayerStock, serializeSimWorld, setPlayerStock,
} from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);
const docs = {
  gameDesignDocument: readFileSync("docs/GAME_DESIGN_DOCUMENT.md", "utf8"),
  buildPlan: readFileSync("docs/BUILD_PLAN.md", "utf8"),
};

function channel(age = 14) {
  const world = createSimWorld({ registry, seed: 738, playerCount: 2 });
  const session = attachCombatPathing(world, registry, { width: 40, height: 40, docs });
  const economy = wrapEconomySession(world, registry);
  const { entities: e, match: m } = world;
  world.players.age.fill(age);
  world.players.popCap.fill(200);
  for (let y = 0; y < 40; y++) for (let x = 12; x < 20; x++) m.tiles[40 * y + x] = Terrain.Water;
  const unit = (contentId: string, x: number, y = 10, owner = 0) => {
    const slot = spawnCatalogUnit(session, { contentId, owner, x: fx(x + 0.5), y: fx(y + 0.5) });
    world.players.pop[owner] = world.players.pop[owner]! + registry.unitsById.get(contentId)!.pop;
    return slot;
  };
  const board = (transport: number, entityIds: number[], playerId = 0) => {
    const command: EmbarkCommand = { type: "embark", playerId, transport, entityIds, tick: world.tick };
    enqueueCommand(world, command);
    return command;
  };
  const land = (transport: number, x: number, y: number, playerId = 0) => {
    const command: LandCommand = { type: "land", playerId, transport, x: fx(x), y: fx(y), tick: world.tick };
    enqueueCommand(world, command);
    return command;
  };
  const ticks = (count: number) => {
    for (let i = 0; i < count; i++) stepMatch(economy, { aiMode: "none" });
  };
  return { world, session, economy, e, m, unit, board, land, ticks };
}

describe("naval logistics in a combined 20 Hz match", () => {
  it.each([
    ["log_ferry", 8], ["troop_galley", 14], ["steam_transport", 20], ["hover_carrier", 24],
  ] as const)("walks to, boards and unloads the exact %s capacity", (vessel, cap) => {
    const { world, e, economy, unit, board, land, ticks } = channel();
    const ship = unit(vessel, 16);
    const troops = Array.from({ length: cap + 1 }, (_, i) => unit("clubman", 5 + i % 6, 8 + Math.floor(i / 6)));
    const population = world.players.pop[0];
    const embark = board(ship, [ship, ...troops, troops[0]!]);
    expect(transportCapacity(economy, ship)).toBe(cap);
    ticks(1);
    expect(cargoCount(economy, ship)).toBe(0);
    ticks(180);
    expect(cargoCount(economy, ship)).toBe(cap);
    expect(world.players.pop[0]).toBe(population);
    expect(decodeRenderSnapshot(encodeLmr1Snapshot(world)).entities).toHaveLength(2);
    const drop = land(ship, 21, 13);
    ticks(90);
    const replay = { header: { seed: world.seed, playerCount: 2, mapTypeId: "river_valley",
      mapSizeId: "tiny", popCap: 200, durationTicks: world.tick }, commands: [embark, drop] };
    expect(decodeReplay(encodeReplay(replay))).toEqual(replay);
    expect(cargoCount(economy, ship)).toBe(0);
    expect(e.posX[ship]! >> 16).toBe(19);
    const landed = troops.filter(id => e.alive[id] && e.posX[id]! >= fx(20));
    expect(landed).toHaveLength(cap);
    expect(new Set(landed.map(i => e.posX[i] + "/" + e.posY[i])).size).toBe(cap);
    expect(world.players.pop[0]).toBe(population);
  });

  it("excludes instant boarding from death effects without exposing hidden passengers across fog", () => {
    const { world, session, unit, board, ticks } = channel(2);
    const boat = unit("log_ferry", 12);
    const own = unit("civilian", 11);
    const rival = unit("log_ferry", 19, 34, 1);
    const enemy = unit("civilian", 20, 34, 1);
    const casualty = unit("civilian", 10, 12);
    const before = decodeRenderSnapshot(encodeLmr1Snapshot(world));
    board(boat, [own]);
    board(rival, [enemy], 1);
    killUnit(session, casualty);
    ticks(1);
    const wire = encodeLmr1Snapshot(world);
    const raw = decodeRenderSnapshot(wire);
    expect(raw.concealedSlots).toEqual(new Set([own, enemy]));
    expect(encodeDecodedSnapshot(raw)).toEqual(wire);
    for (const fog of [undefined, new Uint8Array(40 * 40)]) {
      const visible = applyFogToSnapshot(raw, fog, 40, 0, before);
      expect(visible.confirmedDeaths).toEqual(new Set([casualty]));
      expect(visible).not.toHaveProperty("concealedSlots");
      expect(visible.entities.map(e => e.slot)).toEqual(fog ? [boat] : [boat, rival]);
      expect(decodeRenderSnapshot(encodeDecodedSnapshot(visible)).concealedSlots).toBeUndefined();
    }
  });

  it("reserves cargo slots, preserves carried resources, and resumes the crossing exactly", () => {
    const { world, unit, board, land, ticks, e, m } = channel(2);
    const ship = unit("log_ferry", 12);
    const passenger = unit("civilian", 11);
    m.carryResource[passenger] = 1;
    m.carryAmount[passenger] = 7;
    e.hp[passenger] = 11;
    board(ship, [passenger]);
    ticks(1);
    expect(e.orderType[passenger]).toBe(NavalOrder.Embarked);
    expect(unit("civilian", 9)).not.toBe(passenger);
    land(ship, 21, 10);
    ticks(9);
    const resumed = channel(2);
    deserializeSimWorld(serializeSimWorld(world), resumed.world, registry);
    expect(cargoCount(resumed.economy, ship)).toBe(1);
    ticks(55);
    resumed.ticks(55);
    expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(world));
    expect(e.alive[passenger]).toBe(1);
    expect(e.hp[passenger]).toBe(11);
    expect(m.carryAmount[passenger]).toBe(7);
    expect(m.carryResource[passenger]).toBe(1);
    expect(e.posX[passenger]).toBeGreaterThanOrEqual(fx(20));
  });

  it("rejects foreign and flying passengers, cancels bad landings and frees each lost slot exactly once", () => {
    const { world, unit, board, land, ticks, session, economy, e } = channel();
    const ship = unit("log_ferry", 12);
    const own = unit("clubman", 11);
    const enemy = unit("civilian", 11, 9, 1);
    const aircraft = unit("attack_heli", 11, 11);
    const escort = unit("river_galley", 12, 11);
    board(ship, [own], 1);
    ticks(1);
    expect(cargoCount(economy, ship)).toBe(0);
    board(ship, [own, enemy, aircraft, escort]);
    ticks(5);
    expect(cargoCount(economy, ship)).toBe(1);
    land(ship, 14, 11);
    ticks(1);
    expect(localAbilityResult(world)?.text).toContain("open land");
    expect(cargoCount(economy, ship)).toBe(1);
    const before = world.players.pop[0]!;
    killUnit(session, ship);
    killUnit(session, ship);
    expect(world.players.pop[0]).toBe(before - 2);
    expect(e.alive[own]).toBe(0);
    expect(cargoCount(economy, ship)).toBe(0);
    expect(unit("clubman", 9)).toBe(ship);
    expect(unit("clubman", 10)).toBe(own);
  });

  it("cancels a rendezvous after Stop and refuses corrupt passenger links before mutating a battle", () => {
    const { unit, board, ticks, e, world } = channel(2);
    const ship = unit("log_ferry", 16);
    const passenger = unit("civilian", 11);
    board(ship, [passenger]);
    ticks(3);
    expect(e.orderType[passenger]).toBe(NavalOrder.Embark);
    enqueueCommand(world, { type: "stop", playerId: 0, tick: world.tick, entityIds: [ship] });
    ticks(1);
    expect(e.orderType[passenger]).toBe(0);
    board(ship, [passenger]);
    ticks(60);
    expect(e.orderType[passenger]).toBe(NavalOrder.Embarked);
    const other = channel(2).world;
    const original = computeSimStateHash64(other);
    const invalid = () => {
      expect(() => deserializeSimWorld(serializeSimWorld(world), other, registry)).toThrow(/Invalid passenger/);
      expect(computeSimStateHash64(other)).toBe(original);
    };
    e.orderTarget[passenger] = -1;
    invalid();
    e.orderTarget[passenger] = ship;
    e.owner[ship] = 1;
    invalid();
    e.owner[ship] = 0;
    e.typeIndex[ship] = e.typeIndex[passenger]!;
    invalid();
  });

  it("does not abandon a pending boarding party when another group orders the same ferry", () => {
    const { unit, board, ticks, e, economy } = channel(2);
    const ship = unit("log_ferry", 16, 10);
    const first = unit("civilian", 8, 10);
    const second = unit("civilian", 21, 10);
    board(ship, [first]);
    ticks(3);
    expect(e.orderType[first]).toBe(NavalOrder.Embark);
    const rendezvous = { x: e.orderX[ship]!, y: e.orderY[ship]! };
    board(ship, [second]);
    ticks(1);
    expect(e.orderX[ship]).toBe(rendezvous.x);
    expect(e.orderY[ship]).toBe(rendezvous.y);
    expect(e.orderType[first]).toBe(NavalOrder.Embark);
    expect(e.orderType[second]).toBe(0);
    ticks(100);
    expect(cargoCount(economy, ship)).toBe(1);
    expect(e.alive[first]).toBe(0);
    // Once boarding is finished the very same ferry can collect the next
    // party normally. No assertion relies on a hidden queued order.
    board(ship, [second]);
    ticks(140);
    expect(cargoCount(economy, ship)).toBe(2);
    expect(e.alive[second]).toBe(0);
  });

  it("adds a second reachable boarding group without abandoning the first", () => {
    const { unit, board, ticks, e, economy } = channel(2);
    const ship = unit("log_ferry", 16, 10);
    const first = unit("civilian", 8, 10);
    const second = unit("civilian", 5, 14);
    board(ship, [first]);
    ticks(3);
    const rendezvous = { x: e.orderX[ship]!, y: e.orderY[ship]! };
    board(ship, [second, first]);
    ticks(1);
    expect(e.orderX[ship]).toBe(rendezvous.x);
    expect(e.orderY[ship]).toBe(rendezvous.y);
    expect(e.orderType[first]).toBe(NavalOrder.Embark);
    expect(e.orderType[second]).toBe(NavalOrder.Embark);
    ticks(180);
    expect(cargoCount(economy, ship)).toBe(2);
  });

  it("preserves cargo through hostile conversion attempts and transfers only an empty vessel", () => {
    const { unit, board, land, ticks, e, economy, world } = channel(4);
    const ship = unit("log_ferry", 12, 10, 1);
    const passenger = unit("civilian", 11, 10, 1);
    const oracle = unit("temple_oracle", 9);
    const population = world.players.pop.slice();
    const attempt = () => enqueueCommand(world, { type: "attack", tick: world.tick, playerId: 0,
      entityIds: [oracle], targetId: ship, targetKind: "unit" });
    board(ship, [passenger], 1);
    ticks(1);
    attempt();
    ticks(125);
    expect(e.owner[ship]).toBe(1);
    expect(cargoCount(economy, ship)).toBe(1);
    expect(world.players.pop).toEqual(population);
    land(ship, 11, 10, 1);
    ticks(1);
    expect(e.alive[passenger]).toBe(1);
    attempt();
    ticks(125);
    expect(e.owner[ship]).toBe(0);
    expect(e.orderType[ship]).toBe(0);
    expect(e.owner[passenger]).toBe(1);
    expect(world.players.pop[0]).toBe(population[0]! + 1);
    expect(world.players.pop[1]).toBe(population[1]! - 1);
  });

  it("limits a steam troopship to six tanks", () => {
    const { unit, board, ticks, economy } = channel();
    const ship = unit("steam_transport", 12);
    const tanks = Array.from({ length: 7 }, (_, i) => unit("main_battle_tank", 10, 8 + i));
    board(ship, tanks);
    ticks(150);
    expect(cargoCount(economy, ship)).toBe(6);
  });

  function fishingHaul() {
    const f = channel(2), { world, economy, m, e, unit, ticks } = f;
    // A three-tile river supports real opposing-dock foundations that can
    // block an earlier landing slip without deleting the first building.
    for(let y=0;y<40;y++)for(let x=15;x<20;x++)m.tiles[40*y+x]=Terrain.Grass;
    for(let i=0;i<6;i++)setPlayerStock(world,0,i,1000);
    const dock = placeBuildingFoundation(economy, 0, "dockyard", 10, 8).slot!;
    const alternative = placeBuildingFoundation(economy, 0, "dockyard", 10, 19).slot!;
    expect(dock).toBeGreaterThanOrEqual(0);
    expect(alternative).toBeGreaterThanOrEqual(0);
    completeBuilding(economy,dock);
    completeBuilding(economy,alternative);
    const boat = unit("fishing_raft",13,14);
    const food = resourceIndex(economy, "food");
    const start = getPlayerStock(world,0,food), load = registry.resources.carry_load_base;
    m.carryResource[boat]=food;m.carryAmount[boat]=load;
    enqueueCommand(world,{type:"move",playerId:0,tick:world.tick,entityIds:[boat],x:e.posX[boat]!,y:e.posY[boat]!});
    ticks(1);
    expect(e.orderType[boat]).toBe(NavalOrder.FishDropoff);
    expect(e.orderTarget[boat]).toBe(dock);
    return {...f,dock,alternative,boat,food,start,load};
  }

  it("retargets a destroyed fishing dock immediately instead of sailing to its former slip",()=>{
    const {world,session,e,m,dock,alternative,boat,food,start,load,ticks}=fishingHaul();
    killBuilding(session,dock);
    ticks(1);
    expect(e.orderType[boat]).toBe(NavalOrder.FishDropoff);
    expect(e.orderTarget[boat]).toBe(alternative);
    expect(m.carryAmount[boat]).toBe(load);
    ticks(180);
    expect(getPlayerStock(world,0,food)).toBe(start+load);
    expect(e.orderType[boat]).not.toBe(0);
  });

  it("recovers a fishing haul when a legal opposing dock foundation blocks its reserved slip",()=>{
    const {world,economy,e,m,boat,food,load,ticks}=fishingHaul();
    const oldX=e.orderX[boat]!,oldY=e.orderY[boat]!;
    expect(oldX>>16).toBe(13);
    const obstruction=placeBuildingFoundation(economy,0,"dockyard",13,(oldY>>16)-1);
    expect(obstruction.ok).toBe(true);
    expect(m.occupied[(oldY>>16)*40+(oldX>>16)]).toBe(1);
    const afterConstruction=getPlayerStock(world,0,food);
    ticks(1);
    expect(e.orderType[boat]).toBe(NavalOrder.FishDropoff);
    expect([e.orderX[boat],e.orderY[boat]]).not.toEqual([oldX,oldY]);
    expect(m.carryAmount[boat]).toBe(load);
    const restored=channel(2);
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    ticks(200);
    restored.ticks(200);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(getPlayerStock(world,0,food)).toBe(afterConstruction+load);
    expect(e.orderType[boat]).not.toBe(0);
  });

  it("continues an automatic fishing job when construction closes its former fishing tile",()=>{
    const {world,economy,e,m,boat,food,load,ticks}=fishingHaul();
    const oldX=m.lastSiteX[boat]!,oldY=m.lastSiteY[boat]!;
    for(let i=0;i<100 && (e.posY[boat]!>>16)>=13;i++)ticks(1);
    expect(e.orderType[boat]).toBe(NavalOrder.FishDropoff);
    expect(e.posY[boat]!>>16).toBeLessThan(13);
    const obstruction=placeBuildingFoundation(economy,0,"dockyard",13,13);
    expect(obstruction.ok).toBe(true);
    expect(m.occupied[(oldY>>16)*40+(oldX>>16)]).toBe(1);
    const start=getPlayerStock(world,0,food);
    ticks(750);
    expect(getPlayerStock(world,0,food)).toBeGreaterThan(start+load);
    expect([m.lastSiteX[boat],m.lastSiteY[boat]]).not.toEqual([oldX,oldY]);
    expect(e.orderType[boat]).not.toBe(0);
  });

  it("moves a working fishing boat out of a fresh dock footprint without losing its load",()=>{
    const {world,economy,e,m,boat,food,ticks}=fishingHaul();
    for(let i=0;i<650 && !(e.orderType[boat]===NavalOrder.Fishing &&
        e.posX[boat]===e.orderX[boat] && e.posY[boat]===e.orderY[boat] && m.carryAmount[boat]!>0);i++)ticks(1);
    expect(e.orderType[boat]).toBe(NavalOrder.Fishing);
    const prior=m.carryAmount[boat]!,oldX=m.lastSiteX[boat]!,oldY=m.lastSiteY[boat]!;
    expect(prior).toBeGreaterThan(0);
    expect(e.posX[boat]).toBe(oldX);
    expect(e.posY[boat]).toBe(oldY);
    const obstruction=placeBuildingFoundation(economy,0,"dockyard",13,13);
    expect(obstruction.ok).toBe(true);
    expect(m.occupied[(oldY>>16)*40+(oldX>>16)]).toBe(1);
    ticks(2);
    expect(m.carryAmount[boat]).toBe(prior);
    expect(e.orderType[boat]).toBe(NavalOrder.Fishing);
    const i=(e.posY[boat]!>>16)*40+(e.posX[boat]!>>16);
    expect(m.tiles[i]).toBe(Terrain.Water);
    expect(m.occupied[i]).toBe(0);
    const start=getPlayerStock(world,0,food);
    ticks(550);
    expect(getPlayerStock(world,0,food)).toBeGreaterThan(start);
  });

  it("keeps a stranded fishing load when all reachable docks are lost",()=>{
    const {world,session,e,m,dock,alternative,boat,food,start,load,ticks}=fishingHaul();
    killBuilding(session,dock);
    killBuilding(session,alternative);
    ticks(1);
    expect(e.orderType[boat]).toBe(0);
    expect(m.carryAmount[boat]).toBe(load);
    ticks(100);
    expect(getPlayerStock(world,0,food)).toBe(start);
    expect(m.carryAmount[boat]).toBe(load);
  });

  it("fishes only on open water, delivers to a real dock, then stops without free stock", () => {
    const { world, unit, ticks, economy, session, m, e } = channel(2);
    const dock = spawnCatalogBuilding(session, { owner: 0, contentId: "dockyard", tileX: 10, tileY: 8 });
    world.buildings.buildProgress[dock] = fx(1);
    m.buildingComplete[dock] = 1;
    for (let y = 8; y <= 10; y++) for (let x = 10; x <= 12; x++) m.occupied[40 * y + x] = 1;
    const boat = unit("fishing_raft", 13);
    const food = resourceIndex(economy, "food");
    const start = getPlayerStock(world, 0, food);
    enqueueCommand(world, { type: "move", playerId: 0, tick: 0, entityIds: [boat], x: fx(17.5), y: fx(15.5) });
    ticks(220);
    expect(e.orderType[boat]).toBe(NavalOrder.Fishing);
    expect(m.carryAmount[boat]).toBeGreaterThan(0);
    expect(getPlayerStock(world, 0, food)).toBe(start);
    ticks(360);
    expect(getPlayerStock(world, 0, food)).toBe(start + registry.resources.carry_load_base);
    expect(e.orderType[boat]).toBe(NavalOrder.Fishing);
    enqueueCommand(world, { type: "stop", playerId: 0, tick: world.tick, entityIds: [boat] });
    ticks(1);
    const carried = m.carryAmount[boat];
    ticks(40);
    expect(e.orderType[boat]).toBe(0);
    expect(m.carryAmount[boat]).toBe(carried);
  });
});
