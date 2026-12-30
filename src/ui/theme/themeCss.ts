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
  background-color: var(--lm-panel);
  background-image:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-panel) 55%, transparent), color-mix(in srgb, var(--lm-panel-alt) 70%, transparent)),
    var(--lm-tex-panel);
  background-size: auto, 192px 192px;
  background-blend-mode: multiply, normal;
  border: 2px solid color-mix(in srgb, var(--lm-trim) 82%, black);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--lm-bg-deep) 80%, black),
    0 0 0 4px color-mix(in srgb, var(--lm-trim) 28%, transparent),
    0 18px 40px var(--lm-shadow),
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 45%, transparent),
    inset 0 -10px 18px color-mix(in srgb, var(--lm-bg-deep) 45%, transparent),
    inset 0 0 0 3px color-mix(in srgb, var(--lm-bg-deep) 40%, transparent);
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
  background-size: 52px 52px;
  background-position: 0 0, 100% 0, 0 100%, 100% 100%;
  opacity: 0.98;
  z-index: 2;
}
.lm-panel::after {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 0;
  background-image: var(--lm-tex-grain);
  background-size: 96px 96px;
  mix-blend-mode: overlay;
  opacity: 0.45;
  z-index: 1;
}
.lm-panel > * { position: relative; z-index: 3; }
.lm-theme[data-era="ancient"] .lm-panel {
  border-radius: 3px;
  box-shadow:
    0 0 0 1px #2a180c,
    0 0 0 5px #6a4a2c,
    0 18px 40px var(--lm-shadow),
    inset 0 2px 0 rgba(232, 210, 160, 0.28),
    inset 0 -12px 20px rgba(20, 10, 4, 0.45);
}
.lm-theme[data-era="medieval"] .lm-panel {
  background-image:
    linear-gradient(180deg, rgba(255,255,255,0.06), rgba(0,0,0,0.22)),
    var(--lm-tex-panel);
}
.lm-theme[data-era="gunpowder"] .lm-panel {
  background-image:
    linear-gradient(180deg, rgba(255,220,140,0.08), rgba(0,0,0,0.28)),
    var(--lm-tex-panel);
}
.lm-theme[data-era="industrial"] .lm-panel {
  border-radius: 2px;
  background-image:
    linear-gradient(180deg, rgba(255,255,255,0.08), rgba(0,0,0,0.28)),
    var(--lm-tex-panel);
  box-shadow:
    0 0 0 1px #1a1e22,
    0 0 0 4px #5a646c,
    0 16px 36px var(--lm-shadow),
    inset 0 1px 0 rgba(255,255,255,0.18),
    inset 0 -8px 16px rgba(0,0,0,0.4);
}
.lm-theme[data-era="modern"] .lm-panel,
.lm-theme[data-era="future"] .lm-panel {
  background-image:
    linear-gradient(135deg, color-mix(in srgb, var(--lm-trim) 18%, transparent), transparent 42%),
    var(--lm-tex-panel);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--lm-trim) 70%, black),
    0 0 28px var(--lm-glow),
    0 16px 36px var(--lm-shadow),
    inset 0 0 24px color-mix(in srgb, var(--lm-trim) 12%, transparent);
}
.lm-theme[data-era="future"] .lm-panel::after,
.lm-theme[data-era="modern"] .lm-panel::after {
  background-image:
    repeating-linear-gradient(180deg, transparent 0 3px, rgba(255,255,255,0.035) 3px 4px),
    var(--lm-tex-grain);
  animation: lm-scan 7s linear infinite;
  mix-blend-mode: screen;
  opacity: 0.35;
}
@keyframes lm-scan {
  from { background-position: 0 0, 0 0; }
  to { background-position: 0 48px, 0 0; }
}

