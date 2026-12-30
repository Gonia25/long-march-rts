/**
 * Procedural Web Audio foley. No sample files — every voice is synthesized.
 * These are presentation parameters, not gameplay stats.
 */

export type FoleyId = "clubThud" | "slingSnap" | "ramCrunch" | "ageUpChime" | "alertPing";

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x9e3779b9;
  for (let i = 0; i < length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    data[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

function envGain(ctx: AudioContext, peak: number, attack: number, release: number): GainNode {
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);
  return gain;
}

function playClubThud(ctx: AudioContext, dest: AudioNode): void {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(92, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.16);
  const gain = envGain(ctx, 0.55, 0.004, 0.18);
  osc.connect(gain);
  gain.connect(dest);
  osc.start();
  osc.stop(ctx.currentTime + 0.2);

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, 0.08);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  const nGain = envGain(ctx, 0.28, 0.002, 0.07);
  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(dest);
  noise.start();
}

function playSlingSnap(ctx: AudioContext, dest: AudioNode): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, 0.09);
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 2400;
  filter.Q.value = 4.5;
  const gain = envGain(ctx, 0.32, 0.001, 0.08);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start();

  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(880, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.07);
  const oGain = envGain(ctx, 0.12, 0.001, 0.07);
  osc.connect(oGain);
  oGain.connect(dest);
  osc.start();
  osc.stop(ctx.currentTime + 0.09);
}

function playRamCrunch(ctx: AudioContext, dest: AudioNode): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, 0.22);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.2);
  const gain = envGain(ctx, 0.42, 0.003, 0.2);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start();

  const osc = ctx.createOscillator();
  osc.type = "square";
  osc.frequency.setValueAtTime(70, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + 0.18);
  const oGain = envGain(ctx, 0.18, 0.004, 0.18);
  osc.connect(oGain);
  oGain.connect(dest);
  osc.start();
  osc.stop(ctx.currentTime + 0.22);
}

function playAgeUpChime(ctx: AudioContext, dest: AudioNode): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, index) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const start = ctx.currentTime + index * 0.09;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + 0.48);
  });
}

function playAlertPing(ctx: AudioContext, dest: AudioNode): void {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(1320, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
  const gain = envGain(ctx, 0.28, 0.002, 0.14);
  osc.connect(gain);
  gain.connect(dest);
  osc.start();
  osc.stop(ctx.currentTime + 0.16);
}

export function playFoley(ctx: AudioContext, dest: AudioNode, id: FoleyId): void {
  switch (id) {
    case "clubThud":
      playClubThud(ctx, dest);
      break;
    case "slingSnap":
      playSlingSnap(ctx, dest);
      break;
    case "ramCrunch":
      playRamCrunch(ctx, dest);
      break;
    case "ageUpChime":
      playAgeUpChime(ctx, dest);
      break;
    case "alertPing":
      playAlertPing(ctx, dest);
      break;
    default: {
      const _exhaustive: never = id;
      return _exhaustive;
    }
  }
}

export function foleyFromEventCode(code: number): FoleyId | undefined {
  if (code === 1) return "clubThud";
  if (code === 2) return "slingSnap";
  if (code === 3) return "ramCrunch";
  if (code === 4) return "ageUpChime";
  if (code === 5) return "alertPing";
  return undefined;
}
