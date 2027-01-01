/**
 * Age 1 Hearth building kits: thatched round huts, timber lodge town center,
 * storage, military yards, palisade, construction stages, and damaged states.
 * Footprints match buildings.json; visuals never write sim state.
 */

import type { ArchitectureSetId } from "../types";
import { buildersYard, unfinished, type BuildingStage } from "./raising";
import { damagedFrame } from "./structuralDamage";
import { regionalMaterials } from "./traditions";
import { dawnTrim } from "./dawnTrim";
import { workshop } from "./workshop";
import { roundhouse } from "./roundhouse";
import { stockade } from "./stockade";
import { Age1AtlasTile as T } from "./atlas";
import {
  box,
  cone,
  cyl,
  structureKit,
  kitFromBuilders,
  segs,
  sphere,
  torus,
  type Age1Detail,
  type Age1Part,
} from "./geometry";
import type { MeshKit } from "../meshes";

export const AGE1_BUILDING_IDS = [
  "home_base",
  "supply_outpost",
  "granary_silo",
  "timber_yard",
  "farm_plot",
  "dwelling",
  "sanctuary",
  "war_camp",
  "sling_grounds",
  "cartwright_pit",
  "palisade_wall",
] as const;

export const AGE1_HEARTH_SKIN_IDS = ["stone_wall", "wall_gate", "watchtower"] as const;

export type Age1BuildingId = (typeof AGE1_BUILDING_IDS)[number];
export type Age1HearthSkinId = (typeof AGE1_HEARTH_SKIN_IDS)[number];
export type Age1VisualState = "complete" | "damaged" | BuildingStage;

const AGE1_ID_SET = new Set<string>(AGE1_BUILDING_IDS);
const HEARTH_SKIN_SET = new Set<string>(AGE1_HEARTH_SKIN_IDS);

export function isAge1BuildingId(id: string): boolean {
  return AGE1_ID_SET.has(id);
}

export function usesAge1HearthSkin(id: string, architecture: string): boolean {
  return HEARTH_SKIN_SET.has(id) && architecture === "Hearth-Timber";
}

export function usesAge1BuildingVisual(id: string, architecture: string): boolean {
  return isAge1BuildingId(id) || usesAge1HearthSkin(id, architecture);
}

function pad(w: number, d: number, tile: T = T.Dirt): Age1Part {
  return { geometry: box(w, 0.08, d, 0, 0.04, 0), tile };
}

function teamBand(radius: number, y: number, detail: Age1Detail, tube = 0.055): Age1Part {
  return {
    geometry: torus(radius, tube, 0, y, 0, 5, segs(detail, 16, 10)),
    tile: T.Cloth,
    team: true,
  };
}

function door(w: number, h: number, z: number): Age1Part[] {
  return [
    { geometry: box(w, h, 0.06, 0, h * 0.5 + 0.08, z), tile: T.Timber },
    { geometry: box(w * 0.18, h * 0.12, 0.04, w * 0.22, h * 0.48, z + 0.03), tile: T.Rope },
  ];
}

function hideRack(x: number, z: number, detail: Age1Detail): Age1Part[] {
  const s = segs(detail, 6, 4);
  return [
    { geometry: cyl(0.035, 0.04, 1.15, x - 0.38, 0.58, z, s), tile: T.Timber },
    { geometry: cyl(0.035, 0.04, 1.15, x + 0.38, 0.58, z, s), tile: T.Timber },
    { geometry: box(0.86, 0.05, 0.05, x, 1.12, z), tile: T.Timber },
    { geometry: box(0.7, 0.62, 0.03, x, 0.78, z + 0.02), tile: T.StretchedHide },
  ];
}

function logPile(x: number, z: number, detail: Age1Detail): Age1Part[] {
  const s = segs(detail, 7, 5);
  return [
    { geometry: cyl(0.09, 0.1, 0.85, x, 0.12, z, s, 0, Math.PI / 2), tile: T.Logs },
    { geometry: cyl(0.09, 0.1, 0.85, x, 0.12, z + 0.2, s, 0, Math.PI / 2), tile: T.Logs },
    { geometry: cyl(0.08, 0.09, 0.8, x + 0.04, 0.3, z + 0.1, s, 0, Math.PI / 2), tile: T.Timber },
  ];
}

