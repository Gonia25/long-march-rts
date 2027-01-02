import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { createDawnRuntime, stepDawnRuntime, restoreDawnGame, saveHistory } from "../../src/sim/simWorker";
import { computeSimStateHash64, enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";
import { compactLobby } from "../../src/sim/serialization/lobbySettings";
import { DuelCapture, DuelReader, readDuel } from "../../src/sim/serialization/duelTape";
import { hearthDuel } from "../../src/ui/screens/hearthDuel";
import { getLobbyMatch } from "../../src/sim/serialization/matchRules";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);
const lobby=compactLobby(hearthDuel(registry));
function game(){
  return createDawnRuntime(registry,lobby.seed,2,{lobby,mapSize:lobby.mapSizeId,mapType:lobby.mapTypeId});
}

describe("Local Hearth duel recordings",()=>{
  it("preserves order latency, pending commands and a manual save boundary",()=>{
    let live=game();
    let tape=DuelCapture.begin(getLobbyMatch(live.world)?.config,0)!;
    for(let i=0;i<190;i++){
      if(i===41)enqueueCommand(live.world,{type:"move",tick:33,playerId:0,entityIds:[0],x:28*65536,y:44*65536});
      if(i===55)enqueueCommand(live.world,{type:"holdPosition",tick:108,playerId:0,entityIds:[0]});
      if(i===80){
        const fresh=game();
        restoreDawnGame(fresh,serializeSimWorld(live.world),saveHistory(live));
        tape=DuelCapture.begin(lobby,i,tape.serialize(i))!;
        live=fresh;
      }
      stepDawnRuntime(live,"opponent","normal",tape.capture);
    }
    const hash=computeSimStateHash64(live.world).toString();
    const saved=tape.serialize(live.world.tick,hash)!;
    const replay=readDuel(saved);
    expect(replay.commands.filter(c=>c.playerId===0).map(c=>c.tick)).toEqual([41,108]);
    expect(replay.commands.some(c=>c.playerId===1)).toBe(true);
    const reader=new DuelReader(replay,saved.late);
    const view=game();
    for(let i=0;i<replay.header.durationTicks;i++){
      reader.enqueue(view.world);
      stepDawnRuntime(view,"none");
    }
    expect(computeSimStateHash64(view.world).toString()).toEqual(saved.finalState);
  });
  it("declines partial, unrelated and non-duel history without blocking a save",()=>{
    const capture=DuelCapture.begin(lobby,0)!;
    expect(DuelCapture.begin({...lobby,tribute:true},0)).toBeUndefined();
    expect(DuelCapture.begin(lobby,12)).toBeUndefined();
    const recording=capture.serialize(12)!;
    expect(DuelCapture.begin(lobby,12,{...recording,late:[7,7]})).toBeUndefined();
    expect(DuelCapture.begin({...lobby,seed:lobby.seed+1},12,recording)).toBeUndefined();
    expect(DuelCapture.begin(lobby,13,recording)).toBeUndefined();
  });
});

it("loads the packaged River Valley raid with nine troops and a playable prefix",async()=>{
  const {fordCheckpoint,riverRecording}=await import("../../src/ui/riverBattle");
  const recording=riverRecording();
  const saved=await fordCheckpoint();
  expect(saved.tick).toBe(5460);
  expect(saved.groups?.[0]).toHaveLength(9);
  const data=readDuel(recording);
  const prefix=readDuel(saved.history!.recording!);
  expect(prefix.header.durationTicks).toBe(saved.tick);
  expect(prefix.commands).toEqual(data.commands.filter(o=>o.tick<saved.tick));
  const resumed=createDawnRuntime(registry,saved.lobby.seed,2,
    {lobby:saved.lobby,mapSize:saved.lobby.mapSizeId,mapType:saved.lobby.mapTypeId});
  restoreDawnGame(resumed,saved.binary,saved.history);
  expect(computeSimStateHash64(resumed.world).toString()).toBe("11729040168175928882");
  expect(()=>readDuel({...recording,late:[data.commands.length+1,0]})).toThrow();
});

