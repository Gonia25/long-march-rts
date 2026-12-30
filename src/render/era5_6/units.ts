/**
 * Era V–VI unit and mercenary InstancedMesh kits.
 * Silhouettes are original angular sci-fi; scale comes from data `pop`.
 */

import { CYBER_PALETTE as P } from "./palette";
import {
  box,
  cone,
  cyl,
  kitFromBuilders,
  lift,
  mergeParts,
  octa,
  scaleMesh,
  segs,
  sphere,
  torus,
  visualScaleFromPop,
  wedge,
  type DetailLevel,
  type MeshPart,
} from "./geometry";
import type { ArchetypeKit, Era56UnitVisual } from "./types";

function exoFrame(detail: DetailLevel, bulk: number, weapon: "rifle" | "breach" | "lance" | "aa" | "sniper"): MeshPart[] {
  const s = segs(detail, 7, 5);
  const parts: MeshPart[] = [
    { geometry: box(0.42 * bulk, 0.18 * bulk, 0.28 * bulk, 0, 0.12 * bulk, 0), color: P.carbon },
    { geometry: box(0.18 * bulk, 0.42 * bulk, 0.16 * bulk, -0.14 * bulk, 0.38 * bulk, 0), color: P.armor },
    { geometry: box(0.18 * bulk, 0.42 * bulk, 0.16 * bulk, 0.14 * bulk, 0.38 * bulk, 0), color: P.armor },
    { geometry: box(0.5 * bulk, 0.46 * bulk, 0.32 * bulk, 0, 0.72 * bulk, 0), color: P.hull, team: true },
    { geometry: box(0.36 * bulk, 0.22 * bulk, 0.28 * bulk, 0, 1.04 * bulk, 0.02), color: P.ceramic },
    { geometry: box(0.22 * bulk, 0.12 * bulk, 0.08 * bulk, 0, 1.06 * bulk, 0.16 * bulk), color: P.energy },
    { geometry: box(0.12 * bulk, 0.34 * bulk, 0.12 * bulk, -0.32 * bulk, 0.78 * bulk, 0), color: P.armorDeep },
    { geometry: box(0.12 * bulk, 0.34 * bulk, 0.12 * bulk, 0.32 * bulk, 0.78 * bulk, 0), color: P.armorDeep },
    { geometry: cyl(0.05 * bulk, 0.05 * bulk, 0.28 * bulk, -0.18 * bulk, 0.92 * bulk, -0.16 * bulk, s), color: P.trim },
    { geometry: cyl(0.05 * bulk, 0.05 * bulk, 0.28 * bulk, 0.18 * bulk, 0.92 * bulk, -0.16 * bulk, s), color: P.trim },
  ];
  if (weapon === "rifle") {
    parts.push({ geometry: box(0.08 * bulk, 0.08 * bulk, 0.72 * bulk, 0.28 * bulk, 0.78 * bulk, 0.28 * bulk), color: P.carbon });
    parts.push({ geometry: box(0.05 * bulk, 0.05 * bulk, 0.18 * bulk, 0.28 * bulk, 0.78 * bulk, 0.68 * bulk), color: P.energy });
  } else if (weapon === "breach") {
    parts.push({ geometry: box(0.16 * bulk, 0.16 * bulk, 0.42 * bulk, 0.3 * bulk, 0.74 * bulk, 0.22 * bulk), color: P.armor });
    parts.push({ geometry: wedge(0.18 * bulk, 0.14 * bulk, 0.22 * bulk, 0.3 * bulk, 0.74 * bulk, 0.5 * bulk), color: P.warning });
  } else if (weapon === "lance") {
    parts.push({ geometry: cyl(0.035 * bulk, 0.045 * bulk, 1.15 * bulk, 0.3 * bulk, 0.7 * bulk, 0.2 * bulk, s, Math.PI / 2), color: P.trim });
    parts.push({ geometry: cone(0.07 * bulk, 0.22 * bulk, 0.3 * bulk, 0.7 * bulk, 0.82 * bulk, s, Math.PI / 2), color: P.energy });
  } else if (weapon === "aa") {
    parts.push({ geometry: box(0.1 * bulk, 0.1 * bulk, 0.55 * bulk, 0.22 * bulk, 0.95 * bulk, 0.1), color: P.carbon });
    parts.push({ geometry: box(0.1 * bulk, 0.1 * bulk, 0.55 * bulk, -0.22 * bulk, 0.95 * bulk, 0.1), color: P.carbon });
    parts.push({ geometry: cyl(0.04 * bulk, 0.04 * bulk, 0.2 * bulk, 0.22 * bulk, 1.08 * bulk, 0.32 * bulk, s), color: P.accent });
  } else {
    parts.push({ geometry: cyl(0.03 * bulk, 0.03 * bulk, 1.05 * bulk, 0.26 * bulk, 0.82 * bulk, 0.18 * bulk, s, Math.PI / 2), color: P.armorDeep });
    parts.push({ geometry: box(0.08 * bulk, 0.08 * bulk, 0.12 * bulk, 0.26 * bulk, 0.9 * bulk, 0.02), color: P.plasma });
  }
  if (detail === "close") {
    parts.push({ geometry: box(0.08 * bulk, 0.28 * bulk, 0.22 * bulk, 0, 0.78 * bulk, -0.22 * bulk), color: P.accent });
    parts.push({ geometry: box(0.46 * bulk, 0.04 * bulk, 0.04 * bulk, 0, 0.88 * bulk, 0.16 * bulk), color: P.trim });
  }
  return parts;
}

