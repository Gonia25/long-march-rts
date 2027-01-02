import {describe,expect,it}from 'vitest';import {buildEraUnitKit}from './index';import {ORIGINAL_V4_HERO_TRIM}from './originalAtlasHeroTrim';
const BASE:Record<string,readonly number[]>={hero_a2:[407,134,16],hero_a3:[391,133,16],hero_a4:[404,116,16],hero_a5:[437,133,18],hero_a6:[433,131,18],hero_a7:[362,144,16],hero_a8:[439,133,18],hero_a9:[411,143,16],hero_a11:[378,113,16],hero_a12:[357,138,16]};
describe('Original Atlas hero motifs at strategic detail',()=>{
 it.each(Object.keys(ORIGINAL_V4_HERO_TRIM))('%s preserves original close hero and fits missing distance cue',id=>{
  const k=buildEraUnitKit(id),counts=Object.values(k).map(g=>g.index!.count/3);console.log(id,counts,counts.map((n,i)=>n-BASE[id]![i]!));
  try{expect(counts[0]).toBe(BASE[id]![0]);if(['hero_a3','hero_a4','hero_a5','hero_a7'].includes(id))expect(counts[1],id+' combat').toBeGreaterThan(BASE[id]![1]!);else expect(counts[1]).toBe(BASE[id]![1]);expect(counts[2],id+' strategic').toBeGreaterThan(BASE[id]![2]!);for(let i=0;i<3;i++)expect(counts[i]).toBeLessThanOrEqual([440,150,20][i]!);}finally{Object.values(k).forEach(g=>g.dispose());}
 });
});
