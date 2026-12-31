/**
 * Power Grid bar (Age of Power Plant unlock) and Strategic Silo warning banner.
 * Unlock ages, plant output, and the silo warning duration are parsed from
 * `/data/buildings.json` via DataRegistry — never hardcoded here.
 *
 * Integrator: `mountPowerSiloHud(host, registry)` then `hud.update(state)`.
 */

import type { DataRegistry } from "../sim/data/registry";
import { powerGridFromRegistry, siloFromRegistry } from "../render/era3_4/data";
import type { Era34PowerGridDef, Era34SiloDef } from "../render/era3_4/types";

export const POWER_SILO_HUD_STYLE_ID = "long-march-power-silo-hud";

export interface PowerSiloHudState {
  age: number;
  powerGenerated: number;
  powerUsed: number;
  siloWarningRemainingS: number | null;
  siloOwner?: number;
  wonder?:string;
}

export interface PowerSiloHudView {
  showPowerBar: boolean;
  lowPower: boolean;
  fillRatio: number;
  generated: number;
  used: number;
  unlockAge: number;
  showSiloBanner: boolean;
  siloRemainingS: number;
  siloWarningS: number;
  siloLabel: string;
}

export interface PowerSiloHudOptions {
  registry: DataRegistry;
  document?: Document;
}

const HUD_CSS = `
.lm-ps-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 6;
  font-family: "Palatino Linotype", Palatino, "Times New Roman", serif;
  color: #f3e6d4;
}
.lm-ps-power {
  position: absolute;
  top: calc(3.5rem + env(safe-area-inset-top, 0px));
  padding: 0.2rem 0.44rem;
  background: #20180fd9;
  border-radius: 3px;
  left: calc(0.7rem + env(safe-area-inset-left, 0px));
  display: flex;
  align-items: center;
  gap: 0.4rem;
  pointer-events: none;
}
.lm-ps-power[data-visible="false"],
.lm-ps-banner[data-visible="false"] { display: none; }
.lm-ps-label { font-size: 0.72rem; letter-spacing: 0.04em; }
.lm-ps-track {
  width: 6.2rem;
  height: 0.48rem;
  background: #3a2c22;
  border: 1px solid #d4a054;
  border-radius: 99px;
  overflow: hidden;
}
.lm-ps-fill { display: block; height: 100%; background: #7ec8e3; }
.lm-ps-power[data-low="true"] .lm-ps-fill { background: #e07030; }
.lm-ps-readout { font-variant-numeric: tabular-nums; font-size: 0.72rem; }
.lm-ps-banner {
  position: absolute;
  top: calc(3.5rem + env(safe-area-inset-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  min-width: 16rem;
  padding: 0.45rem 0.9rem;
  background: linear-gradient(180deg, rgba(120, 28, 18, 0.94), rgba(70, 16, 12, 0.9));
  border: 1px solid #f0c419;
  border-radius: 6px;
  text-align: center;
  box-shadow: 0 0 18px rgba(240, 196, 25, 0.35);
}
.lm-ps-banner[data-hold="true"] { background: #20180fe8; border-color: #aa8351; padding: .18rem .6rem; min-width:0; }
.lm-ps-banner strong { display: block; font-size: 0.95rem; }
.lm-ps-banner span { font-variant-numeric: tabular-nums; font-size: 0.8rem; }
`;

export function powerSiloViewFromState(
  state: PowerSiloHudState,
  power: Era34PowerGridDef,
  silo: Era34SiloDef,
): PowerSiloHudView {
  const showPowerBar = state.age >= power.unlockAge;
  const generated = Math.max(0, state.powerGenerated);
  const used = Math.max(0, state.powerUsed);
  const denom = Math.max(generated, 1);
  const remaining = state.siloWarningRemainingS;
  const showSiloBanner = remaining !== null && remaining > 0 && remaining <= silo.warningS;
  return {
    showPowerBar,
    lowPower: showPowerBar && used > generated,
    fillRatio: Math.min(1, used / denom),
    generated,
    used,
    unlockAge: power.unlockAge,
    showSiloBanner,
    siloRemainingS: remaining ?? 0,
    siloWarningS: silo.warningS,
    siloLabel: showSiloBanner
      ? `Strategic Silo launch in ${Math.ceil(remaining ?? 0)}s`
      : "",
  };
}