function constructMesh(detail: DetailLevel, bulk: number): MeshPart[] {
  const s = segs(detail, 6, 4);
  return [
    { geometry: cyl(0.22 * bulk, 0.28 * bulk, 0.16 * bulk, 0, 0.1 * bulk, 0, s), color: P.carbon },
    { geometry: box(0.38 * bulk, 0.7 * bulk, 0.28 * bulk, 0, 0.52 * bulk, 0), color: P.hull, team: true },
    { geometry: wedge(0.34 * bulk, 0.22 * bulk, 0.3 * bulk, 0, 0.96 * bulk, 0.04), color: P.ceramic },
    { geometry: box(0.1 * bulk, 0.1 * bulk, 0.18 * bulk, 0, 0.98 * bulk, 0.16 * bulk), color: P.energy },
    { geometry: box(0.1 * bulk, 0.48 * bulk, 0.1 * bulk, -0.28 * bulk, 0.55 * bulk, 0), color: P.armor },
    { geometry: box(0.1 * bulk, 0.48 * bulk, 0.1 * bulk, 0.28 * bulk, 0.55 * bulk, 0), color: P.armor },
    { geometry: box(0.08 * bulk, 0.08 * bulk, 0.62 * bulk, 0.3 * bulk, 0.62 * bulk, 0.22 * bulk), color: P.carbon },
    { geometry: octa(0.08 * bulk, 0.3 * bulk, 0.62 * bulk, 0.56 * bulk), color: P.plasma },
    ...(detail === "close"
      ? ([
          { geometry: box(0.32 * bulk, 0.04 * bulk, 0.04 * bulk, 0, 0.7 * bulk, 0.15 * bulk), color: P.trim },
          { geometry: cyl(0.04 * bulk, 0.04 * bulk, 0.22 * bulk, 0, 1.12 * bulk, -0.08, s), color: P.accent },
        ] satisfies MeshPart[])
      : []),
  ];
}

