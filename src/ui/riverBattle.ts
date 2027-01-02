import river from "./riverBattle.json" with {type:"json"};
import { DuelCapture, readDuel, type DuelTape } from "../sim/serialization/duelTape";
import type { LocalMatch } from "./singlePlayer";

function binary(data:string):ArrayBuffer {
  return Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer;
}

/** The included example is a complete, ordinary offline River Valley duel.
 * A compressed mid-match save lets players visit the ford immediately.
 * It never occupies either of the player's save slots. */
export function riverRecording():DuelTape{
  return {format:1,bytes:binary(river.bytes),late:river.late,firstClash:river.firstClash,finalState:river.finalState};
}

/** Identify only the immutable packaged recording, including a byte-identical
 * archived copy. Older wire versions, the map and seed are not sufficient. */
export function isPackagedRiverRecording(tape:DuelTape):boolean{
  if(tape.format!==1||tape.finalState!==river.finalState||tape.firstClash!==river.firstClash||
    tape.surrender===true||!(tape.bytes instanceof ArrayBuffer)||!Array.isArray(tape.late)||
    tape.late.length!==river.late.length||tape.late.some((n,i)=>n!==river.late[i]))return false;
  const expected=new Uint8Array(binary(river.bytes)),actual=new Uint8Array(tape.bytes);
  return actual.length===expected.length&&actual.every((n,i)=>n===expected[i]);
}

export async function fordCheckpoint():Promise<LocalMatch>{
  const stream=new Blob([binary(river.checkpoint)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const value=await new Response(stream).json() as {
    binary:string;
    history:NonNullable<LocalMatch["history"]> & {tiles:number[];occupied:number[]};
    groups:number[][];
  };
  const full=riverRecording();
  const recording=readDuel(full);
  const lobby=recording.header.lobby!;
  const joined=river.at;
  const opening=new DuelCapture(lobby);
  opening.firstClash=river.firstClash;
  for(const order of recording.commands)if(order.tick<joined)opening.commands.push(order);
  for(let i=0;i<full.late.length;i+=2){
    if(full.late[i]!<opening.commands.length)opening.late.push(full.late[i]!,full.late[i+1]!);
  }
  const {tiles,occupied,...history}=value.history;
  const prefix=opening.serialize(joined);
  return {
    version:1,tick:joined,age:1,lobby,binary:binary(value.binary),deposits:[],groups:value.groups,
    history:{...history,tiles:new Uint8Array(tiles),occupied:new Uint8Array(occupied),...(prefix?{recording:prefix}:{})},
    camera:{x:69.5,z:59.6,yaw:45,zoom:22},
  };
}

/** One deliberate start after the first live frame. Asset decoding and slow
 * graphics drivers cannot consume the player's first seconds in combat. */
export function briefCommander(host:HTMLElement,ready:(plan:boolean)=>void):void{
  const sheet=document.createElement("dialog");
  sheet.className="lm-raid";
  sheet.dataset.testid="raid-briefing";
  sheet.setAttribute("aria-label","Command the Valen raid");
  const title=document.createElement("strong");
  title.textContent="The Valen raid  ·  4:33";
  const tip=document.createElement("p");
  tip.textContent="Your nine troops are selected. Guard the ram as it breaks through to the enemy Hearth. Group 1 recalls the force, 2 the slinger, and 3 the front line.";
  const go=document.createElement("button");
  go.type="button";go.dataset.testid="raid-begin";go.className="lm-btn lm-btn-primary";
  go.textContent="Begin attack";
  go.onclick=()=>sheet.close();
  const plan=document.createElement("button");
  plan.type="button";plan.dataset.testid="raid-plan";plan.className="lm-btn";
  plan.textContent="Plan orders";
  plan.onclick=()=>sheet.close("plan");
  sheet.onclose=()=>{sheet.remove();ready(sheet.returnValue==="plan");};
  const row=document.createElement("div");
  row.style.cssText="display:flex;gap:6px";
  row.append(go,plan);
  sheet.append(title,tip,row);
  host.append(sheet);
  sheet.showModal();
}
