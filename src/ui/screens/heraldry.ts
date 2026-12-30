/**
 * Procedural civ crests. Motifs follow emblem strings from civilizations.json.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

const CIV_COLORS: Record<string, { field: string; charge: string; metal: string }> = {
  civ_valen: { field: "#1a4a78", charge: "#7ec8e8", metal: "#d4af37" },
  civ_khorvath: { field: "#3a3a40", charge: "#c0c4c8", metal: "#c47a3a" },
  civ_solari: { field: "#8a6a18", charge: "#f0d060", metal: "#fff0b0" },
  civ_vargos: { field: "#6a3a18", charge: "#e8c070", metal: "#d4af37" },
  civ_mireth: { field: "#1a2830", charge: "#c0d0d8", metal: "#8aa0b0" },
  civ_alder: { field: "#1e3a20", charge: "#c4a46a", metal: "#7a9a4a" },
  civ_drakkar: { field: "#1a3048", charge: "#d0d8e0", metal: "#8a9098" },
  civ_bastion: { field: "#3a3040", charge: "#d4af37", metal: "#e8d2a0" },
  civ_ferrum: { field: "#2a3034", charge: "#f0c040", metal: "#c47a3a" },
  civ_zephyria: { field: "#1a3850", charge: "#9af0e8", metal: "#d4af37" },
  civ_kemet: { field: "#2a4a38", charge: "#e8d2a0", metal: "#d4af37" },
  civ_nexus: { field: "#101828", charge: "#6ef0ff", metal: "#7a5cff" },
  civ_redmarch: { field: "#5a1818", charge: "#e8d2a0", metal: "#c94a38" },
  civ_dunes: { field: "#8a6a28", charge: "#f0d78c", metal: "#fff0b0" },
  civ_aether: { field: "#181028", charge: "#c4b4ff", metal: "#6ef0ff" },
};

function el(doc: Document, name: string, attrs: Record<string, string>): SVGElement {
  const node = doc.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export function createCivCrest(doc: Document, civId: string, emblem: string): SVGSVGElement {
  const palette = CIV_COLORS[civId] ?? { field: "#2c2a32", charge: "#d4af37", metal: "#f0d78c" };
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 64 72");
  svg.setAttribute("width", "64");
  svg.setAttribute("height", "72");
  svg.classList.add("lm-crest");
  svg.setAttribute("aria-hidden", "true");
  const title = el(doc, "title", {});
  title.textContent = emblem;
  svg.append(title);
  svg.append(
    el(doc, "path", {
      d: "M6 8 H58 V40 Q32 68 6 40 Z",
      fill: palette.field,
      stroke: palette.metal,
      "stroke-width": "2.4",
    }),
  );
  svg.append(
    el(doc, "path", {
      d: "M12 14 H52 V38 Q32 60 12 38 Z",
      fill: "none",
      stroke: palette.metal,
      "stroke-width": "1",
      opacity: "0.7",
    }),
  );
  for (const charge of chargesFor(doc, civId, palette.charge, palette.metal)) svg.append(charge);
  return svg;
}

function chargesFor(doc: Document, civId: string, charge: string, metal: string): SVGElement[] {
  if (civId === "civ_valen") {
    return [
      el(doc, "path", { d: "M14 34 Q22 26 32 34 T50 34", fill: "none", stroke: charge, "stroke-width": "2.4" }),
      el(doc, "path", { d: "M18 42 L28 28 M46 42 L36 28", fill: "none", stroke: metal, "stroke-width": "2" }),
    ];
  }
  if (civId === "civ_khorvath") {
    return [
      el(doc, "rect", { x: "20", y: "36", width: "24", height: "8", fill: charge }),
      el(doc, "path", { d: "M32 18 L38 32 H26 Z", fill: metal }),
      el(doc, "rect", { x: "30", y: "30", width: "4", height: "10", fill: metal }),
    ];
  }
  if (civId === "civ_solari") {
    const rays: SVGElement[] = [el(doc, "circle", { cx: "32", cy: "32", r: "8", fill: charge })];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      rays.push(
        el(doc, "line", {
          x1: String(32 + Math.cos(a) * 11),
          y1: String(32 + Math.sin(a) * 11),
          x2: String(32 + Math.cos(a) * 18),
          y2: String(32 + Math.sin(a) * 18),
          stroke: metal,
          "stroke-width": "2",
        }),
      );
    }
    return rays;
  }
  if (civId === "civ_vargos") {
    return [
      el(doc, "path", { d: "M22 20 Q32 34 22 48", fill: "none", stroke: charge, "stroke-width": "2.4" }),
      el(doc, "path", { d: "M42 20 Q32 34 42 48", fill: "none", stroke: charge, "stroke-width": "2.4" }),
      el(doc, "line", { x1: "32", y1: "18", x2: "32", y2: "50", stroke: metal, "stroke-width": "2" }),
    ];
  }
  if (civId === "civ_mireth") {
    return [
      el(doc, "path", { d: "M32 16 L36 40 L32 48 L28 40 Z", fill: charge }),
      el(doc, "circle", { cx: "32", cy: "32", r: "10", fill: "none", stroke: metal, "stroke-width": "1.4" }),
    ];
  }
  if (civId === "civ_alder") {
    return [
      el(doc, "path", { d: "M32 46 Q20 34 24 22 Q32 28 32 22 Q32 28 40 22 Q44 34 32 46", fill: charge }),
      el(doc, "path", { d: "M22 24 Q18 16 26 18 M42 24 Q46 16 38 18", fill: "none", stroke: metal, "stroke-width": "2" }),
    ];
  }
  if (civId === "civ_drakkar") {
    return [
      el(doc, "path", { d: "M16 40 Q24 22 40 24 Q50 26 48 36 Q40 30 34 38 Q28 46 16 40", fill: charge }),
    ];
  }
  if (civId === "civ_bastion") {
    return [
      el(doc, "path", { d: "M22 22 H42 V40 Q32 50 22 40 Z", fill: charge }),
      el(doc, "rect", { x: "28", y: "16", width: "8", height: "8", fill: metal }),
    ];
  }
  if (civId === "civ_ferrum") {
    return [
      el(doc, "circle", { cx: "32", cy: "32", r: "10", fill: "none", stroke: charge, "stroke-width": "3" }),
      el(doc, "path", { d: "M34 18 L28 32 H36 L30 46", fill: "none", stroke: metal, "stroke-width": "2.2" }),
    ];
  }
  if (civId === "civ_zephyria") {
    return [
      el(doc, "circle", { cx: "32", cy: "32", r: "9", fill: "none", stroke: metal, "stroke-width": "1.6" }),
      el(doc, "path", { d: "M18 32 H46 M32 18 V46", stroke: charge, "stroke-width": "1.6" }),
      el(doc, "path", { d: "M20 24 Q32 20 44 24", fill: "none", stroke: charge, "stroke-width": "1.6" }),
    ];
  }
  if (civId === "civ_kemet") {
    return [
      el(doc, "ellipse", { cx: "32", cy: "36", rx: "12", ry: "8", fill: charge }),
      el(doc, "circle", { cx: "32", cy: "28", r: "5", fill: metal }),
      el(doc, "circle", { cx: "32", cy: "28", r: "2", fill: "#1a120c" }),
    ];
  }
  if (civId === "civ_nexus") {
    return [
      el(doc, "polygon", { points: "32,16 46,26 46,40 32,50 18,40 18,26", fill: "none", stroke: charge, "stroke-width": "2" }),
      el(doc, "polygon", { points: "32,24 40,30 40,38 32,44 24,38 24,30", fill: metal, opacity: "0.7" }),
    ];
  }
  if (civId === "civ_redmarch") {
    return [
      el(doc, "line", { x1: "20", y1: "20", x2: "44", y2: "46", stroke: charge, "stroke-width": "2.4" }),
      el(doc, "line", { x1: "44", y1: "20", x2: "20", y2: "46", stroke: charge, "stroke-width": "2.4" }),
    ];
  }
  if (civId === "civ_dunes") {
    return [
      el(doc, "ellipse", { cx: "32", cy: "38", rx: "12", ry: "7", fill: charge }),
      el(doc, "circle", { cx: "40", cy: "30", r: "4", fill: charge }),
      el(doc, "polygon", { points: "32,16 34,22 40,22 35,26 37,32 32,28 27,32 29,26 24,22 30,22", fill: metal }),
    ];
  }
  return [
    el(doc, "circle", { cx: "32", cy: "32", r: "12", fill: "none", stroke: charge, "stroke-width": "2" }),
    el(doc, "path", { d: "M32 18 L36 40 H28 Z", fill: metal }),
  ];
}
