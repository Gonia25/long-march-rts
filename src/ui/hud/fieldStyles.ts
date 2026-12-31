export const fieldStyles = `
.lm-hud {
  --grain:url("${import.meta.env.BASE_URL}assets/age1/rail.webp");
  --rail:linear-gradient(180deg,#1d0e05a8,#24150730 10%,#140c06b0 98%,#0d0906),var(--grain);
  --inlay:inset 0 1px 1px #e6bc7e80,inset 0 -2px 2px #1a0e08dc,0 1px 2px #090603;
}
.lm-hud button {cursor:pointer;}
.lm-hud .lm-top {
  background:var(--rail);
  border-bottom:2px solid #1b0e05;
  box-shadow:inset 0 -1px #ad814a,inset 0 -3px #201408,0 4px 12px #10090598;
  padding-bottom:5px;
}
.lm-hud .lm-top .lm-res {--tone:#412015;}
.lm-hud .lm-top .lm-res[data-resource=food] {--tone:#742719;}
.lm-hud .lm-top .lm-res[data-resource=water] {--tone:#183f65;}
.lm-hud .lm-top .lm-res[data-resource=wood] {--tone:#584122;}
.lm-hud .lm-top .lm-res[data-resource=stone] {--tone:#3b4b3b;}
.lm-hud .lm-top .lm-res[data-resource=gold] {--tone:#715118;}
.lm-hud .lm-top .lm-res[data-resource=copper] {--tone:#71341e;}
.lm-hud .lm-top .lm-res {
  gap:2px; padding-inline:3px;
  background:linear-gradient(90deg,transparent 0%,#0d0703a8 85%),linear-gradient(to bottom,#0f0b06a1,transparent 20%,#14080573 85%,#0e0a07),var(--tone);
  border:1px solid #221409; border-radius:3px;
  box-shadow:inset 0 2px 3px #0f0905b0,inset 0 0 0 1px #81634480,0 1px #c39457aa;
  color:#feedd0;text-shadow:0 1px 3px #070503;
}
.lm-hud .lm-res .lm-res-name {font-weight:600; color:#f3dfb2;font-size:.95rem;}
.lm-hud .lm-top .lm-res b {font-weight:700; font-size:1.12rem; font-variant-numeric:lining-nums tabular-nums;}
.lm-hud .lm-top .lm-res small {font-size:10px;color:#eedbbb;}
.lm-hud .lm-top .lm-res .lm-icon {filter:drop-shadow(0 1px 2px #0e0805) brightness(1.13);}
.lm-hud .lm-top .lm-age-chip,.lm-hud .lm-top .lm-pop-chip,.lm-hud .lm-top .lm-match-menu {
  border-radius:3px;box-shadow:var(--inlay);border:1px solid #b2894f83;
  color:#ffedc8;text-shadow:0 1px 2px #000;background:linear-gradient(#130b068a,#0e0804aa);
  font-weight:600;font-variant-numeric:lining-nums;
}
.lm-hud .lm-top .lm-match-menu {background:linear-gradient(#ac743936,#20120987),var(--rail);}
.lm-hud .lm-top .lm-match-menu:active,.lm-hud .lm-top .lm-age-chip:active {filter:brightness(1.5);}
.lm-hud .lm-minimap-wrap,.lm-hud .lm-command-dock {
  background:var(--rail);border:2px solid #9c7445; border-radius:5px;
  box-shadow:inset 0 0 0 2px #251409,inset 0 0 0 3px #a37c48,0 0 0 2px #170e08,0 6px 12px #0008;
}
.lm-hud .lm-minimap-wrap {padding:8px;}
.lm-hud .lm-minimap-wrap::before,.lm-hud .lm-minimap-wrap::after {
  border-width:2px; width:12px; height:12px; border-color:#dfba7b;
}
.lm-hud .lm-minimap {border:1px solid #25180c;box-shadow:0 0 0 1px #ba935863;}
.lm-hud .lm-command-dock::before,.lm-hud .lm-command-dock::after {width:15px;height:15px;border-width:2px;border-color:#deb777;}
.lm-hud .lm-command-dock::before {left:4px;top:4px;}
.lm-hud .lm-command-dock::after {right:4px;bottom:4px;}
.lm-hud .lm-command-dock .lm-portrait {box-shadow:var(--inlay);border-radius:3px;}
.lm-hud .lm-home-likeness {display:block;width:100%;height:auto;max-height:85px;object-fit:contain;}
.lm-hud .lm-border-btn, .lm-hud .lm-groups button,.lm-hud .lm-pill button,.lm-hud .lm-cmd button:not([data-study]):not([aria-pressed=true]){
  color:#ffe8b6; background:var(--rail);border:1px solid #85613d;border-radius:3px;
  box-shadow:var(--inlay);text-shadow:0 1px 2px #100604;
}
.lm-hud .lm-border-btn {
  display:flex; flex-direction:column;align-items:center;justify-content:center; padding:0;
  width:58px; font:500 10px/1.1 system-ui;
}
.lm-hud .lm-order-label {pointer-events:none; padding-bottom:2px;}
.lm-hud [data-testid=btn_attack_move] .lm-order-label {position:absolute;right:4px;bottom:1px;font-weight:bold;}
.lm-hud .lm-border-btn svg, .lm-hud .lm-map-expand svg {
  color:#e7c68e;width:26px;height:26px;pointer-events:none;filter:drop-shadow(0 1px 1px #120900);
}
.lm-hud [data-testid=btn_attack_move] svg {width:32px;height:32px;}
.lm-hud .lm-border-btn .lm-idle-badge {
  right:-6px;top:-3px;background:#1a1109;color:#fff4c4;border-color:#bf975e;font:600 11px/16px system-ui;
}
.lm-hud .lm-border-btn[data-alert=true],.lm-hud .lm-border-btn[data-armed=true] {
  background:linear-gradient(#9b421e,#42140e);border-color:#ffb95c;
}
.lm-hud .lm-pill,.lm-hud .lm-groups {display:flex;gap:2px;justify-content:space-between;width:274px;}
.lm-hud .lm-center {gap:3px;}
.lm-hud .lm-pill {border-radius:2px;background:#191209;border:0;overflow:visible;}
.lm-hud .lm-pill button {font-size:.92rem;font-weight:600;min-width:44px;padding:3px 4px;flex:auto;}
.lm-hud .lm-groups button {padding:0;font:600 17px/1 "LM Cormorant",Georgia,serif;font-variant-numeric:lining-nums;}
.lm-hud .lm-groups .lm-map-expand {background:linear-gradient(#344833c4,#131c13d8),var(--grain);display:grid;place-items:center;}
.lm-hud .lm-pill button[data-active=true],.lm-hud .lm-groups button[data-active=true] {
  background:linear-gradient(#a37334aa,#47301699),var(--grain);color:#fff3cd;border-color:#f2c984;
  box-shadow:inset 0 0 0 1px #ffe4a480,inset 0 0 9px #ce9c51ad;
}
.lm-hud .lm-groups button:active,.lm-hud .lm-pill button:active,.lm-hud .lm-border-btn:active {filter:brightness(1.35);}
.lm-left-handed .lm-hud .lm-border-btn {left:auto !important;right:calc(100% + 6px);}
.lm-left-handed .lm-hud .lm-center {align-items:flex-end;}
@media (hover:hover) {
  .lm-hud :is(.lm-border-btn,.lm-groups button,.lm-top button,.lm-pill button):hover {filter:brightness(1.18);}
}
@media (min-width:996px) and (max-width:1120px) {
  .lm-hud .lm-top .lm-res .lm-icon {width:26px;height:26px;}
}
@media (min-width:1231px) and (max-width:1400px) {
  .lm-hud .lm-res .lm-res-name {font-size:.84rem;}
  .lm-hud .lm-top .lm-res .lm-icon {width:27px;height:27px;}
}
@media (max-width:1075px) {
  .lm-hud .lm-top .lm-res-name {font-size:.82rem;}
  .lm-hud .lm-top .lm-res {padding-inline:1px;}
  .lm-hud .lm-top .lm-res b {font-size:1rem;}
}
@media (max-width:855px),(max-height:540px) {
  .lm-hud .lm-top .lm-res b {font-size:.9rem;}
  .lm-hud .lm-minimap-wrap {padding:5px;}
  .lm-hud .lm-bottom-left {gap:3px;}
  .lm-hud .lm-pill {width:232px;}
  .lm-hud .lm-pill button {font-size:.81rem;padding:1px;}
  .lm-hud .lm-groups {width:232px;gap:1px;}
  .lm-hud .lm-groups button {width:38px;}
  .lm-hud .lm-border-btn {width:48px;}
  .lm-hud .lm-command-dock .lm-home-likeness {max-height:55px;}
}
@media (max-width:680px) {
  .lm-hud .lm-top .lm-res b {font-size:clamp(.65rem,2.9vw,.84rem);}
}
#hud-host:has(.lm-survey) {z-index:8;}
.lm-survey {
  position:absolute; inset:0;z-index:50;display:grid;place-items:center;
  background:#0b0b08a8;pointer-events:auto;
}
.lm-survey section {
  --map-side:min(calc(100vw - 254px),calc(100dvh - 60px),680px);
  display:flex;align-items:center;padding:13px;gap:14px;max-width:98vw;
  border:2px solid #c2995e;background:linear-gradient(#210f09ab,#130b07e0),var(--grain);
  border-radius:6px;box-shadow:inset 0 0 0 2px #21160c,inset 0 0 0 3px #986d39,0 8px 30px #000a;
}
.lm-survey canvas {
  width:var(--map-side);height:var(--map-side);touch-action:none;cursor:crosshair;
  box-shadow:0 0 0 1px #171109,0 0 0 2px #b18f58; background:#0d1712;
}
.lm-survey canvas[data-intent=look]{cursor:move;}
.lm-survey aside {width:190px;display:grid;align-content:center;gap:14px;}
.lm-survey header,.lm-survey nav,.lm-map-party {display:flex;align-items:center;gap:5px;flex-wrap:wrap;}
.lm-survey header {justify-content:space-between;}
.lm-survey header svg {width:31px;height:31px;color:#d9af66;}
.lm-survey strong {font-size:1.38rem;line-height:1;color:#ffdea4;}
.lm-survey button {
  min-height:44px;min-width:44px;border:1px solid #946d40;border-radius:3px;
  box-shadow:var(--inlay);background:var(--rail);font:600 1rem "LM Cormorant",Georgia,serif;
  color:#ffe4b9;
}
.lm-survey button[aria-pressed=true]{border-color:#ecc48a;background:linear-gradient(#677441,#394121);}
.lm-survey button:disabled{color:#ae9882;background:#170f09;cursor:default;}
.lm-survey nav button {flex-basis:100%;}
.lm-survey p,.lm-map-party,.lm-survey footer {font:500 13px/1.35 system-ui;color:#ecd1a3;margin:0;}
.lm-survey p {min-height:36px;}
.lm-survey footer {display:grid;grid-template-columns:repeat(2,1fr);gap:8px;font-size:12px;}
.lm-survey footer span::before{content:"";display:inline-block;width:8px;height:8px;background:var(--pin);margin-right:6px;}
@media (max-height:480px) {
  .lm-survey aside {gap:5px;}
  .lm-survey footer {gap:2px;}
  .lm-survey nav button {flex:1 0 43%;padding:0;}
}
@media (max-width:616px) and (orientation:portrait){
  .lm-survey section{--map-side:min(88vw,calc(100dvh - 218px));flex-direction:column;gap:7px;}
  .lm-survey aside {width:var(--map-side);gap:6px;}
  .lm-survey nav button {flex:auto;}
  .lm-survey p {min-height:0;}
  .lm-survey footer {grid-template-columns:repeat(3,1fr);gap:2px;}
}
`;
