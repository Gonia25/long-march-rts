import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import {
  computeSimStateHash64,
  createSimWorld,
  fxFromInt,
  spawnBuilding,
  spawnEntity,
  spawnResourceSite,
  type SimWorld,
} from "../../src/sim";
import type { PlayerCommand } from "../../src/sim/types";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import {
  createMockChannelPair,
  decodeCommandBatch,
  decodePacket,
  decodeSignalBlob,
  encodeCommandBatch,
  encodePacket,
  encodeQr,
  encodeSignalBlob,
  generateRoomCode,
  LOCKSTEP_COMMAND_DELAY_TICKS,
  LOCKSTEP_HASH_INTERVAL_TICKS,
  LockstepSession,
  parseSdpToSignal,
  registerLockstepNet,
  signalToSdp,
} from "../../src/sim/net";
import type { PacketChannel } from "../../src/sim/net/transport";

const DATA_DIR = path.resolve(process.cwd(), "data");
const MATCH_MINUTES = 15;
const MATCH_TICKS = MATCH_MINUTES * 60 * SIM_TICK_HZ;

function loadBundleFromDisk(): DataBundleInput {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return bundle as unknown as DataBundleInput;
}

function setupWorld(registry: DataRegistry, seed: number): SimWorld {
  const world = createSimWorld({ seed, playerCount: 2, registry });
  const civilian = registry.unitsById.get("civilian");
  const clubman = registry.unitsById.get("clubman");
  const home = registry.buildingsById.get("home_base");
  if (civilian === undefined || clubman === undefined || home === undefined) {
    throw new Error("required Age 1 content missing from DataRegistry");
  }
  const start = registry.modes.game_modes.find((mode) => mode.id === "standard");
  if (start === undefined) throw new Error("standard mode missing");
  for (let p = 0; p < 2; p++) {
    world.players.age[p] = registry.ages[0]?.id ?? 1;
    world.players.popCap[p] = registry.modes.population_per_player_default;
    spawnBuilding(world, {
      owner: p,
      typeIndex: registry.buildings.findIndex((b) => b.id === "home_base"),
      tileX: 8 + p * 20,
      tileY: 8,
      hp: home.hp,
    });
    for (let i = 0; i < 4; i++) {
      spawnEntity(world, {
        owner: p,
        typeIndex: registry.units.findIndex((u) => u.id === "civilian"),
        kind: 0,
        x: fxFromInt(10 + p * 20 + i),
        y: fxFromInt(12),
        facing: 0,
        hp: civilian.hp,
      });
      spawnEntity(world, {
        owner: p,
        typeIndex: registry.units.findIndex((u) => u.id === "clubman"),
        kind: 0,
        x: fxFromInt(10 + p * 20 + i),
        y: fxFromInt(14),
        facing: 0,
        hp: clubman.hp,
      });
    }
  }
  const food = registry.resources.types.findIndex((r) => r.id === "food");
  spawnResourceSite(world, {
    resourceIndex: food < 0 ? 0 : food,
    tileX: 16,
    tileY: 16,
    remaining: registry.resources.types[food < 0 ? 0 : food]?.site_capacity ?? 0,
  });
  return world;
}

function applyCommands(world: SimWorld, commands: readonly PlayerCommand[]): void {
  for (const command of commands) {
    switch (command.type) {
      case "move":
      case "attackMove":
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          world.entities.orderType[id] = command.type === "move" ? 1 : 2;
          world.entities.orderX[id] = command.x;
          world.entities.orderY[id] = command.y;
        }
        break;
      case "stop":
      case "holdPosition":
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          world.entities.orderType[id] = 0;
        }
        break;
      case "gather":
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          world.entities.orderType[id] = 10;
          world.entities.orderTarget[id] = command.siteId;
        }
        break;
      default:
        break;
    }
  }
}

function stepWorld(world: SimWorld): void {
  const e = world.entities;
  for (let i = 0; i < e.count; i++) {
    if ((e.alive[i] ?? 0) !== 1) continue;
    const tx = e.orderX[i] ?? 0;
    const ty = e.orderY[i] ?? 0;
    const x = e.posX[i] ?? 0;
    const y = e.posY[i] ?? 0;
    if ((e.orderType[i] ?? 0) !== 0) {
      if (x < tx) e.posX[i] = x + 1;
      else if (x > tx) e.posX[i] = x - 1;
      if (y < ty) e.posY[i] = y + 1;
      else if (y > ty) e.posY[i] = y - 1;
    }
  }
  world.rng.nextU32();
  world.tick += 1;
}

