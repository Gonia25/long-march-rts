/**
 * UI sound hooks. The kit never plays audio itself — integrators listen for
 * `lm-ui-sound` on `document` (or a local root) and route to the audio engine.
 */

export type UiSoundKind = "hover" | "press" | "confirm" | "back" | "toggle" | "era";

export interface UiSoundDetail {
  kind: UiSoundKind;
  id?: string;
}

export const UI_SOUND_EVENT = "lm-ui-sound";

export function emitUiSound(target: EventTarget, kind: UiSoundKind, id?: string): void {
  const detail: UiSoundDetail = id === undefined ? { kind } : { kind, id };
  target.dispatchEvent(new CustomEvent<UiSoundDetail>(UI_SOUND_EVENT, { bubbles: true, detail }));
}

export function bindButtonSounds(btn: HTMLElement, id?: string): void {
  btn.addEventListener("pointerenter", () => emitUiSound(btn, "hover", id));
  btn.addEventListener("pointerdown", () => emitUiSound(btn, "press", id));
}