export class PowerSiloHud {
  private readonly doc: Document;
  private readonly power: Era34PowerGridDef;
  private readonly silo: Era34SiloDef;
  private root: HTMLElement | null = null;
  private powerEl: HTMLElement | null = null;
  private fillEl: HTMLElement | null = null;
  private readoutEl: HTMLElement | null = null;
  private bannerEl: HTMLElement | null = null;
  private bannerTextEl: HTMLElement | null = null;

  constructor(options: PowerSiloHudOptions) {
    this.doc = options.document ?? document;
    this.power = powerGridFromRegistry(options.registry);
    this.silo = siloFromRegistry(options.registry);
  }

  get powerDef(): Era34PowerGridDef {
    return this.power;
  }

  get siloDef(): Era34SiloDef {
    return this.silo;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    this.ensureStyles();
    const root = this.doc.createElement("div");
    root.className = "lm-ps-root";
    root.dataset.testid = "power-silo-hud";

    const power = this.doc.createElement("div");
    power.className = "lm-ps-power";
    power.dataset.testid = "hud-power-grid";
    power.dataset.visible = "false";
    const label = this.doc.createElement("span");
    label.className = "lm-ps-label";
    label.textContent = "Power";
    const track = this.doc.createElement("div");
    track.className = "lm-ps-track";
    const fill = this.doc.createElement("span");
    fill.className = "lm-ps-fill";
    fill.dataset.testid = "hud-power-fill";
    track.append(fill);
    const readout = this.doc.createElement("span");
    readout.className = "lm-ps-readout";
    readout.dataset.testid = "hud-power-readout";
    power.append(label, track, readout);

    const banner = this.doc.createElement("div");
    banner.className = "lm-ps-banner";
    banner.dataset.testid = "hud-silo-banner";
    banner.dataset.visible = "false";
    const title = this.doc.createElement("strong");
    title.textContent = "Strategic Silo";
    const text = this.doc.createElement("span");
    text.dataset.testid = "hud-silo-countdown";
    banner.append(title, text);

    root.append(power, banner);
    host.append(root);
    this.root = root;
    this.powerEl = power;
    this.fillEl = fill;
    this.readoutEl = readout;
    this.bannerEl = banner;
    this.bannerTextEl = text;
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
    this.powerEl = null;
    this.fillEl = null;
    this.readoutEl = null;
    this.bannerEl = null;
    this.bannerTextEl = null;
  }

  update(state: PowerSiloHudState): PowerSiloHudView {
    const view = powerSiloViewFromState(state, this.power, this.silo);
    if (this.powerEl !== null) {
      this.powerEl.dataset.visible = view.showPowerBar ? "true" : "false";
      this.powerEl.dataset.low = view.lowPower ? "true" : "false";
    }
    if (this.fillEl !== null) this.fillEl.style.width = `${Math.round(view.fillRatio * 100)}%`;
    if (this.readoutEl !== null) this.readoutEl.textContent = `${view.used}/${view.generated}`;
    if (this.bannerEl !== null) {
      this.bannerEl.dataset.visible = String(view.showSiloBanner || !!state.wonder);
      this.bannerEl.dataset.hold = String(!view.showSiloBanner && !!state.wonder);
    }
    if (this.bannerTextEl !== null) this.bannerTextEl.textContent = view.showSiloBanner ? view.siloLabel : state.wonder??"";
    return view;
  }

  private ensureStyles(): void {
    if (this.doc.getElementById(POWER_SILO_HUD_STYLE_ID) !== null) return;
    const style = this.doc.createElement("style");
    style.id = POWER_SILO_HUD_STYLE_ID;
    style.textContent = HUD_CSS;
    this.doc.head.append(style);
  }
}

export function mountPowerSiloHud(host: HTMLElement, registry: DataRegistry, documentRef?: Document): PowerSiloHud {
  const hud = new PowerSiloHud(documentRef === undefined ? { registry } : { registry, document: documentRef });
  hud.mount(host);
  return hud;
}