function firePit(detail: Age1Detail, scale = 1): Age1Part[] {
  const s = segs(detail, 8, 6);
  const parts: Age1Part[] = [
    { geometry: cyl(0.28 * scale, 0.32 * scale, 0.1 * scale, 0, 0.08, 0, s), tile: T.Stone },
    { geometry: cyl(0.16 * scale, 0.18 * scale, 0.08 * scale, 0, 0.14, 0, s), tile: T.Fire, color: 0xffc070 },
    { geometry: cone(0.12 * scale, 0.32 * scale, 0, 0.32 * scale, 0, s), tile: T.Fire, color: 0xffe0a0 },
  ];
  if (detail === "close") {
    parts.push({ geometry: cone(0.07 * scale, 0.22 * scale, 0.04, 0.38 * scale, 0.02, 5), tile: T.Fire, color: 0xfff0c0 });
  }
  return parts;
}

function banner(x: number, z: number, h: number, detail: Age1Detail): Age1Part[] {
  return [
    { geometry: cyl(0.03, 0.035, h, x, h * 0.5, z, segs(detail, 5, 4)), tile: T.Timber },
    { geometry: box(0.28, 0.42, 0.03, x + 0.16, h * 0.72, z), tile: T.Banner, team: true },
  ];
}

function hutPosts(radius: number, wallH: number, detail: Age1Detail): Age1Part[] {
  const count = detail === "close" ? 8 : 6;
  const parts: Age1Part[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * radius * 0.98;
    const z = Math.sin(a) * radius * 0.98;
    parts.push({
      geometry: cyl(0.045, 0.055, wallH + 0.08, x, wallH * 0.5 + 0.1, z, segs(detail, 5, 4)),
      tile: T.Timber,
    });
  }
  return parts;
}

function roundHut(
  detail: Age1Detail,
  radius: number,
  wallH: number,
  roofH: number,
  wallTile: T = T.Hide,
): Age1Part[] {
  const s = segs(detail, 16, 12);
  const parts: Age1Part[] = [
    { geometry: cyl(radius * 1.04, radius * 1.1, 0.14, 0, 0.08, 0, s), tile: T.Stone },
    { geometry: cyl(radius, radius * 1.03, wallH, 0, wallH * 0.5 + 0.12, 0, s), tile: wallTile },
    { geometry: cyl(radius * 1.05, radius * 1.07, 0.2, 0, wallH * 0.62 + 0.12, 0, s), tile: T.Cloth, team: true },
    { geometry: cone(radius * 1.18, roofH * 0.58, 0, wallH + roofH * 0.3 + 0.12, 0, s), tile: T.Thatch },
    { geometry: cone(radius * 0.96, roofH * 0.5, 0, wallH + roofH * 0.52 + 0.12, 0, s), tile: T.Thatch },
    { geometry: cone(radius * 0.7, roofH * 0.42, 0, wallH + roofH * 0.74 + 0.12, 0, s), tile: T.Thatch },
    { geometry: cyl(radius * 1.14, radius * 1.2, 0.12, 0, wallH + 0.16, 0, s), tile: T.Thatch },
    ...hutPosts(radius, wallH, detail),
    ...door(radius * 0.42, wallH * 0.72, radius * 0.98),
    { geometry: box(0.06, wallH * 0.78, 0.06, -radius * 0.24, wallH * 0.42, radius * 1.0), tile: T.Timber },
    { geometry: box(0.06, wallH * 0.78, 0.06, radius * 0.24, wallH * 0.42, radius * 1.0), tile: T.Timber },
    { geometry: box(radius * 0.56, 0.08, 0.08, 0, wallH * 0.8, radius * 1.0), tile: T.Timber },
    { geometry: box(radius * 0.22, wallH * 0.42, 0.04, -radius * 0.28, wallH * 0.38, radius * 0.98), tile: T.StretchedHide },
    { geometry: box(radius * 0.18, wallH * 0.36, 0.04, radius * 0.3, wallH * 0.34, radius * 0.96), tile: T.Hide },
  ];
  if (detail === "close") {
    parts.push({ geometry: cyl(0.05, 0.05, roofH * 0.28, 0, wallH + roofH + 0.18, 0, 6), tile: T.Timber });
    parts.push({ geometry: box(radius * 0.16, 0.1, 0.08, radius * 0.62, wallH * 0.5, radius * 0.55), tile: T.Daub });
    parts.push(teamBand(radius * 1.08, wallH * 0.62 + 0.12, detail, 0.045));
    parts.push({ geometry: cyl(radius * 1.08, radius * 1.12, 0.08, 0, 0.16, 0, s), tile: T.Stone });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      parts.push({
        geometry: box(0.08, 0.22, 0.04, Math.cos(a) * radius * 0.98, wallH * 0.42, Math.sin(a) * radius * 0.98),
        tile: T.Rope,
      });
    }
  }
  return parts;
}

