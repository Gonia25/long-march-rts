import {describe,it,expect} from "vitest";
import {mergeFogPlane} from "../../src/sim/serialization/matchRules";

describe("word-lane visibility union",()=>{
  it("matches all 65,536 possible byte pairs even when adjacent lanes differ",()=>{
    const a=new Uint8Array(65536), b=new Uint8Array(65536);
    for(let i=0;i<a.length;i++){a[i]=i>>>8;b[i]=(i*173)&255;}
    const expected=a.map((v,i)=>Math.max(v,b[i]!));
    mergeFogPlane(a,b,a.length);expect(a).toEqual(expected);
  });
  it("retains uneven and unaligned scenario dimensions",()=>{
    const a=new Uint8Array([99,0,1,2,0,2,1,0,99]), b=new Uint8Array([3,1,2,0,2,1,0,1,3]);
    mergeFogPlane(a.subarray(1,8),b.subarray(1,8),7);
    expect([...a]).toEqual([99,1,2,2,2,2,1,1,99]);
  });
});

import {readFileSync} from "node:fs";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime} from "../../src/sim/simWorker";
import {applySharedVision,arePlayersAllied} from "../../src/sim/serialization/matchRules";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);

describe("team and open diplomacy coverage",()=>{
 for(const locked of [false,true])it(`preserves original ordered pair merge for locked=${locked}`,()=>{
  const lobby=defaultSkirmishLobbyConfig(registry,712);lobby.mapSizeId="large";lobby.mapTypeId="great_plains";lobby.lockTeams=locked;lobby.sharedVision=true;lobby.diplomacy=true;
  for(const s of lobby.slots){s.occupied=true;s.kind=s.slot===0?"human":"ai";s.team=s.slot%2+1;s.stance=s.slot%3===0?"Neutral":s.slot%3===1?"Ally":"Enemy";}
  const game=createDawnRuntime(registry,lobby.seed,8,{lobby}),{world,session}=game;
  for(let p=0;p<8;p++)for(let i=0;i<session.fog[p]!.length;i++)session.fog[p]![i]=(i*13+p*7+(i>>>5))%3;
  const expected=session.fog.map(p=>p.slice());
  for(let a=0;a<8;a++)for(let b=0;b<8;b++)if(a!==b&&arePlayersAllied(world,a,b)){for(let i=0;i<expected[a]!.length;i++)expected[a]![i]=Math.max(expected[a]![i]!,expected[b]![i]!);}
  applySharedVision(world);
  expect(session.fog).toEqual(expected);
 });
});
