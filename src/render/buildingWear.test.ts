import { describe, expect, it } from "vitest";
import definitions from "../../data/buildings.json";
import { SCALE } from "../sim/math/fixed";
import { buildingLight } from "./age1/structuralDamage";
import { HearthFireLayer } from "./age1/hearthFire";
import { buildingSurface, type StructureSurface } from "./combatArt";
import { buildingWear, damagePlume } from "./buildingWear";
import type { RenderCatalog, SnapshotBuilding } from "./types";

const shell: SnapshotBuilding = {slot: 3, owner: 1, typeIndex: 2, tileX: 10, tileY: 3, flags:1,
  buildProgress: SCALE, hp: 100, hpMax: 100};
const bySkin: StructureSurface[] = ["wood", "stone", "concrete", "armor", "energy", "earth"];

describe("visible structural wear", () => {
  it("round-trips the actual material, lot, owner and Hearth light through the existing float on all 49 types", () => {
    expect(definitions).toHaveLength(49);
    for (const {id, age, footprint} of definitions) {
      const [width, depth] = footprint.split("x").map(Number);
      const lot = {footprintW: width!, footprintH: depth!};
      for (const ownerAge of new Set([age, 18])) {
        const material = buildingSurface(id, ownerAge);
        for (const emblem of [1, 8, 15]) {
          const site = {...shell, ownerAge};
          const values = [100, 89, 73, 52, 33, 12, 1, 12, 33, 52, 73, 89, 100].map(hp => {
            const b = {...site,hp};
            const packed = Math.fround(buildingWear(b, id, emblem, lot));
            expect(Math.floor(packed - 1) % 64, id).toBe(emblem - 1 + buildingLight(b, id));
            expect((packed % 1) * 2, id).toBeCloseTo(1 - hp/100, 3);
            if (hp < 100) {
              const code = Math.floor((packed-1) / 64);
              expect(bySkin[code%8-1], id).toBe(material);
              expect(code>>3, id).toBe(width === depth ? width : 7);
            } else expect(packed, id).toBe(emblem + buildingLight(b,id));
            return packed;
          });
          expect(values).toEqual(values.slice().reverse());
        }
      }
    }
  });

  it("keeps foundations, missing maximum health and max-health bonuses clean", () => {
    for (const {id,age} of definitions) {
      for (const site of [{hpMax:0, hp:1}, {hp:120}, {hp:3,buildProgress:SCALE-1}]) {
        const b={...shell,ownerAge:age,...site};
        expect(buildingWear(b,id,7)).toBe(7 + buildingLight(b,id));
        expect(damagePlume(b,id)).toBeUndefined();
      }
    }
  });

  it("projects the visible skin on an age transition, independent of the slot's past occupants", () => {
    const site = {...shell,hp:28};
    const states = [1,4,9,13,1].map(ownerAge => buildingWear({...site,ownerAge},"home_base",3));
    expect(new Set(states).size).toBe(4);
    expect(states[4]).toBe(states[0]);
    expect(buildingWear({...site,ownerAge:13,slot:345},"home_base",3)).toBe(states[3]);
  });

  it("permits smoke only for severe equipment damage and reserves open flames for timber", () => {
    for (const {id,age} of definitions) {
      const b = {...shell,ownerAge:age};
      expect(damagePlume({...b,hp:45},id)).toBeUndefined();
      const material = buildingSurface(id, age);
      expect(damagePlume({...b,hp:12},id),id).toBe(
        material==="armor" ? "smoke" : material==="wood" ? "fire" : undefined);
      expect(damagePlume({...b,hp:0},id)).toBeUndefined();
    }
  });

  it("never lights the Hearth damage flames on fields, masonry, later metal or a fog omission", () => {
    const layer = new HearthFireLayer("low");
    const render = (id: string, ownerAge: number, visible = true) => {
      const buildingIdByTypeIndex=[id];
      const catalog: RenderCatalog = {
        unitIdByTypeIndex: [], units: [], resources: [], architectureSets: [],
        camera: {pitchDeg:45, zoomMinTiles:18, zoomDefaultTiles:36, zoomMaxTiles:78},
        lod: {closeMinTiles:18, closeMaxTiles:25, combatMaxTiles:55, strategicMaxTiles:78, impostorStartTiles:72},
        buildingIdByTypeIndex, buildings:[{id,age:ownerAge,category:"economic",footprintW:2,footprintH:2}],
      };
      const buildings = visible ? [{...shell,typeIndex:0,hp:20,ownerAge}] : [];
      layer.applySnapshot({tick:1,entities:[],resources:[],playerCivIndex:[0,1],buildings},catalog);
      return layer.drawCalls();
    };
    try {
      expect(render("dwelling",1)).toBeGreaterThan(0);
      expect(render("dwelling",1,false)).toBe(0);
      expect(render("farm_plot",1)).toBe(0);
      expect(render("dwelling",6)).toBe(0);
      expect(render("dwelling",17)).toBe(0);
    } finally { layer.dispose(); }
  });
});
