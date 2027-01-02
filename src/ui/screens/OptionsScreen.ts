import { playerSettings } from "../playerSettings";
import { detectDefaultQuality } from "../../render/renderConfig";
import { loadMixerLevels } from "../../audio/mixerSettings";
import { applyTheme } from "../theme/applyTheme";
import { createButton, createPanel } from "../theme/widgets";
import type { ThemeEraId } from "../theme/types";
import type { OptionsEvents, OptionsValues, ScreenMount, UiData } from "./types";

export class OptionsScreen implements ScreenMount {
  private readonly data: UiData;
  private readonly events: OptionsEvents;
  private readonly doc: Document;
  private readonly era: ThemeEraId;
  private root: HTMLElement | null = null;
  private values: OptionsValues;

  constructor(data: UiData, events: OptionsEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.data = data;
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
    const preferences=playerSettings();
    const firstPreset=preferences.quality??detectDefaultQuality();
    const mixer = loadMixerLevels();
    this.values = {
      graphicsPreset: firstPreset,
      masterVolume: mixer.master,
      musicVolume: mixer.music,
      sfxVolume: mixer.sfx,
      voiceVolume: mixer.voice,
      leftHandedHud: preferences.leftHanded,
      lassoDefault: preferences.lasso,
      showPerformance: preferences.showPerformance,
      dynamicShadows: preferences.dynamicShadows,
      treeShadows: preferences.treeShadows,
      cinematicColorGrade: preferences.cinematicColorGrade,
    };
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen lm-options";
    screen.dataset.testid = "screen-options";
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner";
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.textContent = "Options";
    inner.append(title);

    const panel = createPanel(this.doc, this.era);
    const fields = this.doc.createElement("div");
    fields.className = "lm-fields";

    const gfx = this.doc.createElement("div");
    gfx.className = "lm-field";
    const gfxLabel = this.doc.createElement("label");
    gfxLabel.textContent = "Graphics quality · applies on next game or load";
    const gfxSelect = this.doc.createElement("select");
    gfxSelect.dataset.testid = "options-graphics";
    gfxSelect.setAttribute("aria-label","Graphics quality");
    const descriptions:Record<string,string>={
      auto_ipad:"Adapts the resolution to keep motion smooth, with detailed terrain and shadows. Recommended on iPad.",
      high:"Higher resolution and larger shadows for devices with graphics performance to spare.",
      medium:"Detailed terrain with a lower resolution ceiling and smaller shadows.",
      low:"Simpler terrain and lighting, with dynamic shadows disabled.",
    };
    for (const [id, detail] of Object.entries(this.data.controls.graphicsPresets)) {
      const opt = this.doc.createElement("option");
      opt.value = id;
      opt.textContent = id==="auto_ipad" ? "Adaptive · iPad" : id[0]!.toUpperCase()+id.slice(1);
      opt.title = descriptions[id]??detail;
      if (id === this.values.graphicsPreset) opt.selected = true;
      gfxSelect.append(opt);
    }
    const gfxDetail = this.doc.createElement("p");
    gfxDetail.dataset.testid = "options-graphics-detail";
    gfxDetail.textContent = descriptions[this.values.graphicsPreset] ?? this.data.controls.graphicsPresets[this.values.graphicsPreset] ?? "";
    gfxSelect.addEventListener("change", () => {
      this.values.graphicsPreset = gfxSelect.value;
      gfxDetail.textContent = descriptions[gfxSelect.value] ?? this.data.controls.graphicsPresets[gfxSelect.value] ?? "";
      this.events.onChange({ ...this.values });
    });
    gfx.append(gfxLabel, gfxSelect, gfxDetail);
    fields.append(gfx);

    const graphics = this.doc.createElement("fieldset");
    graphics.className = "lm-graphics-controls";
    graphics.dataset.testid = "options-graphics-controls";
    const heading = this.doc.createElement("legend");
    heading.textContent = "Fine graphics controls";
    graphics.append(heading);
    const rows = this.doc.createElement("div");
    rows.className = "lm-graphics-grid";
    const dynamic = this.toggle("Dynamic shadows", "options-dynamic-shadows", this.values.dynamicShadows!==false, (on) => {
      this.values.dynamicShadows = on;
      refresh();
    });
    const trees = this.toggle("Tree shadows", "options-tree-shadows", this.values.treeShadows!==false, (on) => {
      this.values.treeShadows = on;
    });
    const grade = this.toggle("Atmospheric color grading", "options-color-grade", this.values.cinematicColorGrade!==false, (on) => {
      this.values.cinematicColorGrade = on;
    });
    const note=this.doc.createElement("p");
    note.id="lm-graphics-options-detail";
    note.textContent="Changes apply immediately in an active match. Low quality already disables dynamic shadows and grading. Turn off tree shadows first if dense forests are expensive; units, terrain and gameplay remain unchanged.";
    const refresh=()=>{
      trees.disabled=this.values.dynamicShadows===false;
      trees.title=trees.disabled?"Enable dynamic shadows first; your tree-shadow preference is retained.":"Toggle tree shadows independently.";
    };
    for (const button of [dynamic,trees,grade]) button.setAttribute("aria-describedby",note.id);
    rows.append(dynamic,trees,grade);
    graphics.append(rows,note);
    fields.append(graphics);
    refresh();

    fields.append(this.slider("Master volume", "options-master", this.values.masterVolume, (v) => {
      this.values.masterVolume = v;
    }));
    fields.append(this.slider("Music volume", "options-music", this.values.musicVolume, (v) => {
      this.values.musicVolume = v;
    }));
    fields.append(this.slider("Effects volume", "options-sfx", this.values.sfxVolume, (v) => {
      this.values.sfxVolume = v;
    }));
    fields.append(this.slider("Voice volume", "options-voice", this.values.voiceVolume, (v) => {
      this.values.voiceVolume = v;
    }));

    const controls = this.doc.createElement("div");
    controls.className = "lm-toggles";
    const perfNote = this.doc.createElement("p");
    perfNote.id = "lm-performance-detail";
    perfNote.textContent = "Shows frame rate, draw calls and triangles during play. A p95 of 17 ms means at least 95% of frames took 17 ms or less.";
    perfNote.hidden = !this.values.showPerformance;
    const performance = this.toggle("FPS & rendering stats", "options-performance", !!this.values.showPerformance, (on) => {
      this.values.showPerformance = on;
      perfNote.hidden = !on;
    });
    performance.setAttribute("aria-describedby", perfNote.id);
    controls.append(
      this.toggle("Left-handed HUD", "options-left-handed", this.values.leftHandedHud, (on) => {
        this.values.leftHandedHud = on;
      }),
      this.toggle("Lasso default", "options-lasso", this.values.lassoDefault, (on) => {
        this.values.lassoDefault = on;
      }),
      performance,
    );
    const touchNote = this.doc.createElement("p");
    touchNote.textContent = this.data.controls.touchSettings.join(" · ");
    fields.append(controls, perfNote, touchNote);
    panel.append(fields);
    inner.append(panel);

    const actions = this.doc.createElement("div");
    actions.className = "lm-screen-actions";
    const back = createButton(this.doc, "Back", { testId: "options-back" });
    back.addEventListener("click", () => this.events.onBack());
    actions.append(back);
    inner.append(actions);
    screen.append(inner);
    host.append(screen);
    this.root = screen;
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
  }

