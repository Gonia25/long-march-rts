import { applyTheme } from "../theme/applyTheme";
import { createButton, createPanel } from "../theme/widgets";
import type { ThemeEraId } from "../theme/types";
import type { PauseEvents, ScreenMount } from "./types";

export class PauseMenuScreen implements ScreenMount {
  private readonly events: PauseEvents;
  private readonly doc: Document;
  private readonly era: ThemeEraId;
  private root: HTMLElement | null = null;

  constructor(events: PauseEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen lm-pause";
    screen.dataset.testid = "screen-pause";
    screen.style.background =
      "radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--lm-trim) 10%, transparent), transparent 42%), color-mix(in srgb, var(--lm-bg-deep) 88%, black)";
    const card = createPanel(this.doc, this.era, "lm-pause-card");
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.textContent = "Paused";
    card.append(title);
    const items: Array<{ label: string; testId: string; run: () => void; danger?: boolean }> = [
      { label: "Resume", testId: "pause-resume", run: () => this.events.onResume() },
      { label: "Options", testId: "pause-options", run: () => this.events.onOptions() },
      { label: "Save", testId: "pause-save", run: () => this.events.onSave() },
      { label: "Load", testId: "pause-load", run: () => this.events.onLoad() },
      { label: "Surrender", testId: "pause-surrender", run: () => this.events.onSurrender(), danger: true },
      { label: "Quit to Menu", testId: "pause-quit", run: () => this.events.onQuit() },
    ];
    for (const item of items) {
      const btn = createButton(this.doc, item.label, {
        testId: item.testId,
        primary: item.testId === "pause-resume",
        danger: item.danger === true,
      });
      btn.addEventListener("click", item.run);
      card.append(btn);
    }
    screen.append(card);
    host.append(screen);
    this.root = screen;
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
  }
}
