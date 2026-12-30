import type { DataRegistry } from "../sim/data/registry";
import type { InputWorldView } from "../input/types";
import type { Exploration, MapPoint } from "../input/exploration";
import { isHerdSite } from "../sim/world/siteDisplay";

export function minimapNormFromEvent(canvas: HTMLCanvasElement, ev: PointerEvent): MapPoint {
  const rect = canvas.getBoundingClientRect();
  const x = rect.width === 0 ? 0 : (ev.clientX - rect.left) / rect.width;
  const y = rect.height === 0 ? 0 : (ev.clientY - rect.top) / rect.height;
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
}

interface MiniAtlas {
  surface: HTMLCanvasElement;
  brush: CanvasRenderingContext2D;
  pixels: ImageData;
  revision: number;
}
const layers = new WeakMap<Exploration, MiniAtlas>();
const palette = [
  [153,139,84], [43,105,159], [88,152,174], [47,90,52], [198,168,103],
] as const;
const stones = ["#ff6751","#75dfff","#91e367","#ebe8dd","#ffda46","#ff9355"];

function getTerrain(ctx: CanvasRenderingContext2D, map: Exploration): HTMLCanvasElement | null {
  let a = layers.get(map);
  const w = map.width, h = map.height;
  if (!a) {
    const surface = ctx.canvas.ownerDocument.createElement("canvas");
    surface.width = w;
    surface.height = h;
    const brush = surface.getContext("2d");
    if (!brush) return null;
    a = { surface, brush, pixels: brush.createImageData(w,h), revision: -1 };
    layers.set(map, a);
  }
  if (a.revision === map.revision) return a.surface;
  const d = a.pixels.data;
  for (let i=0; i<w*h; i++) {
    const light = map.fog?.[i] ?? 2;
    const k = i * 4;
    d[k+3] = 255;
    if (!light) {
      // The uncharted area has only faint survey lines. Never draw unknown terrain.
      const grid = ((i%w)%16 === 0 || Math.floor(i/w)%16 === 0) ? 5 : 0;
      d[k]=20+grid; d[k+1]=29+grid; d[k+2]=25+grid;
    } else {
      const t = map.terrain[i] ?? 0;
      const color = palette[t] ?? palette[0];
      const lift = map.elevation?.[i] ?? 0;
      const ambient = (Math.imul(i+7, 0x194ed563) >>> 28) - 7;
      const shade = (light === 1 ? 0.53 : 1) * (1 + lift*.028);
      const ridge = ((lift - (map.elevation?.[i-w] ?? lift)) * 13 + ambient);
      d[k]=(color[0]+ridge)*shade; d[k+1]=(color[1]+ridge)*shade; d[k+2]=(color[2]+ridge)*shade;
    }
  }
  a.brush.putImageData(a.pixels, 0, 0);
  a.revision=map.revision;
  return a.surface;
}

function heading(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.save();
  ctx.translate(size-15,16);
  ctx.strokeStyle = "#d1b47988";
  ctx.lineWidth = .7;
  ctx.beginPath(); ctx.arc(0,0,6,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9,0); ctx.lineTo(9,0); ctx.moveTo(0,8); ctx.lineTo(0,-10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0,-11); ctx.lineTo(2.6,2); ctx.lineTo(0,0); ctx.lineTo(-2.6,2);
  ctx.fillStyle="#f1ddac"; ctx.fill();
  ctx.restore();
}

export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  width: number, height: number, world: InputWorldView, registry: DataRegistry,
): void {
  const size = ctx.canvas.clientWidth || width;
  const sy = size / Math.max(world.mapHeight,1), sx = size / Math.max(world.mapWidth,1);
  ctx.save();
  ctx.setTransform(width / size, 0, 0, height / size, 0, 0);
  const survey = world.exploration;
  const background = survey ? getTerrain(ctx, survey) : null;
  if (background) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(background,0,0,size,size);
  } else {
    ctx.fillStyle="#141d19"; ctx.fillRect(0,0,size,size);
  }
  const shade=ctx.createRadialGradient(size/2,size/2,size*.31,size/2,size/2,size*.71);
  shade.addColorStop(0,"#00000000");shade.addColorStop(1,"#04040250");
  ctx.fillStyle=shade;ctx.fillRect(0,0,size,size);
  if (survey) {
    for (const site of survey.deposits.values()) {
      // Wood is legible as a forest rather than a cloud of obscuring dots.
      if (site.resourceIndex===2) continue;
      const x = (site.tileX+.5)*sx, y=(site.tileY+.5)*sy;
      const v=survey.fog?.[site.tileY*survey.width+site.tileX] ?? 2;
      if (v===0) continue;
      ctx.globalAlpha=v===1 ? .57 : 1;
      const s = isHerdSite(site.siteKind) ? 1.15 : site.resourceIndex===1 ? 1.05 : 1.85;
      ctx.fillStyle="#1c1b15";ctx.fillRect(x-s-.4,y-s-.4,s*2+.8,s*2+.8);
      ctx.fillStyle=stones[site.resourceIndex] ?? "#e5d8ab";
      ctx.fillRect(x-s,y-s,2*s,2*s);
    }
  } else {
    for (const site of world.resources) {
      if (!site.alive) continue;
      ctx.fillStyle=registry.resources.types.find(r=>r.id===site.resourceId)?.color_hex ?? "#d9c880";
      ctx.fillRect(site.tileX*sx,site.tileY*sy,2,2);
    }
  }
  ctx.globalAlpha=1;
  for (const b of world.buildings) {
    if (!b.alive) continue;
    const n = b.typeId==="home_base" ? 7 : 3.5;
    const x=(b.tileX + (b.typeId==="home_base"?2:1))*sx, y=(b.tileY+(b.typeId==="home_base"?2:1))*sy;
    ctx.fillStyle = b.owner===world.playerId ? "#498fff" : "#fc5244";
    ctx.strokeStyle = b.owner===world.playerId ? "#f5e2a8" : "#522117";
    ctx.lineWidth=1.2;
    ctx.fillRect(x-n/2,y-n/2,n,n); ctx.strokeRect(x-n/2,y-n/2,n,n);
  }
  for(const u of world.entities) {
    if (!u.alive) continue;
    const us=u.owner===world.playerId;
    ctx.fillStyle=us?"#92ddff":"#ff5036";
    ctx.fillRect(u.x*sx-1.25,u.y*sy-1.25,2.5,2.5);
  }
  const recent = survey?.alert;
  if (recent && world.tick - recent.tick < 180) {
    const f = (world.tick - recent.tick)%30/30;
    ctx.beginPath();ctx.arc(recent.x*sx,recent.y*sy,4+12*f,0,Math.PI*2);
    ctx.strokeStyle="#ff4435";ctx.globalAlpha=1-f*.84;ctx.lineWidth=2;ctx.stroke();ctx.globalAlpha=1;
  }
  heading(ctx,size);
  if (world.viewport && world.viewport.length===4) {
    ctx.beginPath();
    for (const p of world.viewport) ctx.lineTo(p.x*sx,p.y*sy);
    ctx.closePath();
    ctx.fillStyle="rgba(255,255,255,.046)";ctx.fill();
    ctx.lineJoin="round";
    ctx.strokeStyle="#10100cc9";ctx.lineWidth=3.25;ctx.stroke();
    ctx.strokeStyle="#fffef3";ctx.lineWidth=1.55;ctx.stroke();
  }
  ctx.restore();
}
