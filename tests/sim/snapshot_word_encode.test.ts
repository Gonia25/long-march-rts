import {it,expect} from 'vitest';
import {createSimWorld,EntityFlag,spawnEntity,spawnBuilding,spawnResourceSite} from '../../src/sim/worldState';
import {createMatchTables} from '../../src/sim/world/matchState';
import {NavalOrder} from '../../src/sim/world/navalOrders';
import {recordFieldAction} from '../../src/sim/world/fieldEvents';
import {encodeLmr1Snapshot as before} from './fixtures/renderSnapshotScalar';
import {encodeLmr1Snapshot as after} from '../../src/sim/serialization/renderSnapshot';
function fixture(players:number,n:number,b:number,r:number){const w=createSimWorld({playerCount:players,populationCap:1200,seed:42});w.match=createMatchTables(96,96,w.entities.capacity);
  for(let p=0;p<players;p++){w.players.age[p]=1+p*2;w.players.civIndex[p]=p;}
  for(let i=0;i<n;i++)spawnEntity(w,{owner:i%players,typeIndex:i%168,kind:0,x:Math.imul(i,243271),y:Math.imul(i,-19733),facing:i*23,hp:200});
  for(let i=0;i<b;i++)spawnBuilding(w,{owner:i%players,typeIndex:i%55,tileX:i%96,tileY:i*3%96,hp:500});
  for(let i=0;i<r;i++){spawnResourceSite(w,{resourceIndex:i%6,tileX:i%96,tileY:i*7%96,remaining:100+i});w.match.siteKind[i]=i%14;}
  for(let i=0;i<n;i++){if(i%13===0){w.entities.alive[i]=0;w.entities.orderType[i]=i%2===0?NavalOrder.Embarked:0;}else if(i%7===0)w.entities.stateFlags[i]!|=EntityFlag.Stealthed;w.entities.cooldown[i]=i%520-10;w.match.assignedSite[i]=r?i%r:-1;w.match.carryResource[i]=i%7-1;w.match.carryAmount[i]=i%400;w.entities.stance[i]=i%4;if(i%9===0)recordFieldAction(w,i,'cast');}
  for(let i=1;i<b;i+=23)w.buildings.alive[i]=0;for(let i=1;i<r;i+=31)w.resourceSites.alive[i]=0;w.tick=1;
  return w;
}
it('preserves the frozen old LMR1 packet exactly across all native pool sizes and observer modes',()=>{
  for(const [players,n,b,r] of [[2,12,10,200],[2,400,200,600],[4,4800,2000,6000],[8,9600,4000,12000]] as const){
    const w=fixture(players,n,b,r);for(const observer of [undefined,0,players-1]){
      const a=before(w,observer),z=after(w,observer);expect(Buffer.from(z).equals(Buffer.from(a))).toBe(true);
    }
  }
});
