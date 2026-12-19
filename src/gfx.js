import * as THREE from 'three';
import { gauss } from './util.js';

export const shared = {
  uTime: { value: 0 },
  uPixel: { value: 600 },
  uIntro: { value: 1 },
  uMouse: { value: new THREE.Vector2(9, 9) },
  uMouseK: { value: 0 },
  uAspect: { value: 1 },
  uWaveC: { value: new THREE.Vector2(0, 0) },
  uWaveT: { value: 9 },
};

const sharedUniforms = () => ({
  uTime: shared.uTime, uIntro: shared.uIntro, uMouse: shared.uMouse, uMouseK: shared.uMouseK,
  uAspect: shared.uAspect, uWaveC: shared.uWaveC, uWaveT: shared.uWaveT,
});

const COMMON =  `
uniform float uTime; uniform float uIntro;
uniform vec2 uMouse; uniform float uMouseK; uniform float uAspect;
uniform vec2 uWaveC; uniform float uWaveT;
float vMouseF;
vec4 screenFx(vec4 cp) {
  vec2 ndc = cp.xy / cp.w;
  vec2 dd = (uMouse - ndc) * vec2(uAspect, 1.0);
  float f = exp(-dot(dd, dd) * 20.0) * uMouseK;
  ndc += (uMouse - ndc) * f * 0.2;
  vec2 wd = (ndc - uWaveC) * vec2(uAspect, 1.0);
  float wl = length(wd) + 1e-5;
  float ring = exp(-pow((wl - uWaveT * 1.8) * 13.0, 2.0)) * clamp(1.0 - uWaveT / 1.4, 0.0, 1.0);
  ndc += (wd / wl) / vec2(uAspect, 1.0) * ring * 0.05;
  vMouseF = f * 0.8 + ring * 0.9;
  cp.xy = ndc * cp.w;
  return cp;
}`;

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = (hex) => new THREE.Color(hex);

export function cubic(p0, p1, p2, p3, n) {
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), it = 1 - t;
    const a = it * it * it, b = 3 * it * it * t, c = 3 * it * t * t, d = t * t * t;
    out[i] = new THREE.Vector3(
      a * p0.x + b * p1.x + c * p2.x + d * p3.x,
      a * p0.y + b * p1.y + c * p2.y + d * p3.y,
      a * p0.z + b * p1.z + c * p2.z + d * p3.z,
    );
  }
  return out;
}

export function quad(p0, p1, p2, n) {
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), it = 1 - t;
    out[i] = new THREE.Vector3(
      it * it * p0.x + 2 * it * t * p1.x + t * t * p2.x,
      it * it * p0.y + 2 * it * t * p1.y + t * t * p2.y,
      it * it * p0.z + 2 * it * t * p1.z + t * t * p2.z,
    );
  }
  return out;
}

export const rvec = (r, s = 1) => new THREE.Vector3(gauss(r) * s, gauss(r) * s, gauss(r) * s);

export function bundle(r, p0, c1, c2, p3, { count = 8, spread = 0.2, n = 24, color, alpha = 1, light = 0.12 } = {}) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const pts = cubic(p0, c1.clone().add(rvec(r, spread)), c2.clone().add(rvec(r, spread)), p3, n);
    out.push({ pts, color: color.clone().offsetHSL(0, 0, (r() - 0.5) * light), alpha: alpha * (0.45 + r() * 0.55), seed: r() });
  }
  return out;
}

