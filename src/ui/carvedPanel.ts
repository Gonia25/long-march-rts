import { fieldStyles } from "./hud/fieldStyles";
/**
 * Carved-wood Age 1 command panel, portrait frame, and minimap chrome.
 * CSS-only overlay so HUD layout/test ids stay owned by GameHUD.
 */

export const CARVED_PANEL_STYLE_ID = "long-march-carved-panel-styles";

export const CARVED_PANEL_CSS = `
.lm-minimap-wrap {
  padding: 12px 12px 14px;
  background:
    radial-gradient(120% 80% at 20% 0%, rgba(232,210,160,0.18), transparent 46%),
    repeating-linear-gradient(90deg, rgba(90,58,34,0.0) 0 7px, rgba(42,28,18,0.18) 7px 8px),
    linear-gradient(180deg, #6a4528, #3a2414 55%, #24160e);
  border: 4px solid #c4a46a;
  border-radius: 10px;
  box-shadow:
    inset 0 0 0 2px #2a1c12,
    inset 0 2px 0 rgba(232,210,160,0.28),
    0 0 0 2px #1a120c,
    0 12px 24px rgba(8,5,3,0.58);
}
.lm-minimap-wrap::before, .lm-minimap-wrap::after {
  width: 18px;
  height: 18px;
  border-width: 3px;
  border-color: #e8d2a0;
}
.lm-minimap {
  border: 3px solid #2a1c12;
  box-shadow: inset 0 0 0 1px #c4a46a, 0 0 0 1px #6a4a2c;
}
.lm-command-dock {
  gap: 0.55rem;
  padding: 0.55rem 0.7rem 0.6rem;
  max-height: 12.2rem;
  background:
    radial-gradient(90% 70% at 12% 0%, rgba(232,210,160,0.16), transparent 50%),
    repeating-linear-gradient(0deg, rgba(196,164,106,0.05) 0 2px, transparent 2px 9px),
    repeating-linear-gradient(90deg, rgba(42,28,18,0.22) 0 8px, transparent 8px 16px),
    linear-gradient(180deg, #5a3a22, #2e1c12 58%, #1a120c);
  border: 4px solid #c4a46a;
  border-radius: 12px;
  box-shadow:
    inset 0 0 0 2px #2a1c12,
    inset 0 2px 0 rgba(232,210,160,0.3),
    0 0 0 2px #1a120c,
    0 14px 28px rgba(8,5,3,0.6);
  min-width: min(34rem, 78vw);
}
.lm-command-dock::before, .lm-command-dock::after {
  content: "";
  position: absolute;
  width: 22px;
  height: 22px;
  pointer-events: none;
  border: 3px solid #e8d2a0;
}
.lm-command-dock { position: absolute; }
.lm-command-dock::before { left: 6px; top: 6px; border-right: 0; border-bottom: 0; }
.lm-command-dock::after { right: 6px; bottom: 6px; border-left: 0; border-top: 0; }
.lm-portrait {
  width: 118px;
  padding: 0.35rem;
  background:
    linear-gradient(180deg, rgba(196,164,106,0.22), rgba(26,18,12,0.92));
  border: 3px solid #c4a46a;
  border-radius: 8px;
  box-shadow:
    inset 0 0 0 2px #2a1c12,
    inset 0 1px 0 rgba(232,210,160,0.35);
}
.lm-portrait svg { width: 84px; height: 84px; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.45)); }
.lm-portrait-name { font-size: 0.78rem; letter-spacing: 0.03em; color: #f0dcb0; }
.lm-cmd {
  display: grid;
  grid-template-columns: repeat(4, 52px) !important;
  gap: 0.32rem;
  align-content: start;
  padding: 0.28rem;
  min-height: 7.4rem;
  background:
    repeating-linear-gradient(90deg, rgba(90,58,34,0.0) 0 10px, rgba(26,18,12,0.18) 10px 11px),
    linear-gradient(180deg, #3a2414, #1a120c);
  border: 2px solid #c4a46a;
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px rgba(196,164,106,0.28), inset 0 2px 0 rgba(232,210,160,0.16);
}
.lm-phone .lm-cmd { grid-template-columns: repeat(2, 46px) !important; }
.lm-command-dock {
  min-width: min(44rem, 88vw);
  padding: 0.85rem 1.05rem 0.9rem;
  overflow: hidden;
  border-width: 5px;
  background:
    radial-gradient(70% 80% at 8% 0%, rgba(232,210,160,0.2), transparent 48%),
    repeating-linear-gradient(90deg, rgba(90,58,34,0.0) 0 9px, rgba(26,18,12,0.2) 9px 10px),
    linear-gradient(180deg, #6a4528, #2e1c12 55%, #1a120c);
}
.lm-portrait {
  background:
    radial-gradient(80% 70% at 50% 18%, rgba(232,210,160,0.22), transparent 58%),
    linear-gradient(180deg, #5a3a22, #1a120c);
  border-width: 3px;
}
.lm-cancel {
  /* Keep the middle of the opening clearing available for placing a dwelling. */
  left: clamp(50%, calc(50% + 15rem), calc(100% - 6rem));
  bottom: 13.1rem;
  background: linear-gradient(180deg, #6a4528, #2a1c12);
  border: 2px solid #c4a46a;
  color: #f0dcb0;
}
.lm-portrait { width: 128px; }
.lm-portrait svg { width: 96px; height: 96px; }
.lm-cmd button {
  width: 52px;
  height: 52px;
  border: 2px solid #e8d2a0;
  border-radius: 8px;
  background:
    radial-gradient(80% 70% at 30% 18%, rgba(255,236,190,0.28), transparent 52%),
    linear-gradient(180deg, #8a5a34, #3a2414 62%, #1a120c);
  box-shadow:
    inset 0 0 0 1px rgba(42,28,18,0.8),
    inset 0 1px 0 rgba(232,210,160,0.4),
    0 2px 0 #1a120c;
}
.lm-cmd button svg { width: 34px; height: 34px; }
.lm-cmd button:hover { filter: brightness(1.08); }
.lm-cmd button[data-active="true"] { outline: 2px solid #f0d78c; }
.lm-phone .lm-portrait { width: 72px; }
.lm-phone .lm-portrait svg { width: 56px; height: 56px; }
`;

export function ensureCarvedPanelStyles(doc: Document): void {
  if (doc.getElementById(CARVED_PANEL_STYLE_ID) !== null) return;
  const style = doc.createElement("style");
  style.id = CARVED_PANEL_STYLE_ID;
  style.textContent = CARVED_PANEL_CSS + fieldStyles;
  doc.head.append(style);
}