function timberFrame(detail:Age1Detail,r:number, eave:number, height:number, chief:boolean): Age1Part[]{
  const parts:Age1Part[]=[];
  const n=chief ? 18:12;
  for(let i=0;i<n;++i){
    const a=2*Math.PI*i/n;
    const x=Math.sin(a),z=Math.cos(a);
    const thick=chief?.041:.022;
    const length=Math.hypot(r*.86,height);
    const g=cyl(thick,thick*1.35,length,0,0,0,5);
    g.rotateX(Math.atan2(-r*.86,height)).rotateY(a).translate(x*r*.565,eave+height*.48,z*r*.565);
    if(chief||i%2===0)parts.push({geometry:g,tile:T.Timber});
    if(i>1 && i<n-1) {
      parts.push({geometry:cyl(thick*1.3,thick*1.85,eave+.14,r*x*.87,(eave+.14)*.5,r*z*.87,5),tile:T.Timber});
    }
  }
  const cnt = chief?28:15;
  for(let i=0;i<cnt;i++){
    const a=(i+.3)*2*Math.PI/cnt;
    if(Math.cos(a)>.92)continue;
    const q=(chief?.24:.134)*(1+.22*Math.sin(1.7*i));
    const g=sphere(q,0,0,0,5);g.scale(1.24,.78,1.).rotateY(i).translate(r*.90*Math.sin(a),q*.52,r*.90*Math.cos(a));
    parts.push({geometry:g,tile:T.Stone});
  }
  const beam=chief?.053:.026;
  for(const f of [.04,.64,.92]) parts.push({geometry:torus(r*(1-.86*f)+.008,beam,0,eave+height*f,0,4,segs(detail,26,18)),tile:T.Timber});
  parts.push({geometry:cyl(r*.109,r*.19,.16,0,eave+height+.046,0,12),tile:T.Char});
  return parts;
}
function lodgeHall(detail: Age1Detail, w: number, d: number, wallH: number, roofH: number): Age1Part[] {
  const s=segs(detail,32,24),r=Math.min(w,d)*.551, h=wallH*.86, top=roofH*1.15;
  const parts:Age1Part[]=[
    {geometry:cyl(r*.805,r*.85,h+.06,0,h*.5,0,s),tile:T.Hide},
    {geometry:cyl(r*.86,r*.89,.35,0,.175,0,s),tile:T.Stone},
    {geometry:cyl(r*.143,r,top,0,h+.5*top,0,s),tile:T.Thatch},
    {geometry:cyl(r,r*1.01,.115,0,h,0,s),tile:T.Thatch},
    {geometry:cyl(r*.86,r*.86,.145,0,h-.19,0,s),tile:T.Banner,team:true},
    ...timberFrame(detail,r,h,top,true),
    {geometry:box(1.16,1.40,.25,0,.7,r*.847),tile:T.Char},
    {geometry:box(1.54,.18,.52,0,1.46,r*.875),tile:T.Timber},
    {geometry:box(1.56,.055,.83,0,.08,r*1.01),tile:T.Stone},
  ];
  for (const dir of [-1,1]){
    parts.push({geometry:cyl(.092,.13,1.72,.65*dir,.84,r*.97,7),tile:T.Timber});
    parts.push({geometry:cyl(.068,.086,1.57,.475*dir,1.92,r*.925,7,0,dir*.735),tile:T.Timber});
    parts.push({geometry:box(.23,.82,.057,.69*dir,.95,r*1.032),tile:T.Banner,team:true});
    for(const y of [.53,.6,1.29,1.38])parts.push({geometry:torus(.12,.023,.65*dir,y,r*.97,4,8),tile:T.Rope});
    parts.push({geometry:cyl(.054,.06,1.21,.17*dir,h+top+.15,0,6,0,.46*dir),tile:T.Timber});
  }
  return parts;
}

