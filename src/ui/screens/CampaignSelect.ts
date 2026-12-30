import { applyTheme } from "../theme/applyTheme";
import { createButton, createPanel } from "../theme/widgets";
import type { ThemeEraId } from "../theme/types";
import type { CampaignSelectEvents, ScreenMount, UiData } from "./types";

type CampaignTab = "tutorial" | "story" | "historical";

export class CampaignSelectScreen implements ScreenMount {
  private readonly data: UiData;
  private readonly events: CampaignSelectEvents;
  private readonly doc: Document;
  private readonly era: ThemeEraId;
  private root: HTMLElement | null = null;
  private tab: CampaignTab = "story";
  private selectedId: string | null = null;

  constructor(data: UiData, events: CampaignSelectEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.data = data;
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
    this.selectedId = data.storyMissions[0]?.id ?? data.tutorialMissions[0]?.id ?? null;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen lm-campaign";
    screen.dataset.testid = "screen-campaign";
    this.root = screen;
    host.append(screen);
    this.render();
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
  }

  private render(): void {
    const screen = this.root;
    if (screen === null) return;
    screen.replaceChildren();
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner";
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.textContent = "Campaign";
    inner.append(title);

    const tabs = this.doc.createElement("div");
    tabs.className = "lm-tabs";
    tabs.append(
      this.tabButton("Tutorial", "tutorial", "campaign-tab-tutorial"),
      this.tabButton("Story", "story", "campaign-tab-story"),
    );
    if (this.data.historical !== null) {
      tabs.append(this.tabButton("Historical", "historical", "campaign-tab-historical"));
    }
    inner.append(tabs);

    const blurb = this.doc.createElement("p");
    blurb.dataset.testid = "campaign-blurb";
    if (this.tab === "tutorial") blurb.textContent = this.data.tutorialTitle;
    else if (this.tab === "story") blurb.textContent = this.data.storySetting;
    else blurb.textContent = this.data.historical?.setting ?? this.data.historical?.title ?? "";
    inner.append(blurb);

    const list = this.doc.createElement("div");
    list.dataset.testid = "campaign-mission-list";
    for (const mission of this.missions()) {
      const card = createPanel(this.doc, this.era, "lm-mission");
      card.dataset.testid = `campaign-mission-${mission.id}`;
      card.dataset.active = mission.id === this.selectedId ? "true" : "false";
      const h = this.doc.createElement("h3");
      h.textContent = mission.name;
      const p = this.doc.createElement("p");
      p.textContent = mission.detail;
      card.append(h, p);
      card.addEventListener("click", () => {
        this.selectedId = mission.id;
        this.render();
      });
      list.append(card);
    }
    inner.append(list);

    const actions = this.doc.createElement("div");
    actions.className = "lm-screen-actions";
    const back = createButton(this.doc, "Back", { testId: "campaign-back" });
    back.addEventListener("click", () => this.events.onBack());
    const start = createButton(this.doc, "Begin Mission", { primary: true, testId: "campaign-start" });
    start.disabled = this.selectedId === null;
    start.addEventListener("click", () => {
      if (this.selectedId === null) return;
      this.events.onStartMission({ campaign: this.tab, missionId: this.selectedId });
    });
    actions.append(back, start);
    inner.append(actions);
    screen.append(inner);
  }

  private tabButton(label: string, tab: CampaignTab, testId: string): HTMLButtonElement {
    const btn = createButton(this.doc, label, { testId, primary: this.tab === tab });
    btn.addEventListener("click", () => {
      this.tab = tab;
      this.selectedId = this.missions()[0]?.id ?? null;
      this.render();
    });
    return btn;
  }

  private missions(): Array<{ id: string; name: string; detail: string }> {
    if (this.tab === "tutorial") {
      return this.data.tutorialMissions.map((m) => ({
        id: m.id,
        name: m.name,
        detail: m.teaches,
      }));
    }
    if (this.tab === "historical" && this.data.historical !== null) {
      return this.data.historical.missions.map((m) => ({
        id: m.id,
        name: m.name,
        detail: m.objective ?? m.ages ?? "",
      }));
    }
    return this.data.storyMissions.map((m) => ({
      id: m.id,
      name: m.name,
      detail: `${m.civ} · ${m.hero} · Ages ${m.ages}. ${m.objective}`,
    }));
  }
}
