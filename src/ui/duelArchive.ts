import { readDuel, type DuelTape } from "../sim/serialization/duelTape";
import { REPLAY_MAGIC, REPLAY_VERSION } from "../sim/serialization/replay";
import { openDatabase } from "./singlePlayer";

/** One completed offline duel per reader compatibility lane. Watching never
 * writes, and newer recordings never replace an older client's archive. */
const KEY="completed-hearth-v1";
const LAYOUT_KEY="completed-hearth-layout-v2";
const NAVAL_KEY="completed-hearth-naval-v4";
const RULES_KEY="completed-hearth-rules-v5";
const HOME_ORDERS_KEY="completed-hearth-home-orders-v6";
const CROWD_NAVIGATION_KEY="completed-hearth-crowd-navigation-v7";
const STABLE_CROWD_KEY="completed-hearth-crowd-navigation-v8";
const RECOVERY_CROWD_KEY="completed-hearth-crowd-navigation-v9";
interface VersionedArchive { tape:DuelTape; legacyFinalState?:string; savedAt:number }
type LegacyArchive=DuelTape&{archivedAt?:number};

function wireVersion(tape:unknown):number|undefined {
  const t=tape as DuelTape|undefined;
  if(!t||t.format!==1||!t.finalState||!(t.bytes instanceof ArrayBuffer)||t.bytes.byteLength<6)return;
  const view=new DataView(t.bytes);
  const version=view.getUint16(4,true);
  return view.getUint32(0,true)===REPLAY_MAGIC&&version>=1&&version<=REPLAY_VERSION?version:undefined;
}

function viewable(tape:unknown):tape is DuelTape{
  if(wireVersion(tape)===undefined)return false;
  try{readDuel(tape as DuelTape);return true;}catch{return false;}
}

function versionKey(version:number):string{
  return version===9?RECOVERY_CROWD_KEY:version===8?STABLE_CROWD_KEY:version===7?CROWD_NAVIGATION_KEY:version===6?HOME_ORDERS_KEY:version===5?RULES_KEY:version===4?NAVAL_KEY:version===3?LAYOUT_KEY:KEY;
}

/** Pure selection used by the browser archive and compatibility fixtures. */
export function chooseDuelArchive(old:unknown,versions:readonly unknown[]):DuelTape|null{
  const legacy=viewable(old)?old as LegacyArchive:undefined;
  let latest:VersionedArchive|undefined;
  for(const entry of versions){
    const archive=entry as VersionedArchive|undefined;
    if(archive&&Number.isFinite(archive.savedAt)&&viewable(archive.tape)&&
      (!latest||archive.savedAt>=latest.savedAt))latest=archive;
  }
  // Old clients can finish a new duel while rolled back; a version-aware
  // reader must select that newer legacy archive, not resurrect older footage.
  if(latest&&(!legacy||(legacy.archivedAt!==undefined?legacy.archivedAt<=latest.savedAt:
    legacy.finalState===latest.legacyFinalState)))return latest.tape;
  return legacy??null;
}

export async function keepDuel(tape:DuelTape):Promise<void>{
  const version=wireVersion(tape);
  if(version===undefined)return;
  const db=await openDatabase();
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction("matches","readwrite");
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      const store=tx.objectStore("matches"),key=versionKey(version),savedAt=Date.now();
      const old=store.get(KEY);
      old.onsuccess=()=>{
        // Only a new compatible legacy recording can replace the old slot.
        // Earlier clients could misfile v4 here; preserve those bytes first
        // without disturbing a separately retained compatible archive.
        if(key===KEY){
          const misplaced=wireVersion(old.result);
          if(misplaced!==undefined&&misplaced>=3){
            const destination=versionKey(misplaced),prior=store.get(destination);
            prior.onsuccess=()=>{
              if(!prior.result)store.put({tape:old.result,savedAt:old.result.archivedAt??0},destination);
              else store.put(old.result,destination+"-preserved-"+savedAt);
              store.put({...tape,archivedAt:savedAt},KEY);
            };
          }else store.put({...tape,archivedAt:savedAt},KEY);
          return;
        }
        store.put({tape,legacyFinalState:old.result?.finalState,savedAt},key);
      };
    });
  }finally{db.close();}
}

export async function lastDuel():Promise<DuelTape|null>{
  const db=await openDatabase();
  try {
    const store=db.transaction("matches","readonly").objectStore("matches");
    const get=(key:string)=>new Promise<unknown>((resolve,reject)=>{
      const req=store.get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    const [old,...versions]=await Promise.all([KEY,LAYOUT_KEY,NAVAL_KEY,RULES_KEY,HOME_ORDERS_KEY,CROWD_NAVIGATION_KEY,STABLE_CROWD_KEY,RECOVERY_CROWD_KEY].map(get));
    return chooseDuelArchive(old,versions);
  }finally{db.close();}
}