function walkerMesh(detail: DetailLevel, bulk: number, variant: "assault" | "siege" | "aa" | "titan" | "colossus"): MeshPart[] {
  const s = segs(detail, 6, 4);
  const hip = 0.72 * bulk;
  const parts: MeshPart[] = [
    { geometry: box(0.22 * bulk, 0.7 * bulk, 0.22 * bulk, -0.32 * bulk, 0.38 * bulk, 0.08), color: P.armor },
    { geometry: box(0.22 * bulk, 0.7 * bulk, 0.22 * bulk, 0.32 * bulk, 0.38 * bulk, 0.08), color: P.armor },
    { geometry: box(0.28 * bulk, 0.16 * bulk, 0.42 * bulk, -0.32 * bulk, 0.08 * bulk, 0.12), color: P.carbon },
    { geometry: box(0.28 * bulk, 0.16 * bulk, 0.42 * bulk, 0.32 * bulk, 0.08 * bulk, 0.12), color: P.carbon },
    { geometry: box(0.86 * bulk, 0.28 * bulk, 0.62 * bulk, 0, hip, 0), color: P.hullDark },
    { geometry: box(0.7 * bulk, 0.48 * bulk, 0.5 * bulk, 0, hip + 0.38 * bulk, 0), color: P.hull, team: true },
    { geometry: wedge(0.42 * bulk, 0.22 * bulk, 0.36 * bulk, 0, hip + 0.7 * bulk, 0.08), color: P.ceramic },
    { geometry: box(0.16 * bulk, 0.1 * bulk, 0.08 * bulk, 0, hip + 0.7 * bulk, 0.24 * bulk), color: P.energy },
  ];
  if (variant === "assault") {
    parts.push({ geometry: box(0.18 * bulk, 0.18 * bulk, 0.7 * bulk, 0.48 * bulk, hip + 0.32 * bulk, 0.2), color: P.carbon });
    parts.push({ geometry: box(0.18 * bulk, 0.18 * bulk, 0.7 * bulk, -0.48 * bulk, hip + 0.32 * bulk, 0.2), color: P.carbon });
    parts.push({ geometry: cyl(0.06 * bulk, 0.06 * bulk, 0.22 * bulk, 0.48 * bulk, hip + 0.32 * bulk, 0.58, s, Math.PI / 2), color: P.energy });
  } else if (variant === "siege") {
    parts.push({ geometry: cyl(0.1 * bulk, 0.12 * bulk, 1.05 * bulk, 0, hip + 0.42 * bulk, 0.45, s, Math.PI / 2), color: P.armorDeep });
    parts.push({ geometry: box(0.28 * bulk, 0.22 * bulk, 0.28 * bulk, 0, hip + 0.42 * bulk, 0.95), color: P.warning });
  } else if (variant === "aa") {
    parts.push({ geometry: box(0.12 * bulk, 0.55 * bulk, 0.12 * bulk, 0.42 * bulk, hip + 0.55 * bulk, 0), color: P.trim });
    parts.push({ geometry: box(0.12 * bulk, 0.55 * bulk, 0.12 * bulk, -0.42 * bulk, hip + 0.55 * bulk, 0), color: P.trim });
    parts.push({ geometry: cone(0.1 * bulk, 0.28 * bulk, 0.42 * bulk, hip + 0.92 * bulk, 0, s), color: P.energy });
    parts.push({ geometry: cone(0.1 * bulk, 0.28 * bulk, -0.42 * bulk, hip + 0.92 * bulk, 0, s), color: P.energy });
  } else if (variant === "titan") {
    parts.push({ geometry: box(0.22 * bulk, 0.22 * bulk, 0.55 * bulk, 0.52 * bulk, hip + 0.28 * bulk, 0.18), color: P.carbon });
    parts.push({ geometry: box(0.22 * bulk, 0.22 * bulk, 0.55 * bulk, -0.52 * bulk, hip + 0.28 * bulk, 0.18), color: P.carbon });
    if (detail === "close") {
      parts.push({ geometry: octa(0.1 * bulk, 0.55 * bulk, hip + 0.7 * bulk, -0.2), color: P.accent });
      parts.push({ geometry: octa(0.1 * bulk, -0.55 * bulk, hip + 0.7 * bulk, -0.2), color: P.accent });
      parts.push({ geometry: octa(0.08 * bulk, 0.2 * bulk, hip + 0.95 * bulk, -0.28), color: P.energy });
      parts.push({ geometry: octa(0.08 * bulk, -0.2 * bulk, hip + 0.95 * bulk, -0.28), color: P.energy });
    }
  } else {
    parts.push({ geometry: cyl(0.12 * bulk, 0.14 * bulk, 1.2 * bulk, 0.5 * bulk, hip + 0.4 * bulk, 0.35, s, Math.PI / 2), color: P.singularity });
    parts.push({ geometry: cyl(0.12 * bulk, 0.14 * bulk, 1.2 * bulk, -0.5 * bulk, hip + 0.4 * bulk, 0.35, s, Math.PI / 2), color: P.singularity });
    parts.push({ geometry: octa(0.16 * bulk, 0, hip + 0.95 * bulk, 0), color: P.plasma });
  }
  if (detail === "close") {
    parts.push({ geometry: box(0.08 * bulk, 0.32 * bulk, 0.4 * bulk, 0, hip + 0.2 * bulk, -0.32 * bulk), color: P.accent });
    parts.push({ geometry: torus(0.22 * bulk, 0.03 * bulk, 0, hip + 0.55 * bulk, 0, 5, 8), color: P.trim });
  }
  return parts;
}

function swarmCluster(detail: DetailLevel, bulk: number, medic: boolean): MeshPart[] {
  const s = segs(detail, 6, 4);
  const core: MeshPart[] = [
    { geometry: octa(0.22 * bulk, 0, 0.55 * bulk, 0), color: medic ? P.accent : P.hull, team: true },
    { geometry: cyl(0.08 * bulk, 0.1 * bulk, 0.12 * bulk, 0, 0.55 * bulk, 0, s), color: P.energy },
  ];
  const drones: MeshPart[] = [
    { geometry: octa(0.1 * bulk, 0.32 * bulk, 0.62 * bulk, 0.12), color: P.ceramic },
    { geometry: octa(0.1 * bulk, -0.32 * bulk, 0.62 * bulk, 0.12), color: P.ceramic },
    { geometry: octa(0.09 * bulk, 0.18 * bulk, 0.42 * bulk, -0.28), color: P.armor },
    { geometry: octa(0.09 * bulk, -0.18 * bulk, 0.42 * bulk, -0.28), color: P.armor },
  ];
  if (detail === "close") {
    drones.push({ geometry: octa(0.07 * bulk, 0, 0.82 * bulk, 0.22), color: P.trim });
    drones.push({ geometry: octa(0.07 * bulk, 0.28 * bulk, 0.38 * bulk, 0.28), color: P.energy });
  }
  return [...core, ...drones];
}

