/** Save and finish sounds, synthesised with WebAudio. Only plays when sound is on in reader settings. */
import { settings } from "./settings.svelte";

export type SoundName = "save" | "finish";

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  context ??= new AudioContext();
  if (context.state === "suspended") context.resume().catch(() => {});
  return context;
}

function noise(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Plays `buffer` through a filter, shaped by a gain envelope of [time, level] points. */
function play(ctx: AudioContext, buffer: AudioBuffer, filter: BiquadFilterNode, envelope: [number, number][]) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  const start = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, start);
  for (const [time, level] of envelope) gain.gain.exponentialRampToValueAtTime(Math.max(level, 0.0001), start + time);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
  source.stop(start + buffer.duration);
}

function tick(ctx: AudioContext) {
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 4200;
  filter.Q.value = 1.4;
  play(ctx, noise(ctx, 0.05), filter, [
    [0.004, 0.05],
    [0.045, 0.0001],
  ]);
}

function pageTurn(ctx: AudioContext) {
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.8;
  const start = ctx.currentTime;
  filter.frequency.setValueAtTime(900, start);
  filter.frequency.exponentialRampToValueAtTime(3200, start + 0.16);
  filter.frequency.exponentialRampToValueAtTime(1600, start + 0.3);
  play(ctx, noise(ctx, 0.32), filter, [
    [0.08, 0.035],
    [0.18, 0.02],
    [0.31, 0.0001],
  ]);
}

/** No-op on the server or when sound is off. */
export function playSound(name: SoundName): void {
  if (settings.sound !== "on") return;
  const ctx = audio();
  if (!ctx) return;
  try {
    if (name === "save") tick(ctx);
    else pageTurn(ctx);
  } catch {
    // audio unavailable
  }
}
