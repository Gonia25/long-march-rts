/**
 * Original Era II building meshes for all six regional architecture sets.
 * Footprints come from buildings.json via the render catalog / DataRegistry.
 */

import { architecturePalette, type ArchitecturePalette, type MeshKit } from "../meshes";
import type { ArchitectureSetId } from "../types";
import {
  box,
  cone,
  cyl,
  kitFromBuilders,
  mergeParts,
  segs,
  sphere,
  type MeshDetail,
  type MeshPart,
} from "./geometry";

function roofParts(
  set: ArchitectureSetId,
  w: number,
  d: number,
  y: number,
  palette: ArchitecturePalette,
  detail: MeshDetail,
): MeshPart[] {
  if (set === "Steppe-Nomad") {
    return [{ geometry: cone(Math.max(w, d) * 0.62, 0.75, 0, y + 0.38, 0, segs(detail, 7, 5)), color: palette.roof }];
  }
  if (set === "Ashlar-Imperial") {
    return [
      { geometry: box(w * 1.08, 0.16, d * 1.08, 0, y + 0.1, 0), color: palette.roof },
      { geometry: box(w * 0.32, 0.28, d * 0.32, 0, y + 0.32, 0), color: palette.trim },
    ];
  }
  if (set === "Maritime-Brass") {
    return [
      { geometry: box(w * 1.05, 0.12, d * 1.05, 0, y + 0.08, 0), color: palette.roof },
      { geometry: cyl(0.07, 0.07, 0.65, w * 0.28, y + 0.42, d * 0.28, 6), color: palette.trim },
    ];
  }
  if (set === "Obsidian-Industrial") {
    return [
      { geometry: box(w * 1.02, 0.2, d * 1.02, 0, y + 0.12, 0), color: palette.roof },
      { geometry: box(0.16, 0.5, 0.16, w * 0.28, y + 0.42, 0), color: palette.accent },
    ];
  }
  if (set === "Luminous-Cyber") {
    return [
      { geometry: box(w * 1.04, 0.1, d * 1.04, 0, y + 0.08, 0), color: palette.roof },
      { geometry: box(w * 0.48, 0.07, 0.07, 0, y + 0.18, d * 0.38), color: palette.accent },
    ];
  }
  return [
    { geometry: cone(Math.max(w, d) * 0.7, 0.8, 0, y + 0.4, 0, 4), color: palette.roof },
    { geometry: box(w * 0.18, 0.32, 0.07, 0, y * 0.42, d * 0.48), color: palette.trim, team: true },
  ];
}

function hall(
  footprintW: number,
  footprintH: number,
  architecture: ArchitectureSetId,
  wallH: number,
  detail: MeshDetail,
): { parts: MeshPart[]; palette: ArchitecturePalette; w: number; d: number } {
  const palette = architecturePalette(architecture);
  const w = footprintW * 0.92;
  const d = footprintH * 0.92;
  const parts: MeshPart[] = [
    { geometry: box(w, 0.12, d, 0, 0.06, 0), color: palette.ground },
    { geometry: box(w * 0.92, wallH, d * 0.92, 0, wallH * 0.5 + 0.1, 0), color: palette.wall },
    { geometry: box(w * 0.26, wallH * 0.42, 0.08, 0, wallH * 0.34, d * 0.46), color: palette.trim, team: true },
  ];
  parts.push(...roofParts(architecture, w, d, wallH + 0.1, palette, detail));
  return { parts, palette, w, d };
}

function buildGuild(footprintW: number, footprintH: number, architecture: ArchitectureSetId, detail: MeshDetail) {
  const { parts, palette, w, d } = hall(footprintW, footprintH, architecture, 1.35, detail);
  parts.push({ geometry: box(w * 0.7, 0.08, 0.08, 0, 1.55, d * 0.42), color: palette.trim });
  parts.push({ geometry: box(0.18, 0.42, 0.04, -w * 0.22, 1.28, d * 0.48), color: 0xc4a05a, team: true });
  parts.push({ geometry: box(0.18, 0.42, 0.04, w * 0.22, 1.28, d * 0.48), color: 0x8a3030, team: true });
  if (detail === "close") {
    parts.push({ geometry: box(0.55, 0.35, 0.06, 0, 0.7, d * 0.48), color: 0x3a2a1c });
    parts.push({ geometry: cyl(0.08, 0.08, 0.9, -w * 0.38, 0.7, -d * 0.3, 6), color: palette.trim });
    parts.push({ geometry: sphere(0.1, -w * 0.38, 1.2, -d * 0.3, 6), color: 0xc4a05a });
  }
  return { closeOrCombat: mergeParts(parts), palette, w, wallH: 1.35 };
}

