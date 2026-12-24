/** Звонок на раздаче: два удара, без звукового файла. Браузер разрешает звук только после касания. */
let ctx: AudioContext | null = null;
export async function unlock(): Promise<boolean> {
  try { ctx ??= new AudioContext(); if (ctx.state !== 'running') await ctx.resume(); return ctx.state === 'running'; } catch { return false; }
}
export function ring() {
  if (ctx?.state !== 'running') return false;
  const c = ctx;
  [0, 0.28].forEach(d => [[1318, 0.32], [2637, 0.12], [3951, 0.05]].forEach(([f, v]) => {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + d;
    o.frequency.value = f!; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v!, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.95);
  }));
  return true;
}
