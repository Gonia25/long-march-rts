/**
 * In-match diplomacy and tribute controls driven by lobby settings.
 */

import type { DataRegistry } from "../sim/data/registry";
import type { SkirmishLobbyConfig } from "../sim/serialization/index";

export interface MatchDiplomacyHost {
  post(message: unknown): void;
}

export function mountMatchDiplomacy(
  root: HTMLElement,
  registry: DataRegistry,
  lobby: SkirmishLobbyConfig,
  host: MatchDiplomacyHost,
): HTMLElement | undefined {
  if (!lobby.diplomacy && !lobby.tribute) return undefined;
  const bar = document.createElement("div");
  bar.dataset.testid = "match-diplomacy";
  bar.style.cssText =
    "position:absolute;right:calc(0.5rem + env(safe-area-inset-right,0px));top:calc(3.4rem + env(safe-area-inset-top,0px));left:auto;bottom:auto;z-index:7;display:flex;flex-direction:column;align-items:flex-end;gap:0.35rem;pointer-events:none;max-width:min(22rem,46vw);";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.dataset.testid = "match-diplomacy-toggle";
  toggle.textContent = "Diplomacy";
  toggle.style.pointerEvents = "auto";

  const panel = document.createElement("div");
  panel.dataset.testid = "match-diplomacy-panel";
  panel.style.cssText =
    "display:none;flex-wrap:wrap;gap:0.35rem;justify-content:flex-end;pointer-events:auto;background:rgba(0,0,0,0.55);padding:0.35rem;";
  toggle.addEventListener("click", () => {
    panel.style.display = panel.style.display === "none" ? "flex" : "none";
  });
  bar.append(toggle);

  const target = document.createElement("select");
  target.dataset.testid = "tribute-target";
  for (const slot of lobby.slots) {
    if (!slot.occupied || slot.kind === "closed" || slot.slot === 0) continue;
    const option = document.createElement("option");
    option.value = String(slot.slot);
    option.textContent = `Player ${slot.slot + 1}`;
    target.append(option);
  }

  if(!target.childElementCount) return undefined;
  panel.append(target);
  target.setAttribute("aria-label","Other player");
  if (lobby.diplomacy) {
    const stance = document.createElement("select");
    stance.dataset.testid = "diplomacy-stance";
    for (const label of ["Ally", "Neutral", "Enemy"]) {
      const option = document.createElement("option");
      option.value = label;
      option.textContent = label;
      stance.append(option);
    }
    const selectedSlot=()=>lobby.slots.find(s=>s.slot===Number(target.value));
    const refresh=()=>{stance.value=selectedSlot()?.stance??"Enemy";};
    target.addEventListener("change",refresh);
    refresh();
    stance.setAttribute("aria-label","Diplomatic stance");
    const apply = document.createElement("button");
    apply.type = "button";
    apply.dataset.testid = "diplomacy-apply";
    apply.textContent = lobby.lockTeams?"Teams locked":"Set stance";
    apply.disabled=stance.disabled=lobby.lockTeams;
    apply.addEventListener("click", () => {
      const current=selectedSlot();
      if(current && !lobby.lockTeams) current.stance=stance.value;
      host.post({
        type: "stance",
        stance: { playerId: Number(target.value || "1"), stance: stance.value },
      });
    });
    panel.append(stance, apply);
  }

  if (lobby.tribute) {
    for (let r = 0; r < registry.resources.types.length; r++) {
      const res = registry.resources.types[r];
      if (res === undefined) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.testid = `tribute-${res.id}`;
      btn.textContent = "Give "+registry.resources.carry_load_base+" "+res.name;
      btn.addEventListener("click", () => {
        host.post({
          type: "tribute",
          tribute: {
            fromPlayer: 0,
            toPlayer: Number(target.value || "1"),
            resourceIndex: r,
            amount: registry.resources.carry_load_base,
          },
        });
      });
      panel.append(btn);
    }
  }

  const result=document.createElement("span");
  result.dataset.testid="diplomacy-result";
  result.setAttribute("role","status");
  result.style.cssText="flex-basis:100%;text-align:right;color:#ffe4b2";
  panel.append(result);
  bar.append(panel);
  root.append(bar);
  return bar;
}
