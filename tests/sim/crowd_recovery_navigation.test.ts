import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {fxFromJsonNumber as fx,SCALE} from '../../src/sim/math/fixed';
import {attachCombatPathing,spawnCatalogBuilding,spawnCatalogUnit,stepPathing} from '../../src/sim/pathing';
import {stepAttackMove} from '../../src/sim/systems/attackMove';
import {ORDER_NONE,ORDER_HOLD} from '../../src/sim/pathing/session';
import {createSimWorld,enqueueCommand,computeSimStateHash64} from '../../src/sim/worldState';
import {bindLobbyMatch} from '../../src/sim/serialization/matchRules';
import {cornerDetour} from '../../src/sim/pathing/avoidance';
import {clearRoute} from '../../src/sim/pathing/route';
import {Terrain} from '../../src/sim/world/tileMap';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync('docs/GAME_DESIGN_DOCUMENT.md','utf8'),buildPlan:readFileSync('docs/BUILD_PLAN.md','utf8')};
function stage(n:number,kind:string,version:2|3){
 const w=createSimWorld({registry,seed:317,playerCount:2,populationCap:1200});const session=attachCombatPathing(w,registry,{width:96,height:96,docs});const age=kind==='mixed'?18:1;w.players.age.fill(age);w.players.popCap.fill(1200);
 const lobby=defaultSkirmishLobbyConfig(registry,317);lobby.mapSizeId='tiny';lobby.startAge=lobby.endAge=age;lobby.populationCap=1200;lobby.crowdNavigationVersion=version;bindLobbyMatch(w,lobby);
 const ids:number[]=[],e=w.entities,cols=Math.min(24,Math.ceil(Math.sqrt(n))),rows=Math.ceil(n/cols);
 if(kind==='wooded'||kind==='mixed')for(let x=45;x<=51;x++)for(let y=21;y<=74;y++)if((y>=34&&y<=42)||(y>=52&&y<=63)){w.match.tiles[y*96+x]=Terrain.Forest;w.match.occupied[y*96+x]=1;}
 if(kind==='bottleneck')for(let x=45;x<=51;x++)for(let y=0;y<96;y++)if(y<44||y>51){w.match.tiles[y*96+x]=Terrain.Forest;w.match.occupied[y*96+x]=1;}
 if(kind==='city')for(const [x0,y0] of [[43,31],[43,42],[43,53],[51,36],[51,47],[51,58]])for(let y=y0!;y<y0!+5;y++)for(let x=x0!;x<x0!+4;x++)w.match.occupied[y*96+x]=1;
 const blockers:number[]=[];if(kind==='city'||kind==='bottleneck')for(let j=0;j<4;j++)blockers.push(spawnCatalogUnit(session,{contentId:'civilian',owner:0,x:fx(55.2+j*.82),y:fx(48.5)}));
 const types=kind==='mixed'?['civilian','exo_trooper','synth_construct','singularity_colossus','bio_restorer']:['civilian'];
 for(let j=0;j<n;j++){const row=Math.floor(j/cols),col=j%cols;ids.push(spawnCatalogUnit(session,{contentId:types[j%types.length]!,owner:0,x:fx((n>300?12:23)+col*1.1+.12*Math.sin(row*1.7)),y:fx(48-rows*.65+row*1.3+.16*Math.cos(col*1.4))}));}
 expect(enqueueCommand(w,{type:'move',playerId:0,entityIds:ids,x:fx(70.5),y:fx(48.5),tick:0}).ok).toBe(true);
 if(blockers.length)expect(enqueueCommand(w,{type:'holdPosition',playerId:0,entityIds:blockers,tick:0}).ok).toBe(true);
 return{w,session,e,ids,blockers};
}
function run(n:number,kind:string,version:2|3){const {w,session,e,ids,blockers}=stage(n,kind,version);const ticks=n>300?1600:900,stalls=new Uint16Array(n),previous=new Map(ids.map(id=>[id,[e.posX[id]!,e.posY[id]!]]));let stallActorTicks=0,longest=0,illegal=0,picked80=0,finished=0,finish=-1,collisionActorTicks=0;const start=performance.now(),samples=[];
 for(let t=0;t<ticks;t++){
  const s=performance.now();stepAttackMove(w);stepPathing(w);samples.push(performance.now()-s);w.tick++;
  for(const [j,id] of ids.entries()){
   const last=previous.get(id)!,px=e.posX[id]!,py=e.posY[id]!,d=(px-last[0]!)**2+(py-last[1]!)**2;
   if(e.orderType[id]!==ORDER_NONE&&e.orderType[id]!==ORDER_HOLD&&d<(SCALE*.01)**2){stalls[j]=(stalls[j]??0)+1;stallActorTicks++;longest=Math.max(longest,stalls[j]!);}else stalls[j]=0;
   last[0]=px;last[1]=py;
   if(!session.grid.isWalkable(px>>16,py>>16,0))illegal++;
  }
  if(t===79)picked80=ids.filter(id=>e.posX[id]!>fx(43)).length;
  if(t%20===0){const all=[...ids,...blockers];for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i]!,b=all[j]!;if((e.posX[a]!-e.posX[b]!)**2+(e.posY[a]!-e.posY[b]!)**2<(SCALE*.55)**2)collisionActorTicks++;}}
  finished=ids.filter(id=>e.orderType[id]===ORDER_NONE).length;if(finished===n){finish=t+1;break;}
 }
 const sorted=samples.sort((a,b)=>a-b);return{n,kind,version,finished,finish,stallActorTicks,longest,picked80,illegal,collisionActorTicks,ms:performance.now()-start,p95:sorted[Math.floor(sorted.length*.95)],hash:String(computeSimStateHash64(w)),ends:ids.map(id=>[e.posX[id]!/SCALE,e.posY[id]!/SCALE])};
}
// Fresh marker3 must preserve ordinary movement without illegal terrain or
// turning congestion into permanent waiting. Deterministic native order path.
for(const [n,kind] of [[24,'open'],[48,'wooded'],[36,'city'],[120,'bottleneck'],[300,'mixed'],[1200,'wooded']] as const)it(`recovery ${n}-person ${kind} crossing`,()=>{
 const old=run(n,kind,2),current=run(n,kind,3);
 const summary=(r:ReturnType<typeof run>)=>({finish:r.finish,finished:r.finished,illegal:r.illegal,longest:r.longest,collisionActorTicks:r.collisionActorTicks,p95:r.p95,hash:r.hash});
 console.log(JSON.stringify({old:summary(old),current:summary(current)}));
 expect(current.illegal).toBe(0);expect(current.finished).toBe(n);expect(current.longest).toBeLessThan(80);
 expect(current.finish).toBeLessThanOrEqual(old.finish+35);
},180000);


