import { orderSeal } from "./orderSeals";
import { eraPortrait } from "./eraPortraits";
/**
 * Age 1 HUD glyphs: command icons, portraits, population, and the Primal Age emblem.
 * Drawn as original SVG so the in-game bar matches the carved-wood concept HUD.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(doc: Document, name: string, attrs: Record<string, string>): SVGElement {
  const node = doc.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function wrap(doc: Document, title: string, size: number, children: SVGElement[]): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("lm-icon");
  svg.setAttribute("overflow","hidden");
  const titleEl = svgEl(doc, "title", {});
  titleEl.textContent = title;
  svg.append(titleEl);
  for (const child of children) svg.append(child);
  return svg;
}

export function createPopIcon(doc: Document): SVGSVGElement {
  return wrap(doc, "Population", 22, [
    svgEl(doc, "circle", { cx: "32", cy: "20", r: "9", fill: "#f0d2b0" }),
    svgEl(doc, "path", { d: "M16 54c2-16 10-22 16-22s14 6 16 22", fill: "#c4a46a" }),
    svgEl(doc, "path", { d: "M20 40c6 3 18 3 24 0", fill: "none", stroke: "#6a4a2c", "stroke-width": "2" }),
  ]);
}

/** Inlaid silhouettes keep the round Hearth badge and its footprint.
 * Age names are always printed alongside it in the HUD. */
export function createAgeEmblem(doc: Document, age=1): SVGSVGElement {
  if(age>1){
    const glyph=age<=3 ? "M12 44L20 27L18 25L33 13L46 25L43 28L50 44H37V32H28V44Z" :
      age<=5 ? "M12 25L32 12L52 25ZM16 28H22V43H16ZM29 28H35V43H29ZM42 28H48V43H42ZM13 46H51V50H13Z" :
      age<=7 ? "M13 47V19H19V24H25V19H30V30H35V19H40V24H46V19H51V47H37V37H27V47Z" :
      age<=10 ? "M11 46V30L23 24V30L35 24V31L42 28L43 12H49L51 46ZM17 36V41H23V36ZM30 36V41H36V36Z" :
      age<=13 ? "M32 9L36 15L37 26L52 39V44L36 38L35 46L40 50V53L32 51L24 53V50L29 46L28 38L12 44V39L27 26L28 15Z" :
      age<=16 ? "M31 10H34V23L46 16L49 21L37 28L52 31V35L37 37L49 44L46 48L34 41V54H30V41L18 48L15 44L27 37L12 35V31L27 28L15 21L18 16L30 23Z" :
      "M32 8L38 25L55 32L38 38L32 55L26 38L9 32L26 25ZM32 22L22 32L32 42L42 32Z";
    return wrap(doc,"Age "+age,28,[
      svgEl(doc,"circle",{cx:"32",cy:"32",r:"27",fill:age>10?"#152c3b":"#392719",stroke:"#c4a46a","stroke-width":"2.4"}),
      svgEl(doc,"path",{d:glyph,fill:age>13?"#a9e5ea":"#ebc884","fill-rule":"evenodd"}),
    ]);
  }
  return wrap(doc, "Primal Age", 28, [
    svgEl(doc, "circle", { cx: "32", cy: "32", r: "26", fill: "#3a2414", stroke: "#c4a46a", "stroke-width": "2.4" }),
    svgEl(doc, "ellipse", { cx: "32", cy: "44", rx: "14", ry: "5", fill: "#5a3a22" }),
    svgEl(doc, "path", { d: "M32 14c-2 8-10 12-10 22 0 7 4 12 10 12s10-5 10-12c0-10-8-14-10-22z", fill: "#e07840" }),
    svgEl(doc, "path", { d: "M32 22c-1 5-6 8-6 14 0 4 2 7 6 7s6-3 6-7c0-6-5-9-6-14z", fill: "#f0d78c" }),
  ]);
}

