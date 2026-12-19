import * as THREE from 'three';
import { makeLines, makeRunners, V, C, Cloud, makePoints, makeSegs } from '../gfx.js';
import { rng, gauss } from '../util.js';
import { L, LOG, teacherSeq } from '../pipeline.js';

const SPIN =  `
  float rr = length(p.xz);
  float an = atan(p.z, p.x) + uTime * (0.16 + 0.8 / (rr + 0.4));
  p.xz = vec2(cos(an), sin(an)) * rr;
  p.y += sin(an * 3.0 + uTime * 0.7 + aSeed * 6.28) * 0.018;
`;

export default {
  id: 'teacher',
  name: 'TEACHER',
  title: 'TEACHER · TOP-32',
  sub: 'Teacher-Base reads all 4 882 sequences · log_softmax → topk(32) · fp16 logp + int32 idx to memmap',
  accent: '#ff2d8a',
  accent2: '#ffb3d6',
  bloom: [0.75, 0.42, 0.45],
  mouse: 1.0,
  cmd: "python 06b_teacher_logits.py   # student unloaded: both won't fit a T4",
  hud: {
    kpis: [
      { l: 'SEQUENCE', k: 'fn', fn: (t) => `${teacherSeq(t)}<small>/4882</small>` },
      { l: 'TOK / S', k: 'fn', fn: (t) => String(Math.round(980 + Math.sin(t) * 40)) },
      { l: 'TOP-K', k: 'fixed', v: '32', hot: true },
      { l: 'VRAM', k: 'fn', fn: (t) => `${(9.2 + Math.sin(t * 0.8) * 0.4).toFixed(1)}<small>GB</small>` },
    ],
    panels: [
      { slot: 'L', t: 'spark', title: 'teacher logp', meta: 'top-1' },
      { slot: 'L', t: 'hist', title: 'entropy', meta: 'per token', peak: () => (1.7 + Math.random() * 0.2).toFixed(2) },
      { slot: 'L', t: 'meters', title: 'top-k mass', meta: 'p_t', fmt: 'pct', items: ['top-1', 'top-2', 'top-4', 'top-8', 'top-16', 'top-32'] },
      { slot: 'R', t: 'heat', title: 'top_idx', meta: '12 × 8', cols: 12, rows: 8 },
      { slot: 'R', t: 'gauge', title: 'VRAM · T4', meta: 'fp16' },
      { slot: 'R', t: 'kv', title: 'memmap', meta: 'kd_data/', rows: [['top_logp.npy', 'fp16'], ['top_idx.npy', 'int32'], ['shape', '4882×1024×32'], ['size', '≈ 0.96 GB']] },
      { slot: 'B', t: 'code', title: '06b_teacher_logits.py', meta: 'topk', code: `
teacher = AutoModelForCausalLM.from_pretrained(TEXT, dtype=torch.float16)
with torch.no_grad():
    for s in range(n_seq):
        logits = teacher(input_ids=x, use_cache=False).logits[0].float()
        v, i = torch.log_softmax(logits, -1).topk(TOPK, -1)
        top_v[s] = v.half().cpu().numpy(); top_i[s] = i.int().cpu().numpy()
` },
      { slot: 'B', t: 'log', title: 'teacher pass', meta: 'live', every: 0.9, pool: [LOG.teacher, LOG.teacher, LOG.teacher, LOG.vram] },
      { slot: 'B', t: 'bars', title: 'top-32 probs', meta: 'sorted', n: 32, sorted: true },
      { slot: 'B', t: 'wave', title: 'logit drift', meta: '4 heads' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(37);
    const pink = C('#ff2d8a'), rose = C('#ff7ab8'), white = C('#ffffff'), deep = C('#a0105a');
    const c = new Cloud(84000);
    const RIM = 3.05, HY = 1.15;

    for (let i = 0; i < 20000; i++) {
      const a = r() * Math.PI * 2, y = (r() * 2 - 1) * HY;
      const rr = RIM + gauss(r) * 0.025;
      c.add(Math.cos(a) * rr, y, Math.sin(a) * rr, deep.clone().lerp(rose, r() * 0.7), 0.012 + r() * 0.012, r());
    }

    for (let i = 0; i < 15000; i++) {
      const y = (r() * 2 - 1) * HY, a = r() * Math.PI * 2;
      const rr = 0.2 + 2.75 * Math.pow(Math.abs(y) / HY, 1.7) + gauss(r) * 0.03;
      const k = 1 - Math.abs(y) / HY;
      c.add(Math.cos(a) * rr, y, Math.sin(a) * rr, pink.clone().lerp(white, k * k * 0.5).multiplyScalar(0.75), 0.011 + r() * 0.012 + k * 0.006, r());
    }

    for (let i = 0; i < 12000; i++) {
      const a = r() * Math.PI * 2, rr = 0.45 + Math.pow(r(), 0.6) * 2.65;
      c.add(Math.cos(a) * rr, gauss(r) * 0.025, Math.sin(a) * rr, pink.clone().lerp(white, r() * 0.3), 0.01 + r() * 0.012, r());
    }

    for (let i = 0; i < 6000; i++) {
      const a = r() * Math.PI * 2, y = (r() < 0.5 ? -1 : 1) * HY + gauss(r) * 0.01;
      c.add(Math.cos(a) * RIM, y, Math.sin(a) * RIM, rose.clone().lerp(white, 0.5), 0.018, r());
    }

    for (let i = 0; i < 60; i++) c.add(gauss(r) * 0.06, gauss(r) * 0.06, gauss(r) * 0.06, white.clone().multiplyScalar(1.2), 0.03 + r() * 0.03, r());
    const pts = makePoints(c, { motion: SPIN, twinkle: 0.35, opacity: 0.6 });
    root.add(pts);

    const arcs = new THREE.Group();
    const strands = [];
    for (let i = 0; i < 420; i++) {
      const onRim = r() < 0.6;
      const rr = onRim ? RIM + gauss(r) * 0.04 : 0.5 + r() * 2.5;
      const y = onRim ? (r() * 2 - 1) * HY : gauss(r) * 0.04;
      const a0 = r() * Math.PI * 2, len = 0.25 + r() * (onRim ? 1.4 : 2.4), n = 28;
      const pts2 = [];
      for (let k = 0; k < n; k++) { const a = a0 + (len * k) / (n - 1); pts2.push(V(Math.cos(a) * rr, y, Math.sin(a) * rr)); }
      strands.push({ pts: pts2, color: r() < 0.2 ? white : pink.clone().lerp(rose, r()), alpha: 0.25 + r() * 0.6, seed: r() });
    }
    arcs.add(makeLines(strands, { base: 0.09, pulse: 1.4, speed: 0.6, len: 0.4 }));
    arcs.add(makeRunners(strands, { count: 520, trail: 6, speed: 0.55, size: 0.042, boost: 2.0, rng: r }));
    root.add(arcs);

    const pinch = [];
    for (let i = 0; i < 160; i++) {
      const a = r() * Math.PI * 2, s = r() < 0.5 ? -1 : 1;
      const n = 24, pp = [];
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1), y = s * HY * (1 - t);
        const rr = 0.2 + 2.75 * Math.pow(1 - t, 1.7);
        const an = a + t * 2.2 * s;
        pp.push(V(Math.cos(an) * rr, y, Math.sin(an) * rr));
      }
      pinch.push({ pts: pp, color: pink.clone().lerp(white, r() * 0.5), alpha: 0.2 + r() * 0.4, seed: r() });
    }
    const pinchLines = new THREE.Group();
    pinchLines.add(makeLines(pinch, { base: 0.05, pulse: 1.5, speed: 0.5, len: 0.3 }), makeRunners(pinch, { count: 260, trail: 6, speed: 0.6, size: 0.045, boost: 2.2, rng: r }));
    root.add(pinchLines);

    const rays = [];
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2;
      rays.push(0, 0, 0, Math.cos(a) * 5.5, (r() - 0.5) * 2, Math.sin(a) * 5.5);
    }
    root.add(makeSegs(rays, 0xffffff, 0.16));

    return {
      root,
      update(t) {
        arcs.rotation.y = -t * 0.5;
        pinchLines.rotation.y = -t * 0.9;
      },
      cam(t) {
        const a = 0.35 + t * 0.09;
        return { pos: V(Math.sin(a) * 8.7, 3.5 + Math.sin(t * 0.2) * 0.25, Math.cos(a) * 8.7), target: V(0, -0.1, 0) };
      },
      labels: [
        { at: V(-RIM * 0.72, HY, RIM * 0.6), dx: -40, dy: -50, kind: 'card', title: 'top_logp.npy', rows: [['dtype', 'fp16'], ['shape', '4882×1024×32'], ['seq', (t) => String(teacherSeq(t))]] },
        { at: V(RIM * 0.85, -HY * 0.4, RIM * 0.4), dx: 40, dy: 60, kind: 'card', title: 'top_idx.npy', rows: [['dtype', 'int32'], ['k', '32'], ['p_t', 'softmax, renormed']] },
        { at: V(0, 0, 0), dx: 70, dy: -60, kind: 'pill', title: 'TEACHER · BASE' },
        { at: V(1.4, 0, -1.6), dx: 40, dy: -24, kind: 'tag', title: 'log_softmax → topk', x: '32 / token' },
        { at: V(-2.2, -0.3, -1.0), dx: -40, dy: 30, kind: 'tag', title: 'student unloaded', x: 'one model per T4' },
      ],
    };
  },
};
