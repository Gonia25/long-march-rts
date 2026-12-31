import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt, fxFromJsonNumber } from "../../src/sim/math/fixed";
import { createSimWorld, enqueueCommand, EntityFlag, serializeSimWorld, computeSimStateHash64 } from "../../src/sim/worldState";
import { stepPathing } from "../../src/sim/pathing/index";
import {
  attachCombatPathing,
  spawnCatalogBuilding,
  spawnCatalogUnit,
  type CombatPathingSession,
} from "../../src/sim/pathing/session";
import { stepAttackMove } from "../../src/sim/systems/attackMove";
import { stepCombat } from "../../src/sim/systems/combat";
import { isTileVisible, stepStealthAndFog } from "../../src/sim/systems/stealth";
import { FOG_SHROUD, FOG_VISIBLE, isStealthed } from "../../src/sim/pathing/session";
import { bindLobbyMatch, setPlayerStance } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { workPoint } from "../../src/sim/systems/workPositions";
import { createDawnRuntime, restoreDawnGame, saveHistory, stepDawnRuntime } from "../../src/sim/simWorker";
import { Terrain } from "../../src/sim/world/tileMap";

const ROOT = process.cwd();
const DATA_DIR = path.resolve(ROOT, "data");

function loadBundleFromDisk(): DataBundleInput {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return bundle as unknown as DataBundleInput;
}

function loadDocs(): { gameDesignDocument: string; buildPlan: string } {
  return {
    gameDesignDocument: readFileSync(path.join(ROOT, "docs/GAME_DESIGN_DOCUMENT.md"), "utf8"),
    buildPlan: readFileSync(path.join(ROOT, "docs/BUILD_PLAN.md"), "utf8"),
  };
}

function makeWorld(seed = 1): { registry: DataRegistry; world: ReturnType<typeof createSimWorld>; session: CombatPathingSession } {
  const registry = DataRegistry.fromBundle(loadBundleFromDisk());
  const world = createSimWorld({ seed, playerCount: 2, registry });
  const tiny = registry.maps.sizes.find((s) => s.id === "tiny");
  if (tiny === undefined) throw new Error("maps.json missing tiny size");
  const session = attachCombatPathing(world, registry, {
    width: tiny.width_tiles,
    height: tiny.height_tiles,
    docs: loadDocs(),
  });
  return { registry, world, session };
}

function step(world: ReturnType<typeof createSimWorld>): void {
  stepAttackMove(world);
  stepPathing(world);
  stepCombat(world);
  stepStealthAndFog(world);
  world.tick += 1;
}

function runUntil(world: ReturnType<typeof createSimWorld>, pred: () => boolean, maxTicks: number): number {
  for (let i = 0; i < maxTicks; i++) {
    if (pred()) return i;
    step(world);
  }
  return maxTicks;
}

describe("Wave 1B rules load from /data and docs", () => {
  it("loads leash, ram charge, stealth, and matrix values without inventing numbers", () => {
    const { registry, session } = makeWorld();
    expect(session.rules.attackMove.aggroRadiusFx).toBe(fxFromJsonNumber(7));
    expect(session.rules.attackMove.chaseLeashFx).toBe(fxFromJsonNumber(6));
    expect(session.rules.attackMove.corridorMaxFx).toBe(fxFromJsonNumber(8));
    expect(registry.damageMultiplierFx("ranged_arrow", "light_machine")).toBe(fxFromJsonNumber(0.6));
    expect(registry.damageMultiplierFx("assassin_blade", "light_bio")).toBe(fxFromJsonNumber(2.5));
    const blade = registry.mercenariesById.get("merc_veiled_blade");
    expect(blade?.restealth_ooc_seconds).toBe(5);
    expect(blade?.passive_escape_boost_pct).toBe(35);
    expect(blade?.passive_escape_boost_s).toBe(2.5);
    expect(session.rules.ticksPerSecond).toBe(20);
  });
});

