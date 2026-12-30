import { applyTheme } from "../theme/applyTheme";
import { createButton, createPanel } from "../theme/widgets";
import type { ThemeEraId } from "../theme/types";
import type { ScreenMount, StatsEvents, StatsRow, StatsScreenData } from "./types";

export class StatsScreen implements ScreenMount {
  private readonly data: StatsScreenData;
  private readonly events: StatsEvents;
  private readonly doc: Document;
  private readonly era: ThemeEraId;
  private root: HTMLElement | null = null;

  constructor(data: StatsScreenData, events: StatsEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.data = data;
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen lm-stats";
    screen.dataset.testid = "screen-stats";
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner";
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.dataset.testid = "stats-title";
    title.textContent = this.data.title;
    const sub = this.doc.createElement("p");
    const match=this.events.onRematch!==undefined;
    sub.textContent = match
      ? [this.data.conclusion,"Match time  " + this.data.durationLabel].filter(Boolean).join("  ·  ")
      : this.data.durationLabel;
    inner.append(title,sub);
    const actions = this.doc.createElement("div");
    actions.className = "lm-screen-actions";
    const cont=createButton(this.doc,match?"Main menu":"Continue",{primary:!match,testId:"stats-continue"});
    cont.addEventListener("click", () => this.events.onContinue());
    actions.append(cont);
    if(match){
      const again=createButton(this.doc,"Rematch",{primary:true,testId:"stats-rematch"});
      again.addEventListener("click",()=>this.events.onRematch?.());
      actions.append(again);
      if(this.events.onNewMap){
        const fresh=createButton(this.doc,"New map",{testId:"stats-new-map"});
        fresh.title="Keep these match settings and generate a different map";
        fresh.addEventListener("click",this.events.onNewMap);
        actions.append(fresh);
      }
    }
    inner.append(actions);
    const sparkHost = createPanel(this.doc, this.era);
    const canvas = this.doc.createElement("canvas");
    canvas.className = "lm-spark";
    canvas.dataset.testid = "stats-timeline";
    canvas.width = 640;
    canvas.height = 88;
    const caption=this.doc.createElement("div");
    caption.textContent=match ? "Total population over time" : "Timeline";
    sparkHost.append(caption,canvas);
    inner.append(sparkHost);
    drawSpark(canvas, this.data.timeline);

    const grid = this.doc.createElement("div");
    grid.className = "lm-stats-grid";
    grid.append(
      this.table("Military", this.data.military),
      this.table(match?"Stockpile":"Economy", this.data.economy),
      this.table("Technology", this.data.tech),
      this.table(match?"Resources delivered":"Score", this.data.score),
    );
    inner.append(grid);

    screen.append(inner);
    host.append(screen);
    this.root = screen;
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
  }

  private table(title: string, rows: readonly StatsRow[]): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const h = this.doc.createElement("h2");
    h.textContent = title;
    const table = this.doc.createElement("table");
    table.className = "lm-table";
    const head = this.doc.createElement("tr");
    const corner = this.doc.createElement("th");
    corner.textContent = "";
    head.append(corner);
    for (const [index,player] of this.data.players.entries()) {
      const th = this.doc.createElement("th");
      th.textContent = !this.events.onRematch ? player : index===0 ? "You" : player;
      th.title=player;
      if(index===0) th.className="lm-local-player";
      head.append(th);
    }
    table.append(head);
    for (const row of rows) {
      const tr = this.doc.createElement("tr");
      const label = this.doc.createElement("td");
      label.textContent = row.label;
      tr.append(label);
      for (const value of row.values) {
        const td = this.doc.createElement("td");
        td.textContent = value;
        tr.append(td);
      }
      table.append(tr);
    }
    panel.append(h, table);
    return panel;
  }
}

function drawSpark(canvas: HTMLCanvasElement, series: readonly number[]): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null || series.length === 0) return;
  const max = Math.max(...series, 1);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(212, 175, 55, 0.18)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const y = (canvas.height / 4) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
  ctx.beginPath();
  series.forEach((value, i) => {
    const x = (i / Math.max(1, series.length - 1)) * (canvas.width - 8) + 4;
    const y = canvas.height - 6 - (value / max) * (canvas.height - 12);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(canvas.width - 4, canvas.height - 4);
  ctx.lineTo(4, canvas.height - 4);
  ctx.closePath();
  ctx.fillStyle = "rgba(212, 175, 55, 0.18)";
  ctx.fill();
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  series.forEach((value, i) => {
    const x = (i / Math.max(1, series.length - 1)) * (canvas.width - 8) + 4;
    const y = canvas.height - 6 - (value / max) * (canvas.height - 12);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}