function hoverHull(
  detail: DetailLevel,
  length: number,
  width: number,
  variant: "skimmer" | "grav" | "dreadnought" | "pd" | "carrier",
): MeshPart[] {
  const s = segs(detail, 8, 5);
  const y = 0.42;
  const parts: MeshPart[] = [
    { geometry: wedge(width, 0.22, length, 0, y, 0), color: P.hullDark },
    { geometry: box(width * 0.72, 0.18, length * 0.55, 0, y + 0.16, -length * 0.05), color: P.hull, team: true },
    { geometry: box(width * 0.28, 0.16, length * 0.22, 0, y + 0.3, length * 0.12), color: P.ceramic },
    { geometry: cyl(width * 0.16, width * 0.18, 0.08, -width * 0.38, 0.18, length * 0.18, s), color: P.accent },
    { geometry: cyl(width * 0.16, width * 0.18, 0.08, width * 0.38, 0.18, length * 0.18, s), color: P.accent },
    { geometry: cyl(width * 0.16, width * 0.18, 0.08, -width * 0.38, 0.18, -length * 0.22, s), color: P.accent },
    { geometry: cyl(width * 0.16, width * 0.18, 0.08, width * 0.38, 0.18, -length * 0.22, s), color: P.accent },
  ];
  if (variant === "skimmer" || variant === "grav") {
    parts.push({ geometry: box(0.08, 0.08, length * 0.42, width * 0.28, y + 0.22, 0.1), color: P.carbon });
    parts.push({ geometry: box(0.06, 0.06, 0.16, width * 0.28, y + 0.22, length * 0.28), color: P.energy });
    if (variant === "grav") {
      parts.push({ geometry: torus(width * 0.42, 0.035, 0, y + 0.08, 0, 5, segs(detail, 10, 6)), color: P.trim });
    }
  } else if (variant === "dreadnought") {
    parts.push({ geometry: cyl(0.1, 0.12, length * 0.55, 0.22, y + 0.28, 0.2, s, Math.PI / 2), color: P.armorDeep });
    parts.push({ geometry: cyl(0.1, 0.12, length * 0.55, -0.22, y + 0.28, 0.2, s, Math.PI / 2), color: P.armorDeep });
    parts.push({ geometry: box(width * 0.5, 0.22, 0.28, 0, y + 0.42, -length * 0.18), color: P.singularity });
    if (detail === "close") {
      parts.push({ geometry: box(width * 0.9, 0.04, 0.06, 0, y + 0.26, 0), color: P.trim });
    }
  } else if (variant === "pd") {
    parts.push({ geometry: cyl(0.06, 0.06, 0.42, 0.18, y + 0.42, 0, s), color: P.trim });
    parts.push({ geometry: cyl(0.06, 0.06, 0.42, -0.18, y + 0.42, 0, s), color: P.trim });
    parts.push({ geometry: cone(0.08, 0.18, 0.18, y + 0.7, 0, s), color: P.energy });
    parts.push({ geometry: cone(0.08, 0.18, -0.18, y + 0.7, 0, s), color: P.energy });
  } else {
    parts.push({ geometry: box(width * 0.8, 0.12, length * 0.7, 0, y + 0.28, 0), color: P.armor });
    parts.push({ geometry: box(width * 0.2, 0.28, 0.22, 0, y + 0.46, -length * 0.2), color: P.roof, team: true });
  }
  return parts;
}

