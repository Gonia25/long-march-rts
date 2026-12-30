/**
 * Self-hosted OFL fonts. Paths are resolved against Vite `BASE_URL`
 * so GitHub Pages (`/long-march-rts/`) and local preview both work.
 */

export const FONT_STYLE_ID = "lm-theme-fonts";

export interface FontFaceSpec {
  family: string;
  file: string;
  weight: string;
  style: "normal" | "italic";
}

export const THEME_FONTS: readonly FontFaceSpec[] = [
  { family: "LM Cinzel", file: "fonts/cinzel/cinzel-latin-variable.woff2", weight: "400 900", style: "normal" },
  { family: "LM Cormorant", file: "fonts/cormorant/cormorant-latin-variable.woff2", weight: "500 700", style: "normal" },
  { family: "LM Cormorant", file: "fonts/cormorant/cormorant-latin-italic.woff2", weight: "500 600", style: "italic" },
  { family: "LM Source Sans", file: "fonts/source-sans/source-sans-latin-variable.woff2", weight: "400 700", style: "normal" },
  { family: "LM Orbitron", file: "fonts/orbitron/orbitron-latin-variable.woff2", weight: "500 900", style: "normal" },
  { family: "LM Exo", file: "fonts/exo2/exo2-latin-variable.woff2", weight: "400 700", style: "normal" },
];

export function fontFaceCss(baseUrl: string): string {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return THEME_FONTS.map(
    (face) => `@font-face {
  font-family: "${face.family}";
  src: url("${base}${face.file}") format("woff2");
  font-weight: ${face.weight};
  font-style: ${face.style};
  font-display: swap;
}`,
  ).join("\n");
}

export function resolveBaseUrl(explicit?: string): string {
  if (explicit !== undefined && explicit.length > 0) {
    return explicit.endsWith("/") ? explicit : `${explicit}/`;
  }
  const viteBase = import.meta.env.BASE_URL;
  if (typeof viteBase === "string" && viteBase.length > 0) {
    return viteBase.endsWith("/") ? viteBase : `${viteBase}/`;
  }
  return "./";
}
