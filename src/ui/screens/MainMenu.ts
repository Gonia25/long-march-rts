import { applyTheme, setThemeEra } from "../theme/applyTheme";
import { applyFrameDecoration } from "../theme/frames";
import { createButton } from "../theme/widgets";
import type { ThemeEraId } from "../theme/types";
import { createMenuBackdrop, type MenuBackdrop } from "./menuBackdrop";
import type { MainMenuAction, MainMenuEvents, ScreenMount } from "./types";

const ACTIONS: Array<{ id: MainMenuAction; label: string }> = [
  { id: "skirmish", label: "Skirmish" },
  { id: "campaign", label: "Campaign" },
  { id: "tutorial", label: "Tutorial" },
  { id: "multiplayer", label: "Multiplayer" },
  { id: "mapEditor", label: "Map Editor" },
  { id: "options", label: "Options" },
  { id: "credits", label: "Credits" },
];

export class MainMenuScreen implements ScreenMount {
  private readonly events: MainMenuEvents;
  private readonly doc: Document;
  private root: HTMLElement | null = null;
  private backdrop: MenuBackdrop | null = null;
  private era: ThemeEraId;
  private chip: HTMLElement | null = null;
  private brand: HTMLElement | null = null;

  constructor(events: MainMenuEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era, root: host.classList.contains("lm-theme") ? host : this.doc.documentElement });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen lm-menu-screen";
    screen.dataset.testid = "screen-main-menu";

    const diorama = this.doc.createElement("div");
    diorama.className = "lm-menu-diorama";
    this.backdrop = createMenuBackdrop(this.doc, this.era);
    this.chip = this.doc.createElement("div");
    this.chip.className = "lm-era-chip";
    this.chip.dataset.testid = "menu-era-chip";
    this.chip.textContent = this.era;
    this.backdrop.canvas.addEventListener("lm-era", ((ev: CustomEvent<ThemeEraId>) => {
      this.setEra(ev.detail);
    }) as EventListener);
    diorama.append(this.backdrop.canvas, this.chip);

    const overlay = this.doc.createElement("div");
    overlay.className = "lm-menu-overlay";
    const brand = this.doc.createElement("div");
    brand.className = "lm-menu-brand lm-panel";
    applyFrameDecoration(brand, this.era);
    this.brand = brand;
    const wrap = this.doc.createElement("div");
    wrap.className = "lm-logo-wrap";
    const logo = this.doc.createElement("h1");
    logo.className = "lm-logo lm-display";
    logo.dataset.testid = "menu-title";
    logo.textContent = "Long March";
    const shine = this.doc.createElement("span");
    shine.className = "lm-logo-shine";
    wrap.append(logo, shine);
    const rule = this.doc.createElement("span");
    rule.className = "lm-logo-rule";
    const sub = this.doc.createElement("p");
    sub.className = "lm-logo-sub";
    sub.textContent = "Eighteen ages. One river. A civilization that refuses to stand still.";
    const nav = this.doc.createElement("nav");
    nav.className = "lm-menu-nav";
    nav.dataset.testid = "menu-nav";
    for (const action of ACTIONS) {
      const btn = createButton(this.doc, action.label, {
        primary: action.id === "skirmish",
        testId: `menu-${action.id}`,
      });
      btn.addEventListener("click", () => this.events.onAction(action.id));
      nav.append(btn);
    }
    brand.append(wrap, rule, sub, nav);
    overlay.append(brand);

    screen.append(diorama, overlay);
    host.append(screen);
    this.root = screen;
    this.backdrop.start();
  }

  unmount(): void {
    this.backdrop?.stop();
    this.backdrop = null;
    this.root?.remove();
    this.root = null;
    this.chip = null;
    this.brand = null;
  }

  setEra(era: ThemeEraId): void {
    this.era = era;
    const themed = this.doc.documentElement;
    setThemeEra(themed, era);
    this.backdrop?.setEra(era);
    if (this.chip !== null) this.chip.textContent = era;
    if (this.brand !== null) applyFrameDecoration(this.brand, era);
  }
}