function aircraftMesh(
  detail: DetailLevel,
  span: number,
  variant: "fighter" | "bomber" | "gunship" | "orbital" | "drone" | "sat",
): MeshPart[] {
  const s = segs(detail, 6, 4);
  const y = 1.15;
  const parts: MeshPart[] = [
    { geometry: wedge(span * 0.28, 0.16, span * 0.85, 0, y, 0), color: P.hull, team: true },
    { geometry: box(span * 0.95, 0.05, span * 0.22, 0, y, -span * 0.05), color: P.armor },
    { geometry: wedge(span * 0.18, 0.1, span * 0.22, 0, y + 0.1, span * 0.28), color: P.ceramic },
    { geometry: box(0.06, 0.06, 0.12, 0, y + 0.08, span * 0.38), color: P.energy },
  ];
  if (variant === "fighter") {
    parts.push({ geometry: box(span * 0.12, 0.18, span * 0.18, 0, y + 0.12, -span * 0.28), color: P.roof });
    parts.push({ geometry: cyl(0.05, 0.06, 0.22, 0.12, y, -span * 0.38, s, Math.PI / 2), color: P.accent });
    parts.push({ geometry: cyl(0.05, 0.06, 0.22, -0.12, y, -span * 0.38, s, Math.PI / 2), color: P.accent });
  } else if (variant === "bomber") {
    parts.push({ geometry: box(span * 0.22, 0.14, span * 0.4, 0, y - 0.12, 0), color: P.carbon });
    parts.push({ geometry: box(span * 0.7, 0.04, span * 0.16, 0, y, 0.05), color: P.trim });
  } else if (variant === "gunship" || variant === "orbital") {
    parts.push({ geometry: box(0.12, 0.12, span * 0.35, span * 0.22, y - 0.08, 0.05), color: P.carbon });
    parts.push({ geometry: box(0.12, 0.12, span * 0.35, -span * 0.22, y - 0.08, 0.05), color: P.carbon });
    parts.push({ geometry: cyl(0.08, 0.1, 0.18, 0, y - 0.16, 0, s), color: P.accent });
    if (variant === "orbital") {
      parts.push({ geometry: torus(span * 0.22, 0.03, 0, y + 0.02, -span * 0.1, 5, segs(detail, 10, 6)), color: P.plasma });
    }
  } else if (variant === "drone") {
    parts.push({ geometry: octa(0.12, span * 0.28, y, 0.1), color: P.energy });
    parts.push({ geometry: octa(0.12, -span * 0.28, y, 0.1), color: P.energy });
    parts.push({ geometry: cyl(0.04, 0.04, 0.28, 0, y + 0.18, 0, s), color: P.trim });
  } else {
    parts.push({ geometry: box(span * 0.55, 0.04, 0.18, 0, y + 0.12, 0), color: P.trim });
    parts.push({ geometry: cyl(0.05, 0.05, 0.35, 0, y + 0.28, 0, s), color: P.energy });
    parts.push({ geometry: box(0.22, 0.04, 0.22, 0, y + 0.46, 0), color: P.plasma });
  }
  if (detail === "close") {
    parts.push({ geometry: box(span * 0.08, 0.03, span * 0.5, span * 0.32, y + 0.02, 0), color: P.trim });
    parts.push({ geometry: box(span * 0.08, 0.03, span * 0.5, -span * 0.32, y + 0.02, 0), color: P.trim });
  }
  return parts;
}

function tankMesh(detail: DetailLevel, bulk: number, rail: boolean): MeshPart[] {
  const s = segs(detail, 8, 5);
  const parts: MeshPart[] = [
    { geometry: box(1.15 * bulk, 0.22 * bulk, 1.55 * bulk, 0, 0.22 * bulk, 0), color: P.carbon },
    { geometry: box(1.05 * bulk, 0.28 * bulk, 1.35 * bulk, 0, 0.46 * bulk, 0), color: P.hullDark },
    { geometry: box(0.72 * bulk, 0.28 * bulk, 0.7 * bulk, 0, 0.72 * bulk, -0.08), color: P.hull, team: true },
    { geometry: cyl(0.08 * bulk, 0.1 * bulk, 1.15 * bulk, 0, 0.74 * bulk, 0.45 * bulk, s, Math.PI / 2), color: rail ? P.trim : P.armorDeep },
    { geometry: box(0.16 * bulk, 0.12 * bulk, 0.16 * bulk, 0, 0.74 * bulk, 1.05 * bulk), color: P.energy },
    { geometry: cyl(0.16 * bulk, 0.16 * bulk, 0.12 * bulk, 0.52 * bulk, 0.18 * bulk, 0.45 * bulk, s, 0, Math.PI / 2), color: P.armor },
    { geometry: cyl(0.16 * bulk, 0.16 * bulk, 0.12 * bulk, -0.52 * bulk, 0.18 * bulk, 0.45 * bulk, s, 0, Math.PI / 2), color: P.armor },
    { geometry: cyl(0.16 * bulk, 0.16 * bulk, 0.12 * bulk, 0.52 * bulk, 0.18 * bulk, -0.45 * bulk, s, 0, Math.PI / 2), color: P.armor },
    { geometry: cyl(0.16 * bulk, 0.16 * bulk, 0.12 * bulk, -0.52 * bulk, 0.18 * bulk, -0.45 * bulk, s, 0, Math.PI / 2), color: P.armor },
  ];
  if (detail === "close") {
    parts.push({ geometry: box(0.9 * bulk, 0.04 * bulk, 0.08 * bulk, 0, 0.62 * bulk, 0.4 * bulk), color: P.accent });
    parts.push({ geometry: box(0.2 * bulk, 0.16 * bulk, 0.2 * bulk, 0.28 * bulk, 0.9 * bulk, -0.2), color: P.ceramic });
  }
  return parts;
}

