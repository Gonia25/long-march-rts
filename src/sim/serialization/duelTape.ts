import { decodeReplay, encodeReplay, type RecordedReplay } from "./replay";
import type { SkirmishLobbyConfig } from "./lobbySettings";
import type { PlayerCommand } from "../types";
import { computeSimStateHash64, type SimWorld } from "../worldState";

/** Local single-player recordings. Keep them separate from a playable save.
 * A tape only becomes viewable once the player has finished the match. */
export interface DuelTape {
  format:1;
  bytes:ArrayBuffer;
  // The actual tick each order ran can differ from the input timestamp.
  // Store a sparse correction for late commands (a touch during a slow frame).
  late:number[];
  firstClash?:number;
  finalState?:string;
  surrender?:boolean;
}

const LIMIT=2*1024*1024;
export function isDuel(value:SkirmishLobbyConfig | undefined):value is SkirmishLobbyConfig {
  return !!value && value.startAge===1 && value.endAge===1 && value.gameModeId==="standard" &&
    value.slots.length===2 && !value.tribute && !value.diplomacy;
}

export function readDuel(tape:DuelTape):RecordedReplay {
  if(tape.format!==1 || !(tape.bytes instanceof ArrayBuffer) || tape.bytes.byteLength>LIMIT ||
     !Array.isArray(tape.late) || tape.late.length%2!==0)throw Error("Incomplete local recording");
  const recording=decodeReplay(tape.bytes);
  const {header,commands}=recording;
  if(!isDuel(header.lobby)||header.durationTicks<1||header.lobby.seed!==header.seed||
     header.mapTypeId!==header.lobby.mapTypeId||header.mapSizeId!==header.lobby.mapSizeId)
    throw Error("The duel setup has changed");
  let previous=-1;
  for(let i=0;i<tape.late.length;i+=2){
    const index=tape.late[i]!,tick=tape.late[i+1]!;
    if(!Number.isInteger(index)||index<0||index>=commands.length||index<=previous||!Number.isInteger(tick)||
       tick<0||tick>=commands[index]!.tick)throw Error("Invalid order timing");
    previous=index;
  }
  let tick=0;
  for(const order of commands){
    if(order.tick<tick||order.tick>=header.durationTicks || order.playerId>=2)throw Error("Order outside the match");
    tick=order.tick;
  }
  return recording;
}

export class DuelCapture {
  readonly commands:PlayerCommand[]=[];
  readonly late:number[]=[];
  firstClash=0;
  private full=false;
  constructor(readonly lobby:SkirmishLobbyConfig) {}

  static begin(lobby:SkirmishLobbyConfig|undefined,tick:number,prior?:DuelTape):DuelCapture|undefined{
    if(!isDuel(lobby))return;
    const tape=new DuelCapture(lobby);
    if(!tick)return tape;
    if(!prior)return;
    try{
      const data=readDuel(prior);
      if(data.header.durationTicks!==tick||data.header.seed!==lobby.seed ||
        data.header.mapTypeId!==lobby.mapTypeId || data.header.mapSizeId!==lobby.mapSizeId ||
        (data.header.mapLayoutVersion??data.header.lobby?.mapLayoutVersion??1)!==(lobby.mapLayoutVersion??1) ||
        (data.header.lobby?.gameplayRulesVersion??1)!==(lobby.gameplayRulesVersion??1) ||
        data.header.lobby?.homeOrdersVersion!==lobby.homeOrdersVersion ||
        data.header.lobby?.crowdNavigationVersion!==lobby.crowdNavigationVersion ||
        lobby.slots.some((s,i)=>s.civId!==data.header.lobby?.slots[i]?.civId))return;
      for(const row of data.commands)tape.commands.push(row);
      for(const n of prior.late)tape.late.push(n);
      tape.firstClash=prior.firstClash??0;
      return tape;
    }catch{return;}
  }

  readonly capture=(world:SimWorld)=>{
    if(this.full)return;
    const tick=world.tick;
    for(const order of world.commandQueue.commands){
      if(order.tick>tick)continue;
      if(this.commands.length>=80000){this.full=true;return;}
      if(order.tick===tick)this.commands.push(order);
      else {
        this.late.push(this.commands.length,order.tick);
        this.commands.push({...order,tick});
      }
    }
  };

  serialize(durationTicks:number,finalState?:string,surrender=false):DuelTape|undefined{
    if(this.full || durationTicks<1)return;
    try{
      const lobby=this.lobby;
      const bytes=encodeReplay({
        header:{seed:lobby.seed,playerCount:2,mapTypeId:lobby.mapTypeId,mapSizeId:lobby.mapSizeId,
          popCap:lobby.populationCap,durationTicks,lobby},
        commands:this.commands,
      });
      if(bytes.byteLength>LIMIT){this.full=true;return;}
      return {format:1,bytes,late:this.late.slice(),...(this.firstClash?{firstClash:this.firstClash}:{}),
        ...(finalState?{finalState,surrender}:{})};
    }catch{
      // Recording is optional. The ordinary save and the match result win.
      return;
    }
  }
}

export class DuelReader {
  private index=0;
  private late=0;
  constructor(readonly replay:RecordedReplay,readonly corrections:readonly number[]) {}
  /** Restore just before the first order not already applied to a checkpoint. */
  resumeAt(tick:number):void{
    this.index=this.late=0;
    while(this.index<this.replay.commands.length && this.replay.commands[this.index]!.tick<tick)this.index++;
    while(this.late<this.corrections.length&&this.corrections[this.late]!<this.index)this.late+=2;
  }
  enqueue(world:SimWorld):void{
    const orders=this.replay.commands;
    while(this.index<orders.length && orders[this.index]!.tick<=world.tick){
      const command=orders[this.index]!;
      const delayed=this.index===this.corrections[this.late];
      // Already validated and accepted when the original queue was drained.
      world.commandQueue.commands.push(delayed?{...command,tick:this.corrections[this.late+1]!}:command);
      world.commandQueue.count=world.commandQueue.commands.length;
      this.index++;
      if(delayed)this.late+=2;
    }
  }
}


/** A queued command never executed after a surrender has no replay tick. */
export function duelFingerprint(world:SimWorld):string {
  const queue=world.commandQueue;
  const result=queue.count ? {...world,commandQueue:{capacity:queue.capacity,count:0,commands:[]}} : world;
  return computeSimStateHash64(result).toString();
}
