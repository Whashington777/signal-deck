import * as THREE from 'three';
import { makeLines, makeRunners, bundle, cubic, V, C, Cloud, makePoints, makeSegs } from '../gfx.js';
import { rng, gauss } from '../util.js';
import { LOG, layerScore, mod } from '../pipeline.js';

const SWAY = { wave: 0.07, waveAxis: V(1, 0, 0.6) };
const RIPPLE =  `
  { float rr = length(p.xz);
    float w = max(0.0, sin(rr * 5.0 - uTime * 3.2));
    col *= 1.0 + w * w * 1.4; size *= 1.0 + w * 0.5; p.y += w * w * 0.05; }`;

export default {
  id: 'prune',
  name: 'PRUNE',
  title: 'PRUNE · CUT 6',
  sub: 'skip one layer at a time · score 0.6·Δrust + 0.4·Δru · cut the 6 weakest linear_attention',
  accent: '#ff2a55',
  accent2: '#ffffff',
  bloom: [0.8, 0.42, 0.35],
  mouse: 0.9,
  cmd: 'python 04_layer_importance.py && python 05_prune.py',
  hud: {
    kpis: [
      { l: 'LAYERS CUT', k: 'fixed', v: '6' },
      { l: 'STUDENT', k: 'fixed', v: '3.5<small>B</small>' },
      { l: 'Δ RUST', k: 'fn', fn: (t) => '+' + layerScore(mod(Math.floor(t * 3.1), 32)).dr.toFixed(4), hot: true },
      { l: 'Δ RU', k: 'fn', fn: (t) => '+' + layerScore(mod(Math.floor(t * 3.1), 32)).du.toFixed(4) },
    ],
    panels: [
      { slot: 'L', t: 'kv', title: 'cut rule', meta: '04', rows: [['pool', 'linear_attention'], ['take', '6 smallest'], ['score', '0.6Δrust+0.4Δru'], ['calib', '512 tok × 24 × 2'], ['sources', 'stack/rust · wiki/ru']], hl: ['take'] },
      { slot: 'L', t: 'heat', title: 'skip-one Δloss', meta: 'layer × src', cols: 16, rows: 4 },
      { slot: 'R', t: 'bars', title: 'Δloss sorted', meta: 'weakest →', n: 32, sorted: true },
      { slot: 'R', t: 'status', title: 'candidates', meta: 'linear_attn', states: ['bad', 'bad', 'bad', 'bad', 'bad', 'bad'], bad: 'cut', items: [['cand 1', '+.0041'], ['cand 2', '+.0048'], ['cand 3', '+.0052'], ['cand 4', '+.0057'], ['cand 5', '+.0063'], ['cand 6', '+.0066']] },
      { slot: 'B', t: 'log', title: '04_layer_importance', meta: 'skip hook', every: 0.35, pool: [LOG.layer] },
      { slot: 'B', t: 'code', title: '05_prune.py', meta: 'remap', code: `
keep = [i for i in range(len(types)) if i not in CUT]
remap = {old: new for new, old in enumerate(keep)}
k2 = f'model.layers.{remap[old]}.' + k[m.end():]
pcfg['num_hidden_layers'] = len(keep)
pcfg['_name_or_path'] = 'signal-deck/core-1.0'
` },
      { slot: 'B', t: 'hist', title: 'Δrust', meta: 'per layer', peak: () => '+.03' },
      { slot: 'B', t: 'big', title: 'pruned', meta: 'before heal', value: '−6 layers', sub: 'BASE teacher → STUDENT student' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const tree = new THREE.Group();
    root.add(tree);
    const r = rng(101);
    const red = C('#ff2a55'), pink = C('#ff8aa6'), white = C('#ffffff');

    const R0 = V(0, 3.2, 0);
    const L1 = [V(-2.5, 1.85, 0), V(0, 2.0, 0.25), V(2.5, 1.85, 0)];
    const L2 = [];
    L1.forEach((p) => [-0.85, 0, 0.85].forEach((dx) => L2.push(V(p.x + dx, 0.95, p.z + gauss(r) * 0.2))));

    const leaves = [];
    for (let j = 1; j <= 10; j++) {
      const R = j * 0.4, n = 6 + j * 5, a0 = r() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        leaves.push(V(Math.cos(a) * R, -0.35 - 0.1 * R * R, Math.sin(a) * R * 0.85));
      }
    }
    leaves.push(V(0, -0.3, 0));

    const strands = [];
    for (const p of L1) strands.push(...bundle(r, R0, R0.clone().add(V(p.x * 0.2, -0.7, 0)), p.clone().add(V(0, 0.6, 0)), p, { count: 10, spread: 0.05, n: 22, color: red, alpha: 1 }));
    L2.forEach((q, i) => {
      const p = L1[Math.floor(i / 3)];
      strands.push(...bundle(r, p, p.clone().add(V(0, -0.35, 0)), q.clone().add(V(0, 0.35, 0)), q, { count: 5, spread: 0.03, n: 16, color: red, alpha: 0.9 }));
    });
    const owner = leaves.map((l) => {
      let best = 0, bd = 1e9;
      L2.forEach((q, i) => { const d = Math.abs(q.x * 1.25 - l.x) + Math.abs(l.z) * 0.15 + r() * 0.6; if (d < bd) { bd = d; best = i; } });
      return best;
    });
    const fans = [];
    leaves.forEach((l, i) => {
      if (r() < 0.55) {
        const q = L2[owner[i]];
        fans.push({ pts: [q, q.clone().lerp(l, 0.5).add(V(0, 0.05, 0)), l], color: red.clone().lerp(pink, r() * 0.4), alpha: 0.25 + r() * 0.4, seed: r() });
      }
    });
    tree.add(makeLines([...strands, ...fans], { base: 0.2, pulse: 1.6, speed: 0.55, len: 0.3, ...SWAY }));
    tree.add(makeRunners(strands, { count: 260, trail: 6, speed: 0.55, size: 0.05, boost: 2.0, rng: r, ...SWAY }));
    tree.add(makeRunners(fans, { count: 420, trail: 5, speed: 0.75, size: 0.04, color: C('#ffd0da'), boost: 1.6, rng: r, ...SWAY }));

    const lat = [];
    for (let i = 0; i < leaves.length; i++) for (let k = 1; k <= 2; k++) {
      const j = i + k;
      if (j < leaves.length && leaves[i].distanceTo(leaves[j]) < 0.55) lat.push(leaves[i].x, leaves[i].y, leaves[i].z, leaves[j].x, leaves[j].y, leaves[j].z);
    }
    tree.add(makeSegs(lat, 0xff6a85, 0.12));

    const nc = new Cloud(leaves.length);
    leaves.forEach((l) => { const hot = r() < 0.1; nc.add(l.x, l.y, l.z, hot ? red.clone().multiplyScalar(1.5) : white.clone().multiplyScalar(0.8), hot ? 0.07 : 0.05, r()); });
    tree.add(makePoints(nc, { shape: 'ring', twinkle: 0.3, scatter: 3, motion: RIPPLE }));

    const cutIdx = [17, 48, 83, 121, 166, 214].map((i) => i % leaves.length);
    const cc = new Cloud(6);
    cutIdx.forEach((i) => cc.add(leaves[i].x, leaves[i].y + 0.02, leaves[i].z, red.clone().multiplyScalar(2.2), 0.2, i / 300));
    tree.add(makePoints(cc, { shape: 'ring', twinkle: 0.95, scatter: 0 }));

    const big = new Cloud(16);
    [R0, ...L1, ...L2].forEach((p, i) => big.add(p.x, p.y, p.z, (i ? red : white).clone().multiplyScalar(1.8), i ? 0.12 : 0.2, r()));
    tree.add(makePoints(big, { shape: 'glow', twinkle: 0.5, scatter: 0 }));

    const box = [];
    for (const p of L1) {
      const w = 0.32, h = 0.2;
      box.push(p.x - w, p.y - h, p.z, p.x + w, p.y - h, p.z, p.x + w, p.y - h, p.z, p.x + w, p.y + h, p.z, p.x + w, p.y + h, p.z, p.x - w, p.y + h, p.z, p.x - w, p.y + h, p.z, p.x - w, p.y - h, p.z);
    }
    tree.add(makeSegs(box, 0xff2a55, 0.7));

    let hl = null, next = 0;
    const route = () => {
      if (hl) { tree.remove(hl); hl.children.forEach((c) => { c.geometry.dispose(); c.material.dispose(); }); }
      const li = Math.floor(r() * leaves.length), q = L2[owner[li]], p = L1[(L2.indexOf(q) / 3) | 0];
      const s = [
        { pts: cubic(R0, R0.clone().add(V(p.x * 0.2, -0.7, 0)), p.clone().add(V(0, 0.6, 0)), p, 22), color: white, alpha: 1, seed: 0.1 },
        { pts: cubic(p, p.clone().add(V(0, -0.35, 0)), q.clone().add(V(0, 0.35, 0)), q, 16), color: white, alpha: 1, seed: 0.3 },
        { pts: [q, q.clone().lerp(leaves[li], 0.5), leaves[li]], color: white, alpha: 1, seed: 0.5 },
      ];
      hl = new THREE.Group();
      hl.add(makeLines(s, { base: 0.45, pulse: 2.2, speed: 1.4, len: 0.5, grow: 0, ...SWAY }));
      hl.add(makeRunners(s, { count: 6, trail: 7, speed: 1.1, size: 0.055, boost: 1.6, ...SWAY }));
      tree.add(hl);
    };

    return {
      root,
      update(t) {
        if (t > next || t < next - 2) { next = t + 0.9; route(); }
        tree.rotation.y = Math.sin(t * 0.21) * 0.45;
      },
      cam(t) {
        const a = Math.sin(t * 0.13) * 0.4;
        return { pos: V(Math.sin(a) * 10.4, 2.6 + Math.sin(t * 0.17) * 0.6, Math.cos(a) * 10.4), target: V(0, 0.55 + Math.sin(t * 0.11) * 0.15, 0) };
      },
      labels: [
        { at: R0, dx: 60, dy: -20, kind: 'pill', title: 'teacher_text_base', obj: tree },
        { at: L1[0], dx: -50, dy: -30, kind: 'tag', title: 'linear_attention', x: 'cut pool', obj: tree },
        { at: L1[1], dx: 46, dy: -36, kind: 'tag', title: 'full_attention', x: 'kept', obj: tree },
        { at: L1[2], dx: 50, dy: -30, kind: 'tag', title: 'mlp', x: 'kept', obj: tree },
        { at: leaves[cutIdx[1]], dx: -120, dy: 20, kind: 'bar', title: 'CUT ×6', obj: tree },
        { at: leaves[cutIdx[4]], dx: 110, dy: 14, kind: 'bar', title: 'Δ < 0.007', obj: tree },
        { at: V(0, -2.6, 0.5), dx: 0.001, dy: 36, align: 'c', kind: 'tag', cls: 'plain', title: 'CALIB · rust 24×512 · ru 24×512', mark: false },
      ],
    };
  },
};
