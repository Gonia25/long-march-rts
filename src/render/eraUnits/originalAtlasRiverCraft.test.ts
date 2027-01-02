import {describe,it,expect} from 'vitest';import {buildEraUnitKit} from './index';
const expected:Record<string,readonly number[]>={fishing_raft:[152,76,17],fishing_boat:[159,77,17],river_galley:[211,86,20],war_trireme:[186,80,20],troop_galley:[210,88,20]};
const ids=Object.keys(expected);
describe('Original Atlas river craft model constraints',()=>{it.each(ids)('%s preserves bounded tier geometry',id=>{const kit=buildEraUnitKit(id);const counts=Object.values(kit).map(g=>g.index!.count/3);try{expect(counts).toEqual(expected[id]);console.log('RIVER_CRAFT',id,counts);counts.forEach((v,i)=>expect(v).toBeLessThanOrEqual([440,150,20][i]!));}finally{Object.values(kit).forEach(g=>g.dispose());}})});

it("combat craft retain genuine net, pennant and oar attachment tags",()=>{
 for(const [id,tag] of [["fishing_raft",-127],["fishing_boat",-76],["river_galley",91],["war_trireme",91],["troop_galley",91]] as const){
  const kit=buildEraUnitKit(id);try{const m=kit.combat.getAttribute("marchMotion");expect(Array.from({length:m.count},(_,i)=>m.getZ(i)),id).toContain(tag);}finally{Object.values(kit).forEach(g=>g.dispose());}
 }
});
