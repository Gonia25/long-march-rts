/**
 * Wide 3-tile auto-opening friendly gates.
 * A friendly unit on or beside a gate tile opens it; otherwise it closes.
 */

import { fxFloorToInt } from "../math/fixed";
import type { CombatPathingSession } from "./session";
import { chebyshevTiles } from "./fxUtil";

interface GateScratch { stride:number; height:number; masks:Uint8Array }
const scratch=new WeakMap<CombatPathingSession,GateScratch>();

export function stepGates(session: CombatPathingSession): void {
  const {world,grid}=session,e=world.entities;
  if(!grid.gates.length)return;
  // A single gate in a quiet village doesn't need another spatial plane.
  // Dense cities originally repeated a complete actor scan for every
  // gate, even though the same 3x3 neighbourhood question is shared.
  const stride=grid.width+2,height=grid.height+2;
  if(grid.gates.length*e.count>stride*height+2*e.count+36*grid.gates.length &&
     grid.gates.every(gate=>gate.owner>=0&&gate.owner<8)){
    let work=scratch.get(session);
    if(!work||work.stride!==stride||work.height!==height){
      work={stride,height,masks:new Uint8Array(stride*height)};scratch.set(session,work);
    }else work.masks.fill(0);
    const masks=work.masks;
    // Include a one-cell border to reproduce the scalar proximity rule
    // even for actors momentarily outside the map edge during recovery.
    for(let id=0;id<e.count;id++){
      if(e.alive[id]!==1||e.owner[id]!>=8)continue;
      const x=fxFloorToInt(e.posX[id]!),y=fxFloorToInt(e.posY[id]!);
      if(x<-1||x>grid.width||y<-1||y>grid.height)continue;
      masks[(y+1)*stride+x+1]!|=1<<e.owner[id]!;
    }
    const allowed=new Uint8Array(8);
    for(let owner=0;owner<8;owner++)for(let player=0;player<8;player++)
      if(grid.canPassGate(player,owner))allowed[owner]!|=1<<player;
    for(const gate of grid.gates){
      const permit=allowed[gate.owner]!;
      let open=false;
      for(const idx of gate.tiles){
        const center=(Math.floor(idx/grid.width)+1)*stride+idx%grid.width+1;
        const top=center-stride,bottom=center+stride;
        const nearby=masks[top-1]!|masks[top]!|masks[top+1]!|
          masks[center-1]!|masks[center]!|masks[center+1]!|
          masks[bottom-1]!|masks[bottom]!|masks[bottom+1]!;
        if(nearby&permit){open=true;break;}
      }
      // Gate animation only: actual friendly passage is unchanged, so
      // there is no route version invalidation. Already have this record;
      // avoid re-scanning the gate list by its slot in setGateOpen.
      gate.open=open;
    }
    return;
  }
  for (const gate of grid.gates) {
    let open = false;
    for (let slot = 0; slot < e.count; slot++) {
      if (e.alive[slot] !== 1) continue;
      if (!grid.canPassGate(e.owner[slot] ?? 0,gate.owner)) continue;
      const tx = fxFloorToInt(e.posX[slot] ?? 0);
      const ty = fxFloorToInt(e.posY[slot] ?? 0);
      for (const idx of gate.tiles) {
        const gx = idx % grid.width;
        const gy = Math.floor(idx / grid.width);
        if (chebyshevTiles(tx, ty, gx, gy) <= 1) {
          open = true;
          break;
        }
      }
      if (open) break;
    }
    gate.open=open;
  }
}
