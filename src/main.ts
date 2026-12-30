/**
 * Wave 0 placeholder bootstrap.
 * Later waves replace this with the Worker bridge, renderer, HUD, and PWA.
 * Counts come from DataRegistry — no gameplay numbers are hardcoded here.
 */

import { DataRegistry } from "./sim/data/registry";

const TITLE = "LONG MARCH";

async function fetchJson(fileName: string): Promise<unknown> {
  const url = `${import.meta.env.BASE_URL}data/${fileName}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<unknown>;
}

function renderStatus(root: HTMLElement, registry: DataRegistry): void {
  const counts = registry.counts();
  root.replaceChildren();

  const heading = document.createElement("h1");
  heading.textContent = TITLE;
  heading.dataset.testid = "game-title";

  const subtitle = document.createElement("p");
  subtitle.className = "subtitle";
  subtitle.textContent = "Wave 0 foundation — deterministic sim, data registry, and GitHub Pages shell.";

  const list = document.createElement("dl");
  list.dataset.testid = "registry-counts";
  const rows: Array<[string, number]> = [
    ["Ages", counts.ages],
    ["Resources", counts.resources],
    ["Buildings", counts.buildings],
    ["Units", counts.units],
    ["Warrior Heroes", counts.warriorHeroes],
    ["Mercenaries", counts.mercenaries],
    ["Technologies", counts.technologies],
    ["Civilizations", counts.civilizations],
    ["Map types", counts.mapTypesExcludingRandom],
    ["Map types including Random", counts.mapTypes],
    ["Map sizes", counts.mapSizes],
    ["Game modes", counts.modes],
    ["Tutorial missions", counts.tutorialMissions],
    ["Story missions", counts.storyMissions],
  ];
  for (const [label, value] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = String(value);
    dd.dataset.count = label;
    list.append(dt, dd);
  }

  const ready = document.createElement("p");
  ready.dataset.testid = "boot-ready";
  ready.textContent = "DataRegistry loaded with 0 errors.";

  root.append(heading, subtitle, list, ready);
}

function renderError(root: HTMLElement, error: unknown): void {
  root.replaceChildren();
  const heading = document.createElement("h1");
  heading.textContent = TITLE;
  const message = document.createElement("pre");
  message.dataset.testid = "boot-error";
  message.textContent = error instanceof Error ? error.message : String(error);
  root.append(heading, message);
}

async function boot(): Promise<void> {
  const root = document.getElementById("app");
  if (root === null) {
    throw new Error("Missing #app root");
  }
  try {
    const registry = await DataRegistry.load((fileName) => fetchJson(fileName));
    renderStatus(root, registry);
    document.documentElement.dataset.bootReady = "true";
  } catch (error) {
    renderError(root, error);
    throw error;
  }
}

void boot();