.lm-btn {
  appearance: none;
  position: relative;
  min-height: var(--lm-touch);
  min-width: var(--lm-touch);
  padding: 0.62rem 1.2rem;
  border: 1px solid color-mix(in srgb, var(--lm-trim) 85%, black);
  color: var(--lm-ink);
  background-color: var(--lm-panel);
  background-image:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim-bright) 22%, transparent), transparent 38%, rgba(0,0,0,0.28)),
    var(--lm-tex-button);
  background-size: auto, 160px 160px;
  background-blend-mode: overlay, normal;
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 55%, transparent),
    inset 0 -3px 0 color-mix(in srgb, var(--lm-bg-deep) 70%, black),
    inset 3px 0 0 color-mix(in srgb, var(--lm-trim) 18%, transparent),
    inset -3px 0 0 color-mix(in srgb, var(--lm-bg-deep) 35%, transparent),
    0 3px 0 color-mix(in srgb, var(--lm-bg-deep) 85%, black),
    0 8px 16px var(--lm-shadow);
  font: inherit;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  transition: transform 90ms ease, filter 90ms ease, box-shadow 90ms ease, background 90ms ease;
}
.lm-btn::before {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 3px;
  border: 1px solid color-mix(in srgb, var(--lm-trim) 35%, transparent);
  opacity: 0.7;
}
.lm-btn::after {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 0;
  background-image: var(--lm-frame-corners);
  background-repeat: no-repeat;
  background-size: 18px 18px;
  background-position: 0 0, 100% 0, 0 100%, 100% 100%;
  opacity: 0.55;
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
  filter: brightness(1.14);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 65%, transparent),
    0 0 18px var(--lm-glow),
    0 3px 0 color-mix(in srgb, var(--lm-bg-deep) 80%, black);
}
.lm-btn:active, .lm-btn[data-pressed="true"] {
  transform: translateY(2px);
  filter: brightness(0.9);
  box-shadow: inset 0 3px 8px rgba(0,0,0,0.5);
}
.lm-btn:disabled, .lm-btn[data-disabled="true"] {
  opacity: 0.45;
  filter: grayscale(0.4);
  cursor: not-allowed;
  transform: none;
}
.lm-btn-primary {
  background-image:
    linear-gradient(180deg, color-mix(in srgb, white 35%, var(--lm-trim-bright)), var(--lm-trim) 48%, color-mix(in srgb, var(--lm-trim) 70%, black)),
    var(--lm-tex-metal);
  background-size: auto, 64px 64px;
  color: var(--lm-bg-deep);
  border-color: var(--lm-trim-bright);
  text-shadow: 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 50%, white);
}
.lm-btn-danger {
  background-image: linear-gradient(180deg, var(--lm-accent-hot), var(--lm-danger));
  color: #fff6ee;
  border-color: var(--lm-accent-hot);
}
.lm-btn-ghost {
  background: color-mix(in srgb, var(--lm-panel) 35%, transparent);
}

.lm-tooltip {
  position: fixed;
  z-index: 80;
  max-width: 20rem;
  padding: 0.55rem 0.75rem;
  pointer-events: none;
  background-color: var(--lm-panel-alt);
  background-image: linear-gradient(180deg, rgba(255,255,255,0.06), transparent), var(--lm-tex-panel-alt);
  background-size: auto, 160px 160px;
  border: 1px solid var(--lm-trim);
  color: var(--lm-ink);
  font-size: 0.82rem;
  box-shadow: 0 10px 24px var(--lm-shadow), inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 30%, transparent);
}
.lm-tooltip[hidden] { display: none; }
.lm-tooltip strong { display: block; color: var(--lm-trim-bright); margin-bottom: 0.2rem; }