function issueScriptedCommand(
  session: LockstepSession,
  world: SimWorld,
  playerId: number,
  tick: number,
): void {
  const ids: number[] = [];
  for (let i = 0; i < world.entities.count; i++) {
    if ((world.entities.alive[i] ?? 0) === 1 && (world.entities.owner[i] ?? 0) === playerId) {
      ids.push(i);
    }
  }
  if (ids.length === 0) return;
  const phase = tick % 40;
  if (phase === 0) {
    session.submitLocalCommand({
      type: "move",
      tick,
      playerId,
      entityIds: ids.slice(0, 2),
      x: fxFromInt(12 + (tick % 17)),
      y: fxFromInt(10 + (tick % 13)),
    });
  } else if (phase === 10) {
    session.submitLocalCommand({
      type: "attackMove",
      tick,
      playerId,
      entityIds: ids.slice(2, 4),
      x: fxFromInt(18 + playerId * 4),
      y: fxFromInt(20),
    });
  } else if (phase === 20) {
    session.submitLocalCommand({
      type: "gather",
      tick,
      playerId,
      entityIds: ids.slice(0, 1),
      siteId: 0,
    });
  } else if (phase === 30) {
    session.submitLocalCommand({
      type: "stop",
      tick,
      playerId,
      entityIds: ids.slice(0, 2),
    });
  }
}

function startPair(
  channelA: PacketChannel,
  channelB: PacketChannel,
  seed: number,
): { a: LockstepSession; b: LockstepSession } {
  const a = new LockstepSession({
    localPlayerId: 0,
    playerCount: 2,
    seed,
    channel: channelA,
  });
  const b = new LockstepSession({
    localPlayerId: 1,
    playerCount: 2,
    seed,
    channel: channelB,
  });
  a.start();
  b.start();
  return { a, b };
}

function advanceLockstepTick(
  pairPump: () => void,
  a: LockstepSession,
  b: LockstepSession,
  worldA: SimWorld,
  worldB: SimWorld,
): void {
  for (let guard = 0; guard < 64; guard++) {
    pairPump();
    const readyA = a.takeReadyCommands();
    const readyB = b.takeReadyCommands();
    if (readyA !== undefined && readyB !== undefined) {
      expect(readyA.tick).toBe(readyB.tick);
      expect(readyA.commands).toEqual(readyB.commands);
      applyCommands(worldA, readyA.commands);
      applyCommands(worldB, readyB.commands);
      stepWorld(worldA);
      stepWorld(worldB);
      const confirmed = readyA.tick + 1;
      if (confirmed > 0 && confirmed % LOCKSTEP_HASH_INTERVAL_TICKS === 0) {
        a.confirmTick(readyA.tick, computeSimStateHash64(worldA));
        b.confirmTick(readyB.tick, computeSimStateHash64(worldB));
      } else {
        a.confirmTick(readyA.tick);
        b.confirmTick(readyB.tick);
      }
      return;
    }
  }
  throw new Error(
    `lockstep stalled at ticks ${a.getNextSimTick()} / ${b.getNextSimTick()} phases ${a.getPhase()} / ${b.getPhase()}`,
  );
}

