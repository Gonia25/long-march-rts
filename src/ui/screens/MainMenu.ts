import { openCouncil } from "./HearthCouncil";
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
    if(this.events.onHearth) {
      screen.classList.add("lm-valley");
      screen.style.setProperty("--lm-valley", 'url("' + import.meta.env.BASE_URL + 'assets/age1/valley.webp?v=5")');
    }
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
    sub.textContent = this.events.onHearth ? "Eighteen ages. One river." : "Eighteen ages. One river. A civilization that refuses to stand still.";
    const nav = this.doc.createElement("nav");
    nav.className = "lm-menu-nav";
    nav.dataset.testid = "menu-nav";
    if (this.events.onRecover) {
      const button=createButton(this.doc,this.events.recoveryLabel??"Resume autosave",{testId:"menu-recover"});
      button.addEventListener("click", this.events.onRecover);
      nav.append(button);
    }
    if (this.events.onContinue) {
      const button = createButton(this.doc,this.events.resumeLabel ?? "Continue", { testId: "menu-continue" });
      button.addEventListener("click", this.events.onContinue);
      nav.append(button);
    }
    if (this.events.onHearth) {
      const button = createButton(this.doc,"Play Hearth Age", { primary:true, testId:"menu-hearth" });
      button.title = "Age 1 only · River Valley · Conquest against one opponent";
      button.addEventListener("click", this.events.onHearth);
      nav.append(button);
      const council=this.events.council;
      if (council) {
        const custom=createButton(this.doc,"Choose civilization",{testId:"menu-council"});
        custom.addEventListener("click",()=>openCouncil(screen,council));
        nav.append(custom);
      }
    }
    if(this.events.onExample){
      const demo=createButton(this.doc,"Watch a battle",{testId:"menu-example"});
      demo.title="River Valley · Watch the fight or take command of the Valen raid";
      demo.addEventListener("click",this.events.onExample);
      nav.append(demo);
    }
    if(this.events.onReplay){
      const replay=createButton(this.doc,"Watch last duel",{testId:"menu-replay"});
      replay.addEventListener("click",this.events.onReplay);
      nav.append(replay);
    }
    for (const action of ACTIONS) {
      const btn = createButton(this.doc, action.label, {
        primary: !this.events.onHearth && action.id === "skirmish",
        testId: `menu-${action.id}`,
      });
      if (this.events.onHearth && action.id==="multiplayer") {
        // Only offer modes which can be entered from this build.
        continue;
      }
      if (this.events.onHearth && action.id==="tutorial") {
        btn.textContent="Learn to play";
        btn.title="Two guided Hearth Age lessons without enemy raids";
      }
      if (this.events.onHearth && action.id==="credits") {
        btn.addEventListener("click",()=>this.showCredits(screen));
      } else {
        btn.addEventListener("click", () => this.events.onAction(action.id));
      }
      nav.append(btn);
    }
    brand.append(logo, rule, sub, nav);

    const stage = this.doc.createElement("div");
    stage.className = "lm-menu-stage lm-panel";
    stage.dataset.era = this.era;
    if (this.events.onHearth) {
      stage.className="lm-valley-scene";
      const eyebrow=this.doc.createElement("span");
      eyebrow.className="lm-display";
      eyebrow.dataset.testid="menu-era-chip";
      eyebrow.textContent="I  ·  Hearth Age";
      const title=this.doc.createElement("h2");
      title.textContent="River Valley";
      const summary=this.doc.createElement("p");
      summary.textContent="1 vs 1    ·    Conquest    ·    Single age";
      stage.append(eyebrow,title,summary);
    } else {
      this.backdrop = createMenuBackdrop(this.doc, this.era);
      this.chip = this.doc.createElement("div");
      this.chip.className = "lm-era-chip";
      this.chip.dataset.testid = "menu-era-chip";
      this.chip.textContent = this.era;
      this.backdrop.canvas.addEventListener("lm-era", ((ev: CustomEvent<ThemeEraId>) => {
        this.setEra(ev.detail);
      }) as EventListener);
      stage.append(this.backdrop.canvas, this.chip);
    }

    inner.append(brand, stage);
    screen.append(inner);
    host.append(screen);
    this.root = screen;
    this.backdrop?.start();
  }

  private showCredits(screen:HTMLElement):void {
    const box=this.doc.createElement("dialog");
    box.className="lm-credits lm-panel";
    box.setAttribute("aria-label","Credits");
    const title=this.doc.createElement("h2");
    title.textContent="Long March";
    title.className="lm-display";
    const text=this.doc.createElement("p");
    text.textContent="The Hearth Age · An original strategy game built with Three.js. The village on the title screen is a view from the game.";
    const source=this.doc.createElement("a");
    source.href="https://github.com/Gonia25/long-march-rts/blob/main/docs/ASSETS_LICENSE.md";
    source.textContent="Artists, sound and asset licenses";
    source.target="_blank";
    source.rel="noopener noreferrer";
    const back=createButton(this.doc,"Back",{testId:"credits-back"});
    back.addEventListener("click",()=>box.close());
    box.addEventListener("close",()=>box.remove());
    box.append(title,text,source,back);
    screen.append(box);
    box.showModal();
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
