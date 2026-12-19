import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { shared } from './gfx.js';
import { Hud } from './hud.js';
import { Labels } from './labels.js';
import { SCENES } from './scenes/index.js';
import { L } from './pipeline.js';
import { clamp, lerp } from './util.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGlitch: { value: 0 },
    uInvert: { value: 0 },
    uFlash: { value: 0 },
    uFade: { value: 0 },
    uGrain: { value: 0.055 },
    uVig: { value: 0.6 },
    uAb: { value: 0.0022 },
  },
  vertexShader:  `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader:  `
uniform sampler2D tDiffuse;
uniform float uTime, uGlitch, uInvert, uFlash, uFade, uGrain, uVig, uAb;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  float g = uGlitch;
  float fr = floor(uTime * 24.0);
  if (g > 0.001) {
    float band = floor(uv.y * 28.0);
    float r = hash(vec2(band, fr));
    if (r < g * 0.55) uv.x += (hash(vec2(band, fr + 7.0)) - 0.5) * 0.14 * g;
    if (hash(vec2(fr, 3.0)) < g * 0.3) uv.y += (hash(vec2(fr, 9.0)) - 0.5) * 0.04 * g;
  }
  vec2 d = uv - 0.5;
  float ab = uAb + g * 0.014;
  vec3 col;
  col.r = texture2D(tDiffuse, uv + d * ab).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - d * ab).b;
  col *= 0.955 + 0.045 * sin(gl_FragCoord.y * 3.14159);
  float v = smoothstep(0.95, 0.25, length(d * vec2(1.0, 1.15)));
  col *= mix(1.0 - uVig, 1.0, v);
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.31) * 113.0) - 0.5) * uGrain;
  col = mix(col, vec3(1.0) - col, uInvert);
  col = mix(col, vec3(1.0), uFlash);
  gl_FragColor = vec4(col * uFade, 1.0);
}`,
};

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
const PR = Math.min(window.devicePixelRatio || 1, 1.25);
const PR_MIN = 0.6;
let prCur = PR;
renderer.setPixelRatio(prCur);
renderer.setClearColor(0x000000, 1);

const world = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 400);
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(world, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 1.0, 0.55, 0.12);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const final = new ShaderPass(FinalShader);
composer.addPass(final);

const hud = new Hud(SCENES.map((s) => s.name), (i) => go(i));
const labels = new Labels();

const ctx = { renderer, camera };
const insts = new Array(SCENES.length).fill(null);
function ensure(i) {
  if (!insts[i]) {
    const inst = SCENES[i].build(ctx);
    inst.root.visible = false;
    world.add(inst.root);
    insts[i] = inst;
  }
  return insts[i];
}

let distMul = 1;
function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  renderer.setPixelRatio(prCur);
  renderer.setSize(W, H, false);
  composer.setPixelRatio(prCur);
  composer.setSize(W, H);
  camera.aspect = W / H;
  shared.uAspect.value = W / H;
  const r = hud.stage.getBoundingClientRect();
  const cx = r.width > 10 ? r.left + r.width / 2 : W / 2;
  const cy = r.height > 10 ? r.top + r.height / 2 : H / 2;
  camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
  labels.setBounds(r.left - 30, r.right + 30, r.top, r.bottom);
  const aspect = W / H;
  distMul = aspect < 1.5 ? Math.pow(1.5 / aspect, 0.72) : 1;
  updatePixel();
  labels.resize(W, H);
}
function updatePixel() {
  camera.updateProjectionMatrix();
  shared.uPixel.value = (window.innerHeight * prCur * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
}
window.addEventListener('resize', layout);

let cur = -1, act = null, tScene = 0, paused = false, reel = false, manualInvert = 0, elapsed = 0, fps = 60;
const DUR = 13, REEL = 2.2;
const fx = { glitch: 0, flash: 0 };
const bloomT = [1, 0.5, 0.1];
const perf = { t: 0, n: 0, hold: 2 };

function go(i) {
  const n = SCENES.length;
  i = ((i % n) + n) % n;
  if (i === cur) return;
  const def = SCENES[i];
  const inst = ensure(i);
  if (act) act.root.visible = false;
  act = inst; cur = i; tScene = 0;
  act.root.visible = true;
  act.enter && act.enter();
  const b = def.bloom || [1, 0.5, 0.1];
  bloomT[0] = b[0]; bloomT[1] = b[1]; bloomT[2] = b[2];
  fx.glitch = 1; fx.flash = 0.28;
  rig.yaw = rig.pitch = 0; rig.zoom = 1;
  shared.uIntro.value = 0;
  document.body.classList.remove('cut');
  void document.body.offsetWidth;
  document.body.classList.add('cut');
  hud.setScene(def, i, n);
  labels.set(act.labels || [], act.root, elapsed);
  const fov = def.fov || 40;
  if (camera.fov !== fov) { camera.fov = fov; updatePixel(); }
  setTimeout(() => ensure((i + 1) % n), 700);
  perf.t = 0; perf.n = 0; perf.hold = 2;
}

function adaptResolution(dt) {
  if (perf.hold > 0) { perf.hold -= dt; return; }
  perf.t += dt; perf.n++;
  if (perf.t < 2.5) return;
  const avg = perf.n / perf.t;
  perf.t = 0; perf.n = 0;
  let next = prCur;
  if (avg < 47 && prCur > PR_MIN) next = Math.max(PR_MIN, prCur - 0.1);
  else if (avg > 58.5 && prCur < PR) next = Math.min(PR, prCur + 0.05);
  if (next !== prCur) { prCur = next; layout(); perf.hold = 1; }
}

const mouse = { x: 0, y: 0, sx: 0, sy: 0, in: false, energy: 0, lastMove: -99, down: null };
const rig = { yaw: 0, pitch: 0, zoom: 1, tyaw: 0, tpitch: 0, tzoom: 1 };
const toNdc = (e) => [(e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2];

window.addEventListener('pointermove', (e) => {
  const nx = (e.clientX / window.innerWidth) * 2 - 1, ny = (e.clientY / window.innerHeight) * 2 - 1;
  const v = Math.hypot(nx - mouse.x, ny - mouse.y);
  mouse.energy = Math.min(1, mouse.energy + v * 6);
  mouse.x = nx; mouse.y = ny; mouse.in = true; mouse.lastMove = elapsed;
  const [ux, uy] = toNdc(e);
  shared.uMouse.value.set(ux, uy);
  if (mouse.down) {
    const dx = e.clientX - mouse.down.x, dy = e.clientY - mouse.down.y;
    if (Math.hypot(dx, dy) > 4) mouse.down.drag = true;
    if (mouse.down.drag) {
      rig.tyaw = clamp(mouse.down.yaw - dx * 0.006, -1.4, 1.4);
      rig.tpitch = clamp(mouse.down.pitch + dy * 0.004, -0.55, 0.65);
    }
  }
});
window.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('.tab')) return;
  mouse.down = { x: e.clientX, y: e.clientY, yaw: rig.tyaw, pitch: rig.tpitch, drag: false };
});
window.addEventListener('pointerup', (e) => {
  if (mouse.down && !mouse.down.drag && !e.target.closest('.tab')) {
    const [ux, uy] = toNdc(e);
    shared.uWaveC.value.set(ux, uy);
    shared.uWaveT.value = 0;
    fx.flash = Math.max(fx.flash, 0.06);
  }
  mouse.down = null;
});
window.addEventListener('wheel', (e) => {
  rig.tzoom = clamp(rig.tzoom * (e.deltaY > 0 ? 1.08 : 0.926), 0.5, 1.9);
  mouse.lastMove = elapsed;
}, { passive: true });
document.addEventListener('pointerleave', () => { mouse.in = false; shared.uMouse.value.set(9, 9); });
window.addEventListener('blur', () => { mouse.in = false; shared.uMouse.value.set(9, 9); });

const off = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3();
function placeCamera(dt) {
  const c = act.cam(tScene);
  const k = Math.min(1, dt * 1.8);
  mouse.sx += (mouse.x - mouse.sx) * k;
  mouse.sy += (mouse.y - mouse.sy) * k;
  const kr = Math.min(1, dt * 4);
  rig.yaw += (rig.tyaw - rig.yaw) * kr;
  rig.pitch += (rig.tpitch - rig.pitch) * kr;
  rig.zoom += (rig.tzoom - rig.zoom) * kr;

  if (!mouse.down && elapsed - mouse.lastMove > 6) {
    rig.tyaw *= 1 - dt * 0.35; rig.tpitch *= 1 - dt * 0.35; rig.tzoom += (1 - rig.tzoom) * dt * 0.35;
  }

  const entry = 1 + 0.22 * Math.pow(1 - Math.min(1, tScene / 2.4), 3);
  off.copy(c.pos).sub(c.target).multiplyScalar(distMul * entry * rig.zoom);
  off.applyAxisAngle(up, rig.yaw);
  right.crossVectors(up, off).normalize();
  off.applyAxisAngle(right, -rig.pitch);
  camera.position.copy(c.target).add(off);
  camera.up.set(0, 1, 0);
  camera.lookAt(c.target);

  const d = off.length();
  const par = (c.parallax ?? 1) * d * 0.045;
  const t = elapsed;
  const hx = (Math.sin(t * 0.53) * 0.6 + Math.sin(t * 1.37 + 1.3) * 0.25) * d * 0.006;
  const hy = (Math.sin(t * 0.71 + 2.1) * 0.5 + Math.sin(t * 1.91) * 0.2) * d * 0.005;
  camera.translateX(mouse.sx * par + hx);
  camera.translateY(-mouse.sy * par * 0.6 + hy);
  camera.lookAt(c.target);
  camera.rotateZ((c.roll || 0) + Math.sin(t * 0.37) * 0.006);
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key;
  if (k === 'ArrowRight' || k === ' ' || k === 'PageDown') go(cur + 1);
  else if (k === 'ArrowLeft' || k === 'PageUp') go(cur - 1);
  else if (/^[0-9]$/.test(k)) go(k === '0' ? 9 : +k - 1);
  else if (k === 'p' || k === 'P') paused = !paused;
  else if (k === 'r' || k === 'R') reel = !reel;
  else if (k === 'h' || k === 'H') document.body.classList.toggle('no-hud');
  else if (k === 'l' || k === 'L') document.body.classList.toggle('no-labels');
  else if (k === 'i' || k === 'I') manualInvert = manualInvert ? 0 : 1;
  else if (k === 'g' || k === 'G') fx.glitch = 1;
  hud.setMode(`${paused ? 'PAUSED' : reel ? 'REEL' : 'AUTO'} · ${reel ? REEL : DUR}s`);
});

let last = performance.now() / 1000;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  const dt = Math.min(0.05, now - last);
  last = now;
  elapsed += dt;
  fps = lerp(fps, 1 / Math.max(dt, 1e-3), 0.04);
  if (!act) return;

  const def = SCENES[cur];
  const D = reel ? REEL : def.duration || DUR;
  tScene += dt;

  const busy = !reel && (mouse.down || elapsed - mouse.lastMove < 3);
  if (!paused && !busy && tScene > D) go(cur + 1);

  shared.uTime.value = elapsed;
  shared.uIntro.value = Math.min(1, tScene / 1.8);
  shared.uWaveT.value += dt;
  mouse.energy = Math.max(0, mouse.energy - dt * 1.4);
  const lens = mouse.in ? (def.mouse ?? 0.7) * (0.45 + 0.55 * mouse.energy) : 0;
  shared.uMouseK.value += (lens - shared.uMouseK.value) * Math.min(1, dt * 6);

  adaptResolution(dt);
  act.update(tScene, dt);
  placeCamera(dt);

  fx.glitch = Math.max(0, fx.glitch - dt * 3.0);
  fx.flash = Math.max(0, fx.flash - dt * 4.5);
  const u = final.uniforms;
  const sfx = act.fx || {};
  u.uTime.value = elapsed;
  u.uGlitch.value = Math.max(fx.glitch, sfx.glitch || 0);
  u.uFlash.value = fx.flash;
  u.uInvert.value = lerp(u.uInvert.value, Math.max(sfx.invert || 0, manualInvert), Math.min(1, dt * 22));
  u.uFade.value = Math.min(1, u.uFade.value + dt * 1.2);
  const kb = Math.min(1, dt * 3);
  bloom.strength = lerp(bloom.strength, bloomT[0], kb);
  bloom.radius = lerp(bloom.radius, bloomT[1], kb);
  bloom.threshold = lerp(bloom.threshold, bloomT[2], kb);

  composer.render(dt);
  labels.update(camera, elapsed, def.accent);
  hud.tick(elapsed, dt, fps, tScene / D);
}

async function boot() {
  const log = document.getElementById('boot-log');
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'webgl2').replace(/\s*\(.*$/, '');
  hud.setGpu(gpu.toUpperCase().slice(0, 22));
  hud.setMode(`AUTO · ${DUR}s`);
  const lines = [
    `<b>signal-deck</b> · core 1.0 · cold start`,
    `teacher  ${L.teacher} · text only (visual + mtp dropped)`,
    `student  ${L.repo} · ${L.params}B · ${L.cut} layers cut`,
    `heal     LoRA r${L.lora.r} α${L.lora.alpha} + KD top-${L.topk} · ${L.steps} steps`,
    `gpu      ${gpu}`,
    'link     <b>live</b>',
  ];
  let html = '';
  for (const l of lines) {
    html += l + '\n';
    log.innerHTML = html;
    await new Promise((r) => setTimeout(r, 110));
  }
  try {
    await Promise.all([
      document.fonts.load('400 24px "JetBrains Mono"'),
      document.fonts.load('700 24px "JetBrains Mono"'),
    ]);
  } catch {  }
  layout();
  ensure(0);
  go(0);
  layout();
  requestAnimationFrame(frame);
  setTimeout(() => document.getElementById('boot').classList.add('gone'), 250);
}

window.deck = {
  go,
  pause(v) { paused = v; },

  mouse(x, y, click = false) {
    mouse.in = true; mouse.energy = 1; mouse.lastMove = elapsed;
    mouse.x = x; mouse.y = -y; shared.uMouse.value.set(x, y);
    if (click) { shared.uWaveC.value.set(x, y); shared.uWaveT.value = 0; }
  },
  get count() { return SCENES.length; },
  get fps() { return fps; },
  get pr() { return prCur; },
};

boot();
