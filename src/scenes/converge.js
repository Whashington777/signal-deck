import * as THREE from 'three';
import { makeLines, makeRunners, cubic, V, C, Cloud, makePoints, makeSegs } from '../gfx.js';
import { rng, gauss } from '../util.js';
import { L, run, LOG } from '../pipeline.js';

const INPUTS = ['teacher_text_base', 'config.json', 'tokenizer', 'chat_template', 'layer_types', 'CUT ×6', 'stack · rust', 'wiki · ru', 'fineweb · en', 'SEQ 1024', 'top_logp', 'top_idx', 'LoRA r32', 'α 64', 'lr 2e-4', 'warmup 30', 'ACCUM 16', 'ALPHA_CE 0.1', 'clip 1.0', 'AdamW .9/.95', 'fp16 autocast', 'grad ckpt', 'T4 16 GB', 'Drive ckpt'];

export default {
  id: 'distill',
  name: 'DISTILL',
  title: 'DISTILL → CORE 1.0',
  sub: 'teacher logits + three corpora + LoRA collapse into one student · signal-deck/core-1.0',
  accent: '#e9c27d',
  accent2: '#ffffff',
  bloom: [0.7, 0.42, 0.45],
  mouse: 1.1,
  cmd: 'python 00_resume.py   # everything back without the heavy steps',
  hud: {
    kpis: [
      { l: 'INPUTS', k: 'frac', v: 24, of: 24 },
      { l: 'STEP', k: 'fn', fn: (t) => `${run(t).step}<small>/${L.steps}</small>` },
      { l: 'KD', k: 'fn', fn: (t) => run(t).kd.toFixed(4), hot: true },
      { l: 'ETA', k: 'fn', fn: (t) => `${run(t).eta.toFixed(1)}<small>h</small>` },
    ],
    panels: [
      { slot: 'L', t: 'meters', title: 'load queue', meta: 'Drive', items: ['teacher', 'student', 'kd_data', 'top_logp', 'top_idx', 'adapter_stage'] },
      { slot: 'L', t: 'kv', title: 'student', meta: 'core-1.0', rows: [['repo', 'signal-deck/core-1.0'], ['params', 'STUDENT'], ['layers', '−6 linear'], ['heal', (t) => `${run(t).step}/${L.steps}`]] },
      { slot: 'R', t: 'orbit', title: 'graph index', meta: 'inputs' },
      { slot: 'R', t: 'kv', title: 'outputs', meta: 'Drive', rows: [['pruned/', 'config + shards'], ['kd_data/', '≈ 1.0 GB'], ['adapter_stage/', 'adapter + opt'], ['state.json', (t) => `{"step": ${run(t).step}}`]] },
      { slot: 'B', t: 'log', title: 'resume', meta: '00_resume.py', pool: [LOG.resume, LOG.heal, LOG.save, LOG.vram] },
      { slot: 'B', t: 'heat', title: 'teacher × student', meta: 'agreement', cols: 24, rows: 6 },
      { slot: 'B', t: 'code', title: '00_resume.py', meta: 'resume', code: `
WORK = '/content/drive/MyDrive/SignalDeck/core-1.0'
TEXT = '/content/teacher_text_base'                  # учитель (BASE)
PRUNED = '/content/signal-deck-core-pruned'    # ученик (STUDENT)
CUT = json.load(open(f'{WORK}/layer_importance.json'))['cut']
` },
      { slot: 'B', t: 'big', title: 'eta', meta: 'T4', value: (t) => `~${run(t).eta.toFixed(1)} ч`, sub: 'до конца лечения · checkpoint every 100 steps' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(173);
    const beige = C('#e9c27d'), cream = C('#fff1d6'), white = C('#ffffff');
    const XL = -2.25, XR = 2.35, CEN = V(0, -0.3, 0);

    const ins = INPUTS.map((_, i) => V(XL, 1.7 - (i / (INPUTS.length - 1)) * 3.75, 0));
    const outs = Array.from({ length: 16 }, (_, i) => V(XR, 1.55 - (i / 15) * 2.1, 0));

    const strands = [];
    ins.forEach((p) => {
      for (let k = 0; k < 9; k++) {
        const f = Math.pow(r(), 1.8) * 0.95;
        const ye = CEN.y + (p.y - CEN.y) * f * (r() < 0.5 ? 1 : -1) * 0.9;
        const end = V(0, ye, gauss(r) * 0.05);
        const z = gauss(r) * 0.25;
        strands.push({ pts: cubic(p.clone().add(V(0.12, 0, 0)), V(XL + 1.1, p.y, z), V(-0.8, ye, z), end, 30), color: beige.clone().lerp(cream, r() * 0.6), alpha: 0.1 + r() * 0.24, seed: r() });
      }
    });
    outs.forEach((p) => {
      for (let k = 0; k < 10; k++) {
        const f = Math.pow(r(), 1.6);
        const ys = CEN.y + (p.y - CEN.y) * f * (r() < 0.5 ? 1 : -1);
        const z = gauss(r) * 0.25;
        strands.push({ pts: cubic(V(0, ys, 0), V(0.8, ys, z), V(XR - 1.0, p.y, z), p.clone().add(V(-0.1, 0, 0)), 30), color: beige.clone().lerp(cream, r() * 0.6), alpha: 0.11 + r() * 0.24, seed: r() });
      }
    });

    for (let k = 0; k < 120; k++) {
      const a = (r() * 2 - 1) * 1.6, b = (r() * 2 - 1) * 1.6, z = gauss(r) * 0.2;
      strands.push({ pts: cubic(V(-1.9, CEN.y + a, z), V(-0.6, CEN.y + a * 0.2, z), V(0.6, CEN.y + b * 0.2, z), V(1.9, CEN.y + b, z), 34), color: cream, alpha: 0.05 + r() * 0.12, seed: r() });
    }
    root.add(makeLines(strands, { base: 0.13, pulse: 1.4, speed: 0.35, len: 0.3, wave: 0.05 }));
    root.add(makeRunners(strands, { count: 720, trail: 6, speed: 0.36, size: 0.04, boost: 1.3, wave: 0.05, rng: r }));
    const spineS = [{ pts: [V(0, -2.7, 0), V(0, 0, 0), V(0, 2.9, 0)], color: C('#fff1d6'), alpha: 1, seed: 0.5 }];
    root.add(makeRunners(spineS, { count: 36, trail: 8, speed: 0.22, size: 0.06, boost: 2.4, rng: r }));

    const sp = [0, -2.7, 0, 0, 2.9, 0];
    for (let y = -2.6; y < 2.85; y += 0.115) sp.push(-0.1, y + 0.035, 0, 0, y, 0, 0, y, 0, 0.1, y + 0.035, 0);
    root.add(makeSegs(sp, 0xffffff, 0.55));

    const stubs = [];
    ins.forEach((p) => stubs.push(p.x - 0.05, p.y, 0, p.x + 0.14, p.y, 0));
    outs.forEach((p) => stubs.push(p.x - 0.14, p.y, 0, p.x + 0.05, p.y, 0));
    root.add(makeSegs(stubs, 0xffffff, 0.85));

    const cc = new Cloud(1);
    cc.add(CEN.x, CEN.y, CEN.z, C('#ffd27a').multiplyScalar(1.6), 0.22, 0.5);
    const sun = makePoints(cc, { shape: 'glow', twinkle: 0 });
    root.add(sun);
    const motes = new Cloud(1800);
    for (let i = 0; i < 1800; i++) motes.add((r() * 2 - 1) * 3.4, (r() * 2 - 1) * 2.6, gauss(r) * 0.6, white, 0.008 + r() * 0.016, r());
    root.add(makePoints(motes, { twinkle: 0.9, opacity: 0.7, motion: 'p.y = mod(position.y + 2.6 + uTime * 0.06, 5.2) - 2.6;' }));

    const labels = INPUTS.map((name, i) => ({ at: ins[i], dx: -14, dy: 0.001, kind: 'tag', cls: 'plain', title: name, mark: false, leader: false, delay: 0.2 + i * 0.03 }));
    labels.push(
      { at: V(XL + 0.35, 1.75, 0), dx: 50, dy: -22, kind: 'card', title: 'INPUTS', rows: [['from', 'Drive · core-1.0/'], ['count', '24']] },
      { at: outs[0], dx: -30, dy: -34, kind: 'card', title: 'signal-deck/core-1.0', rows: [['params', 'STUDENT'], ['text only', 'yes']] },
      { at: V(0, -2.75, 0), dx: 0.001, dy: 30, align: 'c', kind: 'loaded', title: 'core-1.0 / LOADED', mark: false, delay: 1.2 },
    );

    return {
      root,
      update(t) { sun.material.uniforms.uSize.value = 1 + Math.sin(t * 3.2) * 0.28; },
      cam(t) { return { pos: V(Math.sin(t * 0.12) * 1.8, 0.15 + Math.sin(t * 0.09) * 0.5, 8.1 - t * 0.08), target: V(0.05, -0.1, 0), parallax: 0.9 }; },
      labels,
    };
  },
};
