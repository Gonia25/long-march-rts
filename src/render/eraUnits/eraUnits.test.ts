import {DEATH_TABLE_BYTES} from "./deathAdditionalMotion";
import { BufferAttribute, ShaderMaterial, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import units from "../../../data/units.json";
import buildings from "../../../data/buildings.json";
import { eraPortraitIds } from "../../ui/hud/eraPortraits";
import mercenaries from "../../../data/mercenaries.json";
import { ANIM_BIT_ATTACKING, ANIM_BIT_MOVING } from "../../sim/world/siteDisplay";
import { MarchPoses, marchMaterial, marchSheetBytes } from "../march";
import { TEAM_COLOR_COVERAGE_MAX, TEAM_COLOR_COVERAGE_MIN } from "../teamColors";
import type { SnapshotEntity } from "../types";
import { buildEraUnitKit, hasEraUnit } from "./index";
import { airAnchor } from "./air";
import { IsometricCameraController } from "../IsometricCameraController";
import { unitPickScore } from "../../input/targeting";
import { SWATCH_BYTES } from "./surfaces";

const roster = [...units.filter(u => u.age>1), ...mercenaries];

describe("later-age models used by the renderer", () => {
  it("covers the standard and Guild rosters without intercepting Hearth figures", () => {
    expect(roster).toHaveLength(161);
    for (const u of roster) expect(hasEraUnit(u.id),u.id).toBe(true);
    for (const u of units) if (u.age===1) expect(hasEraUnit(u.id),u.id).toBe(false);
    expect(hasEraUnit("toString")).toBe(false);
    expect(() => buildEraUnitKit("unlisted")).toThrow();
  });

  it("gives every later recruitment and construction button a unique atlas cell",()=>{
    const ids=[...roster,...buildings.filter(b=>b.age>1)].map(row=>row.id);
    expect(eraPortraitIds).toHaveLength(199);
    expect([...eraPortraitIds].sort()).toEqual(ids.sort());
    expect(new Set(eraPortraitIds).size).toBe(eraPortraitIds.length);
  });

  it("has compact, nondegenerate models with directional far silhouettes and owner trim", () => {
    const a=new Vector3(), b=new Vector3(), c=new Vector3();
    const tiers=["close","combat","strategic"] as const;
    const totals={close:0,combat:0,strategic:0};
    let bytes=0;
    for(const {id} of roster) {
      const kit=buildEraUnitKit(id);
      let previous=Infinity;
      for(const tier of tiers) {
        const g=kit[tier];
        const name=id+" "+tier;
        const index=g.index!.array;
        const p=g.getAttribute("position"), n=g.getAttribute("normal"), mask=g.getAttribute("teamMask");
        expect(p.array.every(Number.isFinite),name).toBe(true);
        expect(index.every(i=>i<p.count),name).toBe(true);
        expect(index.length%3,name).toBe(0);
        const count=index.length/3;
        expect(count,name).toBeLessThanOrEqual(previous);
        expect(count,name).toBeLessThanOrEqual(tier==="close"?440:tier==="combat"?150:20);
        previous=count;
        totals[tier]+=count;
        bytes+=index.byteLength;
        for(const key of ["position","normal","teamMask","uv","color","marchMotion"]) {
          const attr=g.getAttribute(key);
          expect(attr.count,name).toEqual(p.count);
          bytes+=attr.array.byteLength;
        }
        let painted=0;
        for(let i=0;i<n.count;i++) {
          if(mask.getX(i)>.5) painted++;
          if(a.fromBufferAttribute(n,i).lengthSq()<.95) throw Error("Missing normal on "+name);
        }
        if(tier!=="strategic") {
          expect(painted/p.count,name).toBeGreaterThanOrEqual(TEAM_COLOR_COVERAGE_MIN);
          expect(painted/p.count,name).toBeLessThanOrEqual(TEAM_COLOR_COVERAGE_MAX);
        }
        for(let j=0;j<index.length;j+=3) {
          a.fromBufferAttribute(p,index[j]!);
          b.fromBufferAttribute(p,index[j+1]!).sub(a);
          c.fromBufferAttribute(p,index[j+2]!).sub(a);
          if(b.cross(c).lengthSq()<1e-16) throw Error("Degenerate face on "+name);
        }
        g.dispose();
      }
    }
    expect(totals.close/roster.length).toBeLessThan(290);
    expect(totals.combat/roster.length).toBeLessThan(110);
    expect(totals.strategic/roster.length).toBeLessThan(17);
    expect(bytes).toBeLessThan(1.65*1024*1024);
  });

  it("shares a single lazy R8 sheet across solid and concealed batches, then disposes it", () => {
    const hearth=new ShaderMaterial({uniforms:{uSunDir:{value:new Vector3()},uShadowLift:{value:0}}});
    const solid=marchMaterial(hearth,false), concealed=marchMaterial(hearth,true);
    expect(marchSheetBytes(solid)).toBe(DEATH_TABLE_BYTES);
    expect(marchSheetBytes(concealed)).toBe(DEATH_TABLE_BYTES);
    // Three invokes this on first visible draw, not on catalogue creation.
    (solid.onBeforeRender as ()=>void)();
    expect(marchSheetBytes(concealed)).toBe(SWATCH_BYTES+DEATH_TABLE_BYTES);
    const map=solid.uniforms.uSurface!.value;
    const dispose=vi.spyOn(map,"dispose");
    (concealed.onBeforeRender as ()=>void)();
    expect(concealed.uniforms.uSurface!.value).toBe(map);
    expect(map.image.data.byteLength).toBe(256*256);
    solid.dispose();
    expect(dispose).not.toHaveBeenCalled();
    concealed.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(marchSheetBytes(concealed)).toBe(0);
    hearth.dispose();
  });

  it("targets every aircraft at its own altitude and ring at all zoom tiers", () => {
    const flyers=units.filter(u=>u.armor_class==="air_unit");
    expect(units.filter(u=>airAnchor(u.id)>0)).toEqual(flyers);
    expect(airAnchor("nano_medic")).toBe(0);
    const camera=new IsometricCameraController({
      zoomMinTiles:18,zoomDefaultTiles:36,zoomMaxTiles:78,pitchDeg:45,
    },640,360);
    camera.jumpToWorld(36,49);
    for(const zoom of [18,36,78]) {
      camera.setZoomTiles(zoom);
      for(const yaw of [0,71,155,275]) {
        camera.setYawDeg(yaw);
        const tile=1280/zoom;
        const origin=camera.worldToScreen(0,0,0);
        const vertical=2*(origin.y-camera.worldToScreen(0,1,0).y);
        const ring=camera.worldToScreen(34.125,0,52.625);
        for(const {id} of flyers) {
          const flight=airAnchor(id),centre=camera.worldToScreen(34.125,flight,52.625);
          const dy=2*(ring.y-centre.y);
          expect(flight*vertical,id).toBeCloseTo(dy,7);
          for(const pointer of ["mouse","pen","touch"] as const) {
            expect(unitPickScore(0,dy,tile,vertical,pointer,false,flight),id).toBeLessThan(-.22);
            expect(unitPickScore(0,0,tile,vertical,pointer,false,flight),id).toBeLessThan(0);
            const rim=camera.worldToScreen(34.125+.416*1.84,.105,52.625);
            const rx=2*(ring.x-rim.x),ry=2*(ring.y-rim.y);
            expect(unitPickScore(rx,ry,tile,vertical,pointer,false,flight),id).toBeLessThan(.72);
          }
        }
      }
    }
    const jet=airAnchor("supersonic_jet");
    expect(unitPickScore(0,jet*26,72,52,"touch",false,jet)).toBe(Infinity);
    // A soldier's chest is about one tile up, independent of flight level.
    expect(unitPickScore(0,52,72,52,"touch",false,jet)).toBe(Infinity);
    expect(unitPickScore(0,52,72,52,"touch",false)).toBeLessThan(0);
    expect(unitPickScore(18,6,14,10,"touch",false,jet)).toBeGreaterThan(.72);
    expect(unitPickScore(18,6,14,10,"pen",false,jet)).toBe(Infinity);
  });

  it("drives contact from a visible cooldown reset, never a spawn, rewind or return from fog", () => {
    const pose=new MarchPoses();
    const attr=new BufferAttribute(new Float32Array(3),3);
    const unit:SnapshotEntity={slot:31,typeIndex:12,owner:0,flags:0,posX:1,posY:1,facing:0,hp:90,hpMax:98};
    function sample(tick:number,cooldownTicks:number,frame=tick) {
      pose.begin(tick);
      pose.write({...unit,cooldownTicks,animBits:ANIM_BIT_ATTACKING},frame,attr,0);
      return attr.getZ(0);
    }
    expect(sample(57,1)).toBe(0);
    expect(sample(58,10)).toBe(1);
    expect(sample(58,10)).toBe(1);
    expect(sample(61,7)).toBe(.25);
    expect(sample(64,4)).toBe(0);
    expect(sample(82,9)).toBe(0);
    expect(sample(54,10)).toBe(0);
    const stride=pose.write({...unit,animBits:ANIM_BIT_MOVING},54.5,attr,0);
    expect(stride).toBeCloseTo(.18*attr.getX(0));
  });
});
