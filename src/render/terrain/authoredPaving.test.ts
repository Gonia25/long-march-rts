import {describe,expect,it} from "vitest";
import {DataTexture} from "three";
import {authoredPavingStyle,civicPavers,civicTextureData,CivicPavingLayer,MAX_CIVIC_PAVERS,type CivicStamp} from "./civicPaving";
import {TerrainId,type TerrainMapView} from "./types";
import type {ScenarioPaving} from "../../scenarioPaving";
const make=(paving?:ScenarioPaving):TerrainMapView=>({width:64,height:64,tiles:new Uint8Array(4096),occupied:new Uint8Array(4096),elevation:new Uint8Array(4096),...(paving===undefined?{}:{authoredPaving:paving})});
const base:CivicStamp={id:'home_base',owner:0,tileX:20,tileY:20,footprintW:4,footprintH:4,paving:3};
describe("native authored road and plaza presentation",()=>{
 it("uses manual layout only, with continuous road stripe, independent plaza/sidewalk and evolving real age art",()=>{
  const cells=[{tileX:23,tileY:25,kind:'road' as const},{tileX:23,tileY:26,kind:'road' as const},{tileX:23,tileY:27,kind:'road' as const},{tileX:24,tileY:26,kind:'sidewalk' as const},{tileX:25,tileY:26,kind:'plaza' as const}];
  const view=make({auto:false,cells}),old=view.tiles.slice();
  for(const [age,style] of [[1,6],[3,6],[5,0],[6,1],[8,2],[11,3],[15,4],[18,5]] as const){
    expect(authoredPavingStyle(age)).toBe(style);const result=civicPavers(view,[base],[],[],undefined,age);expect(result).toHaveLength(cells.length);expect(result.every(x=>x.style===style)).toBe(true);
    expect(result.find(p=>p.key===26*64+23)?.role).toBe(3);expect(result.find(p=>p.key===26*64+24)?.role).toBe(1);expect(result.find(p=>p.key===26*64+25)?.role).toBe(2);
    const layer=new CivicPavingLayer(),mask=new DataTexture();layer.set(result,view,mask);expect(layer.instanceCount).toBe(cells.length);expect(layer.activeStyles).toEqual([style]);expect(layer.drawCalls()).toBe(1);layer.dispose();mask.dispose();
  }
  expect(view.tiles).toEqual(old);expect(civicTextureData(6).length).toBe(512*512*4);
 });
 it("keeps manual cells first, blocks actual resources/buildings/water/forest/occupied/elevation/fog and deduplicates automatic paving",()=>{
  const cells=Array.from({length:10},(_,i)=>({tileX:20+i,tileY:24,kind:'plaza' as const}));const view=make({auto:true,cells});const known=new Uint8Array(4096).fill(2);
  view.tiles[24*64+20]=TerrainId.Water;view.tiles[24*64+21]=TerrainId.Forest;view.occupied[24*64+22]=1;view.elevation[24*64+23]=3;known[24*64+24]=0;
  const building:CivicStamp={tileX:25,tileY:24,footprintW:1,footprintH:1};const site={tileX:26,tileY:24,resourceIndex:0};
  const result=civicPavers(view,[base,building],[],[site],known,18),byKey=new Map(result.map(p=>[p.key,p]));expect(result.length).toBe(byKey.size);expect(result.length).toBeLessThanOrEqual(MAX_CIVIC_PAVERS);
  for(let x=20;x<=26;x++)expect(byKey.has(24*64+x)).toBe(false);
  for(let x=27;x<=29;x++)expect(byKey.get(24*64+x)).toMatchObject({style:5,role:2});
  known[24*64+24]=1;expect(civicPavers(view,[base,building],[],[site],known,18).find(p=>p.key===24*64+24)).toMatchObject({style:5,role:2});
 });
 it("uses existing total paver cap, retains authored cells and allows explicit empty/manual-only maps",()=>{
  const cells=Array.from({length:MAX_CIVIC_PAVERS},(_,i)=>({tileX:i%64,tileY:Math.floor(i/64),kind:'road' as const}));const view=make({auto:true,cells});
  const result=civicPavers(view,[],[],[]);expect(result.length).toBe(MAX_CIVIC_PAVERS);expect(result.map(x=>x.key)).toEqual(cells.map(c=>c.tileY*64+c.tileX));
  expect(civicPavers(make({auto:false,cells:[]}),[base],[],[])).toEqual([]);
  expect(civicPavers(make(),[base],[],[]).length).toBeGreaterThan(0);
 });
});