function palisadeSegment(detail: Age1Detail, length: number, depth: number): Age1Part[] {
  const count = detail === "close" ? Math.max(6, Math.round(length * 7)) : Math.max(5, Math.round(length * 5));
  const parts: Age1Part[] = [pad(length * 0.96, depth * 0.9)];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = (t - 0.5) * length * 0.86;
    const h = 1.05 + ((i * 17) % 5) * 0.04;
    parts.push({
      geometry: cyl(0.055, 0.07, h, x, h * 0.5, 0, segs(detail, 6, 5)),
      tile: T.Timber,
    });
    if (detail === "close") {
      parts.push({ geometry: cone(0.06, 0.12, x, h + 0.04, 0, 5), tile: T.Logs });
    }
  }
  parts.push({ geometry: box(length * 0.9, 0.06, 0.06, 0, 0.72, 0.02), tile: T.Rope });
  parts.push({ geometry: box(length * 0.22, 0.18, 0.04, 0, 0.82, depth * 0.18), tile: T.Banner, team: true });
  return parts;
}

function buildComplete(
  id: string, footprintW: number, footprintH: number, detail: Age1Detail,
  region: ArchitectureSetId, stage?: "frame" | "roof",
): Age1Part[] {
  const yard=workshop(id,detail);
  if (yard) return regionalMaterials(yard,region);
  const w = footprintW * 0.92;
  const d = footprintH * 0.92;
  switch (id) {
    case "dwelling":
      return roundhouse(detail, false, region, stage);
    case "home_base":
      return roundhouse(detail, true, region, stage);
    case "supply_outpost":
      return [
        pad(w, d),
        ...roundHut(detail, Math.min(w, d) * 0.34, 0.62, 0.62, T.Daub),
        { geometry: box(0.42, 0.28, 0.32, w * 0.28, 0.22, -d * 0.22), tile: T.Timber },
        { geometry: box(0.28, 0.22, 0.24, w * 0.22, 0.42, -d * 0.18), tile: T.Hide },
        ...banner(w * 0.32, d * 0.28, 1.15, detail),
      ];
    case "granary_silo": {
      const s = segs(detail, 12, 8);
      return [
        pad(w, d),
        { geometry: cyl(0.08, 0.09, 0.42, -0.38, 0.22, -0.32, 5), tile: T.Timber },
        { geometry: cyl(0.08, 0.09, 0.42, 0.38, 0.22, -0.32, 5), tile: T.Timber },
        { geometry: cyl(0.08, 0.09, 0.42, -0.38, 0.22, 0.32, 5), tile: T.Timber },
        { geometry: cyl(0.08, 0.09, 0.42, 0.38, 0.22, 0.32, 5), tile: T.Timber },
        { geometry: cyl(w * 0.32, w * 0.36, 0.95, 0, 0.9, 0, s), tile: T.Daub },
        { geometry: cone(w * 0.4, 0.55, 0, 1.6, 0, s), tile: T.Thatch },
        teamBand(w * 0.34, 1.28, detail, 0.05),
        { geometry: box(0.28, 0.38, 0.06, 0, 0.7, w * 0.34), tile: T.Timber },
      ];
    }
    case "timber_yard":
      return [
        pad(w, d),
        { geometry: box(w * 0.7, 0.55, d * 0.42, -w * 0.08, 0.36, -d * 0.18), tile: T.Timber },
        { geometry: cone(w * 0.42, 0.42, -w * 0.08, 0.82, -d * 0.18, segs(detail, 8, 6)), tile: T.Thatch },
        ...logPile(w * 0.18, d * 0.22, detail),
        ...hideRack(-w * 0.22, d * 0.22, detail),
        teamBand(0.42, 0.62, detail, 0.04),
      ];
    case "farm_plot": {
      const parts: Age1Part[] = [
        pad(w, d, T.Grain),
        { geometry: box(w * 0.92, 0.06, 0.06, 0, 0.1, d * 0.46), tile: T.Timber },
        { geometry: box(w * 0.92, 0.06, 0.06, 0, 0.1, -d * 0.46), tile: T.Timber },
        { geometry: box(0.06, 0.06, d * 0.92, w * 0.46, 0.1, 0), tile: T.Timber },
        { geometry: box(0.06, 0.06, d * 0.92, -w * 0.46, 0.1, 0), tile: T.Timber },
      ];
      const rows = detail === "close" ? 5 : 4;
      for (let i = 0; i < rows; i++) {
        const z = (i / (rows - 1) - 0.5) * d * 0.7;
        parts.push({ geometry: box(w * 0.78, 0.16, 0.1, 0, 0.16, z), tile: T.Grain });
        parts.push({ geometry: box(w * 0.7, 0.08, 0.06, 0, 0.26, z), tile: T.Grain });
      }
      parts.push({ geometry: sphere(0.12, w * 0.28, 0.22, d * 0.22, 6), tile: T.Berry });
      parts.push({ geometry: sphere(0.1, -w * 0.22, 0.2, -d * 0.18, 6), tile: T.Berry });
      parts.push({ geometry: cyl(0.03, 0.035, 0.7, -w * 0.38, 0.38, d * 0.38, 5), tile: T.Timber });
      parts.push({ geometry: box(0.16, 0.22, 0.03, -w * 0.28, 0.58, d * 0.38), tile: T.Banner, team: true });
      return parts;
    }
    case "sanctuary":
      return [
        pad(w, d, T.Stone),
        ...roundHut(detail, Math.min(w, d) * 0.34, 0.85, 0.95, T.Daub),
        { geometry: cyl(0.08, 0.1, 1.5, -w * 0.36, 0.75, d * 0.28, 6), tile: T.Timber },
        { geometry: cyl(0.08, 0.1, 1.5, w * 0.36, 0.75, d * 0.28, 6), tile: T.Timber },
        { geometry: sphere(0.12, -w * 0.36, 1.55, d * 0.28, 6), tile: T.Fire, color: 0xffcc66 },
        { geometry: sphere(0.12, w * 0.36, 1.55, d * 0.28, 6), tile: T.Fire, color: 0xffcc66 },
        ...firePit(detail, 0.85),
        ...banner(0, -d * 0.38, 1.55, detail),
      ];
    case "war_camp":
      return [
        pad(w, d),
        ...lodgeHall(detail, w * 0.92, d * 0.92, 1.05, 0.95),
        { geometry: box(0.08, 0.9, 0.08, -w * 0.38, 0.5, d * 0.28), tile: T.Timber },
        { geometry: box(0.08, 0.9, 0.08, w * 0.38, 0.5, d * 0.28), tile: T.Timber },
        { geometry: box(w * 0.7, 0.06, 0.06, 0, 0.92, d * 0.28), tile: T.Rope },
        { geometry: cone(0.18, 0.55, -w * 0.22, 0.4, -d * 0.28, 6), tile: T.Hide, team: true },
        { geometry: cone(0.16, 0.48, w * 0.24, 0.36, -d * 0.22, 6), tile: T.Hide },
        ...banner(w * 0.4, -d * 0.32, 1.45, detail),
      ];
    case "sling_grounds":
      return [
        pad(w, d),
        { geometry: box(w * 0.7, 0.7, d * 0.42, 0, 0.42, -d * 0.18), tile: T.Hide },
        { geometry: cone(w * 0.42, 0.55, 0, 1.02, -d * 0.18, segs(detail, 8, 6)), tile: T.Thatch },
        { geometry: cyl(0.05, 0.05, 1.15, -w * 0.32, 0.6, d * 0.28, 5), tile: T.Timber },
        { geometry: cyl(0.05, 0.05, 1.15, w * 0.32, 0.6, d * 0.28, 5), tile: T.Timber },
        { geometry: box(w * 0.7, 0.05, 0.05, 0, 1.12, d * 0.28), tile: T.Timber },
        { geometry: cyl(0.22, 0.22, 0.04, 0, 0.85, d * 0.28, segs(detail, 10, 7), Math.PI / 2), tile: T.StretchedHide, team: true },
        ...banner(-w * 0.38, -d * 0.32, 1.3, detail),
      ];
    case "cartwright_pit":
      return [
        pad(w, d, T.Dirt),
        { geometry: box(w * 0.72, 0.18, d * 0.55, 0, 0.12, 0.05), tile: T.Char },
        { geometry: box(w * 0.55, 0.62, d * 0.4, -w * 0.08, 0.4, -d * 0.18), tile: T.Timber },
        { geometry: cone(w * 0.36, 0.42, -w * 0.08, 0.9, -d * 0.18, segs(detail, 8, 6)), tile: T.Thatch },
        { geometry: cyl(0.16, 0.16, 0.08, 0.28, 0.28, 0.22, segs(detail, 8, 6), Math.PI / 2), tile: T.Logs },
        { geometry: cyl(0.16, 0.16, 0.08, -0.22, 0.28, 0.22, segs(detail, 8, 6), Math.PI / 2), tile: T.Logs },
        { geometry: box(0.7, 0.12, 0.28, 0.04, 0.32, 0.22), tile: T.Timber },
        { geometry: box(0.22, 0.18, 0.18, w * 0.28, 0.22, -d * 0.22), tile: T.Stone },
        { geometry: cyl(0.05, 0.05, 0.7, w * 0.32, 0.4, d * 0.22, 5), tile: T.Timber },
        { geometry: box(0.18, 0.28, 0.03, w * 0.32, 0.78, d * 0.22), tile: T.Banner, team: true },
      ];
    case "stone_wall":
      return palisadeSegment(detail, Math.max(w, 0.92), Math.max(d, 0.7));
    case "wall_gate": {
      const parts = palisadeSegment(detail, w, Math.max(d, 0.7));
      parts.push({ geometry: box(w * 0.42, 0.95, 0.08, 0, 0.55, 0), tile: T.Timber });
      parts.push({ geometry: box(w * 0.28, 0.32, 0.05, 0, 1.12, 0.04), tile: T.Banner, team: true });
      parts.push({ geometry: cyl(0.08, 0.09, 1.35, -w * 0.28, 0.68, 0, 6), tile: T.Logs });
      parts.push({ geometry: cyl(0.08, 0.09, 1.35, w * 0.28, 0.68, 0, 6), tile: T.Logs });
      return parts;
    }
    case "watchtower": {
      const s = segs(detail, 8, 6);
      return [
        pad(w, d, T.Stone),
        { geometry: cyl(0.08, 0.1, 2.1, -w * 0.28, 1.05, -d * 0.28, 5), tile: T.Timber },
        { geometry: cyl(0.08, 0.1, 2.1, w * 0.28, 1.05, -d * 0.28, 5), tile: T.Timber },
        { geometry: cyl(0.08, 0.1, 2.1, -w * 0.28, 1.05, d * 0.28, 5), tile: T.Timber },
        { geometry: cyl(0.08, 0.1, 2.1, w * 0.28, 1.05, d * 0.28, 5), tile: T.Timber },
        { geometry: box(w * 0.78, 0.1, d * 0.78, 0, 2.05, 0), tile: T.Timber },
        { geometry: box(w * 0.7, 0.42, 0.08, 0, 2.28, d * 0.34), tile: T.Hide },
        { geometry: box(w * 0.7, 0.42, 0.08, 0, 2.28, -d * 0.34), tile: T.Hide },
        { geometry: box(0.08, 0.42, d * 0.7, w * 0.34, 2.28, 0), tile: T.Timber },
        { geometry: box(0.08, 0.42, d * 0.7, -w * 0.34, 2.28, 0), tile: T.Timber },
        { geometry: cone(Math.max(w, d) * 0.48, 0.55, 0, 2.55, 0, s), tile: T.Thatch },
        { geometry: box(0.22, 0.32, 0.03, 0, 2.42, d * 0.4), tile: T.Banner, team: true },
      ];
    }
    default:
      return [pad(w, d), ...roundHut(detail, Math.min(w, d) * 0.38, 0.7, 0.7)];
  }
}

