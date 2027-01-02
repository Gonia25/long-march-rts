import {createHash} from "node:crypto";
import {statSync} from "node:fs";
import {describe,it,expect,vi} from "vitest";
import {spectacleArt,SpectacleFoley} from "./spectacleSonic";
import {renderSpectacle,SPECTACLE_SECONDS,SPECTACLE_RATE,type SpectacleArt} from "./spectacleSonicSynth";
import {SPECTACLE_BANK_SECONDS,SPECTACLE_SLICES} from "./spectacleSonicIndex";
import type {AudioCue} from "./observer";
import type {HearthMix,Playing} from "./mix";
import {SonicWindowBudget,UnitSfx} from "./unitSonicAudio";
const at={x:4,y:6};
const camera={...at,zoom:20,yaw:45};
const h=(a:Float32Array)=>createHash("sha256").update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest("hex");
function studio(){
 const ctx={currentTime:1};
 const active={} as Playing;
 const playBuffer=vi.fn(()=>active),stop=vi.fn();
 const mix={ctx,playBuffer,stop} as unknown as HearthMix;
 const buffer={duration:SPECTACLE_BANK_SECONDS} as AudioBuffer;
 return {ctx,playBuffer,stop,mix,foley:new SpectacleFoley(buffer)};
}
describe("original native spectacle sound art",()=>{
 it("binds only real field, source release and exact confirmed contact categories",()=>{
  expect(spectacleArt({group:"impact",field:"warhead",at})).toBe("silo");
  expect(spectacleArt({group:"impact",field:"flare",at})).toBe("solar");
  expect(spectacleArt({group:"impact",unitId:"stealth_bomber",at})).toBe("stealth-release");
  expect(spectacleArt({group:"impact",unitId:"orbital_bomber",at})).toBe("orbital-release");
  expect(spectacleArt({group:"cast",unitId:"singularity_harbinger",at})).toBe("harbinger-cast");
  expect(spectacleArt({group:"hit",sourceUnitId:"stealth_bomber",at})).toBe("stealth-contact");
  expect(spectacleArt({group:"fall",sourceUnitId:"orbital_bomber",at,structure:true})).toBe("orbital-contact");
  for(const cue of [
   {group:"hit",unitId:"stealth_bomber",at},{group:"fall",unitId:"orbital_bomber",at},{group:"impact",field:"gravity",at},
   {group:"windup",unitId:"singularity_harbinger",at},{group:"step",unitId:"orbital_bomber",at},
   {group:"hit",contact:"energy",at},{group:"impact",structure:true,unitId:"orbital_bomber",at},
  ] as AudioCue[])expect(spectacleArt(cue)).toBeUndefined();
 });
 it("provides 21 original distinct finite authored variants, aligned to approved visual lifetimes",()=>{
  const keys=Object.keys(SPECTACLE_SECONDS) as SpectacleArt[];
  const hashes=new Set<string>();
  for(const key of keys)for(let variant=0;variant<3;variant++){
   const a=renderSpectacle(key,variant);
   hashes.add(h(a));expect(Math.abs(a[0]!)).toBe(0);expect(Math.abs(a[a.length-1]!)).toBe(0);
   expect(a.every(x=>Number.isFinite(x)&&Math.abs(x)<.90)).toBe(true);
   expect(a.some(x=>Math.abs(x)>.10)).toBe(true);
   const slice=SPECTACLE_SLICES[key+"|"+variant]!;
   expect(slice[1]).toBeCloseTo(SPECTACLE_SECONDS[key],4);
   expect(a.length/SPECTACLE_RATE).toBeCloseTo(slice[1],5);
   expect(slice[0]+slice[1]).toBeLessThanOrEqual(SPECTACLE_BANK_SECONDS);
  }
  expect(hashes.size).toBe(21);
  expect(statSync("public/assets/age1/audio/hearth/spectacle-sonic-v1.mp3").size).toBeLessThan(512*1024);
 });
 it("never plays inaudible, unconfirmed or duplicate long tail effects; preserves shared capacity and prioritizes actual rare field",()=>{
  const {ctx,playBuffer,stop,mix,foley}=studio(),budget=new SonicWindowBudget();
  expect(foley.play(mix,[{group:"hit",unitId:"stealth_bomber",at}],camera,budget)).toBeUndefined();
  expect(foley.play(mix,[{group:"impact",field:"warhead",at:{x:1000,y:1000}}],camera,budget)).toBeUndefined();
  expect(playBuffer).not.toHaveBeenCalled();
  const orbital:AudioCue={group:"hit",sourceUnitId:"orbital_bomber",at};
  const source:AudioCue={group:"impact",unitId:"orbital_bomber",at};
  expect(foley.play(mix,[orbital,orbital,source],camera,budget)).toBe("spectacle:orbital-contact");
  expect(playBuffer).toHaveBeenCalledTimes(2);expect(budget.available(ctx.currentTime)).toBe(1);
  ctx.currentTime+=.2;
  expect(foley.play(mix,[orbital],camera,budget)).toBeUndefined();
  expect(playBuffer).toHaveBeenCalledTimes(2);
  const silo:AudioCue={group:"impact",field:"warhead",at};
  expect(foley.play(mix,[silo],camera,budget)).toBe("spectacle:silo");
  expect(stop).toHaveBeenCalledOnce();expect(playBuffer).toHaveBeenCalledTimes(3);
  // Individual unit and legacy layers must not duplicate owned source and
  // contact sounds, including when a long dramatic event is already active.
  const unit=new UnitSfx();
  ctx.currentTime+=.2;expect(unit.play(mix,[source,orbital],camera,budget,false,c=>foley.owns(c))).toBeUndefined();
  expect(playBuffer).toHaveBeenCalledTimes(3);
  expect(foley.play(mix,[{group:"impact",field:"flare",at}],camera,budget)).toBeUndefined();
  ctx.currentTime+=5;
  expect(foley.play(mix,[{group:"impact",field:"flare",at}],camera,budget)).toBe("spectacle:solar");
  foley.reset();expect(foley.play(mix,[orbital],camera,budget)).toBe("spectacle:orbital-contact");
 });
 it("retains one genuinely observed rare event across a busy audio window but never plays stale output",()=>{
  const {ctx,playBuffer,mix,foley}=studio(),budget=new SonicWindowBudget();
  expect(budget.take(ctx.currentTime)).toBe(true);expect(budget.take(ctx.currentTime)).toBe(true);expect(budget.take(ctx.currentTime)).toBe(true);
  expect(foley.play(mix,[{group:"impact",field:"warhead",at}],camera,budget)).toBeUndefined();
  expect(playBuffer).not.toHaveBeenCalled();
  ctx.currentTime+=.095;
  expect(foley.play(mix,[],camera,budget)).toBe("spectacle:silo");
  expect(playBuffer).toHaveBeenCalledTimes(1);expect(budget.available(ctx.currentTime)).toBe(2);
  foley.reset();ctx.currentTime+=1;
  budget.take(ctx.currentTime);budget.take(ctx.currentTime);budget.take(ctx.currentTime);
  expect(foley.play(mix,[{group:"impact",field:"flare",at}],camera,budget)).toBeUndefined();
  ctx.currentTime+=.15;
  expect(foley.play(mix,[],camera,budget)).toBeUndefined();expect(playBuffer).toHaveBeenCalledTimes(1);
 });

});
