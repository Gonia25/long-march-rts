import { ornateCornersSvg } from "./frames";
import { applyMaterialTextures } from "./materials";
import { cssVarsFor } from "./tokens";
import { FONT_STYLE_ID, fontFaceCss, resolveBaseUrl } from "./fonts";
import { THEME_CSS, THEME_STYLE_ID } from "./themeCss";
import type { ThemeEraId } from "./types";

export interface ApplyThemeOptions {
  document?: Document;
  era?: ThemeEraId;
  baseUrl?: string;
  root?: HTMLElement;
}

export function applyTheme(options: ApplyThemeOptions = {}): HTMLElement {
  const doc = options.document ?? document;
  const era = options.era ?? "medieval";
  const root = options.root ?? doc.documentElement;
  ensureFonts(doc, resolveBaseUrl(options.baseUrl));
  ensureStyles(doc);
  root.classList.add("lm-theme");
  root.style.colorScheme = "dark";
  setThemeEra(root, era);
  return root;
}

export function setThemeEra(root: HTMLElement, era: ThemeEraId): void {
  root.dataset.era = era;
  const vars = cssVarsFor(era);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
  applyMaterialTextures(root, era);
  root.style.setProperty("--lm-frame-corners", `url("${ornateCornersSvg(era)}")`);
}

function ensureFonts(doc: Document, baseUrl: string): void {
  if (doc.getElementById(FONT_STYLE_ID) !== null) return;
  const style = doc.createElement("style");
  style.id = FONT_STYLE_ID;
  style.textContent = fontFaceCss(baseUrl);
  doc.head.append(style);
}

function ensureStyles(doc: Document): void {
  if (doc.getElementById(THEME_STYLE_ID) !== null) return;
  const style = doc.createElement("style");
  style.id = THEME_STYLE_ID;
  style.textContent = THEME_CSS;
  doc.head.append(style);
}