function buildDamaged(id: string, footprintW: number, footprintH: number, detail: Age1Detail, region: ArchitectureSetId): Age1Part[] {
  const parts=buildComplete(id,footprintW,footprintH,detail,region);
  return damagedFrame(parts,footprintW,footprintH,detail,id==="home_base" || id==="dwelling");
}

function buildFoundation(footprintW: number, footprintH: number, detail: Age1Detail): Age1Part[] {
  const w = footprintW * 0.94;
  const d = footprintH * 0.94;
  const parts: Age1Part[] = [
    pad(w, d, T.Dirt),
    { geometry: box(w * 0.96, 0.1, 0.1, 0, 0.1, d * 0.46), tile: T.Stone },
    { geometry: box(w * 0.96, 0.1, 0.1, 0, 0.1, -d * 0.46), tile: T.Stone },
    { geometry: box(0.1, 0.1, d * 0.96, w * 0.46, 0.1, 0), tile: T.Stone },
    { geometry: box(0.1, 0.1, d * 0.96, -w * 0.46, 0.1, 0), tile: T.Stone },
  ];
  const corners: Array<[number, number]> = [
    [-w * 0.42, -d * 0.42],
    [w * 0.42, -d * 0.42],
    [-w * 0.42, d * 0.42],
    [w * 0.42, d * 0.42],
  ];
  for (const [x, z] of corners) {
    parts.push({ geometry: cyl(0.05, 0.06, 0.55, x, 0.3, z, segs(detail, 5, 4)), tile: T.Timber });
  }
  return parts;
}

