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
    svgEl(doc, "ellipse", { cx: "32", cy: "50", rx: "18", ry: "5", fill: "#3a2414", opacity: "0.45" }),
    svgEl(doc, "path", {
      d: "M18 40c2-14 10-24 14-26 4 2 12 12 14 26-6 4-22 4-28 0z",
      fill: color,
    }),
    svgEl(doc, "path", {
      d: "M24 38c2-8 6-14 8-16 2 2 6 8 8 16",
      fill: "none",
      stroke: "#f3e6d0",
      "stroke-width": "1.6",
      opacity: "0.7",
    }),
    svgEl(doc, "circle", { cx: "26", cy: "34", r: "2.2", fill: "#f0d78c" }),
    svgEl(doc, "circle", { cx: "34", cy: "30", r: "1.8", fill: "#f0d78c" }),
    svgEl(doc, "circle", { cx: "38", cy: "36", r: "2", fill: "#f0d78c" }),
    svgEl(doc, "path", { d: "M32 14c0-6 6-8 8-6", fill: "none", stroke: "#7a9a4a", "stroke-width": "2" }),
  ]);
}

function waterIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Water", [
    svgEl(doc, "path", {
      d: "M32 8c10 14 16 22 16 30a16 16 0 1 1-32 0c0-8 6-16 16-30z",
      fill: color,
    }),
    svgEl(doc, "path", {
      d: "M24 36c2 6 6 10 10 10",
      fill: "none",
      stroke: "#d8f0ff",
      "stroke-width": "2.2",
      "stroke-linecap": "round",
      opacity: "0.75",
    }),
    svgEl(doc, "ellipse", { cx: "28", cy: "28", rx: "3", ry: "5", fill: "#ffffff", opacity: "0.28" }),
  ]);
}

function woodIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Wood", [
    svgEl(doc, "rect", { x: "14", y: "28", width: "36", height: "10", rx: "3", fill: color }),
    svgEl(doc, "rect", { x: "16", y: "18", width: "32", height: "10", rx: "3", fill: "#8a5a34" }),
    svgEl(doc, "rect", { x: "18", y: "38", width: "30", height: "10", rx: "3", fill: "#5a3a22" }),
    svgEl(doc, "ellipse", { cx: "18", cy: "23", rx: "5", ry: "5", fill: "#c4a46a" }),
    svgEl(doc, "ellipse", { cx: "18", cy: "23", rx: "2.2", ry: "2.2", fill: "#6a4a2c" }),
    svgEl(doc, "ellipse", { cx: "46", cy: "33", rx: "5", ry: "5", fill: "#c4a46a" }),
    svgEl(doc, "ellipse", { cx: "46", cy: "33", rx: "2.2", ry: "2.2", fill: "#6a4a2c" }),
    svgEl(doc, "ellipse", { cx: "20", cy: "43", rx: "5", ry: "5", fill: "#c4a46a" }),
    svgEl(doc, "ellipse", { cx: "20", cy: "43", rx: "2.2", ry: "2.2", fill: "#6a4a2c" }),
  ]);
}

function stoneIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Stone", [
    svgEl(doc, "path", { d: "M12 42 L22 18 L40 14 L54 30 L48 48 L20 50 Z", fill: color }),
    svgEl(doc, "path", { d: "M22 18 L32 34 L40 14", fill: "#c8ced6", opacity: "0.55" }),
    svgEl(doc, "path", { d: "M32 34 L48 48 L20 50 Z", fill: "#5a6068", opacity: "0.45" }),
    svgEl(doc, "path", { d: "M22 18 L12 42 L32 34 Z", fill: "#a8b0b8", opacity: "0.35" }),
  ]);
}

function goldIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Gold", [
    svgEl(doc, "circle", { cx: "24", cy: "38", r: "12", fill: "#8a6a18" }),
    svgEl(doc, "circle", { cx: "40", cy: "36", r: "12", fill: color }),
    svgEl(doc, "circle", { cx: "32", cy: "26", r: "13", fill: "#f0d060" }),
    svgEl(doc, "circle", { cx: "32", cy: "26", r: "8", fill: "none", stroke: "#8a6a18", "stroke-width": "1.6" }),
    svgEl(doc, "path", { d: "M32 20 v12 M28 24 h8", stroke: "#8a6a18", "stroke-width": "1.6" }),
  ]);
}

function copperIcon(doc: Document, color: string): SVGSVGElement {
  return wrapIcon(doc, "Copper", [
    svgEl(doc, "path", { d: "M16 44 L20 22 L34 12 L50 24 L46 46 Z", fill: color }),
    svgEl(doc, "path", { d: "M20 22 L34 30 L34 12", fill: "#f0a070", opacity: "0.55" }),
    svgEl(doc, "path", { d: "M34 30 L46 46 L16 44 Z", fill: "#8a3a18", opacity: "0.4" }),
    svgEl(doc, "circle", { cx: "30", cy: "28", r: "2.4", fill: "#7ad0c8", opacity: "0.8" }),
    svgEl(doc, "circle", { cx: "40", cy: "34", r: "1.8", fill: "#9af0e8", opacity: "0.65" }),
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
