import {describe,expect,it}from 'vitest';import {buildEraUnitKit}from './index';import {ORIGINAL_V4_FAMILIAR_TRIM}from './originalAtlasFamiliarTrim';
const BASE:Record<string,readonly number[]>={legionary:[406,116,17],heavy_crossbow:[291,116,14],line_musketeer:[298,121,14],breech_rifleman:[289,121,14],heavy_mg:[331,98,14],bazooka_squad:[315,102,14],modern_sniper:[307,112,14],assault_marine:[319,108,14],smg_trooper:[314,114,14],autocannon_squad:[319,100,14]};
const oldClose=new Set(['legionary','heavy_crossbow','line_musketeer','breech_rifleman','heavy_mg','assault_marine']);
describe('Original Atlas familiar role motifs',()=>{
 it.each(Object.keys(ORIGINAL_V4_FAMILIAR_TRIM))('%s fits missing art and retains actual model limits',id=>{
  const k=buildEraUnitKit(id),counts=Object.values(k).map(g=>g.index!.count/3);console.log(id,counts,counts.map((n,i)=>n-BASE[id]![i]!));
  try{for(let i=0;i<3;i++){if(i===0&&oldClose.has(id)||i===1&&id==='legionary')expect(counts[i],id+' preserve '+i).toBe(BASE[id]![i]);else expect(counts[i],id+' LOD '+i).toBeGreaterThan(BASE[id]![i]!);expect(counts[i]).toBeLessThanOrEqual([440,150,20][i]!);}}finally{Object.values(k).forEach(g=>g.dispose());}
 });
});