function buildScaffold(footprintW: number, footprintH: number, detail: Age1Detail): Age1Part[] {
  const w = footprintW * 0.94;
  const d = footprintH * 0.94;
  const parts = buildFoundation(footprintW, footprintH, detail);
  const posts: Array<[number, number]> = [
    [-w * 0.38, -d * 0.38],
    [w * 0.38, -d * 0.38],
    [-w * 0.38, d * 0.38],
    [w * 0.38, d * 0.38],
  ];
  for (const [x, z] of posts) {
    parts.push({ geometry: cyl(0.045, 0.05, 1.35, x, 0.7, z, segs(detail, 5, 4)), tile: T.Timber });
  }
  parts.push({ geometry: box(w * 0.82, 0.06, 0.06, 0, 1.15, d * 0.38), tile: T.Timber });
  parts.push({ geometry: box(w * 0.82, 0.06, 0.06, 0, 1.15, -d * 0.38), tile: T.Timber });
  parts.push({ geometry: box(0.06, 0.06, d * 0.82, w * 0.38, 1.15, 0), tile: T.Timber });
  parts.push({ geometry: box(0.06, 0.06, d * 0.82, -w * 0.38, 1.15, 0), tile: T.Timber });
  parts.push({ geometry: box(w * 0.5, 0.55, 0.08, 0, 0.4, d * 0.2), tile: T.Hide });
  parts.push({ geometry: box(w * 0.28, 0.16, 0.04, 0, 1.22, d * 0.4), tile: T.Banner, team: true });
  if (detail === "close") {
    parts.push({ geometry: box(0.08, 1.2, 0.08, 0, 0.7, 0, 0, 0, 0.7), tile: T.Rope });
  }
  return parts;
}

