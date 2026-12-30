/**
 * Age 1 carved-wood HUD: illustrated resource icons, Hearth Age emblem,
 * portrait + command grid, carved minimap, and notification toasts.
 * Layout copy and control labels come from DataRegistry / controls.json.
 */

import type { DataRegistry } from "../sim/data/registry";
import type { InputController } from "../input/InputController";
import { powerUnlockAge, selectedCivilians } from "../input/classify";
import type { InputWorldView, SelectionFilter } from "../input/types";
import { HUD_CSS, HUD_STYLE_ID } from "./hudStyles";
import { drawMinimap, minimapNormFromEvent } from "./minimap";
import { applyTheme, setThemeEra, themeEraFromAge } from "./theme";
import { createResourceIcon } from "./theme/icons";
import { createAgeEmblem, createCommandIcon, createPopIcon, createPortrait } from "./hud/icons";
import { ensureCarvedPanelStyles } from "./carvedPanel";

export type HudLayoutKind = "ipad_landscape" | "phone_landscape";

export interface GameHUDOptions {
  registry: DataRegistry;
  controller: InputController;
  getWorld: () => InputWorldView;
  document?: Document;
}

export class GameHUD {
  private readonly registry: DataRegistry;
  private readonly controller: InputController;
  private readonly getWorld: () => InputWorldView;
  private readonly doc: Document;
  private root: HTMLElement | null = null;
  private layout: HudLayoutKind = "ipad_landscape";
  private expandRates = false;
  private minimapDragging = false;
  private raf = 0;
  private commandSignature = "";
  private topSignature = "";
  private portraitSignature = "";
  private lastHp = new Map<string, number>();
  private toastUntil = 0;

