/** Original heraldry drawn on a 48-unit field. The glyphs are cut into the
 * embroidered standards in world space and used by the village chooser. */
export const EMBLEMS: Readonly<Record<string, string>> = {
  // Twin oars and river
  civ_valen: "M9 8l5 2 3 6 19 19M39 8l-5 2-3 6-19 19M6 39q4-5 9-2t9 0q4-3 9 0t9-1M19 11q5-6 10 0",
  // Hammer over an anvil
  civ_khorvath: "M11 17l5-9 16 6-3 8-7-3-3 8M9 28h31q-6 6-13 6l3 5H14l4-6q-8 0-9-5Z",
  // Sun and eight rays
  civ_solari: "M16 24a8 8 0 1 0 16 0 8 8 0 1 0-16 0M24 5v6m0 26v6M5 24h6m26 0h6M10 10l5 5m18 18 5 5M10 38l5-5m18-18 5-5",
  // Crescent spearheads
  civ_vargos: "M8 9Q5 24 22 17Q9 30 8 9ZM40 9q3 15-14 8 13 13 14-8ZM15 21l17 19M33 21 16 40M24 6v6",
  // Compass and dagger
  civ_mireth: "M30 11a14 14 0 1 1-12 0M24 6l5 19-5 8-5-8ZM14 26h20M6 24h5m26 0h5",
  // Stag
  civ_alder: "M24 40l-8-13 8 2 8-2-8 13ZM18 26Q3 23 9 9m2 12 3-9m4 8 1-5m11 11Q45 23 39 9m-2 12-3-9m-4 8-1-5M24 21v-9",
  // Sea serpent
  civ_drakkar: "M7 25q9 13 23 2C44 15 30 4 22 12l-2 6 8-2M7 25l2 9q18 10 32-6M6 39q4-3 9 0m7 0q5-3 9 0",
  // Crowned tower shield
  civ_bastion: "M9 10l7 6 8-9 8 9 7-6-4 12H13ZM13 26v6l11 9 11-9v-6ZM22 35v-4h4v4",
  // Thunder wheel
  civ_ferrum: "M17 11Q5 15 9 31l5 5m17-25q12 4 8 20l-5 5M27 5 17 26h8l-4 17 11-22h-8ZM5 24h4m30 0h4",
  // Winged star
  civ_zephyria: "M24 8l7 15-7 17-7-17ZM14 18 5 14l5 12 7 3m17-11 9-4-5 12-7 3M24 22v3",
  // Lotus eye
  civ_kemet: "M6 23Q24 6 42 23 24 40 6 23ZM20 23a4 4 0 1 0 8 0 4 4 0 1 0-8 0M10 33l14 7 14-7M18 11l6-6 6 6",
  // Hexagonal flint
  civ_nexus: "M24 5 40 15v18l-16 9L8 33V15ZM8 15l16 9 16-9M24 24v18M17 18l7-5 7 5",
  // Paired halberds
  civ_redmarch: "M10 39 37 8M38 39 11 8M13 11l-5 3 1 7 10-3m16-7 5 3-1 7-10-3M24 30l-3 5 3 5 3-5Z",
  // Caravan under the morning star
  civ_dunes: "M7 31l5-12 6 4 7-5 6 7 5-11h5M11 28l-2 11m6-10 3 10m9-10-3 10m6-11 5 11M11 29h19M18 6v8m-4-4h8",
  // Star ring
  civ_aether: "M24 5l4 15 13 4-13 4-4 15-4-15-13-4 13-4ZM11 18l7-7m0 26-7-7m26 0-7 7m0-26 7 7",
};

export const EMBLEM_IDS=Object.keys(EMBLEMS);

export function emblemIcon(doc:Document, civId:string):SVGSVGElement {
  const ns="http://www.w3.org/2000/svg";
  const svg=doc.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 48 48");
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("fill","none");
  svg.setAttribute("stroke","currentColor");
  svg.setAttribute("stroke-width","3.2");
  svg.setAttribute("stroke-linecap","round");
  svg.setAttribute("stroke-linejoin","round");
  const path=doc.createElementNS(ns,"path");
  path.setAttribute("d",EMBLEMS[civId]??EMBLEMS.civ_valen!);
  svg.append(path);
  return svg;
}

export function stitchedStandards(doc:Document,cell=128):HTMLCanvasElement | null {
  if(typeof Path2D==="undefined")return null;
  const canvas=doc.createElement("canvas");
  canvas.width=canvas.height=4*cell;
  const ctx=canvas.getContext("2d");
  if(!ctx)return null;
  ctx.lineWidth=4;
  ctx.lineCap=ctx.lineJoin="round";
  ctx.strokeStyle="#fff";
  EMBLEM_IDS.forEach((id,index)=>{
    const step=cell/48;
    ctx.setTransform(step,0,0,step,(index%4)*cell,Math.floor(index/4)*cell);
    ctx.stroke(new Path2D(EMBLEMS[id]!));
  });
  return canvas;
}