it.each([2,3] as const)('keeps owned gate access and blocked other-owner gate for ordinary movement v%s',(version)=>{
 const w=createSimWorld({registry,seed:713,playerCount:2,populationCap:1200});const session=attachCombatPathing(w,registry,{width:64,height:64,docs});w.players.age.fill(18);w.players.popCap.fill(1200);
 const lobby=defaultSkirmishLobbyConfig(registry,713);lobby.mapSizeId='tiny';lobby.startAge=lobby.endAge=18;lobby.crowdNavigationVersion=version;bindLobbyMatch(w,lobby);
 for(let x=0;x<64;x++)if(x<20||x>22)session.grid.blockRect(x,30,1,1);
 spawnCatalogBuilding(session,{owner:0,contentId:'wall_gate',tileX:20,tileY:30});
 const friend=spawnCatalogUnit(session,{owner:0,contentId:'civilian',x:fx(21),y:fx(28)}),other=spawnCatalogUnit(session,{owner:1,contentId:'civilian',x:fx(21),y:fx(26)});
 for(const [owner,id]of [[0,friend],[1,other]] as const)expect(enqueueCommand(w,{type:'move',tick:0,playerId:owner,entityIds:[id],x:fx(21),y:fx(34)}).ok).toBe(true);
 for(let t=0;t<160;t++){stepAttackMove(w);stepPathing(w);w.tick++;}
 expect(w.entities.posY[friend]!).toBeGreaterThan(fx(32));expect(w.entities.posY[other]!).toBeLessThan(fx(30));
});

it('finds a legal reconnecting wider pedestrian pocket that a short pocket cannot see',()=>{
 const w=createSimWorld({registry,seed:211,playerCount:2,populationCap:1200});const session=attachCombatPathing(w,registry,{width:64,height:64,docs});w.players.age.fill(1);w.players.popCap.fill(1200);
 const walker=spawnCatalogUnit(session,{owner:0,contentId:'civilian',x:fx(41.0),y:fx(40.0)});
 for(let j=0;j<7;j++)spawnCatalogUnit(session,{owner:0,contentId:'civilian',x:fx(40.5),y:fx(38.5+j*.5)});
 const step=fx(.25),gx=fx(30),gy=fx(40),edge=(x:number,y:number,nx:number,ny:number)=>clearRoute(session.grid,0,x,y,nx,ny);
 const old=cornerDetour(w,walker,step,gx,gy,edge,undefined,undefined,true);
 const wide=cornerDetour(w,walker,step,gx,gy,edge,undefined,undefined,true,undefined,11,(x,y)=>edge(x,y,gx,gy));
 expect(old).toBeUndefined();expect(wide).toBeDefined();
 const px=w.entities.posX[walker]!,py=w.entities.posY[walker]!;
 expect(edge(px,py,px+wide!.x,py+wide!.y)).toBe(true);
 expect(Math.hypot(wide!.x,wide!.y)).toBeGreaterThan(0);
});
