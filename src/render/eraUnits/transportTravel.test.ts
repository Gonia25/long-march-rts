import {describe,it,expect} from "vitest";
import {Form} from "./form";
import {transportTravel,TRANSPORT_TRAVEL_IDS} from "./transportTravel";
import {buildEraUnitKit} from ".";
const tags=[91,-126,92,-117] as const;
describe("source-only transport travel ornaments",()=>{
  it.each(TRANSPORT_TRAVEL_IDS.map((id,i)=>[id,tags[i]!] as const))("%s has its own existing native travel channel without instance or event changes",(id,tag)=>{
    for(const strategic of [false,true]) {
      const f=new Form(!strategic);
      transportTravel(f,id,strategic);
      const geom=f.geometry();
      const m=geom.getAttribute("marchMotion"), pos=geom.getAttribute("position");
      expect(geom.index!.count).toBeGreaterThan(0);
      expect(Array.from({length:m.count},(_,i)=>m.getZ(i)).every(z=>z===tag)).toBe(true);
      expect(Array.from(pos.array).every(Number.isFinite)).toBe(true);
      geom.dispose();
    }
    const kit=buildEraUnitKit(id);
    for(const g of Object.values(kit)){
      const m=g.getAttribute("marchMotion");
      expect(Array.from({length:m.count},(_,i)=>m.getZ(i)).includes(tag)).toBe(true);
      g.dispose();
    }
  });
  it("no mesh ornament is added to any unrelated identity",()=>{
    for(const id of ["fishing_raft","war_trireme","steam_trawler","hover_dreadnought","elder_prophet","hearth_shaman","scout_dog","unknown"]){
      const f=new Form(true);transportTravel(f,id);
      expect(f.mark).toBe(0);
    }
  });
});