.lm-resbar {
  display: flex;
  align-items: stretch;
  gap: 0.45rem;
  padding: calc(0.78rem + var(--lm-safe-t)) calc(0.9rem + var(--lm-safe-r)) 0.78rem calc(0.9rem + var(--lm-safe-l));
  background-color: var(--lm-bg-deep);
  background-image:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim) 22%, transparent), color-mix(in srgb, var(--lm-bg) 55%, transparent)),
    var(--lm-tex-panel);
  background-size: auto, 192px 192px;
  border-bottom: 3px solid color-mix(in srgb, var(--lm-trim) 80%, transparent);
  box-shadow: 0 10px 22px var(--lm-shadow), inset 0 -1px 0 color-mix(in srgb, var(--lm-trim-bright) 25%, transparent);
  pointer-events: auto;
}
.lm-res {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 4.35rem;
  padding: 0.48rem 0.85rem;
  background-color: var(--lm-panel);
  background-image:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-panel) 40%, white 8%), var(--lm-panel-alt)),
    var(--lm-tex-button);
  background-size: auto, 128px 128px;
  border: 1px solid color-mix(in srgb, var(--lm-trim) 65%, transparent);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 35%, transparent),
    inset 0 -2px 4px rgba(0,0,0,0.35);
}
.lm-res b {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  min-width: 2.8rem;
  font-size: 1.22rem;
}
.lm-res small { color: var(--lm-ink-muted); font-size: 0.76rem; }
.lm-res .lm-icon { display: block; width: 52px; height: 52px; filter: drop-shadow(0 1px 1px rgba(0,0,0,0.45)); }

.lm-idle {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--lm-touch);
  height: var(--lm-touch);
  border: 1px solid var(--lm-trim);
  background-color: var(--lm-panel);
  background-image: var(--lm-tex-button);
  background-size: 96px 96px;
  color: var(--lm-ink);
  cursor: pointer;
  padding: 0;
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 30%, transparent), 0 2px 0 rgba(0,0,0,0.45);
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
  padding: 18px;
  background-color: var(--lm-panel);
  background-image:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim) 28%, transparent), transparent 42%),
    var(--lm-tex-panel);
  background-size: auto, 160px 160px;
  border: 4px solid var(--lm-trim);
  box-shadow:
    0 12px 28px var(--lm-shadow),
    inset 0 0 0 1px var(--lm-trim-bright),
    inset 0 0 0 6px color-mix(in srgb, var(--lm-bg-deep) 55%, transparent),
    inset 0 0 22px rgba(0,0,0,0.4),
    0 0 0 1px color-mix(in srgb, var(--lm-bg-deep) 80%, black);
}
.lm-minimap-frame::before,
.lm-minimap-frame::after {
  content: "";
  pointer-events: none;
  position: absolute;
  width: 18px;
  height: 18px;
  border: 2px solid var(--lm-trim-bright);
}
.lm-minimap-frame::before { left: 4px; top: 4px; border-right: 0; border-bottom: 0; }
.lm-minimap-frame::after { right: 4px; bottom: 4px; border-left: 0; border-top: 0; }
.lm-minimap-frame canvas, .lm-minimap-frame .lm-minimap-slot {
  display: block;
  background: #1a2418;
  width: 214px;
  height: 214px;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lm-trim) 40%, transparent);
}
.lm-phone .lm-minimap-frame canvas, .lm-phone .lm-minimap-frame .lm-minimap-slot {
  width: 108px;
  height: 108px;
}

.lm-filter {
  display: inline-flex;
  border: 1px solid var(--lm-trim);
  background-color: var(--lm-panel);
  background-image: var(--lm-tex-button);
  overflow: hidden;
  box-shadow: 0 4px 12px var(--lm-shadow);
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
  background: linear-gradient(180deg, var(--lm-trim-bright), var(--lm-trim));
  color: var(--lm-bg-deep);
}

