import type { DuelTape } from "../sim/serialization/duelTape";
import { openDatabase } from "./singlePlayer";

/** One completed offline duel. This never shares a slot with an autosave or
 * a game in progress, and watching never writes to the save database. */
const KEY="completed-hearth-v1";
const LAYOUT_KEY="completed-hearth-layout-v2";
interface LayoutArchive { tape:DuelTape; legacyFinalState?:string; savedAt:number }
function readable(tape:unknown):tape is DuelTape {
  const t=tape as DuelTape|undefined;
  return !!t&&t.format===1&&!!t.finalState&&t.bytes instanceof ArrayBuffer&&t.bytes.byteLength>=6;
}
export async function keepDuel(tape:DuelTape):Promise<void>{
  if(!tape.finalState||tape.format!==1)return;
  const db=await openDatabase();
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction("matches","readwrite");
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      const store=tx.objectStore("matches");
      const layout=new DataView(tape.bytes).getUint16(4,true)===3;
      if(!layout){store.put({...tape,archivedAt:Date.now()},KEY);return;}
      // A PR51 client cannot decode wire v3; preserve its last viewable
      // duel separately even if the user records a new map after upgrading.
      const old=store.get(KEY);
      old.onsuccess=()=>store.put({tape,legacyFinalState:old.result?.finalState,savedAt:Date.now()},LAYOUT_KEY);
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
    const [old,modern]=await Promise.all([get(KEY),get(LAYOUT_KEY)]);
    const legacy=readable(old)?old:undefined;
    const archive=modern as LayoutArchive|undefined;
    if(archive&&readable(archive.tape)){
      // If an older build recorded another duel during rollback, that new
      // legacy record wins instead of resurrecting a previous layout tape.
      const oldTime=(legacy as (DuelTape&{archivedAt?:number})|undefined)?.archivedAt;
      if (!legacy || (oldTime!==undefined ? oldTime<=archive.savedAt : legacy.finalState===archive.legacyFinalState))return archive.tape;
    }
    return legacy??null;
  }finally{db.close();}
}
