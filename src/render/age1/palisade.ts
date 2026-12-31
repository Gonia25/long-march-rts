import { Matrix4 } from "three";
import { hash2 } from "../terrain/noise";
import type { SnapshotBuilding } from "../types";
import { TIE_HEIGHT } from "./stockade";

// Only the visible snapshot participates. Never consult occupancy, so a
// hidden building cannot alter the direction or standard of a visible one.
type Cell = Pick<SnapshotBuilding, "slot" | "tileX" | "tileY" | "owner">;
type Run = { standard: boolean; panels: Matrix4[] };
type Step = readonly [number,number];
const directions: readonly Step[] = [
  [1,0],[-1,0], [0,1],[0,-1], [1,1],[-1,-1], [1,-1],[-1,1],
];
const key = (x:number,z:number) => x + z*65536;

// The ends of a wall meet halfway between neighbouring tile centres.
// At a bend both endpoints stay on their respective edges. The bisector
// keeps a staircase of single tiles from becoming a row of parallel bars.
function fit(b:Cell, a:Step, c:Step, marked:boolean): Matrix4 {
  const x = b.tileX + .5 + (a[0]+c[0])*.25;
  const z = b.tileY + .5 + (a[1]+c[1])*.25;
  const vx = (c[0]-a[0])*.5, vz = (c[1]-a[1])*.5;
  const length = Math.hypot(vx,vz);
  // Turn some unmarked sections end for end, varying the hewn outline.
  const flip = marked ? vx<0 || (vx===0 && vz>0) : hash2(b.tileX,b.tileY,31)<.5;
  const dx = flip ? -vx : vx, dz = flip ? -vz : vz;
  const depth = Math.max(.8,Math.min(1.16,length))/length;
  // Hash the two shared edge points, not the section. A slight rake
  // breaks up repeating peaks without stepping the rope at the joint.
  const left=.944+.112*hash2(x*2-dx,z*2-dz,13);
  const right=.944+.112*hash2(x*2+dx,z*2+dz,13);
  return new Matrix4().set(
    dx, 0, -dz*depth, x,
    TIE_HEIGHT*(right-left), (left+right)*.5, 0, 0,
    dz, 0, dx*depth, z,
    0, 0, 0, 1,
  );
}

function run(b:Cell, occupied:ReadonlyMap<number,number>):Run {
  const near = (dx:number,dz:number) => occupied.get(key(b.tileX+dx,b.tileY+dz))===b.owner;
  const ends = directions.filter(([x,z]) => near(x,z) && !(x && z && (near(x,0) || near(0,z))));
  const n = ends.length;
  if (n <= 2) {
    const a = ends[0] ?? directions[0]!;
    const c:Step = ends[1] ?? [-a[0],-a[1]];
    // Place standards by tile, so adding a section never renumbers a run.
    // Short runs have a leading standard unless a periodic one is nearby.
    const index = (b.tileX+2*b.tileY)%5;
    const lead = n===1 && (a[0]>0 || (a[0]===0 && a[1]>0));
    const next = a[0]+2*a[1];
    const second = (index+2*next)%5===0 && near(2*a[0],2*a[1]);
    const standard = !n || !index || (lead && (index+next)%5!==0 && !second);
    return {standard,panels:[fit(b,a,c,standard)]};
  }

  // Use one whole panel across opposite arms. Terminate every remaining
  // branch at the centre of the junction in the very same instanced batch.
  const panels:Matrix4[] = [];
  while (ends.length) {
    const a = ends.pop()!;
    const i = ends.findIndex(c => c[0]===-a[0] && c[1]===-a[1]);
    panels.push(fit(b, a, i<0 ? [0,0] : ends.splice(i,1)[0]!, false));
  }
  return {standard:false,panels};
}

/** Reuse placement matrices across ticks, camera movement and repairs.
 * Only changes of location, ownership or visible membership affect joins. */
export class PalisadeLayout {
  private readonly cells:Cell[] = [];
  private readonly runs = new Map<number,Run>();

  prepare(buildings:readonly SnapshotBuilding[],wallType:number):void {
    let count=0, changed=false;
    for (const b of buildings) {
      if (b.typeIndex!==wallType) continue;
      const prev=this.cells[count];
      if (!prev || b.slot!==prev.slot || b.owner!==prev.owner ||
          b.tileX!==prev.tileX || b.tileY!==prev.tileY) {
        this.cells[count]={slot:b.slot, owner:b.owner, tileX:b.tileX, tileY:b.tileY};
        changed=true;
      }
      count++;
    }
    if (!changed && count===this.cells.length) return;
    this.cells.length=count;
    this.runs.clear();
    const occupied=new Map<number,number>();
    for(const b of this.cells) occupied.set(key(b.tileX,b.tileY),b.owner);
    for(const b of this.cells) this.runs.set(b.slot,run(b,occupied));
  }

  get(slot:number):Run|undefined {
    return this.runs.get(slot);
  }
}
