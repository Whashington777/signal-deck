import * as THREE from 'three';
import { scr, rgba } from './hud.js';
import { clamp } from './util.js';

const v = new THREE.Vector3();
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

export class Labels {
  constructor() {
    this.layer = document.getElementById('labels');
    this.cv = document.getElementById('fx');
    this.ctx = this.cv.getContext('2d');
    this.items = [];
    this.w = 1; this.h = 1; this.dpr = 1;
    this.t0 = 0; this.lastDyn = 0;
    this.B = { l: 0, r: 1, t: 0, b: 1 };
  }

  setBounds(l, r, t, b) { this.B = { l, r, t, b }; }

  resize(w, h) {
    this.w = w; this.h = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.round(w * this.dpr);
    this.cv.height = Math.round(h * this.dpr);
  }

  set(specs, root, t) {
    this.layer.textContent = '';
    this.items = [];
    const div = (cls, parent) => { const d = document.createElement('div'); d.className = cls; parent.appendChild(d); return d; };
    specs.forEach((s, i) => {
      const el = document.createElement('div');
      el.className = `lbl ${s.kind || 'tag'}${s.cls ? ' ' + s.cls : ''}`;
      const inn = div('in', el);
      const dyn = [];
      const delay = s.delay ?? 0.3 + i * 0.055;
      if (s.title !== undefined) {
        const tEl = div('t', inn);
        if (typeof s.title === 'function') dyn.push({ el: tEl, fn: s.title });
        else scr.set(tEl, s.title, 0.45);
        if (s.kind === 'tag' || s.kind === 'pill' || s.kind === 'white' || s.kind === 'loaded' || s.kind === 'bar') tEl.style.display = 'inline';
      }
      if (s.x) {
        const x = document.createElement(s.kind === 'tag' ? 'span' : 'div');
        x.className = 'x';
        inn.appendChild(x);
        if (typeof s.x === 'function') dyn.push({ el: x, fn: s.x }); else x.textContent = s.x;
      }
      for (const [key, val] of s.rows || []) {
        const r = div('r', inn);
        const a = document.createElement('span'), b = document.createElement('span');
        a.textContent = key;
        if (typeof val === 'function') dyn.push({ el: b, fn: val }); else b.textContent = val;
        r.append(a, b);
      }
      for (const d of dyn) d.el.textContent = d.fn(0);
      this.layer.appendChild(el);
      this.items.push({ s, el, dyn, delay, obj: s.obj || root, shown: false });
    });
    this.t0 = t;
  }

  update(camera, t, accent) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    const dynTick = t - this.lastDyn > 0.3;
    if (dynTick) this.lastDyn = t;

    for (const it of this.items) {
      const s = it.s;
      const at = typeof s.at === 'function' ? s.at(t - this.t0) : s.at;
      v.copy(at).applyMatrix4(it.obj.matrixWorld).project(camera);
      const vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      const k = vis ? clamp((t - this.t0 - it.delay) / 0.4, 0, 1) : 0;
      if (k <= 0) {
        if (it.shown) { it.el.style.opacity = 0; it.shown = false; }
        continue;
      }
      if (!it.shown) it.wid = 0;
      it.shown = true;
      const e = easeOut(k);
      const sx = (v.x * 0.5 + 0.5) * this.w, sy = (-v.y * 0.5 + 0.5) * this.h;

      let ddx = s.dx ?? 40;
      if (s.align !== 'c') {
        if (!it.wid) it.wid = it.el.offsetWidth || 120;
        const reach = Math.abs(ddx) + it.wid + 8;
        const overR = sx + reach - this.B.r, overL = this.B.l - (sx - reach);
        const wantRight = ddx >= 0;
        if (!it.flip && (wantRight ? overR > 0 && overL < 0 : overL > 0 && overR < 0)) it.flip = true;
        else if (it.flip && (wantRight ? overR < -30 : overL < -30)) it.flip = false;
        if (it.flip) ddx = -ddx;
      }
      const dx = ddx * e;
      const dy = (s.dy ?? -26) * e;
      const bx = sx + dx, by = Math.min(this.B.b - 12, Math.max(this.B.t + 12, sy + dy));
      const tx = s.align === 'c' ? '-50%' : ddx < 0 ? '-100%' : '0';
      it.el.style.opacity = k;
      it.el.style.transform = `translate3d(${Math.round(bx)}px,${Math.round(by)}px,0) translate(${tx},-50%)`;

      if (s.leader !== false && (dx || dy)) {
        ctx.strokeStyle = `rgba(255,255,255,${0.55 * k})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(sx) + 0.5, Math.round(sy) + 0.5);
        if (s.elbow) { ctx.lineTo(Math.round(sx) + 0.5, Math.round(by) + 0.5); }
        ctx.lineTo(Math.round(bx) + 0.5, Math.round(by) + 0.5);
        ctx.stroke();
      }
      if (s.mark !== false) {
        ctx.fillStyle = s.markColor || accent;
        ctx.fillRect(Math.round(sx) - 2, Math.round(sy) - 2, 4, 4);
        if (s.reticle !== false) {
          ctx.strokeStyle = rgba(accent, 0.55 * k);
          const r = 6 + (1 - e) * 10;
          ctx.strokeRect(Math.round(sx - r) + 0.5, Math.round(sy - r) + 0.5, Math.round(r * 2), Math.round(r * 2));
        }
      }
      if (dynTick) for (const d of it.dyn) d.el.textContent = d.fn(t);
    }
  }
}