const likenesses: Record<string, string> = {
  civilian: "civilian", civilian_f: "civilian_f", clubman: "clubman", trail_scout: "scout",
  rock_slinger: "slinger", hearth_shaman: "shaman", hero_a1: "scorpion", spiked_ram_cart: "spiked_ram_cart",
  dwelling: "dwelling", supply_outpost: "supply_outpost", home_base: "home_base",
  granary_silo: "granary_silo", farm_plot: "farm_plot", palisade_wall: "palisade_wall",
  sling_grounds: "sling_grounds", war_camp: "war_camp", cartwright_pit: "cartwright_pit",
  timber_yard: "timber_yard", sanctuary: "sanctuary",
};

function likeness(doc: Document, file: string): SVGElement {
  return svgEl(doc, "image", {
    x: "0", y: "0", width: "64", height: "64",
    href: import.meta.env.BASE_URL + "assets/age1/portraits/" + file + ".webp",
  });
}

export function createPortrait(doc: Document, typeId: string, title: string, slot?: number): SVGSVGElement {
  const file = likenesses[typeId === "civilian" && ((slot ?? 0) & 1) ? "civilian_f" : typeId];
  if (file) return wrap(doc, title, 72, [
    svgEl(doc, "rect", { x: "1", y: "1", width: "62", height: "62", rx: "5", fill: "#21190e", stroke: "#bf9757", "stroke-width": "1.5" }),
    likeness(doc,file),
  ]);
  const later=eraPortrait(doc,typeId);
  if(later)return wrap(doc,title,72,[later]);
  const military = /club|spear|sling|bow|scout|hunter|ram|hero|shaman/i.test(typeId);
  const fur = military ? "#6a4a32" : "#8a6a42";
  const band = military ? "#8a3b22" : "#2f6bff";
  return wrap(doc, title, 72, [
    svgEl(doc, "rect", { x: "1", y: "1", width: "62", height: "62", rx: "5", fill: "#3a2414", stroke: "#e8d2a0", "stroke-width": "2.4" }),
    svgEl(doc, "rect", { x: "5", y: "5", width: "54", height: "54", rx: "3", fill: "#2a1c12", stroke: "#6a4a2c", "stroke-width": "1.4" }),
    svgEl(doc, "ellipse", { cx: "32", cy: "56", rx: "20", ry: "7", fill: "#1a120c" }),
    svgEl(doc, "path", { d: "M13 56c2-18 10-24 19-24s17 6 19 24", fill: fur }),
    svgEl(doc, "path", { d: "M16 34c3 10 29 10 32 0v8c-6 6-26 6-32 0z", fill: "#6a4a2c" }),
    svgEl(doc, "path", { d: "M18 38c4 8 24 8 28 0", fill: "#5a3a22" }),
    svgEl(doc, "path", { d: "M16 40c7 5 25 5 32 0", fill: "none", stroke: band, "stroke-width": "3.4" }),
    svgEl(doc, "circle", { cx: "32", cy: "25", r: "12.5", fill: "#e8c4a0" }),
    svgEl(doc, "path", { d: "M20 23c1-11 7-16 12-16s11 5 12 16c-3-3-7-5-12-5s-9 2-12 5z", fill: "#3a2414" }),
    svgEl(doc, "path", { d: "M18 28c2 8 8 12 14 12s12-4 14-12", fill: "none", stroke: "#c4a070", "stroke-width": "1.6" }),
    svgEl(doc, "path", { d: "M22 18c3-6 17-6 20 0", fill: "none", stroke: "#6a4a2c", "stroke-width": "2" }),
    svgEl(doc, "path", { d: "M24 34c3 6 13 6 16 0", fill: "#c4a070" }),
    svgEl(doc, "circle", { cx: "27", cy: "25", r: "1.6", fill: "#2a1c12" }),
    svgEl(doc, "circle", { cx: "37", cy: "25", r: "1.6", fill: "#2a1c12" }),
    svgEl(doc, "path", { d: "M28 31c2 1.6 6 1.6 8 0", fill: "none", stroke: "#8a5a34", "stroke-width": "1.4" }),
    military
      ? svgEl(doc, "path", { d: "M46 16 L53 40 L44 36 Z", fill: "#c8ced6" })
      : svgEl(doc, "path", { d: "M44 30 L54 28 L52 40 L43 38 Z", fill: "#7a5230" }),
  ]);
}

type DrawFn = (doc: Document) => SVGElement[];