function buildAcademy(footprintW: number, footprintH: number, architecture: ArchitectureSetId, detail: MeshDetail) {
  const { parts, palette, w, d } = hall(footprintW, footprintH, architecture, 1.45, detail);
  const cols = detail === "close" ? 4 : 2;
  for (let i = 0; i < cols; i++) {
    const x = -w * 0.32 + (i * w * 0.64) / Math.max(1, cols - 1);
    parts.push({ geometry: cyl(0.07, 0.08, 1.15, x, 0.7, d * 0.42, 6), color: palette.trim });
  }
  parts.push({ geometry: cyl(w * 0.22, w * 0.24, 0.18, 0, 1.7, 0, segs(detail, 8, 6)), color: palette.accent });
  parts.push({ geometry: box(0.22, 0.55, 0.05, -w * 0.28, 1.15, d * 0.48), color: palette.trim, team: true });
  parts.push({ geometry: box(0.22, 0.55, 0.05, w * 0.28, 1.15, d * 0.48), color: palette.trim, team: true });
  parts.push({ geometry: box(w * 0.55, 0.18, 0.08, 0, 1.35, d * 0.47), color: palette.accent, team: true });
  if (detail === "close") {
    parts.push({ geometry: box(0.28, 0.08, 0.2, w * 0.2, 0.55, d * 0.2), color: 0xd8c8a4 });
    parts.push({ geometry: sphere(0.12, 0, 1.88, 0, 6), color: palette.trim });
  }
  return { closeOrCombat: mergeParts(parts), palette, w, wallH: 1.45 };
}

function buildCrucible(footprintW: number, footprintH: number, architecture: ArchitectureSetId, detail: MeshDetail) {
  const { parts, palette, w, d } = hall(footprintW, footprintH, architecture, 1.3, detail);
  parts.push({ geometry: cyl(0.22, 0.26, 0.28, 0.15, 0.32, 0.1, 7), color: 0x3a2a1c });
  parts.push({ geometry: cyl(0.16, 0.16, 0.12, 0.15, 0.5, 0.1, 7), color: 0xc45a22 });
  parts.push({ geometry: box(0.18, 1.15, 0.18, -w * 0.28, 1.15, -d * 0.2), color: palette.accent });
  parts.push({ geometry: box(w * 0.5, 0.22, 0.08, 0, 1.15, d * 0.47), color: palette.trim, team: true });
  parts.push({ geometry: box(0.2, 0.5, 0.05, w * 0.28, 0.95, d * 0.48), color: 0x8a3030, team: true });
  if (detail === "close") {
    parts.push({ geometry: box(0.4, 0.12, 0.22, -0.2, 0.28, 0.25), color: 0x8e949e });
    parts.push({ geometry: cone(0.12, 0.28, 0.15, 0.7, 0.1, 5), color: 0xe07030 });
    parts.push({ geometry: sphere(0.08, -w * 0.28, 1.78, -d * 0.2, 5), color: 0x6a6a70 });
  }
  return { closeOrCombat: mergeParts(parts), palette, w, wallH: 1.3 };
}

function buildClinic(footprintW: number, footprintH: number, architecture: ArchitectureSetId, detail: MeshDetail) {
  const { parts, palette, w, d } = hall(footprintW, footprintH, architecture, 1.2, detail);
  parts.push({ geometry: box(0.42, 0.08, 0.42, w * 0.22, 0.22, d * 0.18), color: 0x3f6b3a });
  parts.push({ geometry: box(0.12, 0.28, 0.04, 0, 0.85, d * 0.48), color: 0xe8e0d0 });
  parts.push({ geometry: box(0.28, 0.08, 0.04, 0, 0.85, d * 0.48), color: 0xe8e0d0 });
  if (detail === "close") {
    parts.push({ geometry: cyl(0.08, 0.1, 0.22, -w * 0.25, 0.28, d * 0.2, 6), color: 0x8a5a32 });
    parts.push({ geometry: sphere(0.1, -w * 0.25, 0.44, d * 0.2, 5), color: 0x4a7a3a });
    parts.push({ geometry: box(0.5, 0.06, 0.18, 0.1, 0.55, -d * 0.15), color: palette.trim, team: true });
  }
  return { closeOrCombat: mergeParts(parts), palette, w, wallH: 1.2 };
}

