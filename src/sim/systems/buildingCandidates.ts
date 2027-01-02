import {SCALE,type Fixed} from "../math/fixed";
import type {CombatPathingSession} from "../pathing/session";
import type {SimWorld} from "../worldState";
import type {DataRegistry} from "../data/registry";

const CELL=8;
const indexes=new WeakMap<SimWorld,BuildingCandidates>();
const dimensions=new WeakMap<DataRegistry,readonly [number,number]>();
/** Broad phase only. Building origin bins conservatively include the
 * largest catalogue footprint, and queries return ascending original slots.
 * The exact old nearest-wall, reachability, hostility, fog and tie checks
 * remain in the caller. Rebuild once inside each post-command combat pass. */
export class BuildingCandidates {
  private readonly heads:Int32Array;
  private readonly next:Int32Array;
  private readonly candidates:Int32Array;
  private constructor(private readonly cols:number,private readonly rows:number,private readonly maxW:number,private readonly maxH:number,capacity:number){
    this.heads=new Int32Array(cols*rows);this.next=new Int32Array(capacity);this.candidates=new Int32Array(capacity);
  }
  static create(session:CombatPathingSession):BuildingCandidates|undefined {
    const {buildings:b,match}=session.world;
    if(b.count<128||session.world.entities.count<128)return;
    const width=match.mapWidth,height=match.mapHeight;
    if(width<=0||height<=0||width>2048||height>2048)return;
    let max=dimensions.get(session.registry);
    if(!max){
      let maxW=0,maxH=0;
      for(const def of session.registry.buildings){
        const m=/^(\d+)x(\d+)$/.exec(def.footprint);if(!m)return;
        maxW=Math.max(maxW,Number(m[1]));maxH=Math.max(maxH,Number(m[2]));
      }
      dimensions.set(session.registry,max=[maxW,maxH]);
    }
    const [maxW,maxH]=max;
    if(!(maxW>0&&maxH>0&&maxW<=width&&maxH<=height))return;
    const cols=Math.ceil(width/CELL),rows=Math.ceil(height/CELL);
    let out=indexes.get(session.world);
    if(!out||out.cols!==cols||out.rows!==rows||out.maxW!==maxW||out.maxH!==maxH||out.next.length!==b.capacity){
      out=new BuildingCandidates(cols,rows,maxW,maxH,b.capacity);indexes.set(session.world,out);
    }else out.heads.fill(0);
    for(let i=0;i<b.count;i++){
      if(b.alive[i]!==1)continue;
      const x=b.tileX[i]!,y=b.tileY[i]!;
      // Malformed/hand-built worlds retain the original scalar path.
      if(x<0||y<0||x>=width||y>=height)return;
      const key=Math.floor(y/CELL)*out.cols+Math.floor(x/CELL);
      out.next[i]=out.heads[key]!;out.heads[key]=i+1;
    }
    return out;
  }
  collect(x:Fixed,y:Fixed,radius:Fixed):Int32Array|undefined {
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(radius)||radius<0)return;
    const left=Math.max(0,Math.floor(((x-radius)/SCALE-this.maxW)/CELL));
    const right=Math.min(this.cols-1,Math.floor((x+radius)/SCALE/CELL));
    const top=Math.max(0,Math.floor(((y-radius)/SCALE-this.maxH)/CELL));
    const bottom=Math.min(this.rows-1,Math.floor((y+radius)/SCALE/CELL));
    let n=0;
    for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
      for(let node=this.heads[row*this.cols+col]!;node;node=this.next[node-1]!)this.candidates[n++]=node-1;
    }
    // Exact slot order is intentional: equal distances prefer the first
    // original slot, and only the old improving candidates query the route.
    return this.candidates.subarray(0,n).sort();
  }
}
