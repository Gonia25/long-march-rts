import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {defaultSkirmishLobbyConfig,compactLobby} from '../../src/sim/serialization/lobbySettings';
import {lobbyConfigFromSetup,usesCrowdNavigationRules,usesStableCrowdNavigationRules,usesCrowdRecoveryRules} from '../../src/sim/serialization/matchRules';
import {encodeReplay,decodeReplay} from '../../src/sim/serialization/replay';
import {DuelCapture,readDuel,DuelReader} from '../../src/sim/serialization/duelTape';
import {chooseDuelArchive} from '../../src/ui/duelArchive';
import {hearthDuel} from '../../src/ui/screens/hearthDuel';
import {createDawnRuntime,stepDawnRuntime,restoreDawnGame,saveHistory} from '../../src/sim/simWorker';
import {serializeSimWorld,computeSimStateHash64,enqueueCommand} from '../../src/sim/worldState';
import type {PlayerCommand} from '../../src/sim/types';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
function setup(marked:boolean){const l=compactLobby(defaultSkirmishLobbyConfig(registry,13579));l.mapSizeId='tiny';l.startAge=l.endAge=1;l.tribute=l.diplomacy=false;if(marked)l.crowdNavigationVersion=1;return l;}
const order:PlayerCommand={type:'move',tick:0,playerId:0,entityIds:[0,1,2],x:20*65536,y:44*65536};
const home:PlayerCommand={type:'autoGather',tick:1,playerId:0,buildingSlot:0,enabled:true};
describe('separate versioned crowd-navigation reader',()=>{
 it('never infers the rule from older setup or old binary defaults, only explicit fresh activation',()=>{
  const old=setup(false),active=setup(true);expect(hearthDuel(registry).crowdNavigationVersion).toBe(3);
  expect(lobbyConfigFromSetup(registry,old).crowdNavigationVersion).toBeUndefined();
  expect(lobbyConfigFromSetup(registry,active).crowdNavigationVersion).toBe(1);
  const missingHome={...active};delete missingHome.homeOrdersVersion;expect(()=>lobbyConfigFromSetup(registry,missingHome)).toThrow(/crowd navigation version/i);
  expect(()=>lobbyConfigFromSetup(registry,{...active,crowdNavigationVersion:4 as any})).toThrow(/crowd navigation version/i);
  const a=createDawnRuntime(registry,old.seed,2,{lobby:old}),b=createDawnRuntime(registry,active.seed,2,{lobby:active});
  expect(usesCrowdNavigationRules(a.world)).toBe(false);expect(usesCrowdNavigationRules(b.world)).toBe(true);
  const stable={...active,crowdNavigationVersion:2 as const},recovery={...active,crowdNavigationVersion:3 as const};
  const c=createDawnRuntime(registry,stable.seed,2,{lobby:stable}),d=createDawnRuntime(registry,recovery.seed,2,{lobby:recovery});
  expect(usesStableCrowdNavigationRules(c.world)).toBe(true);expect(usesCrowdRecoveryRules(c.world)).toBe(false);expect(usesCrowdRecoveryRules(d.world)).toBe(true);
 });
 it('retains existing v6 format and explicitly encodes v7; rejects falsely downgraded or malformed records',()=>{
  const old=setup(false),active=setup(true),header={seed:old.seed,playerCount:2,mapTypeId:old.mapTypeId,mapSizeId:old.mapSizeId,popCap:old.populationCap,durationTicks:2};
  const prior=encodeReplay({header:{...header,lobby:old},commands:[order,home]});expect(new DataView(prior).getUint16(4,true)).toBe(6);expect(decodeReplay(prior).header.lobby?.crowdNavigationVersion).toBeUndefined();
  expect(new Uint8Array(encodeReplay(decodeReplay(prior)))).toEqual(new Uint8Array(prior));
  const current=encodeReplay({header:{...header,lobby:active},commands:[order,home]});expect(new DataView(current).getUint16(4,true)).toBe(7);expect(decodeReplay(current).commands).toEqual([order,home]);expect(decodeReplay(current).header.lobby?.crowdNavigationVersion).toBe(1);
  const stable={...active,crowdNavigationVersion:2 as const};const fresh=encodeReplay({header:{...header,lobby:stable},commands:[order,home]});expect(new DataView(fresh).getUint16(4,true)).toBe(8);expect(decodeReplay(fresh).header.lobby?.crowdNavigationVersion).toBe(2);expect(new Uint8Array(encodeReplay(decodeReplay(current)))).toEqual(new Uint8Array(current));
  const recovered={...active,crowdNavigationVersion:3 as const};const newest=encodeReplay({header:{...header,lobby:recovered},commands:[order,home]});expect(new DataView(newest).getUint16(4,true)).toBe(9);expect(decodeReplay(newest).header.lobby?.crowdNavigationVersion).toBe(3);expect(new Uint8Array(encodeReplay(decodeReplay(fresh)))).toEqual(new Uint8Array(fresh));
  const downgradedNewest=newest.slice(0);new DataView(downgradedNewest).setUint16(4,8,true);expect(()=>decodeReplay(downgradedNewest)).toThrow(/crowd navigation replay version/i);
  const upgradedOlder=fresh.slice(0);new DataView(upgradedOlder).setUint16(4,9,true);expect(()=>decodeReplay(upgradedOlder)).toThrow(/crowd navigation replay version/i);
  const downgraded=fresh.slice(0);new DataView(downgraded).setUint16(4,7,true);expect(()=>decodeReplay(downgraded)).toThrow(/crowd navigation replay version/i);
  const upgraded=current.slice(0);new DataView(upgraded).setUint16(4,8,true);expect(()=>decodeReplay(upgraded)).toThrow(/crowd navigation replay version/i);
  const fake=current.slice(0);new DataView(fake).setUint16(4,6,true);expect(()=>decodeReplay(fake)).toThrow(/crowd navigation replay version/i);
  const mislabel=prior.slice(0);new DataView(mislabel).setUint16(4,7,true);expect(()=>decodeReplay(mislabel)).toThrow(/crowd navigation rules/i);
  const missingHome={...active};delete missingHome.homeOrdersVersion;expect(()=>encodeReplay({header:{...header,lobby:missingHome},commands:[order]})).toThrow(/crowd navigation version/i);
 });
 it('retains old archive and rejects cross-rule continuation',()=>{
  const old=setup(false),current=setup(true),a=new DuelCapture(old).serialize(4,'old')!,b=new DuelCapture(current).serialize(4,'new')!;
  expect(new DataView(a.bytes).getUint16(4,true)).toBe(6);expect(new DataView(b.bytes).getUint16(4,true)).toBe(7);
  expect(chooseDuelArchive(undefined,[{tape:a,savedAt:1},{tape:b,savedAt:2}])).toBe(b);
  const stable={...current,crowdNavigationVersion:2 as const},fresh={...current,crowdNavigationVersion:3 as const},v8=new DuelCapture(stable).serialize(4,'v8')!,v9=new DuelCapture(fresh).serialize(4,'v9')!;
  expect(new DataView(v8.bytes).getUint16(4,true)).toBe(8);expect(new DataView(v9.bytes).getUint16(4,true)).toBe(9);
  expect(DuelCapture.begin(stable,4,v9)).toBeUndefined();expect(DuelCapture.begin(fresh,4,v8)).toBeUndefined();expect(chooseDuelArchive(undefined,[{tape:v8,savedAt:2},{tape:v9,savedAt:3}])).toBe(v9);
  expect(DuelCapture.begin(old,4,b)).toBeUndefined();expect(DuelCapture.begin(current,4,a)).toBeUndefined();expect(DuelCapture.begin(current,4,b)).toBeDefined();
 });
 it.each([1,2,3] as const)('preserves actual marked snapshot and replay across cold restore and independent native playback v%s',(version)=>{
  const lobby=setup(true);lobby.crowdNavigationVersion=version;const live=createDawnRuntime(registry,lobby.seed,2,{lobby}),capture=DuelCapture.begin(lobby,0)!;
  expect(enqueueCommand(live.world,order).ok).toBe(true);
  for(let i=0;i<80;i++)stepDawnRuntime(live,'none','normal',capture.capture);
  const recovered=createDawnRuntime(registry,lobby.seed,2,{lobby});restoreDawnGame(recovered,serializeSimWorld(live.world),saveHistory(live));
  expect(computeSimStateHash64(recovered.world)).toBe(computeSimStateHash64(live.world));
  for(let i=0;i<100;i++){stepDawnRuntime(live,'none','normal',capture.capture);stepDawnRuntime(recovered,'none');expect(computeSimStateHash64(recovered.world)).toBe(computeSimStateHash64(live.world));}
  const bytes=capture.serialize(live.world.tick,String(computeSimStateHash64(live.world)))!,replay=readDuel(bytes),reader=new DuelReader(replay,bytes.late);
  const playback=createDawnRuntime(registry,lobby.seed,2,{lobby:replay.header.lobby!});
  for(let i=0;i<live.world.tick;i++){reader.enqueue(playback.world);stepDawnRuntime(playback,'none');}
  expect(computeSimStateHash64(playback.world)).toBe(computeSimStateHash64(live.world));
 });
});
