// Note banners (Sprint 82): the animated pattern at the top of every note.
// Pure geometry, no DOM. A seed picks one of four patterns AND lays it out;
// each time a note opens it gets a random seed (`seedFromId` gives a stable
// one per note, if that's ever wanted again).

export type BannerKind = "waves" | "dots" | "hex" | "contours";
export const BANNER_KINDS: BannerKind[] = ["waves", "dots", "hex", "contours"];
export const BANNER_LABEL: Record<BannerKind, string> = {
  waves: "Waves",
  dots: "Dot field",
  hex: "Honeycomb",
  contours: "Contours",
};

export const BANNER_W = 896;
export const BANNER_H = 208;

export type Banner =
  | { kind: "waves"; waves: { d: string; width: number; opacity: number; shift: number; secs: number }[] }
  | { kind: "dots"; dots: { x: number; y: number; delay: number }[] }
  | { kind: "hex"; hexes: { points: string; opacity: number; glow: number | null }[] }
  | { kind: "contours"; cx: number; cy: number; rings: { d: string; opacity: number; secs: number; reverse: boolean }[] };

/** A well-mixed 32-bit seed from a note id. */
export function seedFromId(id: number): number {
  let s = (id * 2654435761) >>> 0;
  s = Math.imul(s ^ (s >>> 16), 2246822507) >>> 0;
  return (s ^ (s >>> 13)) >>> 0;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917) >>> 0;
    return s / 4294967296;
  };
}

export function bannerFor(seed: number): Banner {
  const kind = BANNER_KINDS[seed % 4];
  const r = rng(Math.floor(seed / 4) + 1);
  const W = BANNER_W, H = BANNER_H;

  if (kind === "waves") {
    // lines drifting sideways, each at its own speed; a path is one
    // wavelength longer than the banner so the loop is seamless
    const waves = [];
    for (let i = 0; i < 8; i++) {
      const L = 140 + Math.floor(r() * 120);
      const a = 6 + r() * 12;
      const y0 = 20 + i * 24 + (r() - 0.5) * 8;
      const ph = r() * Math.PI * 2;
      let d = "";
      for (let x = 0; x <= W + L; x += 8) {
        const y = y0 + a * Math.sin((2 * Math.PI * x) / L + ph);
        d += `${x === 0 ? "M" : "L"}${x} ${y.toFixed(1)} `;
      }
      waves.push({ d, width: 1.3 + r() * 1.4, opacity: 0.2 + (i / 8) * 0.6, shift: L, secs: 9 + r() * 10 });
    }
    return { kind, waves };
  }

  if (kind === "dots") {
    // a ripple spreading from a seeded point
    const cx = 120 + r() * 650, cy = 30 + r() * 130;
    const dots = [];
    for (let x = 8; x < W; x += 14)
      for (let y = 10; y < H; y += 14) dots.push({ x, y, delay: Math.round(Math.hypot(x - cx, y - cy) * 6) });
    return { kind, dots };
  }

  if (kind === "hex") {
    // a small honeycomb, brighter around a seeded spot, a few cells glowing in turn
    const R = 11, HW = Math.sqrt(3) * R, RH = 1.5 * R;
    const corner: [number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI / 180) * (60 * k - 90);
      corner.push([(R - 1.2) * Math.cos(ang), (R - 1.2) * Math.sin(ang)]);
    }
    const hx = 120 + r() * 650, hy = 30 + r() * 130;
    const hexes = [];
    for (let row = 0; row * RH < H + R; row++) {
      for (let col = 0; col * HW < W + HW; col++) {
        const cx = col * HW + (row % 2 ? HW / 2 : 0), cy = row * RH;
        const near = Math.max(0, 1 - Math.hypot(cx - hx, cy - hy) / 520);
        hexes.push({
          points: corner.map(([dx, dy]) => `${(cx + dx).toFixed(1)},${(cy + dy).toFixed(1)}`).join(" "),
          opacity: 0.05 + near * 0.32 + r() * 0.08,
          glow: r() < 0.12 ? Math.round(r() * 4200) : null,
        });
      }
    }
    return { kind, hexes };
  }

  // contours: irregular rings turning slowly around an off-centre point
  const cx = 560 + r() * 280, cy = 20 + r() * 140;
  const bumps = Array.from({ length: 5 }, () => ({ f: 2 + Math.floor(r() * 4), p: r() * Math.PI * 2, a: 0.04 + r() * 0.06 }));
  const rings = [];
  for (let n = 1; n <= 16; n++) {
    const rad = n * 34;
    let d = "";
    for (let s = 0; s <= 72; s++) {
      const t = (s / 72) * Math.PI * 2;
      let k = 1;
      for (const b of bumps) k += b.a * Math.sin(b.f * t + b.p + n * 0.25);
      const px = cx + rad * k * Math.cos(t), py = cy + rad * 0.62 * k * Math.sin(t);
      d += `${s === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)} `;
    }
    rings.push({ d: d + "Z", opacity: 0.75 - n * 0.038, secs: 90 + n * 12, reverse: n % 2 === 0 });
  }
  return { kind, cx, cy, rings };
}

/** A fresh random seed: a new pattern and layout each time a note opens. */
export function randomSeed(): number {
  return (Math.random() * 2 ** 32) >>> 0;
}
