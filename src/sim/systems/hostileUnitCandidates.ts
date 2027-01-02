import {type Fixed} from "../math/fixed";
import {arePlayersHostile} from "../serialization/matchRules";
import type {SimWorld} from "../worldState";

/** Combat acquisition only, not movement/collision. Preserve the existing
 * tile-row iteration and linked slot order, but omit non-hostile occupants.
 * A conservative four-tile owner mask rejects isolated armies before the
 * finer tile scan. Positions, owners, and diplomacy are rebuilt after the
 * command pass, so no previous-tick visibility or alliance is retained. */
const indexes=new WeakMap<SimWorld,HostileUnitCandidates>();
const COARSE_SHIFT=2;
export interface AggroCandidates {
  readonly candidates:Int32Array;
  collect(x:Fixed,y:Fixed,radius?:Fixed,owner?:number):number;
}
export class HostileUnitCandidates implements AggroCandidates {
  readonly candidates:Int32Array;
  private readonly heads:Int32Array;
  private readonly next:Int32Array;
  private readonly cells:Uint8Array;
  private readonly coarse:Uint8Array;
  private readonly hostile=new Uint8Array(8);
  private readonly coarseWidth:number;
  private constructor(private readonly world:SimWorld,private readonly width:number,private readonly height:number,capacity:number){
    this.candidates=new Int32Array(capacity);this.next=new Int32Array(capacity);
    this.heads=new Int32Array(width*height);this.cells=new Uint8Array(width*height);
    this.coarseWidth=Math.ceil(width/(1<<COARSE_SHIFT));
    this.coarse=new Uint8Array(this.coarseWidth*Math.ceil(height/(1<<COARSE_SHIFT)));
  }
  static create(world:SimWorld):HostileUnitCandidates|undefined {
    const {entities:e,match,players}=world;
    if(e.count<=240)return;
    const width=match.mapWidth,height=match.mapHeight;
    if(width<=0||height<=0||width>512||height>512||players.count<1||players.count>8)return;
    let index=indexes.get(world);
    if(!index||index.width!==width||index.height!==height||index.candidates.length!==e.capacity){
      index=new HostileUnitCandidates(world,width,height,e.capacity);indexes.set(world,index);
    }else{
      index.heads.fill(0);index.cells.fill(0);index.coarse.fill(0);
    }
    for(let p=0;p<players.count;p++){
      let mask=0;for(let other=0;other<players.count;other++)if(arePlayersHostile(world,p,other))mask|=1<<other;
      index.hostile[p]=mask;
    }
    for(let i=0;i<e.count;i++){
      if(e.alive[i]!==1)continue;
      const x=e.posX[i]!>>16,y=e.posY[i]!>>16,owner=e.owner[i]!;
      // Direct malformed fixture writes or out-of-map positions retain the
      // previous generic index semantics rather than losing a candidate.
      if(x<0||y<0||x>=width||y>=height||owner>=players.count)return;
      const key=y*width+x,bit=1<<owner;
      index.next[i]=index.heads[key]!;index.heads[key]=i+1;
      index.cells[key]!|=bit;
      index.coarse[(y>>COARSE_SHIFT)*index.coarseWidth+(x>>COARSE_SHIFT)]!|=bit;
    }
    return index;
  }
  collect(x:Fixed,y:Fixed,radius:Fixed=0,owner=0):number {
    const mask=this.hostile[owner]??0;if(!mask)return 0;
    const left=Math.max(0,(x-radius)>>16),right=Math.min(this.width-1,(x+radius)>>16);
    const top=Math.max(0,(y-radius)>>16),bottom=Math.min(this.height-1,(y+radius)>>16);
    if(left>right||top>bottom)return 0;
    let possible=false;
    outer:for(let row=top>>COARSE_SHIFT;row<=bottom>>COARSE_SHIFT;row++){
      const start=row*this.coarseWidth+(left>>COARSE_SHIFT),end=row*this.coarseWidth+(right>>COARSE_SHIFT);
      for(let i=start;i<=end;i++)if(this.coarse[i]!&mask){possible=true;break outer;}
    }
    if(!possible)return 0;
    const owners=this.world.entities.owner;
    let count=0;
    for(let row=top;row<=bottom;row++){
      const start=row*this.width+left,end=row*this.width+right;
      for(let cell=start;cell<=end;cell++){
        if(!(this.cells[cell]!&mask))continue;
        let node=this.heads[cell]!;
        while(node){const id=node-1;if(mask&(1<<owners[id]!))this.candidates[count++]=id;node=this.next[id]!;}
      }
    }
    return count;
  }
}
