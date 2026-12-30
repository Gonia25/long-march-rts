/**
 * Web Audio engine with iOS Safari touch-unlock compliance.
 * AudioContext stays suspended until the first user gesture.
 */

import { foleyFromEventCode, playFoley, type FoleyId } from "./foley";

export class AudioEngine {
  private ctx: AudioContext | undefined;
  private master: GainNode | undefined;
  private unlocked = false;
  private pending: FoleyId[] = [];

  constructor() {
    this.bindUnlock();
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  play(id: FoleyId): void {
    if (!this.unlocked || this.ctx === undefined || this.master === undefined) {
      this.pending.push(id);
      return;
    }
    playFoley(this.ctx, this.master, id);
  }

  playEventCodes(codes: ArrayLike<number>): void {
    for (let i = 0; i < codes.length; i++) {
      const id = foleyFromEventCode(codes[i] ?? 0);
      if (id !== undefined) this.play(id);
    }
  }

  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    this.unlocked = ctx.state === "running";
    const queued = this.pending;
    this.pending = [];
    for (const id of queued) this.play(id);
  }

  private ensureContext(): AudioContext {
    if (this.ctx === undefined) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor === undefined) {
        throw new Error("Web Audio API is unavailable");
      }
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private bindUnlock(): void {
    const unlock = (): void => {
      void this.unlock();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchend", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    window.addEventListener("click", unlock);
  }
}
