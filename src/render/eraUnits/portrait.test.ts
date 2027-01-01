import { Vector3, type BufferGeometry, type InstancedMesh } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SCALE } from "../../sim/math/fixed";
import { EntityFlag } from "../../sim/worldState";
import { IsometricRenderer } from "../IsometricRenderer";
import { lodConfigFromCamera } from "../renderConfig";
import { TEAM_COLOR_COVERAGE_MAX, TEAM_COLOR_COVERAGE_MIN } from "../teamColors";
import { Age1Environment } from "../terrain/Age1Environment";
import type { RenderSnapshot } from "../types";
import { buildEraUnitKit, buildHeroPortrait } from "./index";

interface VisibleKit {
  kit: ReturnType<typeof buildEraUnitKit>;
  lodSource: BufferGeometry;
  opaque: InstancedMesh;
  stealth: InstancedMesh;
  portrait?: BufferGeometry;
}

afterEach(()=>vi.restoreAllMocks());

describe("commander inspection",()=>{
  it("keeps portraits indexed and dyed, with the close model's articulation",()=>{
    const a=new Vector3(), b=new Vector3(), c=new Vector3();
    expect(()=>buildHeroPortrait("hero_a1")).toThrow();
    expect(()=>buildHeroPortrait("legionary")).toThrow();
    const channels=(g:BufferGeometry)=>{
      const tags=new Set<number>();
      const motion=g.getAttribute("marchMotion");
      for(let i=0;i<motion.count;i++){
        const tag=motion.getZ(i);
        if(Math.abs(tag)>=75)tags.add(tag);
      }
      return tags;
    };
    for(let age=2;age<=18;age++){
      const id="hero_a"+age;
      const kit=buildEraUnitKit(id), g=buildHeroPortrait(id);
      try {
        const p=g.getAttribute("position"), n=g.getAttribute("normal");
        const dye=g.getAttribute("teamMask"), indices=g.index!.array;
        let bytes=indices.byteLength,painted=0;
        expect(indices.length/3,id).toBeGreaterThan(kit.close.index!.count/3);
        expect(indices.length/3,id).toBeLessThanOrEqual(4800);
        for(const [key,attr] of Object.entries(g.attributes)){
          expect(attr.count,id+" "+key).toBe(p.count);
          expect(attr.itemSize,id+" "+key).toBe(kit.close.getAttribute(key).itemSize);
          bytes+=attr.array.byteLength;
        }
        expect(bytes,id).toBeLessThanOrEqual(128*1024);
        for(let i=0;i<p.count;i++){
          if(!(a.fromBufferAttribute(n,i).lengthSq()>.95))throw Error(id+" invalid normal at "+i);
          if(dye.getX(i)>.5)painted++;
        }
        expect(painted/p.count,id).toBeGreaterThanOrEqual(TEAM_COLOR_COVERAGE_MIN);
        expect(painted/p.count,id).toBeLessThanOrEqual(TEAM_COLOR_COVERAGE_MAX);
        for(let i=0;i<indices.length;i+=3){
          a.fromBufferAttribute(p,indices[i]!);
          b.fromBufferAttribute(p,indices[i+1]!).sub(a);
          c.fromBufferAttribute(p,indices[i+2]!).sub(a);
          if(!(b.cross(c).lengthSq()>=1e-16))throw Error(id+" collapsed face at "+i/3);
        }
        const tags=channels(g);
        expect(tags.has(-75),id).toBe(true);
        for(const channel of channels(kit.close))expect(tags.has(channel),id+" channel "+channel).toBe(true);
      } finally {
        g.dispose();
        for(const tier of [kit.close,kit.combat,kit.strategic])tier.dispose();
      }
    }
  });

  it("gates the extra cut on visible density and reuses pose streams across zoom changes",()=>{
    vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
    const camera={pitchDeg:45,zoomMinTiles:7,zoomDefaultTiles:36,zoomMaxTiles:78};
    const id="hero_a4";
    const r=new IsometricRenderer({
      canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"high",
      mapWidthTiles:96,mapHeightTiles:96,
      catalog:{camera,lod:lodConfigFromCamera(camera),units:[{id,age:4,pop:1,role:"Melee"}],
        unitIdByTypeIndex:[id],buildings:[],buildingIdByTypeIndex:[],resources:[],architectureSets:["Hearth-Timber"]},
    });
    const batches=(r as unknown as {unitBatches:Map<string,VisibleKit>}).unitBatches;
    let tick=0;
    const place=(zoom:number,count=1)=>{
      r.cameraController.setZoomTiles(zoom);
      const snap:RenderSnapshot={tick:++tick,entities:Array.from({length:count},(_,slot)=>({
        slot,owner:0,typeIndex:0,posX:48*SCALE,posY:48*SCALE,hp:100,hpMax:100,
        flags:slot===1?EntityFlag.Stealthed:0,facing:0,cooldownTicks:0,
      })),buildings:[],resources:[],playerCivIndex:[0]};
      r.observeTick(snap);
      r.applySnapshot(snap,true);
      r.render(16);
      return batches.get(id)!;
    };
    const release=vi.fn();
    try {
      r.cameraController.jumpToWorld(48,48);
      const batch=place(7,13);
      expect(batch.lodSource).toBe(batch.kit.close);
      expect(batch.portrait).toBeUndefined();
      r.setQuality("low");
      expect(place(7).portrait).toBeUndefined();
      r.setQuality("high");
      expect(place(18,4).portrait).toBeUndefined();
      expect(place(20).portrait).toBeUndefined();
      const stream=batch.opaque.geometry.getAttribute("instanceMarch");
      const {portrait}=place(18,2);
      expect(portrait).toBeDefined();
      expect(batch.lodSource).toBe(portrait);
      expect(batch.stealth.geometry.index!.array).toBe(portrait!.index!.array);
      portrait!.addEventListener("dispose",release);
      expect(place(18,4).lodSource).toBe(batch.kit.close);
      expect(place(7,12).lodSource).toBe(portrait);
      expect(place(30).lodSource).toBe(batch.kit.combat);
      expect(place(55).lodSource).toBe(batch.kit.strategic);
      expect(place(10).lodSource).toBe(portrait);
      expect(batch.opaque.geometry.getAttribute("instanceMarch")).toBe(stream);
      expect(release).not.toHaveBeenCalled();
    } finally {
      r.dispose();
    }
    expect(release).toHaveBeenCalledOnce();
  });
});
