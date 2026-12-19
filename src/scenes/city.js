import * as THREE from 'three';
import { V, C, Cloud, makePoints, makeSegs } from '../gfx.js';
import { rng, gauss, fbm } from '../util.js';
import { LOG, mod } from '../pipeline.js';

export default {
  id: 'weights',
  name: 'WEIGHTS',
  title: 'SAFETENSORS / CITY',
  sub: 'every tower a tensor · shards split at 2 GB · layers renumbered after the cut · index rebuilt',
  accent: '#bfe3ff',
  accent2: '#5aa9ff',
  bloom: [0.5, 0.3, 0.6],
  mouse: 0.9,
  cmd: 'write_index(OUT)   # weight_map: tensor → shard',
  hud: {
    kpis: [
      { l: 'PARAMS', k: 'fixed', v: '3.5<small>B</small>' },
      { l: 'DTYPE', k: 'fixed', v: 'fp16' },
      { l: 'SHARD', k: 'fn', fn: (t) => `${String(Math.floor(t * 0.7) % 4).padStart(5, '0')}`, hot: true },
      { l: 'LAYERS CUT', k: 'fixed', v: '6' },
    ],
    panels: [
      { slot: 'L', t: 'scatter', title: 'tensor norms', meta: 'per layer' },
      { slot: 'L', t: 'code', title: 'write_index', meta: '00_resume.py', cps: 45, code: `
def write_index(d):
    wm = {}
    for fn in sorted(os.listdir(d)):
        if fn.endswith('.safetensors'):
            with safe_open(f'{d}/{fn}', 'pt') as f:
                for k in f.keys():
                    wm[k] = fn
` },
      { slot: 'R', t: 'heat', title: 'weight field', meta: '16 × 9', cols: 16, rows: 9, mono: true },
      { slot: 'R', t: 'spark', title: 'shard size', meta: '≤ 2 GB' },
      { slot: 'B', t: 'log', title: 'save', meta: 'safetensors', pool: [(t) => `save|model-${String(mod(Math.floor(t * 0.7), 4)).padStart(5, '0')}.safetensors · ${(1.6 + mod(t, 1) * 0.4).toFixed(2)} GB`, (t) => `remap|layers.${mod(Math.floor(t * 3), 30) + 6} → layers.${mod(Math.floor(t * 3), 30)}`, LOG.resume] },
      { slot: 'B', t: 'bars', title: 'tensors / shard', meta: 'count', n: 50 },
      { slot: 'B', t: 'dots', title: 'layer map', meta: 'kept / cut' },
      { slot: 'B', t: 'hist', title: 'param count', meta: 'per tensor', peak: () => '13.1M' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(131);
    const N = 22, LOT = 0.42, GAP = 0.06;
    const cool = C('#cfe6ff'), warm = C('#ffffff'), dim = C('#5b6f88');
    const BUDGET = 150000;
    const c = new Cloud(BUDGET + 14000);
    const tall = [];
    const off = (N * (LOT + GAP)) / 2;

    for (let k = 0; k < 9000; k++) c.add((r() * 2 - 1) * off * 1.4, 0, (r() * 2 - 1) * off * 1.4, dim.clone().multiplyScalar(0.1 + r() * 0.25), 0.009, r());

    const bld = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      if (i % 4 === 3 || j % 5 === 4 || r() < 0.08) continue;
      const x0 = i * (LOT + GAP) - off, z0 = j * (LOT + GAP) - off;
      const d = Math.hypot(x0, z0);
      const h = 0.12 + Math.pow(fbm(i * 0.31, j * 0.31, 2.2, 3), 2.0) * 8.5 * Math.exp(-(d * d) / 20) + r() * 0.2;
      const w = LOT * (0.72 + r() * 0.25), dd = LOT * (0.72 + r() * 0.25);
      bld.push({ x0, z0, w, dd, h });
      if (h > 2.2) tall.push(V(x0 + w / 2, h, z0 + dd / 2));
    }

    const area = bld.reduce((s, b) => s + 2 * (b.w + b.dd) * b.h, 0);
    const dens = Math.min(240, (BUDGET - bld.length * 24) / area);

    for (const { x0, z0, w, dd, h } of bld) {
      const floors = Math.max(2, Math.round(h / 0.075)), colsX = Math.max(2, Math.round(w / 0.065));
      const faces = [[0, 0, w, 0], [w, 0, 0, dd], [0, dd, w, 0], [0, 0, 0, dd]];
      for (const [fx, fz, ex, ez] of faces) {
        const len = Math.hypot(ex, ez);
        const count = Math.floor(len * h * dens);
        for (let k = 0; k < count; k++) {
          const u = (Math.floor(r() * colsX) + 0.5 + gauss(r) * 0.05) / colsX;
          const v = (Math.floor(r() * floors) + 0.5 + gauss(r) * 0.04) / floors;
          const lit = r() < 0.18;
          const col = (lit ? warm : cool).clone().multiplyScalar(lit ? 1.0 : 0.3 + r() * 0.3);
          c.add(x0 + fx + ex * u, v * h, z0 + fz + ez * u, col, lit ? 0.016 : 0.011, r());
        }
      }

      for (let k = 0; k < 24; k++) {
        const e = r() * 4 | 0, q = r();
        const px = e === 0 ? q * w : e === 1 ? w : e === 2 ? q * w : 0;
        const pz = e === 0 ? 0 : e === 1 ? q * dd : e === 2 ? dd : q * dd;
        c.add(x0 + px, h, z0 + pz, cool.clone().multiplyScalar(0.7), 0.011, r());
      }
    }

    const uScan = { value: 0 };
    root.add(makePoints(c, {
      twinkle: 0.5,
      opacity: 1,
      fogNear: 11, fogFar: 26,
      uniforms: { uScan },
      head: 'uniform float uScan;',
      motion:  `
        p.y *= smoothstep(0.0, 1.0, uIntro * 1.6 - fract(aSeed * 13.7) * 0.6);
        float sd = p.x - uScan;
        float g = exp(-sd * sd * 10.0);
        col = mix(col, vec3(0.55, 0.9, 1.0) * 1.4, g * 0.8);
        size *= 1.0 + g * 1.4;
        alpha *= 0.85 + g;
      `,
    }));

    tall.sort((a, b) => b.y - a.y);
    const marks = tall.slice(0, 3);
    const fr = [];
    for (const p of marks) {
      const w = 0.24, x = p.x, z = p.z, h = p.y;
      const pts = [[-w, -w], [w, -w], [w, w], [-w, w]];
      for (let k = 0; k < 4; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % 4];
        fr.push(x + ax, 0, z + az, x + ax, h + 0.05, z + az);
        fr.push(x + ax, h + 0.05, z + az, x + bx, h + 0.05, z + bz);
      }
    }
    root.add(makeSegs(fr, 0xbfe3ff, 0.32));

    const gr = [];
    for (let k = -10; k <= 10; k++) {
      gr.push(k * 0.6, 0, -6, k * 0.6, 0, 6);
      gr.push(-6, 0, k * 0.6, 6, 0, k * 0.6);
    }
    root.add(makeSegs(gr, 0x5aa9ff, 0.05));

    const names = ['embed_tokens · tied', 'layers.N.linear_attn', 'mlp.down_proj'];
    return {
      root,
      update(t) {
        uScan.value = ((t * 2.4) % 14) - 7;
      },
      cam(t) {
        const a = 0.7 + t * 0.1;
        return { pos: V(Math.sin(a) * 12.4, 6.2, Math.cos(a) * 12.4), target: V(0, 1.2, 0) };
      },
      labels: [
        ...marks.map((p, i) => ({ at: V(p.x, p.y + 0.05, p.z), dx: i === 1 ? -50 : 50, dy: -36, kind: 'tag', title: names[i], x: `${(p.y * 3.1).toFixed(1)}M params` })),
        { at: V(-3.5, 0, 3.5), dx: -40, dy: 40, kind: 'card', title: 'model.safetensors.index.json', rows: [['weight_map', 'tensor → shard'], ['shards', '00000…00003']] },
      ],
    };
  },
};