function impostorSize(id: string, footprintW: number, footprintH: number): { w: number; h: number; tile: T } {
  if (id === "home_base") return { w: footprintW * 0.95, h: 3.1, tile: T.Thatch };
  if (id === "watchtower") return { w: footprintW * 0.8, h: 3.0, tile: T.Timber };
  if (id === "stone_wall" || id === "wall_gate" || id === "palisade_wall") {
    return { w: Math.max(footprintW, footprintH, 1) * 0.95, h: 1.3, tile: T.Timber };
  }
  if (id === "farm_plot") return { w: Math.max(footprintW, footprintH) * 0.95, h: 0.45, tile: T.Grain };
  return { w: Math.max(footprintW, footprintH, 1.2) * 0.9, h: 1.8, tile: T.Thatch };
}

/** Preserve every old stake, crest and hearth anchor. Add the fittings only
 * after the original village parts so their vertex order stays stable. */
function dawnCraft(parts:Age1Part[],id:string,period:number,detail:Age1Detail,region:ArchitectureSetId):Age1Part[] {
  if((id!=="home_base"&&id!=="dwelling")||(period!==2&&period!==3))return parts;
  const clad=parts.map(part=>{
    if(part.team)return part;
    // Keep the clan's carved bone, coloured clay and shell crest intact.
    if(part.tile===T.Daub && part.color!==undefined &&
       (part.color===0xfff0cc || part.color===0xffac49 || part.color===0x90d4cc || part.color===0xffedc4))return part;
    if(part.tile===T.Planks||part.tile===T.Wattle||part.tile===T.Hide||part.tile===T.Daub){
      return {...part,tile:T.Daub,color:period===2?0xf8dfb5:0xd19b79};
    }
    if(part.tile===T.Thatch){
      const color=part.color??0xffffff;
      const tint=period===2?[1.10,1.08,.88]:[.91,.82,.71];
      return {...part,color:(Math.min(255,Math.round((color>>16)*tint[0]!))<<16)|
        (Math.min(255,Math.round(((color>>8)&255)*tint[1]!))<<8)|Math.min(255,Math.round((color&255)*tint[2]!))};
    }
    return part;
  });
  return clad.concat(dawnTrim(detail,id==="home_base",region,period));
}

