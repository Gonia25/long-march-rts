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
const NEXT="long-march-next-game";

export async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open("long-march-games",1);
    req.onupgradeneeded=()=>req.result.createObjectStore(TABLE);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error("Local storage is busy"));
  });
}

export async function saveMatch(value: LocalMatch,slot:LocalSlot="manual"): Promise<void> {
  const db=await openDatabase();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(TABLE,"readwrite");
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      tx.objectStore(TABLE).put(value,value.lobby.mapLayoutVersion===2?layoutSlot(slot):slot);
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
    const [old,next,clear]=await Promise.all([get(slot),get(layoutSlot(slot)),
      slot==="recovery"?get(CLEARED_LAYOUT_RECOVERY):Promise.resolve(undefined)]);
    const valid=(value:unknown):value is LocalMatch=>{
      const s=value as LocalMatch|undefined;
      return !!s&&s.version===1&&s.binary instanceof ArrayBuffer&&!!s.lobby&&
        s.binary.byteLength>=48&&new DataView(s.binary).getInt32(4,true)===s.tick;
    };
    let legacy=valid(old)?old:undefined;
    const modern=valid(next)&&next.lobby.mapLayoutVersion===2?next:undefined;
    const before=(clear as {before?:number}|undefined)?.before;
    if(legacy&&before!==undefined&&(legacy.savedAt??0)<=before)legacy=undefined;
    if(modern&&(!legacy||(modern.savedAt??0)>=(legacy.savedAt??0)))return modern;
    return legacy??null;
  } finally {db.close();}
}

export function matchClock(tick:number):string {
  const s=Math.floor(tick/20);
  return Math.floor(s/60)+"m "+String(s%60).padStart(2,"0")+"s";
}

export function reloadGame(lobby:SkirmishLobbyConfig, scenarioJson?:string, resume=false, lesson?:Lesson):void {
  const intent={lobby,scenarioJson,resume,lesson};
  try {
    sessionStorage.setItem(NEXT,JSON.stringify(intent));
  } catch {
    // The per-navigation state can carry a one-shot launch when session
    // storage is unavailable. Never put a scenario or lobby in a URL.
    try {history.replaceState({...history.state,[NEXT]:intent},"");}
    catch { /* The ordinary page reload below opens the main menu. */ }
  }
  location.reload();
}

export function consumeLaunch():{lobby:SkirmishLobbyConfig; scenarioJson?:string; resume:boolean; lesson?:Lesson} | null {
  try {
    const state=history.state;
    const queued=state?.[NEXT];
    if(queued?.lobby && typeof queued.resume==="boolean"){
      const clean={...state};
      delete clean[NEXT];
      history.replaceState(clean,"");
      return queued;
    }
  } catch { /* Restricted navigation context. */ }
  try {
    const raw=sessionStorage.getItem(NEXT);
    if (!raw) return null;
    sessionStorage.removeItem(NEXT);
    return JSON.parse(raw);
  } catch {return null;}
}
