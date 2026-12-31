import type { DuelTape } from "../sim/serialization/duelTape";
import { openDatabase } from "./singlePlayer";

/** One completed offline duel. This never shares a slot with an autosave or
 * a game in progress, and watching never writes to the save database. */
const KEY="completed-hearth-v1";
export async function keepDuel(tape:DuelTape):Promise<void>{
  if(!tape.finalState||tape.format!==1)return;
  const db=await openDatabase();
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction("matches","readwrite");
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      tx.objectStore("matches").put(tape,KEY);
    });
  }finally{db.close();}
}

export async function lastDuel():Promise<DuelTape|null>{
  const db=await openDatabase();
  try {
    return await new Promise((resolve,reject)=>{
      const req=db.transaction("matches","readonly").objectStore("matches").get(KEY);
      req.onsuccess=()=>{
        const tape=req.result as DuelTape|undefined;
        resolve(tape?.format===1 && tape.finalState && tape.bytes instanceof ArrayBuffer ? tape : null);
      };
      req.onerror=()=>reject(req.error);
    });
  }finally{db.close();}
}
