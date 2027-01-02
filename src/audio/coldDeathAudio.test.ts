import {describe,it,expect,vi,afterEach} from 'vitest';
import type {AudioCue} from './observer';
import type {HearthMix} from './mix';
import {UnitSfx,SonicWindowBudget,ownsConfirmedDeath,renderSonicClip,type SonicRecipe} from './unitSonicAudio';
import {CombatFoley} from './combat';
const cue:AudioCue={unitId:'clubman',sourceUnitId:'shortbowman',group:'fall',confirmedLoss:true,surface:'guard',at:{x:4,y:6},voiceClass:'clubman',sfx:'death_1'};
const post=vi.fn();let worker:any;
function makeBrowser(){vi.stubGlobal('window',{});vi.stubGlobal('document',{});vi.stubGlobal('fetch',vi.fn(async()=>({ok:false})));vi.stubGlobal('Worker',class{onmessage:any;onerror:any;constructor(){worker=this;}postMessage(x:any){post(x);}terminate(){}});}
function makeMix(){const ctx={currentTime:1,state:'running',createBuffer:(_c:number,n:number,sr:number)=>{const a=new Float32Array(n);return{duration:n/sr,getChannelData:()=>a};}};const playBuffer=vi.fn(()=>({source:{},gain:{}})),start=vi.fn();return{ctx,playBuffer,start,mix:{ctx,playBuffer,start} as unknown as HearthMix};}
function finishLast(){const {key,recipe}=post.mock.calls.at(-1)![0] as {key:string,recipe:SonicRecipe};worker.onmessage({data:{key,samples:renderSonicClip(recipe)}});return recipe;}
afterEach(()=>{vi.unstubAllGlobals();post.mockClear();});
describe('exact cold confirmed loss audio',()=>{
 it('when bank unavailable, reserves one actual native loss, uses original ID worker within short grace, and suppresses generic fallback',()=>{
  makeBrowser();const s=makeMix(),heard=vi.fn(),u=new UnitSfx(heard),b=new SonicWindowBudget();
  expect(u.canSound(cue)).toBe(false);expect(ownsConfirmedDeath(cue)).toBe(true);
  expect(u.play(s.mix,[cue],undefined,b)).toBeUndefined();expect(s.playBuffer).not.toHaveBeenCalled();expect(post).toHaveBeenCalledOnce();
  new CombatFoley().play(s.mix,[cue],undefined,2,true,true,ownsConfirmedDeath);expect(s.start).not.toHaveBeenCalled();
  s.ctx.currentTime+=.02;const recipe=finishLast();expect(recipe).toMatchObject({id:'clubman',stage:'death',deathOnly:true});
  expect(s.playBuffer).toHaveBeenCalledOnce();expect(heard).toHaveBeenCalledExactlyOnceWith('unit:clubman:death');
  u.play(s.mix,[cue],undefined,b);expect(s.playBuffer).toHaveBeenCalledOnce();u.reset();
 });
 it('silently prepares actual visible IDs, then plays immediately from ready own-identity worker fallback even if bank remains unavailable',()=>{
  makeBrowser();const s=makeMix(),u=new UnitSfx(),b=new SonicWindowBudget();u.prepare(s.mix,['clubman','clubman']);expect(post).toHaveBeenCalledOnce();
  finishLast();expect(s.playBuffer).not.toHaveBeenCalled();expect(u.canSound(cue)).toBe(true);expect(u.play(s.mix,[cue],undefined,b)).toBe('unit:clubman:death');expect(s.playBuffer).toHaveBeenCalledOnce();u.reset();
 });
 it('does not replay expired, muted/reset, or off-camera native loss, nor creates audio from old unmatched fall',()=>{
  for(const reason of ['expire','cancel','camera']){post.mockClear();makeBrowser();const s=makeMix(),u=new UnitSfx(),b=new SonicWindowBudget();u.play(s.mix,[cue],undefined,b);if(reason==='expire')s.ctx.currentTime+=.16;if(reason==='cancel')u.cancelColdDeaths();if(reason==='camera')u.setListener({x:1000,y:1000,zoom:18,yaw:45});finishLast();expect(s.playBuffer,reason).not.toHaveBeenCalled();u.reset();}
  makeBrowser();const s=makeMix(),u=new UnitSfx(),b=new SonicWindowBudget();const old={...cue,confirmedLoss:false};expect(ownsConfirmedDeath(old)).toBe(false);expect(u.play(s.mix,[old],undefined,b)).toBeUndefined();expect(s.playBuffer).not.toHaveBeenCalled();u.reset();
 });
});
