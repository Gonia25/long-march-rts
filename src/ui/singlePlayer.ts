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
      tx.objectStore(TABLE).put(value,slot);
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
      const req=store.get("recovery");
      req.onsuccess=()=>{if(req.result?.run===run) store.delete("recovery");};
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
    return await new Promise((resolve,reject)=>{
      const req=db.transaction(TABLE,"readonly").objectStore(TABLE).get(slot);
      req.onsuccess=()=>{
        const s=req.result as LocalMatch | undefined;
        if(!s || s.version!==1 || !(s.binary instanceof ArrayBuffer) || !s.lobby ||
            s.binary.byteLength<48 || new DataView(s.binary).getInt32(4,true)!==s.tick) resolve(null);
        else resolve(s);
      };
      req.onerror=()=>reject(req.error);
    });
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