it("snapshots a planned order without touching play, and runs it once from the saved copy",async()=>{
  const {PlanOrders}=await import("../../src/ui/battlePlan");
  const {saveWithPlan}=await import("../../src/sim/simWorker");
  const original=game(),fork=game();
  for(let n=0;n<10;n++)stepDawnRuntime(original,"none");
  const standing=computeSimStateHash64(original.world);
  const batch=new PlanOrders();
  batch.add([{type:"move",tick:10,playerId:0,entityIds:[3],x:20*65536,y:44*65536}]);
  batch.add([{type:"holdPosition",tick:10,playerId:0,entityIds:[2]},{type:"stop",tick:10,playerId:0,entityIds:[4]}]);
  expect(batch.reserved()).toEqual(new Set([2,3,4]));
  batch.undo();
  expect(batch.reserved()).toEqual(new Set([3]));
  const save=saveWithPlan(original.world,batch.queue);
  expect(computeSimStateHash64(original.world)).toBe(standing);
  restoreDawnGame(fork,save,saveHistory(original));
  expect(fork.world.commandQueue.commands).toEqual(batch.queue);
  for(const order of batch.take())enqueueCommand(original.world,order);
  expect(batch.count).toBe(0);
  expect(batch.queue).toHaveLength(0);
  for(let n=0;n<10;n++){
    stepDawnRuntime(original,"none");
    stepDawnRuntime(fork,"none");
  }
  expect(computeSimStateHash64(fork.world)).toBe(computeSimStateHash64(original.world));
});

it("plays the exact immutable packaged recording to its author's hash from cold and checkpoint views",async()=>{
  const {fordCheckpoint,riverRecording,isPackagedRiverRecording}=await import("../../src/ui/riverBattle");
  const {createDuelPlaybackRuntime}=await import("../../src/ui/duelPlayback");
  const {isHistoricalRiverViewer}=await import("../../src/sim/pathing/historicalRiverReplay");
  const {duelFingerprint}=await import("../../src/sim/serialization/duelTape");
  const tape=riverRecording(),saved=await fordCheckpoint(),replay=readDuel(tape);
  expect(isPackagedRiverRecording({...tape,bytes:tape.bytes.slice(0),late:[...tape.late]})).toBe(true);
  expect(tape.finalState).toBe("14879139127015413077");
  for(const fromSave of [false,true]){
    const view=createDuelPlaybackRuntime(registry,tape,replay.header);
    expect(isHistoricalRiverViewer(view.world)).toBe(true);
    const reader=new DuelReader(replay,tape.late);
    if(fromSave){restoreDawnGame(view,saved.binary,saved.history);reader.resumeAt(saved.tick);}
    for(;view.world.tick<replay.header.durationTicks;){
      if(view.world.tick===saved.tick)expect(duelFingerprint(view.world)).toBe("11729040168175928882");
      reader.enqueue(view.world);stepDawnRuntime(view,"none");
    }
    expect(duelFingerprint(view.world)).toBe("14879139127015413077");
  }
});

it("never applies packaged replay compatibility to other bytes or an ordinary same-seed saved game",async()=>{
  const {fordCheckpoint,riverRecording,isPackagedRiverRecording}=await import("../../src/ui/riverBattle");
  const {createDuelPlaybackRuntime}=await import("../../src/ui/duelPlayback");
  const {isHistoricalRiverViewer}=await import("../../src/sim/pathing/historicalRiverReplay");
  const {duelFingerprint}=await import("../../src/sim/serialization/duelTape");
  const tape=riverRecording(),saved=await fordCheckpoint(),replay=readDuel(tape);
  const changed=tape.bytes.slice(0);const data=new Uint8Array(changed);data[data.length-1]=data[data.length-1]!^1;
  expect(isPackagedRiverRecording({...tape,bytes:changed})).toBe(false);
  expect(isPackagedRiverRecording({...tape,finalState:"other"})).toBe(false);
  expect(isPackagedRiverRecording({...tape,late:[0,0]})).toBe(false);
  const unrelated=new DuelCapture(saved.lobby).serialize(4,"unrelated")!;
  expect(new DataView(unrelated.bytes).getUint16(4,true)).toBe(2);
  expect(isPackagedRiverRecording(unrelated)).toBe(false);
  expect(isHistoricalRiverViewer(createDuelPlaybackRuntime(registry,unrelated,readDuel(unrelated).header).world)).toBe(false);
  const live=createDawnRuntime(registry,saved.lobby.seed,2,{lobby:saved.lobby,mapSize:saved.lobby.mapSizeId,mapType:saved.lobby.mapTypeId,mapLayoutVersion:1});
  restoreDawnGame(live,saved.binary,saved.history);
  expect(isHistoricalRiverViewer(live.world)).toBe(false);
  const reader=new DuelReader(replay,tape.late);reader.resumeAt(saved.tick);
  while(live.world.tick<replay.header.durationTicks){reader.enqueue(live.world);stepDawnRuntime(live,"none");}
  // Ordinary live continuation retains existing current rules; only the
  // viewer of the exact archived original receives its author-era rules.
  expect(duelFingerprint(live.world)).toBe("4796774246448273067");
  const fresh=createDawnRuntime(registry,lobby.seed,2,{lobby});
  expect(isHistoricalRiverViewer(fresh.world)).toBe(false);
});
