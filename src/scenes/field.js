import * as THREE from 'three';
import { V, C, Cloud, makePoints, makeLines, makeRunners, shared } from '../gfx.js';
import { rng, gauss } from '../util.js';
import { L, run, LOG } from '../pipeline.js';

const WOB = 'sin(v * 3.0 + uTime * 0.8) * 0.085 + sin(v * 7.0 - uTime * 1.3) * 0.02';

export default {
  id: 'kl',
  name: 'KL',
  title: 'KL FIELD',
  sub: 'KL(teacher ‖ student) on teacher top-32 · fp16 logp · + 0.1·ce on the next token',
  accent: '#f2f2f2',
  accent2: '#8a8a8a',
  bloom: [0.45, 0.35, 0.7],
  mouse: 1.0,
  cmd: 'kd = -(p_t * logp_s.gather(-1, ti)).sum(-1)[:-1].mean()',
  hud: {
    kpis: [
      { l: 'KD', k: 'fn', fn: (t) => run(t).kd.toFixed(4), hot: true },
      { l: 'CE', k: 'fn', fn: (t) => run(t).ce.toFixed(4) },
      { l: 'TOP-K', k: 'fixed', v: '32' },
      { l: 'ALPHA_CE', k: 'fixed', v: '0.1' },
    ],
    panels: [
      { slot: 'L', t: 'scatter', title: 'student vs teacher', meta: 'logp' },
      { slot: 'L', t: 'kv', title: 'per token', meta: 'T × 32', rows: [['p_t', 'softmax(top_logp)'], ['logp_s', 'log_softmax(student)'], ['gather', 'top_idx · int32'], ['kd', (t) => run(t).kd.toFixed(4)], ['ce', (t) => run(t).ce.toFixed(4)]] },
      { slot: 'R', t: 'heat', title: 'top-32 agreement', meta: 'gray', cols: 8, rows: 12, mono: true },
      { slot: 'R', t: 'bars', title: 'teacher p_t', meta: 'sorted', n: 32, sorted: true },
      { slot: 'B', t: 'code', title: 'kd_loss', meta: 'KL w/o const', code: `
logp_s = torch.log_softmax(logits.float(), -1)     # [T, V]
p_t = torch.softmax(tv.float(), -1)                # top-32, renormed
kd = -(p_t * logp_s.gather(-1, ti)).sum(-1)[:-1].mean()
ce = -logp_s[:-1].gather(-1, x[1:, None]).mean()
loss = kd + 0.1 * ce
` },
      { slot: 'B', t: 'hist', title: 'per-token kd', meta: 'nats', peak: (t) => run(t).kd.toFixed(2) },
      { slot: 'B', t: 'log', title: 'stdout', meta: 'heal', every: 1.3, pool: [LOG.heal] },
      { slot: 'B', t: 'big', title: 'agreement', meta: 'top-1', value: (t) => `${(78 + (1 - Math.exp(-run(t).step / 90)) * 9).toFixed(1)}%`, sub: 'student argmax = teacher argmax' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(71);

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 13, 1, 1),
      new THREE.ShaderMaterial({
        uniforms: { uTime: shared.uTime },
        vertexShader:  `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader:  `
uniform float uTime; varying vec2 vP;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float u = vP.x / 4.0, v = vP.y / 4.0;
  float c = u + 0.45 * v * v - 0.18 * v + ${WOB};
  float body = smoothstep(-0.6, -0.5, c) * smoothstep(0.78, 0.5, c);
  float k = (c + 0.55) / 1.25;
  float drift = uTime * 0.07;
  float s1 = pow(0.5 + 0.5 * cos((k * 4.0 - drift) * 6.2831 + 0.6), 4.0);
  float s2 = pow(0.5 + 0.5 * cos((k * 11.0 + drift * 2.3) * 6.2831 + 1.3), 10.0);
  float s3 = pow(0.5 + 0.5 * cos((k * 2.0 - drift * 0.5) * 6.2831 - 0.4), 2.0);
  float shade = 0.2 + 0.8 * sin(clamp(k, 0.0, 1.0) * 3.14159);
  float streak = vnoise(vec2(c * 160.0, v * 1.5 - uTime * 0.9));
  float grain = vnoise(vP * vec2(2.0, 30.0) + vec2(0.0, uTime * 1.2));
  float pulse = 0.85 + 0.15 * sin(v * 6.0 - uTime * 2.2);
  float val = body * (0.035 + (s1 * 0.46 + s2 * 0.32 + s3 * 0.1) * shade * (0.62 + 0.38 * grain) * pulse + streak * 0.05);
  float halo = smoothstep(1.4, 0.6, c) * smoothstep(-1.4, -0.4, c) * 0.012;
  gl_FragColor = vec4(vec3(val + halo), 1.0);
}`,
      }),
    );
    root.add(plane);

    const sp = new Cloud(28000);
    for (let i = 0; i < 28000; i++) {
      const v = (r() * 2 - 1) * 1.45;
      const c = -0.55 - Math.pow(r(), 1.9) * 0.62;
      const u = c - 0.45 * v * v + 0.18 * v;
      const near = 1 - (-0.55 - c) / 0.62;
      sp.add(u * 4, v * 4, 0.05 + r() * 0.3, C('#ffffff').multiplyScalar(0.4 + near * 0.6 * r()), 0.012 + Math.pow(r(), 3) * 0.06, r());
    }
    root.add(makePoints(sp, {
      twinkle: 0.4, blending: THREE.NormalBlending, scatter: 2,
      motion:  `
        float v0 = p.y / 4.0;
        float c0 = p.x / 4.0 + 0.45 * v0 * v0 - 0.18 * v0;
        float v = mod(v0 - uTime * (0.05 + aSeed * 0.05) + 1.45, 2.9) - 1.45;
        p.x = 4.0 * (c0 - 0.45 * v * v + 0.18 * v - (${WOB}));
        p.y = v * 4.0;
        alpha *= smoothstep(1.45, 1.15, abs(v));`,
    }));

    const flow = [];
    for (let i = 0; i < 70; i++) {
      const c = -0.45 + r() * 1.1, pts = [];
      for (let k = 0; k < 40; k++) { const v = -1.5 + (k / 39) * 3; pts.push(V(4 * (c - 0.45 * v * v + 0.18 * v), v * 4, 0.12)); }
      flow.push({ pts, color: C('#ffffff'), alpha: 0.05 + r() * 0.12, seed: r() });
    }
    const FLOW =  `{ float v = p.y / 4.0; p.x -= 4.0 * (${WOB}); }`;
    root.add(makeLines(flow, { base: 0.2, pulse: 2.2, speed: -0.25, len: 0.25, motion: FLOW }));
    root.add(makeRunners(flow, { count: 140, trail: 7, speed: -0.12, size: 0.05, color: C('#ffffff'), boost: 1.2, rng: r, motion: FLOW }));

    const ax = [];
    for (let i = 0; i <= 20; i++) {
      const y = -4 + i * 0.4;
      ax.push({ pts: [V(6.6, y, 0.1), V(i % 5 ? 6.75 : 6.95, y, 0.1)], color: C('#ffffff'), alpha: 0.6, seed: i / 20 });
    }
    root.add(makeLines(ax, { base: 0.5, pulse: 0.8, speed: 0.4 }));

    let tt = 0;
    return {
      root,
      update(t) { tt = t; },
      get fx() {
        const on = tt > 4.4 && tt < 6.6;
        const edge = (x) => Math.max(0, 1 - Math.abs(x) * 8);
        return { invert: on ? 1 : 0, glitch: Math.max(edge(tt - 4.4), edge(tt - 6.6)) * 0.6 };
      },
      cam(t) {
        return { pos: V(Math.sin(t * 0.13) * 1.1, Math.sin(t * 0.09) * 0.6, 9.3 - t * 0.09), target: V(0.25 + Math.sin(t * 0.11) * 0.3, Math.sin(t * 0.07) * 0.2, 0), parallax: 0.7, roll: Math.sin(t * 0.12) * 0.04 };
      },
      labels: [
        { at: V(1.2, 2.3, 0), dx: 120, dy: -8, kind: 'white', title: 'TOP-32 · fp16' },
        { at: V(0.5, 1.5, 0), dx: 150, dy: 6, kind: 'white', title: (t) => `→ kd ${run(t).kd.toFixed(4)} · шаг ${run(t).step}` },
        { at: V(0.9, 0.6, 0), dx: 170, dy: -6, kind: 'white', title: (t) => `→ ce ${run(t).ce.toFixed(4)} · ×0.1` },
        { at: V(0.4, -0.9, 0), dx: 200, dy: 10, kind: 'white', title: (t) => `→ lr ${run(t).lr.toExponential(1)}` },
        { at: V(-1.9, -1.5, 0), dx: 230, dy: 40, kind: 'card', title: 'KL · TEACHER ‖ STUDENT', x: 'учитель говорит, ученик повторяет' },
        { at: V(-3.0, 1.0, 0.2), dx: 50, dy: -40, kind: 'tag', title: 'top_logp.npy', x: '4882 × 1024 × 32' },
      ],
    };
  },
};
