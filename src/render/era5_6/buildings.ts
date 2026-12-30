/**
 * Era V–VI building InstancedMesh kits, including Luminous-Cyber skins for
 * structures that persist from earlier ages (Hydroponic Dome, Laser Turret,
 * Energy Barrier, Nano-Repair Hub) as documented in buildings.json / GDD.
 */

import { CYBER_PALETTE as P } from "./palette";
import {
  box,
  cone,
  cyl,
  kitFromBuilders,
  mergeParts,
  octa,
  segs,
  sphere,
  torus,
  wedge,
  type DetailLevel,
  type MeshPart,
} from "./geometry";
import type { ArchetypeKit, Era56BuildingVisual } from "./types";

function pad(w: number, d: number): MeshPart {
  return { geometry: box(w, 0.1, d, 0, 0.05, 0), color: P.ground };
}

function teamDoor(w: number, wallH: number, d: number): MeshPart {
  return { geometry: box(w * 0.22, wallH * 0.42, 0.08, 0, wallH * 0.32, d * 0.48), color: P.trim, team: true };
}

function cyberHall(detail: DetailLevel, w: number, d: number, wallH: number, roof: "flat" | "spire" | "dome"): MeshPart[] {
  const s = segs(detail, 8, 5);
  const parts: MeshPart[] = [
    pad(w, d),
    { geometry: box(w * 0.92, wallH, d * 0.92, 0, wallH * 0.5 + 0.08, 0), color: P.hull },
    { geometry: box(w * 0.96, 0.08, d * 0.96, 0, wallH + 0.12, 0), color: P.roof },
    teamDoor(w, wallH, d),
    { geometry: box(w * 0.7, 0.05, 0.05, 0, wallH * 0.72, d * 0.47), color: P.accent },
  ];
  if (roof === "spire") {
    parts.push({ geometry: cone(Math.min(w, d) * 0.18, wallH * 0.7, 0, wallH + 0.5, 0, s), color: P.trim });
    parts.push({ geometry: octa(0.12, 0, wallH + 0.9, 0), color: P.energy });
  } else if (roof === "dome") {
    parts.push({ geometry: sphere(Math.min(w, d) * 0.32, 0, wallH + 0.28, 0, s), color: P.glass });
  } else {
    parts.push({ geometry: box(w * 0.4, 0.12, d * 0.4, 0, wallH + 0.22, 0), color: P.ceramic, team: true });
  }
  if (detail === "close") {
    parts.push({ geometry: box(0.08, wallH * 0.7, 0.08, w * 0.38, wallH * 0.5, d * 0.38), color: P.armor });
    parts.push({ geometry: box(0.08, wallH * 0.7, 0.08, -w * 0.38, wallH * 0.5, d * 0.38), color: P.armor });
    parts.push({ geometry: cyl(0.06, 0.06, 0.35, w * 0.3, wallH + 0.32, -d * 0.28, s), color: P.accent });
  }
  return parts;
}

function hydroponicDome(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 10, 6);
  return [
    pad(w, d),
    { geometry: cyl(w * 0.42, w * 0.46, 0.18, 0, 0.16, 0, s), color: P.armor },
    { geometry: sphere(Math.min(w, d) * 0.42, 0, 0.42, 0, s), color: P.glass, team: true },
    { geometry: torus(Math.min(w, d) * 0.4, 0.04, 0, 0.28, 0, 5, segs(detail, 12, 8)), color: P.accent },
    ...(detail === "close"
      ? ([{ geometry: cyl(0.08, 0.08, 0.4, w * 0.28, 0.3, d * 0.28, 5), color: P.trim }] satisfies MeshPart[])
      : []),
  ];
}

function laserTurret(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 8, 5);
  return [
    pad(w, d),
    { geometry: cyl(w * 0.28, w * 0.34, 1.5, 0, 0.85, 0, s), color: P.hull },
    { geometry: box(w * 0.55, 0.22, d * 0.55, 0, 1.7, 0), color: P.ceramic, team: true },
    { geometry: cyl(0.07, 0.09, 0.85, 0, 1.78, 0.35, s, Math.PI / 2), color: P.energy },
    { geometry: cone(0.1, 0.22, 0, 1.78, 0.82, s, Math.PI / 2), color: P.accent },
    ...(detail === "close"
      ? ([{ geometry: torus(w * 0.32, 0.03, 0, 1.55, 0, 5, 10), color: P.trim }] satisfies MeshPart[])
      : []),
  ];
}

