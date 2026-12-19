export const L = {
  org: 'SIGNAL DECK',
  model: 'CORE 1.0',
  repo: 'signal-deck/core-1.0',
  teacher: 'Teacher-Base',
  teacherDir: 'teacher_text_base',
  studentDir: 'signal-deck-core-pruned',
  params: 3.5,
  cut: 6,
  calibSeq: 512, calibEach: 24,
  score: '0.6·Δrust + 0.4·Δru',
  seq: 1024,
  data: [
    ['bigcode/the-stack-dedup', 'rust', 2_500_000],
    ['wikimedia/wikipedia', '20231101.ru', 1_250_000],
    ['HuggingFaceFW/fineweb-edu', 'sample-10BT', 1_250_000],
  ],
  tokens: 5_000_000,
  nSeq: Math.floor(5_000_000 / 1024),
  topk: 32,
  lora: { r: 32, alpha: 64, targets: 'all-linear' },
  lr: 2e-4, warm: 30, accum: 16, bs: 1, alphaCE: 0.1, clip: 1.0,
  gpu: 'T4 · 16 GB · fp16',
  prompt: 'Напиши на Rust функцию, которая разворачивает строку.',
  steps: Math.floor(Math.floor(5_000_000 / 1024) / 16),
};

const lrAt = (s) => (s < L.warm ? (L.lr * (s + 1)) / L.warm : L.lr * 0.5 * (1 + Math.cos((Math.PI * (s - L.warm)) / Math.max(1, L.steps - L.warm))));

export function run(t) {
  const step = mod(Math.floor(118 + t / 1.3), L.steps);
  const w = Math.sin(step * 1.7) * 0.5 + Math.sin(step * 0.37) * 0.5;
  const kd = 0.84 + 1.32 * Math.exp(-step / 72) + w * 0.018;
  const ce = 2.07 + 0.88 * Math.exp(-step / 88) + Math.sin(step * 2.3) * 0.016;
  const tps = 2050 + Math.sin(t * 0.7) * 55 + Math.sin(t * 2.9) * 18;
  const eta = ((L.steps - step - 1) * L.accum * L.seq) / tps / 3600;
  return { step, kd, ce, lr: lrAt(step), tps, eta, grad: 0.42 + Math.abs(Math.sin(t * 1.9)) * 0.31 };
}

export const teacherSeq = (t) => mod(Math.floor(1640 + t * 7.3), L.nSeq);

export function layerScore(i) {
  const lin = i % 4 !== 3;
  const dr = Math.abs(Math.sin(i * 12.9898) * 0.06) + (lin ? 0.004 : 0.03);
  const du = Math.abs(Math.sin(i * 78.233) * 0.05) + (lin ? 0.003 : 0.025);
  return { i, type: lin ? 'linear_attention' : 'full_attention', dr, du, s: 0.6 * dr + 0.4 * du };
}

const f4 = (x) => x.toFixed(4);
export const mod = (a, n) => ((a % n) + n) % n;
const sign = (x) => (x >= 0 ? '+' : '') + x.toFixed(4);

export const LOG = {
  heal: (t) => {
    const s = run(t);
    return `шаг|${s.step}/${L.steps}  kd=${f4(s.kd)} ce=${f4(s.ce)}  lr=${s.lr.toExponential(1)}  ${Math.round(s.tps)} ток/с  ~${s.eta.toFixed(1)} ч`;
  },
  layer: (t) => {
    const i = mod(Math.floor(t * 3.1), 32), l = layerScore(i);
    return `слой|${String(i).padStart(2)} ${l.type.padEnd(16)} Δrust=${sign(l.dr)} Δru=${sign(l.du)} -> ${sign(l.s)}`;
  },
  teacher: (t) => {
    const s = teacherSeq(t), left = ((L.nSeq - s) * 2.1) / 60;
    return `teacher|${s}/${L.nSeq}  ${Math.round(980 + Math.sin(t) * 40)} ток/с  осталось ~${left.toFixed(0)} мин`;
  },
  data: (t) => {
    const k = mod(Math.floor(t * 0.4), 3), [repo] = L.data[k];
    const filled = Math.floor(mod(t * 37, 1) * 1200 + k * 2441);
    return `load|${repo}: ${filled}/${L.nSeq} посл.  RAM ${(8.4 + mod(t, 3) * 0.4).toFixed(1)}/12.7 ГБ`;
  },
  save: (t) => {
    const s = Math.floor(run(t).step / 100) * 100;
    return `ok|save adapter_stage → Drive · шаг ${s || 100}`;
  },
  resume: () => 'ok|Учитель на месте: True | ученик на месте: True | CUT = 6',
  vram: (t) => `gpu|VRAM ${(13.1 + Math.sin(t * 0.8) * 0.6).toFixed(1)} ГБ · grad ckpt · fp16 autocast`,
  leak: () => 'drop|leak guard: HumanEval / mbpp filtered',
};

export const fmtLoss = (x) => x.toFixed(4);
