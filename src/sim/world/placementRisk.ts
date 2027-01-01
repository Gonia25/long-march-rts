/** Local human-only advisory. No world write, new game rule, or replay data. */
import {trainsHere} from "../data/forts";
import {availableMercenaries} from "../data/mercenaryRoster";
import {fxFloorToInt} from "../math/fixed";
import {tryGetCombatPathing} from "../pathing/session";
import type {Footprint} from "../pathing/perimeter";
import {availableSite,dropoffAccepts} from "../systems/gather";
import type {PlayerCommand,BuildCommand} from "../types";
import {costAmount,parseFootprint} from "./dataAccess";
import {OrderKind} from "./economyOrders";
import {validateBuildingPlacement} from "./placement";
import {isCivilian,type EconomySession} from "./session";
import {getPlayerStock} from "../worldState";
import {Terrain} from "./tileMap";

export interface PlacementRisk {workers:number; resources:string[]; producers?:number; unreachableFoundations?:number}

/** Label the same four-connected tile graph used by worker workPoint.
 * Gate transit remains possible, but work positions themselves must be open.
 * A blocked actor source can step into an adjacent open component. */
function graph(session:EconomySession,owner:number,added:Uint8Array){
 const m=session.world.match,w=m.mapWidth,h=m.mapHeight,n=w*h;
 const grid=tryGetCombatPathing(session.world)?.grid;
 const labels=new Int32Array(n),q=new Int32Array(n);
 const open=(i:number)=>m.tiles[i]!==Terrain.Water && !m.occupied[i]&&!added[i];
 const pass=(i:number)=>!added[i]&&m.tiles[i]!==Terrain.Water&&(!m.occupied[i]||!!grid?.canPassGate(owner,grid.gateOwner[i]!));
 const near=(i:number,visit:(j:number)=>void)=>{
  if(i%w>0)visit(i-1);if(i%w<w-1)visit(i+1);if(i>=w)visit(i-w);if(i<n-w)visit(i+w);
 };
 let group=0;
 for(let i=0;i<n;i++){
  if(labels[i]||!pass(i))continue;
  group++;labels[i]=group;q[0]=i;let end=1;
  for(let k=0;k<end;k++)near(q[k]!,j=>{if(!labels[j]&&pass(j)){labels[j]=group;q[end++]=j;}});
 }
 return {
  source(x:number,y:number){const groups=new Set<number>();if(x<0||y<0||x>=w||y>=h)return groups;const i=y*w+x;
   if(labels[i])groups.add(labels[i]!);else near(i,j=>{if(labels[j])groups.add(labels[j]!);});return groups;},
  rim(box:Footprint,groups:Set<number>){for(let y=box.y-1;y<=box.y+box.h;y++)for(let x=box.x-1;x<=box.x+box.w;x++){
   if(x<0||y<0||x>=w||y>=h||(x>=box.x&&x<box.x+box.w&&y>=box.y&&y<box.y+box.h))continue;
   const i=y*w+x;if(open(i)&&groups.has(labels[i]!))return true;
  }return false;}
 };
}

