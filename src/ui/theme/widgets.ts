/**
 * HUD chrome widgets for later GameHUD adoption.
 * Labels and resource lists are passed in from data — never hardcoded gameplay values.
 */

import { applyFrameDecoration } from "./frames";
import { createIdleCivilianIcon, createIdleMilitaryIcon, createResourceIcon } from "./icons";
import { bindButtonSounds, emitUiSound } from "./sound";
import type { ResourceIconDef, ThemeEraId } from "./types";

export interface ResourceStockView {
  id: string;
  name: string;
  colorHex: string;
  amount: number;
  incomePerMin?: number;
}

export interface CommandStatView {
  label: string;
  value: string;
}

export interface CommandActionView {
  id: string;
  label: string;
}

export interface CommandConsoleView {
  unitName: string;
  unitClass: string;
  hp: number;
  hpMax: number;
  stats: readonly CommandStatView[];
  commands: readonly CommandActionView[];
}

function paintPortrait(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  const s = canvas.width;
  const u = s / 128;
  ctx.save();
  ctx.scale(u, u);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#7a5a3a");
  g.addColorStop(0.42, "#3a2818");
  g.addColorStop(1, "#120e0a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(36, 64, 42, 0.42)";
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.quadraticCurveTo(28, 52, 64, 66);
  ctx.quadraticCurveTo(102, 50, 128, 72);
  ctx.lineTo(128, 128);
  ctx.lineTo(0, 128);
  ctx.fill();
  ctx.fillStyle = "rgba(70, 96, 48, 0.28)";
  ctx.beginPath();
  ctx.moveTo(0, 92);
  ctx.quadraticCurveTo(40, 78, 78, 90);
  ctx.quadraticCurveTo(108, 80, 128, 94);
  ctx.lineTo(128, 128);
  ctx.lineTo(0, 128);
  ctx.fill();
  const rim = ctx.createRadialGradient(86, 34, 4, 64, 58, 78);
  rim.addColorStop(0, "rgba(255,220,150,0.38)");
  rim.addColorStop(1, "transparent");
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = "#5a241c";
  ctx.beginPath();
  ctx.moveTo(4, 128);
  ctx.quadraticCurveTo(36, 74, 64, 84);
  ctx.quadraticCurveTo(96, 74, 124, 128);
  ctx.fill();
  ctx.fillStyle = "#8a3a2c";
  ctx.beginPath();
  ctx.moveTo(26, 128);
  ctx.quadraticCurveTo(64, 90, 102, 128);
  ctx.fill();
  ctx.fillStyle = "#c4a46a";
  ctx.fillRect(56, 94, 16, 30);
  ctx.fillStyle = "#d4af37";
  ctx.beginPath();
  ctx.moveTo(64, 100);
  ctx.lineTo(76, 114);
  ctx.lineTo(64, 126);
  ctx.lineTo(52, 114);
  ctx.fill();

  const skin = ctx.createRadialGradient(74, 48, 6, 64, 58, 34);
  skin.addColorStop(0, "#e2c09a");
  skin.addColorStop(0.55, "#c49a6c");
  skin.addColorStop(1, "#8a5a38");
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(64, 56, 25, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3a2414";
  ctx.beginPath();
  ctx.ellipse(64, 34, 27, 16, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6a4a28";
  ctx.beginPath();
  ctx.moveTo(38, 42);
  ctx.quadraticCurveTo(64, 14, 90, 42);
  ctx.lineTo(86, 48);
  ctx.quadraticCurveTo(64, 28, 42, 48);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(59, 24, 10, 9);
  ctx.fillStyle = "#2a180c";
  ctx.beginPath();
  ctx.ellipse(41, 54, 6, 13, 0.3, 0, Math.PI * 2);
  ctx.ellipse(87, 54, 6, 13, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f4efe4";
  ctx.beginPath();
  ctx.ellipse(53, 56, 5.2, 3.3, 0, 0, Math.PI * 2);
  ctx.ellipse(75, 56, 5.2, 3.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a4a38";
  ctx.beginPath();
  ctx.arc(54, 56, 2.2, 0, Math.PI * 2);
  ctx.arc(76, 56, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a120c";
  ctx.beginPath();
  ctx.arc(54.4, 56, 1.05, 0, Math.PI * 2);
  ctx.arc(76.4, 56, 1.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillRect(55.2, 54.6, 1.2, 1.2);
  ctx.fillRect(77.2, 54.6, 1.2, 1.2);
  ctx.strokeStyle = "#5a3820";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(46, 50);
  ctx.quadraticCurveTo(53, 46.5, 60, 50);
  ctx.moveTo(68, 50);
  ctx.quadraticCurveTo(75, 46.5, 82, 50);
  ctx.stroke();
  ctx.strokeStyle = "#8a5a38";
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.quadraticCurveTo(61.5, 67, 66.5, 69);
  ctx.stroke();
  ctx.fillStyle = "#6a4030";
  ctx.beginPath();
  ctx.ellipse(64, 78, 14, 8, 0, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = "#7a4030";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(55, 74);
  ctx.quadraticCurveTo(64, 79, 74, 73);
  ctx.stroke();
  ctx.fillStyle = "rgba(180, 90, 60, 0.28)";
  ctx.beginPath();
  ctx.ellipse(48, 66, 5, 3, 0, 0, Math.PI * 2);
  ctx.ellipse(80, 66, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 2.4;
  ctx.strokeRect(3, 3, 122, 122);
  ctx.strokeStyle = "#6a5420";
  ctx.lineWidth = 1;
  ctx.strokeRect(7, 7, 114, 114);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(3, 3, 12, 3);
  ctx.fillRect(3, 3, 3, 12);
  ctx.fillRect(113, 3, 12, 3);
  ctx.fillRect(122, 3, 3, 12);
  ctx.fillRect(3, 122, 12, 3);
  ctx.fillRect(3, 113, 3, 12);
  ctx.fillRect(113, 122, 12, 3);
  ctx.fillRect(122, 113, 3, 12);
  ctx.restore();
}

export function createButton(
  doc: Document,
  label: string,
  options: { primary?: boolean; danger?: boolean; ghost?: boolean; testId?: string; disabled?: boolean } = {},
): HTMLButtonElement {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "lm-btn";
  if (options.primary === true) btn.classList.add("lm-btn-primary");
  if (options.danger === true) btn.classList.add("lm-btn-danger");
  if (options.ghost === true) btn.classList.add("lm-btn-ghost");
  btn.textContent = label;
  if (options.testId !== undefined) btn.dataset.testid = options.testId;
  if (options.disabled === true) btn.disabled = true;
  bindButtonSounds(btn, options.testId);
  return btn;
}

export function createPanel(doc: Document, era: ThemeEraId, className = ""): HTMLElement {
  const panel = doc.createElement("div");
  applyFrameDecoration(panel, era);
  for (const token of className.split(/\s+/)) {
    if (token.length > 0) panel.classList.add(token);
  }
  return panel;
}

export function createResourceBar(doc: Document, stocks: readonly ResourceStockView[]): HTMLElement {
  const bar = doc.createElement("div");
  bar.className = "lm-resbar";
  bar.dataset.testid = "theme-resource-bar";
  for (const stock of stocks) {
    const cell = doc.createElement("div");
    cell.className = "lm-res";
    cell.dataset.testid = `theme-res-${stock.id}`;
    const iconDef: ResourceIconDef = { id: stock.id, name: stock.name, colorHex: stock.colorHex };
    cell.append(createResourceIcon(doc, iconDef));
    cell.title = stock.name;
    const amount = doc.createElement("b");
    amount.textContent = String(stock.amount);
    const rate = doc.createElement("small");
    cell.append(amount);
    if (stock.incomePerMin !== undefined) {
      rate.textContent = `+${stock.incomePerMin}/min`;
      cell.append(rate);
    }
    bar.append(cell);
  }
  return bar;
}

export function createIdleCounter(
  doc: Document,
  kind: "civilian" | "military",
  count: number,
): HTMLButtonElement {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "lm-idle";
  btn.dataset.testid = kind === "civilian" ? "theme-idle-civ" : "theme-idle-mil";
  btn.append(kind === "civilian" ? createIdleCivilianIcon(doc) : createIdleMilitaryIcon(doc));
  const badge = doc.createElement("span");
  badge.className = "lm-idle-badge";
  badge.dataset.testid = kind === "civilian" ? "theme-idle-civ-count" : "theme-idle-mil-count";
  badge.textContent = String(count);
  btn.append(badge);
  btn.title = kind === "civilian" ? "Idle civilians" : "Idle military";
  bindButtonSounds(btn, btn.dataset.testid);
  return btn;
}

export function createMinimapFrame(doc: Document, canvas?: HTMLCanvasElement): HTMLElement {
  const frame = doc.createElement("div");
  frame.className = "lm-minimap-frame";
  frame.dataset.testid = "theme-minimap-frame";
  if (canvas !== undefined) {
    frame.append(canvas);
  } else {
    const slot = doc.createElement("div");
    slot.className = "lm-minimap-slot";
    slot.dataset.testid = "theme-minimap-slot";
    frame.append(slot);
  }
  return frame;
}

export function createFilterBar(
  doc: Document,
  toggles: readonly string[],
  active: string,
  onChange?: (value: string) => void,
): HTMLElement {
  const bar = doc.createElement("div");
  bar.className = "lm-filter";
  bar.dataset.testid = "theme-filter-bar";
  for (const toggle of toggles) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.textContent = toggle;
    btn.dataset.filter = toggle;
    btn.dataset.testid = `theme-filter-${toggle.toLowerCase()}`;
    btn.dataset.active = toggle === active ? "true" : "false";
    bindButtonSounds(btn, btn.dataset.testid);
    btn.addEventListener("click", () => {
      for (const other of bar.querySelectorAll("button")) {
        other.dataset.active = other === btn ? "true" : "false";
      }
      emitUiSound(btn, "toggle", toggle);
      onChange?.(toggle);
    });
    bar.append(btn);
  }
  return bar;
}

export function createAttackMoveButton(doc: Document, label: string, armed = false): HTMLButtonElement {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "lm-attack";
  btn.dataset.testid = "theme-attack-move";
  btn.dataset.armed = armed ? "true" : "false";
  btn.title = "Attack-move";
  btn.textContent = label;
  btn.setAttribute("aria-label", "Attack-move");
  bindButtonSounds(btn, "theme-attack-move");
  btn.addEventListener("click", () => {
    btn.dataset.armed = btn.dataset.armed === "true" ? "false" : "true";
  });
  return btn;
}

export function createCommandConsole(doc: Document, era: ThemeEraId, view: CommandConsoleView): HTMLElement {
  const wrap = createPanel(doc, era, "lm-hud-portrait");
  wrap.dataset.testid = "theme-command-console";
  const art = doc.createElement("div");
  art.className = "lm-hud-portrait-art";
  const bust = doc.createElement("canvas");
  bust.width = 192;
  bust.height = 192;
  paintPortrait(bust);
  art.append(bust);
  const body = doc.createElement("div");
  const title = doc.createElement("h2");
  title.className = "lm-display";
  title.textContent = view.unitName;
  const klass = doc.createElement("p");
  klass.textContent = view.unitClass;
  const hp = doc.createElement("div");
  hp.className = "lm-hud-hp";
  const fill = doc.createElement("span");
  const ratio = view.hpMax > 0 ? Math.max(0, Math.min(1, view.hp / view.hpMax)) : 0;
  fill.style.width = `${Math.round(ratio * 100)}%`;
  hp.append(fill);
  const stats = doc.createElement("dl");
  stats.className = "lm-hud-stats";
  for (const stat of view.stats) {
    const dt = doc.createElement("dt");
    dt.textContent = stat.label;
    const dd = doc.createElement("dd");
    dd.textContent = stat.value;
    stats.append(dt, dd);
  }
  body.append(title, klass, hp, stats);
  wrap.append(art, body);
  return wrap;
}

export function createCommandGrid(doc: Document, era: ThemeEraId, commands: readonly CommandActionView[]): HTMLElement {
  const grid = createPanel(doc, era, "lm-hud-cmds");
  grid.dataset.testid = "theme-command-grid";
  for (const command of commands) {
    const btn = createButton(doc, command.label, { testId: `theme-cmd-${command.id}` });
    const icon = doc.createElement("span");
    icon.className = "lm-cmd-icon";
    icon.dataset.cmd = command.id;
    icon.setAttribute("aria-hidden", "true");
    btn.prepend(icon);
    grid.append(btn);
  }
  return grid;
}

export function createEraBanner(doc: Document, era: ThemeEraId, title: string, detail: string): HTMLElement {
  const banner = createPanel(doc, era, "lm-banner");
  banner.dataset.testid = "theme-era-banner";
  const h = doc.createElement("h2");
  h.className = "lm-display";
  h.textContent = title;
  const p = doc.createElement("p");
  p.textContent = detail;
  banner.append(h, p);
  return banner;
}

export function createEndScreen(
  doc: Document,
  era: ThemeEraId,
  kind: "victory" | "defeat",
  title: string,
  detail: string,
): HTMLElement {
  const wrap = doc.createElement("div");
  wrap.className = "lm-end";
  wrap.dataset.testid = kind === "victory" ? "theme-victory" : "theme-defeat";
  const card = createPanel(doc, era, "lm-end-card");
  const h = doc.createElement("h1");
  h.className = "lm-display";
  h.textContent = title;
  const p = doc.createElement("p");
  p.textContent = detail;
  const actions = doc.createElement("div");
  actions.className = "lm-end-actions";
  actions.append(createButton(doc, "Continue", { primary: true, testId: "theme-end-continue" }));
  card.append(h, p, actions);
  wrap.append(card);
  return wrap;
}

export function createLoadingScreen(doc: Document, era: ThemeEraId, title: string, progress01: number): HTMLElement {
  const wrap = doc.createElement("div");
  wrap.className = "lm-loading";
  wrap.dataset.testid = "theme-loading";
  const card = createPanel(doc, era, "lm-loading-card");
  const h = doc.createElement("h1");
  h.className = "lm-display";
  h.textContent = title;
  const p = doc.createElement("p");
  p.textContent = "Preparing the march…";
  const track = doc.createElement("div");
  track.className = "lm-progress";
  const fill = doc.createElement("span");
  fill.dataset.testid = "theme-loading-fill";
  fill.style.width = `${Math.round(Math.min(1, Math.max(0, progress01)) * 100)}%`;
  track.append(fill);
  card.append(h, p, track);
  wrap.append(card);
  return wrap;
}

export function createToastHost(doc: Document): HTMLElement {
  const host = doc.createElement("div");
  host.className = "lm-toasts";
  host.dataset.testid = "theme-toasts";
  return host;
}

export function pushToast(host: HTMLElement, message: string): void {
  const toast = host.ownerDocument.createElement("div");
  toast.className = "lm-toast";
  toast.textContent = message;
  host.append(toast);
}

export function attachTooltip(target: HTMLElement, text: string | (() => string)): void {
  const doc = target.ownerDocument;
  let tip = doc.querySelector<HTMLElement>(".lm-tooltip");
  if (tip === null) {
    tip = doc.createElement("div");
    tip.className = "lm-tooltip";
    tip.hidden = true;
    doc.body.append(tip);
  }
  const show = (ev: PointerEvent): void => {
    if (tip === null) return;
    tip.hidden = false;
    tip.replaceChildren();
    const resolved = typeof text === "function" ? text() : text;
    const lines = resolved.split("\n");
    lines.forEach((line, i) => {
      if (i === 0) {
        const strong = doc.createElement("strong");
        strong.textContent = line;
        tip?.append(strong);
      } else {
        const span = doc.createElement("span");
        span.textContent = line;
        span.style.display = "block";
        tip?.append(span);
      }
    });
    tip.style.left = `${ev.clientX + 12}px`;
    tip.style.top = `${ev.clientY + 12}px`;
  };
  const hide = (): void => {
    if (tip !== null) tip.hidden = true;
  };
  target.addEventListener("pointerenter", show);
  target.addEventListener("pointermove", show);
  target.addEventListener("pointerleave", hide);
}