const COMMAND_DRAW: Record<string, DrawFn> = {
  tech_a1_util: (doc) => [
    svgEl(doc, "path", { d:"M24 7H40V19C57 24 55 42 43 56H21C9 42 7 24 24 19Z", fill:"#c76f44",stroke:"#ffd692","stroke-width":"3" }),
    svgEl(doc, "path", { d:"M14 30L23 38 32 30 41 38 50 30M19 11H45M19 46H45", stroke:"#f9d99e","stroke-width":"4",fill:"none" }),
  ],
  tech_a1_mil: (doc) => [
    ...[5, 23, 41].map((x,i)=>svgEl(doc, "path", { d:"M0 50V16L8 0 16 16V50L8 54Z", transform:"translate("+x+" "+(i===1?2:8)+")",fill:"#b37642",stroke:"#ebc88e","stroke-width":"2" })),
    svgEl(doc,"path",{d:"M4 35L58 29M5 42L59 36",stroke:"#5f3921","stroke-width":"5"}),
  ],
  tech_a1_eco: (doc) => [
    svgEl(doc, "path", { d:"M7 56L42 15",stroke:"#c28c54","stroke-width":"9" }),
    svgEl(doc, "path", { d:"M20 17L54 6 46 37 37 27 30 29Z",fill:"#aab6bd",stroke:"#fff2d6","stroke-width":"2" }),
    svgEl(doc, "path", { d:"M56 34Q38 31 44 47Q28 39 35 56Q54 59 56 34",fill:"#d69135",stroke:"#ffe780","stroke-width":"2" }),
  ],
  tech_timber_axes: (doc) => [
    svgEl(doc,"path",{d:"M14 57L39 7",stroke:"#ce8652","stroke-width":"8"}),
    svgEl(doc,"path",{d:"M21 5L57 15 54 30 44 39 16 17Z",fill:"#94a4ae",stroke:"#ffe6bd","stroke-width":"2"}),
    svgEl(doc,"path",{d:"M57 15Q52 32 44 39",stroke:"#fff2df","stroke-width":"5",fill:"none"}),
    svgEl(doc,"path",{d:"M23 27L34 31M26 21L37 25",stroke:"#ecc17b","stroke-width":"3"}),
  ],
  cancelLast: (doc) => [
    svgEl(doc, "circle", {cx:"32",cy:"32",r:"24",fill:"#713326",stroke:"#d29a65","stroke-width":"3"}),
    svgEl(doc, "path", {d:"M21 21l22 22m0-22L21 43",stroke:"#ffe5bf","stroke-width":"7","stroke-linecap":"round"}),
  ],
  stop: (doc) => [
    svgEl(doc, "rect", { x: "16", y: "16", width: "32", height: "32", rx: "3", fill: "#c94a38" }),
    svgEl(doc, "rect", { x: "20", y: "20", width: "24", height: "24", rx: "2", fill: "#8a2a22" }),
  ],
  guard: (doc) => [
    svgEl(doc,"path",{d:"M9 10L32 5l23 5v22Q53 49 32 59 11 49 9 32Z",fill:"#2d538a",stroke:"#e6c381","stroke-width":"4"}),
    svgEl(doc,"path",{d:"M32 9v46M12 27h39",stroke:"#e6c381","stroke-width":"4"}),
    svgEl(doc,"circle",{cx:"32",cy:"27",r:"7",stroke:"#63361a","stroke-width":"2",fill:"#fcd38b"}),
  ],
  hold: (doc) => [
    svgEl(doc, "path", { d: "M32 10 L50 18 V34 C50 46 32 54 32 54 C32 54 14 46 14 34 V18 Z", fill: "#c4a46a" }),
    svgEl(doc, "path", { d: "M32 16 L44 22 V34 C44 42 32 48 32 48 C32 48 20 42 20 34 V22 Z", fill: "#6a4a2c" }),
  ],
  attack: (doc) => [
    svgEl(doc, "path", { d: "M18 46 L40 14 L46 18 L24 50 Z", fill: "#d8c4a0" }),
    svgEl(doc, "path", { d: "M46 46 L24 14 L18 18 L40 50 Z", fill: "#c4a46a" }),
    svgEl(doc, "circle", { cx: "32", cy: "32", r: "4", fill: "#8a3b22" }),
  ],
  "attack-move": (doc) => [
    svgEl(doc, "circle", { cx: "32", cy: "32", r: "20", fill: "none", stroke: "#e8d2a0", "stroke-width": "3" }),
    svgEl(doc, "path", { d: "M32 14 L40 36 H24 Z", fill: "#e07840" }),
    svgEl(doc, "rect", { x: "29", y: "36", width: "6", height: "12", fill: "#e07840" }),
  ],
  patrol: (doc) => [
    svgEl(doc, "path", { d: "M13 24 H45 V17 L56 28 L45 39 V32 H13 Z", fill: "#d8c4a0" }),
    svgEl(doc, "path", { d: "M51 40 H19 V33 L8 44 L19 55 V48 H51 Z", fill: "#a9dce6" }),
  ],
  multi: (doc) => [
    svgEl(doc, "rect", { x: "12", y: "28", width: "18", height: "18", rx: "2", fill: "#8a5a32" }),
    svgEl(doc, "rect", { x: "24", y: "18", width: "18", height: "18", rx: "2", fill: "#c4a46a" }),
    svgEl(doc, "rect", { x: "34", y: "30", width: "18", height: "18", rx: "2", fill: "#6a4a2c" }),
  ],
  dwelling: (doc) => [
    svgEl(doc, "ellipse", { cx: "32", cy: "52", rx: "18", ry: "5", fill: "#3a2414" }),
    svgEl(doc, "ellipse", { cx: "32", cy: "40", rx: "16", ry: "12", fill: "#8a5a32" }),
    svgEl(doc, "path", { d: "M14 38 Q32 8 50 38 Z", fill: "#c4a46a" }),
    svgEl(doc, "path", { d: "M18 36 Q32 14 46 36 Z", fill: "#a07848" }),
    svgEl(doc, "rect", { x: "28", y: "40", width: "8", height: "12", fill: "#3a2414" }),
    svgEl(doc, "rect", { x: "16", y: "36", width: "32", height: "4", fill: "#2f6bff" }),
  ],
  home_base: (doc) => [
    svgEl(doc, "ellipse", { cx: "32", cy: "52", rx: "20", ry: "5", fill: "#3a2414" }),
    svgEl(doc, "ellipse", { cx: "32", cy: "40", rx: "18", ry: "13", fill: "#6a4a2c" }),
    svgEl(doc, "path", { d: "M10 38 Q32 6 54 38 Z", fill: "#a07848" }),
    svgEl(doc, "path", { d: "M16 36 Q32 14 48 36 Z", fill: "#c4a46a" }),
    svgEl(doc, "rect", { x: "26", y: "38", width: "12", height: "14", fill: "#2a1c12" }),
    svgEl(doc, "circle", { cx: "32", cy: "46", r: "4", fill: "#e07840" }),
    svgEl(doc, "path", { d: "M32 10c-1 4-4 6-4 10", fill: "none", stroke: "#d8d0c4", "stroke-width": "2" }),
  ],
  supply_outpost: (doc) => [
    svgEl(doc, "ellipse", { cx: "32", cy: "50", rx: "16", ry: "4", fill: "#3a2414" }),
    svgEl(doc, "rect", { x: "16", y: "28", width: "32", height: "20", fill: "#8a5a32" }),
    svgEl(doc, "path", { d: "M12 30 Q32 10 52 30 Z", fill: "#c4a46a" }),
    svgEl(doc, "rect", { x: "28", y: "34", width: "8", height: "14", fill: "#3a2414" }),
    svgEl(doc, "rect", { x: "18", y: "32", width: "28", height: "3", fill: "#2f6bff" }),
  ],
  granary_silo: (doc) => [
    svgEl(doc, "ellipse", { cx: "32", cy: "18", rx: "13", ry: "6", fill: "#c4a46a" }),
    svgEl(doc, "rect", { x: "19", y: "18", width: "26", height: "28", fill: "#8a5a32" }),
    svgEl(doc, "path", { d: "M19 24 H45 M19 32 H45 M19 40 H45", stroke: "#6a4a2c", "stroke-width": "1.4" }),
    svgEl(doc, "ellipse", { cx: "32", cy: "46", rx: "13", ry: "6", fill: "#6a4a2c" }),
  ],
  timber_yard: (doc) => [
    svgEl(doc, "rect", { x: "12", y: "36", width: "40", height: "7", rx: "3", fill: "#7a5230" }),
    svgEl(doc, "rect", { x: "14", y: "27", width: "36", height: "7", rx: "3", fill: "#8a5a34" }),
    svgEl(doc, "rect", { x: "16", y: "18", width: "32", height: "7", rx: "3", fill: "#a07848" }),
    svgEl(doc, "circle", { cx: "18", cy: "39", r: "2.2", fill: "#c4a46a" }),
    svgEl(doc, "circle", { cx: "46", cy: "30", r: "2.2", fill: "#c4a46a" }),
  ],
  farm_plot: (doc) => [
    svgEl(doc, "rect", { x: "12", y: "18", width: "40", height: "32", rx: "2", fill: "#4f6e2c" }),
    svgEl(doc, "path", { d: "M16 42 L24 22 L28 42 M32 42 L38 20 L42 42 M46 42 L50 24", fill: "none", stroke: "#d4e07a", "stroke-width": "2" }),
    svgEl(doc, "circle", { cx: "22", cy: "28", r: "2", fill: "#c4a46a" }),
    svgEl(doc, "circle", { cx: "40", cy: "26", r: "2", fill: "#c4a46a" }),
  ],
  sanctuary: (doc) => [
    svgEl(doc, "circle", { cx: "32", cy: "34", r: "16", fill: "#3a2414", stroke: "#e8d2a0", "stroke-width": "2" }),
    svgEl(doc, "path", { d: "M32 16c-2 8-8 10-8 18 0 6 4 10 8 10s8-4 8-10c0-8-6-10-8-18z", fill: "#e07840" }),
    svgEl(doc, "path", { d: "M32 22c-1 4-4 6-4 10", fill: "none", stroke: "#ffe0a0", "stroke-width": "1.6" }),
  ],
  war_camp: (doc) => [
    svgEl(doc, "path", { d: "M12 48 L32 12 L52 48 Z", fill: "#6a4a2c" }),
    svgEl(doc, "path", { d: "M18 46 L32 20 L46 46 Z", fill: "#8a5a32" }),
    svgEl(doc, "rect", { x: "28", y: "30", width: "8", height: "18", fill: "#c4a46a" }),
    svgEl(doc, "path", { d: "M22 22 L42 22", stroke: "#8a3b22", "stroke-width": "3" }),
  ],
  sling_grounds: (doc) => [
    svgEl(doc, "circle", { cx: "32", cy: "34", r: "7", fill: "#8e949e" }),
    svgEl(doc, "path", { d: "M16 48 Q32 8 48 48", fill: "none", stroke: "#c4a46a", "stroke-width": "3" }),
    svgEl(doc, "circle", { cx: "32", cy: "18", r: "3", fill: "#e8d2a0" }),
  ],
  cartwright_pit: (doc) => [
    svgEl(doc, "circle", { cx: "22", cy: "42", r: "8", fill: "#3a2414", stroke: "#c4a46a", "stroke-width": "2" }),
    svgEl(doc, "circle", { cx: "44", cy: "42", r: "8", fill: "#3a2414", stroke: "#c4a46a", "stroke-width": "2" }),
    svgEl(doc, "rect", { x: "16", y: "24", width: "32", height: "12", rx: "2", fill: "#8a5a32" }),
    svgEl(doc, "rect", { x: "20", y: "27", width: "24", height: "3", fill: "#c4a46a" }),
  ],
  civilian: (doc) => [
    svgEl(doc, "circle", { cx: "32", cy: "20", r: "8", fill: "#e8c4a0" }),
    svgEl(doc, "path", { d: "M18 52c2-16 8-20 14-20s12 4 14 20", fill: "#c4a46a" }),
  ],
  clubman: (doc) => [
    svgEl(doc, "circle", { cx: "28", cy: "18", r: "7", fill: "#e8c4a0" }),
    svgEl(doc, "path", { d: "M16 52c2-16 8-20 12-20s12 4 14 20", fill: "#6a4a32" }),
    svgEl(doc, "rect", { x: "40", y: "16", width: "6", height: "28", rx: "2", fill: "#8a5a32" }),
  ],
  rock_slinger: (doc) => [
    svgEl(doc, "circle", { cx: "26", cy: "18", r: "7", fill: "#e8c4a0" }),
    svgEl(doc, "path", { d: "M14 52c2-16 8-20 12-20s12 4 14 20", fill: "#6a4a32" }),
    svgEl(doc, "path", { d: "M40 20 Q52 32 40 46", fill: "none", stroke: "#c4a46a", "stroke-width": "2.4" }),
    svgEl(doc, "circle", { cx: "48", cy: "32", r: "4", fill: "#8e949e" }),
  ],
};

