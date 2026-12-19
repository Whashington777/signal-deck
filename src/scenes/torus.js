import * as THREE from 'three';
import { V, C, Cloud, makePoints } from '../gfx.js';
import { rng, pick } from '../util.js';
import { LOG } from '../pipeline.js';

const PHRASES = ['fn reverse(s: &str) -> String', 's.chars().rev().collect()', 'impl Iterator for', 'Box<dyn Error>', 'match self {', 'unwrap_or_default()', '#[derive(Debug, Clone)]', 'pub struct Core', 'Vec<u32>', 'let mut buf =',
  'Напиши на Rust функцию', 'разворачивает строку', 'учитель → ученик', 'топ-32 лог-вероятностей', 'лечение LoRA', 'важность слоёв', 'Википедия', 'история', 'энциклопедия',
  'fineweb-edu', 'the-stack-dedup', '20231101.ru', 'linear_attention', 'kd_loss', 'top_logp.npy', 'input_ids.npy', 'adapter_stage', 'lora_alpha=64', 'r=32', 'cosine', 'gradient_checkpointing', 'eos_token_id', 'SEQ = 1024', 'photosynthesis', 'the derivative of', 'in this lesson'];
const RED = ['HumanEval', 'mbpp', 'filtered', 'leak guard', 'CUT ×6', 'OOM on T4'];

function textTextures(r) {
  const W = 4096, H = 1024;
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cBase = make(), cGlow = make();
  const g = cBase.getContext('2d'), e = cGlow.getContext('2d');
  g.fillStyle = '#121212'; g.fillRect(0, 0, W, H);
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  let y = 0;
  while (y < H) {
    const size = 20 + Math.floor(r() * 3) * 6;
    const rowH = size + 6 + Math.floor(r() * 6);
    let x = -r() * 200;

    if (r() < 0.25) { g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.04})`; g.fillRect(0, y, W, rowH); }
    while (x < W) {
      const red = r() < 0.06;
      const word = red ? pick(r, RED) : pick(r, PHRASES);
      const weight = r() < 0.3 ? 700 : 400;
      g.font = `${weight} ${size}px "JetBrains Mono", monospace`;
      const shade = 110 + Math.floor(r() * 140);
      g.fillStyle = red ? '#ff3a3a' : `rgb(${shade},${shade},${shade + 4})`;
      g.fillText(word, x, y + size);
      if (red) {
        e.font = g.font;
        e.fillStyle = '#ff2a2a';
        e.fillText(word, x, y + size);
      }
      const wd = g.measureText(word).width;
      if (r() < 0.08) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y + size + 3, wd, 1); }
      x += wd + 18 + r() * 60;
    }
    y += rowH;
  }
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 4);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return [tex(cBase, true), tex(cGlow, true)];
}

export default {
  id: 'stream',
  name: 'STREAM',
  title: 'KD STREAM · 5M TOKENS',
  sub: 'rust 2.5M · ru 1.25M · en 1.25M · packed into 1024-token rows · HumanEval / mbpp filtered out',
  accent: '#ff3b3b',
  accent2: '#dcdcdc',
  bloom: [0.7, 0.4, 0.45],
  fov: 42,
  mouse: 0.8,
  cmd: 'python 06a_kd_data.py   # sources one by one, no interleave (saves RAM)',
  hud: {
    kpis: [
      { l: 'TOKENS', k: 'fixed', v: '5.0<small>M</small>' },
      { l: 'RUST', k: 'fixed', v: '2.50<small>M</small>', hot: true },
      { l: 'RU', k: 'fixed', v: '1.25<small>M</small>' },
      { l: 'EN', k: 'fixed', v: '1.25<small>M</small>' },
    ],
    panels: [
      { slot: 'L', t: 'spark', title: 'packing', meta: 'rows / s' },
      { slot: 'L', t: 'status', title: 'sources', meta: '3 + guard', states: ['ok', 'ok', 'ok', 'bad'], bad: 'drop', items: [['the-stack · rust', '2441'], ['wikipedia · ru', '1220'], ['fineweb-edu · en', '1221'], ['HumanEval / mbpp', 'leak']] },
      { slot: 'R', t: 'heat', title: 'token rows', meta: 'red = rust', cols: 14, rows: 9 },
      { slot: 'R', t: 'orbit', title: 'shuffle', meta: 'seed 7' },
      { slot: 'B', t: 'log', title: '06a stdout', meta: 'RAM', pool: [LOG.data, LOG.data, LOG.data, LOG.leak] },
      { slot: 'B', t: 'code', title: '06a_kd_data.py', meta: 'memmap', code: `
ids_mm = np.lib.format.open_memmap(f'{KD}/input_ids.npy', 'w+', np.int32, (n_seq, SEQ))
for repo, field, kw, n_tok in SOURCES:
    ds = load_dataset(repo, split='train', streaming=True, **kw)
    for j, ex in enumerate(ds):
        if not clean(ex[field]):
            continue
        buf.extend(tok(ex[field]).input_ids + [tok.eos_token_id])
` },
      { slot: 'B', t: 'bars', title: 'rows / source', meta: 'rust · ru · en', n: 38 },
      { slot: 'B', t: 'big', title: 'sequences', meta: 'shuffled', value: '4 882', sub: '× 1024 tokens · permutation seed 7' },
    ],
  },

  build() {
    const root = new THREE.Group();
    const r = rng(53);
    const [map, glow] = textTextures(r);

    const geo = new THREE.TorusGeometry(2.6, 1.18, 120, 360);
    const mat = new THREE.MeshLambertMaterial({ map, emissive: new THREE.Color(1, 1, 1), emissiveMap: glow, emissiveIntensity: 2.2 });
    const torus = new THREE.Mesh(geo, mat);
    torus.rotation.x = -1.18;
    root.add(torus);

    root.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(2, 6, 4);
    root.add(key);
    const rim = new THREE.DirectionalLight(0xffd0d0, 0.8);
    rim.position.set(-5, -1, -3);
    root.add(rim);

    const dust = new Cloud(2500);
    for (let i = 0; i < 2500; i++) dust.add((r() * 2 - 1) * 7, (r() * 2 - 1) * 4, (r() * 2 - 1) * 5, C('#ffffff').lerp(C('#ff3b3b'), r() < 0.1 ? 1 : 0), 0.008 + r() * 0.014, r());
    root.add(makePoints(dust, { twinkle: 0.7, opacity: 0.6 }));

    return {
      root,
      update(t) {
        torus.rotation.z = t * 0.11;
        map.offset.x = glow.offset.x = t * 0.03;
        map.offset.y = glow.offset.y = t * 0.01;
        key.position.set(Math.cos(t * 0.6) * 5, 6, Math.sin(t * 0.6) * 5);
      },
      cam(t) {
        const a = 0.15 + t * 0.06;
        return { pos: V(0.4 + Math.sin(a) * 7.6, 4.4 + Math.sin(t * 0.13) * 0.9, Math.cos(a) * 7.6), target: V(0.3, -0.2, 0), parallax: 0.6 };
      },
      labels: [
        { at: V(2.6, 1.1, -0.6), dx: 40, dy: -40, kind: 'card', title: 'input_ids.npy', x: '4882 × 1024 · int32', obj: torus },
        { at: V(-2.4, 0.4, 1.4), dx: -40, dy: 30, kind: 'tag', title: 'fn reverse(s: &str)', x: 'rust', obj: torus },
        { at: V(0.4, -1.3, 2.6), dx: 50, dy: 20, kind: 'tag', title: 'HumanEval · mbpp', x: 'filtered', obj: torus },
      ],
    };
  },
};
