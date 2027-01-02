import {MACHINE_LOGISTICS_ROW,MachineLogisticsKind} from "../sim/world/visibleMachineLogistics";
import { BuildingActivity } from "../sim/world/buildingActivity";
import {observedSignatureContinuity} from "./signatures/observedSignals";
import {confirmedStatusReceipt} from "./signatures/confirmedStatusReceipt";
import {confirmedVisibleConversion} from "./signatures/confirmedConversion";
import { ANIM_BIT_DELAY } from "../sim/world/siteDisplay";
import { SCALE } from "../sim/math/fixed";
import { fxToTiles, type DecodedSnapshot } from "./snapshot";
import type { RenderSnapshot, SnapshotEntity } from "./types";

const FOG_VISIBLE = 2;

/** Use this tick's worker or replay mask for already-visible participants.
 * Old recordings without the sideband allow only same-owner support. */
export function canGiveSupport(snapshot:RenderSnapshot, sourceOwner:number, patientOwner:number):boolean {
  const mask=snapshot.friendlySupportMasks?.[sourceOwner] ?? (1<<sourceOwner);
  return !!(mask & (1<<patientOwner));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function ascending(rows: readonly {slot:number}[]): boolean {
  for (let i=1;i<rows.length;i++) if (!(rows[i]!.slot > rows[i-1]!.slot)) return false;
  return true;
}

/** Preserve old row order and exclude the complete live/concealed roster.
 * Simulation packets arrive sorted, so only missing IDs need allocation. */
function missingSlots(previous: readonly {slot:number}[] | undefined,
  current: readonly {slot:number}[], concealed?: ReadonlySet<number>): Set<number> {
  const missing = new Set<number>();
  if (!previous?.length) return missing;
  if (ascending(previous) && ascending(current)) {
    let cursor = 0;
    for (const row of previous) {
      while (cursor < current.length && current[cursor]!.slot < row.slot) cursor++;
      if (current[cursor]?.slot !== row.slot && !concealed?.has(row.slot)) missing.add(row.slot);
    }
  } else {
    for (const row of previous) missing.add(row.slot);
    for (const row of current) missing.delete(row.slot);
    if (concealed) for(const slot of concealed) missing.delete(slot);
  }
  return missing;
}

export function interpolateSnapshots(prev: RenderSnapshot | undefined, curr: RenderSnapshot, alpha: number): RenderSnapshot {
  if (prev === undefined || alpha >= 1) return curr;
  // Binary-decoded simulation snapshots arrive in ascending slot order.
  // Merge those streams directly; hand-built or unsorted replay rows keep
  // the general lookup path (including last-wins duplicate prior slots).
  const sorted = ascending(prev.entities) && ascending(curr.entities);
  let prevBySlot: Map<number, SnapshotEntity> | undefined;
  if (!sorted) {
    prevBySlot = new Map<number, SnapshotEntity>();
    for (const entity of prev.entities) prevBySlot.set(entity.slot, entity);
  }
  let cursor = 0;
  const continuitySq=(1.5*SCALE*Math.max(1,curr.tick-prev.tick))**2;
  const entities = curr.entities.map((entity) => {
    let before: SnapshotEntity | undefined;
    if (prevBySlot) before = prevBySlot.get(entity.slot);
    else {
      while (cursor < prev.entities.length && prev.entities[cursor]!.slot < entity.slot) cursor++;
      const candidate = prev.entities[cursor];
      if (candidate?.slot === entity.slot) before = candidate;
    }
    if (before === undefined || before.typeIndex !== entity.typeIndex || before.owner !== entity.owner) return entity;
    // A native slot can be reused by an identical actor between packets.
    // Large discontinuities are not travel poses. Match the conservative
    // visual stride discontinuity scale, allowing for coalesced packets,
    // instead of animating a ghost through intervening map space.
    if((entity.posX-before.posX)**2+(entity.posY-before.posY)**2>continuitySq)return entity;
    // The impact pose is shown on the cooldown reset. Turn with it, even
    // when the next target was behind the attacker on the previous tick.
    const impact = (entity.cooldownTicks ?? 0) > (before.cooldownTicks ?? 0) && !((entity.animBits ?? 0) & ANIM_BIT_DELAY);
    const posX = Math.round(lerp(before.posX, entity.posX, alpha));
    const posY = Math.round(lerp(before.posY, entity.posY, alpha));
    let facing = entity.facing;
    if (!impact) {
      // Fixed-point headings usually remain unchanged across ticks. Avoid the
      // trigonometry for steady movement, idle actors, and impact poses.
      if (before.facing === entity.facing && Number.isFinite(alpha)) {
        facing = Math.round(before.facing);
      } else {
        const turn = (entity.facing - before.facing) / SCALE;
        const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
        facing = Math.round(before.facing + shortest * SCALE * alpha);
      }
    }
    // Snapshot rows are read-only presentation values. The no-op case needs
    // neither an extra actor object nor a different position/pose.
    if (Object.is(posX, entity.posX) && Object.is(posY, entity.posY) && Object.is(facing, entity.facing)) return entity;
    return { ...entity, posX, posY, facing };
  });
  return { ...curr, entities, nativeEntities:curr.entities, displayTick: lerp(prev.tick, curr.tick, alpha) };
}

function fogAt(fog: Uint8Array | undefined, width: number, tileX: number, tileY: number): number {
  if (fog === undefined) return FOG_VISIBLE;
  if (tileX < 0 || tileY < 0 || tileX >= width) return 0;
  return fog[tileY * width + tileX] ?? 0;
}

function visibleSlot(rows:readonly {slot:number}[],slot:number):boolean {
  // Native packets and their filtered subset are sorted. An unsorted or
  // malformed input can only lose an effect, never create a false match.
  let lo=0,hi=rows.length-1;
  while (lo<=hi) {
    const mid=(lo+hi)>>>1, id=rows[mid]!.slot;
    if(id===slot)return true;
    if(id<slot)lo=mid+1;
    else hi=mid-1;
  }
  return false;
}

function participant(view:RenderSnapshot,slot:number):boolean {
  return slot<0 ? visibleSlot(view.buildings,~slot) : visibleSlot(view.entities,slot);
}

/** Verify sideband membership at the same boundary as sling releases. Only
 * a previously visible, confirmed loss may stand for a missing target.
 * A new source never draws a trace back into the fog it emerged from. */
function filterContacts(contacts:Int32Array, view:RenderSnapshot, old?:RenderSnapshot):Int32Array {
  if(!old || view.tick!==old.tick+1)return new Int32Array(0);
  let result:Int32Array|undefined;
  let used=0;
  for(let i=0;i+1<contacts.length;i+=2){
    const source=contacts[i]!,target=contacts[i+1]!;
    const loss=target<0 ? view.destroyedBuildings?.has(~target) : view.confirmedDeaths?.has(target);
    if(source===target || !participant(old,source) || !participant(view,source) ||
        !participant(old,target) || (!loss && !participant(view,target))) {
      if(!result){
        result=new Int32Array(contacts.length);
        result.set(contacts.subarray(0,i));
      }
      continue;
    }
    if(result){result[used]=source;result[used+1]=target;}
    used+=2;
  }
  return used===contacts.length ? contacts : (result??contacts).slice(0,used);
}

/** Both actual participants must remain continuously visible. A new
 * recipient, reused slot or missing old packet never produces new artwork. */
function filterTreatmentPairs(pairs:Int32Array,view:RenderSnapshot,old?:RenderSnapshot):Int32Array{
 if(!old||view.tick!==old.tick+1)return new Int32Array(0);
 const a=new Map(old.entities.map(e=>[e.slot,e])),b=new Map(view.entities.map(e=>[e.slot,e]));
 const out=new Int32Array(pairs.length);let n=0;
 for(let i=0;i+1<pairs.length;i+=2){const from=pairs[i]!,to=pairs[i+1]!,source=b.get(from),recipient=b.get(to);if(from===to||!source||!recipient||!observedSignatureContinuity(a.get(from),source,old.tick,view.tick)||!observedSignatureContinuity(a.get(to),recipient,old.tick,view.tick))continue;out[n++]=from;out[n++]=to;}
 return n===pairs.length?pairs:out.slice(0,n);
}

function filterConversionPairs(pairs:Int32Array,view:RenderSnapshot,old?:RenderSnapshot):Int32Array{
 if(!old||view.tick!==old.tick+1)return new Int32Array(0);
 const a=new Map(old.entities.map(e=>[e.slot,e])),b=new Map(view.entities.map(e=>[e.slot,e]));
 const out=new Int32Array(pairs.length);let n=0;
 for(let i=0;i+1<pairs.length;i+=2){const from=pairs[i]!,to=pairs[i+1]!;
  if(!confirmedVisibleConversion(a.get(from),b.get(from),a.get(to),b.get(to),old.tick,view.tick))continue;
  out[n++]=from;out[n++]=to;}
 return n===pairs.length?pairs:out.slice(0,n);
}
function filterStatusPairs(pairs:Int32Array,view:RenderSnapshot,old:RenderSnapshot|undefined,observer:number):Int32Array{
 if(!old||view.tick!==old.tick+1)return new Int32Array(0);
 const a=new Map(old.entities.map(e=>[e.slot,e])),b=new Map(view.entities.map(e=>[e.slot,e]));
 const out=new Int32Array(pairs.length);let n=0;
 for(let i=0;i+1<pairs.length;i+=2){const from=pairs[i]!,to=pairs[i+1]!;
  if(!confirmedStatusReceipt(a.get(from),b.get(from),a.get(to),b.get(to),old.tick,view.tick,observer))continue;
  out[n++]=from;out[n++]=to;}
 return n===pairs.length?pairs:out.slice(0,n);
}
/** Defensive owner/tick/visibility filter. A received row never carries a
 * passenger identity, and unknown older packets remain absent. */
function filterMachineLogistics(rows:Int32Array,view:RenderSnapshot,old:RenderSnapshot|undefined,fog:Uint8Array|undefined,width:number,local:number):Int32Array {
 if(!old||view.tick!==old.tick+1)return new Int32Array(0);
 const a=new Map(old.entities.map(e=>[e.slot,e])),b=new Map(view.entities.map(e=>[e.slot,e])),sites=new Map(view.buildings.map(s=>[s.slot,s]));
 const out=new Int32Array(rows.length);let n=0;
 for(let i=0;i+MACHINE_LOGISTICS_ROW-1<rows.length;i+=MACHINE_LOGISTICS_ROW){
  const slot=rows[i]!,kind=rows[i+1]!,dock=rows[i+2]!,x=rows[i+3]!>>16,z=rows[i+4]!>>16,source=b.get(slot);
  if(!source||source.owner!==local||!observedSignatureContinuity(a.get(slot),source,old.tick,view.tick)||x<0||z<0||x>=width||!fog||z*width+x>=fog.length||fog[z*width+x]!==FOG_VISIBLE)continue;
  if(kind===MachineLogisticsKind.Deposit){if(sites.get(dock)?.owner!==local)continue;}
  else if(dock!==-1||(kind!==MachineLogisticsKind.Board&&kind!==MachineLogisticsKind.Unload&&kind!==MachineLogisticsKind.Harvest))continue;
  out.set(rows.subarray(i,i+MACHINE_LOGISTICS_ROW),n);n+=MACHINE_LOGISTICS_ROW;
 }
 return n===rows.length?rows:out.slice(0,n);
}

export function applyFogToSnapshot(
  snapshot: DecodedSnapshot,
  fog: Uint8Array | undefined,
  mapWidth: number,
  localPlayer: number,
  previousVisible?: RenderSnapshot,
): RenderSnapshot {
  if (fog === undefined && !snapshot.concealedSlots && !snapshot.buildingActivity?.length && !snapshot.treatmentPairs?.length && !snapshot.conversionPairs?.length && !snapshot.machineLogistics?.length && !snapshot.statusPairs?.length) return snapshot;
  // A slot that was visible can die or simply leave sight. Subtract every
  // living slot before filtering. Only deaths of previously visible units
  // cross this boundary, never hidden positions or a list of hidden units.
  const confirmedDeaths = missingSlots(previousVisible?.entities,snapshot.entities,snapshot.concealedSlots);
  // Our last sight provider can vanish on this very tick. A missing
  // enemy on a now-dark tile must not leave a fall, sound or terminal arc.
  if (confirmedDeaths.size) for (const e of previousVisible?.entities??[]) {
    if (e.owner!==localPlayer && confirmedDeaths.has(e.slot) &&
        fogAt(fog,mapWidth,Math.floor(e.posX/SCALE),Math.floor(e.posY/SCALE))!==FOG_VISIBLE)
      confirmedDeaths.delete(e.slot);
  }
  const destroyedBuildings=missingSlots(previousVisible?.buildings,snapshot.buildings);
  if(destroyedBuildings.size)for (const b of previousVisible?.buildings??[]) {
    if (b.owner!==localPlayer && fogAt(fog,mapWidth,b.tileX,b.tileY)!==FOG_VISIBLE) destroyedBuildings.delete(b.slot);
  }
  const visible: DecodedSnapshot = {
    ...snapshot,
    confirmedDeaths, destroyedBuildings,
    entities: snapshot.entities.filter((entity) => {
      if (entity.owner === localPlayer) return true;
      const tx = Math.floor(fxToTiles(entity.posX));
      const ty = Math.floor(fxToTiles(entity.posY));
      return fogAt(fog, mapWidth, tx, ty) === FOG_VISIBLE;
    }),
    buildings: snapshot.buildings.filter((building) => {
      if (building.owner === localPlayer) return true;
      return fogAt(fog, mapWidth, building.tileX, building.tileY) === FOG_VISIBLE;
    }),
    resources: snapshot.resources.filter((site) => fogAt(fog, mapWidth, site.tileX, site.tileY) === FOG_VISIBLE),
  };
  if (visible.concealedSlots) delete visible.concealedSlots;
  // The worker already culls private activity; also validate the local row
  // membership and strip any non-public bits from a non-owned building.
  if(snapshot.buildingActivity?.length){
    const sorted=ascending(visible.buildings);
    const rows=sorted ? undefined : new Map(visible.buildings.map(b=>[b.slot,b]));
    const out:number[]=[];
    const lookup=(slot:number)=>{
      if(rows)return rows.get(slot);
      let lo=0,hi=visible.buildings.length-1;
      while(lo<=hi){const mid=(lo+hi)>>>1,b=visible.buildings[mid]!;
        if(b.slot===slot)return b;
        if(b.slot<slot)lo=mid+1;else hi=mid-1;
      }
    };
    for(let i=0;i+2<snapshot.buildingActivity.length;i+=3){
      const slot=snapshot.buildingActivity[i]!, b=lookup(slot);
      if(!b)continue;
      const own=b.owner===localPlayer;
      const flags=snapshot.buildingActivity[i+1]! & (own?127:BuildingActivity.GateOpen);
      if(flags)out.push(slot,flags,(own && flags&BuildingActivity.Deposit)?snapshot.buildingActivity[i+2]!&63:0);
    }
    visible.buildingActivity=Int32Array.from(out);
  }
  if(snapshot.contacts?.length)visible.contacts=filterContacts(snapshot.contacts,visible,previousVisible);
  if(snapshot.treatmentPairs?.length)visible.treatmentPairs=filterTreatmentPairs(snapshot.treatmentPairs,visible,previousVisible);
  if(snapshot.machineLogistics?.length)visible.machineLogistics=filterMachineLogistics(snapshot.machineLogistics,visible,previousVisible,fog,mapWidth,localPlayer);
  if(snapshot.conversionPairs?.length)visible.conversionPairs=filterConversionPairs(snapshot.conversionPairs,visible,previousVisible);
  if(snapshot.statusPairs?.length)visible.statusPairs=filterStatusPairs(snapshot.statusPairs,visible,previousVisible,localPlayer);
  if(snapshot.slingReleases?.length){
    // A few projectiles in a full lobby should not need two complete
    // participant Sets. For sorted visible rows use binary membership;
    // large volleys and arbitrary replay order retain the original Set path.
    if(snapshot.slingReleases.length<=64&&ascending(visible.entities)&&ascending(visible.buildings)){
      const has=visibleSlot;
      visible.slingReleases=snapshot.slingReleases.filter(r=>has(visible.entities,r.from)&&
        has(r.building?visible.buildings:visible.entities,r.target));
    }else{
      const units=new Set(visible.entities.map(e=>e.slot));
      const buildings=new Set(visible.buildings.map(b=>b.slot));
      visible.slingReleases=snapshot.slingReleases.filter(r=>units.has(r.from) &&
        (r.building?buildings:units).has(r.target));
    }
  }
  return visible;
}
