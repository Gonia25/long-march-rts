import { applyTheme } from "../theme/applyTheme";
import { createButton, createPanel } from "../theme/widgets";
import type { ThemeEraId } from "../theme/types";
import { paintKeyArt, paintWorldMap } from "./campaignArt";
import type { CampaignSelectEvents, ScreenMount, UiData } from "./types";

type CampaignTab = "tutorial" | "story" | "historical";

const MARKER_LAYOUT: Array<{ x: number; y: number }> = [
  { x: 0.28, y: 0.42 },
  { x: 0.4, y: 0.55 },
  { x: 0.58, y: 0.38 },
  { x: 0.66, y: 0.52 },
  { x: 0.48, y: 0.68 },
  { x: 0.34, y: 0.62 },
  { x: 0.72, y: 0.46 },
  { x: 0.22, y: 0.5 },
];

interface CampaignCard {
  id: string;
  name: string;
  detail: string;
  eraHint: number;
  group: boolean;
}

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
    inner.append(blurb);

    const layout = this.doc.createElement("div");
    layout.className = "lm-campaign-layout";

    const cards = this.cards();
    const mapHost = createPanel(this.doc, this.era);
    const mapTitle = this.doc.createElement("h2");
    mapTitle.className = "lm-display";
    mapTitle.textContent = "Theatre";
    const map = this.doc.createElement("canvas");
    map.className = "lm-world-map";
    map.width = 720;
    map.height = 560;
    map.dataset.testid = "campaign-world-map";
    paintWorldMap(
      map,
      cards.map((card, i) => {
        const pos = MARKER_LAYOUT[i % MARKER_LAYOUT.length] ?? { x: 0.5, y: 0.5 };
        const active = card.group ? card.id === this.selectedCampaignId : card.id === this.selectedId;
        return { id: card.id, x: pos.x, y: pos.y, active };
      }),
    );
    map.addEventListener("click", (ev) => {
      const rect = map.getBoundingClientRect();
      const nx = (ev.clientX - rect.left) / rect.width;
      const ny = (ev.clientY - rect.top) / rect.height;
      let best: CampaignCard | null = null;
      let bestD = 0.08;
      cards.forEach((card, i) => {
        const pos = MARKER_LAYOUT[i % MARKER_LAYOUT.length] ?? { x: 0.5, y: 0.5 };
        const d = Math.hypot(pos.x - nx, pos.y - ny);
        if (d < bestD) {
          bestD = d;
          best = card;
        }
      });
      if (best === null) return;
      this.selectCard(best);
      this.render();
    });
    mapHost.append(mapTitle, map);

    const list = this.doc.createElement("div");
    list.dataset.testid = "campaign-mission-list";
    list.className = "lm-campaign-list";
    for (const cardData of cards) {
      const card = createPanel(this.doc, this.era, "lm-mission");
      if (cardData.group) card.classList.add("lm-campaign-card");
      card.dataset.testid = cardData.group ? `campaign-group-${cardData.id}` : `campaign-mission-${cardData.id}`;
      const active = cardData.group ? cardData.id === this.selectedCampaignId : cardData.id === this.selectedId;
      card.dataset.active = active ? "true" : "false";
      const art = this.doc.createElement("canvas");
      art.className = "lm-keyart";
      art.width = 480;
      art.height = 280;
      art.dataset.testid = cardData.group ? `campaign-art-group-${cardData.id}` : `campaign-art-${cardData.id}`;
      paintKeyArt(art, cardData.id, cardData.eraHint);
      const body = this.doc.createElement("div");
      const h = this.doc.createElement("h3");
      h.textContent = cardData.name;
      const p = this.doc.createElement("p");
      p.textContent = cardData.detail;
      body.append(h, p);
      card.append(art, body);
      card.addEventListener("click", () => {
        this.selectCard(cardData);
        this.render();
      });
      list.append(card);
    }
    layout.append(mapHost, list);
    inner.append(layout);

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
    start.disabled = this.selectedId === null;
    start.addEventListener("click", () => {
      if (this.selectedId === null) return;
      this.events.onStartMission({ campaign: this.tab, missionId: this.selectedId });
    });
    actions.append(start);
    inner.append(actions);
    screen.append(inner);
  }

  private selectCard(card: CampaignCard): void {
    if (card.group) {
      this.selectedCampaignId = card.id;
      const group = this.data.historical?.campaigns?.find((item) => item.id === card.id);
      this.selectedId = group?.missions[0]?.id ?? null;
      return;
    }
    this.selectedId = card.id;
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

  private cards(): CampaignCard[] {
    if (this.showingHistoricalCampaigns()) {
      return (this.data.historical?.campaigns ?? []).map((campaign) => {
        const bits = [campaign.subtitle, campaign.ages !== undefined ? `Ages ${campaign.ages}` : undefined].filter(
          (bit): bit is string => bit !== undefined && bit.length > 0,
        );
        const detail = [bits.join(" · "), campaign.summary ?? ""].filter((bit) => bit.length > 0).join(" — ");
        return {
          id: campaign.id,
          name: campaign.title,
          detail,
          eraHint: eraFromAges(campaign.ages, 1),
          group: true,
        };
      });
    }
    return this.missions();
  }

  private missions(): CampaignCard[] {
    if (this.tab === "tutorial") {
      return this.data.tutorialMissions.map((m) => ({
        id: m.id,
        name: m.name,
        detail: m.teaches,
        eraHint: Math.max(1, Math.min(6, Math.ceil(m.age / 3))),
        group: false,
      }));
    }
    if (this.tab === "historical" && this.data.historical !== null) {
      const source =
        this.selectedCampaignId === null
          ? this.data.historical.missions
          : (this.data.historical.campaigns?.find((group) => group.id === this.selectedCampaignId)?.missions ??
            this.data.historical.missions);
      return source.map((m, i) => ({
        id: m.id,
        name: m.name,
        detail: this.historicalMissionDetail(m),
        eraHint: eraFromAges(m.ages, Math.max(1, Math.min(6, i + 1))),
        group: false,
      }));
    }
    return this.data.storyMissions.map((m, i) => ({
      id: m.id,
      name: m.name,
      detail: `${m.civ} · ${m.hero} · Ages ${m.ages}. ${m.objective}`,
      eraHint: Math.max(1, Math.min(6, i + 1)),
      group: false,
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

function eraFromAges(ages: string | undefined, fallback: number): number {
  if (ages === undefined) return fallback;
  const match = ages.match(/\d+/);
  if (match === null) return fallback;
  const age = Number(match[0]);
  if (!Number.isFinite(age)) return fallback;
  return Math.max(1, Math.min(6, Math.ceil(age / 3)));
}
