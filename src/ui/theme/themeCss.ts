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
/* Live age advancement is a short, input-transparent heraldic notice, not
 * the full-page preview banner. Keep the land and command dock visible. */
.lm-age-advance-notice {
  pointer-events: none; user-select: none; top: max(11%, calc(var(--lm-safe-t) + 60px));
  min-width: 0; width: min(29rem, 76vw); padding: .65rem 1rem .75rem;
  background: linear-gradient(120deg, color-mix(in srgb,var(--lm-trim) 9%,var(--lm-bg-deep)), var(--lm-panel-alt) 52%,var(--lm-bg-deep));
  box-shadow: 0 0 0 1px var(--lm-panel-edge), 0 14px 40px var(--lm-shadow), 0 0 24px var(--lm-glow);
  animation: lm-age-notice 4.4s ease both;
}
.lm-age-advance-notice > svg { width: 3.25rem; height: 3.25rem; display: block; margin: -.25rem auto .05rem; }
.lm-age-advance-label { display: block; text-transform: uppercase; letter-spacing: .13em; color: var(--lm-ink-muted); font: 700 .65rem "LM Source Sans",sans-serif; }
.lm-age-advance-notice h2 { font-size: clamp(1.05rem,3vw,1.58rem); letter-spacing: .105em; line-height: 1.15; margin: .2rem 0; }
.lm-age-advance-notice p { font-size: .82rem; color: var(--lm-ink-muted); }
@keyframes lm-age-notice {
  0% { opacity: 0; transform: translateX(-50%) translateY(-12px) scale(.96); }
  10%, 83% { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
  100% { opacity: 0; transform: translateX(-50%) translateY(-6px); }
}
@media (max-height: 500px) {
  .lm-age-advance-notice { top: max(12%,calc(var(--lm-safe-t) + 42px)); padding: .36rem .7rem .45rem; }
  .lm-age-advance-notice > svg { width: 2rem; height: 2rem; }
}
@media (prefers-reduced-motion: reduce) { .lm-age-advance-notice { animation: none; } }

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


.lm-screen.lm-valley {
  isolation:isolate; overflow-x:hidden; background:#140e08; padding:0;
}
.lm-valley::before,.lm-valley::after {
  content:""; position:absolute; inset:0; z-index:0; pointer-events:none;
}
.lm-valley::before {
  left:clamp(7rem,21vw,31rem); background:var(--lm-valley) center center/cover no-repeat;
}
.lm-valley::after {
  background:
    linear-gradient(90deg,#120d08 0%, #21160e 20%, #21160e 21%, #23180fb0 29%, transparent 51%),
    radial-gradient(ellipse at 63% 45%, transparent 34%, #160e0755 67%, #0c0804d9 95%),
    linear-gradient(0deg,#100b07eb,transparent 30%,transparent 86%,#100b0799);
}
.lm-valley .lm-menu {
  min-height:100dvh; padding:calc(18px + var(--lm-safe-t)) calc(4vw + var(--lm-safe-r)) calc(18px + var(--lm-safe-b)) calc(4vw + var(--lm-safe-l));
  grid-template-columns:clamp(17rem,25.5vw,25rem) 1fr; gap:0;
}
.lm-valley .lm-menu-brand { padding:0; }
.lm-valley .lm-logo {
  font-size:clamp(3.35rem,5.1vw,5.8rem); max-width:6em; line-height:1.04; letter-spacing:.092em;
  background:linear-gradient(180deg,#fff1bc 3%,#ebb35c 42%,#fff5cd 61%,#bb7732 97%);
  -webkit-background-clip:text; background-clip:text; color:transparent;
}
.lm-valley .lm-logo-sub { font-size:clamp(1.16rem,1.7vw,1.55rem); margin:.6rem 0 1.8rem; color:#f8dfb7; }
.lm-valley .lm-menu-nav {
  display:grid; grid-template-columns:1fr 1fr; gap:8px; align-items:stretch;
}
.lm-valley .lm-menu-nav .lm-btn {
  color:#efdcb9; padding:.82rem .48rem; min-height:48px; border:1px solid #9a7649;
  background:linear-gradient(#49301de6,#1d140dd9); border-radius:3px; text-align:center;
  text-shadow:0 2px 3px #000; font-size:clamp(11px,1vw,14px); letter-spacing:.05em;
}
.lm-valley [data-testid="menu-recover"],.lm-valley [data-testid="menu-continue"],.lm-valley [data-testid="menu-hearth"] { grid-column:1/-1; }
.lm-valley .lm-menu-nav [data-testid="menu-hearth"] {
  margin-bottom:8px; min-height:60px; font-size:clamp(1rem,1.25vw,1.22rem); letter-spacing:.07em;
  color:#241506; text-shadow:0 1px 1px #ffecad; border:1px solid #ffe4a3;
  box-shadow:inset 0 0 0 3px #4f2e12, inset 0 0 0 4px #f8d592,0 3px 12px #08050199;
  background:linear-gradient(#ffe7a9 2%,#edbb68 52%,#c68843);
}
.lm-valley-scene {
  align-self:end; justify-self:end; text-align:right; color:#fff1cf; padding:0 .4vw max(2vh,12px) 0;
  text-shadow:0 2px 5px #090603;
}
.lm-valley-scene .lm-display { font-size:clamp(.78rem,1vw,1rem); color:#ffcf80; letter-spacing:.22em; }
.lm-valley-scene h2 { font-size:clamp(2rem,4vw,4.4rem); line-height:1; margin:.3rem 0; }
.lm-valley-scene p { font:500 .92rem/1.5 "LM Source Sans",sans-serif; white-space:pre; margin:0; }
.lm-credits { position:fixed; margin:auto; max-width:min(90vw,27rem); padding:2rem; color:#efdcb9; font-size:1.2rem; }
.lm-credits::backdrop { background:#0d0904bf; }
.lm-credits h2 { font-size:1.5rem; margin:.25rem 0; }
.lm-credits a { display:block; color:#f8c56d; margin:1rem 0; }
@media (orientation:portrait), (max-width:660px) {
  .lm-valley::before { left:0; bottom:34%; background-position:50% 45%; }
  .lm-valley::after { background:linear-gradient(#140e08a6 0%,transparent 23%,transparent 37%,#140e08 65%); }
  .lm-valley .lm-menu { display:flex; flex-direction:column; justify-content:flex-end; padding:calc(1.3rem + var(--lm-safe-t)) 1.1rem calc(1.45rem + var(--lm-safe-b)); }
  .lm-valley .lm-menu-brand { width:min(30rem,96%); text-align:center; }
  .lm-valley .lm-logo { font-size:clamp(1.6rem,6.65vw,3.35rem); margin:auto; max-width:none; }
  .lm-valley .lm-logo-sub { display:none; }
  .lm-valley .lm-logo-rule { margin-inline:auto; }
  .lm-valley .lm-menu-nav { margin-top:.85rem; }
  .lm-valley-scene { display:none; }
}
@media (max-height:640px) and (orientation:landscape) {
  .lm-valley .lm-menu { padding-block:8px; }
  .lm-valley .lm-logo { max-width:none; font-size:1.82rem; }
  .lm-valley .lm-logo-sub,.lm-valley .lm-logo-rule { display:none; }
  .lm-valley .lm-menu-nav { gap:5px; margin-top:.6rem; }
  .lm-valley .lm-menu-nav .lm-btn { min-height:42px; margin:0; padding-block:5px; }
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
.lm-graphics-controls { min-width:0; margin:.2rem 0 .45rem; padding:.55rem .65rem; border:1px solid var(--lm-trim); }
.lm-graphics-controls legend { padding:0 .4rem; color:var(--lm-ink-muted); font-weight:600; }
.lm-graphics-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr)); gap:.4rem; }
.lm-graphics-controls p { font-size:.82rem; margin:.5rem 0 .1rem; color:var(--lm-ink-muted); }
.lm-graphics-controls .lm-toggle:disabled { opacity:.48; cursor:not-allowed; }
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
/* The skirmish editor has a stance and a handicap in addition to the
   six columns in the screen gallery. Size the controls to their panel. */
.lm-skirmish {
  padding-top: 0;
  scroll-padding-top: calc(4.5rem + var(--lm-safe-t));
  overscroll-behavior: contain;
}
.lm-skirmish .lm-screen-inner { max-width: 90rem; margin: auto; }
.lm-skirmish .lm-lobby-actions {
  position: sticky;
  top: 0;
  z-index: 3;
  margin: 0 0 .7rem;
  padding: calc(.5rem + var(--lm-safe-t)) 0 .5rem;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  background: var(--lm-bg);
  border-bottom: 1px solid var(--lm-trim);
}
.lm-skirmish h1 { margin: 0; font-size: clamp(.85rem, 2.4vw, 1.45rem); text-align: center; }
.lm-skirmish .lm-lobby {
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
}
.lm-skirmish .lm-panel { padding: clamp(.65rem, 1.4vw, 1.2rem); min-width: 0; }
.lm-skirmish .lm-panel::before { background-size: 24px 24px; }
.lm-skirmish .lm-panel > h2:first-child { padding-left: .55rem; }
.lm-skirmish .lm-players, .lm-skirmish .lm-match, .lm-skirmish .lm-rules { container-type: inline-size; }
.lm-skirmish :is(select, input, button) { min-width: 0; min-height: max(44px, var(--lm-touch)); }
.lm-skirmish :is(select, input, button, summary):focus-visible {
  outline: 2px solid var(--lm-trim-bright);
  outline-offset: 2px;
}
.lm-skirmish .lm-players h2 { display: flex; justify-content: space-between; align-items: center; }
.lm-skirmish small { font-size: .94rem; font-weight: normal; color: var(--lm-ink-muted); }
.lm-seats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .45rem; }
.lm-seats .lm-slot {
  grid-column: 1 / -1;
  grid-template-columns: 1.5rem minmax(0, 1fr) minmax(0, .9fr);
  grid-template-areas: "num kind color" "civ civ civ" "team team stance" "level level level";
  margin: 0;
  min-width: 0;
}
.lm-seats .lm-slot > strong { grid-area: num; color: var(--lm-trim-bright); text-align: center; }
.lm-seat-kind { grid-area: kind; }
.lm-seat-civ { grid-area: civ; }
.lm-seat-team { grid-area: team; }
.lm-seat-stance { grid-area: stance; }
.lm-seats .lm-slot-color { grid-area: color; min-width: 0; }
.lm-seats .lm-swatch { flex: 0 0 1.3rem; }
.lm-seat-level { grid-area: level; display: grid; gap: .35rem; min-width: 0; }
.lm-seat-balance {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 3rem;
  align-items: center;
  gap: .5rem;
  color: var(--lm-ink-muted);
}
.lm-seat-balance input { width: 100%; margin: 0; accent-color: var(--lm-trim-bright); }
.lm-seat-balance span { color: var(--lm-ink); text-align: right; font-variant-numeric: tabular-nums; }
.lm-seats .lm-slot[data-kind="closed"] {
  grid-column: auto;
  grid-template-columns: 1.5rem minmax(0, 1fr);
  grid-template-areas: "num kind";
}
.lm-seats [data-kind="closed"] > :not(strong, .lm-seat-kind),
.lm-seats [data-kind="human"] .lm-seat-diff { display: none; }
.lm-skirmish .lm-field { min-width: 0; align-content: start; }
.lm-skirmish .lm-fields { gap: .65rem; }
.lm-map-seed { display:grid; grid-template-columns:minmax(0,1fr) max-content; gap:.3rem; min-width:0; }
.lm-map-seed input {
  min-width:0; min-height:44px; font-size:16px; font-variant-numeric:tabular-nums;
  padding:0 .6rem; color:var(--lm-ink); background:var(--lm-bg-deep);
  border:1px solid var(--lm-trim); border-radius:4px;
}
.lm-map-seed .lm-btn { min-width:0; min-height:44px; padding:0 .58rem; font-size:.9rem; }
.lm-skirmish .lm-panel > p { margin: .65rem 0 0; color: var(--lm-ink-muted); }
.lm-skirmish .lm-lobby h3 {
  padding-top: .6rem;
  margin: .6rem 0;
  border-top: 1px solid var(--lm-panel-edge);
}
.lm-skirmish .lm-match h3 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .25rem; }
.lm-starting-stock { display: grid; grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr)); gap: .4rem; }
.lm-starting-stock span {
  display: grid;
  grid-template-columns: 2.7rem 1fr;
  column-gap: .4rem;
  align-items: center;
  padding: .3rem;
  color: var(--lm-ink-muted);
  background: var(--lm-panel-alt);
  border: 1px solid var(--lm-panel-edge);
}
.lm-starting-stock strong { color: var(--lm-ink); font-variant-numeric: tabular-nums; }
.lm-starting-stock img { width: 100%; aspect-ratio: 1; grid-row: span 2; object-fit: contain; }
.lm-skirmish .lm-toggle { flex: 1 1 auto; touch-action: manipulation; }
.lm-skirmish summary { cursor: pointer; min-height: 44px; padding: .8rem 0; color: var(--lm-trim-bright); }
@container (min-width: 30rem) {
  .lm-seats .lm-slot {
    grid-template-columns: 1.5rem 6.8rem minmax(0, 1fr) 5.8rem;
    grid-template-areas: "num kind civ civ" ". team stance color" ". level level level";
  }
  .lm-seats [data-kind="ai"] .lm-seat-level { grid-template-columns: minmax(11rem, 2fr) 3fr; gap: .75rem; }
  .lm-rules .lm-toggles {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .lm-rules .lm-toggles:first-of-type .lm-toggle:last-child { grid-column: span 2; }
  .lm-rules .lm-toggles:last-of-type { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container (min-width: 24rem) and (max-width: 35.99rem) {
  .lm-match .lm-field { grid-template-columns: 7.5rem minmax(0, 1fr); align-items: center; }
  .lm-match .lm-field small { grid-column: 2; }
}
@container (min-width: 36rem) {
  .lm-match .lm-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (min-width: 43rem) {
  .lm-seats .lm-slot {
    grid-template-columns: 1.5rem 6.6rem minmax(0, 1fr) 6.3rem 6.3rem 5.8rem;
    grid-template-areas: "num kind civ team stance color" ". level level level level level";
  }
}
@media (min-width: 481px) {
  .lm-skirmish .lm-lobby-actions {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    justify-items: start;
  }
  .lm-skirmish .lm-lobby-actions .lm-btn:last-child { justify-self: end; }
}
@media (min-width: 1024px) {
  .lm-skirmish .lm-lobby {
    grid-template-columns: minmax(0, 1.6fr) minmax(26.5rem, 1fr);
    grid-template-rows: max-content 1fr;
  }
  .lm-skirmish .lm-match { grid-area: 1 / 2 / 3 / 3; }
}
@media (max-width: 480px) {
  .lm-skirmish { padding-left: calc(.4rem + var(--lm-safe-l)); padding-right: calc(.4rem + var(--lm-safe-r)); }
  .lm-skirmish .lm-lobby-actions .lm-btn { padding-inline: .55rem; }
  .lm-skirmish h1 span { display: none; }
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

.lm-pause-card { width: min(24rem, 100%); margin: clamp(0px,calc(50dvh - 315px),14vh) auto 0; padding: 1.2rem; }
.lm-manual { color:#f2dfb6; background:radial-gradient(ellipse at 30% 0%,#48311c,#1c130e 80%); border:2px solid #ae8650;
  border-radius:9px; width:min(94vw,1024px); margin:auto; padding:14px 18px; max-height:93dvh; overflow:hidden;
  box-shadow:0 12px 58px #070403c9,inset 0 0 0 4px #21170d,inset 0 0 0 5px #ad8c4f; }
.lm-manual[open] { display:flex; flex-direction:column; }
.lm-manual::backdrop { background:#0b0704d9; }
.lm-manual header { display:flex; align-items:center; justify-content:space-between; gap:9px; }
.lm-manual h2 { margin:0; font-size:clamp(17px,2.4vw,27px); letter-spacing:.03em; }
.lm-manual button { font:600 14px/1.1 system-ui; color:#f0d7a1; padding:6px 12px; min-height:44px;
  background:#261a0fb0; border:1px solid #957545; border-radius:4px; cursor:pointer; }
.lm-manual button[aria-pressed=true] { color:#2b1c0c; background:linear-gradient(#ffe7b0,#cf9951); }
.lm-manual nav { display:flex; gap:6px; margin:9px 0 12px; flex-wrap:wrap; }
.lm-manual-pages { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; overflow:auto;
  touch-action:pan-y; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:#a7804d #22150d; min-height:0; }
.lm-note { display:grid; grid-template-columns:clamp(66px,8vw,95px) minmax(0,1fr); align-items:center; gap:12px;
  padding:13px 15px; background:linear-gradient(130deg,#372411e3,#1b110bef); border:1px solid #856741; border-radius:5px;
  color:#efdcbc; font:14px/1.4 system-ui,sans-serif; text-align:left; }
.lm-note .lm-icon { width:100%; height:auto; aspect-ratio:1; filter:drop-shadow(0 3px 4px #09070599); }
.lm-note .lm-note-title { font:700 21px/1.12 "LM Cormorant",Georgia,serif; margin:0; color:#ffe4ad; }
.lm-note-copy { margin:5px 0 3px; }
.lm-note-data,.lm-note-price,.lm-note-shortage { font:600 12px/1.45 system-ui,sans-serif; }
.lm-note-data { color:#c3b59b; margin-top:4px; }
.lm-note-price { color:#efcb80; }
.lm-note-shortage { color:#ffb69e; }
.lm-inspect { position:absolute; bottom:175px; left:50%; transform:translateX(-50%); width:min(440px,92vw);
  z-index:12; pointer-events:none; box-shadow:0 4px 22px #08050199; }
.lm-inspect .lm-note { background:linear-gradient(#392410,#1b110b); border-color:#c49e60; }
@media(max-width:850px) {
  .lm-manual-pages { grid-template-columns:1fr; }
  .lm-manual button { font-size:12px; padding:4px 8px; }
  .lm-note { font-size:13px; padding:10px; }
}
@media(max-height:500px){
  .lm-note { font-size:12px; padding:7px; grid-template-columns:52px minmax(0,1fr); }
  .lm-manual nav { margin:4px 0; }
  .lm-note .lm-note-title { font-size:16px; }
}
.lm-pause-card .lm-btn { width: 100%; margin-top: 0.4rem; }

.lm-stats { z-index:90; touch-action:pan-y; }
.lm-stats .lm-screen-inner { max-width:76rem; margin:0 auto; }
.lm-stats .lm-screen-inner > p { margin:0; color:var(--lm-ink-muted); }
.lm-stats .lm-screen-actions { margin:.55rem 0 .8rem; }
.lm-stats .lm-panel { overflow:auto; touch-action:pan-x pan-y; }
.lm-stats .lm-local-player { color:#ffd791; }
.lm-stats-grid {
  margin-top:.7rem;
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
