/** Use actual ferry commands and canonical troop capacity, never reveal hidden
 * terrain or opponent positions. In flightless island matches the existing
 * troop ships turn stranded guards into a small landing party. */
import { getLobbyMatch } from "../serialization/matchRules";
import { NavalOrder, embarked, loadingPlan, seatCost } from "../world/navalOrders";
import { Terrain } from "../world/tileMap";
import { SIM_TICK_HZ } from "../world/clock";
import { canAfford, latestLineUnit } from "./content";
import { isIslandMap, localDanger } from "./lateStrategy";
import { homeSlot } from "./hearthEconomy";
import { scoutZone } from "./hearthTactics";
import { knownWaterRoute } from "./reconRoute";
import type { DirectorContext } from "./types";

function active(ctx:DirectorContext){return !!getLobbyMatch(ctx.world)&&ctx.perception.age>=4&&isIslandMap(ctx);}
function unit(ctx:DirectorContext,id:number){return ctx.runtime.registry.units[ctx.world.entities.typeIndex[id]??-1];}
export function ferrySlot(ctx:DirectorContext){return ctx.perception.military.find(id=>unit(ctx,id)?.upgrade_line==="naval_transport");}
function groundParty(ctx:DirectorContext){return ctx.perception.military.filter(i=>{const u=unit(ctx,i);return u&&u.attack>0&&u.armor_class!=="air_unit"&&u.armor_class!=="naval_hull";});}
export function recruitFerry(ctx:DirectorContext):boolean{
 if(!active(ctx)||ctx.perception.age>=10||localDanger(ctx)||ferrySlot(ctx)!==undefined||groundParty(ctx).length<5)return false;
 const reg=ctx.runtime.registry,ship=latestLineUnit(reg,ctx.perception.age,"naval_transport");if(!ship)return false;
 const dock=ctx.perception.ownBuildings.find(i=>ctx.runtime.completedBuildings[i]===1&&reg.buildings[ctx.world.buildings.typeIndex[i]??-1]?.id===ship.building_id&&!ctx.world.buildings.queueCount[i]);
 if(dock===undefined||!canAfford(ctx.world,reg,ctx.playerId,ship.cost)||ctx.world.players.pop[ctx.playerId]!+ship.pop>ctx.world.players.popCap[ctx.playerId]!)return false;
 ctx.commands.push({type:"train",tick:ctx.world.tick,playerId:ctx.playerId,buildingSlot:dock,unitId:ship.id});return true;
}
/** Connected explored shore; only terrain with an actual previously observed
 * fog cell is inspected. Ignore transient occupancy as it can cut a village
 * into false islands. The standard path system validates the real landing. */
