import {describe,expect,it} from 'vitest';
import {buildEraUnitKit} from './index';
const expected:Record<string,readonly number[]>={temple_oracle:[385,148,20],elder_prophet:[366,137,19],field_medic:[302,106,14],scout_rider:[409,110,20],horse_archer:[430,106,20],cataphract:[437,134,20]};
const ids=Object.keys(expected);
describe('Original atlas early role model bounds',()=>{it.each(ids)('%s keeps bounded three-tier geometry',id=>{const kit=buildEraUnitKit(id);const counts=Object.values(kit).map(g=>g.index!.count/3);console.log('EARLY_ROLE_COUNTS',id,counts);try{expect(counts).toEqual(expected[id]);counts.forEach((n,i)=>expect(n).toBeLessThanOrEqual([440,150,20][i]!));}finally{Object.values(kit).forEach(g=>g.dispose());}})});
