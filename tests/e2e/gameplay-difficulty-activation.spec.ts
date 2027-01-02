import {expect,test,type Page} from "@playwright/test";
import {fordCheckpoint,riverRecording} from "../../src/ui/riverBattle";
import {readDuel} from "../../src/sim/serialization/duelTape";
import {attachConsoleGuards,assertNoBrowserErrors} from "./helpers";

// Stage C activation is the default expectation; old exact artifacts may be
// tested explicitly with the prior-stage environment switches.
const freshMarker=process.env.LM_EXPECT_LEGACY_FRESH==="1"?null:2;
const freshHome=process.env.LM_EXPECT_LEGACY_FRESH==="1"||process.env.LM_EXPECT_NO_HOME_FRESH==="1"?null:1;
const modes=[
 {name:"Easy",value:"Easy (0.75x)",id:"easy"},
 {name:"Normal",value:"Normal (1.0x Fair)",id:"normal"},
 {name:"Hard",value:"Hard (1.15x)",id:"hard"},
] as const;
type InitWitness={difficulty:string;seatDifficulty:string;marker:number|null;home:number|null;age:number;saveTick:number|null};

async function watchInit(page:Page){
 return page.evaluateHandle(()=>{
  const values:InitWitness[]=[];
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const m=args[0];
   if(m?.type==="init" && m.lobby)values.push({
    difficulty:m.difficulty,seatDifficulty:m.lobby.slots[1]?.aiDifficulty,
    marker:m.lobby.gameplayRulesVersion??null,home:m.lobby.homeOrdersVersion??null,age:m.lobby.startAge,
    saveTick:m.save instanceof ArrayBuffer?new DataView(m.save).getInt32(4,true):null,
   });
   return Reflect.apply(send,worker,args);
  }});
  return values;
 });
}

for(const mode of modes)test(`fresh actual ${mode.name} selection launches the intended native rules`,async({page})=>{
 const errors=attachConsoleGuards(page);
 await page.goto("./");
 await page.getByTestId("menu-skirmish").click();
 const difficulty=page.getByTestId("wave4-lobby-diff-1");
 await expect(difficulty).toBeVisible();
 await expect(difficulty).toHaveAccessibleName("Player 2 AI difficulty");
 await expect(difficulty).toHaveValue("Normal (1.0x Fair)");
 expect(await difficulty.locator("option").evaluateAll(options=>options.map(e=>({label:e.textContent,value:(e as HTMLOptionElement).value})))).toEqual([
  ...modes.map(({name,value})=>({label:name,value})),{label:"Brutal",value:"Brutal (1.35x)"},
 ]);
 // For Normal, deliberately leave the fresh default untouched.
 if(mode.id!=="normal")await difficulty.selectOption(mode.value);
 await expect(difficulty).toHaveValue(mode.value);
 await page.getByTestId("lobby-map-size").selectOption("tiny");
 // Age 4 activates the competing policy in the corrected standard land game.
 await page.getByTestId("wave4-lobby-end-age").selectOption("4");
 await page.getByTestId("wave4-lobby-start-age").selectOption("4");
 await expect(page.getByTestId("wave4-lobby-start-age")).toHaveValue("4");
 const sent=await watchInit(page);
 await page.getByTestId("lobby-start").click();
 await expect.poll(()=>sent.jsonValue()).toEqual([{
  difficulty:mode.id,seatDifficulty:mode.value,marker:freshMarker,home:freshHome,age:4,saveTick:null,
 }]);
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await expect(page.getByTestId("game-canvas")).toBeVisible();
 await page.waitForFunction(()=>(window.__LONG_MARCH__?.snapshotTick??0)>0);
 if(mode.id==="normal"){
  const home=page.getByTestId("hud-age");
  if(await page.evaluate(()=>navigator.maxTouchPoints>0))await home.tap();else await home.click();
  if(freshHome===1){
   await expect(page.getByTestId("home-auto-gather")).toHaveAttribute("aria-pressed","false");
   await expect(page.getByTestId("home-auto-gather")).toContainText("Auto work OFF");
   await expect(page.getByTestId("clear-rally")).toBeDisabled();
  }else await expect(page.getByTestId("home-orders")).not.toBeVisible();
 }
 assertNoBrowserErrors(errors);
});

test("actual archived unmarked duel and checkpoint remain on the historical rules",async({page})=>{
 test.setTimeout(180000);
 const errors=attachConsoleGuards(page);
 // These immutable fixtures were recorded on the original engine, not
 // regenerated from B defaults. Their final native fingerprint is historical.
 const saved=await fordCheckpoint(),tape=riverRecording(),replay=readDuel(tape);
 expect(saved.lobby.gameplayRulesVersion).toBeUndefined();
 expect(replay.header.lobby?.gameplayRulesVersion).toBeUndefined();
 expect(saved.tick).toBe(5460);
 expect(tape.finalState).toBe("14879139127015413077");
 const {tiles,occupied,recording,...history}=saved.history!;
 const data={
  ...saved,run:"historic-unmarked",savedAt:1,binary:Array.from(new Uint8Array(saved.binary)),
  history:{...history,tiles:Array.from(tiles??[]),occupied:Array.from(occupied??[]),
   recording:recording?{...recording,bytes:Array.from(new Uint8Array(recording.bytes))}:null},
  tape:{...tape,bytes:Array.from(new Uint8Array(tape.bytes))},
 };
 await page.goto("./");
 await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  const {tape,history,binary,...metadata}=data;
  const {tiles,occupied,recording,...ledger}=history;
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction("matches","readwrite"),store=tx.objectStore("matches");
   store.put({...metadata,binary:Uint8Array.from(binary).buffer,history:{...ledger,tiles:Uint8Array.from(tiles),occupied:Uint8Array.from(occupied),
    ...(recording?{recording:{...recording,bytes:Uint8Array.from(recording.bytes).buffer}}:{})}},"manual");
   store.put({...tape,bytes:Uint8Array.from(tape.bytes).buffer},"completed-hearth-v1");
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });db.close();
 },data);
 await page.reload();
 await page.getByTestId("menu-replay").click();
 const dialog=page.getByTestId("duel-replay");
 await expect(dialog).toHaveAttribute("data-ready","true");
 // Seek by the actual viewer control; the simulation still replays every tick.
 await page.getByTestId("replay-time").fill(String(replay.header.durationTicks));
 await expect(dialog).toHaveAttribute("data-verified","true",{timeout:90000});
 await expect(dialog.locator("[role=status]")).toContainText("Replay complete");
 await page.getByTestId("replay-exit").click();
 const sent=await watchInit(page);
 await page.getByTestId("menu-continue").click();
 const oldDifficulty=saved.lobby.slots[1]!.aiDifficulty;
 await expect.poll(()=>sent.jsonValue()).toEqual([{
  difficulty:oldDifficulty.split(" ")[0]!.toLowerCase(),seatDifficulty:oldDifficulty,
  marker:null,home:null,age:saved.lobby.startAge,saveTick:saved.tick,
 }]);
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await page.waitForFunction(tick=>(window.__LONG_MARCH__?.snapshotTick??0)>=tick,saved.tick);
 await expect(page.getByTestId("game-canvas")).toBeVisible();
 assertNoBrowserErrors(errors);
});
