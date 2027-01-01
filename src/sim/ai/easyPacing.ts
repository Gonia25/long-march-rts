import {getLobbyMatch,usesCorrectedGameplayRules} from '../serialization/matchRules';
import {SIM_TICK_HZ} from '../world/clock';
import {QueueKindCode,queueOffset} from '../world/matchState';
import {openingPlan} from './hearthPace';
import {ORDER_ATTACK_MOVE,ORDER_ATTACK,TARGET_BUILDING} from '../pathing/session';
import {waterFocusedMap} from './strategicMap';
import type {DirectorContext} from './types';

/** Easy's small late-start opening mirrors the Hearth invitation to learn.
 * It spends ordinary resources, defends its settlement and grows gradually.
 * No income, damage, HP, fog or player rules are changed. */
export function paceEasyLateStart(ctx:DirectorContext):void {
 const {world,runtime,perception,commands}=ctx;
 const lobby=getLobbyMatch(world)?.config;
 // Inland Sea preserves a continuous land ring; unlike separate islands
 // and continents it does not need a large ferry-ready standing army.
 if(!usesCorrectedGameplayRules(world)||ctx.difficulty!=='easy'||perception.age<4||lobby?.gameModeId!=='standard'||lobby.startAge<4||(waterFocusedMap(ctx)&&world.match.mapTypeId!=='inland_sea')||!commands.some(c=>c.type==='train'||c.type==='attack'||c.type==='attackMove'))return;
 const home=perception.ownBuildings.find(b=>runtime.registry.buildings[world.buildings.typeIndex[b]!]!.id==='home_base');
 if(home===undefined)return;
 const seconds=Math.floor(world.tick/SIM_TICK_HZ),start=openingPlan(ctx).start;
 const limit=seconds<start?2:Math.min(7,3+Math.floor(Math.max(0,seconds-900)/180));
 const workerLimit=seconds<start?10:Math.min(17,12+Math.floor(Math.max(0,seconds-900)/240));
 let workers=perception.civilians.length;
 let army=perception.military.length;
 const registry=runtime.registry;
 const combat=(id:string)=>id!=='civilian'&&!!(registry.unitsById.get(id)??registry.mercenariesById.get(id));
 for(const b of perception.ownBuildings)for(let q=0;q<world.buildings.queueCount[b]!;q++){
  const offset=queueOffset(b,q);if(world.match.queueKind[offset]!==QueueKindCode.Unit)continue;
  const index=world.match.queueIndex[offset]!&0x7ff,u=registry.units[index]??registry.mercenaries[index-registry.units.length];
  if(u?.id==='civilian')workers++;else if(u&&combat(u.id))army++;
 }
 const hx=world.buildings.tileX[home]!+2,hy=world.buildings.tileY[home]!+2;
 const local=(x:number,y:number)=>((x>>16)-hx)**2+((y>>16)-hy)**2<=18**2;
 // Easy sends limited patrols rather than marching its entire reserve
 // whenever a contact appears. Count already deployed actors and pending
 // remote orders so the director cannot trickle the whole army out over
 // successive ticks. Local defence keeps all standing units available.
 const raidLimit=seconds<start?0:Math.min(4,2+Math.floor((seconds-start)/240));
 const deployed=new Set<number>();
 const e=world.entities;
 for(const id of perception.military){
  const target=e.orderType[id]===ORDER_ATTACK?(world.match.targetKind[id]===TARGET_BUILDING?perception.visibleEnemyBuildings:perception.scoutedEnemies).find(t=>t.slot===e.orderTarget[id]):undefined;
  if(!local(e.posX[id]!,e.posY[id]!)||(e.orderType[id]===ORDER_ATTACK_MOVE&&!local(e.orderX[id]!,e.orderY[id]!))||(target&&!local(target.x,target.y)))deployed.add(id);
 }
 let kept=0;
 for(let c of commands){
  if(c.type==='train'&&c.unitId==='civilian'){if(workers>=workerLimit)continue;workers++;}
  // Easy deliberately checks its military queues less frequently. Paid
  // reinforcements still spawn normally; no resource or combat bonuses.
  if(c.type==='train'&&combat(c.unitId)){if(army>=limit||seconds%30!==ctx.playerId%5)continue;army++;}
  if(c.type==='attackMove'||c.type==='attack'){
   const targetId=c.type==='attack'?c.targetId:undefined;
   const contact=c.type==='attack'?(c.targetKind==='unit'?perception.scoutedEnemies:perception.visibleEnemyBuildings).find(t=>t.slot===targetId):undefined;
   const nearby=c.type==='attackMove'?local(c.x,c.y):!!contact&&local(contact.x,contact.y);
   if(!nearby){
    if(seconds<start)continue;
    const ids=c.entityIds.filter(id=>{
     if(deployed.has(id))return true;
     if(deployed.size>=raidLimit)return false;
     deployed.add(id);return true;
    });
    if(!ids.length)continue;
    c={...c,entityIds:ids};
   }
  }
  commands[kept++]=c;
 }
 commands.length=kept;
}