describe("lockstep codec and signaling", () => {
  it("round-trips every PlayerCommand type in a compact batch", () => {
    const commands: PlayerCommand[] = [
      { type: "move", tick: 4, playerId: 0, entityIds: [1, 2], x: fxFromInt(3), y: fxFromInt(5) },
      { type: "attack", tick: 4, playerId: 1, entityIds: [3], targetId: 9, targetKind: "unit" },
      { type: "attackMove", tick: 5, playerId: 0, entityIds: [1], x: fxFromInt(8), y: fxFromInt(2) },
      { type: "gather", tick: 5, playerId: 0, entityIds: [0], siteId: 4 },
      {
        type: "build",
        tick: 6,
        playerId: 1,
        entityIds: [0],
        buildingId: "dwelling",
        x: fxFromInt(7),
        y: fxFromInt(7),
      },
      { type: "repair", tick: 6, playerId: 0, entityIds: [0], buildingSlot: 1 },
      { type: "populate", tick: 6, playerId: 0, entityIds: [0], buildingSlot: 0 },
      { type: "stop", tick: 7, playerId: 1, entityIds: [3, 4] },
      { type: "holdPosition", tick: 7, playerId: 1, entityIds: [3] },
      { type: "train", tick: 8, playerId: 0, buildingSlot: 0, unitId: "clubman" },
      { type: "research", tick: 8, playerId: 0, buildingSlot: 0, techId: "tech_a1_eco" },
      { type: "ageUp", tick: 9, playerId: 1, buildingSlot: 0 },
      { type: "rally", tick: 9, playerId: 1, buildingSlot: 0, x: fxFromInt(1), y: fxFromInt(2) },
      { type: "stance", tick: 10, playerId: 0, entityIds: [2], stance: "hold" },
      { type: "cancelLast", tick: 11, playerId: 0, buildingSlot: 2, expectedLength: 3 },
      { type: "deliver", tick: 11, playerId: 0, entityIds: [1, 2, 5], buildingSlot: 3 },
    ];
    expect(decodeCommandBatch(encodeCommandBatch(commands))).toEqual(commands);
    const packet = encodePacket({
      kind: 2,
      executeTick: 12,
      playerId: 0,
      commands,
    });
    const decoded = decodePacket(packet);
    expect(decoded.kind).toBe(2);
  });

  it("encodes copy-paste signaling blobs and QR matrices", () => {
    const room = generateRoomCode(Uint8Array.of(1, 2, 3, 4, 5));
    expect(room).toHaveLength(6);
    const sdp = [
      "v=0",
      "a=ice-ufrag:abcd",
      "a=ice-pwd:passwordpasswordpasswor",
      "a=fingerprint:sha-256 AA:BB",
      "a=setup:actpass",
      "a=sctp-port:5000",
      "a=candidate:1 1 UDP 2122252543 192.168.0.2 54400 typ host",
    ].join("\n");
    const signal = parseSdpToSignal(sdp, "offer", room);
    const blob = encodeSignalBlob(signal);
    expect(decodeSignalBlob(blob).iceUfrag).toBe("abcd");
    expect(signalToSdp(signal)).toContain("a=ice-ufrag:abcd");
    const qr = encodeQr(blob);
    expect(qr.size).toBeGreaterThanOrEqual(21);
  });

  it("registerLockstepNet exposes LockstepSession and WebRTCTransport", () => {
    const api = registerLockstepNet();
    expect(api.commandDelayTicks).toBe(LOCKSTEP_COMMAND_DELAY_TICKS);
    expect(api.hashIntervalTicks).toBe(LOCKSTEP_HASH_INTERVAL_TICKS);
    expect(api.LockstepSession).toBe(LockstepSession);
    expect(api.WebRTCTransport).toBeDefined();
  });
});

