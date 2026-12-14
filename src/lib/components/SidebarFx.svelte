<script lang="ts">
  // Canvas particle backdrops for the animated sidebar tints (Sprint 65). One
  // <canvas> at the same z-index:-1 backdrop slot the aurora blobs use; a
  // hand-rolled requestAnimationFrame loop draws one effect. No chart library
  // (matches the Mirror / aurora approach), offline/CSP-clean.
  //
  //   fireworks     — periodic starbursts (core flash + radiating sparks)
  //   meteor        — a slow starfield crossed by shooting-star streaks
  //   bauhaus       — flat red / blue / mustard shapes on cream (LIGHT surface)
  //   bauhaus-night — the same shapes on a dark base (also Focus's Bauhaus stage)
  //   ripple        — a dot field pulsing outward in orange / sky / rose rings
  //
  // Reduced-motion → one calm static frame, no animation. Re-inits when `fx`
  // changes; tears down its rAF + ResizeObserver on destroy.

  // `stage` = drawn full-screen behind Focus mode's light text (Bauhaus then
  // switches to a dark base and scales its shapes up).
  let { fx, stage = false }: { fx: "fireworks" | "meteor" | "bauhaus" | "bauhaus-night" | "ripple"; stage?: boolean } = $props();

  let canvas: HTMLCanvasElement;

  const reduce =
    typeof matchMedia !== "undefined" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    const mode = fx; // dependency — re-run when the effect changes
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0;
    let H = 0;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width;
      H = r.height;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    let raf = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = <T,>(arr: T[]): T => arr[(Math.random() * arr.length) | 0];

    // ------------------------------------------------------------------ //
    if (mode === "fireworks") {
      const HUES = [45, 20, 330, 265, 190, 140];
      type Spark = {
        x: number; y: number; px: number; py: number;
        vx: number; vy: number; life: number; decay: number; hue: number;
      };
      type Flash = { x: number; y: number; r: number; life: number; hue: number };
      const parts: Spark[] = [];
      const flashes: Flash[] = [];
      let last = 0;
      let next = 600;
      const burst = (x: number, y: number) => {
        const hue = pick(HUES);
        const n = 26 + ((Math.random() * 18) | 0);
        const spd = rand(1.6, 3.0);
        flashes.push({ x, y, r: 2, life: 1, hue });
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.2832 + Math.random() * 0.2;
          const v = spd * rand(0.5, 1.3);
          parts.push({
            x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
            life: 1, decay: rand(0.008, 0.018), hue: hue + rand(-15, 15),
          });
        }
        if (parts.length > 1400) parts.splice(0, parts.length - 1400);
      };
      const frame = (t: number) => {
        if (!last) last = t;
        // Fade the previous frame instead of clearing → motion streaks.
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "rgba(8,10,26,0.28)";
        ctx.fillRect(0, 0, W, H);
        if (t - last > next) {
          last = t;
          next = rand(500, 1400);
          burst(rand(0.15, 0.85) * W, rand(0.12, 0.62) * H);
        }
        ctx.globalCompositeOperation = "lighter";
        for (let i = flashes.length - 1; i >= 0; i--) {
          const f = flashes[i];
          f.life -= 0.06;
          f.r += 2.4;
          if (f.life <= 0) { flashes.splice(i, 1); continue; }
          const rg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 3);
          rg.addColorStop(0, `hsla(${f.hue} 100% 85% / ${f.life})`);
          rg.addColorStop(1, `hsla(${f.hue} 100% 60% / 0)`);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 3, 0, 6.2832);
          ctx.fill();
        }
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.px = p.x; p.py = p.y;
          p.vy += 0.015;
          p.vx *= 0.985; p.vy *= 0.985;
          p.x += p.vx; p.y += p.vy;
          p.life -= p.decay;
          if (p.life <= 0) { parts.splice(i, 1); continue; }
          ctx.strokeStyle = `hsla(${p.hue} 95% 68% / ${p.life})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p.px, p.py);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        if (!reduce) raf = requestAnimationFrame(frame);
      };
      ctx.fillStyle = "#080a1a";
      ctx.fillRect(0, 0, W, H);
      if (reduce) {
        // A single static bloom — advance one burst a few steps, then draw.
        burst(W * 0.5, H * 0.4);
        ctx.globalCompositeOperation = "lighter";
        for (const p of parts) {
          ctx.strokeStyle = `hsla(${p.hue} 95% 68% / .85)`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 9, p.y + p.vy * 9);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = "source-over";
      } else {
        raf = requestAnimationFrame(frame);
      }
    }

    // ------------------------------------------------------------------ //
    else if (mode === "bauhaus" || mode === "bauhaus-night") {
      // Bauhaus (Sprint 84) — a LIGHT surface: flat red, blue and mustard
      // shapes that float, turn and breathe on cream. Each motion is a slow
      // back-and-forth (ease-in-out, like CSS `alternate`).
      const RED = "#e63946", BLUE = "#1d4ed8", MUSTARD = "#e9a426", INK = "#1f2328";
      const swing = (t: number, secs: number, delay = 0) =>
        (1 - Math.cos((2 * Math.PI * (t / 1000 + delay)) / (2 * secs))) / 2;
      const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
      // "Bauhaus night" and the Focus stage use a dark base with the bar
      // flipped to cream; on the stage the shapes also scale to the screen.
      const night = stage || mode === "bauhaus-night";
      const BG = night ? "#15171c" : "#f3eee4";
      const BAR = night ? "#f3eee4" : INK;
      const frame = (t: number) => {
        const k = stage ? Math.min(3, Math.max(1, Math.min(W / 240, H / 420))) : 1;
        ctx.globalAlpha = 1;
        ctx.fillStyle = BG;
        ctx.fillRect(0, 0, W, H);
        // big red circle, top right, drifting
        let p = swing(t, 9);
        ctx.fillStyle = RED;
        ctx.beginPath();
        ctx.arc(W - 35 * k + lerp(-18, 14, p) * k, 39 * k + lerp(6, 34, p) * k, 85 * k, 0, 6.2832);
        ctx.fill();
        // bar across the middle, sliding at an angle
        p = swing(t, 11);
        ctx.save();
        ctx.translate(W / 2 + lerp(-30, 30, p) * k, H * 0.46);
        ctx.rotate(-Math.PI / 6);
        ctx.fillStyle = BAR;
        const len = stage ? Math.max(320 * k, Math.hypot(W, H) * 0.35) : 320;
        ctx.fillRect(-len / 2, -5 * k, len, 10 * k);
        ctx.restore();
        // blue half-circle, left, turning on its flat edge
        ctx.save();
        ctx.translate(31 * k, H * 0.3 + 65 * k);
        ctx.rotate(((t / 1000) / 26) * 6.2832);
        ctx.fillStyle = BLUE;
        ctx.beginPath();
        ctx.arc(0, 0, 65 * k, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        // mustard square, right, rising and tipping
        p = swing(t, 7);
        ctx.save();
        ctx.translate(W - 50 * k, H * 0.78 - 32 * k - lerp(0, 40, p) * k);
        ctx.rotate(lerp(0, Math.PI / 2, p));
        ctx.fillStyle = MUSTARD;
        ctx.fillRect(-32 * k, -32 * k, 64 * k, 64 * k);
        ctx.restore();
        // blue ring, bottom left, breathing
        p = swing(t, 5);
        ctx.strokeStyle = BLUE;
        ctx.lineWidth = 10 * k;
        ctx.beginPath();
        ctx.arc(67 * k, H * 0.94 - 43 * k, 38 * k * lerp(0.85, 1.15, p), 0, 6.2832);
        ctx.stroke();
        // red triangle, bottom, drifting
        p = swing(t, 9, 4);
        const tx = W * 0.6 + lerp(-18, 14, p) * k, ty = H + (lerp(6, 34, p) - 64) * k;
        ctx.fillStyle = RED;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + 30 * k, ty + 60 * k);
        ctx.lineTo(tx - 30 * k, ty + 60 * k);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        if (!reduce) raf = requestAnimationFrame(frame);
      };
      if (reduce) frame(0);
      else raf = requestAnimationFrame(frame);
    }

    // ------------------------------------------------------------------ //
    else if (mode === "ripple") {
      // Ripple (Sprint 84, the "Ember" colours) — a dot field pulsing outward
      // in orange / sky / rose rings from a point low in the rail. The dots
      // fade out toward the top so the menu text stays readable.
      const COLS = ["#f97316", "#0ea5e9", "#f43f5e"];
      const GAP = 15;
      type Dot = { x: number; y: number; c: string; delay: number; fade: number };
      let dots: Dot[] = [];
      let builtFor = "";
      const build = () => {
        dots = [];
        const cx = W * 0.62, cy = H * 0.75;
        for (let x = 9; x < W; x += GAP) {
          for (let y = 9; y < H; y += GAP) {
            const dist = Math.hypot(x - cx, y - cy);
            const v = y / H;
            const fade = v < 0.35 ? 0.18 + (v / 0.35) * 0.12 : v < 0.75 ? 0.3 + ((v - 0.35) / 0.4) * 0.7 : 1;
            dots.push({ x, y, c: COLS[Math.floor(dist / 55) % 3], delay: dist * 6, fade });
          }
        }
        builtFor = `${W}x${H}`;
      };
      const frame = (t: number) => {
        if (builtFor !== `${W}x${H}`) build();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#111418";
        ctx.fillRect(0, 0, W, H);
        for (const d of dots) {
          const ph = (((t - d.delay) % 3400) + 3400) % 3400 / 3400;
          const k = (1 - Math.cos(ph * 6.2832)) / 2; // 0 → 1 → 0
          ctx.globalAlpha = (0.15 + 0.55 * k) * d.fade;
          ctx.fillStyle = d.c;
          ctx.beginPath();
          ctx.arc(d.x, d.y, 2.3 * (0.55 + 0.8 * k), 0, 6.2832);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (!reduce) raf = requestAnimationFrame(frame);
      };
      if (reduce) frame(1700);
      else raf = requestAnimationFrame(frame);
    }

    // ------------------------------------------------------------------ //
    else {
      // meteor — a slow starfield + occasional shooting-star streaks.
      type Star = { x: number; y: number; r: number; ph: number; sp: number; tw: boolean };
      type Shot = { x: number; y: number; vx: number; vy: number; len: number; hue: number };
      const stars: Star[] = [];
      const N = Math.round((W * H) / 1400);
      for (let i = 0; i < N; i++) {
        stars.push({
          x: Math.random() * W, y: Math.random() * H, r: rand(0.3, 1.5),
          ph: Math.random() * 6.28, sp: rand(0.6, 1.8), tw: Math.random() < 0.6,
        });
      }
      const shots: Shot[] = [];
      let last = 0;
      let next = 900;
      const spawnShot = () => {
        const spd = rand(6, 10);
        const vx = -rand(0.6, 2.2); // drift left
        const vy = spd; // fall down
        shots.push({
          x: rand(0.15, 1.1) * W, y: rand(-40, -10),
          vx, vy, len: rand(55, 105), hue: rand(200, 245),
        });
      };
      const drawShot = (sh: Shot) => {
        const m = Math.hypot(sh.vx, sh.vy) || 1;
        const tx = sh.x - (sh.vx / m) * sh.len;
        const ty = sh.y - (sh.vy / m) * sh.len;
        const grad = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
        grad.addColorStop(0, `hsla(${sh.hue} 90% 86% / 0.95)`);
        grad.addColorStop(1, `hsla(${sh.hue} 90% 86% / 0)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sh.x, sh.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = `hsl(${sh.hue} 90% 92%)`;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, 1.7, 0, 6.2832);
        ctx.fill();
      };
      const frame = (t: number) => {
        ctx.globalCompositeOperation = "source-over";
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#0a1226");
        g.addColorStop(1, "#070a16");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = "lighter";
        for (const s of stars) {
          if (!reduce) {
            s.x -= 0.05;
            s.y += 0.06;
            if (s.y > H + 2) s.y = -2;
            if (s.x < -2) s.x = W + 2;
          }
          const tw = s.tw ? 0.35 + 0.65 * ((Math.sin(t * 0.002 * s.sp + s.ph) + 1) / 2) : 0.8;
          ctx.globalAlpha = tw * 0.9;
          ctx.fillStyle = "hsl(210 45% 92%)";
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, 6.2832);
          ctx.fill();
        }
        if (!last) last = t;
        if (!reduce && t - last > next) {
          last = t;
          next = rand(700, 2300);
          spawnShot();
        }
        for (let i = shots.length - 1; i >= 0; i--) {
          const sh = shots[i];
          if (!reduce) {
            sh.x += sh.vx;
            sh.y += sh.vy;
          }
          if (sh.y - sh.len > H) { shots.splice(i, 1); continue; }
          drawShot(sh);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        if (!reduce) raf = requestAnimationFrame(frame);
      };
      if (reduce) {
        // Pre-place one streak mid-rail so the static frame still reads "meteor".
        spawnShot();
        shots[0].x = W * 0.62;
        shots[0].y = H * 0.36;
        frame(0);
      } else {
        raf = requestAnimationFrame(frame);
      }
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  });
</script>

<canvas bind:this={canvas} class="sidebar-fx" aria-hidden="true"></canvas>

<style>
  .sidebar-fx {
    position: absolute;
    inset: 0;
    z-index: -1;
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
