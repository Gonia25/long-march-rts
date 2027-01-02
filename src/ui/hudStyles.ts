/** Carved-wood Age 1 HUD CSS. Injected by GameHUD so bootstrap need not edit index.html. */

export const HUD_STYLE_ID = "long-march-hud-styles";

export const HUD_CSS = `
.lm-hud {
  position: absolute;
  /* Keep the established HUD layout inside the usable screen. Canvas
     rendering and world input still use the full viewport. */
  inset: env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);
  pointer-events: none;
  color: #f3e6d4;
  font-family: "LM Cormorant", "Palatino Linotype", Palatino, "Times New Roman", serif;
  z-index: 4;
}
.lm-hud * { box-sizing: border-box; }
.lm-hud button, .lm-hud .lm-hit {
  pointer-events: auto;
  touch-action: none;
}
.lm-top {
  pointer-events: auto;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 0.35rem;
  padding: 0.22rem 0.55rem 0.26rem;
  min-height: 2.55rem;
  overflow: hidden;
  background:
    linear-gradient(180deg, rgba(58,40,24,0.94), rgba(32,22,14,0.88)),
    repeating-linear-gradient(90deg, rgba(196,164,106,0.05) 0 8px, transparent 8px 16px);
  border-bottom: 3px solid #6a4a2c;
  box-shadow: inset 0 -1px 0 #c4a46a, 0 8px 18px rgba(8,5,3,0.45);
}
.lm-res {
  display: flex;
  align-items: center;
  gap: 0.28rem;
  font-variant-numeric: tabular-nums;
  font-size: 0.88rem;
  min-height: 2.15rem;
  padding: 0.08rem 0.32rem 0.08rem 0.12rem;
  white-space: nowrap;
  flex: 0 0 auto;
  background: linear-gradient(180deg, rgba(42,28,18,0.7), rgba(26,18,12,0.55));
  border: 1px solid #6a4a2c;
  border-radius: 4px;
  box-shadow: inset 0 1px 0 rgba(232,210,160,0.18);
}
.lm-res .lm-icon { width: 26px; height: 26px; filter: drop-shadow(0 1px 1px rgba(0,0,0,0.5)); }
.lm-res-name { color: #e8d2a0; font-size: 0.82rem; letter-spacing: 0.02em; }
.lm-res b { font-weight: 700; color: #f6ecd8; }
.lm-res small { color: #c4b19a; font-size: 0.7rem; }
.lm-phone .lm-res-name { display: none; }
.lm-age-chip, .lm-pop-chip {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: auto;
  padding: 0.15rem 0.55rem;
  border: 1px solid #c4a46a;
  border-radius: 4px;
  background: rgba(26,18,12,0.72);
  min-height: 2.2rem;
  white-space: nowrap;
  flex: 0 0 auto;
}
.lm-pop-chip { margin-left: 0; }
.lm-age-up, .lm-match-menu, .lm-top button {
  min-width: 44px;
  min-height: 44px;
  border: 1px solid #c4a46a;
  background: linear-gradient(180deg, #5a3a22, #3a2414);
  color: #f3e6d4;
  border-radius: 4px;
  font: inherit;
  padding: 0.2rem 0.55rem;
  white-space: nowrap;
  flex: 0 0 auto;
}
.lm-phone .lm-top { min-height: 2.2rem; padding: 0.15rem 0.4rem; gap: 0.25rem; }
.lm-phone .lm-res small, .lm-phone .lm-age-up { display: none; }
.lm-phone.lm-expand-rates .lm-res small { display: inline; }
.lm-bottom-left {
  position: absolute;
  left: 0.55rem;
  bottom: 0.55rem;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
}
.lm-minimap-wrap {
  position: relative;
  pointer-events: auto;
  padding: 10px;
  background:
    linear-gradient(180deg, #5a3a22, #2a1c12);
  border: 3px solid #c4a46a;
  border-radius: 6px;
  box-shadow:
    inset 0 0 0 2px #3a2414,
    0 0 0 1px #1a120c,
    0 10px 22px rgba(8,5,3,0.55);
}
.lm-minimap-wrap::before, .lm-minimap-wrap::after {
  content: "";
  position: absolute;
  width: 14px;
  height: 14px;
  border: 2px solid #e8d2a0;
  pointer-events: none;
}
.lm-minimap-wrap::before { left: 3px; top: 3px; border-right: 0; border-bottom: 0; }
.lm-minimap-wrap::after { right: 3px; bottom: 3px; border-left: 0; border-top: 0; }
.lm-minimap {
  cursor: crosshair;
  display: block;
  background: #1a2418;
  border: 2px solid #3a2414;
  border-radius: 2px;
  touch-action: none;
}
.lm-border-btn {
  width: 52px;
  line-height: 1.05;
  text-align: center;
  white-space: normal;
  position: absolute;
  min-width: 44px;
  min-height: 44px;
  border: 1px solid #c4a46a;
  background: linear-gradient(180deg, #5a3a22, #2a1c12);
  color: #f3e6d4;
  border-radius: 4px;
  font-size: 0.85rem;
  padding: 0.15rem 0.35rem;
}
.lm-border-btn[data-armed="true"] { background: #8a3b22; }
.lm-idle-badge {
  position: absolute;
  top: -0.35rem;
  right: -0.25rem;
  min-width: 1.15rem;
  height: 1.15rem;
  border-radius: 999px;
  background: #2a221c;
  border: 1px solid #c4b19a;
  color: #f3e6d4;
  font-size: 0.65rem;
  line-height: 1.05rem;
  text-align: center;
  padding: 0 0.2rem;
}
.lm-center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.3rem;
  pointer-events: auto;
}
.lm-pill {
  display: flex;
  background: rgba(42,34,28,0.92);
  border: 1px solid #6a4a2c;
  border-radius: 999px;
  overflow: hidden;
}
.lm-pill button, .lm-groups button, .lm-place-actions button, .lm-cancel {
  background: transparent;
  color: #f3e6d4;
  border: 0;
  padding: 0.35rem 0.55rem;
  font: inherit;
  min-height: 44px;
}
.lm-pill button[data-active="true"], .lm-groups button[data-active="true"] {
  background: #d4a054;
  color: #1b1612;
}
.lm-groups { display: flex; gap: 0.2rem; }
.lm-groups button {
  width: 44px;
  height: 44px;
  border: 1px solid #6a4a2c;
  border-radius: 4px;
  background: rgba(42,34,28,0.9);
}
.lm-command-dock {
  position: absolute;
  left: 50%;
  bottom: 0.45rem;
  transform: translateX(-50%);
  display: flex;
  align-items: stretch;
  gap: 0.45rem;
  padding: 0.45rem 0.55rem 0.5rem;
  pointer-events: auto;
  max-height: 11.5rem;
  overflow: auto;
  background:
    linear-gradient(180deg, #4a3220, #2a1c12 55%, #1a120c);
  border: 3px solid #c4a46a;
  border-radius: 8px;
  box-shadow:
    inset 0 0 0 2px #3a2414,
    0 12px 24px rgba(8,5,3,0.55);
  min-width: min(28rem, 72vw);
}
.lm-portrait {
  width: 108px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  padding: 0.25rem;
  background: linear-gradient(180deg, #c4a46a33, #1a120c);
  border: 1px solid #c4a46a;
  border-radius: 6px;
}
.lm-portrait svg { width: 72px; height: 72px; }
.lm-hp {
  width: 100%;
  height: 8px;
  background: #1a120c;
  border: 1px solid #6a4a2c;
  border-radius: 99px;
  overflow: hidden;
}
.lm-hp > span { display: block; height: 100%; background: #5aaa3a; }
.lm-portrait-name { font-size: 0.72rem; color: #e8d2a0; text-align: center; }
.lm-multi-portraits {
  display: grid;
  grid-template-columns: repeat(3, 44px);
  gap: 0.22rem;
}
.lm-multi-portraits svg { width: 44px; height: 44px; }
.lm-right { display: contents; }
.lm-cmd {
  display: grid;
  grid-template-columns: repeat(3, 48px);
  gap: 0.28rem;
  align-content: start;
}
.lm-phone .lm-cmd { grid-template-columns: repeat(2, 46px); }
.lm-cmd button {
  width: 48px;
  height: 48px;
  min-width: 44px;
  min-height: 44px;
  border: 1px solid #c4a46a;
  border-radius: 5px;
  background: linear-gradient(180deg, #5a3a22, #2a1c12);
  color: #f3e6d4;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.lm-cmd button[data-active="true"] { outline: 2px solid #e8d2a0; }
.lm-phone .lm-command-dock { min-width: 0; padding: 0.3rem; }
.lm-phone .lm-portrait { width: 64px; }
.lm-phone .lm-portrait svg { width: 52px; height: 52px; }
.lm-cancel, .lm-place-actions { pointer-events: auto; }
.lm-cancel {
  position: absolute;
  left: 50%;
  bottom: 12.4rem;
  transform: translateX(-50%);
  background: #8a3b22;
  border-radius: 6px;
  padding: 0.4rem 0.8rem;
  min-height: 44px;
}
.lm-place-actions {
  position: absolute;
  right: 0.55rem;
  bottom: 8.2rem;
  display: flex;
  gap: 0.35rem;
}
.lm-place-actions button {
  width: 44px;
  height: 44px;
  border-radius: 4px;
  border: 1px solid #d4a054;
  background: rgba(42,34,28,0.95);
}
.lm-power { height: 0.4rem; width: 4.5rem; background: #3a2c22; border-radius: 99px; overflow: hidden; }
.lm-power > span { display: block; height: 100%; background: #7ec8e3; }
.lm-toasts {
  position: absolute;
  top: 3.2rem;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  pointer-events: none;
  z-index: 6;
}
.lm-toast {
  pointer-events: auto;
  padding: 0.45rem 0.8rem;
  background: linear-gradient(180deg, #5a3a22, #2a1c12);
  border: 1px solid #c4a46a;
  color: #f3e6d4;
  border-radius: 4px;
  box-shadow: 0 8px 16px rgba(8,5,3,0.45);
}

/* Reserve the edges for touch targets. Only the commands scroll on a small
   screen. The portrait, queue and map remain visible during a long press. */
.lm-hud { --bronze: #b99961; --ink: #271a10; --cream:#eddab1; }
.lm-hud .lm-top { gap:clamp(2px,.34vw,7px); padding:3px 7px; }
.lm-hud .lm-top .lm-res { flex:1 1 0; min-width:0; justify-content:space-evenly; max-width:192px; }
.lm-hud .lm-top .lm-res { cursor:pointer; padding:2px 6px; min-height:42px; border-color:#806440; background:linear-gradient(180deg,#302317c9,#22170eca); }
.lm-hud .lm-top .lm-res:is(:focus-visible,:active) { border-color:#ffd174; box-shadow:inset 0 0 10px #e7b45b70; }
.lm-hud .lm-top .lm-res .lm-icon { width:32px; height:32px; object-fit:contain; pointer-events:none; }
.lm-site-art { width:40px; height:40px; object-fit:contain; pointer-events:none; }
.lm-hud .lm-top .lm-res b { font-size:1.04rem; }
.lm-hud .lm-top .lm-res small { font: 11px system-ui; color:#d5c6a9; }
.lm-hud .lm-top .lm-age-chip { margin-left:auto; background:#22170d; }
.lm-hud .lm-top .lm-age-chip svg, .lm-hud .lm-pop-chip svg { width:23px; height:23px; }
.lm-hud .lm-clock { font:600 14px/1.1 ui-monospace,monospace; color:#e7ca8f; padding:3px 7px; }
.lm-hud .lm-command-dock {
  width:fit-content; min-width:0; max-width:min(750px,calc(100vw - 325px));
  padding:8px 11px; gap:9px; max-height:none; border:3px solid #ad8b54;
  border-radius:12px 12px 5px 5px; overflow:visible; bottom:5px;
  background:linear-gradient(180deg,#c59e6330,transparent 42%),repeating-linear-gradient(3deg,#25160836 0 1px,transparent 1px 5px),linear-gradient(140deg,#58351e,#28190d);
}
.lm-hud .lm-command-dock::after, .lm-hud .lm-command-dock::before { pointer-events:none; }
.lm-hud .lm-portrait { flex:none; width:104px; background:radial-gradient(ellipse at 50% 25%,#644629,#190f0a 85%); border:2px solid #89653e; }
.lm-hud .lm-portrait svg { width:75px; height:75px; }
.lm-hud .lm-groups button { position:relative; touch-action:none; -webkit-touch-callout:none; }
.lm-hud .lm-groups button[data-active="true"]::after { position:absolute; top:-5px; right:-3px; content:attr(data-count); background:#34250f; color:#ffe6b4; font:600 10px/15px system-ui; border:1px solid #e6ba73; border-radius:10px; min-width:16px; }
.lm-hud .lm-groups button[data-recalled="true"] {
  box-shadow:inset 0 0 0 2px #ffe6a1,0 0 5px #efba5a88;
}
.lm-hud .lm-groups button[data-holding]::before {
  position:absolute; content:""; pointer-events:none; left:3px; right:3px; bottom:3px;
  height:3px; border-radius:3px; background:#fff3ab; box-shadow:0 0 3px #451e08;
  transform-origin:left; animation:lm-group-hold var(--hold-ms) linear both;
}
@keyframes lm-group-hold { from {transform:scaleX(0)} to {transform:scaleX(1)} }
.lm-hud .lm-border-btn[data-armed="true"], .lm-hud .lm-cmd button[data-armed="true"] {
  box-shadow:inset 0 0 0 2px #ffcb7a, 0 0 6px #eb7e48;
}
.lm-hud .lm-multi-portraits button { touch-action:pan-y; }
.lm-hud .lm-multi-portraits { grid-template-columns:repeat(2,42px); display:grid; gap:3px; max-height:96px; overflow:auto; touch-action:pan-y; }
.lm-hud .lm-multi-portraits button { position:relative; background:#22150b; border:1px solid #a68b60; border-radius:3px; padding:0; cursor:pointer; color:#ffeac3; }
.lm-hud .lm-multi-portraits .lm-roster-count { position:absolute; bottom:0; right:0; padding:1px 4px; background:#130b06e5; border-radius:4px 0 0 0; font:600 12px system-ui; }
.lm-hud .lm-multi-portraits[data-single="false"] { grid-template-columns:minmax(0,1fr); width:100%; }
.lm-hud .lm-portrait:has(.lm-multi-portraits[data-single="false"]) { width:clamp(112px,14vw,144px); }
@media (min-width:996px) { .lm-hud .lm-multi-portraits[data-single="false"] { max-height:136px; } }
.lm-hud .lm-multi-portraits[data-single="false"] button { display:flex; align-items:center; gap:3px; min-height:44px; padding:2px; text-align:left; }
.lm-hud .lm-multi-portraits[data-single="false"] button svg { width:27px;height:27px; flex:none; }
.lm-hud .lm-multi-portraits[data-single="false"] .lm-roster-count { left:0;right:auto; bottom:0; font-size:10px; padding:1px 3px; }
.lm-hud .lm-multi-portraits .lm-roster-name { font:600 10px/1.12 system-ui; overflow-wrap:anywhere; color:#ffeac3; }
.lm-hud .lm-multi-portraits[data-single="true"] .lm-roster-name { display:block;padding:2px; }
/* Health is a compact indicator inside the existing hit target; it never
   changes roster height, position, or scroll range while combat resolves. */
.lm-hud .lm-multi-portraits button[data-health]::after { content:"";position:absolute;pointer-events:none;left:34px;right:3px;bottom:2px;height:3px;border-radius:2px;background:linear-gradient(90deg,var(--roster-color,#9ac66c) var(--roster-health),#3b1b16 var(--roster-health)); }
.lm-hud .lm-multi-portraits button[data-health="wounded"] { --roster-color:#f6cb72; }
.lm-hud .lm-multi-portraits button[data-health="critical"] { --roster-color:#fb8266; }
.lm-hud .lm-multi-portraits[data-single="true"] button[data-health]::after { left:3px;right:28px; }
.lm-hud .lm-home-orders { display:flex; gap:4px; align-items:stretch; min-width:0; margin-top:3px; }
.lm-hud .lm-home-orders[hidden], .lm-hud .lm-home-orders button[hidden] { display:none; }
.lm-hud .lm-home-orders button { flex:1; min-height:44px; min-width:44px; padding:3px 6px; color:inherit; background:#34250f; border:1px solid #a68b60; border-radius:3px; font:600 11px system-ui; touch-action:manipulation; }
.lm-hud .lm-home-orders button[aria-pressed="true"] { border-color:#cfe4ff; background:linear-gradient(#3b5984,#182f53); }
.lm-hud .lm-home-orders button:disabled { opacity:.5; }
.lm-hud .lm-command-footer { display:flex;gap:4px;align-items:stretch; }
.lm-hud .lm-command-footer .lm-activity { flex:1; min-width:0; }
.lm-hud .lm-command-footer button { flex:none; color:inherit; background:#34250f; border:1px solid #a68b60; border-radius:3px; padding:2px 6px; min-width:44px; font:600 12px system-ui; }
.lm-hud .lm-command-footer .lm-worker-stop { min-height:44px; touch-action:manipulation; cursor:pointer; }
.lm-hud .lm-multi-portraits svg { width:40px; height:40px; }
.lm-hud .lm-multi-portraits[data-single="true"] { grid-template-columns:1fr; }
.lm-hud .lm-multi-portraits[data-single="true"] svg { width:74px; height:74px; }
.lm-hud .lm-right { min-width:0; display:flex; flex-direction:column; gap:3px; justify-content:center; }
.lm-hud .lm-cmd {
  flex:1 1 auto; min-height:0; display:grid; grid-template-columns:repeat(4,86px) !important;
  gap:4px; padding:4px; border:1px solid #785530; align-content:start; justify-content:start;
  overflow:auto; overscroll-behavior:contain; touch-action:pan-y; max-height:136px; scrollbar-color:#a7804d #22150d; scrollbar-width:thin;
}
.lm-hud .lm-cmd[data-mode="build"] { grid-template-columns: repeat(6,72px) !important; }
.lm-hud .lm-cmd button {
  position:relative; flex-direction:column; gap:1px; border-width:1px; border-color:#c4a26a;
  border-radius:4px; width:100%; min-width:0; height:58px; padding:2px 1px;
  background:radial-gradient(ellipse at 48% -15%,#f6d79d32,transparent 75%),linear-gradient(180deg,#604126,#392212);
  color:#f8eaca; font:500 11px/1.02 system-ui,sans-serif; text-shadow:0 1px 1px #110c08;
  touch-action:pan-y;
}
.lm-hud .lm-refund-placeholder { display:block; height:58px; visibility:hidden; pointer-events:none; }
.lm-hud .lm-cmd button svg { width:34px; height:34px; }
.lm-hud .lm-cmd button:active { background:#7e592e; transform:translateY(1px); }
.lm-hud .lm-cmd button[data-study] { background:linear-gradient(#3d5544,#22372d); }
.lm-hud .lm-cmd button[data-study="learned"]::before { content:"✓"; position:absolute; right:4px; top:2px; font-size:16px; }
.lm-hud .lm-cmd button[data-study="pending"] { border-color:#abcfea; }
.lm-hud .lm-activity {
  border-radius:3px; padding:4px; color:#f0d7a7; text-align:center;
  font:500 12px/1.3 system-ui,sans-serif;
  background:linear-gradient(90deg, #485936 var(--done,0%), #1a100b var(--done,0%));
  /* Keep two lines reserved, regardless of help/queue text. Unbounded text
     must not move the production target under an already pressed pointer. */
  height:40px; min-height:40px; max-height:40px; overflow:auto;
  overflow-wrap:anywhere; max-width:465px; min-width:0; contain:inline-size;
  touch-action:pan-y; overscroll-behavior:contain;
}
.lm-hud .lm-cmd button[aria-pressed="true"] { border-color:#cfe4ff; background:linear-gradient(#3b5984,#182f53); }
.lm-hud .lm-workshop { grid-column:1/-1; margin:4px 8px; max-width:330px; }
.lm-hud .lm-cancel { left:auto; right:10px; bottom:10px; transform:none; border-width:1px; font:13px system-ui; }
.lm-hud .lm-place-actions { bottom:62px; right:10px; }
.lm-hud .lm-site {
  pointer-events:auto; position:absolute; top:63px; left:50%; transform:translateX(-50%);
  display:flex; align-items:center; gap:8px; border:1px solid var(--bronze); border-radius:6px; padding:0 2px 0 12px;
  background:linear-gradient(180deg,#372719f5,#20150ff2); box-shadow:0 4px 15px #11090570; color:var(--cream);
  font:500 13px/1.2 system-ui,sans-serif; white-space:nowrap;
}
.lm-hud .lm-site.lm-observed { padding-left:4px; max-width:80vw; white-space:normal; }
.lm-site.lm-observed svg { width:42px; height:42px; flex:none; }
.lm-site button { background:transparent; color:#f9e9c2; min-width:44px; height:44px; border:0; font:inherit; }
.lm-site button:first-of-type { min-height:36px; height:auto; border:1px solid #ad9561; background:linear-gradient(#4c5d3d,#333c2a); border-radius:4px; }
.lm-site button:disabled { opacity:.62; }
.lm-site button:last-child { font-size:22px; }
.lm-training {
 position:absolute; top:max(59px,calc(env(safe-area-inset-top) + 52px)); left:10px; width:min(298px,60vw);
 border:1px solid #d5ab6a; border-radius:5px; background:linear-gradient(140deg,#362211f7,#171008ec);
 box-shadow:0 3px 14px #0006; color:#f4dfbb; display:grid; grid-template-columns:1fr auto;
 z-index:6; pointer-events:auto; padding:2px 6px; touch-action:manipulation; font:13px/1.36 system-ui;
}
.lm-training button { border:0; color:#ffdc95; background:none; cursor:pointer; font:600 13px/1.25 system-ui; text-align:left; min-height:40px; }
.lm-training button:last-child { padding:0 8px; color:#dac69e; font-size:12px; }
.lm-training span { grid-row:2; grid-column:1/-1; padding:2px 6px 9px; }
.lm-training.lm-compact { width:auto; }
.lm-training.lm-compact span, .lm-training.lm-compact button:last-child { display:none; }
.lm-hud .lm-guided { outline:2px solid #ffe084; box-shadow:0 0 15px #ffcd56aa; outline-offset:1px; }
@media (max-width:980px) {
  #hud-host:has(.lm-site:not(.lm-hidden)) .lm-training { top:116px; }
  .lm-training { font-size:12px; }
}
@media (max-width:590px) {
  .lm-training { top:96px; }
  #hud-host:has(.lm-site:not(.lm-hidden)) .lm-training { top:160px; }
}
.lm-hud .lm-toasts { top:64px; max-width:75vw; font:14px/1.25 system-ui; }
.lm-hud .lm-toast { pointer-events:none; }
.lm-hud .lm-deliver {
  position:relative; margin-top:-17px; border:1px solid #d4ae69; border-radius:3px;
  min-height:34px; padding:2px 6px; color:#fce5b2; cursor:pointer; touch-action:manipulation;
  pointer-events:auto; background:linear-gradient(#643f20f5,#32200df5); font:600 13px system-ui;
}
.lm-hud .lm-toast.lm-alarm {
  pointer-events:auto; border-color:#e4a95b; background:linear-gradient(180deg,#883e22,#471d0f);
  font:600 14px/1.2 system-ui; min-height:42px; cursor:pointer; touch-action:manipulation;
}
.lm-hud:has(.lm-site:not(.lm-hidden)) .lm-toasts { top:116px; }
.lm-hud [data-testid="btn_alert_jump"][data-alert="true"] { border-color:#ffc26b; background:#852e16; box-shadow:0 0 15px #d9481a; }
[data-testid="match-diplomacy-toggle"] { border:1px solid #a68a58; border-radius:4px; color:#eddab1; background:#25180be0; padding:7px 10px; margin-top:6px; }
@media (max-width:1230px) {
  .lm-hud .lm-top .lm-res small { display:none; }
  .lm-hud .lm-top .lm-res { gap:2px; }
  .lm-hud .lm-clock { font-size:12px; padding-inline:2px; }
  .lm-hud .lm-command-dock { left:auto; right:10px; transform:none; }
  .lm-hud .lm-cancel { bottom:206px; }
  .lm-hud:has(.lm-command-dock:not(.lm-hidden) .lm-home-orders:not([hidden])) .lm-cancel { bottom:254px; }
  .lm-hud .lm-place-actions { bottom:206px; right:155px; }
}
/* Late-age five-digit stockpiles and their extra top chip need the
   existing compact resource readout on narrower tablets too. */
@media (min-width:996px) and (max-width:1120px) {
  .lm-hud .lm-top .lm-res-name { display:none; }
  .lm-hud .lm-top .lm-res .lm-icon { width:22px; height:22px; }
}
@media (max-width:995px) {
  .lm-hud .lm-top .lm-res-name { display:none; }
  .lm-hud .lm-top .lm-res .lm-icon { width:22px; height:22px; }
  .lm-hud .lm-cmd[data-mode="build"] { grid-template-columns:repeat(6,minmax(55px,68px)) !important; }
  .lm-hud .lm-command-dock { max-width:calc(100vw - 304px); }
  .lm-hud .lm-portrait { width:79px; }
  .lm-hud .lm-portrait svg { width:56px; height:56px; }
  .lm-hud .lm-multi-portraits svg { height:30px; width:30px; }
  .lm-hud .lm-multi-portraits { grid-template-columns:repeat(2,32px); max-height:78px; }
  .lm-hud .lm-multi-portraits[data-single="true"] svg { width:58px; height:58px; }
}
@media (max-width:855px), (max-height:540px) {
  .lm-hud .lm-command-dock { max-width:calc(100vw - 255px); padding:4px; }
  .lm-hud .lm-cmd, .lm-hud .lm-cmd[data-mode="build"] { grid-template-columns:repeat(4,minmax(50px,72px)) !important; max-height:112px; }
  .lm-hud .lm-cmd button { height:48px; font-size:10px; }
  .lm-hud .lm-refund-placeholder { height:48px; }
  .lm-hud .lm-cmd button svg { width:25px; height:25px; }
  .lm-hud .lm-cancel, .lm-hud .lm-place-actions { bottom:170px; }
  .lm-hud:has(.lm-command-dock:not(.lm-hidden) .lm-home-orders:not([hidden])) .lm-cancel { bottom:218px; }
  .lm-hud .lm-top { padding:1px 3px; }
  .lm-hud .lm-top .lm-res b { font-size:.84rem; }
  .lm-hud .lm-top .lm-age-chip span { display:none; }
  .lm-hud .lm-top .lm-pop-chip { padding-inline:2px; font-size:.85rem; }
  .lm-hud .lm-top .lm-pop-chip svg, .lm-hud .lm-clock { display:none; }
  .lm-hud .lm-top button { padding:2px 4px; }
  .lm-site-art { display:none; }
  .lm-hud .lm-top .lm-res .lm-icon { width:20px; height:20px; }
  .lm-hud .lm-site { font-size:11px; gap:3px; max-width:90%; white-space:normal; top:50px; }
  .lm-hud .lm-site button { flex-shrink:0; }
}
@media (min-width:729px) and (max-width:855px) and (min-height:541px) {
  .lm-hud .lm-cmd[data-mode="build"] { grid-template-columns:repeat(6,minmax(55px,66px)) !important; }
}
@media (max-width:680px) {
  .lm-hud .lm-top { display:grid; grid-template-columns:repeat(6,1fr); }
  .lm-hud .lm-top .lm-age-chip { grid-column:span 2; margin-left:0; }
  .lm-hud .lm-top .lm-age-chip span { display:inline; }
  .lm-hud .lm-pop-chip { grid-column:span 2; justify-content:center; }
  .lm-hud .lm-top .lm-age-chip { justify-self:stretch; justify-content:center; }
  .lm-hud .lm-top .lm-pop-chip svg { display:block; width:17px; height:17px; }
  .lm-hud .lm-top .lm-res { padding-inline:1px; gap:0; }
  .lm-hud .lm-top .lm-res .lm-icon { width:16px; height:16px; }
  .lm-hud .lm-top .lm-res b { font-size:clamp(.65rem,2.9vw,.84rem); }
  .lm-hud .lm-match-menu { grid-column:6; }
  .lm-hud .lm-site { top:95px; }
  .lm-hud .lm-command-dock { max-width:calc(100vw - 10px); right:5px; }
  .lm-hud .lm-cmd, .lm-hud .lm-cmd[data-mode="build"] { grid-template-columns:repeat(4,minmax(45px,64px)) !important; }
  .lm-hud:has(.lm-command-dock:not(.lm-hidden)) .lm-bottom-left { bottom:176px; }
  .lm-hud:has(.lm-command-dock:not(.lm-hidden) .lm-home-orders:not([hidden])) .lm-bottom-left { bottom:224px; }
  .lm-hud:has(.lm-command-dock:not(.lm-hidden) .lm-home-orders:not([hidden])) .lm-cancel { bottom:230px; }
  .lm-hud .lm-place-actions { right:5px; bottom:221px; }
}
.lm-left-handed .lm-bottom-left { left:auto; right:.55rem; align-items:flex-end; }
.lm-left-handed .lm-hud .lm-cancel, .lm-left-handed .lm-hud .lm-place-actions { left:10px; right:auto; }
@media (max-width:1230px) {
  .lm-left-handed .lm-hud .lm-command-dock { left:10px; right:auto; }
  .lm-left-handed .lm-hud .lm-place-actions { left:155px; }
}
@media (max-width:680px) {
  .lm-left-handed .lm-hud .lm-command-dock { left:5px; }
  .lm-left-handed .lm-hud .lm-place-actions { left:5px; }
}

.lm-hud .lm-top .lm-pop-chip { cursor:pointer; padding-inline:6px; background:#281b0f; }
.lm-hud .lm-top .lm-pop-chip[data-full="true"] { border-color:#ffa64b; color:#ffd080; }
#hud-host:has(.lm-village-shade), .lm-hud:has(.lm-village-shade) { z-index:8; }
.lm-village-shade {
 position:absolute; inset:0; z-index:40; pointer-events:auto; background:#0b0b0880;
 display:grid; place-items:center; padding:8px;
}
.lm-village-shade section {
 width:min(510px,100%); min-width:0; max-height:calc(100dvh - 26px); overflow:auto;
 padding:12px 16px; border:1px solid #b6965e; outline:3px solid #21180d;
 border-radius:8px; color:#ffedc8; background:radial-gradient(ellipse at top,#46311c,#24180e 78%);
 box-shadow:inset 0 0 0 4px #22160e, inset 0 0 0 5px #71502e,0 12px 40px #000b;
 font:500 14px/1.3 system-ui; font-variant-numeric:tabular-nums; overscroll-behavior:contain;
}
.lm-village-shade header,.lm-village-shade nav {display:flex; align-items:center; justify-content:space-between; gap:5px;}
.lm-village-shade header { margin:0 0 10px; }
.lm-village-shade strong { font:600 1.65rem "LM Cormorant",Georgia,serif; }
.lm-village-shade p,.lm-village-shade footer {color:#ebd4a9; margin:9px 0 4px; font-size:13px; text-align:center;}
.lm-village-shade footer { border-top:1px solid #947046; padding-top:9px; }
.lm-village-shade button {
 min-height:42px; margin:0; border-radius:4px; border:1px solid #ab8650; padding:3px 7px;
 background:linear-gradient(#624024,#382413); color:#ffebbe; font:inherit; cursor:pointer; touch-action:manipulation;
}
.lm-village-shade [data-testid=village-dispatch]:not([hidden]) {
 display:flex; flex-wrap:wrap; align-items:center; justify-content:space-evenly; gap:3px 8px; width:100%;
 min-height:46px; color:#2d1907; background:linear-gradient(#ffe8b4,#d7a353);
 border:1px solid #efcc7e; box-shadow:inset 0 0 0 2px #754d21;
}
.lm-village-shade [data-testid=village-dispatch] b {font-weight:750;}
.lm-village-shade [data-testid=village-dispatch]:active {filter:brightness(.85);}
.lm-village-shade button:active { background:#795027; }
.lm-village-shade button:disabled {background:#261a0f; border-color:#574328; color:#b6a384; cursor:default;}
.lm-village-shade nav button {flex:1; white-space:nowrap; padding-inline:1px;}
.lm-village-shade header button {padding-inline:13px;}
.lm-village-table {display:grid; grid-template-columns:1.55fr 1fr 1fr 1fr 1fr; gap:5px; align-items:center; text-align:center;}
.lm-village-table small {font-size:12px; color:#d5bb8a; padding-block:5px; white-space:nowrap;}
.lm-village-table em {color:#bddf95; font-style:normal;}
.lm-village-table button:has(img) {display:flex;align-items:center;gap:7px;}
.lm-village-table img {width:32px;height:32px;object-fit:contain;pointer-events:none;}
@media (max-width:510px) {
 .lm-village-shade section { padding:10px; font-size:12px; }
 .lm-village-shade strong { font-size:1.3rem; }
 .lm-village-table {grid-template-columns:1.3fr repeat(4,1fr); gap:3px;}
 .lm-village-table img {display:none;}
 .lm-village-table button:has(img) {justify-content:center; padding-inline:0;}
 .lm-village-table small {font-size:10px;}
 .lm-village-shade p,.lm-village-shade footer {font-size:11px;}
}

@media (min-width:560px) and (max-height:535px) {
 .lm-village-shade section {
   width:min(820px,100%); display:grid; grid-template-columns: minmax(173px,1fr) minmax(0,1.9fr);
   grid-template-rows:auto auto auto auto; gap:0 12px; align-items:center;
   font-size:clamp(11px,1.8vw,14px); padding:10px;
 }
 .lm-village-shade header {flex-wrap:wrap; margin-bottom:6px; justify-content:space-around;}
 .lm-village-shade strong {font-size:1.28rem;}
 .lm-village-shade header span {order:1; text-align:center; width:100%;}
 .lm-village-shade nav {display:grid; grid-template-columns:1fr 1fr;}
 .lm-village-shade p,.lm-village-shade footer {font-size:12px;}
 .lm-village-table {grid-column:2; grid-row:1/5; gap:3px;}
 .lm-village-table small {font-size:clamp(10px,1.55vw,12px);}
 .lm-village-table button {padding:2px; min-height:clamp(34px,11dvh,44px);}
 .lm-village-table img {width:clamp(19px,4vw,30px);height:clamp(19px,4vw,30px);}
}
.lm-hidden { display: none !important; }
`;
