import {describe,expect,it} from "vitest";
import {ObservedTiles} from "../../src/sim/world/siteDisplay";

describe("exact visible tile delta words",()=>{
  it("preserves original ordered output and never transfers edits before the tile is visible",()=>{
    for(const [length,offset] of [[4099,0],[65539,0],[65539,1]] as const){
      const array=()=>new Uint8Array(new ArrayBuffer(length+offset),offset,length);
      const tiles=array(),occupied=array(),fog=array();
      for(let i=0;i<length;i++){tiles[i]=i%5;occupied[i]=i%11;fog[i]=i%3;}
      const map={tiles,occupied},test=new ObservedTiles(map);
      const oldTiles=tiles.slice(),oldOccupied=occupied.slice();
      for(let tick=0;tick<36;tick++){
        const spread=tick%7===0?length:Math.floor(length*.001);
        for(let n=0;n<spread;n++){const i=(n*31+tick*17)%length;tiles[i]=(tiles[i]!+1)%5;occupied[i]=(occupied[i]!+1)%7;}
        if(tick>2)fog.fill(tick%4===0?2:1,Math.floor(length*.3),Math.floor(length*.6));
        const expected:number[]=[];
        for(let i=0;i<length;i++){
          if(fog[i]!==2)continue;
          if(oldTiles[i]===tiles[i]&&oldOccupied[i]===occupied[i])continue;
          oldTiles[i]=tiles[i]!;oldOccupied[i]=occupied[i]!;expected.push(i,oldTiles[i]!,oldOccupied[i]!);
        }
        const actual=test.changes(map,fog);
        expect(actual.length).toBe(expected.length);
        expect(Buffer.from(Int32Array.from(actual).buffer).equals(Buffer.from(Int32Array.from(expected).buffer))).toBe(true);
        const snapshot=test.snapshot();
        expect(Buffer.from(snapshot.tiles).equals(Buffer.from(oldTiles))).toBe(true);
        expect(Buffer.from(snapshot.occupied).equals(Buffer.from(oldOccupied))).toBe(true);
      }
    }
  });
});