describe("required acceptance tests", () => {
  it("Spiked Ram-Cart wins 1v1 vs Rock Slinger", () => {
    const { world, session } = makeWorld(11);
    const ram = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "spiked_ram_cart",
      x: fxFromInt(20),
      y: fxFromInt(20),
    });
    const slinger = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "rock_slinger",
      x: fxFromInt(21),
      y: fxFromInt(20),
    });
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [ram],
      targetId: slinger,
      targetKind: "unit",
    });
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 1,
      entityIds: [slinger],
      targetId: ram,
      targetKind: "unit",
    });
    runUntil(world, () => world.entities.alive[ram] !== 1 || world.entities.alive[slinger] !== 1, 400);
    expect(world.entities.alive[ram]).toBe(1);
    expect(world.entities.alive[slinger]).toBe(0);
  });

  it("Veiled Blade dropped into 10 Composite Bowmen kills 1, reveals, and dies to 1 volley", () => {
    const { world, session, registry } = makeWorld(12);
    world.players.age[0] = 4;
    world.players.age[1] = 4;
    const blade = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_veiled_blade",
      x: fxFromJsonNumber(30.0),
      y: fxFromJsonNumber(30.0),
    });
    const bows: number[] = [];
    for (let i = 0; i < 10; i++) {
      bows.push(
        spawnCatalogUnit(session, {
          owner: 1,
          contentId: "composite_bow",
          x: fxFromJsonNumber(30.4 + (i % 5) * 0.3),
          y: fxFromJsonNumber(30.3 + Math.floor(i / 5) * 0.3),
        }),
      );
    }
    expect(isStealthed(session, blade)).toBe(true);
    const firstBow = bows[0];
    if (firstBow === undefined) throw new Error("missing bow");
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [blade],
      targetId: firstBow,
      targetKind: "unit",
    });
    runUntil(world, () => bows.filter((id) => world.entities.alive[id] !== 1).length >= 1, 40);
    const dead = bows.filter((id) => world.entities.alive[id] !== 1).length;
    expect(dead).toBe(1);
    expect(isStealthed(session, blade)).toBe(false);

    const volleyLimit = Math.round(0.6 * session.rules.ticksPerSecond);
    const start = world.tick;
    runUntil(world, () => world.entities.alive[blade] !== 1, volleyLimit + 2);
    expect(world.entities.alive[blade]).toBe(0);
    expect(world.tick - start).toBeLessThanOrEqual(volleyLimit);
    expect(registry.unitsById.get("composite_bow")?.min_range_tiles).toBe(0);
  });

  it("Twin Strike lets the Veiled Blade kill 2 archers", () => {
    const { world, session } = makeWorld(13);
    world.players.age[0] = 4;
    world.players.age[1] = 4;
    session.twinStrike[0] = 1;
    const blade = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_veiled_blade",
      x: fxFromJsonNumber(30.0),
      y: fxFromJsonNumber(30.0),
    });
    const bows: number[] = [];
    for (let i = 0; i < 10; i++) {
      bows.push(
        spawnCatalogUnit(session, {
          owner: 1,
          contentId: "composite_bow",
          x: fxFromJsonNumber(30.4 + (i % 5) * 0.25),
          y: fxFromJsonNumber(30.2 + Math.floor(i / 5) * 0.25),
        }),
      );
    }
    const firstBow = bows[0];
    if (firstBow === undefined) throw new Error("missing bow");
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [blade],
      targetId: firstBow,
      targetKind: "unit",
    });
    runUntil(world, () => bows.filter((id) => world.entities.alive[id] !== 1).length >= 2, 40);
    expect(bows.filter((id) => world.entities.alive[id] !== 1).length).toBe(2);
  });

  it("Ram-Cart 1v1 vs Clubman uses the live /data combat pipeline", () => {
    const { world, session } = makeWorld(14);
    const ram = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "spiked_ram_cart",
      x: fxFromInt(18),
      y: fxFromInt(18),
    });
    const club = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "clubman",
      x: fxFromInt(19),
      y: fxFromInt(18),
    });
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [ram],
      targetId: club,
      targetKind: "unit",
    });
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 1,
      entityIds: [club],
      targetId: ram,
      targetKind: "unit",
    });
    runUntil(world, () => world.entities.alive[ram] !== 1 || world.entities.alive[club] !== 1, 500);
    // /data combat math: ram 160 HP / shock vs heavy_bio wins the 1v1 even though
    // Clubman is the listed army counter. The slice stays honest to units.json.
    expect(world.entities.alive[ram]).toBe(1);
    expect(world.entities.alive[club]).toBe(0);
  });

  it("Attack-Move engages within 7.0t, leashes at 6.0t, and resumes the march", () => {
    const { world, session } = makeWorld(15);
    const hunter = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "clubman",
      x: fxFromInt(10),
      y: fxFromInt(10),
    });
    const prey = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "civilian",
      x: fxFromInt(16),
      y: fxFromInt(10),
    });
    enqueueCommand(world, {
      type: "attackMove",
      tick: 0,
      playerId: 0,
      entityIds: [hunter],
      x: fxFromInt(40),
      y: fxFromInt(10),
    });
    enqueueCommand(world, {
      type: "move",
      tick: 0,
      playerId: 1,
      entityIds: [prey],
      x: fxFromInt(16),
      y: fxFromInt(40),
    });

    let engaged = false;
    let leashed = false;
    for (let i = 0; i < 250; i++) {
      step(world);
      const target = world.entities.orderTarget[hunter] ?? -1;
      if (target === prey) engaged = true;
      if (engaged && target !== prey && (world.entities.orderType[hunter] ?? 0) === 3) {
        leashed = true;
        break;
      }
    }
    expect(engaged).toBe(true);
    expect(leashed).toBe(true);

    const xBefore = world.entities.posX[hunter] ?? 0;
    for (let i = 0; i < 20; i++) step(world);
    expect(world.entities.posX[hunter] ?? 0).toBeGreaterThan(xBefore);
  });

  it("stealth breaks on attack, gains +35% speed for 2.5s, and re-stealths after 100 ticks", () => {
    const { world, session } = makeWorld(16);
    world.players.age[0] = 4;
    world.players.age[1] = 4;
    const blade = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_veiled_blade",
      x: fxFromInt(12),
      y: fxFromInt(12),
    });
    const victim = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "composite_bow",
      x: fxFromJsonNumber(12.5),
      y: fxFromInt(12),
    });
    expect(isStealthed(session, blade)).toBe(true);
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [blade],
      targetId: victim,
      targetKind: "unit",
    });
    runUntil(world, () => !isStealthed(session, blade), 20);
    expect(isStealthed(session, blade)).toBe(false);
    expect((world.entities.stateFlags[blade] ?? 0) & EntityFlag.Stealthed).toBe(0);
    const revealedAt = world.tick;

    const merc = session.registry.mercenariesById.get("merc_veiled_blade");
    if (merc === undefined) throw new Error("missing veiled blade");
    expect(merc.passive_escape_boost_pct).toBe(35);
    expect(merc.passive_escape_boost_s).toBe(2.5);
    expect(session.escapeTicks[blade] ?? 0).toBeGreaterThan(0);

    if (world.entities.alive[victim] === 1) {
      world.entities.alive[victim] = 0;
    }
    enqueueCommand(world, {
      type: "move",
      tick: world.tick,
      playerId: 0,
      entityIds: [blade],
      x: fxFromInt(12),
      y: fxFromInt(40),
    });
    const yBoost0 = world.entities.posY[blade] ?? 0;
    step(world);
    const dyBoost = (world.entities.posY[blade] ?? 0) - yBoost0;

    while ((session.escapeTicks[blade] ?? 0) > 0) step(world);
    enqueueCommand(world, {
      type: "move",
      tick: world.tick,
      playerId: 0,
      entityIds: [blade],
      x: fxFromInt(12),
      y: fxFromInt(55),
    });
    const yBase0 = world.entities.posY[blade] ?? 0;
    step(world);
    const dyBase = (world.entities.posY[blade] ?? 0) - yBase0;
    expect(dyBoost).toBeGreaterThan(dyBase);

    enqueueCommand(world, {
      type: "stop",
      tick: world.tick,
      playerId: 0,
      entityIds: [blade],
    });

    const restealth = Math.round(5.0 * session.rules.ticksPerSecond);
    expect(restealth).toBe(100);
    while (world.tick < revealedAt + restealth) {
      expect(isStealthed(session, blade)).toBe(false);
      step(world);
    }
    expect(world.tick).toBe(revealedAt + restealth);
    expect(isStealthed(session, blade)).toBe(true);
  });
});

