import { hasReadableSaveHeader } from "../sim/serialization/saveHeader";
import type { SkirmishLobbyConfig } from "../sim/serialization/lobbySettings";
import type { MatchHistory } from "../sim/world/playerLedger";
import type { Lesson, TrainingState } from "./hearthGuide";
import type { SnapshotResource } from "../render/types";

/** Save metadata travels with the binary so a cold start can recreate the right map and lobby. */
export interface LocalMatch {
  version: 1;
  run?: string;
  savedAt?: number;
  groups?:ReadonlyArray<readonly number[]>;
  lobby: SkirmishLobbyConfig;
  scenarioJson?: string;
  tick: number;
  age: number;
  camera: { x:number; z:number; yaw:number; zoom:number };
  deposits: SnapshotResource[];
  binary: ArrayBuffer;
  history?: MatchHistory;
  training?: TrainingState;
}

const TABLE="matches";
type LocalSlot = "manual" | "recovery";
/** PR51 keeps its original slots. Both compatibility stages understand the
 * extra slots; reverting the default cannot destroy a previous settlement. */
const layoutSlot=(slot:LocalSlot)=>slot+"-layout-v2";
const CLEARED_LAYOUT_RECOVERY="cleared-recovery-layout-v2";
// Rules2 sessions must never overwrite a slot a pre-A/offline client can
// read as legacy. Both staged readers select these dedicated slots.
const rulesSlot=(slot:LocalSlot)=>slot+"-rules-v2";
const CLEARED_RULES_RECOVERY="cleared-recovery-rules-v2";
const homeOrdersSlot=(slot:LocalSlot)=>slot+"-home-orders-v1";
const CLEARED_HOME_RECOVERY="cleared-recovery-home-orders-v1";
const crowdSlot=(slot:LocalSlot)=>slot+"-crowd-navigation-v1";
const CLEARED_CROWD_RECOVERY="cleared-recovery-crowd-navigation-v1";
const stableCrowdSlot=(slot:LocalSlot)=>slot+"-crowd-navigation-v2";
const CLEARED_STABLE_CROWD_RECOVERY="cleared-recovery-crowd-navigation-v2";
const recoveryCrowdSlot=(slot:LocalSlot)=>slot+"-crowd-navigation-v3";
const CLEARED_RECOVERY_CROWD="cleared-recovery-crowd-navigation-v3";
const NEXT="long-march-next-game";
const NEXT_RULES="long-march-next-game-rules-v2";
const NEXT_HOME="long-march-next-game-home-orders-v1";
const NEXT_CROWD="long-march-next-game-crowd-navigation-v1";
const NEXT_STABLE_CROWD="long-march-next-game-crowd-navigation-v2";
const NEXT_RECOVERY_CROWD="long-march-next-game-crowd-navigation-v3";
const LAUNCH_KEYS=[NEXT,NEXT_RULES,NEXT_HOME,NEXT_CROWD,NEXT_STABLE_CROWD,NEXT_RECOVERY_CROWD] as const;

export async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open("long-march-games",1);
    req.onupgradeneeded=()=>req.result.createObjectStore(TABLE);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error("Local storage is busy"));
  });
}

const crowdLobby=(lobby:SkirmishLobbyConfig):boolean=>lobby.gameplayRulesVersion===2&&lobby.homeOrdersVersion===1&&lobby.crowdNavigationVersion===1;
const stableCrowdLobby=(lobby:SkirmishLobbyConfig):boolean=>lobby.gameplayRulesVersion===2&&lobby.homeOrdersVersion===1&&lobby.crowdNavigationVersion===2;
const recoveryCrowdLobby=(lobby:SkirmishLobbyConfig):boolean=>lobby.gameplayRulesVersion===2&&lobby.homeOrdersVersion===1&&lobby.crowdNavigationVersion===3;
function assertCrowdMarker(lobby:SkirmishLobbyConfig):void{
  if(lobby.crowdNavigationVersion!==undefined&&!crowdLobby(lobby)&&!stableCrowdLobby(lobby)&&!recoveryCrowdLobby(lobby))throw new Error("Unsupported crowd navigation version");
}