describe("2-tick lockstep session", () => {
  it("delays local commands by the BUILD_PLAN 2-tick buffer", () => {
    const pair = createMockChannelPair();
    const { a, b } = startPair(pair.a, pair.b, 99);
    const scheduled = a.submitLocalCommand({
      type: "stop",
      tick: 0,
      playerId: 0,
      entityIds: [1],
    });
    expect(scheduled.tick).toBe(LOCKSTEP_COMMAND_DELAY_TICKS);
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const worldA = setupWorld(registry, 99);
    const worldB = setupWorld(registry, 99);
    for (let i = 0; i < LOCKSTEP_COMMAND_DELAY_TICKS; i++) {
      advanceLockstepTick(pair.pump, a, b, worldA, worldB);
    }
    pair.pump();
    const readyA = a.takeReadyCommands();
    const readyB = b.takeReadyCommands();
    expect(readyA?.tick).toBe(LOCKSTEP_COMMAND_DELAY_TICKS);
    expect(readyA?.commands.some((c) => c.type === "stop")).toBe(true);
    expect(readyB?.commands.some((c) => c.type === "stop")).toBe(true);
    void b;
  });

  it("delivers an order submitted after the previous tick, including while waiting", () => {
    const pair = createMockChannelPair();
    const { a, b } = startPair(pair.a, pair.b, 99);
    for (let tick = 0; tick < 4; tick++) {
      a.takeReadyCommands(); b.takeReadyCommands();
      expect(a.takeReadyCommands()?.tick).toBe(tick);
      expect(b.takeReadyCommands()?.tick).toBe(tick);
      a.confirmTick(tick); b.confirmTick(tick);
    }
    const first = a.submitLocalCommand({type:"stop",tick:0,playerId:0,entityIds:[1]});
    expect(first.tick).toBe(6);
    a.takeReadyCommands();
    const second = a.submitLocalCommand({type:"stop",tick:0,playerId:0,entityIds:[2]});
    expect(second.tick).toBe(7);
    for (let tick = 4; tick <= 7; tick++) {
      a.takeReadyCommands(); b.takeReadyCommands();
      const left = a.takeReadyCommands(), right = b.takeReadyCommands();
      expect(left).toEqual(right);
      expect(left?.commands).toEqual(tick === 6 ? [first] : tick === 7 ? [second] : []);
      a.confirmTick(tick); b.confirmTick(tick);
    }
  });

  it("retains queued commands across delayed replacement handshake and ignores stale transport closure",()=>{
    const old=createMockChannelPair();
    const {a,b}=startPair(old.a,old.b,31);
    a.takeReadyCommands();b.takeReadyCommands();
    expect(a.takeReadyCommands()?.tick).toBe(0);
    expect(b.takeReadyCommands()?.tick).toBe(0);
    a.confirmTick(0);b.confirmTick(0);
    a.notifyDisconnected();b.notifyDisconnected();
    const queued=a.submitLocalCommand({type:"stop",tick:0,playerId:0,entityIds:[6]});
    const replacement=createMockChannelPair({delayPumps:1});
    a.reconnect(replacement.a);b.reconnect(replacement.b);
    a.resume();b.resume();
    expect(a.getPhase()).toBe("reconnecting");
    for(let i=0;i<8;i++)replacement.pump();
    expect(a.isPaused()).toBe(false);expect(b.isPaused()).toBe(false);
    old.close();
    expect(a.isPaused()).toBe(false);expect(b.isPaused()).toBe(false);
    for(let tick=1;tick<=queued.tick;tick++){
      a.takeReadyCommands();b.takeReadyCommands();replacement.pump();replacement.pump();
      const left=a.takeReadyCommands(),right=b.takeReadyCommands();
      expect(left).toEqual(right);expect(left?.tick).toBe(tick);
      expect(left?.commands).toEqual(tick===queued.tick?[queued]:[]);
      a.confirmTick(tick);b.confirmTick(tick);
    }
  });

  it("seals one immutable local batch per tick across a long idle lockstep stream",()=>{
    const pair=createMockChannelPair();
    let aTurns=0,bTurns=0;
    const aSend=pair.a.send.bind(pair.a),bSend=pair.b.send.bind(pair.b);
    pair.a.send=bytes=>{if(decodePacket(bytes).kind===2)aTurns++;aSend(bytes);};
    pair.b.send=bytes=>{if(decodePacket(bytes).kind===2)bTurns++;bSend(bytes);};
    const {a,b}=startPair(pair.a,pair.b,19);
    for(let tick=0;tick<2000;tick++){
      a.takeReadyCommands();b.takeReadyCommands();
      expect(a.takeReadyCommands()?.tick).toBe(tick);
      expect(b.takeReadyCommands()?.tick).toBe(tick);
      a.confirmTick(tick);b.confirmTick(tick);
    }
    expect(aTurns).toBe(2000+LOCKSTEP_COMMAND_DELAY_TICKS);
    expect(bTurns).toBe(aTurns);
  });

  it("rejects a future solo-only order before queuing or emitting protocol 1 bytes",()=>{
    const patrol={type:"patrol",tick:0,playerId:0,entityIds:[6],x:fxFromInt(4),y:fxFromInt(8)} as unknown as PlayerCommand;
    expect(()=>encodeCommandBatch([patrol])).toThrow(/unavailable in online protocol 1/);
    const pair=createMockChannelPair(),{a,b}=startPair(pair.a,pair.b,19);
    expect(()=>a.submitLocalCommand(patrol)).toThrow(/unavailable in online protocol 1/);
    const move=a.submitLocalCommand({type:"move",tick:0,playerId:0,entityIds:[6],x:fxFromInt(4),y:fxFromInt(8)});
    for(let tick=0;tick<=move.tick;tick++){
      a.takeReadyCommands();b.takeReadyCommands();
      expect(a.takeReadyCommands()).toEqual(b.takeReadyCommands());
      expect(a.takeReadyCommands()?.commands).toEqual(tick===move.tick?[move]:[]);
      a.confirmTick(tick);b.confirmTick(tick);
    }
  });

  it("detects a hash desync within the 20-tick verification window", () => {
    const pair = createMockChannelPair();
    const seed = 7;
    const { a, b } = startPair(pair.a, pair.b, seed);
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const worldA = setupWorld(registry, seed);
    const worldB = setupWorld(registry, seed);
    for (let i = 0; i < LOCKSTEP_HASH_INTERVAL_TICKS; i++) {
      if (i === 5) worldB.entities.hp[0] = (worldB.entities.hp[0] ?? 0) - 1;
      advanceLockstepTick(pair.pump, a, b, worldA, worldB);
    }
    pair.pump();
    expect(a.getDesyncCount() + b.getDesyncCount()).toBeGreaterThan(0);
    const diag = a.getDesyncDiagnostics() ?? b.getDesyncDiagnostics();
    expect(diag?.summary).toMatch(/Desync at tick/);
    expect(a.getPhase() === "desync" || b.getPhase() === "desync").toBe(true);
  });

  it("does not turn a confirmed desync into a resumable transport disconnect",()=>{
    const pair=createMockChannelPair(),{a,b}=startPair(pair.a,pair.b,19);
    for(let tick=0;tick<LOCKSTEP_HASH_INTERVAL_TICKS;tick++){
      a.takeReadyCommands();b.takeReadyCommands();
      expect(a.takeReadyCommands()?.tick).toBe(tick);
      expect(b.takeReadyCommands()?.tick).toBe(tick);
      a.confirmTick(tick,1n);b.confirmTick(tick,2n);
    }
    const divergent=[a,b].filter(s=>s.getPhase()==="desync");
    expect(divergent.length).toBeGreaterThan(0);
    for(const s of divergent)s.pause();
    pair.a.send(encodePacket({kind:4,playerId:0,reason:1}));
    pair.b.send(encodePacket({kind:5,playerId:1}));
    pair.close();
    const replacement=createMockChannelPair();
    a.reconnect(replacement.a);b.reconnect(replacement.b);
    for(const s of divergent){
      s.start();s.resume();
      expect(s.getPhase()).toBe("desync");expect(s.getPauseReason()).toBe("desync");
      expect(s.takeReadyCommands()).toBeUndefined();expect(s.getDesyncDiagnostics()).toBeDefined();
    }
  });

  it("pauses on disconnect and resumes after reconnect with retained turns", () => {
    const pair = createMockChannelPair();
    const seed = 11;
    const { a, b } = startPair(pair.a, pair.b, seed);
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const worldA = setupWorld(registry, seed);
    const worldB = setupWorld(registry, seed);
    for (let i = 0; i < 8; i++) {
      advanceLockstepTick(pair.pump, a, b, worldA, worldB);
    }
    pair.close();
    expect(a.getPhase()).toBe("disconnected");
    expect(b.getPhase()).toBe("disconnected");
    const next = createMockChannelPair();
    a.reconnect(next.a);
    b.reconnect(next.b);
    next.pump();
    expect(a.isPaused()).toBe(false);
    expect(b.isPaused()).toBe(false);
    for (let i = 0; i < 6; i++) {
      advanceLockstepTick(next.pump, a, b, worldA, worldB);
    }
    expect(computeSimStateHash64(worldA)).toBe(computeSimStateHash64(worldB));
    expect(a.getDesyncCount()).toBe(0);
  });
});

