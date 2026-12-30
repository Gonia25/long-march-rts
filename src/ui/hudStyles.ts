/** Carved-wood Age 1 HUD CSS. Injected by GameHUD so bootstrap need not edit index.html. */

export const HUD_STYLE_ID = "long-march-hud-styles";

export const HUD_CSS = `
.lm-hud {
  position: absolute;
  inset: 0;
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
.lm-age-up, .lm-menu, .lm-top button {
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
  display: block;
  background: #1a2418;
  border: 2px solid #3a2414;
  border-radius: 2px;
  touch-action: none;
}
.lm-border-btn {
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
.lm-hidden { display: none !important; }
`;
