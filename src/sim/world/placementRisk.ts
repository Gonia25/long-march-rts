/** Local human-only advisory. No world write, new game rule, or replay data. */
import {fxFloorToInt} from "../math/fixed";
import {tryGetCombatPathing} from "../pathing/session";
import type {Footprint} from "../pathing/perimeter";
import {availableSite,dropoffAccepts} from "../systems/gather";
import type {PlayerCommand,BuildCommand} from "../types";
import {parseFootprint} from "./dataAccess";
import {OrderKind} from "./economyOrders";
import {validateBuildingPlacement} from "./placement";
import type {EconomySession} from "./session";
import {Terrain} from "./tileMap";

export interface PlacementRisk {workers:number; resources:string[]}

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
 if(!workers.length)return;
 const before=graph(session,owner,earlier),after=graph(session,owner,added);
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
 if(risks.size)return {workers:risks.size,resources:[...resources]};
}
