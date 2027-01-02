import {describe,expect,it} from 'vitest';
import {buildEraUnitKit} from './index';
import {ORIGINAL_V4_EARLY_TRIM} from './originalAtlasEarlyTrim';
const base:Record<string,readonly number[]>={flint_spearman:[338,106,19],shortbowman:[417,98,19],composite_bow:[395,107,19],storm_caller:[365,136,19]};
const revised:Record<string,readonly number[]>={flint_spearman:[338,109,20],shortbowman:[421,102,20],composite_bow:[395,111,20],storm_caller:[365,136,20]};
describe('Original Atlas early-era fitted art',()=>{
 it.each(Object.keys(ORIGINAL_V4_EARLY_TRIM))('%s preserves original detailed art and fits bounded missing cue',id=>{
  const kit=buildEraUnitKit(id),counts=Object.values(kit).map(g=>g.index!.count/3);
  try {expect(counts).toEqual(revised[id]);for(let i=0;i<3;i++){expect(counts[i]).toBeGreaterThanOrEqual(base[id]![i]!);expect(counts[i]).toBeLessThanOrEqual([440,150,20][i]!);}}
  finally {Object.values(kit).forEach(g=>g.dispose());}
 });
});