function homeLand(ctx:DirectorContext,home:number){
 const m=ctx.world.match,fog=ctx.runtime.fogByPlayer[ctx.playerId];if(!fog)return;
 const x=ctx.world.buildings.tileX[home]??0,y=ctx.world.buildings.tileY[home]??0,w=m.mapWidth,h=m.mapHeight;
 const cells=new Uint8Array(w*h),queue=[y*w+x];cells[queue[0]!]=1;
 for(let k=0;k<queue.length;k++){const i=queue[k]!,cx=i%w,cy=(i/w)|0;
  for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){const nx=cx+dx!,ny=cy+dy!;if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(cells[j]||!fog.cells[j]||m.tiles[j]===Terrain.Water)continue;cells[j]=1;queue.push(j);}
 }
 return cells;
}
export function commandFerry(ctx:DirectorContext){
 if(!active(ctx)||ctx.world.tick%(5*SIM_TICK_HZ)!==3)return;
 const ship=ferrySlot(ctx),home=homeSlot(ctx);if(ship===undefined||home===undefined)return;
 const plan=loadingPlan(unit(ctx,ship));if(!plan)return;
 const {world:w}=ctx,{entities:e,match:m}=w,fog=ctx.runtime.fogByPlayer[ctx.playerId];if(!fog)return;
 const land=homeLand(ctx,home);if(!land)return;
 const width=m.mapWidth;
 const tile=(i:number)=>((e.posY[i]??0)>>16)*width+((e.posX[i]??0)>>16);
 const cargo:number[]=[],boarding:number[]=[];
 for(let i=0;i<e.count;i++)if(e.owner[i]===ctx.playerId&&e.orderTarget[i]===ship){if(embarked(e,i))cargo.push(i);else if(e.alive[i]&&e.orderType[i]===NavalOrder.Embark)boarding.push(i);}
 if(boarding.length||e.orderType[ship]===NavalOrder.Land)return;
 if(cargo.length){
   const target=ctx.perception.visibleEnemyBuildings.find(b=>b.typeId==="home_base")??ctx.perception.visibleEnemyBuildings[0]??ctx.perception.scoutedEnemies[0];
   const hx=w.buildings.tileX[home]??0,hy=w.buildings.tileY[home]??0;
   const sx=(e.posX[ship]??0)>>16,sy=(e.posY[ship]??0)>>16;
   let best=Infinity,spot:{x:number;y:number}|undefined;
   for(let dy=-9;dy<=9;dy++)for(let dx=-9;dx<=9;dx++){
    const x=sx+dx,y=sy+dy;if(x<1||y<1||x>=width-1||y>=m.mapHeight-1)continue;
    const i=y*width+x;if(fog.cells[i]!==2||land[i]||m.occupied[i]||m.tiles[i]===Terrain.Water||(x-hx)**2+(y-hy)**2<18**2)continue;
    if(![i-width,i-1,i+1,i+width].some(j=>fog.cells[j]&&m.tiles[j]===Terrain.Water))continue;
    const score=target?((target.x>>16)-x)**2+((target.y>>16)-y)**2:dx*dx+dy*dy;
    if(score>=best)continue;best=score;spot={x:(x<<16)+32768,y:(y<<16)+32768};
   }
   if(spot&&target){ctx.commands.push({type:"land",playerId:ctx.playerId,tick:w.tick,transport:ship,...spot});return;}
   const search=target??scoutZone(ctx,hx,hy,Math.floor(w.tick/SIM_TICK_HZ));
   const route=knownWaterRoute(ctx,ship,search);if(route)ctx.commands.push({type:"move",playerId:ctx.playerId,tick:w.tick,entityIds:[ship],...route});
   return;
 }
 if(ctx.perception.age>=10||localDanger(ctx)||(!ctx.perception.scoutedEnemies.length&&!ctx.perception.visibleEnemyBuildings.length))return;
 const guards=groundParty(ctx).filter(i=>land[tile(i)]&&e.orderType[i]!==NavalOrder.Embark);
 if(guards.length<4)return;
 let remaining=plan.credits;const party:number[]=[];
 for(const i of guards){const cost=seatCost(plan,unit(ctx,i));if(cost>remaining)continue;party.push(i);remaining-=cost;if(party.length>=Math.min(8,guards.length-1))break;}
 if(party.length>=3)ctx.commands.push({type:"embark",playerId:ctx.playerId,tick:w.tick,transport:ship,entityIds:party});
}
/** Movement/direct attack directors must not undo in-progress boarding or
 * steal a cargo ship's landing order. Normal controls are unchanged. */
export function preserveFerryOrders(ctx:DirectorContext){
 if(!active(ctx))return;
 const ship=ferrySlot(ctx);if(ship===undefined)return;
 const e=ctx.world.entities;
 const newFerryOrder=ctx.commands.find(c=>(c.type==="embark"||c.type==="land")&&c.transport===ship);
 const boarding=ctx.perception.military.some(i=>e.orderType[i]===NavalOrder.Embark&&e.orderTarget[i]===ship);
 const explicitlyOrdered=new Set(newFerryOrder?.type==="embark"?newFerryOrder.entityIds:[]);
 for(let i=ctx.commands.length-1;i>=0;i--){const c=ctx.commands[i]!;
   if(c.type!=="attack"&&c.type!=="attackMove"&&c.type!=="move"&&c.type!=="holdPosition")continue;
   const ids=c.entityIds.filter(id=>!explicitlyOrdered.has(id)&&e.orderType[id]!==NavalOrder.Embark&&!(id===ship&&(e.orderType[id]===NavalOrder.Land||boarding||!!newFerryOrder)));
   if(!ids.length)ctx.commands.splice(i,1);else ctx.commands[i]={...c,entityIds:ids};
 }
}
