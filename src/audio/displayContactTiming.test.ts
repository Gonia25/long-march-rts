import {describe,it,expect,vi} from "vitest";
import {DisplayContactAudioTiming,type DisplayContactAudioNotice} from "./displayContactTiming";
import type {AudioCue} from "./observer";
const n:DisplayContactAudioNotice={phase:"admitted",tick:10,source:7,recipient:12,sourceId:"shortbowman",sourceOwner:0,recipientOwner:1,x:4,y:1,z:6};
const c:AudioCue={group:"hit",slot:12,unitId:"clubman",sourceUnitId:"shortbowman",displaySourceSlot:7,displaySourceOwner:0,displayRecipientOwner:1,surface:"cloth",at:{x:4,y:6}};
const note=(phase:DisplayContactAudioNotice["phase"],patch:Partial<DisplayContactAudioNotice>={})=>({...n,phase,...patch});
describe("audio follows only an already admitted illustrative contact",()=>{
 it("defers exactly one native surviving paired cue, silently prewarms it, and consumes arrival once",()=>{
  const t=new DisplayContactAudioTiming(),warm=vi.fn();
  expect(t.notice(n,true)).toBeUndefined();
  const release:AudioCue={group:"impact",slot:7,unitId:"shortbowman",at:{x:1,y:2}};
  expect(t.defer([release,c],10,warm)).toEqual([release]);expect(warm).toHaveBeenCalledOnce();expect(warm).toHaveBeenCalledWith(c);
  expect(t.notice(note("arrived"),true)).toEqual(c);expect(t.notice(note("arrived"),true)).toBeUndefined();
 });
 it("falls back immediately when absent, rejected, ambiguous, wrong identity/owner/tick, terminal loss, or unavailable audio",()=>{
  const t=new DisplayContactAudioTiming(),warm=vi.fn();
  expect(t.defer([c],10,warm)).toEqual([c]);t.notice(note("fallback"),true);expect(t.defer([c],10,warm)).toEqual([c]);
  t.notice(n,true);for(const wrong of [{...c,displaySourceSlot:undefined},{...c,displaySourceOwner:2},{...c,displayRecipientOwner:2},{...c,sourceUnitId:"trebuchet"},{...c,slot:13},{...c,confirmedLoss:true},{...c,group:"fall" as const}])expect(t.defer([wrong],10,warm)).toEqual([wrong]);
  expect(t.defer([c],11,warm)).toEqual([c]);expect(t.notice(note("arrived"),true)).toBeUndefined();
  t.notice(n,false);expect(t.defer([c],10,warm)).toEqual([c]);expect(warm).not.toHaveBeenCalled();
 });
 it("discard, reset, disabled arrival and expiration never replay native contact",()=>{
  const warm=vi.fn();for(const reason of ["discarded","clear","mute","expire"]){const t=new DisplayContactAudioTiming();t.notice(n,true);expect(t.defer([c],10,warm)).toEqual([]);if(reason==="discarded")t.notice(note("discarded"),true);if(reason==="clear")t.clear();if(reason==="expire")t.expire(211);expect(t.notice(note("arrived"),reason!=="mute")).toBeUndefined();}
 });
 it("keeps signed structure recipients separate and never makes sound without native cue",()=>{
  const t=new DisplayContactAudioTiming(),warm=vi.fn();t.notice(note("admitted",{recipient:~12}),true);expect(t.defer([c],10,warm)).toEqual([c]);
  const {unitId:ignored,...base}=c;const structure:AudioCue={...base,structure:true};expect(t.defer([structure],10,warm)).toEqual([]);expect(t.notice(note("arrived",{recipient:~12}),true)).toEqual(structure);
  t.notice(n,true);expect(t.notice(note("arrived"),true)).toBeUndefined();
 });
});