function fallback(doc: Document): SVGElement[] {
  return [
    svgEl(doc, "rect", { x: "14", y: "14", width: "36", height: "36", rx: "4", fill: "#6a4a2c", stroke: "#c4a46a", "stroke-width": "2" }),
    svgEl(doc, "circle", { cx: "32", cy: "32", r: "8", fill: "#c4a46a" }),
  ];
}

export function createCommandIcon(doc: Document, id: string, title: string): SVGSVGElement {
  const mark=orderSeal(id);
  if(mark){
    const [ink,shape,line]=mark;
    return wrap(doc,title,32,[
      svgEl(doc,"circle",{cx:"32",cy:"32",r:"30",fill:"#191f22",stroke:"#977148","stroke-width":"2"}),
      svgEl(doc,"path",{d:shape,fill:ink}),
      svgEl(doc,"path",{d:line,fill:"none",stroke:"#fff0cc","stroke-width":"3.6","stroke-linecap":"round","stroke-linejoin":"round"}),
    ]);
  }
  const file = likenesses[id];
  if (file) return wrap(doc, title, 32, [likeness(doc,file)]);
  const later=eraPortrait(doc,id);
  if(later)return wrap(doc,title,32,[later]);
  const draw = COMMAND_DRAW[id] ?? fallback;
  if(draw===fallback && id.startsWith("tech_"))return researchSeal(doc,id,title);
  return wrap(doc, title, 28, draw(doc));
}

