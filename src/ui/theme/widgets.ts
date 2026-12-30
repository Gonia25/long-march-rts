/**
 * HUD chrome widgets for later GameHUD adoption.
 * Labels and resource lists are passed in from data — never hardcoded gameplay values.
 */

import { applyFrameDecoration } from "./frames";
import { createIdleCivilianIcon, createIdleMilitaryIcon, createResourceIcon } from "./icons";
import type { ResourceIconDef, ThemeEraId } from "./types";

export interface ResourceStockView {
  id: string;
  name: string;
  colorHex: string;
  amount: number;
  incomePerMin: number;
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
    rate.textContent = `+${stock.incomePerMin}/min`;
    cell.append(amount, rate);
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
    btn.addEventListener("click", () => {
      for (const other of bar.querySelectorAll("button")) {
        other.dataset.active = other === btn ? "true" : "false";
      }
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
  btn.addEventListener("click", () => {
    btn.dataset.armed = btn.dataset.armed === "true" ? "false" : "true";
  });
  return btn;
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

export function attachTooltip(target: HTMLElement, text: string): void {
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
    tip.textContent = text;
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
