import {describe,expect,it} from 'vitest';
import {visibleAuthoredDecorations} from './authoredDecorations';
import {readScenarioDecorations} from '../../scenarioDecorations';
import {TerrainId,type TerrainMapView} from './types';
describe('authored decorative objects',()=>{
 it('uses explicit actual native scatter categories with no change to simulation terrain bytes and suppresses fog/roads/occupied/resource',()=>{
  const width=12,height=12,occupied=new Uint8Array(width*height),tiles=new Uint8Array(width*height),known=new Uint8Array(width*height).fill(2);occupied[16]=1;known[17]=0;tiles[18]=TerrainId.Water;
  const map:TerrainMapView={width,height,occupied,tiles,elevation:new Uint8Array(width*height),authoredDecorations:Array.from({length:9},(_,i)=>({tileX:i+1,tileY:1,kind:i%3===0?'rock':i%3===1?'fern':'grass'}))};
  const result=visibleAuthoredDecorations(map,[],[{resourceIndex:0,tileX:8,tileY:1}],new Set([19]),known);expect([...result.keys]).toEqual([13,14,15,21]);expect(result.rocks).toHaveLength(1);expect(result.ferns).toHaveLength(1);expect(result.grassClumps).toHaveLength(2);expect(occupied[16]).toBe(1);expect(tiles[18]).toBe(TerrainId.Water);
  expect(()=>readScenarioDecorations([{kind:'rock',tileX:1,tileY:1},{kind:'fern',tileX:1,tileY:1}],12,12)).toThrow(/Duplicate/);
 });
});
