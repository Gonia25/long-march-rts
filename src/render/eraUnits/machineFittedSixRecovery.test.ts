import {describe,it,expect} from "vitest";
import {buildEraUnitKit} from ".";
import {MACHINE_ORNAMENTS} from "./machineOrnaments";
import {ORNAMENT_MOTION,ORNAMENT_LIGHT} from "./ornamentMotion";
const cases=[["aa_mech",-101,"Clockwork Orchard"],["siege_walker",-103,"Basalt Bellows"],["laser_aa_walker",-104,"Blueglass Vane"],["swarm_titan",-105,"Petal Hive Lock"],["plasma_suppressor",-106,"Tripod Sundial"],["stellar_siege_titan",-107,"Stellar Cathedral Window"]] as const;
describe("six exact original decorative source recovery programs",()=>{
 it.each(cases)("%s retains its actual fitted unique mesh tag and independent local native envelope",(id,tag,name)=>{
   expect(MACHINE_ORNAMENTS[id].tag).toBe(tag);expect(MACHINE_ORNAMENTS[id].name).toBe(name);
   expect(ORNAMENT_MOTION).toContain(name);
   const marker=`tag==${tag}.`;const start=ORNAMENT_MOTION.indexOf(marker);const end=ORNAMENT_MOTION.indexOf("else",start+marker.length);const snippet=ORNAMENT_MOTION.slice(start,end<0?undefined:end);
   expect(snippet).toContain("falling?0.:smoothstep");expect(snippet).not.toContain("uMarchTime");
   const light=`marchMotion.z==${tag}.`;const ls=ORNAMENT_LIGHT.indexOf(light);const le=ORNAMENT_LIGHT.indexOf("else if",ls+light.length);expect(ORNAMENT_LIGHT.slice(ls,le)).toContain("instanceMarch.w<0.?0.:smoothstep");
   const kit=buildEraUnitKit(id);try{for(const g of [kit.close,kit.combat]){const m=g.getAttribute("marchMotion");expect(Array.from({length:m.count},(_,i)=>m.getZ(i)).filter(x=>x===tag).length,id).toBeGreaterThan(0);}}finally{for(const g of Object.values(kit))g.dispose();}
 });
 it("approved Colossus crown and existing ankle light retain their exact prior expression",()=>{
   expect(ORNAMENT_MOTION).toContain("transformed.xy+=travel*(.21*prep-.30*action+.024*p); transformed.z+=.024*action;");
   expect(ORNAMENT_LIGHT).toContain("marchMotion.z==-102. || marchMotion.z==-108.");
   expect(ORNAMENT_LIGHT).toContain("vSky+=base*(.07+.08*echo+.42*cue);");
 });
});
