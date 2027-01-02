import { enjoysWonder } from "./wonderBenefits";
import { tetherTime } from "../data/advances";
import { dropoffBonusPct,populateCap } from "../systems/gather";
import { SCALE } from "../math/fixed";
import { SIM_TICK_HZ } from "./clock";
import { lastResidentRelease, type ResidentReleaseResult } from "../systems/homeResidents";
import { BuildingFlag } from "../worldState";
import { getLobbyMatch, laterObjectiveReport, usesHomeOrdersRules } from "../serialization/matchRules";
import type { HearthObjective, LaterObjectiveStatus } from "./hearthObjectives";
import { prologueStatus, type PrologueState, type PrologueStatus } from "./hearthPrologue";
import { trainingDurationTicks } from "../data/advances";
import { hearthCiv } from "../data/hearthBonuses";
import { QueueKindCode, QUEUE_SLOT_CAP, queueOffset } from "./matchState";
import type { EconomySession, QueueItem } from "./session";

export interface ProductionOrder {
  trainingFlags?:number;
  kind: QueueItem["kind"];
  id: string;
  left: number;
  seconds: number;
}
export interface BuildingReport {
  ready: boolean;
  occupants: number;
  capacity?: number;
  bonus?: number;
  granary?: number;
  queue: ProductionOrder[];
  rally?: {x:number; y:number};
  autoGather?: boolean;
  lastRelease?: ResidentReleaseResult;
}
export interface Delivery {
  tick: number;
  index: number;
  amount: number;
  building?: number;
}

/** Non-authoritative, local player observations saved alongside the lockstep binary. */
export interface PlayerTotals {
  delivered: number[];
  unitLosses: number;
  buildingsLost: number;
  peakPopulation: number;
}

export interface MatchHistory {
  eras?: import("../serialization/eraHistory").EraHistory;
  prologue?: PrologueState;
  recording?:import("../serialization/duelTape").DuelTape;
  totals?: PlayerTotals[];
  rules?: {holdTicks:number[];stances:string[];firedTriggers:string[]};
  timeline: number[];
  populationHistory?:number[][];
  deliveries: Delivery[];
  tiles?: Uint8Array;
  occupied?: Uint8Array;
}

export interface PlayerReport {
  prologue?: PrologueStatus;
  objective?: HearthObjective;
  laterObjective?: LaterObjectiveStatus;
  /** Local assignments only, including workers returning with full loads. */
  jobs?: Record<number,number>;
  workshops: Record<number, BuildingReport>;
  learned: string[];
  lastDelivery?: Delivery;
}

const ledgers = new WeakMap<EconomySession, DeliveryLog>();

/** One rolling minute of actual drop-offs, not stock deltas (which include spending). */
export class DeliveryLog {
  readonly players: PlayerTotals[] = [];

  begin(count:number):void {
    this.players.length=0;
    for(let i=0;i<count;i++) this.players.push({delivered:Array<number>(6).fill(0),unitLosses:0,buildingsLost:0,peakPopulation:0});
  }

  sample(population: ArrayLike<number>):void {
    for(let i=0;i<this.players.length;i++) {
      const row=this.players[i]!;
      row.peakPopulation=Math.max(row.peakPopulation,population[i]??0);
    }
  }

  losses(player:number,building:boolean):void {
    const row=this.players[player];
    if(!row) return;
    if(building) row.buildingsLost++;
    else row.unitLosses++;
  }

  private entries: Delivery[] = [];
  private first = 0;
  private readonly totals = new Float64Array(6);

  record(tick: number, index: number, amount: number, building?:number): void {
    if (amount <= 0 || index < 0 || index >= this.totals.length) return;
    this.entries.push({tick,index,amount,...(building===undefined?{}:{building})});
    this.totals[index] = (this.totals[index] ?? 0) + amount;
  }

  last() { return this.first < this.entries.length ? this.entries.at(-1) : undefined; }

  recent(tick: number): Delivery[] {
    this.income(tick, 0);
    return this.entries.slice(this.first);
  }

  income(tick: number, index: number): number {
    // Evict old deliveries in the identical chronological order without
    // shifting the full rolling-minute array for every expiring worker.
    while (this.first < this.entries.length && (this.entries[this.first]?.tick ?? tick) <= tick - 60 * SIM_TICK_HZ) {
      const row = this.entries[this.first++]!;
      this.totals[row.index] = (this.totals[row.index] ?? 0) - row.amount;
    }
    // Bound expired references: compact only when the removed prefix is
    // substantial and at least half the allocation, or completely empty.
    if(this.first===this.entries.length){this.entries.length=0;this.first=0;}
    else if(this.first>=1024 && this.first*2>=this.entries.length){this.entries=this.entries.slice(this.first);this.first=0;}
    return this.totals[index] ?? 0;
  }
}

export function startLedger(session: EconomySession): DeliveryLog {
  const log = new DeliveryLog();
  ledgers.set(session,log);
  log.begin(session.world.players.count);
  log.sample(session.world.players.pop);
  session.onDeposit=(player,index,amount,building?:number)=>{
    const record=log.players[player];
    if (record && index>=0 && index<record.delivered.length && amount>0) {
      record.delivered[index]=(record.delivered[index]??0)+amount;
    }
    if (player===0) log.record(session.world.tick,index,amount,building);
  };
  return log;
}

