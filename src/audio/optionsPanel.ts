/**
 * Carved-wood mixer overlay. Opened from the HUD Menu button.
 */

import type { MixerLevels } from "./mixerSettings";

export interface OptionsPanelHandlers {
  getLevels: () => MixerLevels;
  setLevels: (levels: MixerLevels) => void;
  onUi: (kind: "click" | "hover") => void;
}

export class AudioOptionsPanel {
  private root: HTMLElement | undefined;
  private readonly doc: Document;
  private readonly handlers: OptionsPanelHandlers;

  constructor(handlers: OptionsPanelHandlers, doc: Document = document) {
    this.handlers = handlers;
    this.doc = doc;
  }

  get visible(): boolean {
    return this.root !== undefined;
  }

  toggle(host: HTMLElement): void {
    if (this.root !== undefined) this.close();
    else this.open(host);
  }

  open(host: HTMLElement): void {
    this.close();
    this.ensureStyles();
    const overlay = this.doc.createElement("div");
    overlay.className = "lm-audio-options";
    overlay.dataset.testid = "audio-options";
    const card = this.doc.createElement("div");
    card.className = "lm-audio-card";
    const title = this.doc.createElement("h2");
    title.textContent = "Hearth Options";
    card.append(title);

    const levels = this.handlers.getLevels();
    card.append(this.slider("Music", "audio-music", levels.music, (music) => this.patch({ music })));
    card.append(this.slider("SFX", "audio-sfx", levels.sfx, (sfx) => this.patch({ sfx })));
    card.append(this.slider("Voice", "audio-voice", levels.voice, (voice) => this.patch({ voice })));

    const close = this.doc.createElement("button");
    close.type = "button";
    close.dataset.testid = "audio-options-close";
    close.textContent = "Close";
    close.addEventListener("click", () => {
      this.handlers.onUi("click");
      this.close();
    });
    card.append(close);
    overlay.append(card);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) this.close();
    });
    host.append(overlay);
    this.root = overlay;
  }

  close(): void {
    this.root?.remove();
    this.root = undefined;
  }

  private patch(partial: Partial<MixerLevels>): void {
    this.handlers.setLevels({ ...this.handlers.getLevels(), ...partial });
  }

  private slider(
    label: string,
    testId: string,
    value: number,
    onChange: (value: number) => void,
  ): HTMLElement {
    const row = this.doc.createElement("label");
    row.className = "lm-audio-row";
    const name = this.doc.createElement("span");
    name.textContent = label;
    const input = this.doc.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.value = String(Math.round(value * 100));
    input.dataset.testid = testId;
    input.addEventListener("input", () => {
      onChange(Number(input.value) / 100);
    });
    row.append(name, input);
    return row;
  }

  private ensureStyles(): void {
    if (this.doc.getElementById("lm-audio-options-style") !== null) return;
    const style = this.doc.createElement("style");
    style.id = "lm-audio-options-style";
    style.textContent = `
      .lm-audio-options {
        position: absolute; inset: 0; z-index: 12; display: flex; align-items: center; justify-content: center;
        background: rgba(16, 12, 8, 0.55); pointer-events: auto; font-family: Palatino, serif; color: #f3e6d4;
      }
      .lm-audio-card {
        min-width: min(22rem, 90vw); padding: 1.1rem 1.2rem 1rem;
        background: linear-gradient(#4a3422, #2c1f16); border: 2px solid #8a704c;
        box-shadow: inset 0 0 0 1px #c4a574, 0 10px 28px rgba(0,0,0,0.45);
      }
      .lm-audio-card h2 { margin: 0 0 0.8rem; font-size: 1.2rem; }
      .lm-audio-row { display: flex; justify-content: space-between; align-items: center; gap: 0.8rem; margin: 0.55rem 0; }
      .lm-audio-row input { flex: 1; accent-color: #d7b07a; }
      .lm-audio-card button {
        margin-top: 0.7rem; width: 100%; font: inherit; padding: 0.4rem 0.6rem;
        background: #3b2d20; color: #f3e6d4; border: 1px solid #8a704c;
      }
    `;
    this.doc.head.append(style);
  }
}