export function placementRisk(session:EconomySession,commands:readonly PlayerCommand[],owner=0):PlacementRisk|undefined{
 const {world,registry}=session,{match:m,entities:e,buildings:b,resourceSites:s}=world;
 const builds=commands.filter((c):c is BuildCommand=>c.type==="build"&&c.playerId===owner);
 if(!builds.length)return;
 const earlier=new Uint8Array(m.tiles.length);
 const mark=(mask:Uint8Array,c:BuildCommand)=>{
  const x=fxFloorToInt(c.x),y=fxFloorToInt(c.y),def=registry.buildingsById.get(c.buildingId);
  if(!def||!validateBuildingPlacement(session,owner,c.buildingId,x,y).ok)return false;
  const fp=parseFootprint(def.footprint);
  let changed=false;
  for(let dy=0;dy<fp.h;dy++)for(let dx=0;dx<fp.w;dx++){
   const i=(y+dy)*m.mapWidth+x+dx;if(!mask[i])changed=true;mask[i]=1;
  }
  return changed;
 };
 // Earlier input gestures may still be in the next-tick queue. Include
 // their predicted occupancy as the prior state to avoid a fast double tap
 // slipping two individually harmless foundations through the same gap.
 for(const c of world.commandQueue.commands)if(c.type==="build"&&c.playerId===owner)mark(earlier,c);
 const added=earlier.slice();
 let count=0;for(const c of builds)if(mark(added,c))count++;
 if(!count)return;
 const workers:number[]=[];
 for(let i=0;i<e.count;i++)if(e.alive[i]&&e.owner[i]===owner&&
   (e.orderType[i]===OrderKind.Gather||e.orderType[i]===OrderKind.Dropoff||e.orderType[i]===OrderKind.SeekLast))workers.push(i);
 // Match native spawning: ground units require an open land tile or
 // accessible friendly gate, hulls require an open Water/Ford tile, and
 // aircraft can always take off over their building. A new foundation can
 // remove a producer's last physical exit even if no civilians are working.
 const grid=tryGetCombatPathing(world)?.grid;
 const canExit=(box:Footprint,mask:Uint8Array,ship:boolean)=>{
  for(let y=box.y-1;y<=box.y+box.h;y++)for(let x=box.x-1;x<=box.x+box.w;x++){
   if(x<0||y<0||x>=m.mapWidth||y>=m.mapHeight||(x>=box.x&&x<box.x+box.w&&y>=box.y&&y<box.y+box.h))continue;
   const cell=y*m.mapWidth+x;
   if(mask[cell])continue;
   if(ship){if(!m.occupied[cell]&&(m.tiles[cell]===Terrain.Water||m.tiles[cell]===Terrain.Ford))return true;}
   else if((!m.occupied[cell]&&m.tiles[cell]!==Terrain.Water)||
     (grid&&grid.gateOwner[cell]!>=0&&grid.isWalkable(x,y,owner)))return true;
  }
  return false;
 };
 let producers=0;
 const age=world.players.age[owner]??1;
 for(let i=0;i<b.count;i++){
  if(!b.alive[i]||b.owner[i]!==owner||!session.buildingComplete[i])continue;
  const def=registry.buildings[b.typeIndex[i]!]!;
  const queued=(session.queues[i]??[]).filter(q=>q.kind==="unit").map(q=>registry.unitsById.get(q.id)??registry.mercenariesById.get(q.id));
  const eligible=[...registry.units.filter(u=>trainsHere(registry,def.id,u,age)),...availableMercenaries(registry,def.id,age),...queued];
  const ground=eligible.some(u=>u&&u.armor_class!=="naval_hull"&&u.armor_class!=="air_unit");
  const hull=eligible.some(u=>u?.armor_class==="naval_hull");
  if(!ground&&!hull)continue;
  const box={x:b.tileX[i]!,y:b.tileY[i]!,...parseFootprint(def.footprint)};
  if((ground&&canExit(box,earlier,false)&&!canExit(box,added,false))||
   (hull&&canExit(box,earlier,true)&&!canExit(box,added,true)))producers++;
 }
 // The selected-builder warning is intentionally conservative about
 // batch admission. A rejected/duplicate/over-budget construction would
 // not charge the player, so do not imply that it creates a stranded job.
 const planMask=new Uint8Array(m.tiles.length);
 const budget=registry.resources.types.map((_,r)=>getPlayerStock(world,owner,r));
 const plans:{box:Footprint;builders:number[]}[]=[];
 let planned=0,special=0;
 const plan=(c:BuildCommand,current:boolean)=>{
  const builders=[...new Set(c.entityIds)].filter(id=>e.alive[id]&&e.owner[id]===owner&&isCivilian(session,id));
  if(!builders.length)return;
  const x=fxFloorToInt(c.x),y=fxFloorToInt(c.y),def=registry.buildingsById.get(c.buildingId);
  if(!def||!validateBuildingPlacement(session,owner,c.buildingId,x,y).ok)return;
  // A near-full allocator or a series of farm/well placements may depend
  // on slot and granary reassignment not represented by this detached map.
  // Omit those uncertain later predictions instead of a false warning.
  if(b.count+planned>=b.capacity)return;
  const site=c.buildingId==="farm_plot"||c.buildingId==="water_well";
  if(site&&(special||s.count+special>=s.capacity))return;
  const box={x,y,...parseFootprint(def.footprint)};
  for(let dy=0;dy<box.h;dy++)for(let dx=0;dx<box.w;dx++)
   if(planMask[(y+dy)*m.mapWidth+x+dx])return;
  const costs=registry.resources.types.map(r=>costAmount(def.cost,r.id));
  if(costs.some((amount,r)=>amount>budget[r]!))return;
  for(let r=0;r<budget.length;r++)budget[r]=budget[r]!-costs[r]!;
  for(let dy=0;dy<box.h;dy++)for(let dx=0;dx<box.w;dx++)
   planMask[(y+dy)*m.mapWidth+x+dx]=1;
  planned++;if(site)special++;
  if(current)plans.push({box,builders});
 };
 for(const c of world.commandQueue.commands)if(c.type==="build"&&c.playerId===owner)plan(c,false);
 for(const c of builds)plan(c,true);
 let unreachableFoundations=0,after:ReturnType<typeof graph>|undefined;
 if(plans.length){
  const same=planMask.every((v,i)=>v===added[i]);
  const plannedGraph=same?(after=graph(session,owner,added)):graph(session,owner,planMask);
  for(const {box,builders} of plans){
   if(!builders.some(id=>plannedGraph.rim(box,plannedGraph.source(fxFloorToInt(e.posX[id]!),fxFloorToInt(e.posY[id]!)))))unreachableFoundations++;
  }
 }
 const result=(workers:number,resources:string[]):PlacementRisk|undefined=>
  workers||producers||unreachableFoundations?{workers,resources,...(producers?{producers}:{}),
   ...(unreachableFoundations?{unreachableFoundations}:{})}:undefined;
 if(!workers.length)return result(0,[]);
 const before=graph(session,owner,earlier);
 after??=graph(session,owner,added);
 const risks=new Set<number>(),resources=new Set<string>();
 const banks=new Map<number,Footprint[]>();
 const bankBoxes=(r:number)=>{
  let boxes=banks.get(r);if(boxes)return boxes;boxes=[];banks.set(r,boxes);
  for(let i=0;i<b.count;i++)if(b.alive[i]&&b.owner[i]===owner&&dropoffAccepts(session,i,r)){
   const d=registry.buildings[b.typeIndex[i]!]!,fp=parseFootprint(d.footprint);boxes.push({x:b.tileX[i]!,y:b.tileY[i]!,...fp});
  }return boxes;
 };
 for(const i of workers){
  const x=fxFloorToInt(e.posX[i]!),y=fxFloorToInt(e.posY[i]!);
  const old=before.source(x,y),next=after.source(x,y);
  const site=e.orderTarget[i]!,box=availableSite(session,site,owner);
  const r=session.carryAmount[i]!>0?session.carryResource[i]!:box?s.resourceIndex[site]!:session.lastResource[i]!;
  if(r<0)continue;
  const destinations=bankBoxes(r);
  const blockedSite=box&&before.rim(box,old)&&!after.rim(box,next);
  const blockedBank=destinations.some(box=>before.rim(box,old))&&!destinations.some(box=>after.rim(box,next));
  if(blockedSite||blockedBank){risks.add(i);const id=registry.resources.types[r]?.id;if(id)resources.add(id);}
 }
 return result(risks.size,[...resources]);
}