function artilleryMesh(detail: DetailLevel, bulk: number, relativistic: boolean): MeshPart[] {
  const s = segs(detail, 7, 5);
  return [
    { geometry: box(0.95 * bulk, 0.18 * bulk, 1.25 * bulk, 0, 0.16 * bulk, 0), color: P.carbon },
    { geometry: box(0.7 * bulk, 0.28 * bulk, 0.7 * bulk, 0, 0.38 * bulk, -0.15), color: P.hull, team: true },
    { geometry: cyl(0.09 * bulk, 0.12 * bulk, 1.35 * bulk, 0, 0.62 * bulk, 0.35, s, Math.PI / 2.4), color: relativistic ? P.singularity : P.plasma },
    { geometry: box(0.22 * bulk, 0.22 * bulk, 0.22 * bulk, 0, 0.55 * bulk, -0.05), color: P.armor },
    { geometry: cyl(0.14 * bulk, 0.14 * bulk, 0.1 * bulk, 0.38 * bulk, 0.14 * bulk, 0.35, s, 0, Math.PI / 2), color: P.armorDeep },
    { geometry: cyl(0.14 * bulk, 0.14 * bulk, 0.1 * bulk, -0.38 * bulk, 0.14 * bulk, 0.35, s, 0, Math.PI / 2), color: P.armorDeep },
    ...(detail === "close"
      ? ([{ geometry: torus(0.16 * bulk, 0.03 * bulk, 0, 0.7 * bulk, 0.7, 5, 8), color: P.energy }] satisfies MeshPart[])
      : []),
  ];
}

function navalMesh(detail: DetailLevel, length: number, variant: "eco" | "transport" | "light" | "capital" | "sub" | "carrier"): MeshPart[] {
  const s = segs(detail, 7, 5);
  const y = variant === "sub" ? 0.12 : 0.18;
  const parts: MeshPart[] = [
    { geometry: wedge(length * 0.32, 0.22, length, 0, y, 0), color: P.hullDark },
    { geometry: box(length * 0.24, 0.12, length * 0.62, 0, y + 0.16, -length * 0.04), color: P.hull, team: true },
  ];
  if (variant === "eco") {
    parts.push({ geometry: box(length * 0.16, 0.18, length * 0.18, 0, y + 0.28, -length * 0.12), color: P.roof });
    parts.push({ geometry: cyl(0.08, 0.08, 0.22, 0.12, y + 0.22, length * 0.18, s), color: P.accent });
  } else if (variant === "transport") {
    parts.push({ geometry: box(length * 0.26, 0.16, length * 0.4, 0, y + 0.28, 0), color: P.armor });
    parts.push({ geometry: box(length * 0.12, 0.22, 0.16, 0, y + 0.42, -length * 0.18), color: P.ceramic, team: true });
  } else if (variant === "light") {
    parts.push({ geometry: box(length * 0.12, 0.22, 0.18, 0, y + 0.32, -0.1), color: P.ceramic });
    parts.push({ geometry: cyl(0.05, 0.06, length * 0.28, 0, y + 0.28, length * 0.22, s, Math.PI / 2), color: P.trim });
  } else if (variant === "capital") {
    parts.push({ geometry: box(length * 0.14, 0.28, 0.28, 0, y + 0.36, -length * 0.08), color: P.roof, team: true });
    parts.push({ geometry: cyl(0.07, 0.08, length * 0.32, 0.1, y + 0.3, length * 0.18, s, Math.PI / 2), color: P.armorDeep });
    parts.push({ geometry: cyl(0.07, 0.08, length * 0.32, -0.1, y + 0.3, length * 0.18, s, Math.PI / 2), color: P.armorDeep });
  } else if (variant === "sub") {
    parts.push({ geometry: cyl(length * 0.1, length * 0.1, length * 0.7, 0, y + 0.08, 0, s, Math.PI / 2), color: P.armor });
    parts.push({ geometry: box(0.12, 0.18, 0.22, 0, y + 0.24, -0.05), color: P.hull, team: true });
  } else {
    parts.push({ geometry: box(length * 0.28, 0.08, length * 0.72, 0, y + 0.24, 0), color: P.armor });
    parts.push({ geometry: box(length * 0.1, 0.26, 0.22, length * 0.08, y + 0.4, -length * 0.18), color: P.roof, team: true });
    if (detail === "close") {
      parts.push({ geometry: octa(0.08, 0.2, y + 0.32, 0.3), color: P.energy });
      parts.push({ geometry: octa(0.08, -0.2, y + 0.32, 0.3), color: P.energy });
    }
  }
  return parts;
}