  private slider(label: string, testId: string, value: number, onChange: (v: number) => void): HTMLElement {
    const wrap = this.doc.createElement("div");
    wrap.className = "lm-field";
    const lab = this.doc.createElement("label");
    lab.textContent = label;
    const input = this.doc.createElement("input");
    input.type = "range";
    input.setAttribute("aria-label",label);
    input.min = "0";
    input.max = "1";
    input.step = "0.05";
    input.value = String(value);
    input.dataset.testid = testId;
    input.addEventListener("input", () => {
      onChange(Number(input.value));
      this.events.onChange({ ...this.values });
    });
    wrap.append(lab, input);
    return wrap;
  }

  private toggle(label: string, testId: string, on: boolean, onChange: (value: boolean) => void): HTMLButtonElement {
    const btn = this.doc.createElement("button");
    btn.type = "button";
    btn.className = "lm-toggle";
    btn.dataset.testid = testId;
    btn.dataset.on = on ? "true" : "false";
    btn.setAttribute("aria-pressed",String(on));
    btn.textContent = label;
    btn.addEventListener("click", () => {
      const next = btn.dataset.on !== "true";
      btn.dataset.on = next ? "true" : "false";
      btn.setAttribute("aria-pressed",String(next));
      onChange(next);
      this.events.onChange({ ...this.values });
    });
    return btn;
  }
}
