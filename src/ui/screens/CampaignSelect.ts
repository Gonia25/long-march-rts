import { missionCard } from "../firstWatch";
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
  private selectedCampaignId: string | null = null;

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
    blurb.className = "lm-campaign-blurb";
    if (this.tab === "tutorial") blurb.textContent = this.data.tutorialTitle;
    else if (this.tab === "story") blurb.textContent = this.data.storySetting;
    else blurb.textContent = this.historicalBlurb();
    if(this.tab==="story" && this.events.onFirstWatch)inner.append(missionCard(this.doc,this.events.onFirstWatch));
    inner.append(blurb);

    const list = this.doc.createElement("div");
    list.dataset.testid = "campaign-mission-list";
    list.className = "lm-campaign-list";
    if (this.showingHistoricalCampaigns()) {
      for (const campaign of this.data.historical?.campaigns ?? []) {
        const card = createPanel(this.doc, this.era, "lm-mission");
        card.classList.add("lm-campaign-card");
        card.dataset.testid = `campaign-group-${campaign.id}`;
        const h = this.doc.createElement("h3");
        h.textContent = campaign.title;
        const meta = this.doc.createElement("p");
        meta.className = "lm-campaign-meta";
        const bits = [campaign.subtitle, campaign.ages !== undefined ? `Ages ${campaign.ages}` : undefined].filter(
          (bit): bit is string => bit !== undefined && bit.length > 0,
        );
        meta.textContent = bits.join(" · ");
        const p = this.doc.createElement("p");
        p.textContent = campaign.summary ?? "";
        card.append(h, meta, p);
        card.addEventListener("click", () => {
          this.selectedCampaignId = campaign.id;
          this.selectedId = campaign.missions[0]?.id ?? null;
          this.render();
        });
        list.append(card);
      }
    } else {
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
    }
    inner.append(list);

    const actions = this.doc.createElement("div");
    actions.className = "lm-screen-actions";
    const back = createButton(this.doc, "Back", { testId: "campaign-back" });
    back.addEventListener("click", () => this.events.onBack());
    actions.append(back);
    if (this.tab === "historical" && this.selectedCampaignId !== null) {
      const campaigns = createButton(this.doc, "All Campaigns", { testId: "campaign-all-historical" });
      campaigns.addEventListener("click", () => {
        this.selectedCampaignId = null;
        this.selectedId = null;
        this.render();
      });
      actions.append(campaigns);
    }
    const start = createButton(this.doc, "Begin Mission", { primary: true, testId: "campaign-start" });
    const preview=this.events.onFirstWatch && this.selectedId!==null &&
      (this.tab!=="tutorial" || !["tut_1","tut_2"].includes(this.selectedId));
    start.disabled = this.selectedId === null || !!preview;
    if(preview)start.textContent="Preview only";
    start.addEventListener("click", () => {
      if (this.selectedId === null) return;
      this.events.onStartMission({ campaign: this.tab, missionId: this.selectedId });
    });
    actions.append(start);
    inner.append(actions);
    screen.append(inner);
  }

  private tabButton(label: string, tab: CampaignTab, testId: string): HTMLButtonElement {
    const btn = createButton(this.doc, label, { testId, primary: this.tab === tab });
    btn.addEventListener("click", () => {
      this.tab = tab;
      this.selectedCampaignId = null;
      this.selectedId = tab === "historical" ? null : (this.missions()[0]?.id ?? null);
      this.render();
    });
    return btn;
  }

  private showingHistoricalCampaigns(): boolean {
    return this.tab === "historical" && (this.data.historical?.campaigns?.length ?? 0) > 0 && this.selectedCampaignId === null;
  }

  private historicalBlurb(): string {
    const historical = this.data.historical;
    if (historical === null) return "";
    if (this.selectedCampaignId !== null) {
      const campaign = historical.campaigns?.find((group) => group.id === this.selectedCampaignId);
      if (campaign !== undefined) {
        return campaign.summary ?? campaign.subtitle ?? campaign.title;
      }
    }
    return historical.setting ?? historical.title;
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
      const source =
        this.selectedCampaignId === null
          ? this.data.historical.missions
          : (this.data.historical.campaigns?.find((group) => group.id === this.selectedCampaignId)?.missions ??
            this.data.historical.missions);
      return source.map((m) => ({
        id: m.id,
        name: m.name,
        detail: this.historicalMissionDetail(m),
      }));
    }
    return this.data.storyMissions.map((m) => ({
      id: m.id,
      name: m.name,
      detail: `${m.civ} · ${m.hero} · Ages ${m.ages}. ${m.objective}`,
    }));
  }

  private historicalMissionDetail(mission: {
    ages?: string;
    objective?: string;
    date?: string;
    location?: string;
  }): string {
    const bits = [
      mission.date,
      mission.location,
      mission.ages !== undefined ? `Ages ${mission.ages}` : undefined,
      mission.objective,
    ].filter((bit): bit is string => bit !== undefined && bit.length > 0);
    return bits.join(" · ");
  }
}