function mysticMesh(detail: DetailLevel, bulk: number, harbinger: boolean): MeshPart[] {
  const s = segs(detail, 7, 5);
  return [
    { geometry: cyl(0.16 * bulk, 0.22 * bulk, 0.7 * bulk, 0, 0.4 * bulk, 0, s), color: P.hull, team: true },
    { geometry: sphere(0.16 * bulk, 0, 0.88 * bulk, 0, s), color: P.ceramic },
    { geometry: torus(0.28 * bulk, 0.03 * bulk, 0, 0.7 * bulk, 0, 5, segs(detail, 10, 6)), color: harbinger ? P.singularity : P.accent },
    { geometry: octa(0.1 * bulk, 0.28 * bulk, 0.95 * bulk, 0), color: P.energy },
    { geometry: cyl(0.03 * bulk, 0.03 * bulk, 1.05 * bulk, 0.22 * bulk, 0.7 * bulk, 0.04, s), color: P.trim },
    ...(detail === "close"
      ? ([{ geometry: octa(0.07 * bulk, -0.26 * bulk, 0.55 * bulk, 0.1), color: P.plasma }] satisfies MeshPart[])
      : []),
  ];
}

function stealthMesh(detail: DetailLevel, bulk: number, ranged: boolean): MeshPart[] {
  const s = segs(detail, 6, 4);
  const parts: MeshPart[] = [
    { geometry: box(0.28 * bulk, 0.7 * bulk, 0.2 * bulk, 0, 0.5 * bulk, 0), color: P.armorDeep },
    { geometry: box(0.34 * bulk, 0.22 * bulk, 0.22 * bulk, 0, 0.92 * bulk, 0.02), color: P.carbon, team: true },
    { geometry: box(0.16 * bulk, 0.08 * bulk, 0.06 * bulk, 0, 0.94 * bulk, 0.12 * bulk), color: P.plasma },
    { geometry: box(0.1 * bulk, 0.38 * bulk, 0.1 * bulk, -0.22 * bulk, 0.55 * bulk, 0), color: P.armor },
    { geometry: box(0.1 * bulk, 0.38 * bulk, 0.1 * bulk, 0.22 * bulk, 0.55 * bulk, 0), color: P.armor },
  ];
  if (ranged) {
    parts.push({ geometry: cyl(0.03 * bulk, 0.03 * bulk, 0.85 * bulk, 0.2 * bulk, 0.78 * bulk, 0.2, s, Math.PI / 2), color: P.trim });
  } else {
    parts.push({ geometry: wedge(0.08 * bulk, 0.06 * bulk, 0.28 * bulk, 0.24 * bulk, 0.62 * bulk, 0.16), color: P.energy });
  }
  if (detail === "close") {
    parts.push({ geometry: box(0.3 * bulk, 0.04 * bulk, 0.04 * bulk, 0, 0.7 * bulk, 0.11 * bulk), color: P.accent });
  }
  return parts;
}

function heroMesh(detail: DetailLevel, bulk: number, era: number): MeshPart[] {
  const parts = exoFrame(detail, bulk, era >= 6 ? "lance" : "rifle");
  parts.push({ geometry: box(0.12 * bulk, 0.55 * bulk, 0.04 * bulk, 0, 1.15 * bulk, -0.12 * bulk), color: P.trim, team: true });
  parts.push({ geometry: octa(0.1 * bulk, 0, 1.28 * bulk, 0), color: era >= 6 ? P.singularity : P.energy });
  if (detail === "close") {
    parts.push({ geometry: torus(0.32 * bulk, 0.025 * bulk, 0, 0.08 * bulk, 0, 5, 10), color: P.accent });
  }
  return parts;
}

