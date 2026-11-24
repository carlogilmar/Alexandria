// Voice-note waveform peaks (Sprint 77) for the voice orb. Decodes the audio
// file once (Web Audio `decodeAudioData`), buckets it into `n` peaks
// normalised to 0.12–1, and caches the result per file + bucket count. Nothing
// is stored: peaks are recomputed on first display each session.

const cache = new Map<string, number[]>();
const pending = new Map<string, Promise<number[]>>();

/** Deterministic stand-in shown while decoding (or if decoding fails). */
export function fallbackPeaks(seed: number, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const v =
      Math.abs(Math.sin((i + seed) * 0.7) * Math.cos((i + seed * 3) * 0.31)) * 0.7 +
      (((i + 1) * (seed + 29)) % 7) / 25 +
      0.15;
    out.push(Math.min(1, v));
  }
  return out;
}

export function loadPeaks(src: string, n: number): Promise<number[]> {
  const key = `${src}#${n}`;
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(key);
  if (inflight) return inflight;
  const p = (async () => {
    const ab = await (await fetch(src)).arrayBuffer();
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    try {
      const buf = await ctx.decodeAudioData(ab);
      const data = buf.getChannelData(0);
      const step = Math.max(1, Math.floor(data.length / n));
      const raw: number[] = [];
      for (let i = 0; i < n; i++) {
        let peak = 0;
        const end = Math.min(data.length, (i + 1) * step);
        for (let j = i * step; j < end; j++) {
          const a = Math.abs(data[j]);
          if (a > peak) peak = a;
        }
        raw.push(peak);
      }
      const max = Math.max(...raw, 1e-6);
      // sqrt lifts quiet speech so the ring never looks empty.
      const peaks = raw.map((v) => 0.12 + 0.88 * Math.sqrt(v / max));
      cache.set(key, peaks);
      return peaks;
    } finally {
      void ctx.close();
    }
  })();
  pending.set(key, p);
  p.finally(() => pending.delete(key)).catch(() => {});
  return p;
}