export async function saveMatch(value: LocalMatch,slot:LocalSlot="manual"): Promise<void> {
  assertCrowdMarker(value.lobby);
  const db=await openDatabase();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(TABLE,"readwrite");
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      tx.objectStore(TABLE).put(value,recoveryCrowdLobby(value.lobby)?recoveryCrowdSlot(slot):stableCrowdLobby(value.lobby)?stableCrowdSlot(slot):crowdLobby(value.lobby)?crowdSlot(slot):
        value.lobby.gameplayRulesVersion===2&&value.lobby.homeOrdersVersion===1?homeOrdersSlot(slot):
        value.lobby.gameplayRulesVersion===2?rulesSlot(slot):
        value.lobby.mapLayoutVersion===2?layoutSlot(slot):slot);
    });
  } finally {db.close();}
}

/** Never let a late victory/quit from a second tab erase a different match. */
export async function clearRecovery(run:string):Promise<void> {
  const db=await openDatabase();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(TABLE,"readwrite");
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      const store=tx.objectStore(TABLE);
      const legacy=store.get("recovery");
      legacy.onsuccess=()=>{if(legacy.result?.run===run)store.delete("recovery");};
      const modern=store.get(layoutSlot("recovery"));
      modern.onsuccess=()=>{
        if(modern.result?.run!==run)return;
        // Hide older legacy autosaves in current menus without deleting them
        // for PR51 rollback. A newer old-client checkpoint remains visible.
        store.put({before:modern.result.savedAt??Date.now()},CLEARED_LAYOUT_RECOVERY);
        store.delete(layoutSlot("recovery"));
      };
      const corrected=store.get(rulesSlot("recovery"));
      corrected.onsuccess=()=>{
        if(corrected.result?.run!==run)return;
        // Current menus hide older checkpoints without deleting data that
        // belongs to legacy readers. A newer old-client checkpoint survives.
        store.put({before:corrected.result.savedAt??Date.now()},CLEARED_RULES_RECOVERY);
        store.delete(rulesSlot("recovery"));
      };
      const crowd=store.get(crowdSlot("recovery"));
      crowd.onsuccess=()=>{
        if(crowd.result?.run!==run)return;
        store.put({before:crowd.result.savedAt??Date.now()},CLEARED_CROWD_RECOVERY);
        store.delete(crowdSlot("recovery"));
      };
      const stable=store.get(stableCrowdSlot("recovery"));
      stable.onsuccess=()=>{
        if(stable.result?.run!==run)return;
        store.put({before:stable.result.savedAt??Date.now()},CLEARED_STABLE_CROWD_RECOVERY);
        store.delete(stableCrowdSlot("recovery"));
      };
      const recoveryCrowd=store.get(recoveryCrowdSlot("recovery"));
      recoveryCrowd.onsuccess=()=>{
        if(recoveryCrowd.result?.run!==run)return;
        store.put({before:recoveryCrowd.result.savedAt??Date.now()},CLEARED_RECOVERY_CROWD);
        store.delete(recoveryCrowdSlot("recovery"));
      };
      const homeOrders=store.get(homeOrdersSlot("recovery"));
      homeOrders.onsuccess=()=>{
        if(homeOrders.result?.run!==run)return;
        store.put({before:homeOrders.result.savedAt??Date.now()},CLEARED_HOME_RECOVERY);
        store.delete(homeOrdersSlot("recovery"));
      };
    });
  } finally {db.close();}
}

export function canRecover(saved:LocalMatch|null, checkpoint:LocalMatch|null):checkpoint is LocalMatch{
  if(!checkpoint) return false;
  if(!saved || saved.run!==checkpoint.run) return true;
  return checkpoint.tick>saved.tick && (checkpoint.savedAt??0)>=(saved.savedAt??0);
}

