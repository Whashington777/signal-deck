import * as THREE from 'three';
import { makeLines, makeRunners, V, C, Cloud, makePoints } from '../gfx.js';
import { rng, gauss, fbm } from '../util.js';
import { L, run, LOG } from '../pipeline.js';

export default {
  id: 'brain',
  name: 'KNOWLEDGE',
  title: 'CORE · KNOWLEDGE',
  sub: 'what STUDENT keeps after the cut: rust, russian, english · chat template · thinking off',
  accent: '#ffb347',
  accent2: '#ff7a2a',
  bloom: [0.7, 0.45, 0.4],
  mouse: 1.1,
  cmd: "model.generate(**ids, max_new_tokens=200, do_sample=False)",
  hud: {
    kpis: [
      { l: 'PARAMS', k: 'fixed', v: '3.5<small>B</small>' },
      { l: 'CORPORA', k: 'fixed', v: '3' },
      { l: 'KD', k: 'fn', fn: (t) => run(t).kd.toFixed(4), hot: true },
      { l: 'TOP-1 MATCH', k: 'fn', fn: (t) => `${(78 + (1 - Math.exp(-run(t).step / 90)) * 9).toFixed(1)}<small>%</small>` },
    ],
    panels: [
      { slot: 'L', t: 'code', title: 'generate', meta: 'greedy', cps: 30, code: `
>>> Напиши на Rust функцию, которая
    разворачивает строку.

fn reverse(s: &str) -> String {
    s.chars().rev().collect()
}

// chars() — по символам Unicode,
// rev() — в обратном порядке.
` },
      { slot: 'L', t: 'meters', title: 'domain recall', meta: 'calib', fmt: 'pct', items: ['rust', 'ru', 'en', 'chat', 'code → ru'] },
      { slot: 'R', t: 'kv', title: 'chat template', meta: 'jinja', rows: [['enable_thinking', 'False'], ['tie embeddings', 'true'], ['mtp layers', '0'], ['max_new_tokens', '200'], ['do_sample', 'False']] },
      { slot: 'R', t: 'orbit', title: 'graph index', meta: 'domains' },
      { slot: 'R', t: 'heat', title: 'domain × layer', meta: 'activity', cols: 15, rows: 6 },
      { slot: 'B', t: 'log', title: 'session', meta: 'resume', pool: [LOG.resume, LOG.heal, LOG.vram, LOG.save] },
      { slot: 'B', t: 'bars', title: 'tokens by domain', meta: 'mix', n: 30 },
      { slot: 'B', t: 'spark', title: 'kd', meta: 'heal' },
      { slot: 'B', t: 'big', title: 'answer', meta: 'rust', value: 'fn reverse', sub: 'greedy · do_sample=False · 200 tok max' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(89);
    const rust = C('#5a1a08'), amber = C('#c8601c'), gold = C('#ffc060');

    const blobs = [
      [V(-1.3, -0.7, 0), V(1.7, 0.9, 1.0), 0.33],
      [V(0.5, -1.0, 0.3), V(1.3, 0.7, 0.9), 0.2],
      [V(1.7, 1.0, -0.2), V(0.75, 0.6, 0.6), 0.14],
      [V(-0.2, 0.35, -0.6), V(1.0, 0.8, 0.8), 0.15],
      [V(-2.5, -1.5, 0.5), V(0.8, 0.5, 0.6), 0.11],
      [V(2.4, -1.7, 0.4), V(0.6, 0.4, 0.5), 0.07],
    ];
    const cum = [];
    blobs.reduce((s, b) => { cum.push(s + b[2]); return s + b[2]; }, 0);
    const N = 72000;
    const c = new Cloud(N + 1600);
    for (let i = 0; i < N; i++) {
      const q = r() * cum[cum.length - 1];
      const b = blobs[cum.findIndex((x) => q <= x)];
      const gx = gauss(r), gy = gauss(r), gz = gauss(r);
      let x = b[0].x + gx * b[1].x, y = b[0].y + gy * b[1].y, z = b[0].z + gz * b[1].z;
      x += (fbm(x * 0.7, y * 0.7, z * 0.7, 3) - 0.5) * 1.5;
      y += (fbm(x * 0.7 + 11, y * 0.7, z * 0.7, 3) - 0.5) * 1.5;
      z += (fbm(x * 0.7, y * 0.7 + 23, z * 0.7, 3) - 0.5) * 1.5;
      const dens = Math.exp(-(gx * gx + gy * gy + gz * gz) / 2.5);
      const col = rust.clone().lerp(amber, Math.min(1, dens * 1.4)).lerp(gold, Math.pow(dens, 3));
      c.add(x, y, z, col.multiplyScalar(0.38 + dens * 0.5), 0.012 + r() * 0.022 + dens * 0.012, r());
    }
    for (let i = 0; i < 1600; i++) {
      const b = blobs[Math.floor(r() * 4)];
      c.add(b[0].x + gauss(r) * b[1].x, b[0].y + gauss(r) * b[1].y, b[0].z + gauss(r) * b[1].z, gold.clone().multiplyScalar(1.4), 0.03 + r() * 0.04, r());
    }
    const neb = makePoints(c, { twinkle: 0.45, opacity: 0.55, fogNear: 6, fogFar: 13, motion: 'p *= 1.0 + sin(uTime * 0.6 + aSeed * 6.28) * 0.015; p.y += sin(uTime * 0.35 + p.x * 0.8) * 0.07;' });
    root.add(neb);

    const nodes = [];
    for (let i = 0; i < 170; i++) nodes.push(V(1.75 + gauss(r) * 0.55, 1.05 + gauss(r) * 0.42, -0.1 + gauss(r) * 0.4));
    const gc = new Cloud(nodes.length);
    nodes.forEach((p, i) => gc.add(p.x, p.y, p.z, gold.clone().multiplyScalar(0.9 + r() * 0.8), 0.035 + Math.pow(r(), 3) * 0.12, i / nodes.length));
    root.add(makePoints(gc, { shape: 'glow', twinkle: 0.5 }));
    const edges = [];
    nodes.forEach((p, i) => {
      const near = nodes.map((q, j) => [q.distanceToSquared(p), j]).sort((a, b) => a[0] - b[0]).slice(1, 4);
      for (const [, j] of near) if (j > i || r() < 0.3) edges.push({ pts: [p, p.clone().lerp(nodes[j], 0.5), nodes[j]], color: gold, alpha: 0.35 + r() * 0.4, seed: r() });
    });

    for (let i = 0; i < 40; i++) {
      const a = nodes[Math.floor(r() * nodes.length)];
      const b = V(gauss(r) * 1.6 - 0.6, gauss(r) * 0.9 - 0.5, gauss(r) * 0.6);
      edges.push({ pts: [a, a.clone().lerp(b, 0.5).add(V(0, 0.3, 0)), b], color: amber, alpha: 0.18, seed: r() });
    }
    root.add(makeLines(edges, { base: 0.15, pulse: 1.6, speed: 0.5, len: 0.4 }));
    root.add(makeRunners(edges, { count: 760, trail: 5, speed: 0.6, size: 0.04, boost: 2.0, rng: r }));

    const hub = V(2.55, 0.75, 0.05);
    const hc = new Cloud(1);
    hc.add(hub.x, hub.y, hub.z, C('#fff2c8').multiplyScalar(2.2), 0.42, 0.5);
    const hubPts = makePoints(hc, { shape: 'glow', twinkle: 0 });
    root.add(hubPts);

    const pick = (x, y, z) => V(x, y, z);
    return {
      root,
      update(t) {
        root.rotation.y = Math.sin(t * 0.17) * 0.35 + t * 0.05;
        hubPts.material.uniforms.uSize.value = 1 + Math.sin(t * 3) * 0.15;
      },
      cam(t) { return { pos: V(0.6 + Math.sin(t * 0.12) * 1.2, 0.55 + Math.sin(t * 0.1) * 0.45, 7.4 - t * 0.1), target: V(0.25, 0.05, 0) }; },
      labels: [
        { at: hub, dx: 60, dy: 0.001, kind: 'loaded', title: 'core-1.0 / LOADED', reticle: true },
        { at: pick(0.2, 0.9, 0), dx: -60, dy: -40, kind: 'card', title: 'chat_template.jinja', x: 'enable_thinking=False', rows: [['tie_word_embeddings', 'true'], ['mtp layers', '0']] },
        { at: pick(0.6, 0.15, 0.3), dx: 40, dy: -10, kind: 'tag', title: 'rust/', x: '2.5M tok' },
        { at: pick(-2.6, -0.2, 0.2), dx: -30, dy: -30, kind: 'tag', title: 'ru.wiki/', x: '1.25M tok' },
        { at: pick(-0.4, -0.45, 0.4), dx: 40, dy: 20, kind: 'tag', title: 'fineweb-edu/' },
        { at: pick(1.7, -0.9, 0.3), dx: 50, dy: -10, kind: 'tag', title: 'tokenizer.json' },
        { at: pick(1.0, -1.35, 0.4), dx: 40, dy: 30, kind: 'tag', title: 'generation_config.json' },
        { at: pick(0.3, -1.9, 0.2), dx: 40, dy: 30, kind: 'tag', title: 'layer_types', x: '−6 linear' },
        { at: pick(-2.7, -1.5, 0.5), dx: -40, dy: 30, kind: 'tag', title: 'special_tokens' },
      ],
    };
  },
};