export function makeLines(strands, o = {}) {
  let segs = 0;
  for (const s of strands) segs += s.pts.length - 1;
  const P = new Float32Array(segs * 6), T = new Float32Array(segs * 2), S = new Float32Array(segs * 2);
  const Cc = new Float32Array(segs * 6), A = new Float32Array(segs * 2);
  let v = 0;
  for (const s of strands) {
    const n = s.pts.length, c = s.color, al = s.alpha ?? 1, sd = s.seed ?? Math.random();
    for (let i = 0; i < n - 1; i++) {
      for (let e = 0; e < 2; e++) {
        const j = i + e, p = s.pts[j];
        P[v * 3] = p.x; P[v * 3 + 1] = p.y; P[v * 3 + 2] = p.z;
        Cc[v * 3] = c.r; Cc[v * 3 + 1] = c.g; Cc[v * 3 + 2] = c.b;
        T[v] = j / (n - 1); S[v] = sd; A[v] = al;
        v++;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('aT', new THREE.BufferAttribute(T, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(S, 1));
  geo.setAttribute('aCol', new THREE.BufferAttribute(Cc, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(A, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms(),
      uBase: { value: o.base ?? 0.3 },
      uPulse: { value: o.pulse ?? 1.0 },
      uSpeed: { value: o.speed ?? 0.3 },
      uFreq: { value: o.freq ?? 1 },
      uLen: { value: o.len ?? 0.2 },
      uOpacity: { value: o.opacity ?? 1 },
      uFogNear: { value: o.fogNear ?? 1000 },
      uFogFar: { value: o.fogFar ?? 2000 },
      uWave: { value: o.wave ?? 0 },
      uWaveAxis: { value: o.waveAxis ?? new THREE.Vector3(0, 1, 0) },
      uGrow: { value: o.grow ?? 1 },
      ...(o.uniforms || {}),
    },
    vertexShader:  `
attribute float aT; attribute float aSeed; attribute vec3 aCol; attribute float aAlpha;
uniform float uWave; uniform vec3 uWaveAxis;
${COMMON}
${o.head || ''}
varying float vT; varying float vSeed; varying vec3 vCol; varying float vA; varying float vDepth; varying float vMouse;
void main() {
  vT = aT; vSeed = aSeed; vCol = aCol; vA = aAlpha;
  vec3 p = position;
  p += uWaveAxis * sin(uTime * 0.9 + aSeed * 6.2831 + aT * 3.0) * uWave * sin(aT * 3.14159);
  ${o.motion || ''}
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDepth = -mv.z;
  gl_Position = screenFx(projectionMatrix * mv);
  vMouse = vMouseF;
}`,
    fragmentShader:  `
uniform float uTime; uniform float uIntro; uniform float uBase; uniform float uPulse; uniform float uSpeed;
uniform float uFreq; uniform float uLen; uniform float uOpacity; uniform float uFogNear; uniform float uFogFar; uniform float uGrow;
${o.fhead || ''}
varying float vT; varying float vSeed; varying vec3 vCol; varying float vA; varying float vDepth; varying float vMouse;
void main() {
  float ph = fract(vT * uFreq - uTime * uSpeed * (0.55 + vSeed * 0.9) + vSeed * 17.0);
  float head = smoothstep(1.0 - uLen, 1.0, ph);
  float pulse = head * head * head;
  float g = uIntro * 1.35 - vSeed * 0.35;
  float grow = mix(1.0, smoothstep(vT, vT + 0.04, g), uGrow);
  float front = uGrow * exp(-pow((g - vT) * 28.0, 2.0)) * step(uIntro, 0.999);
  float mask = 1.0;
  ${o.frag || ''}
  float fog = 1.0 - smoothstep(uFogNear, uFogFar, vDepth);
  float a = vA * (uBase + uPulse * pulse + front * 1.5) * fog * uOpacity * grow * mask * (1.0 + vMouse * 1.1);
  gl_FragColor = vec4(vCol * (1.0 + pulse * 1.6 + vMouse * 0.7 + front * 2.0), a);
}`,
    transparent: true,
    depthWrite: false,
    blending: o.blending ?? THREE.AdditiveBlending,
  });
  const m = new THREE.LineSegments(geo, mat);
  m.frustumCulled = false;
  return m;
}

export function makeRunners(strands, o = {}) {
  const rows = strands.length;
  let W = 2;
  for (const s of strands) W = Math.max(W, s.pts.length);
  const data = new Float32Array(W * rows * 4);
  strands.forEach((s, row) => {
    const sd = s.seed ?? 0;
    for (let i = 0; i < W; i++) {
      const p = s.pts[Math.min(i, s.pts.length - 1)], k = (row * W + i) * 4;
      data[k] = p.x; data[k + 1] = p.y; data[k + 2] = p.z; data[k + 3] = sd;
    }
  });
  const tex = new THREE.DataTexture(data, W, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;

  const rnd = o.rng || Math.random;
  const count = o.count ?? rows, trail = o.trail ?? 5, n = count * trail;
  const aRow = new Float32Array(n), aN = new Float32Array(n), aPh = new Float32Array(n), aSpd = new Float32Array(n);
  const aTr = new Float32Array(n), aCol = new Float32Array(n * 3);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(rnd() * rows), s = strands[row];
    const ph = rnd(), spd = (o.speed ?? 0.25) * (0.55 + rnd() * 0.9) * (o.reverse ? -1 : 1);
    const c = (o.color || s.color).clone().multiplyScalar(o.boost ?? 1.8);
    for (let k = 0; k < trail; k++) {
      const j = i * trail + k;
      aRow[j] = row; aN[j] = s.pts.length; aPh[j] = ph; aSpd[j] = spd; aTr[j] = k;
      aCol[j * 3] = c.r; aCol[j * 3 + 1] = c.g; aCol[j * 3 + 2] = c.b;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aRow', new THREE.BufferAttribute(aRow, 1));
  geo.setAttribute('aN', new THREE.BufferAttribute(aN, 1));
  geo.setAttribute('aPh', new THREE.BufferAttribute(aPh, 1));
  geo.setAttribute('aSpd', new THREE.BufferAttribute(aSpd, 1));
  geo.setAttribute('aTr', new THREE.BufferAttribute(aTr, 1));
  geo.setAttribute('aCol', new THREE.BufferAttribute(aCol, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms(),
      uPixel: shared.uPixel,
      uPath: { value: tex },
      uSize: { value: o.size ?? 0.05 },
      uGap: { value: o.gap ?? 0.012 },
      uOpacity: { value: o.opacity ?? 1 },
      uWave: { value: o.wave ?? 0 },
      uWaveAxis: { value: o.waveAxis ?? new THREE.Vector3(0, 1, 0) },
      ...(o.uniforms || {}),
    },
    vertexShader:  `
attribute float aRow; attribute float aN; attribute float aPh; attribute float aSpd; attribute float aTr; attribute vec3 aCol;
uniform sampler2D uPath; uniform float uPixel; uniform float uSize; uniform float uGap; uniform float uOpacity;
uniform float uWave; uniform vec3 uWaveAxis;
${COMMON}
${o.head || ''}
varying vec3 vCol; varying float vA;
void main() {
  float dir = aSpd < 0.0 ? -1.0 : 1.0;
  float aT = fract(aPh + uTime * aSpd - aTr * uGap * dir);
  float f = aT * (aN - 1.0);
  float i0 = floor(f);
  vec4 A = texelFetch(uPath, ivec2(int(i0), int(aRow)), 0);
  vec4 B = texelFetch(uPath, ivec2(int(min(i0 + 1.0, aN - 1.0)), int(aRow)), 0);
  vec3 p = mix(A.xyz, B.xyz, f - i0);
  float aSeed = A.w;
  p += uWaveAxis * sin(uTime * 0.9 + aSeed * 6.2831 + aT * 3.0) * uWave * sin(aT * 3.14159);
  ${o.motion || ''}
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = screenFx(projectionMatrix * mv);
  float tail = 1.0 - aTr / ${trail.toFixed(1)};
  float ps = uSize * uPixel / max(-mv.z, 0.001) * (0.3 + 0.7 * tail) * (1.0 + vMouseF * 0.6);
  float ends = smoothstep(0.0, 0.06, aT) * smoothstep(1.0, 0.94, aT);
  vA = tail * tail * ends * clamp(ps, 0.0, 1.0) * uOpacity * smoothstep(0.25, 0.9, uIntro) * (1.0 + vMouseF * 0.8);
  gl_PointSize = max(ps, 1.0);
  vCol = aCol;
}`,
    fragmentShader:  `
uniform float uOpacity;
varying vec3 vCol; varying float vA;
void main() {
  vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float a = exp(-d * d * 22.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCol, a * vA);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

const SHAPES = {
  soft: 'float a = smoothstep(0.5, 0.12, d);',
  hard: 'float a = smoothstep(0.5, 0.38, d);',
  ring: 'float a = smoothstep(0.5, 0.42, d) * smoothstep(0.25, 0.33, d) + smoothstep(0.16, 0.04, d);',
  square: 'float a = step(max(abs(c.x), abs(c.y)), 0.4);',
  glow: 'float a = exp(-d * d * 28.0) + smoothstep(0.5, 0.0, d) * 0.25;',
};

export class Cloud {
  constructor(cap) {
    this.n = 0;
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.seed = new Float32Array(cap);
  }
  add(x, y, z, c, s, sd = Math.random()) {
    if (this.n >= this.size.length) return -1;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
    this.size[i] = s; this.seed[i] = sd;
    return i;
  }
}

export function makePoints(cloud, o = {}) {
  const n = cloud.n;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(cloud.pos.subarray(0, n * 3), 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(cloud.col.subarray(0, n * 3), 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(cloud.size.subarray(0, n), 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(cloud.seed.subarray(0, n), 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms(),
      uPixel: shared.uPixel,
      uSize: { value: o.size ?? 1 },
      uOpacity: { value: o.opacity ?? 1 },
      uTwinkle: { value: o.twinkle ?? 0.3 },
      uFogNear: { value: o.fogNear ?? 1000 },
      uFogFar: { value: o.fogFar ?? 2000 },
      uScatter: { value: o.scatter ?? 2.5 },
      ...(o.uniforms || {}),
    },
    vertexShader:  `
attribute vec3 aCol; attribute float aSize; attribute float aSeed;
uniform float uPixel; uniform float uSize; uniform float uTwinkle; uniform float uFogNear; uniform float uFogFar; uniform float uScatter;
${COMMON}
${o.head || ''}
varying vec3 vCol; varying float vA;
void main() {
  vec3 p = position; vec3 col = aCol; float alpha = 1.0; float size = aSize;
  ${o.motion || ''}
  float k = 1.0 - uIntro;
  vec3 h = vec3(fract(aSeed * 91.7), fract(aSeed * 37.3 + 0.3), fract(aSeed * 53.1 + 0.7)) - 0.5;
  p += h * uScatter * k * k;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = screenFx(projectionMatrix * mv);
  float ps = uSize * size * uPixel / max(-mv.z, 0.001) * (1.0 + vMouseF * 0.6);
  float tw = 1.0 - uTwinkle + uTwinkle * (0.5 + 0.5 * sin(uTime * (0.6 + aSeed * 2.4) + aSeed * 61.0));
  float fog = 1.0 - smoothstep(uFogNear, uFogFar, -mv.z);
  vA = alpha * tw * fog * clamp(ps, 0.0, 1.0) * (1.0 + vMouseF * 0.9) * (1.0 - k * k * 0.6);
  gl_PointSize = max(ps, 1.0);
  vCol = col * (1.0 + vMouseF * 0.4);
}`,
    fragmentShader:  `
uniform float uOpacity;
varying vec3 vCol; varying float vA;
void main() {
  vec2 c = gl_PointCoord - 0.5; float d = length(c);
  ${SHAPES[o.shape || 'soft']}
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol, a * vA * uOpacity);
}`,
    transparent: true,
    depthWrite: false,
    blending: o.blending ?? THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export function makeSegs(arr, color = 0xffffff, opacity = 0.3) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const m = new THREE.LineSegments(geo, mat);
  m.frustumCulled = false;
  return m;
}

export function segStrands(arr, color, alpha = 1) {
  const out = [];
  for (let i = 0; i < arr.length; i += 6) out.push({ pts: [V(arr[i], arr[i + 1], arr[i + 2]), V(arr[i + 3], arr[i + 4], arr[i + 5])], color, alpha, seed: (i / 6 * 0.618) % 1 });
  return out;
}

export const ease = {
  outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};
