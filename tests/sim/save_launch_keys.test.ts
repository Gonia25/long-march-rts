import {afterEach,describe,expect,it,vi} from "vitest";
import {consumeLaunch,reloadGame} from "../../src/ui/singlePlayer";
import type {SkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
const legacy="long-march-next-game",marked="long-march-next-game-rules-v2",home="long-march-next-game-home-orders-v1";
const lobby=(marker?:1|2)=>(marker===undefined?{seed:1}:{seed:1,gameplayRulesVersion:marker}) as SkirmishLobbyConfig;
function globals(blocked=false){
 const values=new Map<string,string>(),reload=vi.fn();
 const navigation={state:{unrelated:"keep"} as Record<string,unknown>,replaceState(state:Record<string,unknown>){this.state=state;}};
 vi.stubGlobal("location",{reload});vi.stubGlobal("history",navigation);
 vi.stubGlobal("sessionStorage",{
  setItem(k:string,v:string){if(blocked)throw Error("Unavailable");values.set(k,v);},
  getItem(k:string){if(blocked)throw Error("Unavailable");return values.get(k)??null;},
  removeItem(k:string){if(blocked)throw Error("Unavailable");values.delete(k);}
 });
 return {values,navigation,reload};
}
afterEach(()=>vi.unstubAllGlobals());
describe("versioned browser one-shot launch",()=>{
 it("writes marked restart/load only to the marker-aware key, consumes it once, preserves older launch shape",()=>{
  const {values,reload}=globals();
  reloadGame(lobby(),"legacy scenario",false);
  expect(values.has(legacy)).toBe(true);
  reloadGame(lobby(2),"marked scenario",false);
  expect(values.has(legacy)).toBe(false);expect(values.has(marked)).toBe(true);expect(reload).toHaveBeenCalledTimes(2);
  expect(consumeLaunch()).toMatchObject({lobby:{gameplayRulesVersion:2},scenarioJson:"marked scenario",resume:false});
  expect(consumeLaunch()).toBeNull();
  reloadGame(lobby(1),undefined,true);
  expect(values.has(legacy)).toBe(true);expect(values.has(marked)).toBe(false);
  expect(consumeLaunch()).toMatchObject({lobby:{gameplayRulesVersion:1},resume:true});
 });
 it("isolates new capability launch from both older keys",()=>{
  const {values}=globals();
  reloadGame(lobby(2),undefined,true);
  expect(values.has(marked)).toBe(true);
  reloadGame({...lobby(2),homeOrdersVersion:1},undefined,true);
  expect(values.has(legacy)).toBe(false);expect(values.has(marked)).toBe(false);expect(values.has(home)).toBe(true);
  expect(consumeLaunch()).toMatchObject({lobby:{gameplayRulesVersion:2,homeOrdersVersion:1},resume:true});
  expect(consumeLaunch()).toBeNull();
 });
 it("isolates fresh crowd navigation from all older launch lanes",()=>{
  const {values}=globals();
  reloadGame({...lobby(2),homeOrdersVersion:1},undefined,true);expect(values.has(home)).toBe(true);
  const crowd="long-march-next-game-crowd-navigation-v1";
  reloadGame({...lobby(2),homeOrdersVersion:1,crowdNavigationVersion:1},undefined,true);
  expect(values.has(legacy)).toBe(false);expect(values.has(marked)).toBe(false);expect(values.has(home)).toBe(false);expect(values.has(crowd)).toBe(true);
  expect(consumeLaunch()).toMatchObject({lobby:{gameplayRulesVersion:2,homeOrdersVersion:1,crowdNavigationVersion:1},resume:true});
  reloadGame({...lobby(2),homeOrdersVersion:1,crowdNavigationVersion:2},undefined,true);
  expect(values.has(crowd)).toBe(false);expect(values.has("long-march-next-game-crowd-navigation-v2")).toBe(true);
  expect(consumeLaunch()).toMatchObject({lobby:{gameplayRulesVersion:2,homeOrdersVersion:1,crowdNavigationVersion:2},resume:true});
  reloadGame({...lobby(2),homeOrdersVersion:1,crowdNavigationVersion:3},undefined,true);
  expect(values.has("long-march-next-game-crowd-navigation-v2")).toBe(false);expect(values.has("long-march-next-game-crowd-navigation-v3")).toBe(true);
  expect(consumeLaunch()).toMatchObject({lobby:{gameplayRulesVersion:2,homeOrdersVersion:1,crowdNavigationVersion:3},resume:true});
  expect(consumeLaunch()).toBeNull();
 });
 it("keeps the marked key isolated in history fallback and leaves unrelated navigation state intact",()=>{
  const {navigation}=globals(true);
  reloadGame(lobby(2),undefined,true);
  expect(navigation.state[legacy]).toBeUndefined();expect(navigation.state[marked]).toBeDefined();
  expect(consumeLaunch()).toMatchObject({lobby:{gameplayRulesVersion:2},resume:true});
  expect(consumeLaunch()).toBeNull();expect(navigation.state).toEqual({unrelated:"keep"});
 });
});