.lm-attack {
  width: var(--lm-touch);
  height: var(--lm-touch);
  border: 1px solid var(--lm-trim);
  background-color: var(--lm-panel);
  background-image: var(--lm-tex-metal);
  color: var(--lm-trim-bright);
  font-family: "LM Cinzel", serif;
  font-weight: 900;
  font-size: 1.15rem;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.25), 0 2px 0 rgba(0,0,0,0.5);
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
  height: 0.85rem;
  background: var(--lm-bg);
  border: 1px solid var(--lm-trim);
  overflow: hidden;
  box-shadow: inset 0 2px 4px rgba(0,0,0,0.45);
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
  background-color: var(--lm-panel);
  background-image: var(--lm-tex-panel);
  background-size: 160px 160px;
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

.lm-menu-screen {
  padding: 0;
  overflow: hidden;
  background: #07060a;
}
.lm-menu-diorama {
  position: absolute;
  inset: 0;
  z-index: 0;
  background:
    radial-gradient(circle at 72% 28%, color-mix(in srgb, var(--lm-trim) 28%, transparent), transparent 32%),
    linear-gradient(180deg, var(--lm-sky-top), var(--lm-sky-bottom) 58%, #1a2414);
}
.lm-menu-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.lm-menu {
  display: grid;
  grid-template-columns: minmax(17rem, 24rem) 1fr;
  gap: 1.2rem;
  min-height: calc(100dvh - 1.6rem - var(--lm-safe-t) - var(--lm-safe-b));
  align-items: center;
}
.lm-menu-overlay {
  position: relative;
  z-index: 3;
  display: grid;
  grid-template-columns: minmax(18rem, 26rem) 1fr;
  min-height: 100%;
  padding: calc(1.1rem + var(--lm-safe-t)) calc(1.1rem + var(--lm-safe-r)) calc(1.1rem + var(--lm-safe-b)) calc(1.1rem + var(--lm-safe-l));
  pointer-events: none;
}
.lm-menu-brand {
  pointer-events: auto;
  padding: 1.35rem 1.2rem 1.2rem;
  align-self: center;
  background-color: color-mix(in srgb, var(--lm-bg-deep) 55%, var(--lm-panel));
  background-image:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-bg-deep) 55%, transparent), color-mix(in srgb, var(--lm-panel) 72%, transparent)),
    var(--lm-tex-panel);
  background-size: auto, 192px 192px;
  background-blend-mode: multiply, normal;
  border: 2px solid var(--lm-trim);
  box-shadow: 0 18px 40px var(--lm-shadow), inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 30%, transparent);
}
.lm-menu-diorama::after {
  content: "";
  pointer-events: none;
  position: absolute;
  inset: 0;
  background:
    linear-gradient(118deg, transparent 50%, rgba(255, 220, 150, 0.12) 62%, transparent 74%),
    linear-gradient(128deg, transparent 64%, rgba(255, 230, 170, 0.08) 74%, transparent 86%),
    linear-gradient(90deg, rgba(0,0,0,0.42), transparent 34%),
    radial-gradient(circle at 64% 38%, transparent 38%, rgba(0,0,0,0.28) 100%);
}
.lm-logo-wrap {
  position: relative;
  display: inline-block;
  overflow: hidden;
  width: fit-content;
  max-width: 100%;
}
.lm-logo {
  margin: 0;
  font-size: clamp(2.3rem, 6.4vw, 4.4rem);
  line-height: 0.92;
  background: linear-gradient(180deg, #fff8dc 0%, var(--lm-trim-bright) 28%, var(--lm-trim) 58%, color-mix(in srgb, var(--lm-trim) 55%, #3a2410) 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter:
    drop-shadow(0 1px 0 #fff4cc)
    drop-shadow(0 2px 0 #8a6a28)
    drop-shadow(0 3px 0 #5a3a12)
    drop-shadow(0 5px 0 #2a1808)
    drop-shadow(0 10px 18px rgba(0,0,0,0.62));
}
.lm-theme[data-era="ancient"] .lm-logo {
  background-image: linear-gradient(180deg, #f3e0b0, #c4a46a 40%, #8a5a28 78%, #4a2c12);
}
.lm-theme[data-era="medieval"] .lm-logo {
  background-image: linear-gradient(180deg, #fff6d0, #f0d78c 32%, #d4af37 62%, #7a5a18);
}
.lm-theme[data-era="gunpowder"] .lm-logo {
  background-image: linear-gradient(180deg, #f4e4b0, #c9a227 40%, #8a6a18 70%, #3a2a10);
}
.lm-theme[data-era="industrial"] .lm-logo {
  background-image: linear-gradient(180deg, #f0d8b0, #e8b070 30%, #c47a3a 62%, #6a3a18);
}
.lm-theme[data-era="modern"] .lm-logo {
  background-image: linear-gradient(180deg, #f4ffff, #9af0e8 30%, #4ad0c8 62%, #1a5a58);
  filter: drop-shadow(0 0 12px rgba(74,208,200,0.45)) drop-shadow(0 3px 0 #0a2020);
}
.lm-theme[data-era="future"] .lm-logo {
  background-image: linear-gradient(180deg, #ffffff, #c4b4ff 28%, #7a5cff 58%, #6ef0ff 100%);
  filter: drop-shadow(0 0 16px rgba(122,92,255,0.55)) drop-shadow(0 3px 0 #120818);
}
.lm-logo-shine {
  pointer-events: none;
  position: absolute;
  inset: 0;
  background: linear-gradient(105deg, transparent 42%, rgba(255,255,255,0.42) 50%, transparent 58%);
  transform: translateX(-130%);
  animation: lm-logo-shine 5.6s ease-in-out infinite;
  mix-blend-mode: overlay;
}
@keyframes lm-logo-shine {
  0%, 55% { transform: translateX(-120%); }
  75% { transform: translateX(120%); }
  100% { transform: translateX(120%); }
}
.lm-logo-sub {
  margin: 0.55rem 0 0;
  max-width: 22rem;
  color: var(--lm-ink);
  font-style: italic;
  font-size: 1.12rem;
  line-height: 1.35;
  text-shadow: 0 1px 2px rgba(0,0,0,0.75);
}
.lm-menu-nav { display: flex; flex-direction: column; gap: 0.48rem; margin-top: 1.2rem; }
.lm-menu-nav .lm-btn { width: 100%; text-align: left; }
.lm-menu-stage { position: relative; min-height: 22rem; height: min(72vh, 38rem); padding: 0; }
.lm-era-chip {
  position: absolute;
  right: calc(0.9rem + var(--lm-safe-r));
  bottom: calc(0.9rem + var(--lm-safe-b));
  z-index: 4;
  padding: 0.4rem 0.8rem;
  border: 1px solid var(--lm-trim);
  background-color: color-mix(in srgb, var(--lm-panel) 82%, transparent);
  background-image: var(--lm-tex-metal);
  background-size: 64px 64px;
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  pointer-events: none;
}

.lm-lobby {
  display: grid;
  grid-template-columns: 1.4fr 0.95fr;
  gap: 0.85rem;
}
.lm-lobby-hint { margin: 0 0 0.55rem; color: var(--lm-ink-muted); font-size: 0.88rem; }
.lm-lobby h1, .lm-campaign h1, .lm-options h1, .lm-stats h1, .lm-pause h1 {
  margin: 0 0 0.7rem;
  font-size: 1.55rem;
}
.lm-lobby h2, .lm-options h2, .lm-stats h2, .lm-campaign h3 { margin: 0 0 0.45rem; }
.lm-fields { gap: 0.32rem; }
.lm-field select { min-height: 40px; }
.lm-slot {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  align-items: center;
  padding: 0.58rem 0.55rem;
  margin-bottom: 0.45rem;
  background-color: color-mix(in srgb, var(--lm-panel) 78%, transparent);
  background-image: linear-gradient(90deg, color-mix(in srgb, var(--lm-trim) 16%, transparent), transparent 28%), var(--lm-tex-panel);
  background-size: auto, 160px 160px;
  border: 1px solid color-mix(in srgb, var(--lm-trim) 50%, transparent);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 22%, transparent),
    0 4px 10px var(--lm-shadow);
}
.lm-crest {
  width: 64px;
  height: 72px;
  display: block;
  filter: drop-shadow(0 3px 4px rgba(0,0,0,0.5));
}
.lm-slot-color { display: flex; align-items: center; gap: 0.3rem; }
.lm-slot-color select { min-width: 3.4rem; padding-right: 1.2rem; }
.lm-banner-picks { display: flex; flex-wrap: wrap; gap: 0.22rem; max-width: 8.2rem; }
.lm-banner-pick {
  width: 1.35rem;
  height: 2.05rem;
  padding: 0;
  border: 1px solid rgba(255,255,255,0.28);
  clip-path: polygon(0 0, 100% 0, 100% 76%, 50% 100%, 0 76%);
  cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(0,0,0,0.25);
}
.lm-banner-pick[data-active="true"] {
  outline: 2px solid var(--lm-trim-bright);
  outline-offset: 1px;
}
.lm-color-select {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
.lm-slot-color { position: relative; }
.lm-civ-dossier {
  display: grid;
  grid-template-columns: 3.6rem 1fr;
  gap: 0.65rem;
  margin-top: 0.55rem;
  padding: 0.65rem 0.7rem;
  border: 1px solid color-mix(in srgb, var(--lm-trim) 55%, transparent);
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim) 12%, transparent), transparent 50%),
    color-mix(in srgb, var(--lm-bg-deep) 55%, transparent);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 25%, transparent);
}
.lm-civ-dossier h3 { margin: 0 0 0.15rem; font-size: 1rem; }
.lm-civ-dossier p { margin: 0 0 0.2rem; color: var(--lm-ink-muted); font-size: 0.84rem; }
.lm-civ-dossier ul { margin: 0.2rem 0 0; padding-left: 1.05rem; font-size: 0.82rem; }
.lm-banner-swatch {
  width: 1.45rem;
  height: 2.15rem;
  border: 1px solid var(--lm-trim-bright);
  display: inline-block;
  clip-path: polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.28), 0 2px 4px rgba(0,0,0,0.4);
  background-image: linear-gradient(90deg, rgba(255,255,255,0.22), transparent 40%, rgba(0,0,0,0.18));
}
.lm-slot select { flex: 1 1 7.2rem; width: auto; min-width: 6.4rem; }
.lm-slot input[type="range"] { flex: 1 1 6rem; min-width: 5.5rem; }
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
.lm-slot select { width: auto; min-width: 6.4rem; flex: 1 1 7.2rem; }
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
  background-color: var(--lm-panel-alt);
  background-image: var(--lm-tex-button);
  background-size: 96px 96px;
  color: var(--lm-ink);
  cursor: pointer;
  font: inherit;
}
.lm-toggle[data-on="true"] {
  background: linear-gradient(180deg, var(--lm-trim-bright), var(--lm-trim));
  color: var(--lm-bg-deep);
}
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
.lm-map-preview {
  display: block;
  width: 100%;
  height: 248px;
  margin: 0.2rem 0 0.7rem;
  border: 2px solid var(--lm-trim);
  box-shadow: inset 0 0 18px rgba(0,0,0,0.45), 0 6px 14px var(--lm-shadow);
  background: #1a2418;
}
.lm-section-label {
  margin: 0.55rem 0 0.3rem;
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--lm-trim-bright);
}

.lm-tabs { display: flex; gap: 0.35rem; margin-bottom: 0.7rem; flex-wrap: wrap; }
.lm-campaign-layout {
  display: grid;
  grid-template-columns: minmax(16rem, 0.9fr) 1.2fr;
  gap: 0.85rem;
  align-items: start;
}
.lm-world-map {
  display: block;
  width: 100%;
  height: min(56vh, 32rem);
  border: 2px solid var(--lm-trim);
  background: #1a1810;
  box-shadow: inset 0 0 24px rgba(0,0,0,0.4);
}
.lm-mission {
  display: grid;
  grid-template-columns: 16.2rem 1fr;
  gap: 0.7rem;
  margin-bottom: 0.55rem;
  cursor: pointer;
  text-align: left;
  width: 100%;
  color: inherit;
  font: inherit;
  padding: 1.15rem 1.25rem 1.05rem 1.3rem;
  align-items: stretch;
}
.lm-mission[data-active="true"] { outline: 2px solid var(--lm-trim-bright); }
.lm-mission h3 { margin: 0; font-size: 1.05rem; }
.lm-mission p {
  margin: 0;
  color: var(--lm-ink-muted);
  display: -webkit-box;
  -webkit-line-clamp: 4;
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
.lm-keyart {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 8.4rem;
  object-fit: cover;
  border: 1px solid color-mix(in srgb, var(--lm-trim) 55%, transparent);
  box-shadow: inset 0 0 18px rgba(0,0,0,0.35), 0 6px 14px var(--lm-shadow);
  background: #120e0a;
}
.lm-mission { min-height: 9.2rem; }
.lm-map-preview { image-rendering: auto; }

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
  background: #12180f;
}
.lm-hud-battlefield {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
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
.lm-hud-console {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 8;
  display: grid;
  grid-template-columns: auto minmax(12rem, 1.1fr) minmax(14rem, 1.3fr);
  gap: 0.55rem;
  align-items: stretch;
  padding: 0.55rem calc(0.6rem + var(--lm-safe-r)) calc(0.55rem + var(--lm-safe-b)) calc(0.6rem + var(--lm-safe-l));
  background-color: var(--lm-bg-deep);
  background-image:
    linear-gradient(180deg, color-mix(in srgb, var(--lm-trim) 16%, transparent), color-mix(in srgb, var(--lm-bg-deep) 80%, black)),
    var(--lm-tex-panel);
  background-size: auto, 192px 192px;
  border-top: 4px solid var(--lm-trim);
  box-shadow:
    0 -12px 28px var(--lm-shadow),
    inset 0 1px 0 color-mix(in srgb, var(--lm-trim-bright) 40%, transparent),
    inset 0 8px 18px rgba(0,0,0,0.28);
  min-height: 15.4rem;
}
.lm-hud-console .lm-minimap-frame { align-self: end; }
.lm-hud-portrait {
  display: grid;
  grid-template-columns: 8.4rem 1fr;
  gap: 0.7rem;
  padding: 0.7rem 0.8rem;
}
.lm-hud-portrait-art {
  width: 8.4rem;
  height: 8.4rem;
  border: 2px solid var(--lm-trim);
  background:
    radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--lm-trim) 25%, transparent), transparent 55%),
    var(--lm-panel-alt);
  display: grid;
  place-items: center;
  box-shadow: inset 0 0 16px rgba(0,0,0,0.45);
  overflow: hidden;
}
.lm-hud-portrait-art canvas { width: 100%; height: 100%; display: block; }
.lm-hud-portrait h2 { margin: 0 0 0.2rem; font-size: 1.05rem; }
.lm-hud-stats {
  display: grid;
  grid-template-columns: max-content max-content;
  gap: 0.18rem 0.85rem;
  margin: 0.35rem 0 0;
  font-size: 0.82rem;
  justify-content: start;
}
.lm-hud-stats dt { color: var(--lm-ink-muted); }
.lm-hud-stats dd { margin: 0; font-variant-numeric: tabular-nums; }
.lm-hud-hp {
  height: 0.55rem;
  margin-top: 0.35rem;
  background: #1a100c;
  border: 1px solid var(--lm-trim);
  overflow: hidden;
}
.lm-hud-hp > span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #6a8a3a, #c4d46a);
}
.lm-hud-cmds {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.35rem;
  padding: 0.65rem;
  align-content: start;
}
.lm-hud-cmds .lm-btn {
  min-height: 3.35rem;
  padding: 0.3rem 0.25rem 0.28rem;
  font-size: 0.66rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.12rem;
}
.lm-cmd-icon {
  width: 1.15rem;
  height: 1.15rem;
  display: block;
  background: var(--lm-trim-bright);
  mask-repeat: no-repeat;
  mask-position: center;
  mask-size: contain;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-position: center;
  -webkit-mask-size: contain;
}
.lm-cmd-icon[data-cmd="move"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M8 1l3 4H9v6H7V5H5z'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M8 1l3 4H9v6H7V5H5z'/></svg>"); }
.lm-cmd-icon[data-cmd="stop"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect x='3' y='3' width='10' height='10' fill='black'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect x='3' y='3' width='10' height='10' fill='black'/></svg>"); }
.lm-cmd-icon[data-cmd="hold"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M3 2h10v3H9v9H7V5H3z'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M3 2h10v3H9v9H7V5H3z'/></svg>"); }
.lm-cmd-icon[data-cmd="attack"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M2 13l7-11 2 1-6 10zm8-9l4 2-1 2-4-2z'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M2 13l7-11 2 1-6 10zm8-9l4 2-1 2-4-2z'/></svg>"); }
.lm-cmd-icon[data-cmd="patrol"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M8 2a6 6 0 1 1-5.2 3H1l3-3 3 3H4.2A4 4 0 1 0 8 4z'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M8 2a6 6 0 1 1-5.2 3H1l3-3 3 3H4.2A4 4 0 1 0 8 4z'/></svg>"); }
.lm-cmd-icon[data-cmd="build"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M2 14V7l6-4 6 4v7H9V9H7v5z'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M2 14V7l6-4 6 4v7H9V9H7v5z'/></svg>"); }
.lm-cmd-icon[data-cmd="gather"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M8 1l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M8 1l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z'/></svg>"); }
.lm-cmd-icon[data-cmd="stance"] { -webkit-mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M3 3h10v2H3zm0 4h10v2H3zm0 4h10v2H3z'/></svg>"); mask-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='black' d='M3 3h10v2H3zm0 4h10v2H3zm0 4h10v2H3z'/></svg>"); }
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
  height: 3px;
  margin: 0.7rem 0 0.15rem;
  background: linear-gradient(90deg, var(--lm-trim-bright), var(--lm-trim), transparent);
  box-shadow: 0 1px 0 rgba(0,0,0,0.45);
}
.lm-hud-gallery .lm-filter { pointer-events: auto; }
.lm-end-card, .lm-loading-card, .lm-pause-card { padding: 1.35rem 1.4rem 1.2rem; }

@media (max-width: 1180px) {
  .lm-lobby { grid-template-columns: 1fr; }
}
@media (max-width: 980px) {
  .lm-menu, .lm-menu-overlay { grid-template-columns: 1fr; }
  .lm-menu-stage { min-height: 16rem; height: 18rem; order: -1; }
  .lm-campaign-layout { grid-template-columns: 1fr; }
  .lm-stats-grid { grid-template-columns: 1fr; }
  .lm-slot { grid-template-columns: 3rem 1fr 1fr; }
  .lm-hud-console { grid-template-columns: auto 1fr; }
  .lm-hud-cmds { grid-column: 1 / -1; }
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
  .lm-hud-console { min-height: 8.5rem; }
}
@media (max-width: 740px) and (orientation: landscape) {
  .lm-lobby { grid-template-columns: 1fr; }
  .lm-slot { grid-template-columns: 3rem 1fr 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .lm-logo-shine, .lm-theme[data-era="future"] .lm-panel::after, .lm-theme[data-era="modern"] .lm-panel::after {
    animation: none;
  }
}
`;
