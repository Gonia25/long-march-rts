import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {emptyWorldView} from '../../src/input/stubs';
import {manualEntries} from '../../src/ui/hearthManual';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
it('manual displays the canonical unlocked roster, active mercs, building and research entries at every age',()=>{
 for(let age=1;age<=18;age++){
  const world=emptyWorldView({age,endAge:18});
  expect(manualEntries(registry,'Units',world).map(r=>r.icon)).toEqual([...registry.units.filter(u=>u.age<=age).map(u=>u.id),...registry.mercenaries.filter(m=>m.unlock_age<=age&&age<m.obsolete_age).map(m=>m.id)]);
  expect(manualEntries(registry,'Buildings',world).map(r=>r.icon)).toEqual(registry.buildings.filter(b=>b.age<=age).map(b=>b.id));
  expect(manualEntries(registry,'Research',world).map(r=>r.icon)).toEqual(registry.technologies.filter(t=>t.age<=age).map(t=>t.id));
 }
});