function buildBastion(footprintW: number, footprintH: number, architecture: ArchitectureSetId, detail: MeshDetail) {
  const palette = architecturePalette(architecture);
  const w = footprintW * 0.92;
  const d = footprintH * 0.92;
  const wallH = 1.7;
  const parts: MeshPart[] = [
    { geometry: box(w, 0.14, d, 0, 0.07, 0), color: palette.ground },
    { geometry: box(w * 0.88, wallH, d * 0.88, 0, wallH * 0.5 + 0.12, 0), color: palette.wall },
    { geometry: box(w * 0.5, 1.15, d * 0.5, 0, 1.85, 0), color: palette.wall },
    { geometry: box(w * 0.28, 0.5, 0.08, 0, 0.7, d * 0.46), color: palette.trim, team: true },
  ];
  const tower = (x: number, z: number): void => {
    parts.push({ geometry: cyl(0.32, 0.36, 2.15, x, 1.15, z, segs(detail, 8, 6)), color: palette.wall });
    parts.push({ geometry: cyl(0.38, 0.38, 0.12, x, 2.28, z, segs(detail, 8, 6)), color: palette.trim });
    parts.push({ geometry: box(0.08, 0.42, 0.22, x, 2.05, z), color: 0x8a3030, team: true });
    if (detail === "close") {
      parts.push({ geometry: cone(0.34, 0.4, x, 2.52, z, 6), color: palette.roof });
    }
  };
  tower(-w * 0.38, -d * 0.38);
  tower(w * 0.38, -d * 0.38);
  tower(-w * 0.38, d * 0.38);
  tower(w * 0.38, d * 0.38);
  if (detail === "close") {
    parts.push({ geometry: box(w * 0.9, 0.12, 0.12, 0, 1.85, d * 0.42), color: palette.trim });
    parts.push({ geometry: box(0.12, 0.7, 0.08, 0, 2.55, 0), color: 0x8a3030, team: true });
  }
  return { closeOrCombat: mergeParts(parts), palette, w, wallH: 2.4 };
}

function buildAqueduct(footprintW: number, footprintH: number, architecture: ArchitectureSetId, detail: MeshDetail) {
  const palette = architecturePalette(architecture);
  const w = footprintW * 0.92;
  const d = footprintH * 0.92;
  const parts: MeshPart[] = [
    { geometry: box(w, 0.12, d, 0, 0.06, 0), color: palette.ground },
    { geometry: box(w * 0.95, 0.18, 0.42, 0, 1.55, 0), color: palette.trim },
    { geometry: box(w * 0.9, 0.08, 0.28, 0, 1.66, 0), color: 0x2b7de9 },
  ];
  const arches = detail === "close" ? 4 : 3;
  for (let i = 0; i < arches; i++) {
    const x = -w * 0.36 + (i * w * 0.72) / Math.max(1, arches - 1);
    parts.push({ geometry: box(0.18, 1.4, 0.28, x, 0.78, 0), color: palette.wall });
    if (detail === "close") {
      parts.push({ geometry: cyl(0.22, 0.22, 0.28, x + w * 0.12, 1.28, 0, 8), color: palette.wall });
    }
  }
  parts.push({ geometry: box(0.55, 0.85, 0.45, 0, 0.55, d * 0.28), color: palette.accent, team: true });
  parts.push({ geometry: box(w * 0.7, 0.16, 0.1, 0, 1.42, 0.22), color: palette.trim, team: true });
  parts.push({ geometry: box(w * 0.7, 0.16, 0.1, 0, 1.42, -0.22), color: palette.trim, team: true });
  return { closeOrCombat: mergeParts(parts), palette, w, wallH: 1.8 };
}

function fallbackHall(footprintW: number, footprintH: number, architecture: ArchitectureSetId, detail: MeshDetail) {
  const { parts, palette, w } = hall(footprintW, footprintH, architecture, 1.25, detail);
  return { closeOrCombat: mergeParts(parts), palette, w, wallH: 1.25 };
}

function buildFor(
  buildingId: string,
  footprintW: number,
  footprintH: number,
  architecture: ArchitectureSetId,
  detail: MeshDetail,
) {
  switch (buildingId) {
    case "mercenary_guild":
      return buildGuild(footprintW, footprintH, architecture, detail);
    case "research_hall":
      return buildAcademy(footprintW, footprintH, architecture, detail);
    case "war_crucible":
      return buildCrucible(footprintW, footprintH, architecture, detail);
    case "field_clinic":
      return buildClinic(footprintW, footprintH, architecture, detail);
    case "citadel_fort":
      return buildBastion(footprintW, footprintH, architecture, detail);
    case "wonder_grand_aqueduct":
      return buildAqueduct(footprintW, footprintH, architecture, detail);
    default:
      return fallbackHall(footprintW, footprintH, architecture, detail);
  }
}

export function buildEra2BuildingMesh(
  buildingId: string,
  footprintW: number,
  footprintH: number,
  architecture: ArchitectureSetId,
): MeshKit {
  const close = buildFor(buildingId, footprintW, footprintH, architecture, "close");
  const combat = buildFor(buildingId, footprintW, footprintH, architecture, "combat");
  return kitFromBuilders(
    close.closeOrCombat,
    combat.closeOrCombat,
    Math.max(close.w, 1.4),
    close.wallH + 1.0,
    close.palette.wall,
  );
}

export const ERA2_BUILDING_MESH_IDS: readonly string[] = [
  "mercenary_guild",
  "research_hall",
  "war_crucible",
  "field_clinic",
  "citadel_fort",
  "wonder_grand_aqueduct",
];
