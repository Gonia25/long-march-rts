import { applyTheme, setThemeEra } from "../theme/applyTheme";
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

  constructor(events: MainMenuEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era, root: host.classList.contains("lm-theme") ? host : this.doc.documentElement });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen";
    screen.dataset.testid = "screen-main-menu";
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner lm-menu";

    const brand = this.doc.createElement("div");
    brand.className = "lm-menu-brand";
    const logo = this.doc.createElement("h1");
    logo.className = "lm-logo lm-display";
    logo.dataset.testid = "menu-title";
    logo.textContent = "Long March";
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
    brand.append(logo, rule, sub, nav);

    const stage = this.doc.createElement("div");
    stage.className = "lm-menu-stage lm-panel";
    stage.dataset.era = this.era;
    this.backdrop = createMenuBackdrop(this.doc, this.era);
    this.chip = this.doc.createElement("div");
    this.chip.className = "lm-era-chip";
    this.chip.dataset.testid = "menu-era-chip";
    this.chip.textContent = this.era;
    this.backdrop.canvas.addEventListener("lm-era", ((ev: CustomEvent<ThemeEraId>) => {
      this.setEra(ev.detail);
    }) as EventListener);
    stage.append(this.backdrop.canvas, this.chip);

    inner.append(brand, stage);
    screen.append(inner);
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
  }

  setEra(era: ThemeEraId): void {
    this.era = era;
    const themed = this.doc.documentElement;
    setThemeEra(themed, era);
    this.backdrop?.setEra(era);
    if (this.chip !== null) this.chip.textContent = era;
  }
}