  constructor(options: GameHUDOptions) {
    this.registry = options.registry;
    this.controller = options.controller;
    this.getWorld = options.getWorld;
    this.doc = options.document ?? document;
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ era: "ancient", root: this.doc.documentElement, document: this.doc });
    const fallback = this.controller.config.phoneMinimapPx * 4;
    this.layout = this.detectLayout(host.clientWidth || fallback * 2, host.clientHeight || fallback * 2);
    this.ensureStyles();
    const root = this.doc.createElement("div");
    root.className = "lm-hud";
    root.dataset.testid = "game-hud";
    host.append(root);
    this.root = root;
    const stop = (ev: Event): void => {
      ev.stopPropagation();
    };
    root.addEventListener("pointerdown", stop);
    root.addEventListener("pointerup", stop);
    root.addEventListener("pointermove", stop);
    this.render();
    this.tick();
  }

  unmount(): void {
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.root?.remove();
    this.root = null;
  }

  setLayout(layout: HudLayoutKind): void {
    this.layout = layout;
    this.render();
  }

  detectLayout(width: number, height: number): HudLayoutKind {
    const phoneCeiling = this.controller.config.phoneMinimapPx * 4;
    return Math.min(width, height) <= phoneCeiling ? "phone_landscape" : "ipad_landscape";
  }

  update(): void {
    if (this.root === null) return;
    this.sync();
  }

  private tick = (): void => {
    this.sync();
    this.raf = requestAnimationFrame(this.tick);
  };

  private ensureStyles(): void {
    if (this.doc.getElementById(HUD_STYLE_ID) === null) {
      const style = this.doc.createElement("style");
      style.id = HUD_STYLE_ID;
      style.textContent = HUD_CSS;
      this.doc.head.append(style);
    }
    ensureCarvedPanelStyles(this.doc);
  }

  private render(): void {
    const root = this.root;
    if (root === null) return;
    const cfg = this.controller.config;
    const phone = this.layout === "phone_landscape";
    root.className = phone ? "lm-hud lm-phone" : "lm-hud";
    root.replaceChildren();

    const top = this.doc.createElement("div");
    top.className = "lm-top";
    top.dataset.testid = "hud-top-bar";
    top.title = phone ? cfg.hudLayouts.phoneTopBar : cfg.hudLayouts.ipadTopBar;
    top.addEventListener("click", () => {
      if (!phone) return;
      this.expandRates = !this.expandRates;
      root.classList.toggle("lm-expand-rates", this.expandRates);
    });
    root.append(top);

    const bl = this.doc.createElement("div");
    bl.className = "lm-bottom-left";
    bl.dataset.testid = "hud-bottom-left";
    root.append(bl);

    const wrap = this.doc.createElement("div");
    wrap.className = "lm-minimap-wrap";
    const canvas = this.doc.createElement("canvas");
    canvas.className = "lm-minimap";
    canvas.dataset.testid = "minimap";
    const size = phone ? cfg.phoneMinimapPx : Math.max(168, cfg.phoneMinimapPx + cfg.zoomMinTiles);
    canvas.width = size;
    canvas.height = size;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    wrap.append(canvas);
    this.bindMinimap(canvas);
    this.attachBorderButtons(wrap, phone);
    bl.append(wrap);

    const center = this.doc.createElement("div");
    center.className = "lm-center";
    center.dataset.testid = "hud-filter-groups";
    const pill = this.doc.createElement("div");
    pill.className = "lm-pill";
    pill.dataset.testid = "selection-filter-bar";
    for (const filter of cfg.filterToggles) {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.dataset.filter = filter;
      btn.dataset.testid = `filter-${filter.toLowerCase()}`;
      btn.textContent = phone ? filter.slice(0, 3) : filter;
      btn.addEventListener("click", () => this.controller.hudAction({ type: "filter", filter }));
      pill.append(btn);
    }
    const lasso = this.doc.createElement("button");
    lasso.type = "button";
    lasso.dataset.testid = "lasso-toggle";
    lasso.textContent = "Lasso";
    lasso.addEventListener("click", () => this.controller.hudAction({ type: "toggleLasso" }));
    pill.append(lasso);
    const multiIdle = this.doc.createElement("button");
    multiIdle.type = "button";
    multiIdle.dataset.testid = "multi-select-idle";
    multiIdle.textContent = "Multi";
    multiIdle.addEventListener("click", () => this.controller.hudAction({ type: "toggleMultiSelectIdle" }));
    pill.append(multiIdle);
    center.append(pill);

    const groups = this.doc.createElement("div");
    groups.className = "lm-groups";
    groups.dataset.testid = "control-groups";
    for (const slot of cfg.controlGroupSlots) {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.dataset.group = String(slot);
      btn.dataset.testid = `group-${slot}`;
      btn.textContent = String(slot);
      btn.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        this.controller.hudAction({ type: "groupDown", slot, timeMs: ev.timeStamp });
      });
      btn.addEventListener("pointerup", (ev) => {
        this.controller.hudAction({ type: "groupUp", slot, timeMs: ev.timeStamp });
      });
      groups.append(btn);
    }
    center.append(groups);
    bl.append(center);

    const dock = this.doc.createElement("div");
    dock.className = "lm-command-dock lm-hidden";
    dock.dataset.testid = "hud-command-dock";
    const portrait = this.doc.createElement("div");
    portrait.className = "lm-portrait";
    portrait.dataset.testid = "hud-portrait";
    dock.append(portrait);
    const right = this.doc.createElement("div");
    right.className = "lm-right";
    right.dataset.testid = "hud-command-panel";
    dock.append(right);
    root.append(dock);

    const cancel = this.doc.createElement("button");
    cancel.type = "button";
    cancel.className = "lm-cancel lm-hidden";
    cancel.dataset.testid = "cancel-deselect";
    cancel.textContent = "Cancel / Deselect";
    cancel.addEventListener("click", () => this.controller.hudAction({ type: "cancelDeselect" }));
    root.append(cancel);

    const place = this.doc.createElement("div");
    place.className = "lm-place-actions lm-hidden";
    place.dataset.testid = "multi-build-actions";
    const check = this.doc.createElement("button");
    check.type = "button";
    check.dataset.testid = "multi-build-confirm";
    check.textContent = "✓";
    check.addEventListener("click", () => this.controller.hudAction({ type: "confirmMultiBuild" }));
    const cancelPlace = this.doc.createElement("button");
    cancelPlace.type = "button";
    cancelPlace.dataset.testid = "multi-build-cancel";
    cancelPlace.textContent = "X";
    cancelPlace.addEventListener("click", () => this.controller.hudAction({ type: "cancelMultiBuild" }));
    const rotate = this.doc.createElement("button");
    rotate.type = "button";
    rotate.dataset.testid = "rotate-placement";
    rotate.textContent = "⟳";
    rotate.addEventListener("click", () => this.controller.hudAction({ type: "rotatePlacement" }));
    place.append(rotate, check, cancelPlace);
    root.append(place);

    const toasts = this.doc.createElement("div");
    toasts.className = "lm-toasts";
    toasts.dataset.testid = "hud-toasts";
    root.append(toasts);

    this.sync();
  }

  private attachBorderButtons(wrap: HTMLElement, phone: boolean): void {
    const buttons = this.controller.config.minimapButtons;
    const wanted = phone ? buttons.filter((b) => b.id === "btn_attack_move" || b.id === "btn_idle_civ") : buttons;
    wanted.forEach((def, i) => {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "lm-border-btn";
      btn.dataset.testid = def.id;
      btn.textContent = def.label;
      btn.title = def.action;
      const positions = [
        { left: "-2.6rem", top: "0.2rem" },
        { left: "-2.6rem", bottom: "0.2rem" },
        { right: "-2.6rem", bottom: "0.2rem" },
        { right: "-2.6rem", top: "0.2rem" },
      ];
      const pos = positions[i] ?? positions[0];
      if (pos !== undefined) Object.assign(btn.style, pos);
      btn.addEventListener("click", () => this.onBorder(def.id));
      wrap.append(btn);

      if (def.id === "btn_idle_civ" || def.id === "btn_idle_mil") {
        const badge = this.doc.createElement("span");
        badge.className = "lm-idle-badge";
        badge.dataset.testid = def.id === "btn_idle_civ" ? "idle-civ-count" : "idle-mil-count";
        badge.textContent = "0";
        btn.append(badge);
      }
    });
  }

  private onBorder(id: string): void {
    if (id === "btn_attack_move") this.controller.hudAction({ type: "attackMove" });
    if (id === "btn_idle_civ") this.controller.hudAction({ type: "idleCiv" });
    if (id === "btn_idle_mil") this.controller.hudAction({ type: "idleMil" });
    if (id === "btn_alert_jump") this.controller.hudAction({ type: "alert" });
  }

  private bindMinimap(canvas: HTMLCanvasElement): void {
    const jump = (ev: PointerEvent, drag: boolean): void => {
      const n = minimapNormFromEvent(canvas, ev);
      this.controller.hudAction(drag ? { type: "minimapDrag", nx: n.x, ny: n.y } : { type: "minimapTap", nx: n.x, ny: n.y });
    };
    canvas.addEventListener("pointerdown", (ev) => {
      this.minimapDragging = true;
      canvas.setPointerCapture(ev.pointerId);
      jump(ev, false);
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (!this.minimapDragging) return;
      jump(ev, true);
    });
    canvas.addEventListener("pointerup", () => {
      this.minimapDragging = false;
    });
  }

  private sync(): void {
    const root = this.root;
    if (root === null) return;
    const world = this.getWorld();
    const state = this.controller.getState();
    setThemeEra(this.doc.documentElement, themeEraFromAge(world.age, this.registry.ages));
    this.syncTop(root, world);
    this.syncFilter(root, state.filter);
    this.syncIdle(root, state.idleCivilianCount, state.idleMilitaryCount);
    const cancel = root.querySelector<HTMLElement>("[data-testid='cancel-deselect']");
    cancel?.classList.toggle(
      "lm-hidden",
      !(state.showCancelDeselect || state.selectedUnits.length > 0 || state.selectedBuildings.length > 0),
    );
    const place = root.querySelector<HTMLElement>("[data-testid='multi-build-actions']");
    place?.classList.toggle("lm-hidden", !(state.multiBuild || state.placement !== null));
    const attack = root.querySelector<HTMLElement>("[data-testid='btn_attack_move']");
    if (attack !== null) attack.dataset.armed = state.attackMoveArmed ? "true" : "false";
    this.syncCommandPanel(root, world, state.commandPanelVisible);
    this.syncPortrait(root, world);
    this.syncToasts(root, world);
    const canvas = root.querySelector<HTMLCanvasElement>("[data-testid='minimap']");
    if (canvas !== null) {
      const ctx = canvas.getContext("2d");
      if (ctx !== null) {
        drawMinimap(ctx, canvas.width, canvas.height, world, this.registry);
      }
    }
    for (const slot of this.controller.config.controlGroupSlots) {
      const btn = root.querySelector<HTMLElement>(`[data-testid='group-${slot}']`);
      const group = state.controlGroups[slot - 1] ?? [];
      if (btn !== null) btn.dataset.active = group.length > 0 ? "true" : "false";
    }
    const multi = root.querySelector<HTMLElement>("[data-testid='multi-select-idle']");
    if (multi !== null) multi.dataset.active = state.multiSelectIdle ? "true" : "false";
    const lasso = root.querySelector<HTMLElement>("[data-testid='lasso-toggle']");
    if (lasso !== null) lasso.dataset.active = state.lassoMode ? "true" : "false";
  }

  private syncTop(root: HTMLElement, world: InputWorldView): void {
    const top = root.querySelector<HTMLElement>("[data-testid='hud-top-bar']");
    if (top === null) return;
    const signature = `${world.age}|${world.pop}|${world.popCap}|${world.powerGenerated}|${world.powerUsed}|${this.registry.resources.types
      .map((res) => `${world.stocks[res.id] ?? 0}:${world.incomePerMin[res.id] ?? 0}`)
      .join(",")}`;
    if (signature === this.topSignature && top.childElementCount > 0) return;
    this.topSignature = signature;
    top.replaceChildren();
    for (const res of this.registry.resources.types) {
      const cell = this.doc.createElement("div");
      cell.className = "lm-res";
      cell.dataset.testid = `res-${res.id}`;
      cell.title = res.name;
      cell.append(createResourceIcon(this.doc, { id: res.id, name: res.name, colorHex: res.color_hex }));
      const label = this.doc.createElement("span");
      label.className = "lm-res-name";
      label.textContent = res.name;
      cell.append(label);
      const amount = this.doc.createElement("b");
      amount.textContent = String(world.stocks[res.id] ?? 0);
      const rate = this.doc.createElement("small");
      const income = world.incomePerMin[res.id] ?? 0;
      rate.textContent = `+${income}/min`;
      cell.append(amount, rate);
      top.append(cell);
    }

    const ageDef = this.registry.agesById.get(world.age);
    const age = this.doc.createElement("div");
    age.className = "lm-age-chip";
    age.dataset.testid = "hud-age";
    age.append(createAgeEmblem(this.doc));
    const ageLabel = this.doc.createElement("span");
    ageLabel.textContent = ageDef?.name ?? String(world.age);
    age.append(ageLabel);
    top.append(age);

    const pop = this.doc.createElement("div");
    pop.className = "lm-pop-chip";
    pop.dataset.testid = "hud-pop";
    pop.append(createPopIcon(this.doc));
    const popLabel = this.doc.createElement("span");
    popLabel.textContent = `${world.pop}/${world.popCap}`;
    pop.append(popLabel);
    top.append(pop);

    const ageUp = this.doc.createElement("button");
    ageUp.type = "button";
    ageUp.className = "lm-age-up";
    ageUp.dataset.testid = "hud-age-up";
    ageUp.textContent = "Age-Up";
    ageUp.addEventListener("click", () => this.controller.hudAction({ type: "ageUp" }));
    top.append(ageUp);

    if (world.age >= powerUnlockAge(this.registry)) {
      const bar = this.doc.createElement("div");
      bar.className = "lm-power";
      bar.dataset.testid = "hud-power";
      const fill = this.doc.createElement("span");
      const denom = Math.max(world.powerGenerated, 1);
      fill.style.width = `${Math.min(100, (world.powerUsed / denom) * 100)}%`;
      bar.append(fill);
      top.append(bar);
    }

    const menu = this.doc.createElement("button");
    menu.type = "button";
    menu.className = "lm-menu";
    menu.dataset.testid = "hud-menu";
    menu.textContent = "Menu";
    menu.addEventListener("click", () => this.controller.hudAction({ type: "pauseMenu" }));
    top.append(menu);
  }

  private syncFilter(root: HTMLElement, filter: SelectionFilter): void {
    for (const toggle of this.controller.config.filterToggles) {
      const btn = root.querySelector<HTMLElement>(`[data-testid='filter-${toggle.toLowerCase()}']`);
      if (btn !== null) btn.dataset.active = toggle === filter ? "true" : "false";
    }
  }

  private syncIdle(root: HTMLElement, civ: number, mil: number): void {
    const civBadge = root.querySelector<HTMLElement>("[data-testid='idle-civ-count']");
    if (civBadge !== null) civBadge.textContent = String(civ);
    const milBadge = root.querySelector<HTMLElement>("[data-testid='idle-mil-count']");
    if (milBadge !== null) milBadge.textContent = String(mil);
  }

  private iconButton(testId: string, iconId: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = this.doc.createElement("button");
    btn.type = "button";
    btn.dataset.testid = testId;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    btn.append(createCommandIcon(this.doc, iconId, title));
    btn.addEventListener("click", onClick);
    return btn;
  }

  private syncCommandPanel(root: HTMLElement, world: InputWorldView, visible: boolean): void {
    const panel = root.querySelector<HTMLElement>("[data-testid='hud-command-panel']");
    const dock = root.querySelector<HTMLElement>("[data-testid='hud-command-dock']");
    if (panel === null) return;
    const state = this.controller.getState();
    const signature = [
      visible ? "1" : "0",
      world.age,
      state.selectedUnits.join(","),
      state.selectedBuildings.join(","),
      state.multiBuild ? "1" : "0",
      this.layout,
    ].join("|");
    dock?.classList.toggle("lm-hidden", !visible);
    if (signature === this.commandSignature) return;
    this.commandSignature = signature;
    panel.replaceChildren();
    if (!visible) return;
    const grid = this.doc.createElement("div");
    grid.className = "lm-cmd";
    const civilians = selectedCivilians(this.registry, world, state.selectedUnits);
    if (civilians.length > 0) {
      const multi = this.iconButton("multi-build-toggle", "multi", "Multi-build", () =>
        this.controller.hudAction({ type: "toggleMultiBuild" }),
      );
      multi.dataset.active = state.multiBuild ? "true" : "false";
      grid.append(multi);
      const buildable = this.registry.buildings.filter((b) => b.age <= world.age && b.id !== "home_base");
      const limit = this.layout === "phone_landscape" ? 7 : 11;
      for (const building of buildable.slice(0, limit)) {
        grid.append(
          this.iconButton(`build-${building.id}`, building.id, building.name, () =>
            this.controller.hudAction({ type: "beginPlace", buildingId: building.id }),
          ),
        );
      }
    } else if (state.selectedBuildings.length > 0) {
      const building = world.buildings.find((b) => b.slot === state.selectedBuildings[0]);
      if (building !== undefined) {
        const trainable = this.registry.units.filter((u) => u.building_id === building.typeId && u.age <= world.age);
        for (const unit of trainable) {
          grid.append(
            this.iconButton(`train-${unit.id}`, unit.id, unit.name, () =>
              this.controller.hudAction({ type: "train", unitId: unit.id }),
            ),
          );
        }
      }
    } else if (state.selectedUnits.length > 0) {
      grid.append(
        this.iconButton("cmd-stop", "stop", "Stop", () => this.controller.hudAction({ type: "stop" })),
        this.iconButton("cmd-hold", "hold", "Hold", () => this.controller.hudAction({ type: "hold" })),
        this.iconButton("cmd-attack-move", "attack-move", "Attack-move", () =>
          this.controller.hudAction({ type: "attackMove" }),
        ),
      );
    }
    panel.append(grid);
  }

  private syncPortrait(root: HTMLElement, world: InputWorldView): void {
    const portrait = root.querySelector<HTMLElement>("[data-testid='hud-portrait']");
    if (portrait === null) return;
    const state = this.controller.getState();
    const units = world.entities.filter((entity) => state.selectedUnits.includes(entity.slot));
    const building = world.buildings.find((b) => b.slot === state.selectedBuildings[0]);
    const signature = `${units.map((u) => `${u.slot}:${u.hp}:${u.hpMax}`).join(",")}|${building?.slot ?? ""}:${building?.hp ?? 0}`;
    if (signature === this.portraitSignature && portrait.childElementCount > 0) return;
    this.portraitSignature = signature;
    portrait.replaceChildren();
    if (units.length > 1) {
      const grid = this.doc.createElement("div");
      grid.className = "lm-multi-portraits";
      grid.dataset.testid = "hud-multi-portraits";
      for (const unit of units.slice(0, 12)) {
        const def = this.registry.units.find((u) => u.id === unit.typeId);
        grid.append(createPortrait(this.doc, unit.typeId, def?.name ?? unit.typeId));
      }
      portrait.append(grid);
      return;
    }
    if (units.length === 1) {
      const unit = units[0];
      if (unit === undefined) return;
      const def = this.registry.units.find((u) => u.id === unit.typeId);
      portrait.append(createPortrait(this.doc, unit.typeId, def?.name ?? unit.typeId));
      const name = this.doc.createElement("div");
      name.className = "lm-portrait-name";
      name.textContent = def?.name ?? unit.typeId;
      const hp = this.doc.createElement("div");
      hp.className = "lm-hp";
      hp.dataset.testid = "hud-portrait-hp";
      const fill = this.doc.createElement("span");
      const ratio = unit.hpMax <= 0 ? 0 : Math.max(0, Math.min(1, unit.hp / unit.hpMax));
      fill.style.width = `${ratio * 100}%`;
      hp.append(fill);
      portrait.append(name, hp);
      return;
    }
    if (building !== undefined) {
      const def = this.registry.buildings.find((b) => b.id === building.typeId);
      portrait.append(createPortrait(this.doc, building.typeId, def?.name ?? building.typeId));
      const name = this.doc.createElement("div");
      name.className = "lm-portrait-name";
      name.textContent = def?.name ?? building.typeId;
      const hp = this.doc.createElement("div");
      hp.className = "lm-hp";
      const fill = this.doc.createElement("span");
      const ratio = building.hpMax <= 0 ? 0 : Math.max(0, Math.min(1, building.hp / building.hpMax));
      fill.style.width = `${ratio * 100}%`;
      hp.append(fill);
      portrait.append(name, hp);
    }
  }

  private syncToasts(root: HTMLElement, world: InputWorldView): void {
    const host = root.querySelector<HTMLElement>("[data-testid='hud-toasts']");
    if (host === null) return;
    let damaged = false;
    const next = new Map<string, number>();
    for (const entity of world.entities) {
      if (entity.owner !== world.playerId) continue;
      const key = `u${entity.slot}`;
      next.set(key, entity.hp);
      const before = this.lastHp.get(key);
      if (before !== undefined && entity.hp < before) damaged = true;
    }
    for (const building of world.buildings) {
      if (building.owner !== world.playerId) continue;
      const key = `b${building.slot}`;
      next.set(key, building.hp);
      const before = this.lastHp.get(key);
      if (before !== undefined && building.hp < before) damaged = true;
    }
    this.lastHp = next;
    const now = typeof performance === "undefined" ? Date.now() : performance.now();
    if (damaged && now > this.toastUntil) {
      this.toastUntil = now + 4500;
      const toast = this.doc.createElement("div");
      toast.className = "lm-toast";
      toast.dataset.testid = "hud-toast";
      toast.textContent = "Your village is under attack";
      host.append(toast);
      window.setTimeout(() => toast.remove(), 4200);
    }
  }
}