describe("15-minute lockstep match", () => {
  it(
    "plays a 15-minute match between two peers over a mock packet channel with 0 desyncs",
    async () => {
      const registry = DataRegistry.fromBundle(loadBundleFromDisk());
      const seed = 20261230;
      const pair = createMockChannelPair({ delayPumps: 1 });
      const { a, b } = startPair(pair.a, pair.b, seed);
      const worldA = setupWorld(registry, seed);
      const worldB = setupWorld(registry, seed);
      expect(computeSimStateHash64(worldA)).toBe(computeSimStateHash64(worldB));

      for (let tick = 0; tick < MATCH_TICKS; tick++) {
        issueScriptedCommand(a, worldA, 0, tick);
        issueScriptedCommand(b, worldB, 1, tick);
        advanceLockstepTick(pair.pump, a, b, worldA, worldB);
        if (tick % 200 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
      }

      pair.pump();
      pair.pump();
      expect(worldA.tick).toBe(MATCH_TICKS);
      expect(worldB.tick).toBe(MATCH_TICKS);
      expect(a.getDesyncCount()).toBe(0);
      expect(b.getDesyncCount()).toBe(0);
      expect(a.getDesyncDiagnostics()).toBeUndefined();
      expect(b.getDesyncDiagnostics()).toBeUndefined();
      expect(computeSimStateHash64(worldA)).toBe(computeSimStateHash64(worldB));
      expect(a.getHashCheckCount()).toBeGreaterThanOrEqual(MATCH_TICKS / LOCKSTEP_HASH_INTERVAL_TICKS);
      expect(registry.modes.population_per_player_default).toBe(
        JSON.parse(readFileSync(path.join(DATA_DIR, "modes.json"), "utf8")).population_per_player_default,
      );
    },
    300_000,
  );
});
