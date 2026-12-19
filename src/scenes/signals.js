import * as THREE from 'three';
import { makeLines, makeRunners, bundle, cubic, V, C, Cloud, makePoints, makeSegs } from '../gfx.js';
import { rng, gauss, fbm } from '../util.js';
import { L, run, LOG, teacherSeq } from '../pipeline.js';

const TW = 14, TD = 8.5, TY = -2.35;
const height = (x, z) => (fbm(x * 0.26 + 5.1, z * 0.26 + 9.7, 1.3, 5) - 0.5) * 2.2 + Math.sin(x * 0.45) * 0.12;

export default {
  id: 'loss',
  name: 'LOSS',
  title: 'LOSS LANDSCAPE',
  sub: 'eight pipeline gates · three corpora + the teacher · the surface is kd + 0.1·ce, flowing down as Core heals',
  accent: '#ff5fa2',
  accent2: '#ffd36b',
  bloom: [0.75, 0.4, 0.42],
  mouse: 1.0,
  cmd: 'signal-deck pipeline --steps 01..07 --resume drive',
  hud: {
    kpis: [
      { l: 'TOKENS', k: 'fixed', v: '5.0<small>M</small>' },
      { l: 'SEQUENCES', k: 'fixed', v: '4 882' },
      { l: 'LOSS', k: 'fn', fn: (t) => { const s = run(t); return (s.kd + 0.1 * s.ce).toFixed(4); }, hot: true },
      { l: 'STEP', k: 'fn', fn: (t) => `${run(t).step}<small>/${L.steps}</small>` },
    ],
    panels: [
      { slot: 'L', t: 'kv', title: 'corpora', meta: '06a', rows: [['the-stack · rust', '2.50M'], ['wikipedia · ru', '1.25M'], ['fineweb-edu · en', '1.25M'], ['seq', '1024'], ['leak guard', 'HumanEval/mbpp']], hl: ['leak guard'] },
      { slot: 'L', t: 'meters', title: 'gates', meta: '8 steps', fmt: 'pct', items: ['setup', 'inspect', 'text_only', 'importance', 'prune', 'kd_data', 'teacher', 'heal'] },
      { slot: 'R', t: 'bars', title: 'token mix', meta: 'rust / ru / en', multi: true, n: 40 },
      { slot: 'R', t: 'spark', title: 'loss', meta: 'kd + 0.1·ce' },
      { slot: 'R', t: 'heat', title: 'surface', meta: 'loss grid', cols: 16, rows: 7 },
      { slot: 'B', t: 'code', title: '06a_kd_data.py', meta: 'sources', code: `
SOURCES = [   # (репо, поле, параметры, токенов)
    ('bigcode/the-stack-dedup',   'content', {'data_dir': 'data/rust'},  2_500_000),
    ('wikimedia/wikipedia',       'text',    {'name': '20231101.ru'},    1_250_000),
    ('HuggingFaceFW/fineweb-edu', 'text',    {'name': 'sample-10BT'},    1_250_000),
]
def clean(t):
    return 'HumanEval' not in t and 'mbpp' not in t.lower()
` },
      { slot: 'B', t: 'log', title: 'pipeline', meta: 'live', pool: [LOG.data, LOG.data, LOG.teacher, LOG.heal, LOG.leak, LOG.resume] },
      { slot: 'B', t: 'hist', title: 'seq length', meta: 'tokens', peak: () => '1024' },
      { slot: 'B', t: 'wave', title: 'kd · ce · lr', meta: '3 curves' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(23);

    const geo = new THREE.PlaneGeometry(TW, TD, 280, 170);
    geo.rotateX(-Math.PI / 2);
    const P = geo.attributes.position, H = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const h = height(P.getX(i), P.getZ(i));
      P.setY(i, h * 0.55);
      H[i] = h;
    }
    geo.setAttribute('aH', new THREE.BufferAttribute(H, 1));

    const gateX = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
    const pal = ['#ffe36b', '#ff9f43', '#ff5fa2', '#c86bff', '#6b8bff', '#3ee6ff', '#5dff9a', '#ffffff'].map(C);
    const hotIdx = [0, 1, 2, 3, 4, 5, 6, 7];
    const hot = hotIdx.map((i) => {
      const x = gateX[i] * 1.05 + gauss(r) * 0.3, z = -0.6 + r() * 2.6;
      return V(x, height(x, z) * 0.55 + TY, z);
    });

    const terrainMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uHot: { value: hot.map((h) => V(h.x, 2.6 + r() * 1.6, h.z)) },
        uHotC: { value: pal.map((c) => c.clone()) },
        uLevel: { value: 0 },
      },
      vertexShader:  `
attribute float aH; varying float vH; varying vec3 vP; varying vec2 vUv;
void main() { vH = aH; vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader:  `
uniform float uTime; uniform vec3 uHot[8]; uniform vec3 uHotC[8];
varying float vH; varying vec3 vP; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float f = vH * 15.0 + uTime * 0.35;
  float w = fwidth(f);
  float d = abs(fract(f + 0.5) - 0.5);
  float line = 1.0 - smoothstep(w * 0.5, w * 1.6, d);
  float fm = vH * 3.0 + uTime * 0.07, wm = fwidth(fm);
  float major = 1.0 - smoothstep(wm * 0.5, wm * 1.8, abs(fract(fm + 0.5) - 0.5));
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec2 q = vP.xz - uHot[i].xz;
    float g = exp(-dot(q, q) * uHot[i].y);
    float pul = 0.75 + 0.25 * sin(uTime * 2.2 + float(i) * 1.7);
    glow += uHotC[i] * g * pul;
  }
  float edge = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
  vec3 base = vec3(0.62, 0.64, 0.7);
  vec3 col = base * line * 0.3 + base * major * 0.18 + glow * (line * 1.5 + major * 0.6 + 0.04);
  float sp = step(0.993, hash(floor(vP.xz * 70.0)));
  col += sp * (glow * 1.3 + 0.05);
  gl_FragColor = vec4(col * edge, 1.0);
}`,
      side: THREE.DoubleSide,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.position.y = TY;
    root.add(terrain);

    const fw = TW / 2, fd = TD / 2, fy = TY - 0.6;
    root.add(makeSegs([-fw, fy, -fd, fw, fy, -fd, fw, fy, -fd, fw, fy, fd, fw, fy, fd, -fw, fy, fd, -fw, fy, fd, -fw, fy, -fd], 0xffffff, 0.18));

    const gateY = -0.55, gateZ = 0.9;
    const gates = gateX.map((x) => V(x, gateY, gateZ));
    const sq = [];
    for (const g of gates) {
      const s = 0.13;
      sq.push(g.x - s, g.y - s, g.z, g.x + s, g.y - s, g.z, g.x + s, g.y - s, g.z, g.x + s, g.y + s, g.z,
        g.x + s, g.y + s, g.z, g.x - s, g.y + s, g.z, g.x - s, g.y + s, g.z, g.x - s, g.y - s, g.z);
    }
    root.add(makeSegs(sq, 0xffffff, 0.8));

    const probes = [V(-3.3, 2.2, -1.4), V(-1.1, 3.0, -1.9), V(0.7, 2.5, -1.1), V(2.5, 2.9, -1.7), V(3.7, 1.5, -0.6)];
    const lights = new THREE.Group();
    lights.add(new THREE.AmbientLight(0xffffff, 0.35));
    const dl = new THREE.DirectionalLight(0xffffff, 2.2);
    dl.position.set(-2, 4, 5);
    lights.add(dl);
    root.add(lights);
    const probeObjs = probes.map((p, i) => {
      const g = new THREE.Group();
      g.position.copy(p);
      if (i === 0) {
        g.add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), new THREE.MeshLambertMaterial({ color: 0x9a9ca3 })));
      } else {
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.26, 0)), new THREE.LineBasicMaterial({ color: 0xcfd2d8, transparent: true, opacity: 0.8 })));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 64), new THREE.MeshBasicMaterial({ color: 0xbfc3ca }));
        ring.rotation.x = Math.PI / 2 + (r() - 0.5) * 0.6;
        g.add(ring);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.2), new THREE.MeshLambertMaterial({ color: 0x777b84 }));
        box.position.y = 0.32;
        g.add(box);
      }
      root.add(g);
      return g;
    });

    const strands = [];
    gates.forEach((g, gi) => {
      const col = pal[gi];
      const srcs = [probes[gi % probes.length], probes[(gi * 3 + 1) % probes.length]];
      for (const s of srcs) {
        const c1 = V(s.x + (g.x - s.x) * 0.15, s.y - 1.1, s.z + 0.4);
        const c2 = V(g.x + (s.x - g.x) * 0.25, g.y + 1.5, g.z);
        strands.push(...bundle(r, s, c1, c2, g, { count: 12, spread: 0.24, n: 30, color: col, alpha: 0.55 }));
      }
    });

    for (let i = 0; i < probes.length; i++) {
      const a = probes[i], b = probes[(i + 2) % probes.length];
      const mid = a.clone().lerp(b, 0.5).add(V(0, -0.9, 0.6));
      strands.push(...bundle(r, a, mid, mid, b, { count: 6, spread: 0.15, n: 26, color: C('#ffffff'), alpha: 0.18 }));
    }
    const BRAID = { wave: 0.06, waveAxis: V(0.4, 1, 0.3) };
    root.add(makeLines(strands, { base: 0.08, pulse: 1.4, speed: 0.4, len: 0.28, ...BRAID }));
    root.add(makeRunners(strands, { count: 650, trail: 5, speed: 0.42, size: 0.045, boost: 2.0, rng: r, ...BRAID }));

    const beams = [];
    gates.forEach((g, gi) => {
      const h = hot[gi];
      for (let k = 0; k < 7; k++) {
        const top = g.clone().add(V(gauss(r) * 0.02, -0.15, 0));
        const bot = h.clone().add(V(gauss(r) * 0.06, 0, gauss(r) * 0.06));
        beams.push({ pts: cubic(top, top.clone().add(V(0, -0.6, 0)), bot.clone().add(V(0, 0.5, 0)), bot, 14), color: pal[gi], alpha: 0.5 + r() * 0.5, seed: r() });
      }
    });
    root.add(makeLines(beams, { base: 0.16, pulse: 1.7, speed: 0.9, len: 0.35 }));
    root.add(makeRunners(beams, { count: 160, trail: 6, speed: 0.9, size: 0.05, boost: 2.2, rng: r }));

    const sp = new Cloud(2600);
    hot.forEach((h, i) => {
      for (let k = 0; k < 200; k++) sp.add(h.x + gauss(r) * 0.35, h.y + Math.abs(gauss(r)) * 0.25, h.z + gauss(r) * 0.35, pal[i].clone().multiplyScalar(0.9), 0.012 + r() * 0.025, r());
    });
    root.add(makePoints(sp, { twinkle: 0.9 }));

    const names = ['01 setup', '02 inspect', '03 text_only', '04 importance', '05 prune', '06a kd_data', '06b teacher', '07 heal'];
    const xs = ['T4 · HF login', 'visual · mtp · text', 'CausalLM', '0.6Δrust+0.4Δru', 'cut 6 · linear_attn', '5.0M tok · 4882 seq', (t) => `${teacherSeq(t)}/4882`, (t) => `шаг ${run(t).step}/${L.steps}`];
    const labels = gates.map((g, i) => ({ at: g, dx: 0.001, dy: 46 + (i % 2) * 34, kind: 'gate', align: 'c', reticle: false, title: names[i], x: xs[i] }));
    labels.push(
      { at: probes[0].clone().add(V(-0.5, 0.2, 0)), dx: -40, dy: -30, kind: 'tag', title: 'the-stack · rust', x: '2.5M tok' },
      { at: probes[1].clone().add(V(0, 0.4, 0)), dx: 40, dy: -30, kind: 'tag', title: 'wikipedia · ru', x: '1.25M tok' },
      { at: probes[3].clone().add(V(0, 0.4, 0)), dx: 40, dy: -30, kind: 'tag', title: 'fineweb-edu · en', x: '1.25M tok' },
      { at: probes[4], dx: 40, dy: -20, kind: 'tag', title: 'teacher · Teacher-Base', x: 'top-32 logits' },
      { at: probes[2].clone().add(V(0.3, 0, 0)), dx: 50, dy: 10, kind: 'tag', title: 'calib', x: '24 × 512 · rust + ru' },
      { at: V(0, TY + 0.1, 3.2), dx: 0.001, dy: 40, kind: 'tag', cls: 'plain', align: 'c', title: 'LOSS SURFACE · kd + 0.1·ce', mark: false },
    );
    const hot0 = terrainMat.uniforms.uHot.value.map((h) => h.clone());

    return {
      root,
      update(t) {
        terrainMat.uniforms.uTime.value = t;
        terrainMat.uniforms.uHot.value.forEach((h, i) => { h.x = hot0[i].x + Math.sin(t * 0.5 + i * 1.7) * 0.35; h.z = hot0[i].z + Math.cos(t * 0.43 + i) * 0.3; });
        probeObjs.forEach((g, i) => {
          g.position.y = probes[i].y + Math.sin(t * 0.9 + i * 1.3) * 0.16;
          g.position.x = probes[i].x + Math.sin(t * 0.37 + i) * 0.12;
          g.rotation.y = t * (0.6 + i * 0.12);
        });
      },
      cam(t) {
        const a = Math.sin(t * 0.09) * 0.42;
        return { pos: V(Math.sin(a) * 11, 2.9 + Math.sin(t * 0.16) * 0.7, Math.cos(a) * (11 - t * 0.08)), target: V(Math.sin(t * 0.07) * 0.4, 0.35, 0) };
      },
      labels,
    };
  },
};
