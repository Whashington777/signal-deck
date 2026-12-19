import * as THREE from 'three';
import { makeLines, makeRunners, bundle, quad, V, C, Cloud, makePoints } from '../gfx.js';
import { rng, gauss } from '../util.js';
import { L, run, LOG } from '../pipeline.js';

const rot = (speed) =>  `
  { float cs = cos(uTime * ${speed.toFixed(4)}), sn = sin(uTime * ${speed.toFixed(4)}); p.xy = mat2(cs, sn, -sn, cs) * p.xy; }`;
const SWEEP =  `
  { float an = atan(p.y, p.x);
    float sw = fract((an - uTime * 0.9) / 6.2831853);
    float hit = exp(-sw * 9.0) * 1.6 + exp(-(1.0 - sw) * 70.0);
    col *= 1.0 + hit * 2.0; size *= 1.0 + hit * 0.7; }`;

export default {
  id: 'heal',
  name: 'HEAL',
  title: 'HEAL · LoRA r32 + KD',
  sub: 'kd(teacher top-32) + 0.1·ce · 16k tok/step · AdamW β(0.9, 0.95) · clip 1.0 · cosine 2e-4',
  accent: '#3dff7a',
  accent2: '#ff3b3b',
  bloom: [0.7, 0.4, 0.45],
  mouse: 0.9,
  cmd: 'python heal_stage.py   # resumable from Drive',
  hud: {
    kpis: [
      { l: 'STEP', k: 'fn', fn: (t) => `${run(t).step}<small>/${L.steps}</small>` },
      { l: 'KD', k: 'fn', fn: (t) => run(t).kd.toFixed(4), hot: true },
      { l: 'CE', k: 'fn', fn: (t) => run(t).ce.toFixed(4) },
      { l: 'TOK / S', k: 'fn', fn: (t) => String(Math.round(run(t).tps)) },
    ],
    panels: [
      { slot: 'L', t: 'status', title: 'checkpoints', meta: 'Drive', states: ['ok', 'run', 'idle', 'idle'], items: [['adapter_stage · 100', 'opt.pt'], ['adapter_stage · 200', (t) => `${run(t).step}`], ['adapter_stage · 300', '—'], ['final · 305', '—']] },
      { slot: 'L', t: 'big', title: 'learning rate', meta: 'cosine', value: (t) => run(t).lr.toExponential(2), sub: 'warmup 30 → cosine to 0' },
      { slot: 'R', t: 'heat', title: 'grad · lora A/B', meta: 'all-linear', cols: 12, rows: 10 },
      { slot: 'R', t: 'kv', title: 'optimizer', meta: 'AdamW', rows: [['lr', (t) => run(t).lr.toExponential(1)], ['betas', '0.9 · 0.95'], ['wd', '0.0'], ['clip', '1.0'], ['grad norm', (t) => run(t).grad.toFixed(3)]] },
      { slot: 'B', t: 'log', title: 'colab · stdout', meta: 'heal', every: 1.3, pool: [LOG.heal, LOG.heal, LOG.heal, LOG.heal, LOG.save, LOG.vram] },
      { slot: 'B', t: 'code', title: 'kd_loss', meta: 'heal_stage.py', code: `
def kd_loss(logits, x, tv, ti):
    logp_s = torch.log_softmax(logits.float(), -1)
    p_t = torch.softmax(tv.float(), -1)      # top-32
    kd = -(p_t * logp_s.gather(-1, ti)).sum(-1)[:-1].mean()
    ce = -logp_s[:-1].gather(-1, x[1:, None]).mean()
    return kd + ALPHA_CE * ce, kd.detach(), ce.detach()
` },
      { slot: 'B', t: 'spark', title: 'kd · ce', meta: 'per 10 steps' },
      { slot: 'B', t: 'bars', title: 'tokens / step', meta: '16 × 1024', n: 40 },
    ],
  },

  build() {
    const root = new THREE.Group();
    const ring = new THREE.Group();
    root.add(ring);
    const r = rng(149);
    const green = C('#3dff7a'), pale = C('#d8ffe4'), red = C('#ff3b3b'), dark = C('#1d7a3c');
    const R2 = 4.45;

    const band = (rin, speed) => {
      const dots = new Cloud(14000), step = 0.052, rows = 7;
      const nGlyph = Math.floor((2 * Math.PI * rin) / (step * 6));
      for (let g = 0; g < nGlyph; g++) {
        if (r() < 0.12) continue;
        const bright = r() < 0.18, a0 = (g / nGlyph) * Math.PI * 2, dens = 0.35 + r() * 0.45;
        for (let cx = 0; cx < 5; cx++) for (let cy = 0; cy < rows; cy++) {
          if (r() > dens) continue;
          const rr = rin + cy * step, a = a0 + (cx * step) / rr;
          dots.add(Math.cos(a) * rr, Math.sin(a) * rr, gauss(r) * 0.01, (bright ? green : pale).clone().multiplyScalar(bright ? 1.1 : 0.38 + r() * 0.3), 0.034, r());
        }
      }
      return makePoints(dots, { shape: 'square', twinkle: 0.45, scatter: 1.5, motion: rot(speed) + SWEEP });
    };
    ring.add(band(3.55, 0.07), band(3.98, -0.045));

    const ticks = new Cloud(200);
    for (let i = 0; i < 200; i++) { const a = (i / 200) * Math.PI * 2; ticks.add(Math.cos(a) * 3.38, Math.sin(a) * 3.38, 0, pale, 0.05, r()); }
    ring.add(makePoints(ticks, { shape: 'ring', twinkle: 0.4, motion: rot(0.07) + SWEEP }));

    const spikes = [];
    for (let i = 0; i < 760; i++) {
      const a = r() * Math.PI * 2, l = Math.pow(r(), 2) * 1.6 + 0.12;
      spikes.push({ pts: [V(Math.cos(a) * (R2 + 0.05), Math.sin(a) * (R2 + 0.05), 0), V(Math.cos(a) * (R2 + l), Math.sin(a) * (R2 + l), 0)], color: r() < 0.08 ? pale : green, alpha: 0.2 + r() * 0.6, seed: r() });
    }
    ring.add(makeLines(spikes, {
      base: 0.35, pulse: 1.0, speed: 0.6, len: 0.5,
      motion:  `
        if (aT > 0.5) {
          float rr = length(p.xy); vec2 dir = p.xy / rr; float an = atan(p.y, p.x);
          float k = 0.12 + 1.6 * pow(0.5 + 0.5 * sin(an * 9.0 + uTime * 2.6 + aSeed * 2.0), 4.0)
                  + 0.5 * pow(0.5 + 0.5 * sin(an * 23.0 - uTime * 4.3), 6.0);
          p.xy = dir * (4.5 + (rr - 4.5) * k);
        }`,
    }));

    const ARC_MOTION =  `
      { float rr = length(p.xy);
        float an = atan(p.y, p.x) + uTime * (0.55 / (rr + 0.4)) * (fract(aSeed * 7.0) > 0.5 ? 1.0 : -1.0);
        p.xy = vec2(cos(an), sin(an)) * rr; }`;
    const ARC_FRAG =  `
      { float ph = fract(uTime * 0.12 + vSeed * 3.7);
        float head = ph * 1.75, tail = head - 0.8;
        mask = smoothstep(tail, tail + 0.08, vT) * (1.0 - smoothstep(head - 0.08, head, vT)); }`;
    const arcs = [];
    for (let i = 0; i < 300; i++) {
      const rr = 0.7 + Math.pow(r(), 0.6) * 2.6, a0 = r() * Math.PI * 2, len = 0.4 + r() * 2.0, n = 36, z = gauss(r) * 0.12;
      const pts = [];
      for (let k = 0; k < n; k++) { const an = a0 + (len * k) / (n - 1); pts.push(V(Math.cos(an) * rr, Math.sin(an) * rr, z)); }
      arcs.push({ pts, color: r() < 0.15 ? pale : dark.clone().lerp(green, 0.3 + r() * 0.6), alpha: 0.12 + r() * 0.3, seed: r() });
    }
    ring.add(makeLines(arcs, { base: 0.3, pulse: 1.4, speed: 0.4, len: 0.3, motion: ARC_MOTION, frag: ARC_FRAG }));
    ring.add(makeRunners(arcs, { count: 420, trail: 5, speed: 0.22, size: 0.045, boost: 1.8, rng: r, motion: ARC_MOTION }));

    const chords = [];
    for (let i = 0; i < 150; i++) {
      const a1 = r() * Math.PI * 2, a2 = a1 + Math.PI + (r() - 0.5) * 2.0;
      const p0 = V(Math.cos(a1) * 3.35, Math.sin(a1) * 3.35, 0), p2 = V(Math.cos(a2) * 3.35, Math.sin(a2) * 3.35, 0);
      const mid = p0.clone().lerp(p2, 0.5).multiplyScalar(0.2 + r() * 0.4).add(V(0, 0, gauss(r) * 0.4));
      chords.push({ pts: quad(p0, mid, p2, 30), color: r() < 0.2 ? pale : dark.clone().lerp(green, r() * 0.5), alpha: 0.05 + r() * 0.12, seed: r() });
    }
    ring.add(makeLines(chords, { base: 0.2, pulse: 1.5, speed: 0.5, len: 0.3, motion: rot(-0.05), frag: ARC_FRAG }));

    const sweeps = [];
    const sweep = (p0, c, p3, color, count, spin) => {
      const g = new THREE.Group();
      const s = bundle(r, p0, c, c, p3, { count, spread: 0.055, n: 30, color, alpha: 0.9 });
      g.add(makeLines(s, { base: 0.3, pulse: 1.8, speed: 0.7, len: 0.4, wave: 0.05, waveAxis: V(0, 0, 1) }));
      g.add(makeRunners(s, { count: count * 2, trail: 6, speed: 0.5, size: 0.06, boost: 2.2, rng: r, wave: 0.05, waveAxis: V(0, 0, 1) }));
      ring.add(g);
      sweeps.push({ g, spin });
    };
    for (let i = 0; i < 5; i++) {
      const a = -0.8 + i * 0.36 + r() * 0.1, rr = 2.2 + r() * 0.8;
      sweep(V(Math.cos(a) * rr, Math.sin(a) * rr, 0.2), V(Math.cos(a + 0.25) * (rr + 0.45), Math.sin(a + 0.25) * (rr + 0.45), 0.3),
        V(Math.cos(a + 0.5) * (rr - 0.35), Math.sin(a + 0.5) * (rr - 0.35), 0.2), i === 2 ? pale : green, 16, [0.32, -0.21, 0.47, -0.38, 0.26][i]);
    }
    sweep(V(Math.cos(1.15) * 3.2, Math.sin(1.15) * 3.2, 0.3), V(Math.cos(0.4) * 1.3, Math.sin(0.4) * 1.3, 0.5),
      V(Math.cos(-0.35) * 1.7, Math.sin(-0.35) * 1.7, 0.3), red, 20, -0.16);

    const anchor = V(Math.cos(1.15) * 3.2, Math.sin(1.15) * 3.2, 0.3);
    return {
      root,
      update(t) {
        for (const s of sweeps) s.g.rotation.z = t * s.spin;
      },
      cam(t) {
        const a = 0.62 + Math.sin(t * 0.1) * 0.32;
        const tg = V(1.6 + Math.sin(t * 0.13) * 0.3, Math.sin(t * 0.17) * 0.25, 0);
        return { pos: V(tg.x + Math.sin(a) * 6.9, 0.4 + Math.sin(t * 0.2) * 0.5, Math.cos(a) * 6.9), target: tg, roll: -0.1 + Math.sin(t * 0.15) * 0.05 };
      },
      labels: [
        { at: anchor, dx: -50, dy: -30, kind: 'pill', title: 'kd ↓', obj: sweeps[5].g },
        { at: V(2.6, -1.0, 0.25), dx: -60, dy: 50, kind: 'card', title: 'adapter_stage', rows: [['step', (t) => `${run(t).step}/${L.steps}`], ['kd', (t) => run(t).kd.toFixed(4)], ['ce', (t) => run(t).ce.toFixed(4)]], obj: sweeps[1].g },
        { at: V(1.0, 0.4, 0.3), dx: -50, dy: -24, kind: 'tag', title: 'teacher → student', x: 'top-32 · fp16' },
      ],
    };
  },
};