describe("pathing, gates, fog, persistent orders", () => {
  it("flow-field marches a unit around a blocked wall to the destination", () => {
    const { world, session } = makeWorld(17);
    for (let y = 8; y <= 16; y++) session.grid.blockRect(14, y, 1, 1);
    const unit = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "clubman",
      x: fxFromInt(10),
      y: fxFromInt(12),
    });
    enqueueCommand(world, {
      type: "move",
      tick: 0,
      playerId: 0,
      entityIds: [unit],
      x: fxFromInt(18),
      y: fxFromInt(12),
    });
    runUntil(
      world,
      () => Math.abs((world.entities.posX[unit] ?? 0) - fxFromInt(18)) < fxFromInt(1),
      400,
    );
    expect(world.entities.posX[unit] ?? 0).toBeGreaterThan(fxFromInt(16));
  });

  it("friendly 3-tile gates auto-open and block enemies", () => {
    const { world, session } = makeWorld(18);
    for (let x = 0; x < session.grid.width; x++) {
      if (x < 20 || x > 22) session.grid.blockRect(x, 30, 1, 1);
    }
    spawnCatalogBuilding(session, { owner: 0, contentId: "wall_gate", tileX: 20, tileY: 30 });
    const friend = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "clubman",
      x: fxFromInt(21),
      y: fxFromInt(28),
    });
    const enemy = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "clubman",
      x: fxFromInt(21),
      y: fxFromInt(27),
    });
    enqueueCommand(world, {
      type: "move",
      tick: 0,
      playerId: 0,
      entityIds: [friend],
      x: fxFromInt(21),
      y: fxFromInt(34),
    });
    enqueueCommand(world, {
      type: "move",
      tick: 0,
      playerId: 1,
      entityIds: [enemy],
      x: fxFromInt(21),
      y: fxFromInt(34),
    });
    for (let i = 0; i < 80; i++) step(world);
    expect(world.entities.posY[friend] ?? 0).toBeGreaterThan(fxFromInt(30));
    expect(world.entities.posY[enemy] ?? 0).toBeLessThan(fxFromInt(30));
  });

  it("lets locked teammates use one another’s gates without admitting an enemy", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const world = createSimWorld({ registry, seed: 181, playerCount: 3 });
    const session = attachCombatPathing(world, registry, { width: 96, height: 96, docs: loadDocs() });
    const lobby = defaultSkirmishLobbyConfig(registry, 181);
    lobby.lockTeams = true;
    lobby.slots[0]!.team = lobby.slots[1]!.team = 1;
    lobby.slots[2]!.team = 2;
    bindLobbyMatch(world, lobby);
    for (let x = 0; x < session.grid.width; x++) {
      if (x < 20 || x > 22) session.grid.blockRect(x, 30, 1, 1);
    }
    spawnCatalogBuilding(session, { owner: 0, contentId: "wall_gate", tileX: 20, tileY: 30 });
    const allied = spawnCatalogUnit(session, { owner: 1, contentId: "clubman", x: fxFromInt(21), y: fxFromInt(28) });
    const enemy = spawnCatalogUnit(session, { owner: 2, contentId: "clubman", x: fxFromInt(21), y: fxFromInt(25) });
    for (const [owner,id] of [[1, allied], [2,enemy]] as const) enqueueCommand(world, {
      type: "move", tick: 0, playerId: owner, entityIds: [id], x: fxFromInt(21), y: fxFromInt(34),
    });
    for (let i = 0; i < 100; i++) step(world);
    expect(world.entities.posY[allied]).toBeGreaterThan(fxFromInt(30));
    expect(world.entities.posY[enemy]).toBeLessThan(fxFromInt(30));
  });

  it("invalidates an ally’s cached route when a formerly friendly gate turns hostile", () => {
    const { registry, world, session } = makeWorld(182);
    const lobby = defaultSkirmishLobbyConfig(registry, 182);
    lobby.lockTeams = false;
    lobby.diplomacy = true;
    lobby.slots[0]!.team = lobby.slots[1]!.team = 1;
    lobby.slots[0]!.stance = lobby.slots[1]!.stance = "Ally";
    bindLobbyMatch(world, lobby);
    const gate = spawnCatalogBuilding(session, { owner: 0, contentId: "wall_gate", tileX: 20, tileY: 30 });
    expect(session.grid.isWalkable(21, 30, 1)).toBe(true);
    const version = session.grid.costVersion;
    session.grid.setGateOpen(gate, true);
    expect(session.grid.costVersion).toBe(version); // Presentation alone must not flush navigation caches.
    expect(setPlayerStance(world, 1, "Enemy")).toBe(true);
    expect(session.grid.costVersion).toBeGreaterThan(version);
    expect(session.grid.isWalkable(21, 30, 1)).toBe(false);
    expect(session.grid.isWalkable(21, 30, 0)).toBe(true);
  });

  it.each([2, 260])("allows worker work positions through allied gates after %s workers are present", (count) => {
    const { registry, world, session }=makeWorld(183);
    const lobby=defaultSkirmishLobbyConfig(registry,183);
    lobby.lockTeams=false;lobby.diplomacy=true;
    lobby.slots[0]!.team=lobby.slots[1]!.team=1;
    lobby.slots[0]!.stance=lobby.slots[1]!.stance="Ally";
    bindLobbyMatch(world,lobby);
    // Occupied tiles, not manual blockers, are the real worker connectivity input.
    for(let x=0;x<96;x++)world.match.occupied[30*96+x]=1;
    spawnCatalogBuilding(session,{owner:0,contentId:"wall_gate",tileX:20,tileY:30});
    const worker=spawnCatalogUnit(session,{owner:1,contentId:"civilian",x:fxFromInt(21),y:fxFromInt(28)});
    for(let i=1;i<count;i++)spawnCatalogUnit(session,{owner:1,contentId:"civilian",x:fxFromInt(1+i%18),y:fxFromInt(1+Math.floor(i/18))});
    const box={x:21,y:34,w:1,h:1};
    expect(workPoint(world,worker,box,false)).toBeDefined();
    expect(setPlayerStance(world,1,"Enemy")).toBe(true);
    expect(workPoint(world,worker,box,false)).toBeUndefined();
    expect(setPlayerStance(world,1,"Ally")).toBe(true);
    expect(workPoint(world,worker,box,false)).toBeDefined();
  });

  it("restores a saved diplomacy change before the first move through a reconstructed gate",()=>{
    const registry=DataRegistry.fromBundle(loadBundleFromDisk());
    const game=()=>{
      const lobby=defaultSkirmishLobbyConfig(registry,184);
      Object.assign(lobby,{mapSizeId:"tiny",mapTypeId:"great_plains",startAge:2,endAge:18,lockTeams:false,diplomacy:true});
      lobby.slots[0]!.team=lobby.slots[1]!.team=1;
      lobby.slots[0]!.stance=lobby.slots[1]!.stance="Ally";
      return createDawnRuntime(registry,184,2,{lobby});
    };
    const live=game();const {world,session}=live;
    for(let x=20;x<23;x++){world.match.occupied[30*96+x]=0;world.match.tiles[30*96+x]=Terrain.Grass;}
    const gate=spawnCatalogBuilding(session,{owner:0,contentId:"wall_gate",tileX:20,tileY:30});
    world.match.buildingComplete[gate]=1;
    world.buildings.buildProgress[gate]=fxFromInt(1);
    expect(session.grid.isWalkable(21,30,1)).toBe(true);
    expect(setPlayerStance(world,1,"Enemy")).toBe(true);
    // Ensure the save carries the changed stance, not the original lobby option.
    const saved=serializeSimWorld(world),history=saveHistory(live);
    const resumed=game();restoreDawnGame(resumed,saved,history);
    expect(resumed.session.grid.isWalkable(21,30,1)).toBe(false);
    expect(resumed.session.grid.isWalkable(21,30,0)).toBe(true);
    expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(world));
    for(let t=0;t<10;t++){stepDawnRuntime(live,"none");stepDawnRuntime(resumed,"none");}
    expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(world));
  });

  it("fog goes Unexplored -> Visible -> Shroud and Watchtower detects stealth", () => {
    const { world, session } = makeWorld(19);
    const scout = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "trail_scout",
      x: fxFromInt(8),
      y: fxFromInt(8),
    });
    stepStealthAndFog(world);
    expect(isTileVisible(world, 0, 8, 8)).toBe(true);
    expect(session.fog[0]?.[session.grid.index(8, 8)]).toBe(FOG_VISIBLE);

    world.entities.posX[scout] = fxFromInt(40);
    world.entities.posY[scout] = fxFromInt(40);
    stepStealthAndFog(world);
    expect(session.fog[0]?.[session.grid.index(8, 8)]).toBe(FOG_SHROUD);

    world.players.age[1] = 4;
    const tower = spawnCatalogBuilding(session, {
      owner: 0,
      contentId: "watchtower",
      tileX: 50,
      tileY: 50,
    });
    expect(tower).toBeGreaterThanOrEqual(0);
    const blade = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "merc_veiled_blade",
      x: fxFromInt(52),
      y: fxFromInt(51),
    });
    stepStealthAndFog(world);
    expect(isStealthed(session, blade)).toBe(false);
  });

  it("persistent orders march to the last target location and hold aggressive", () => {
    const { world, session } = makeWorld(20);
    const hunter = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "clubman",
      x: fxFromInt(10),
      y: fxFromInt(10),
    });
    const prey = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "civilian",
      x: fxFromInt(16),
      y: fxFromInt(10),
    });
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [hunter],
      targetId: prey,
      targetKind: "unit",
    });
    step(world);
    world.entities.alive[prey] = 0;
    runUntil(world, () => (session.persistHold[hunter] ?? 0) === 1, 200);
    expect(session.persistHold[hunter]).toBe(1);
    expect(world.entities.stance[hunter]).toBe(0);
  });

  it("replays pathing + combat bit-identically", () => {
    const run = (seed: number): number[] => {
      const { world, session } = makeWorld(seed);
      const a = spawnCatalogUnit(session, {
        owner: 0,
        contentId: "spiked_ram_cart",
        x: fxFromInt(22),
        y: fxFromInt(22),
      });
      const b = spawnCatalogUnit(session, {
        owner: 1,
        contentId: "rock_slinger",
        x: fxFromInt(24),
        y: fxFromInt(22),
      });
      enqueueCommand(world, {
        type: "attack",
        tick: 0,
        playerId: 0,
        entityIds: [a],
        targetId: b,
        targetKind: "unit",
      });
      enqueueCommand(world, {
        type: "attack",
        tick: 0,
        playerId: 1,
        entityIds: [b],
        targetId: a,
        targetKind: "unit",
      });
      for (let i = 0; i < 40; i++) step(world);
      return [
        world.entities.posX[a] ?? 0,
        world.entities.posY[a] ?? 0,
        world.entities.hp[a] ?? 0,
        world.entities.hp[b] ?? 0,
        world.entities.alive[a] ?? 0,
        world.entities.alive[b] ?? 0,
      ];
    };
    expect(run(99)).toEqual(run(99));
  });
});