export function buildAge1BuildingKit(
  buildingId: string,
  footprintW: number,
  footprintH: number,
  state: Age1VisualState = "complete",
  region: ArchitectureSetId = "Hearth-Timber",
  wallStandard = true,
  dawnAge=1,
): MeshKit {
  const size = impostorSize(buildingId, footprintW, footprintH);
  if (buildingId==="palisade_wall" && state!=="foundation" && state!=="scaffold") {
    return structureKit(detail => regionalMaterials(
      stockade(detail==="close",true,state,wallStandard),region,
    ),size.w, size.h, size.tile);
  }
  if(isAge1BuildingId(buildingId) && state!=="complete" && state!=="damaged"){
    return structureKit(detail=>{
      const yard=buildersYard(footprintW,footprintH,buildingId,state,detail);
      if(state==="foundation" || state==="scaffold")return yard;
      const frame=unfinished(buildComplete(buildingId,footprintW,footprintH,detail,region,state),buildingId,state);
      return [...frame,...yard];
    }, size.w, state==="foundation"?.7:size.h, T.Timber);
  }
  if (state === "foundation") {
    return kitFromBuilders((detail) => buildFoundation(footprintW, footprintH, detail), size.w, 0.7, T.Dirt);
  }
  if (state === "scaffold") {
    return kitFromBuilders((detail) => buildScaffold(footprintW, footprintH, detail), size.w, 1.5, T.Timber);
  }
  const kit=isAge1BuildingId(buildingId) ? structureKit : kitFromBuilders;
  if (state === "damaged") {
    if((dawnAge===2 || dawnAge===3) && (buildingId==="home_base" || buildingId==="dwelling")){
      return kit(detail=>damagedFrame(dawnCraft(buildComplete(buildingId,footprintW,footprintH,detail,region),
        buildingId,dawnAge,detail,region),footprintW,footprintH,detail,true),size.w,size.h,T.Char);
    }
    return kit((detail) => buildDamaged(buildingId, footprintW, footprintH, detail, region), size.w, size.h, T.Char);
  }
  return kit(
    (detail) => dawnCraft(buildComplete(buildingId, footprintW, footprintH, detail, region),buildingId,dawnAge,detail,region),
    size.w, size.h, size.tile,
  );
}

export function age1ConstructionKey(state: "foundation" | "scaffold", footprintW: number, footprintH: number): string {
  return `age1:${state}:${footprintW}x${footprintH}`;
}

export function age1DamagedKey(buildingId: string): string {
  return `${buildingId}::damaged`;
}

/** Local smoke-anchor height for the Home Base lodge fire pit. VFX may read this. */
export const HOME_BASE_SMOKE_ANCHOR = { x: 0, y: 2.85, z: 0.35 } as const;