function energyBarrier(detail: DetailLevel, w: number, d: number): MeshPart[] {
  return [
    pad(w, d),
    { geometry: box(w * 0.18, 1.15, d * 0.18, -w * 0.38, 0.62, 0), color: P.armor },
    { geometry: box(w * 0.18, 1.15, d * 0.18, w * 0.38, 0.62, 0), color: P.armor },
    { geometry: box(w * 0.92, 0.85, 0.08, 0, 0.62, 0), color: P.energy, team: true },
    ...(detail === "close"
      ? ([{ geometry: box(w * 0.92, 0.06, 0.1, 0, 1.08, 0), color: P.trim }] satisfies MeshPart[])
      : []),
  ];
}

function nanoClinic(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 8, 5);
  return [
    ...cyberHall(detail, w, d, 1.15, "dome"),
    { geometry: octa(0.16, w * 0.28, 1.45, 0), color: P.accent },
    { geometry: octa(0.16, -w * 0.28, 1.45, 0), color: P.accent },
    { geometry: cyl(0.1, 0.12, 0.2, 0, 1.55, 0, s), color: P.energy },
  ];
}

function cyberFoundry(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 8, 5);
  const parts = cyberHall(detail, w, d, 1.7, "flat");
  parts.push({ geometry: box(w * 0.28, 0.9, d * 0.28, -w * 0.22, 1.35, 0), color: P.armorDeep });
  parts.push({ geometry: box(w * 0.28, 0.9, d * 0.28, w * 0.22, 1.35, 0), color: P.armorDeep });
  parts.push({ geometry: cyl(0.16, 0.18, 0.7, 0, 2.15, 0, s), color: P.trim });
  parts.push({ geometry: torus(0.42, 0.05, 0, 1.95, 0, 5, segs(detail, 12, 8)), color: P.energy });
  if (detail === "close") {
    parts.push({ geometry: box(w * 0.5, 0.08, 0.12, 0, 1.85, d * 0.3), color: P.accent, team: true });
  }
  return parts;
}

function shieldAnchor(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 10, 6);
  return [
    pad(w, d),
    { geometry: cyl(w * 0.32, w * 0.38, 0.35, 0, 0.25, 0, s), color: P.armor },
    { geometry: cyl(w * 0.18, w * 0.22, 1.4, 0, 1.05, 0, s), color: P.hull, team: true },
    { geometry: sphere(w * 0.28, 0, 1.9, 0, s), color: P.glass },
    { geometry: torus(w * 0.42, 0.05, 0, 1.15, 0, 6, segs(detail, 14, 8)), color: P.energy },
    { geometry: torus(w * 0.34, 0.04, 0, 1.55, 0, 6, segs(detail, 12, 8)), color: P.plasma },
    ...(detail === "close"
      ? ([
          { geometry: box(0.1, 0.7, 0.1, w * 0.32, 0.5, d * 0.32), color: P.trim },
          { geometry: box(0.1, 0.7, 0.1, -w * 0.32, 0.5, d * 0.32), color: P.trim },
          { geometry: box(0.1, 0.7, 0.1, w * 0.32, 0.5, -d * 0.32), color: P.trim },
          { geometry: box(0.1, 0.7, 0.1, -w * 0.32, 0.5, -d * 0.32), color: P.trim },
        ] satisfies MeshPart[])
      : []),
  ];
}

function orbitalTether(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 8, 5);
  return [
    pad(w, d),
    { geometry: box(w * 0.7, 0.4, d * 0.7, 0, 0.28, 0), color: P.armor },
    { geometry: cyl(0.22, 0.28, 3.4, 0, 2.0, 0, s), color: P.hull, team: true },
    { geometry: torus(0.7, 0.06, 0, 1.2, 0, 6, segs(detail, 12, 8)), color: P.trim },
    { geometry: torus(0.55, 0.05, 0, 2.2, 0, 6, segs(detail, 12, 8)), color: P.accent },
    { geometry: cone(0.28, 0.7, 0, 3.9, 0, s), color: P.energy },
    ...(detail === "close"
      ? ([
          { geometry: box(w * 0.9, 0.08, 0.12, 0, 0.55, 0), color: P.ceramic },
          { geometry: octa(0.14, 0.8, 0.7, 0.8), color: P.plasma },
        ] satisfies MeshPart[])
      : []),
  ];
}