export function commandIconIds(): readonly string[] {
  return Object.keys(COMMAND_DRAW);
}

/** Economy, force and utility use a crop, a shield and a compass.
 * Specializations inherit their discipline and carry the actual tier. */
function researchSeal(doc:Document,id:string,title:string):SVGSVGElement {
  const tier=/^tech_a(\d+)_/.exec(id)?.[1];
  const economy=/eco|timber/.test(id);
  const military=/mil|crucible|flak/.test(id);
  const pigment=economy?"#dbcb7c":military?"#e69a67":"#a2cbd1";
  const d=economy?"M30 51V38Q13 36 14 21Q28 22 30 32V26Q22 17 32 9Q42 17 34 26V34Q38 22 50 22Q50 36 34 39V51Z":
    military?"M32 11L49 17V31Q47 43 32 51Q17 43 15 31V17ZM32 17V44Q42 39 43 30V21Z":
    "M32 9L39 25L54 32L39 39L32 54L25 39L10 32L25 25ZM32 23L23 32L32 41L41 32Z";
  const children=[svgEl(doc,"circle",{cx:"30",cy:"30",r:"27",stroke:"#a98954","stroke-width":"2",fill:"#261f1a"}),
    svgEl(doc,"path",{d,fill:pigment,"fill-rule":"evenodd",transform:"translate(-3 -2)"})];
  if(tier){
    children.push(svgEl(doc,"rect",{x:"35",y:"39",width:"28",height:"23",rx:"4",fill:"#191714"}));
    const number=svgEl(doc,"text",{x:"49",y:"57","font-size":"19","font-weight":"700","text-anchor":"middle",fill:"#ffe4ab"});
    number.textContent=tier;
    children.push(number);
  }
  return wrap(doc,title,32,children);
}