export async function lastMatch(slot:LocalSlot="manual"): Promise<LocalMatch | null> {
  const db=await openDatabase();
  try {
    const store=db.transaction(TABLE,"readonly").objectStore(TABLE);
    const get=(key:string)=>new Promise<unknown>((resolve,reject)=>{
      const req=store.get(key);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    const [old,next,corrected,homeOrders,crowdNavigation,stableNavigation,recoveryNavigation,clear,clearRules,clearHome,clearCrowd,clearStableCrowd,clearRecoveryCrowd]=await Promise.all([get(slot),get(layoutSlot(slot)),get(rulesSlot(slot)),get(homeOrdersSlot(slot)),get(crowdSlot(slot)),get(stableCrowdSlot(slot)),get(recoveryCrowdSlot(slot)),
      slot==="recovery"?get(CLEARED_LAYOUT_RECOVERY):Promise.resolve(undefined),
      slot==="recovery"?get(CLEARED_RULES_RECOVERY):Promise.resolve(undefined),
      slot==="recovery"?get(CLEARED_HOME_RECOVERY):Promise.resolve(undefined),
      slot==="recovery"?get(CLEARED_CROWD_RECOVERY):Promise.resolve(undefined),
      slot==="recovery"?get(CLEARED_STABLE_CROWD_RECOVERY):Promise.resolve(undefined),
      slot==="recovery"?get(CLEARED_RECOVERY_CROWD):Promise.resolve(undefined)]);
    const valid=(value:unknown):value is LocalMatch=>{
      const s=value as LocalMatch|undefined;
      return !!s&&s.version===1&&s.binary instanceof ArrayBuffer&&!!s.lobby&&
        (s.lobby.crowdNavigationVersion===undefined||crowdLobby(s.lobby)||stableCrowdLobby(s.lobby)||recoveryCrowdLobby(s.lobby))&&hasReadableSaveHeader(s.binary,s.tick);
    };
    let legacy=valid(old)&&old.lobby.crowdNavigationVersion===undefined?old:undefined;
    let modern=valid(next)&&next.lobby.mapLayoutVersion===2&&next.lobby.crowdNavigationVersion===undefined?next:undefined;
    let marked=valid(corrected)&&corrected.lobby.gameplayRulesVersion===2&&corrected.lobby.crowdNavigationVersion===undefined?corrected:undefined;
    let home=valid(homeOrders)&&homeOrders.lobby.gameplayRulesVersion===2&&homeOrders.lobby.homeOrdersVersion===1&&homeOrders.lobby.crowdNavigationVersion===undefined?homeOrders:undefined;
    let crowd=valid(crowdNavigation)&&crowdLobby(crowdNavigation.lobby)?crowdNavigation:undefined;
    let stable=valid(stableNavigation)&&stableCrowdLobby(stableNavigation.lobby)?stableNavigation:undefined;
    let recoveryCrowd=valid(recoveryNavigation)&&recoveryCrowdLobby(recoveryNavigation.lobby)?recoveryNavigation:undefined;
    const before=(clear as {before?:number}|undefined)?.before;
    const beforeRules=(clearRules as {before?:number}|undefined)?.before;
    const beforeHome=(clearHome as {before?:number}|undefined)?.before;
    const beforeCrowd=(clearCrowd as {before?:number}|undefined)?.before;
    const beforeStable=(clearStableCrowd as {before?:number}|undefined)?.before;
    const beforeRecoveryCrowd=(clearRecoveryCrowd as {before?:number}|undefined)?.before;
    const cleared=Math.max(before??-Infinity,beforeRules??-Infinity,beforeHome??-Infinity,beforeCrowd??-Infinity,beforeStable??-Infinity,beforeRecoveryCrowd??-Infinity);
    if(legacy&&(legacy.savedAt??0)<=cleared)legacy=undefined;
    if(modern&&(modern.savedAt??0)<=cleared)modern=undefined;
    if(marked&&(marked.savedAt??0)<=cleared)marked=undefined;
    if(home&&(home.savedAt??0)<=cleared)home=undefined;
    if(crowd&&(crowd.savedAt??0)<=cleared)crowd=undefined;
    if(stable&&(stable.savedAt??0)<=cleared)stable=undefined;
    if(recoveryCrowd&&(recoveryCrowd.savedAt??0)<=cleared)recoveryCrowd=undefined;
    let selected=modern&&(!legacy||(modern.savedAt??0)>=(legacy.savedAt??0))?modern:legacy;
    if(marked&&(!selected||(marked.savedAt??0)>=(selected.savedAt??0)))selected=marked;
    if(home&&(!selected||(home.savedAt??0)>=(selected.savedAt??0)))selected=home;
    if(crowd&&(!selected||(crowd.savedAt??0)>=(selected.savedAt??0)))selected=crowd;
    if(stable&&(!selected||(stable.savedAt??0)>=(selected.savedAt??0)))selected=stable;
    if(recoveryCrowd&&(!selected||(recoveryCrowd.savedAt??0)>=(selected.savedAt??0)))selected=recoveryCrowd;
    return selected??null;
  } finally {db.close();}
}

export function matchClock(tick:number):string {
  const s=Math.floor(tick/20);
  return Math.floor(s/60)+"m "+String(s%60).padStart(2,"0")+"s";
}

export function reloadGame(lobby:SkirmishLobbyConfig, scenarioJson?:string, resume=false, lesson?:Lesson):void {
  assertCrowdMarker(lobby);
  const intent={lobby,scenarioJson,resume,lesson};
  // A stale pre-A client must ignore a marked restart/load intent as well
  // as its dedicated save. Only the version-aware readers know this key.
  const key=recoveryCrowdLobby(lobby)?NEXT_RECOVERY_CROWD:stableCrowdLobby(lobby)?NEXT_STABLE_CROWD:crowdLobby(lobby)?NEXT_CROWD:
    lobby.gameplayRulesVersion===2&&lobby.homeOrdersVersion===1?NEXT_HOME:
    lobby.gameplayRulesVersion===2?NEXT_RULES:NEXT;
  try {
    sessionStorage.setItem(key,JSON.stringify(intent));
    try {for(const other of LAUNCH_KEYS)if(other!==key)sessionStorage.removeItem(other);}catch { /* The new intent was stored. */ }
    try {
      const state={...history.state};
      if(LAUNCH_KEYS.some(k=>k in state)){for(const k of LAUNCH_KEYS)delete state[k];history.replaceState(state,"");}
    }catch { /* Restricted navigation context. */ }
  } catch {
    // The per-navigation state can carry a one-shot launch when session
    // storage is unavailable. Never put a scenario or lobby in a URL.
    try {
      const state={...history.state};for(const k of LAUNCH_KEYS)delete state[k];
      history.replaceState({...state,[key]:intent},"");
    }
    catch { /* The ordinary page reload below opens the main menu. */ }
  }
  location.reload();
}

export function consumeLaunch():{lobby:SkirmishLobbyConfig; scenarioJson?:string; resume:boolean; lesson?:Lesson} | null {
  try {
    const state=history.state;
    const queued=state?.[NEXT_RECOVERY_CROWD]??state?.[NEXT_STABLE_CROWD]??state?.[NEXT_CROWD]??state?.[NEXT_HOME]??state?.[NEXT_RULES]??state?.[NEXT];
    if(queued?.lobby && typeof queued.resume==="boolean"){
      const clean={...state};
      for(const k of LAUNCH_KEYS)delete clean[k];
      history.replaceState(clean,"");
      try {for(const k of LAUNCH_KEYS)sessionStorage.removeItem(k);}catch { /* Ignore restricted fallback. */ }
      return queued;
    }
  } catch { /* Restricted navigation context. */ }
  try {
    const raw=sessionStorage.getItem(NEXT_RECOVERY_CROWD)??sessionStorage.getItem(NEXT_STABLE_CROWD)??sessionStorage.getItem(NEXT_CROWD)??sessionStorage.getItem(NEXT_HOME)??sessionStorage.getItem(NEXT_RULES)??sessionStorage.getItem(NEXT);
    if (!raw) return null;
    for(const k of LAUNCH_KEYS)sessionStorage.removeItem(k);
    return JSON.parse(raw);
  } catch {return null;}
}
