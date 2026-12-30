/**
 * Procedural SVG resource icons and HUD glyphs.
 * Resource ids/names/colors come from `/data/resources.json`.
 */

import type { ResourceIconDef } from "./types";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(doc: Document, name: string, attrs: Record<string, string>): SVGElement {
  const node = doc.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function wrapIcon(doc: Document, title: string, children: SVGElement[]): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("width", "32");
  svg.setAttribute("height", "32");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("lm-icon");
  const titleEl = svgEl(doc, "title", {});
  titleEl.textContent = title;
  svg.append(titleEl);
  for (const child of children) svg.append(child);
  return svg;
}

function foodIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Food", [
    svgEl(doc, "ellipse", { cx: "32", cy: "54", rx: "18", ry: "4", fill: "#3a2414", opacity: "0.4" }),
    svgEl(doc, "path", { d: "M18 50c2-8 8-12 14-12s12 4 14 12", fill: "#c4a46a" }),
    svgEl(doc, "path", {
      d: "M32 10c-2 10-10 16-10 26 0 6 4 10 10 10s10-4 10-10c0-10-8-16-10-26z",
      fill: color,
    }),
    svgEl(doc, "path", { d: "M32 12c0 8-6 14-6 22", fill: "none", stroke: "#f3e6d0", "stroke-width": "1.6", opacity: "0.7" }),
    svgEl(doc, "path", { d: "M22 28c-6-2-10 2-12 8", fill: "none", stroke: "#7a9a4a", "stroke-width": "2.2" }),
    svgEl(doc, "path", { d: "M42 28c6-2 10 2 12 8", fill: "none", stroke: "#7a9a4a", "stroke-width": "2.2" }),
    svgEl(doc, "path", { d: "M24 22c-4-6-2-12 2-14", fill: "none", stroke: "#8aaa52", "stroke-width": "2" }),
    svgEl(doc, "path", { d: "M40 22c4-6 2-12-2-14", fill: "none", stroke: "#8aaa52", "stroke-width": "2" }),
    svgEl(doc, "circle", { cx: "28", cy: "34", r: "1.8", fill: "#f0d78c" }),
    svgEl(doc, "circle", { cx: "36", cy: "32", r: "1.6", fill: "#f0d78c" }),
  ]);
}

function waterIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Water", [
    svgEl(doc, "path", {
      d: "M32 6c11 15 18 24 18 33a18 18 0 1 1-36 0c0-9 7-18 18-33z",
      fill: color,
    }),
    svgEl(doc, "path", {
      d: "M23 36c2 7 7 11 12 11",
      fill: "none",
      stroke: "#d8f0ff",
      "stroke-width": "2.4",
      "stroke-linecap": "round",
      opacity: "0.8",
    }),
    svgEl(doc, "ellipse", { cx: "27", cy: "27", rx: "3.2", ry: "5.4", fill: "#ffffff", opacity: "0.32" }),
  ]);
}

function woodIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Wood", [
    svgEl(doc, "rect", { x: "12", y: "30", width: "40", height: "11", rx: "3", fill: color }),
    svgEl(doc, "rect", { x: "14", y: "19", width: "36", height: "11", rx: "3", fill: "#8a5a34" }),
    svgEl(doc, "rect", { x: "16", y: "41", width: "34", height: "11", rx: "3", fill: "#5a3a22" }),
    svgEl(doc, "ellipse", { cx: "16", cy: "24.5", rx: "5.4", ry: "5.4", fill: "#d4b47a" }),
    svgEl(doc, "ellipse", { cx: "16", cy: "24.5", rx: "2.4", ry: "2.4", fill: "#6a4a2c" }),
    svgEl(doc, "ellipse", { cx: "48", cy: "35.5", rx: "5.4", ry: "5.4", fill: "#d4b47a" }),
    svgEl(doc, "ellipse", { cx: "48", cy: "35.5", rx: "2.4", ry: "2.4", fill: "#6a4a2c" }),
    svgEl(doc, "ellipse", { cx: "18", cy: "46.5", rx: "5.4", ry: "5.4", fill: "#d4b47a" }),
    svgEl(doc, "ellipse", { cx: "18", cy: "46.5", rx: "2.4", ry: "2.4", fill: "#6a4a2c" }),
  ]);
}

function stoneIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Stone", [
    svgEl(doc, "path", { d: "M10 44 L20 16 L42 12 L56 30 L50 50 L18 52 Z", fill: color }),
    svgEl(doc, "path", { d: "M20 16 L34 34 L42 12", fill: "#d5dbe2", opacity: "0.55" }),
    svgEl(doc, "path", { d: "M34 34 L50 50 L18 52 Z", fill: "#4a5058", opacity: "0.5" }),
    svgEl(doc, "path", { d: "M20 16 L10 44 L34 34 Z", fill: "#b0b8c0", opacity: "0.38" }),
    svgEl(doc, "path", { d: "M42 12 L56 30 L34 34 Z", fill: "#8a929a", opacity: "0.35" }),
  ]);
}

function goldIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Gold", [
    svgEl(doc, "ellipse", { cx: "24", cy: "44", rx: "13", ry: "6", fill: "#8a6a18" }),
    svgEl(doc, "ellipse", { cx: "40", cy: "42", rx: "13", ry: "6", fill: color }),
    svgEl(doc, "circle", { cx: "32", cy: "26", r: "14", fill: "#f0d060" }),
    svgEl(doc, "circle", { cx: "32", cy: "26", r: "9", fill: "none", stroke: "#8a6a18", "stroke-width": "1.8" }),
    svgEl(doc, "path", { d: "M32 19 v14 M27 23 h10", stroke: "#8a6a18", "stroke-width": "1.8" }),
    svgEl(doc, "ellipse", { cx: "32", cy: "48", rx: "14", ry: "5", fill: "#c9a227" }),
  ]);
}

function copperIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Copper", [
    svgEl(doc, "path", { d: "M10 40 L18 24 H50 L56 40 L48 50 H16 Z", fill: color }),
    svgEl(doc, "path", { d: "M18 24 H50 L46 32 H22 Z", fill: "#f0a070", opacity: "0.7" }),
    svgEl(doc, "path", { d: "M10 40 L16 50 H48 L56 40 L48 44 H16 Z", fill: "#8a3a18", opacity: "0.45" }),
    svgEl(doc, "rect", { x: "24", y: "34", width: "16", height: "3", fill: "#7ad0c8", opacity: "0.75" }),
    svgEl(doc, "circle", { cx: "42", cy: "38", r: "2.2", fill: "#9af0e8", opacity: "0.7" }),
  ]);
}

const DRAW: Record<string, (doc: Document, color: string) => SVGSVGElement> = {
  food: foodIcon,
  water: waterIcon,
  wood: woodIcon,
  stone: stoneIcon,
  gold: goldIcon,
  copper: copperIcon,
};

export function createResourceIcon(doc: Document, resource: ResourceIconDef): SVGSVGElement {
  const draw = DRAW[resource.id];
  if (draw !== undefined) return draw(doc, resource.colorHex);
  return wrapIcon(doc, resource.name, [
    svgEl(doc, "circle", { cx: "32", cy: "32", r: "18", fill: resource.colorHex }),
  ]);
}

export function createIdleCivilianIcon(doc: Document): SVGSVGElement {
  const svg = wrapIcon(doc, "Idle civilian", [
    svgEl(doc, "circle", { cx: "32", cy: "18", r: "8", fill: "#f0d2b0" }),
    svgEl(doc, "path", { d: "M20 50c2-14 8-18 12-18s10 4 12 18", fill: "#c4a46a" }),
    svgEl(doc, "path", { d: "M22 34c4 2 16 2 20 0", fill: "none", stroke: "#8a5a34", "stroke-width": "2" }),
    svgEl(doc, "ellipse", { cx: "44", cy: "40", rx: "7", ry: "5", fill: "#7a9a4a" }),
    svgEl(doc, "circle", { cx: "29", cy: "17", r: "1.2", fill: "#3a2414" }),
    svgEl(doc, "circle", { cx: "35", cy: "17", r: "1.2", fill: "#3a2414" }),
    svgEl(doc, "path", { d: "M29 21c2 2 4 2 6 0", fill: "none", stroke: "#8a5a34", "stroke-width": "1.2" }),
  ]);
  svg.setAttribute("width", "26");
  svg.setAttribute("height", "26");
  return svg;
}

export function createIdleMilitaryIcon(doc: Document): SVGSVGElement {
  const svg = wrapIcon(doc, "Idle military", [
    svgEl(doc, "path", { d: "M32 8 L40 22 L32 18 L24 22 Z", fill: "#d4af37" }),
    svgEl(doc, "rect", { x: "29", y: "18", width: "6", height: "28", fill: "#c8ced6" }),
    svgEl(doc, "path", { d: "M22 46 h20 l-4 8 h-12 z", fill: "#8a3a2a" }),
    svgEl(doc, "circle", { cx: "32", cy: "16", r: "3", fill: "#f0d78c" }),
  ]);
  svg.setAttribute("width", "26");
  svg.setAttribute("height", "26");
  return svg;
}

export function createAttackMoveGlyph(doc: Document): SVGSVGElement {
  const svg = wrapIcon(doc, "Attack-move", [
    svgEl(doc, "circle", { cx: "32", cy: "32", r: "20", fill: "none", stroke: "currentColor", "stroke-width": "3" }),
    svgEl(doc, "path", {
      d: "M32 16 L38 34 H26 Z",
      fill: "currentColor",
    }),
    svgEl(doc, "rect", { x: "29", y: "34", width: "6", height: "12", fill: "currentColor" }),
  ]);
  svg.setAttribute("width", "22");
  svg.setAttribute("height", "22");
  return svg;
}
