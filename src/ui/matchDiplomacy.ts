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
    "position:absolute;left:0.5rem;bottom:0.5rem;z-index:7;display:flex;flex-wrap:wrap;gap:0.35rem;pointer-events:auto;max-width:70%;";

  const target = document.createElement("select");
  target.dataset.testid = "tribute-target";
  for (const slot of lobby.slots) {
    if (!slot.occupied || slot.kind === "closed" || slot.slot === 0) continue;
    const option = document.createElement("option");
    option.value = String(slot.slot);
    option.textContent = `Player ${slot.slot + 1}`;
    target.append(option);
  }

  if (lobby.diplomacy) {
    const stance = document.createElement("select");
    stance.dataset.testid = "diplomacy-stance";
    for (const label of ["Ally", "Neutral", "Enemy"]) {
      const option = document.createElement("option");
      option.value = label;
      option.textContent = label;
      stance.append(option);
    }
    const apply = document.createElement("button");
    apply.type = "button";
    apply.dataset.testid = "diplomacy-apply";
    apply.textContent = "Set stance";
    apply.addEventListener("click", () => {
      host.post({
        type: "stance",
        stance: { playerId: Number(target.value || "1"), stance: stance.value },
      });
    });
    bar.append(stance, apply);
  }

  if (lobby.tribute) {
    bar.append(target);
    for (let r = 0; r < registry.resources.types.length; r++) {
      const res = registry.resources.types[r];
      if (res === undefined) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.testid = `tribute-${res.id}`;
      btn.textContent = `Tribute ${res.name}`;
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
      bar.append(btn);
    }
  }

  root.append(bar);
  return bar;
}
