/** Complete Long March UI kit stylesheet. Injected by {@link applyTheme}. */

export const THEME_STYLE_ID = "lm-theme-styles";

export const THEME_CSS = `
.lm-theme, .lm-theme * { box-sizing: border-box; }
.lm-theme {
  --lm-safe-t: env(safe-area-inset-top, 0px);
  --lm-safe-r: env(safe-area-inset-right, 0px);
  --lm-safe-b: env(safe-area-inset-bottom, 0px);
  --lm-safe-l: env(safe-area-inset-left, 0px);
  color: var(--lm-ink);
  color-scheme: dark;
  font-family: "LM Source Sans", "LM Cormorant", Palatino, serif;
  font-size: 16px;
  line-height: 1.35;
  -webkit-tap-highlight-color: transparent;
}
.lm-theme[data-era="ancient"],
.lm-theme[data-era="medieval"],
.lm-theme[data-era="gunpowder"] {
  font-family: "LM Cormorant", "LM Source Sans", Palatino, serif;
}
.lm-theme[data-era="modern"],
.lm-theme[data-era="future"] {
  font-family: "LM Exo", "LM Source Sans", sans-serif;
}
.lm-display {
  font-family: "LM Cinzel", "LM Cormorant", serif;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  font-weight: 700;
}
.lm-theme[data-era="modern"] .lm-display,
.lm-theme[data-era="future"] .lm-display {
  font-family: "LM Orbitron", "LM Exo", sans-serif;
  letter-spacing: 0.18em;
}

.lm-panel {
  position: relative;
  padding: 1.35rem 1.55rem 1.25rem;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-panel) 92%, white 8%), var(--lm-panel-alt));
  border: 1px solid var(--lm-trim);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--lm-panel-edge) 70%, black),
    0 12px 32px var(--lm-shadow),
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 35%, transparent),
    inset 0 0 0 3px color-mix(in srgb, var(--lm-bg-deep) 55%, transparent);
  color: var(--lm-ink);
  overflow: hidden;
}
.lm-panel::before {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 0;
  background-image: var(--lm-frame-corners);
  background-repeat: no-repeat;
  background-size: 40px 40px;
  background-position: 0 0, 100% 0, 0 100%, 100% 100%;
  opacity: 0.95;
}
.lm-theme[data-era="ancient"] .lm-panel {
  background-image:
    repeating-linear-gradient(90deg, transparent 0 11px, rgba(0,0,0,0.06) 11px 12px),
    linear-gradient(180deg, #4a3220, #2a1c12);
}
.lm-theme[data-era="medieval"] .lm-panel {
  background-image:
    radial-gradient(circle at 20% 10%, rgba(255,255,255,0.05), transparent 40%),
    linear-gradient(180deg, #34323c, #221f28);
}
.lm-theme[data-era="industrial"] .lm-panel {
  background-image:
    repeating-linear-gradient(0deg, transparent 0 18px, rgba(255,255,255,0.03) 18px 19px),
    linear-gradient(180deg, #32383c, #1e2428);
}
.lm-theme[data-era="future"] .lm-panel {
  background-image:
    linear-gradient(135deg, rgba(122,92,255,0.12), transparent 40%),
    linear-gradient(180deg, #141c30, #0c1220);
  box-shadow: 0 0 24px var(--lm-glow), 0 12px 32px var(--lm-shadow);
}

.lm-btn {
  appearance: none;
  position: relative;
  min-height: var(--lm-touch);
  min-width: var(--lm-touch);
  padding: 0.55rem 1.15rem;
  border: 1px solid var(--lm-trim);
  color: var(--lm-ink);
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim) 18%, var(--lm-panel)), var(--lm-panel-alt) 55%, color-mix(in srgb, var(--lm-bg-deep) 40%, var(--lm-panel)));
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 50%, transparent),
    inset 0 -2px 0 color-mix(in srgb, var(--lm-bg-deep) 55%, transparent),
    0 2px 0 color-mix(in srgb, var(--lm-bg-deep) 80%, black);
  font: inherit;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  transition: transform 80ms ease, filter 80ms ease, box-shadow 80ms ease, background 80ms ease;
}
.lm-theme[data-era="ancient"] .lm-btn,
.lm-theme[data-era="medieval"] .lm-btn,
.lm-theme[data-era="gunpowder"] .lm-btn {
  font-family: "LM Cinzel", serif;
  font-size: 0.82rem;
}
.lm-theme[data-era="modern"] .lm-btn,
.lm-theme[data-era="future"] .lm-btn {
  font-family: "LM Orbitron", sans-serif;
  font-size: 0.72rem;
  letter-spacing: 0.12em;
}
.lm-btn:hover, .lm-btn[data-hover="true"] {
  filter: brightness(1.12);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 55%, transparent),
    0 0 16px var(--lm-glow),
    0 2px 0 color-mix(in srgb, var(--lm-bg-deep) 80%, black);
}
.lm-btn:active, .lm-btn[data-pressed="true"] {
  transform: translateY(1px);
  filter: brightness(0.92);
  box-shadow: inset 0 2px 6px rgba(0,0,0,0.45);
}
.lm-btn:disabled, .lm-btn[data-disabled="true"] {
  opacity: 0.45;
  filter: grayscale(0.4);
  cursor: not-allowed;
  transform: none;
}
.lm-btn-primary {
  background: linear-gradient(180deg, var(--lm-trim-bright), var(--lm-trim));
  color: var(--lm-bg-deep);
  border-color: var(--lm-trim-bright);
}
.lm-btn-danger {
  background: linear-gradient(180deg, var(--lm-accent-hot), var(--lm-danger));
  color: #fff6ee;
  border-color: var(--lm-accent-hot);
}
.lm-btn-ghost {
  background: transparent;
}

.lm-tooltip {
  position: fixed;
  z-index: 80;
  max-width: 16rem;
  padding: 0.45rem 0.65rem;
  pointer-events: none;
  background: var(--lm-panel-alt);
  border: 1px solid var(--lm-trim);
  color: var(--lm-ink);
  font-size: 0.82rem;
  box-shadow: 0 8px 20px var(--lm-shadow);
}
.lm-tooltip[hidden] { display: none; }

.lm-resbar {
  display: flex;
  align-items: stretch;
  gap: 0.35rem;
  padding: calc(0.38rem + var(--lm-safe-t)) calc(0.55rem + var(--lm-safe-r)) 0.38rem calc(0.55rem + var(--lm-safe-l));
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim) 16%, var(--lm-bg-deep)), color-mix(in srgb, var(--lm-bg) 70%, transparent));
  border-bottom: 2px solid color-mix(in srgb, var(--lm-trim) 70%, transparent);
  box-shadow: 0 8px 18px var(--lm-shadow);
  pointer-events: auto;
}
.lm-res {
  display: flex;
  align-items: center;
  gap: 0.32rem;
  min-height: 2.5rem;
  padding: 0.18rem 0.5rem;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-panel) 88%, white 6%), var(--lm-panel-alt));
  border: 1px solid color-mix(in srgb, var(--lm-trim) 55%, transparent);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 28%, transparent);
}
.lm-res b {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  min-width: 2.4rem;
}
.lm-res small { color: var(--lm-ink-muted); font-size: 0.68rem; }
.lm-res .lm-icon { display: block; width: 32px; height: 32px; filter: drop-shadow(0 1px 1px rgba(0,0,0,0.45)); }

.lm-idle {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--lm-touch);
  height: var(--lm-touch);
  border: 1px solid var(--lm-trim);
  background: var(--lm-panel);
  color: var(--lm-ink);
  cursor: pointer;
  padding: 0;
}
.lm-idle-badge {
  position: absolute;
  top: -0.3rem;
  right: -0.3rem;
  min-width: 1.2rem;
  height: 1.2rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: var(--lm-accent);
  color: #fff8ee;
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.2rem;
  text-align: center;
  border: 1px solid var(--lm-trim-bright);
}

.lm-minimap-frame {
  position: relative;
  display: inline-block;
  padding: 12px;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim) 18%, var(--lm-panel)), var(--lm-panel-alt));
  border: 2px solid var(--lm-trim);
  box-shadow:
    0 10px 24px var(--lm-shadow),
    inset 0 0 0 1px var(--lm-panel-edge),
    inset 0 0 0 4px color-mix(in srgb, var(--lm-bg-deep) 55%, transparent);
}
.lm-minimap-frame canvas, .lm-minimap-frame .lm-minimap-slot {
  display: block;
  background: #1a2418;
  width: 176px;
  height: 176px;
}
.lm-phone .lm-minimap-frame canvas, .lm-phone .lm-minimap-frame .lm-minimap-slot {
  width: 108px;
  height: 108px;
}

.lm-filter {
  display: inline-flex;
  border: 1px solid var(--lm-trim);
  background: var(--lm-panel);
  overflow: hidden;
}
.lm-filter button {
  min-height: var(--lm-touch);
  min-width: var(--lm-touch);
  padding: 0 0.75rem;
  border: 0;
  background: transparent;
  color: var(--lm-ink);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.lm-filter button[data-active="true"] {
  background: var(--lm-trim);
  color: var(--lm-bg-deep);
}

.lm-attack {
  width: var(--lm-touch);
  height: var(--lm-touch);
  border: 1px solid var(--lm-trim);
  background: var(--lm-panel);
  color: var(--lm-trim-bright);
  font-family: "LM Cinzel", serif;
  font-weight: 900;
  font-size: 1.15rem;
  cursor: pointer;
}
.lm-attack[data-armed="true"] {
  background: var(--lm-danger);
  color: #fff;
  box-shadow: 0 0 14px var(--lm-glow);
}

.lm-banner {
  position: absolute;
  left: 50%;
  top: 18%;
  transform: translateX(-50%);
  min-width: min(36rem, 86vw);
  padding: 1.1rem 1.6rem 1.2rem;
  text-align: center;
  z-index: 30;
  animation: lm-banner-in 280ms ease;
}
.lm-banner h2 { margin: 0 0 0.25rem; color: var(--lm-trim-bright); }
.lm-banner p { margin: 0; color: var(--lm-ink); }
.lm-era-stage {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background:
    radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--lm-trim) 16%, transparent), transparent 46%),
    var(--lm-bg-deep);
}
.lm-era-stage .lm-banner { position: relative; left: auto; top: auto; transform: none; }
@keyframes lm-banner-in {
  from { opacity: 0.35; transform: translateX(-50%) translateY(-8px) scale(0.99); }
  to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
}
.lm-era-stage .lm-banner { animation-name: lm-banner-in-static; }
@keyframes lm-banner-in-static {
  from { opacity: 0.35; transform: translateY(-8px); }
  to { opacity: 1; transform: none; }
}

.lm-end {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--lm-bg-deep) 72%, transparent);
  z-index: 40;
  padding: calc(1rem + var(--lm-safe-t)) calc(1rem + var(--lm-safe-r)) calc(1rem + var(--lm-safe-b)) calc(1rem + var(--lm-safe-l));
}
.lm-end-card { width: min(32rem, 100%); padding: 1.6rem 1.5rem 1.3rem; text-align: center; }
.lm-end-card h1 { margin: 0 0 0.4rem; font-size: clamp(1.6rem, 4vw, 2.4rem); }
.lm-end-actions { display: flex; gap: 0.6rem; justify-content: center; margin-top: 1.1rem; flex-wrap: wrap; }

.lm-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background:
    radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--lm-trim) 18%, transparent), transparent 45%),
    var(--lm-bg-deep);
  z-index: 50;
}
.lm-loading-card { width: min(28rem, 90vw); padding: 1.4rem 1.3rem; text-align: center; }
.lm-progress {
  margin-top: 0.9rem;
  height: 0.7rem;
  background: var(--lm-bg);
  border: 1px solid var(--lm-trim);
  overflow: hidden;
}
.lm-progress > span {
  display: block;
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, var(--lm-trim), var(--lm-trim-bright));
  box-shadow: 0 0 12px var(--lm-glow);
}

.lm-toasts {
  position: absolute;
  right: calc(0.8rem + var(--lm-safe-r));
  bottom: calc(0.8rem + var(--lm-safe-b));
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  z-index: 60;
  pointer-events: none;
}
.lm-toast {
  min-width: 12rem;
  max-width: 20rem;
  padding: 0.55rem 0.75rem;
  background: var(--lm-panel);
  border: 1px solid var(--lm-trim);
  box-shadow: 0 8px 18px var(--lm-shadow);
  animation: lm-toast-in 240ms ease;
}
@keyframes lm-toast-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}

.lm-screen {
  position: absolute;
  inset: 0;
  overflow: auto;
  height: 100%;
  background:
    radial-gradient(circle at 12% 0%, color-mix(in srgb, var(--lm-trim) 12%, transparent), transparent 36%),
    repeating-linear-gradient(90deg, transparent 0 18px, rgba(255,255,255,0.015) 18px 19px),
    var(--lm-bg);
  color: var(--lm-ink);
  padding: calc(0.8rem + var(--lm-safe-t)) calc(0.8rem + var(--lm-safe-r)) calc(0.8rem + var(--lm-safe-b)) calc(0.8rem + var(--lm-safe-l));
}
.lm-screen-inner { position: relative; z-index: 2; min-height: 100%; }

.lm-menu {
  display: grid;
  grid-template-columns: minmax(16rem, 22rem) 1fr;
  gap: 1.2rem;
  min-height: calc(100dvh - 1.6rem - var(--lm-safe-t) - var(--lm-safe-b));
  align-items: center;
}
.lm-menu-brand { padding: 1.2rem 0.4rem; }
.lm-logo {
  margin: 0;
  font-size: clamp(2.1rem, 6vw, 4.2rem);
  line-height: 0.95;
  background: linear-gradient(180deg, var(--lm-trim-bright), var(--lm-trim) 55%, var(--lm-accent));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 0 rgba(0,0,0,0.55));
}
.lm-logo-sub {
  margin: 0.55rem 0 0;
  color: var(--lm-ink-muted);
  font-style: italic;
  font-size: 1.05rem;
}
.lm-menu-nav { display: flex; flex-direction: column; gap: 0.45rem; margin-top: 1.2rem; }
.lm-menu-nav .lm-btn { width: 100%; text-align: left; }
.lm-menu-stage { position: relative; min-height: 22rem; height: min(72vh, 38rem); padding: 0; }
.lm-menu-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.lm-era-chip {
  position: absolute;
  right: 0.8rem;
  bottom: 0.8rem;
  padding: 0.35rem 0.7rem;
  border: 1px solid var(--lm-trim);
  background: color-mix(in srgb, var(--lm-panel) 80%, transparent);
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.lm-lobby {
  display: grid;
  grid-template-columns: 1.55fr 0.85fr;
  gap: 0.8rem;
}
.lm-lobby h1, .lm-campaign h1, .lm-options h1, .lm-stats h1, .lm-pause h1 {
  margin: 0 0 0.7rem;
  font-size: 1.4rem;
}
.lm-lobby h2, .lm-options h2, .lm-stats h2, .lm-campaign h3 { margin: 0 0 0.45rem; }
.lm-fields { gap: 0.32rem; }
.lm-field select { min-height: 40px; }
.lm-slot {
  display: grid;
  grid-template-columns: 1.5rem minmax(4.8rem, 0.7fr) minmax(9.2rem, 1.4fr) minmax(4.4rem, 0.65fr) minmax(3.6rem, 0.45fr) minmax(10.8rem, 1.35fr);
  gap: 0.35rem;
  align-items: center;
  padding: 0.35rem;
  margin-bottom: 0.35rem;
  background: color-mix(in srgb, var(--lm-panel) 80%, transparent);
  border: 1px solid color-mix(in srgb, var(--lm-trim) 35%, transparent);
}
.lm-slot-color { display: flex; align-items: center; gap: 0.3rem; }
.lm-slot-color select { min-width: 3.4rem; padding-right: 1.2rem; }
.lm-theme select,
.lm-slot select,
.lm-field select {
  -webkit-appearance: none;
  appearance: none;
  min-height: var(--lm-touch);
  width: 100%;
  background-color: var(--lm-bg-deep);
  background-image:
    linear-gradient(45deg, transparent 50%, var(--lm-trim-bright) 50%),
    linear-gradient(135deg, var(--lm-trim-bright) 50%, transparent 50%),
    linear-gradient(180deg, color-mix(in srgb, var(--lm-panel) 70%, black), var(--lm-bg));
  background-position:
    calc(100% - 14px) 50%,
    calc(100% - 9px) 50%,
    0 0;
  background-size: 5px 5px, 5px 5px, 100% 100%;
  background-repeat: no-repeat;
  color: var(--lm-ink);
  border: 1px solid var(--lm-trim);
  font: inherit;
  font-size: 16px;
  padding: 0 1.6rem 0 0.55rem;
}
.lm-theme select option,
.lm-theme option {
  background: var(--lm-panel-alt);
  color: var(--lm-ink);
}
.lm-field input[type="range"] {
  min-height: var(--lm-touch);
  width: 100%;
  accent-color: var(--lm-trim);
  background: transparent;
}
.lm-swatch {
  width: 1.4rem;
  height: 1.4rem;
  border: 1px solid var(--lm-trim);
  display: inline-block;
}
.lm-fields { display: grid; gap: 0.45rem; }
.lm-field { display: grid; gap: 0.2rem; }
.lm-field label { font-size: 0.78rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--lm-ink-muted); }
.lm-toggles { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.lm-toggle {
  min-height: var(--lm-touch);
  padding: 0 0.7rem;
  border: 1px solid var(--lm-trim);
  background: var(--lm-panel-alt);
  color: var(--lm-ink);
  cursor: pointer;
  font: inherit;
}
.lm-toggle[data-on="true"] { background: var(--lm-trim); color: var(--lm-bg-deep); }
.lm-lobby-actions, .lm-screen-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 0.8rem;
  flex-wrap: wrap;
}
.lm-screen-actions {
  position: sticky;
  bottom: 0;
  padding: 0.55rem 0 0.15rem;
  background: linear-gradient(180deg, transparent, var(--lm-bg) 28%);
}
.lm-stock {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  font-variant-numeric: tabular-nums;
  font-size: 0.85rem;
}

.lm-tabs { display: flex; gap: 0.35rem; margin-bottom: 0.7rem; flex-wrap: wrap; }
.lm-mission {
  display: grid;
  gap: 0.3rem;
  margin-bottom: 0.5rem;
  cursor: pointer;
  text-align: left;
  width: 100%;
  color: inherit;
  font: inherit;
  padding: 1.45rem 1.7rem 1.3rem 1.85rem;
}
.lm-mission[data-active="true"] { outline: 2px solid var(--lm-trim-bright); }
.lm-mission h3 { margin: 0; font-size: 1.05rem; }
.lm-mission p {
  margin: 0;
  color: var(--lm-ink-muted);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.lm-campaign-blurb { margin: 0 0 0.75rem; color: var(--lm-ink-muted); }
.lm-campaign-list { display: grid; gap: 0.5rem; }
.lm-campaign-card { min-height: 44px; }
.lm-campaign-meta {
  font-size: 0.82rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--lm-trim-bright);
}

.lm-pause-card { width: min(24rem, 100%); margin: 8vh auto 0; padding: 1.2rem; }
.lm-pause-card .lm-btn { width: 100%; margin-top: 0.4rem; }

.lm-stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.7rem;
}
.lm-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.lm-table th, .lm-table td { border-bottom: 1px solid color-mix(in srgb, var(--lm-trim) 30%, transparent); padding: 0.35rem 0.3rem; text-align: left; }
.lm-spark {
  width: 100%;
  height: 88px;
  display: block;
  background: color-mix(in srgb, var(--lm-bg) 70%, black);
}

.lm-hud-gallery {
  position: relative;
  min-height: 100%;
  height: 100%;
  overflow: hidden;
  background:
    radial-gradient(circle at 30% 20%, rgba(255,255,255,0.05), transparent 40%),
    linear-gradient(180deg, #2a3a22, #1a2418 40%, #12180f);
}
.lm-hud-command {
  position: absolute;
  right: calc(0.7rem + var(--lm-safe-r));
  bottom: calc(4.4rem + var(--lm-safe-b));
  width: min(18rem, 42vw);
  padding: 0.7rem 0.8rem;
}
.lm-hud-command h2 { margin: 0 0 0.35rem; font-size: 0.95rem; }
.lm-hud-command p { margin: 0; color: var(--lm-ink-muted); font-size: 0.82rem; }
.lm-hud-gallery .lm-resbar { position: absolute; left: 0; right: 0; top: 0; }
.lm-hud-bl { position: absolute; left: calc(0.6rem + var(--lm-safe-l)); bottom: calc(0.6rem + var(--lm-safe-b)); }
.lm-hud-bc { position: absolute; left: 50%; bottom: calc(0.7rem + var(--lm-safe-b)); transform: translateX(-50%); display: flex; gap: 0.4rem; }
.lm-border-slot { position: absolute; }
.lm-preview-nav {
  position: sticky;
  top: 0;
  z-index: 70;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding: 0.3rem;
  background: color-mix(in srgb, var(--lm-bg-deep) 92%, transparent);
  border-bottom: 1px solid var(--lm-trim);
}
.lm-preview-nav button { min-height: 32px; min-width: 32px; font-size: 0.68rem; padding: 0.2rem 0.45rem; }
.lm-preview-stage { position: relative; flex: 1; min-height: 0; }
.lm-preview-stage > .lm-screen,
.lm-preview-stage > .lm-hud-gallery,
.lm-preview-stage > .lm-loading,
.lm-preview-stage > .lm-end,
.lm-preview-stage > .lm-era-stage { min-height: 100%; }

.lm-logo-rule {
  display: block;
  width: 8.5rem;
  height: 2px;
  margin: 0.7rem 0 0.15rem;
  background: linear-gradient(90deg, var(--lm-trim), transparent);
}
.lm-hud-gallery .lm-filter { pointer-events: auto; }
.lm-end-card, .lm-loading-card, .lm-pause-card { padding: 1.35rem 1.4rem 1.2rem; }

@media (max-width: 1180px) {
  .lm-lobby { grid-template-columns: 1fr; }
}
@media (max-width: 980px) {
  .lm-menu { grid-template-columns: 1fr; }
  .lm-menu-stage { min-height: 16rem; height: 18rem; order: -1; }
  .lm-stats-grid { grid-template-columns: 1fr; }
  .lm-slot { grid-template-columns: 1.5rem 1fr 1fr; }
}
@media (max-height: 430px) {
  .lm-menu { grid-template-columns: minmax(12rem, 16rem) 1fr; align-items: stretch; }
  .lm-menu-stage { min-height: 10rem; height: auto; order: 0; }
  .lm-logo { font-size: 1.8rem; }
  .lm-menu-nav { gap: 0.28rem; margin-top: 0.6rem; }
  .lm-res small { display: none; }
  .lm-minimap-frame canvas, .lm-minimap-frame .lm-minimap-slot { width: 108px; height: 108px; }
  .lm-hud-command { display: none; }
  .lm-preview-nav button { min-height: 36px; }
}
@media (max-width: 740px) and (orientation: landscape) {
  .lm-lobby { grid-template-columns: 1fr; }
  .lm-slot { grid-template-columns: 1.4rem 1fr 1fr; }
}
`;
