import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {fxFromJsonNumber as fx,SCALE} from '../../src/sim/math/fixed';
import {attachCombatPathing,spawnCatalogUnit,stepPathing} from '../../src/sim/pathing';
import {stepAttackMove} from '../../src/sim/systems/attackMove';
import {ORDER_NONE} from '../../src/sim/pathing/session';
import {createSimWorld,enqueueCommand,computeSimStateHash64} from '../../src/sim/worldState';
import {bindLobbyMatch} from '../../src/sim/serialization/matchRules';
import {Terrain} from '../../src/sim/world/tileMap';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync('docs/GAME_DESIGN_DOCUMENT.md','utf8'),buildPlan:readFileSync('docs/BUILD_PLAN.md','utf8')};
function stage(n:number,kind:string,active:boolean){
 const w=createSimWorld({registry,seed:317,playerCount:2,populationCap:1200});const session=attachCombatPathing(w,registry,{width:96,height:96,docs});w.players.age.fill(1);w.players.popCap.fill(1200);
 const lobby=defaultSkirmishLobbyConfig(registry,317);lobby.mapSizeId='tiny';lobby.startAge=lobby.endAge=1;lobby.populationCap=1200;if(active)lobby.crowdNavigationVersion=1;bindLobbyMatch(w,lobby);
 const ids:number[]=[],e=w.entities,cols=Math.min(24,Math.ceil(Math.sqrt(n))),rows=Math.ceil(n/cols);
 if(kind==='wooded')for(let x=45;x<=51;x++)for(let y=21;y<=74;y++)if((y>=34&&y<=42)||(y>=52&&y<=63)){w.match.tiles[y*96+x]=Terrain.Forest;w.match.occupied[y*96+x]=1;}
 if(kind==='bottleneck')for(let x=45;x<=51;x++)for(let y=0;y<96;y++)if(y<44||y>51){w.match.tiles[y*96+x]=Terrain.Forest;w.match.occupied[y*96+x]=1;}
 if(kind==='islands')for(let y=0;y<96;y++)w.match.tiles[y*96+48]=Terrain.Water;
 for(let j=0;j<n;j++){const row=Math.floor(j/cols),col=j%cols;ids.push(spawnCatalogUnit(session,{contentId:'civilian',owner:0,x:fx((n>300?12:23)+col*1.1+.12*Math.sin(row*1.7)),y:fx(48-rows*.65+row*1.3+.16*Math.cos(col*1.4))}));}
 expect(enqueueCommand(w,{type:'move',playerId:0,entityIds:ids,x:fx(70.5),y:fx(48.5),tick:0}).ok).toBe(true);
 return{w,session,e,ids};
}
function run(n:number,kind:string,active:boolean){const {w,session,e,ids}=stage(n,kind,active);const ticks=800,stalls=new Uint16Array(n),previous=new Map(ids.map(id=>[id,[e.posX[id]!,e.posY[id]!]]));let stallActorTicks=0,longest=0,illegal=0,picked80=0,finished=0,finish=-1,collisionActorTicks=0;const start=performance.now(),samples=[];
 for(let t=0;t<ticks;t++){
  const s=performance.now();stepAttackMove(w);stepPathing(w);samples.push(performance.now()-s);w.tick++;
  for(const [j,id] of ids.entries()){
   const last=previous.get(id)!,px=e.posX[id]!,py=e.posY[id]!,d=(px-last[0]!)**2+(py-last[1]!)**2;
   if(e.orderType[id]!==ORDER_NONE&&d<(SCALE*.01)**2){stalls[j]=(stalls[j]??0)+1;stallActorTicks++;longest=Math.max(longest,stalls[j]!);}else stalls[j]=0;
   last[0]=px;last[1]=py;
   if(!session.grid.isWalkable(px>>16,py>>16,0))illegal++;
  }
  if(t===79)picked80=ids.filter(id=>e.posX[id]!>fx(43)).length;
  if(t%20===0){for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const a=ids[i]!,b=ids[j]!;if((e.posX[a]!-e.posX[b]!)**2+(e.posY[a]!-e.posY[b]!)**2<(SCALE*.55)**2)collisionActorTicks++;}}
  finished=ids.filter(id=>e.orderType[id]===ORDER_NONE).length;if(finished===n){finish=t+1;break;}
 }
 const sorted=samples.sort((a,b)=>a-b);return{n,kind,active,finished,finish,stallActorTicks,longest,picked80,illegal,collisionActorTicks,ms:performance.now()-start,p95:sorted[Math.floor(sorted.length*.95)],hash:String(computeSimStateHash64(w)),ends:ids.map(id=>[e.posX[id]!/SCALE,e.posY[id]!/SCALE])};
}
// CI regression: actual ordinary group move, identical scene for both rules.
for(const [n,kind] of [[120,'bottleneck'],[300,'wooded']] as const)it(`reserved lanes improve ordinary ${n}-person ${kind} crossing`,()=>{
 const old=run(n,kind,false),current=run(n,kind,true);
 expect(current.illegal).toBe(0);expect(current.finished).toBe(n);
 expect(current.finish).toBeLessThan(old.finish);
 expect(current.collisionActorTicks).toBeLessThan(old.collisionActorTicks);
},180000);
