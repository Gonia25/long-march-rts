const shapes:Record<string,string> = {
  expand: "M5 17V6L18 3l12 4 13-3v37l-13 3-12-4-13 3V17ZM18 3v37M30 7v37M9 34l5-8M21 21l5-4M34 12l5 6m-5 0 5-6",
  btn_attack_move: "M7 39 34 12M33 8l9-4-3 10-10 3ZM10 29l9 9M6 38l4 4M7 7l12 11M6 6l3 11 8 2M29 29l12 12M29 38l9-9M38 42l4-4",
  btn_idle_civ: "M9 41l24-27 4 4L14 44ZM19 13 29 3l7 6 8 14-6 10-7-12-12-8ZM25 20l5 5M21 24l5 5",
  btn_idle_mil: "M24 4c7 5 11 5 18 7-1 16-6 26-18 33C12 37 7 27 6 11c7-2 11-2 18-7ZM24 10v27m-9-17 9-5 9 5m-17 7 8-5 8 5",
  btn_alert_jump: "M4 28c10 2 22-4 30-19l9 11c-8 9-24 19-37 14ZM34 9l2-4 10 13-3 2M16 28l2 5m3-9 4 7m-2 1c3 7-6 11-9 5m-1-26-5-4m15 4 1-7m-5 16L7 17",
};
export function fieldIcon(doc:Document,key:string):SVGSVGElement {
  const ns="http://www.w3.org/2000/svg";
  const svg=doc.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 48 48");
  svg.setAttribute("fill","none");
  svg.setAttribute("stroke","currentColor");
  svg.setAttribute("stroke-linecap","round");
  svg.setAttribute("stroke-linejoin","round");
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("stroke-width","3");
  const path=doc.createElementNS(ns,"path");
  path.setAttribute("d",shapes[key]??"");
  svg.append(path);
  return svg;
}
