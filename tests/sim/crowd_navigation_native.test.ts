// A fictional game-character presentation/crowd locomotion witness. No weapon, targeting or attack changes.
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {fxFromJsonNumber as fx,SCALE} from '../../src/sim/math/fixed';
import {spawnCatalogUnit} from '../../src/sim/pathing/session';
import {createDawnRuntime,stepDawnRuntime,serializeSnapshot} from '../../src/sim/simWorker';
import {enqueueCommand,computeSimStateHash64} from '../../src/sim/worldState';
import {Terrain} from '../../src/sim/world/tileMap';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
function fixture(n:number,wooded:boolean,active:boolean){
 const seed=91177,lobby=defaultSkirmishLobbyConfig(registry,seed);Object.assign(lobby,{mapTypeId:'great_plains',mapSizeId:n>=72?'small':'tiny',gameModeId:'deathmatch',startAge:6,endAge:6,populationCap:1200});
 for(let p=0;p<2;p++)Object.assign(lobby.slots[p]!,{occupied:true,kind:'human',team:p+1});if(active)lobby.crowdNavigationVersion=1;
 const rt=createDawnRuntime(registry,seed,2,{lobby}),w=rt.world,e=w.entities, W=rt.mapWidth;
 // Isolated fixture arena: the same boundary, terrain occupancy and positions on both rules. Not public map changes.
 const shift=n>=72?20:0,center=[44+shift,44+shift],span=Math.ceil(Math.sqrt(n)),ids:number[]=[];
 for(let y=28+shift;y<62+shift;y++)for(let x=14+shift;x<75+shift;x++){const i=y*W+x;w.match.tiles[i]=Terrain.Grass;w.match.occupied[i]=0;}
 if(wooded){for(const [x0,y0,r] of ([[43,42,3],[40,51,2],[49,35,2]] as const))for(let y=y0-r+shift;y<=y0+r+shift;y++)for(let x=x0-r+shift;x<=x0+r+shift;x++)if((x-x0-shift)**2+(y-y0-shift)**2<=r*r){let i=y*W+x;w.match.tiles[i]=Terrain.Forest;w.match.occupied[i]=1;}}
 for(let owner=0;owner<2;owner++)for(let j=0;j<n;j++){
  const row=Math.floor(j/span),col=j%span,x=center[0]!+(owner?1:-1)*((n>=72?9:6)+row*1.35+.10*Math.sin(col*2.7)),y=center[1]!-span*.72+col*1.45+.19*Math.cos(row*1.8+owner);
  expect(w.match.occupied[Math.floor(y)*W+Math.floor(x)]).toBe(0);
  const id=spawnCatalogUnit(rt.session,{owner,contentId:'bastion_swordsman',x:fx(x),y:fx(y)});expect(id).toBeGreaterThanOrEqual(0);ids.push(id);
 }
 for(let owner=0;owner<2;owner++)expect(enqueueCommand(w,{type:'attackMove',playerId:owner,entityIds:ids.slice(owner*n,(owner+1)*n),x:fx(center[0]!+(owner?-6:6)),y:fx(center[1]!),tick:0}).ok).toBe(true);
 return{rt,w,e,ids};
}
function run(n:number,wooded:boolean,active:boolean){const{rt,w,e,ids}=fixture(n,wooded,active),seen=new Set<number>(),witness=new Set<number>(),previous=new Map(ids.map(id=>[id,[e.posX[id]!,e.posY[id]!] as [number,number]])),idle=new Uint16Array(ids.length);let stationaryActorTicks=0,prolongedActorTicks=0,longest=0,contactCount=0,participate120=0,alive120=0,terrainViolation=0;
 const durations=[];for(let t=0;t<260;t++){
  const start=performance.now();stepDawnRuntime(rt,'none');durations.push(performance.now()-start);
  const packet=serializeSnapshot(rt);for(let i=0;i<packet.contacts.length;i+=2){const id=packet.contacts[i]!;if(ids.includes(id)&&ids.includes(packet.contacts[i+1]!)){seen.add(id);contactCount++;}}
  for(const [j,id] of ids.entries()){
   if(!e.alive[id])continue;const last=previous.get(id)!,px=e.posX[id]!,py=e.posY[id]!,moved=(px-last[0])**2+(py-last[1])**2>=(SCALE*.01)**2;last[0]=px;last[1]=py;
   if(!rt.session.grid.isWalkable(px>>16,py>>16,e.owner[id]!))terrainViolation++;
   if(moved||e.cooldown[id]!>0||e.orderType[id]===0)idle[j]=0;else{idle[j]=(idle[j]??0)+1;stationaryActorTicks++;longest=Math.max(longest,idle[j]!);if(idle[j]!>=20){witness.add(id);prolongedActorTicks++;}}
  }
  if(t===119){participate120=seen.size;alive120=ids.filter(id=>e.alive[id]).length;}
 }
 durations.sort((a,b)=>a-b);return{n:n*2,wooded,active,participants:seen.size,participate120,alive120,alive:ids.filter(id=>e.alive[id]).length,contactCount,stationaryActorTicks,prolongedActorTicks,longest,blockedCharacters:witness.size,terrainViolation,p95:durations[Math.floor(durations.length*.95)],hash:String(computeSimStateHash64(w))};}
// The native fictional melee fixture is an observational crowd mobility
// witness, not a change to combat. Do not equate every stationary frame
// with blockage: cooldown/order state only gives a conservative proxy.
it('preserves the smaller wooded native scene exactly',()=>{
 const old=run(24,true,false),current=run(24,true,true);
 expect(current.terrainViolation).toBe(0);expect(current.hash).toBe(old.hash);
},180000);
for(const[n,wooded]of[[48,true],[72,false],[96,true]]as const)it(`reduces prolonged stationary time in native ${n*2}-character ${wooded?'wooded':'open'} crowd`,()=>{
 const old=run(n,wooded,false),current=run(n,wooded,true);
 expect(current.terrainViolation).toBe(0);
 expect(current.stationaryActorTicks).toBeLessThan(old.stationaryActorTicks);
 expect(current.prolongedActorTicks).toBeLessThan(old.prolongedActorTicks);
 expect(current.blockedCharacters).toBeLessThan(old.blockedCharacters);
},180000);