export function ledgerFor(session: EconomySession): DeliveryLog {
  return ledgers.get(session) ?? startLedger(session);
}

function reportOrder(session: EconomySession, item: QueueItem, player: number): ProductionOrder {
  const registry=session.registry;
  const unit=item.kind==="unit" ? registry.unitsById.get(item.id)??registry.mercenariesById.get(item.id) : undefined;
  const factor=unit && (session.world.players.age[player]??1)>=16 ?
    tetherTime(registry,unit,enjoysWonder(session,player,"wonder_orbital_elevator")):1;
  const seconds=unit ? trainingDurationTicks(registry,hearthCiv(session.world,player),unit,item.trainingFlags??0) / SIM_TICK_HZ :
    item.kind==="tech" ? registry.technologiesById.get(item.id)?.research_time_s :
      registry.agesById.get(Number(item.id))?.research_time_s;
  return {...(item.trainingFlags?{trainingFlags:item.trainingFlags}:{}),kind:item.kind,id:item.id,left:Math.max(0,factor*item.remainingFx/SCALE),seconds:(seconds??1)*factor};
}

export function playerReport(session: EconomySession, player = 0): PlayerReport {
  const workshops: Record<number,BuildingReport> = {};
  const b=session.world.buildings;
  for (let i=0;i<b.count;i++) {
    if (!b.alive[i] || b.owner[i]!==player) continue;
    const queue=session.queues[i]??[];
    const report: BuildingReport={
      ready:session.buildingComplete[i]===1,occupants:session.populated[i]??0,
      queue:queue.map(q=>reportOrder(session,q,player)),
    };
    if(usesHomeOrdersRules(session.world)&&session.registry.buildings[b.typeIndex[i]!]?.id==="home_base"){
      report.autoGather=!!(b.stateFlags[i]!&BuildingFlag.AutoGather);
      const release=lastResidentRelease(session.world,i);
      if(release)report.lastRelease=release;
    }
    const capacity=populateCap(session,i);
    if(capacity>0){
      report.capacity=capacity;
      report.bonus=dropoffBonusPct(session,i);
    }
    const x = session.world.match.rallyX[i] ?? -1, y = session.world.match.rallyY[i] ?? -1;
    if (x>=0 && y>=0) report.rally={x:x/SCALE,y:y/SCALE};
    if ((session.farmSilo[i]??-1)>=0) report.granary=session.farmSilo[i]!;
    workshops[i]=report;
  }
  const last = ledgerFor(session).last();
  const jobs:Record<number,number>={};
  const {entities,resourceSites}=session.world;
  for(let i=0;i<entities.count;i++){
    if(!entities.alive[i] || entities.owner[i]!==player) continue;
    const site=session.assignedSite[i]??-1;
    if(site>=0 && site<resourceSites.count) jobs[i]=resourceSites.resourceIndex[site]!;
  }
  const objective = getLobbyMatch(session.world)?.objective;
  const laterObjective=laterObjectiveReport(session,player);
  const prologue = session.prologue && prologueStatus(session, ledgerFor(session).players[0]?.delivered[1] ?? 0);
  return {
    workshops, jobs, learned: [...session.researched[player] ?? []],
    ...(prologue ? { prologue } : {}),
    ...(last ? { lastDelivery: last } : {}),
    ...(laterObjective?{laterObjective}:{}),
    ...(objective ? { objective: { ...objective, targets: objective.targets.map(t => ({ ...t })) } } : {}),
  };
}

/** The binary stores integer IDs. Rehydrate mutable production lists for the next tick. */
export function restoreProduction(session: EconomySession): void {
  const {world,registry}=session;
  const m=world.match;
  for (let i=0;i<session.queues.length;i++) {
    const queue=session.queues[i];
    if (!queue) continue;
    queue.length=0;
    if (i>=world.buildings.count || world.buildings.alive[i]!==1) continue;
    for (let n=0;n<QUEUE_SLOT_CAP;n++) {
      const off=queueOffset(i,n);
      const code=m.queueKind[off], packed=m.queueIndex[off]??0;
      const ix=code===QueueKindCode.Unit ? packed&2047 : packed;
      const trainingFlags=code===QueueKindCode.Unit ? packed>>>11 : 0;
      const remainingFx=m.queueRemainingFx[off]??0;
      if (code===QueueKindCode.Empty) break;
      const kind=code===QueueKindCode.Tech?"tech":code===QueueKindCode.Unit?"unit":"age";
      const id=kind==="tech"?registry.technologies[ix]?.id:kind==="unit"?(registry.units[ix]?.id ?? registry.mercenaries[ix-registry.units.length]?.id):String(ix);
      if (id) queue.push({kind,id,remainingFx,...(trainingFlags?{trainingFlags}:{})});
    }
    world.buildings.queueCount[i]=queue.length;
  }
  for(let p=0;p<session.researched.length;p++){
    const set=session.researched[p];
    set?.clear();
    for(let i=0;i<Math.min(64, registry.technologies.length);i++){
      const bit=p*64+i;
      const id=registry.technologies[i]?.id;
      if(id && ((m.researchedBits[bit>>3]??0)&(1<<(bit&7)))) set?.add(id);
    }
  }
  startLedger(session);
}
