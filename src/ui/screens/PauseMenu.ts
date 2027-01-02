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
    if(this.events.details) {
      const details=this.doc.createElement("div");
      details.dataset.testid="pause-map";
      details.style.cssText="font-size:.92em;line-height:1.55;text-align:center;margin:0 0 .45rem";
      details.textContent=this.events.details;
      card.append(details);
    }
    const items: Array<{ label: string; testId: string; run: () => void; danger?: boolean }> = [
      { label: "Resume", testId: "pause-resume", run: () => this.events.onResume() },
      { label: "Options", testId: "pause-options", run: () => this.events.onOptions() },
      { label: "Save", testId: "pause-save", run: () => this.events.onSave() },
      { label: "Load", testId: "pause-load", run: () => this.events.onLoad() },
      { label: "Surrender", testId: "pause-surrender", run: () => this.events.onSurrender(), danger: true },
      { label: "Save & quit to menu", testId: "pause-quit", run: () => this.events.onQuit() },
    ];
    if(this.events.onReturnEditor){items.splice(4,0,{label:"Return to scenario design",testId:"pause-return-editor",run:this.events.onReturnEditor});}
    if (this.events.onRestart) {
      items.splice(4,0,{label:"Restart Match",testId:"pause-restart",run:this.events.onRestart});
    }
    if(this.events.onPhoto){
      items.splice(1,0,{label:"Photo mode",testId:"pause-photo",run:this.events.onPhoto});
    }
    if(this.events.onManual){
      items.splice(1,0,{label:this.events.onPhoto?"Primal Age field guide":"Field guide",testId:"pause-guide",run:this.events.onManual});
    }
    let pending:HTMLButtonElement|undefined;
    let reset:number|undefined;
    const disarm=()=>{
      if(reset!==undefined)window.clearTimeout(reset);
      if(pending) pending.textContent=pending.dataset.label??"";
      pending=undefined;
    };
    for (const item of items) {
      const btn = createButton(this.doc, item.label, {
        testId: item.testId,
        primary: item.testId === "pause-resume",
        danger: item.danger === true,
      });
      btn.dataset.label=item.label;
      btn.addEventListener("click",()=>{
        const wasArmed=pending===btn;
        disarm();
        if(!wasArmed && (item.testId==="pause-restart" || item.testId==="pause-surrender" || item.testId==="pause-return-editor")){
          pending=btn;
          btn.textContent=item.testId==="pause-restart"?"Confirm restart":item.testId==="pause-return-editor"?"Return to original design (confirm)":"Confirm surrender";
          reset=window.setTimeout(disarm,4200);
          return;
        }
        item.run();
      });
      card.append(btn);
    }
    const status = this.doc.createElement("div");
    status.dataset.testid = "save-status";
    status.setAttribute("role","status");
    status.style.cssText = "min-height:1.5em;text-align:center;font-size:.95em";
    card.append(status);
    screen.append(card);
    host.append(screen);
    this.root = screen;
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
  }
}
