import { watchDebrief } from "../firstWatch";
import { applyTheme } from "../theme/applyTheme";
import { createButton, createPanel } from "../theme/widgets";
import { EMBLEMS, emblemIcon } from "../../render/age1/emblems";
import {
  duelInsight, isHearthDuel, matchClock, nearestSample, populationChart, sampleTime,
  statNumber, type PopulationChart,
} from "./hearthReport";
import type { ThemeEraId } from "../theme/types";
import type { ScreenMount, StatsEvents, StatsRow, StatsScreenData } from "./types";
import "./hearthReport.css";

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
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.dataset.testid = "stats-title";
    title.textContent = this.data.title;
    const match=this.events.onRematch!==undefined;
    const duel = match && this.era === "ancient" && isHearthDuel(this.data);
    const actions = this.doc.createElement("div");
    actions.className = "lm-screen-actions";
    const cont=createButton(this.doc,match?"Main menu":"Continue",{primary:!match,testId:"stats-continue"});
    cont.addEventListener("click", () => this.events.onContinue());
    actions.append(cont);
    if(match){
      const again=createButton(this.doc,"Rematch",{primary:true,testId:"stats-rematch"});
      again.addEventListener("click",()=>this.events.onRematch?.());
      if (!duel) actions.append(again);
      if(this.events.onReplay){
        const replay=createButton(this.doc,"Watch replay",{testId:"stats-replay"});
        replay.addEventListener("click",this.events.onReplay);
        actions.append(replay);
      }
      if(this.events.onNewMap){
        const fresh=createButton(this.doc,"New map",{testId:"stats-new-map"});
        fresh.title="Keep these match settings and generate a different map";
        fresh.addEventListener("click",this.events.onNewMap);
        if (duel) cont.after(fresh);
        else actions.append(fresh);
      }
      if (duel) actions.append(again);
    }
    if (duel) this.mountDuel(screen, title, actions);
    else this.mountTables(screen, title, actions, match);
    host.append(screen);
    this.root = screen;
  }

  private mountTables(screen: HTMLElement, title: HTMLElement, actions: HTMLElement, match: boolean): void {
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner";
    const sub = this.doc.createElement("p");
    sub.textContent = match
      ? [this.data.conclusion,"Match time  " + this.data.durationLabel].filter(Boolean).join("  ·  ")
      : this.data.durationLabel;
    inner.append(title,sub,actions);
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
  }

  private element<K extends keyof HTMLElementTagNameMap>(tag: K, name = "", text = "") {
    const node = this.doc.createElement(tag);
    if (name) node.className = name;
    if (text) node.textContent = text;
    return node;
  }

  private art(id: string) {
    const img = this.element("img");
    img.alt = "";
    img.draggable = false;
    img.src = import.meta.env.BASE_URL + "assets/age1/portraits/" + id + ".webp";
    return img;
  }

  private mountDuel(screen: HTMLElement, title: HTMLElement, actions: HTMLElement) {
    screen.classList.add("lm-hearth-report");
    screen.style.setProperty("--lm-valley", 'url("' + import.meta.env.BASE_URL + 'assets/age1/valley.webp?v=5")');
    const page = this.element("article", "hr-sheet");
    const scroll = this.element("div", "hr-scroll");
    const banner = this.element("header", "hr-banner");
    const result = this.element("div", "hr-result");
    const time = this.element("p", "", "Hearth Age  ·  " + this.data.durationLabel);
    time.title = "Match time";
    result.append(time, title);
    if (this.data.conclusion) result.append(this.element("p", "", this.data.conclusion));
    banner.append(this.standard(0), result, this.standard(1));

    const overview = this.element("div", "hr-split hr-overview");
    const chart = populationChart(this.data);
    const note = duelInsight(this.data, chart);
    const advice = this.element("section", "hr-insight");
    advice.dataset.testid = "stats-insight";
    const text = this.element("div");
    text.append(this.element("h2", "", note.heading), this.element("p", "", note.evidence),
      this.element("p", "", note.advice));
    if(this.data.prologue)watchDebrief(advice,this.data.prologue,this.data.outcome==="victory");
    else advice.append(text, this.art(note.portrait));
    overview.append(this.timeline(chart, this.data.prologue ? undefined : note.interval), advice);

    const tables = this.element("div", "hr-split hr-ledger");
    tables.append(this.forces(), this.resources(note.resource));
    scroll.append(banner, overview, tables);
    page.append(scroll, actions);
    screen.append(page);
  }

  private standard(index: number) {
    const name = this.element("div", index ? "hr-side hr-rival" : "hr-side hr-you");
    const sigil = this.element("span", "hr-standard");
    const civ = this.data.civilizationIds?.[index];
    if (civ && EMBLEMS[civ]) sigil.append(emblemIcon(this.doc, civ));
    const status = this.data.military.find(r => r.label === "Status")?.values[index];
    const label = this.element("div");
    label.append(this.element("strong", "", this.data.players[index]),
      this.element("small", "", [(index ? "Rival" : "You"), status].filter(Boolean).join("  ·  ")));
    name.append(sigil, label);
    return name;
  }

  private headings(row: HTMLTableRowElement) {
    row.append(this.element("th", "hr-you", "You"), this.element("th", "hr-rival", "Rival"));
  }

  private forces() {
    const table = this.element("table", "hr-forces");
    table.setAttribute("aria-label", "Village and military");
    const head = table.createTHead().insertRow();
    head.append(this.element("th", "", "Village & forces"));
    this.headings(head);
    const rows = table.createTBody();
    const resources = new Set(this.data.score.map(r => r.label));
    for (const stat of [...this.data.military, ...this.data.economy, ...this.data.tech]) {
      if (stat.label === "Status" || stat.label === "Age" || resources.has(stat.label)) continue;
      const row = rows.insertRow();
      row.append(this.element("th", "", stat.label));
      for (const value of stat.values) row.insertCell().textContent = statNumber(value);
    }
    return table;
  }

  private resources(highlight?: string) {
    const table = this.element("table", "hr-resources");
    table.setAttribute("aria-label", "Resources delivered and final stockpile");
    const receipts = this.element("colgroup");
    receipts.append(this.element("col", "hr-material"), this.element("col"), this.element("col"));
    const stockpiles = this.element("colgroup");
    stockpiles.span = 2;
    table.append(receipts, stockpiles);
    const thead = table.createTHead();
    const groups = thead.insertRow();
    for (const label of ["Resources delivered", "Stockpile"]) {
      const group = this.element("th", "", label);
      group.colSpan = label === "Stockpile" ? 2 : 3;
      group.scope = "colgroup";
      groups.append(group);
    }
    const head = thead.insertRow();
    head.append(this.element("th", "", "Resource"));
    this.headings(head);
    this.headings(head);
    const body = table.createTBody();
    for (const delivered of this.data.score) {
      const stock = this.data.economy.find(r => r.label === delivered.label)!;
      const row = body.insertRow();
      if (highlight === delivered.label) row.classList.add("hr-emphasis");
      const label = this.element("th", "", delivered.label);
      const id = delivered.label.toLowerCase();
      if (/^(food|water|wood|stone|gold|copper)$/.test(id)) label.prepend(this.art(id));
      row.append(label);
      for (const value of [...delivered.values, ...stock.values]) row.insertCell().textContent = statNumber(value);
    }
    return table;
  }

  private timeline(chart: PopulationChart, interval?: [number, number]) {
    const section = this.element("section", "hr-history");
    const header = this.element("div", "hr-readout");
    const time = this.element("time");
    header.append(this.element("h2", "", "Population"), time);
    section.append(header);
    const plot = this.element("div", "hr-plot");
    plot.dataset.testid = "stats-timeline";
    section.append(plot);
    if (chart.last < 0) {
      plot.textContent = "No population samples";
      return section;
    }
    const x = (index: number) => chart.last ? (sampleTime(chart, index) - chart.start) / (chart.end - chart.start) : 0.5;
    const y = (value: number) => 1 - value / chart.ceiling;
    const svg = this.doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 1000 100");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    if (interval) {
      const band = this.element("span", "hr-band");
      band.style.left = 100 * x(interval[0]) + "%";
      band.style.width = 100 * (x(interval[1]) - x(interval[0])) + "%";
      plot.append(band);
    }
    const cursor = this.element("span", "hr-cursor");
    plot.append(svg, cursor);
    for (const value of [0, chart.ceiling / 2, chart.ceiling]) {
      const axis = this.element("span", "hr-y", String(value));
      axis.style.top = 100 * y(value) + "%";
      plot.append(axis);
    }
    const labels = this.element("div", "hr-times");
    if (chart.last > 0) {
      labels.append(this.element("span", "", matchClock(chart.start)));
      if (chart.last > 3) labels.append(this.element("span", "", matchClock((chart.start + chart.end) / 2)));
      labels.append(this.element("span", "", matchClock(chart.end, chart.last === 1)));
    }
    section.append(labels);

    const traces = chart.series.map((series, side) => {
      const label = chart.series.length === 1 ? "Total" : (side ? "Rival" : "You");
      const color = chart.series.length === 1 ? "hr-both" : (side ? "hr-rival" : "hr-you");
      const key = this.element("span", color, label + " ");
      const value = this.element("b");
      key.append(value);
      header.append(key);
      // Preserve step changes at sample times. Skip long stretches of unchanged values.
      let d = "M" + (1000 * x(0)) + " " + (100 * y(series[0]!));
      for (let i = 1; i < series.length; i++) {
        if (series[i] !== series[i - 1]) d += "H" + (1000 * x(i)) + "V" + (100 * y(series[i]!));
      }
      if (chart.last) d += "H1000";
      const line = this.doc.createElementNS(svg.namespaceURI!, "path");
      line.setAttribute("class", color);
      line.setAttribute("d", d);
      svg.append(line);
      const dot = this.element("span", "hr-dot " + color);
      cursor.append(dot);
      return { dot, label, value, series };
    });
    let selected = -1;
    const select = (index: number) => {
      if (selected === index) return;
      selected = index;
      const seconds = sampleTime(chart, index);
      time.textContent = matchClock(seconds, true);
      cursor.style.left = (100 * x(index)) + "%";
      const reading = [time.textContent];
      for (const { value, dot, label, series } of traces) {
        const people = series[index]!;
        dot.style.top = 100 * y(people) + "%";
        value.textContent = String(people);
        reading.push(label + " " + people);
      }
      if (chart.last > 0) {
        plot.setAttribute("aria-valuenow", String(index));
        plot.setAttribute("aria-valuetext", reading.join(", "));
      }
    };
    if (chart.last > 0) {
      plot.tabIndex = 0;
      plot.title = "Drag or use the arrow keys to inspect population over time";
      plot.setAttribute("role", "slider");
      plot.setAttribute("aria-label", "Population over time");
      plot.setAttribute("aria-valuemin", "0");
      plot.setAttribute("aria-valuemax", String(chart.last));
      const inspect = (event: PointerEvent) => {
        const bounds = plot.getBoundingClientRect();
        select(nearestSample(chart, (event.clientX - bounds.left) / bounds.width));
      };
      plot.addEventListener("pointerdown", event => {
        plot.setPointerCapture(event.pointerId);
        inspect(event);
      });
      plot.addEventListener("pointermove", inspect);
      plot.addEventListener("pointerleave", event => { if (event.pointerType === "mouse") select(chart.last); });
      plot.addEventListener("keydown", event => {
        const keys: Record<string, number> = {
          ArrowRight: selected + 1, ArrowUp: selected + 1, ArrowLeft: selected - 1, ArrowDown: selected - 1,
          PageUp: selected + 30, PageDown: selected - 30, Home: 0, End: chart.last,
        };
        if (!Object.hasOwn(keys, event.key)) return;
        event.preventDefault();
        select(Math.max(0, Math.min(chart.last, keys[event.key]!)));
      });
    }
    select(chart.last);
    return section;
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
