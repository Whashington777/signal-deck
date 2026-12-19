import * as THREE from 'three';
import { makeLines, makeRunners, cubic, V, C, ease, Cloud, makePoints } from '../gfx.js';
import { rng, gauss } from '../util.js';
import { L, run, LOG } from '../pipeline.js';

const COLS = [-3.4, -1.7, 0, 1.7, 3.4];
const HUES = ['#3ee6ff', '#2fd6b0', '#ffd23e', '#ff4fb8', '#9d7bff'];

export default {
  id: 'core',
  name: 'CORE',
  title: 'CORE 1.0',
  sub: `${L.repo} · ${L.params}B student · distilled from ${L.teacher} · ${L.cut} layers cut`,
  accent: '#3ee6ff',
  accent2: '#ffd23e',
  bloom: [0.75, 0.42, 0.4],
  mouse: 1.25,
  duration: 16,
  cmd: 'signal-deck run core-1.0 --teacher teacher_text_base --heal lora-kd',
  hud: {
    kpis: [
      { l: 'STUDENT', k: 'fixed', v: '3.5<small>B</small>' },
      { l: 'TEACHER', k: 'fixed', v: '4.0<small>B</small>' },
      { l: 'HEAL STEP', k: 'fn', fn: (t) => `${run(t).step}<small>/${L.steps}</small>`, hot: true },
      { l: 'KD LOSS', k: 'fn', fn: (t) => run(t).kd.toFixed(4) },
    ],
    panels: [
      { slot: 'L', t: 'kv', title: 'core-1.0', meta: 'student', rows: [['repo', L.repo], ['params', 'STUDENT'], ['cut', '6 · linear_attention'], ['teacher', 'Teacher-Base text'], ['gpu', L.gpu]], hl: ['cut'] },
      { slot: 'L', t: 'status', title: 'pipeline', meta: '7 steps', states: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'run'], items: [['01 setup', 'T4'], ['02 inspect', 'BASE'], ['03 text_only', 'fp16'], ['04 importance', '0.6/0.4'], ['05 prune', '−6'], ['06 kd + logits', '5M'], ['07 heal', (t) => `${run(t).step}/${L.steps}`]] },
      { slot: 'R', t: 'bars', title: 'teacher top-32', meta: 'logp', n: 32, sorted: true },
      { slot: 'R', t: 'spark', title: 'kd · ce', meta: 'live' },
      { slot: 'B', t: 'log', title: 'colab', meta: 'adapter_stage', pool: [LOG.heal, LOG.heal, LOG.heal, LOG.save, LOG.vram, LOG.resume, LOG.leak] },
      { slot: 'B', t: 'code', title: '03_text_only.py', meta: 'drop visual', code: `
tcfg = dict(cfg['text_config'])
tcfg['architectures'] = ['CausalLM']
tcfg['tie_word_embeddings'] = True
tcfg['mtp_num_hidden_layers'] = 0
for k in f.keys():
    if not k.startswith(PREFIX):
        continue  # visual.* и mtp.* пропускаем
` },
      { slot: 'B', t: 'hist', title: 'Δloss / layer', meta: 'calib 512', peak: () => '+.012' },
      { slot: 'B', t: 'big', title: 'heal eta', meta: 'T4', value: (t) => `~${run(t).eta.toFixed(1)} ч`, sub: `LoRA r${L.lora.r} α${L.lora.alpha} · 16k tok/step · cosine 2e-4` },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(7);
    const white = C('#ffffff'), grey = C('#9aa3ad');

    const nodes = [];
    for (let i = 0; i < 1050; i++) nodes.push(V((r() * 2 - 1) * 9.6, 1.75 + Math.pow(r(), 0.85) * 3.7, -4.2 + r() * 4.4));
    const edges = [];
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i], best = [];
      for (let j = 0; j < nodes.length; j++) {
        if (j === i) continue;
        const d = p.distanceToSquared(nodes[j]);
        if (best.length < 3) { best.push([d, j]); best.sort((a, b) => a[0] - b[0]); }
        else if (d < best[2][0]) { best[2] = [d, j]; best.sort((a, b) => a[0] - b[0]); }
      }
      for (const [, j] of best) if (j > i || r() < 0.35) {
        const tint = r() < 0.12 ? C('#3ee6ff') : grey.clone().offsetHSL(0, 0, (r() - 0.5) * 0.25);
        edges.push({ pts: [p, nodes[j]], color: tint, alpha: 0.12 + r() * 0.3, seed: r() });
      }
      if (r() < 0.04) {
        const q = nodes[Math.floor(r() * nodes.length)];
        edges.push({ pts: cubic(p, p.clone().lerp(q, 0.33).add(V(0, 0.5, 0)), p.clone().lerp(q, 0.66).add(V(0, 0.5, 0)), q, 14), color: grey, alpha: 0.1, seed: r() });
      }
    }
    const WEB = { wave: 0.07, waveAxis: V(0.2, 1, 0.4) };
    root.add(makeLines(edges, { base: 0.22, pulse: 2.4, speed: 0.7, len: 0.3, fogNear: 10, fogFar: 20, ...WEB }));
    root.add(makeRunners(edges, { count: 1500, trail: 4, speed: 0.95, size: 0.034, color: C('#d8f6ff'), boost: 1.5, rng: r, ...WEB }));

    const nc = new Cloud(nodes.length);
    nodes.forEach((p) => {
      const hub = r() < 0.06;
      nc.add(p.x, p.y, p.z, hub ? C('#3ee6ff').multiplyScalar(1.4) : white.clone().multiplyScalar(0.55 + r() * 0.35), hub ? 0.075 : 0.028 + r() * 0.025, r());
    });
    root.add(makePoints(nc, { twinkle: 0.75, scatter: 4, fogNear: 10, fogFar: 20 }));

    const fall = [];
    for (let i = 0; i < 1300; i++) {
      const ci = Math.floor(r() * COLS.length), cx = COLS[ci] + gauss(r) * 0.2;
      const top = nodes[Math.floor(r() * nodes.length)];
      const bot = V(cx + gauss(r) * 0.1, -0.15 - r() * 0.35, gauss(r) * 0.2);
      const c1 = V(top.x * 0.85, top.y - 1.4 - r(), top.z * 0.6);
      const c2 = V(cx + (top.x - cx) * 0.12, 0.9 + r() * 0.5, 0);
      const q = r();
      const color = q < 0.78 ? C(HUES[ci]).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.2) : q < 0.93 ? white : C('#ff7a3d');
      fall.push({ pts: cubic(top, c1, c2, bot, 18), color, alpha: 0.07 + r() * 0.28, seed: r() });
    }
    const FALL = { wave: 0.12, waveAxis: V(1, 0, 0.5) };
    root.add(makeLines(fall, { base: 0.1, pulse: 1.3, speed: 0.32, len: 0.22, fogNear: 9, fogFar: 22, ...FALL }));
    root.add(makeRunners(fall, { count: 1000, trail: 5, speed: 0.33, size: 0.04, boost: 2.0, rng: r, ...FALL }));

    const pillars = [];
    COLS.forEach((cx, ci) => {
      for (let i = 0; i < 60; i++) {
        const x0 = cx + gauss(r) * 0.07, x1 = cx + gauss(r) * 0.4;
        pillars.push({ pts: cubic(V(x0, -0.3, gauss(r) * 0.15), V(x0, -1.6, 0), V(x1, -3, 0), V(x1, -5.2, gauss(r) * 0.3), 10), color: C(HUES[ci]).lerp(white, r() * 0.4), alpha: 0.05 + r() * 0.17, seed: r() });
      }
    });
    root.add(makeLines(pillars, { base: 0.1, pulse: 1.2, speed: -0.3, len: 0.3 }));
    root.add(makeRunners(pillars, { count: 160, trail: 4, speed: 0.4, size: 0.035, boost: 1.6, rng: r }));

    const tags = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.045), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 120);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < 120; i++) {
      const s = fall[Math.floor(r() * fall.length)], p = s.pts[2 + Math.floor(r() * 7)];
      m.makeTranslation(p.x, p.y, p.z + 0.02);
      tags.setMatrixAt(i, m);
      tags.setColorAt(i, col.copy(s.color));
    }
    root.add(tags);

    const mark = new THREE.Group();
    const rayMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 1.05, 1.08), transparent: true });
    for (let k = 0; k < 12; k++) {
      const len = (k % 2 ? 1.05 : 1.55) * (0.92 + r() * 0.16);
      const ray = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, len, 6, 14), rayMat);
      const a = (k / 12) * Math.PI * 2 + (r() - 0.5) * 0.08;
      ray.position.set(Math.cos(a) * (len / 2 + 0.2), Math.sin(a) * (len / 2 + 0.2), 0);
      ray.rotation.z = a - Math.PI / 2;
      mark.add(ray);
    }
    mark.position.set(0, 0.8, 2.6);
    root.add(mark);

    let tt = 0;
    const NUMS = ['4882', '1024', '305', '32', '64', '2e-4', '512', '24', '16k', '0.1', '6', 'STUDENT', '5.0M', 'BASE'];
    const numLabels = NUMS.map((txt, i) => {
      const p = nodes[(i * 73 + 11) % nodes.length];
      return { at: p, dx: 0.001, dy: -14, kind: 'num', title: txt, mark: false, leader: false, align: 'c', delay: 0.6 + i * 0.05 };
    });
    const cards = [
      { title: 'teacher_text_base', rows: [['role', 'teacher'], ['params', 'BASE · text'], ['dropped', 'visual · mtp'], ['dtype', 'fp16']] },
      { title: 'layer_importance', rows: [['calib', '2 × 24 × 512'], ['score', '0.6Δrust+0.4Δru'], ['cut', '6 linear_attn']] },
      { title: 'core-1.0-pruned', rows: [['params', 'STUDENT'], ['repo', 'signal-deck/core-1.0'], ['state', (t) => (run(t).step < L.steps - 1 ? 'healing' : 'healed')]] },
      { title: 'kd_data', rows: [['tokens', '5.0M'], ['seq', '1024 × 4882'], ['teacher', 'top-32 logp']] },
      { title: 'adapter_stage', rows: [['LoRA', 'r32 · α64'], ['step', (t) => `${run(t).step}/${L.steps}`], ['kd', (t) => run(t).kd.toFixed(4)]] },
    ];
    const dys = [64, 150, 64, 150, 64];
    return {
      root,
      enter() { mark.visible = true; },
      update(t) {
        tt = t;
        if (t < 3.4) {
          const a = t < 0.7 ? ease.outBack(t / 0.7) : 1;
          const out = t > 2.4 ? ease.inCubic((t - 2.4) / 1.0) : 0;
          mark.visible = true;
          mark.scale.setScalar(Math.max(0.001, a * (1 + out * 5)) * 0.62);
          mark.rotation.z = t * 0.6 + out * 2.4;
          rayMat.opacity = 1 - out;
        } else mark.visible = false;
      },
      cam(t) {
        return { pos: V(Math.sin(t * 0.11) * 1.6, 1.0 + Math.sin(t * 0.07) * 0.4, 10.2 - Math.min(t, 16) * 0.12), target: V(Math.sin(t * 0.09) * 0.4, 0.75, 0), parallax: 1.6 };
      },
      get fx() { return { glitch: tt > 2.35 && tt < 2.6 ? 0.6 : 0 }; },
      labels: [
        ...cards.map((c, i) => ({ at: V(COLS[i], -0.3, 0), dx: i < 2 ? -24 : 24, dy: dys[i], kind: 'card', title: c.title, rows: c.rows })),
        ...numLabels,
        { at: nodes[400], dx: -40, dy: -26, kind: 'tag', title: 'hybrid attention', x: 'linear + full' },
        { at: nodes[777], dx: 40, dy: -26, kind: 'tag', title: 'Drive · core-1.0/', x: 'ckpt / 100 steps' },
      ],
    };
  },
};