function singularityCore(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 10, 6);
  const parts: MeshPart[] = [
    pad(w, d),
    { geometry: cyl(w * 0.42, w * 0.48, 0.28, 0, 0.2, 0, s), color: P.armorDeep },
    { geometry: box(w * 0.7, 0.55, d * 0.7, 0, 0.55, 0), color: P.hull },
    { geometry: torus(w * 0.32, 0.07, 0, 1.15, 0, 6, segs(detail, 14, 8)), color: P.trim, team: true },
    { geometry: torus(w * 0.24, 0.06, 0, 1.45, 0, 6, segs(detail, 12, 8)), color: P.plasma },
    { geometry: octa(w * 0.16, 0, 1.7, 0), color: P.singularity },
    { geometry: sphere(w * 0.1, 0, 1.7, 0, s), color: P.energy },
  ];
  const pylons: Array<[number, number]> = [
    [w * 0.38, d * 0.38],
    [-w * 0.38, d * 0.38],
    [w * 0.38, -d * 0.38],
    [-w * 0.38, -d * 0.38],
  ];
  for (const [x, z] of pylons) {
    parts.push({ geometry: wedge(0.28, 1.6, 0.28, x, 0.9, z), color: P.ceramic });
    parts.push({ geometry: octa(0.12, x, 1.8, z), color: P.accent, team: true });
  }
  if (detail === "close") {
    parts.push({ geometry: torus(w * 0.4, 0.04, 0, 0.85, 0, 5, 16), color: P.energy });
    parts.push({ geometry: box(w * 0.5, 0.06, 0.08, 0, 0.88, d * 0.36), color: P.trim });
  }
  return parts;
}

function fusionPlant(detail: DetailLevel, w: number, d: number): MeshPart[] {
  const s = segs(detail, 8, 5);
  return [
    ...cyberHall(detail, w, d, 1.2, "flat"),
    { geometry: cyl(w * 0.18, w * 0.2, 1.1, 0, 1.7, 0, s), color: P.armorDeep },
    { geometry: torus(w * 0.22, 0.05, 0, 1.85, 0, 5, segs(detail, 10, 6)), color: P.energy },
    { geometry: sphere(0.16, 0, 2.3, 0, s), color: P.plasma },
  ];
}

function partsForBuilding(visual: Era56BuildingVisual, detail: DetailLevel): MeshPart[] {
  const w = visual.footprintW * 0.92;
  const d = visual.footprintH * 0.92;
  const id = visual.id;
  if (id === "wonder_singularity_core") return singularityCore(detail, w, d);
  if (id === "wonder_orbital_elevator") return orbitalTether(detail, w, d);
  if (id === "shield_anchor") return shieldAnchor(detail, w, d);
  if (id === "cyber_foundry") return cyberFoundry(detail, w, d);
  if (id === "farm_plot") return hydroponicDome(detail, w, d);
  if (id === "watchtower" || id === "flak_battery") return laserTurret(detail, w, d);
  if (id === "stone_wall") return energyBarrier(detail, w, d);
  if (id === "wall_gate") {
    return [
      ...energyBarrier(detail, w, d),
      { geometry: box(w * 0.28, 0.7, d * 0.5, 0, 0.5, 0), color: P.carbon },
    ];
  }
  if (id === "field_clinic") return nanoClinic(detail, w, d);
  if (id === "power_plant") return fusionPlant(detail, w, d);
  if (id === "home_base") return cyberHall(detail, w, d, 1.9, "spire");
  if (id === "citadel_fort" || id === "strategic_silo") return cyberHall(detail, w, d, 1.8, "flat");
  if (id === "radar_array") {
    const s = segs(detail, 8, 5);
    return [
      ...cyberHall(detail, w, d, 1.0, "flat"),
      { geometry: cyl(0.06, 0.06, 1.1, 0, 1.6, 0, s), color: P.trim },
      { geometry: box(w * 0.7, 0.06, 0.18, 0, 2.1, 0), color: P.accent, team: true },
    ];
  }
  if (visual.category === "wonder") return cyberHall(detail, w, d, 2.1, "spire");
  if (visual.category === "defense") return laserTurret(detail, w, d);
  if (visual.category === "economic") return cyberHall(detail, w, d, 1.15, "dome");
  return cyberHall(detail, w, d, 1.35, "flat");
}

export function buildEra56BuildingKit(visual: Era56BuildingVisual): ArchetypeKit {
  const w = Math.max(visual.footprintW, 1.2);
  const h = visual.category === "wonder" ? visual.footprintH + 2.4 : visual.footprintH + 1.4;
  return kitFromBuilders(
    (detail) => mergeParts(partsForBuilding(visual, detail)),
    w,
    h,
    P.hull,
  );
}