function partsForUnit(visual: Era56UnitVisual, detail: DetailLevel): MeshPart[] {
  const bulk = visualScaleFromPop(visual.pop);
  const line = visual.upgradeLine;
  const id = visual.id;

  if (id === "combat_walker") return walkerMesh(detail, bulk, "assault");
  if (id === "siege_walker") return walkerMesh(detail, bulk, "siege");
  if (id === "laser_aa_walker") return walkerMesh(detail, bulk, "aa");
  if (id === "swarm_titan") return walkerMesh(detail, bulk, "titan");
  if (id === "singularity_colossus" || id === "stellar_siege_titan") return walkerMesh(detail, bulk, "colossus");
  if (id === "grav_skimmer") return hoverHull(detail, 1.7, 0.85, "grav");
  if (id === "fast_hover_skimmer") return hoverHull(detail, 1.45, 0.72, "skimmer");
  if (id === "orbital_pd_skimmer") return hoverHull(detail, 1.55, 0.8, "pd");
  if (id === "hover_dreadnought") return hoverHull(detail, 2.4, 1.25, "dreadnought");
  if (id === "hover_carrier") return hoverHull(detail, 2.2, 1.15, "carrier");
  if (id === "orbital_gunship") return aircraftMesh(detail, 1.7, "orbital");
  if (id === "stealth_gunship") return aircraftMesh(detail, 1.5, "gunship");
  if (id === "sensor_drone" || id === "nano_medic") return swarmCluster(detail, bulk, id === "nano_medic");
  if (id === "plasma_suppressor" || id === "bio_restorer") return swarmCluster(detail, bulk, id === "bio_restorer");
  if (id === "recon_satellite") return aircraftMesh(detail, 1.3, "sat");
  if (id === "synth_construct" || id === "singularity_avatar") return constructMesh(detail, bulk);
  if (id === "railgun_tank") return tankMesh(detail, bulk, true);
  if (id === "plasma_artillery") return artilleryMesh(detail, bulk, false);
  if (id === "relativistic_cannon") return artilleryMesh(detail, bulk, true);
  if (id.startsWith("hero_a")) return heroMesh(detail, bulk, visual.era);

  if (line === "heavy_mech_walker" || line === "siege_ram_assault" || line === "mobile_aa") {
    return walkerMesh(detail, bulk, "assault");
  }
  if (line === "ranged_cav_to_skimmer") return hoverHull(detail, 1.5, 0.75, "skimmer");
  if (line === "cavalry_to_ap_tank") return tankMesh(detail, bulk, true);
  if (line === "air_gunship") return aircraftMesh(detail, 1.55, "gunship");
  if (line === "air_fighter") return aircraftMesh(detail, 1.35, "fighter");
  if (line === "air_bomber") return aircraftMesh(detail, 1.6, "bomber");
  if (line === "scout_detector") return aircraftMesh(detail, 1.15, visual.armorClass === "air_unit" ? "drone" : "fighter");
  if (line === "ranged_artillery") return artilleryMesh(detail, bulk, false);
  if (line === "naval_eco") return navalMesh(detail, 1.6, "eco");
  if (line === "naval_transport") return navalMesh(detail, 2.0, "transport");
  if (line === "naval_light_warship") return navalMesh(detail, 2.1, "light");
  if (line === "naval_capital") return navalMesh(detail, 2.6, "capital");
  if (line === "naval_submarine") return navalMesh(detail, 2.0, "sub");
  if (line === "naval_carrier") return navalMesh(detail, 2.8, "carrier");
  if (line === "mystic_priest" || line === "calamity_seer") return mysticMesh(detail, bulk, line === "calamity_seer");
  if (line === "stealth_sniper") return stealthMesh(detail, bulk, true);
  if (line === "field_medic" || line === "anti_infantry_suppression") return swarmCluster(detail, bulk, line === "field_medic");
  if (line === "pierce_anti_armor_inf") return exoFrame(detail, bulk, "lance");
  if (line === "anti_air_infantry") return exoFrame(detail, bulk, "aa");
  if (line === "shock_infantry") return exoFrame(detail, bulk, "breach");
  if (line === "archer_gun_line") return exoFrame(detail, bulk, "rifle");
  if (line.startsWith("merc_")) return stealthMesh(detail, bulk, line.includes("ranged"));
  if (visual.armorClass === "air_unit") return aircraftMesh(detail, 1.3, "fighter");
  if (visual.armorClass === "naval_hull") return navalMesh(detail, 1.8, "light");
  if (visual.armorClass === "heavy_armor") return walkerMesh(detail, bulk, "assault");
  return exoFrame(detail, bulk, "rifle");
}

function impostorSize(visual: Era56UnitVisual): { w: number; h: number } {
  const s = visualScaleFromPop(visual.pop);
  if (visual.armorClass === "air_unit") return { w: 1.6 * s, h: 0.7 * s };
  if (visual.armorClass === "naval_hull") return { w: 2.1 * s, h: 0.8 * s };
  if (visual.armorClass === "heavy_armor" || visual.upgradeLine === "heavy_mech_walker") {
    return { w: 1.5 * s, h: 1.8 * s };
  }
  return { w: 0.9 * s, h: 1.35 * s };
}

export function buildEra56UnitKit(visual: Era56UnitVisual): ArchetypeKit {
  const size = impostorSize(visual);
  return kitFromBuilders(
    (detail) => {
      const geo = mergeParts(partsForUnit(visual, detail));
      const hover =
        visual.upgradeLine === "ranged_cav_to_skimmer" ||
        visual.id === "hover_dreadnought" ||
        visual.id === "hover_carrier" ||
        visual.id === "orbital_pd_skimmer";
      if (hover) lift(geo, 0.08);
      return scaleMesh(geo, 1);
    },
    size.w,
    size.h,
    P.hull,
  );
}

export function buildEra56MercenaryKit(visual: Era56UnitVisual): ArchetypeKit {
  return buildEra56UnitKit(visual);
}
