/** HUD CSS injected by GameHUD so later bootstrap can mount without editing index.html. */

export const HUD_STYLE_ID = "long-march-hud-styles";

export const HUD_CSS = `
.lm-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  color: #f3e6d4;
  font-family: "Palatino Linotype", Palatino, "Times New Roman", serif;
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
  gap: 0.6rem;
  padding: 0.35rem 0.7rem;
  background: linear-gradient(180deg, rgba(27,22,18,0.82), rgba(27,22,18,0.35));
  min-height: 2.1rem;
}
.lm-res {
  display: flex;
  align-items: baseline;
  gap: 0.25rem;
  font-variant-numeric: tabular-nums;
  font-size: 0.85rem;
}
.lm-res b { font-weight: 700; }
.lm-res small { color: #c4b19a; font-size: 0.7rem; }
.lm-phone .lm-top { min-height: 1.6rem; padding: 0.2rem 0.45rem; gap: 0.35rem; }
.lm-phone .lm-res small, .lm-phone .lm-age-up { display: none; }
.lm-phone.lm-expand-rates .lm-res small { display: inline; }
.lm-bottom-left {
  position: absolute;
  left: 0.55rem;
  bottom: 0.55rem;
  pointer-events: none;
}
.lm-minimap-wrap {
  position: relative;
  pointer-events: auto;
}
.lm-minimap {
  display: block;
  background: #1a2418;
  border: 2px solid #d4a054;
  border-radius: 4px;
  touch-action: none;
}
.lm-border-btn {
  position: absolute;
  min-width: 2rem;
  min-height: 2rem;
  border: 1px solid #d4a054;
  background: rgba(42,34,28,0.92);
  color: #f3e6d4;
  border-radius: 4px;
  font-size: 0.75rem;
  padding: 0.15rem 0.35rem;
}
.lm-border-btn[data-armed="true"] { background: #8a3b22; }
.lm-idle-badge {
  position: absolute;
  top: -0.35rem;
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
  position: absolute;
  left: 50%;
  bottom: 0.55rem;
  transform: translateX(-50%);
  display: flex;
  gap: 0.4rem;
  pointer-events: auto;
}
.lm-pill {
  display: flex;
  background: rgba(42,34,28,0.9);
  border: 1px solid #4a3b2e;
  border-radius: 999px;
  overflow: hidden;
}
.lm-pill button, .lm-groups button, .lm-cmd button, .lm-place-actions button, .lm-cancel {
  background: transparent;
  color: #f3e6d4;
  border: 0;
  padding: 0.35rem 0.55rem;
  font: inherit;
}
.lm-pill button[data-active="true"], .lm-groups button[data-active="true"] {
  background: #d4a054;
  color: #1b1612;
}
.lm-groups { display: flex; gap: 0.2rem; }
.lm-groups button {
  width: 1.8rem;
  height: 1.8rem;
  border: 1px solid #4a3b2e;
  border-radius: 4px;
  background: rgba(42,34,28,0.9);
}
.lm-right {
  position: absolute;
  right: 0.55rem;
  bottom: 0.55rem;
  pointer-events: auto;
}
.lm-cmd {
  display: grid;
  grid-template-columns: repeat(3, 3.1rem);
  gap: 0.25rem;
  background: rgba(42,34,28,0.92);
  border: 1px solid #4a3b2e;
  border-radius: 8px;
  padding: 0.35rem;
}
.lm-phone .lm-cmd { grid-template-columns: repeat(2, 2.7rem); }
.lm-cmd button {
  min-height: 2.4rem;
  border: 1px solid #4a3b2e;
  border-radius: 4px;
  font-size: 0.68rem;
}
.lm-cancel, .lm-place-actions {
  pointer-events: auto;
}
.lm-cancel {
  position: absolute;
  left: 50%;
  bottom: 3.4rem;
  transform: translateX(-50%);
  background: #8a3b22;
  border-radius: 6px;
  padding: 0.4rem 0.8rem;
}
.lm-place-actions {
  position: absolute;
  right: 0.55rem;
  bottom: 8.2rem;
  display: flex;
  gap: 0.35rem;
}
.lm-place-actions button {
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 4px;
  border: 1px solid #d4a054;
  background: rgba(42,34,28,0.95);
}
.lm-power { height: 0.4rem; width: 4.5rem; background: #3a2c22; border-radius: 99px; overflow: hidden; }
.lm-power > span { display: block; height: 100%; background: #7ec8e3; }
.lm-hidden { display: none !important; }
`;
