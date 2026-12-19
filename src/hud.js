import { rng, pick, clamp, fmtInt, fmtComma, clock, pad } from './util.js';

const R = rng(4242);

export function rgba(hexStr, a) {
  const n = parseInt(hexStr.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const GLY = '█▓▒░<>/\\|=+*#%01';
class Scrambler {
  constructor() { this.q = new Map(); }
  set(el, text, dur = 0.45) { this.q.set(el, { text: String(text), t0: null, dur }); }
  tick(t) {
    for (const [el, j] of this.q) {
      if (j.t0 === null) j.t0 = t;
      const k = (t - j.t0) / j.dur;
      if (k >= 1) { el.textContent = j.text; this.q.delete(el); continue; }
      const n = Math.floor(j.text.length * k);
      let s = j.text.slice(0, n);
      for (let i = n; i < j.text.length; i++) s += j.text[i] === ' ' ? ' ' : GLY[(Math.random() * GLY.length) | 0];
      el.textContent = s;
    }
  }
}
export const scr = new Scrambler();

const sizes = new WeakMap();
const ro = new ResizeObserver((es) => { for (const e of es) sizes.set(e.target, [e.contentRect.width, e.contentRect.height]); });

function canvasIn(host, cls = 'chart') {
  const c = document.createElement('canvas');
  c.className = cls;
  host.appendChild(c);
  ro.observe(c);
  const ctx = c.getContext('2d');
  return {
    c, ctx,
    fit() {
      const [w, h] = sizes.get(c) || [0, 0];
      const d = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, w, h);
      return [w, h];
    },
  };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TOK = /(#[^\n]*|\/\/[^\n]*|'[^'\n]*'?|"[^"\n]*"?|\b\d+(?:\.\d+)?\b|\b(?:def|return|if|else|elif|for|in|while|const|let|await|async|import|from|class|fn|match|true|false|True|False|None|null|new|yield|with|as|not|and|or)\b)/g;
function highlight(src) {
  return src.split(TOK).map((p, i) => {
    if (!p) return '';
    if (i % 2 === 0) return esc(p);
    const c = p[0] === '#' || p.startsWith('//') ? 'c' : p[0] === '"' || p[0] === "'" ? 's' : /\d/.test(p[0]) ? 'n' : 'k';
    return `<span class="${c}">${esc(p)}</span>`;
  }).join('');
}

function addFill(pb, hud, style) {
  pb.classList.add('flex');
  const k = canvasIn(pb, 'fill');
  const n = 64;
  const a = Array.from({ length: n }, () => R());
  return (t) => {
    const [w, h] = k.fit();
    if (h < 18 || w < 30) return;
    const ctx = k.ctx;
    a.push(clamp(a[n - 1] + (R() - 0.5) * 0.28 + (0.5 - a[n - 1]) * 0.04, 0.04, 0.96));
    a.shift();
    ctx.fillStyle = 'rgba(255,255,255,.1)';
    for (let x = 0; x < w; x += 6) ctx.fillRect(x, h - (x % 36 === 0 ? 5 : 2), 1, x % 36 === 0 ? 5 : 2);
    if (style) {
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const bh = a[i] * (h - 9);
        ctx.fillStyle = i === n - 1 ? hud.acc : rgba(hud.acc, 0.12 + a[i] * 0.3);
        ctx.fillRect(Math.round(i * bw), h - 6 - bh, Math.max(1, Math.round(bw) - 1), bh);
      }
    } else {
      ctx.beginPath();
      a.forEach((y, i) => { const x = (i / (n - 1)) * w, yy = h - 6 - y * (h - 9); i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); });
      ctx.lineTo(w, h - 6); ctx.lineTo(0, h - 6);
      ctx.fillStyle = rgba(hud.acc, 0.07); ctx.fill();
      ctx.beginPath();
      a.forEach((y, i) => { const x = (i / (n - 1)) * w, yy = h - 6 - y * (h - 9); i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); });
      ctx.strokeStyle = rgba(hud.acc, 0.6); ctx.lineWidth = 1; ctx.stroke();
    }
  };
}

const KINDS = {
  bars(pb, s, hud) {
    const k = canvasIn(pb), n = s.n || 34;
    const v = Array.from({ length: n }, () => R());
    return {
      draw(t) {
        const [w, h] = k.fit(), ctx = k.ctx, bw = w / n;
        for (let i = 0; i < n; i++) v[i] = clamp(v[i] + (R() - 0.5) * 0.17 + (0.5 - v[i]) * 0.02, 0.04, 1);
        const vv = s.sorted ? v.map((x, i) => Math.exp(-i / (n * 0.16)) * (0.8 + x * 0.2)) : v;
        for (let i = 0; i < n; i++) {
          const bh = vv[i] * (h - 2);
          ctx.fillStyle = s.multi ? `hsl(${(i * 330 / n + t * 30) % 360} 88% 62%)` : vv[i] > 0.86 ? '#ffffff' : rgba(hud.acc, 0.3 + vv[i] * 0.7);
          ctx.fillRect(Math.round(i * bw), h - bh, Math.max(1, Math.round(bw * 0.62)), bh);
        }
        ctx.fillStyle = 'rgba(255,255,255,.14)';
        ctx.fillRect(0, h - 1, w, 1);
      },
    };
  },

  spark(pb, s, hud) {
    const k = canvasIn(pb), n = 90, a = [], b = [];
    let va = 0.5, vb = 0.4;
    for (let i = 0; i < n; i++) { va = clamp(va + (R() - 0.5) * 0.12, 0.05, 0.95); vb = clamp(vb + (R() - 0.5) * 0.1, 0.05, 0.95); a.push(va); b.push(vb); }
    return {
      draw() {
        const [w, h] = k.fit(), ctx = k.ctx;
        va = clamp(va + (R() - 0.5) * 0.14 + (0.55 - va) * 0.03, 0.05, 0.95);
        vb = clamp(vb + (R() - 0.5) * 0.1 + (0.35 - vb) * 0.03, 0.05, 0.95);
        a.push(va); a.shift(); b.push(vb); b.shift();
        ctx.strokeStyle = 'rgba(255,255,255,.06)';
        for (let g = 1; g < 4; g++) { ctx.beginPath(); ctx.moveTo(0, Math.round(h * g / 4) + 0.5); ctx.lineTo(w, Math.round(h * g / 4) + 0.5); ctx.stroke(); }
        const path = (arr) => { ctx.beginPath(); arr.forEach((y, i) => { const x = i / (n - 1) * w, yy = h - y * h; i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); }); };
        path(a); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fillStyle = rgba(hud.acc, 0.1); ctx.fill();
        path(b); ctx.strokeStyle = 'rgba(235,235,240,.45)'; ctx.lineWidth = 1; ctx.stroke();
        path(a); ctx.strokeStyle = hud.acc; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(w - 3, h - va * h - 2, 4, 4);
      },
    };
  },

  wave(pb, s, hud) {
    const k = canvasIn(pb);
    return {
      draw(t) {
        const [w, h] = k.fit(), ctx = k.ctx;
        const cols = [hud.acc, 'rgba(255,255,255,.8)', hud.acc2, 'rgba(255,255,255,.35)'];
        for (let L = 0; L < 4; L++) {
          ctx.beginPath();
          for (let x = 0; x <= w; x += 2) {
            const u = x / w;
            const y = h / 2 + Math.sin(u * (8 + L * 3) + t * (1.2 + L * 0.4) + L) * h * 0.22 * (1 - L * 0.12)
              + Math.sin(u * 23 + t * 2.3 + L * 2) * h * 0.06;
            x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.strokeStyle = cols[L]; ctx.lineWidth = L ? 1 : 1.4; ctx.stroke();
        }
      },
    };
  },

  hist(pb, s, hud) {
    const k = canvasIn(pb), n = s.n || 56, v = new Array(n).fill(0);
    return {
      draw(t) {
        const [w, h] = k.fit(), ctx = k.ctx;
        const c = n * 0.52 + Math.sin(t * 0.4) * n * 0.05, sg = n * 0.11;
        let peak = 0, pi = 0;
        for (let i = 0; i < n; i++) {
          const g = Math.exp(-((i - c) ** 2) / (2 * sg * sg));
          v[i] += (g * (0.8 + R() * 0.25) + R() * 0.04 - v[i]) * 0.35;
          if (v[i] > peak) { peak = v[i]; pi = i; }
        }
        const bw = w / n;
        for (let i = 0; i < n; i++) {
          const bh = v[i] * (h - 14);
          ctx.fillStyle = Math.abs(i - pi) < 2 ? hud.acc : 'rgba(235,236,240,.78)';
          ctx.fillRect(Math.round(i * bw), h - bh, Math.max(1, Math.round(bw * 0.45)), bh);
        }
        ctx.fillStyle = hud.acc;
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(s.peak ? s.peak(t) : String(Math.round(200 + peak * 60)), pi * bw, h - peak * (h - 14) - 3);
      },
    };
  },

  heat(pb, s, hud) {
    const k = canvasIn(pb), cols = s.cols || 18, rows = s.rows || 8;
    const m = Array.from({ length: cols * rows }, () => R());
    return {
      draw() {
        const [w, h] = k.fit(), ctx = k.ctx;
        for (let i = 0; i < m.length; i++) if (R() < 0.07) m[i] = clamp(m[i] + (R() - 0.5) * 0.8, 0, 1);
        const cw = w / cols, chh = h / rows;
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          const q = m[y * cols + x];
          ctx.fillStyle = q > 0.88 ? '#ffffff' : s.mono ? `rgba(220,220,225,${q * 0.7})` : rgba(hud.acc, q * 0.92);
          ctx.fillRect(Math.round(x * cw) + 1, Math.round(y * chh) + 1, Math.ceil(cw) - 2, Math.ceil(chh) - 2);
        }
      },
    };
  },

  scatter(pb, s, hud) {
    const k = canvasIn(pb);
    const P = Array.from({ length: s.n || 80 }, () => ({ x: R(), y: R() * 0.8 + 0.1, h: R() < 0.15 }));
    return {
      draw(t) {
        const [w, h] = k.fit(), ctx = k.ctx;
        ctx.strokeStyle = 'rgba(255,255,255,.07)';
        ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 3) { const u = x / w; const y = h * (0.85 - 0.6 * u * u + Math.sin(u * 6 + t) * 0.04); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = rgba(hud.acc, 0.85); ctx.stroke();
        for (const p of P) {
          p.x = (p.x + 0.0015 + (R() - 0.5) * 0.004) % 1;
          p.y = clamp(p.y + (R() - 0.5) * 0.01, 0.03, 0.97);
          ctx.fillStyle = p.h ? hud.acc : 'rgba(240,240,245,.8)';
          ctx.fillRect(p.x * w, p.y * h, p.h ? 3 : 2, p.h ? 3 : 2);
        }
      },
    };
  },

  gauge(pb, s, hud) {
    const k = canvasIn(pb);
    let v = 0.3;
    return {
      draw() {
        const [w, h] = k.fit(), ctx = k.ctx;
        v = clamp(v + (R() - 0.5) * 0.05, 0.08, 0.92);
        const r = Math.min(w * 0.42, h * 0.8), cx = w / 2, cy = h * 0.9;
        const a0 = Math.PI * 1.1, a1 = Math.PI * 1.9;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
        ctx.strokeStyle = hud.acc; ctx.beginPath(); ctx.arc(cx, cy, r, a0, a0 + (a1 - a0) * v); ctx.stroke();
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.35)';
        for (let i = 0; i <= 10; i++) {
          const a = a0 + (a1 - a0) * i / 10;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7)); ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3)); ctx.stroke();
        }
        const a = a0 + (a1 - a0) * v;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10)); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '600 10px "JetBrains Mono", monospace'; ctx.textAlign = 'center';
        ctx.fillText(v < 0.35 ? 'LOW' : v < 0.7 ? 'MED' : 'HIGH', cx, cy - r * 0.35);
        ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText(v.toFixed(2), cx, cy - r * 0.35 + 12);
      },
    };
  },

  dots(pb, s, hud) {
    const k = canvasIn(pb), rows = s.rows || 9;
    const colsData = [];
    let acc = 0;
    return {
      draw(t, dt) {
        const [w, h] = k.fit(), ctx = k.ctx;
        const pitch = Math.max(4, Math.floor(h / rows)), ncol = Math.ceil(w / pitch) + 1;
        acc += dt;
        while (colsData.length < ncol) colsData.push(Array.from({ length: rows }, () => R() < 0.4 ? (R() < 0.18 ? 2 : 1) : 0));
        if (acc > 0.09) { acc = 0; colsData.shift(); }
        for (let x = 0; x < ncol && x < colsData.length; x++) for (let y = 0; y < rows; y++) {
          const q = colsData[x][y];
          if (!q) { ctx.fillStyle = 'rgba(255,255,255,.05)'; } else ctx.fillStyle = q === 2 ? hud.acc : 'rgba(235,236,240,.85)';
          ctx.fillRect(x * pitch, y * pitch, pitch - 2, pitch - 2);
        }
      },
    };
  },

  orbit(pb, s, hud) {
    const k = canvasIn(pb);
    const D = Array.from({ length: 14 }, () => ({ a: R() * 6.28, r: 0.45 + R() * 0.5, s: (R() - 0.5) * 0.6 }));
    return {
      draw(t) {
        const [w, h] = k.fit(), ctx = k.ctx, cx = w / 2, cy = h / 2, R0 = Math.min(w, h) * 0.45;
        ctx.strokeStyle = 'rgba(255,255,255,.12)';
        ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, R0 * 0.55, 0, 7); ctx.stroke();
        const pts = D.map((d) => [cx + Math.cos(d.a + t * d.s) * R0 * d.r, cy + Math.sin(d.a + t * d.s) * R0 * d.r]);
        ctx.strokeStyle = rgba(hud.acc, 0.5);
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) { const j = (i * 5) % pts.length; ctx.moveTo(...pts[i]); ctx.lineTo(...pts[j]); }
        ctx.stroke();
        pts.forEach((p, i) => { ctx.fillStyle = i % 4 ? '#ddd' : hud.acc; ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3); });
        ctx.strokeStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath(); ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 5, cy); ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy + 5); ctx.stroke();
      },
    };
  },

  kv(pb, s, hud) {
    const rows = s.rows.map(([key, val]) => {
      const r = document.createElement('div');
      r.className = 'kvr' + (s.hl && s.hl.includes(key) ? ' hl' : '');
      const a = document.createElement('span'), b = document.createElement('span');
      a.textContent = key;
      b.textContent = typeof val === 'function' ? val(0) : val;
      r.append(a, b); pb.appendChild(r);
      return { b, val };
    });
    let last = 0;
    const fill = addFill(pb, hud, s.title.length % 2);
    return {
      draw: fill,
      tick(t) {
        if (t - last < 0.35) return;
        last = t;
        for (const r of rows) if (typeof r.val === 'function' && R() < 0.7) r.b.textContent = r.val(t);
      },
    };
  },

  meters(pb, s, hud) {
    const rows = s.items.map((name, i) => {
      const r = document.createElement('div');
      r.className = 'mtr';
      r.innerHTML = `<span class="mn"></span><span class="mt"><i${i % 3 === 2 ? ' class="w"' : ''}></i></span><span class="mv"></span>`;
      r.querySelector('.mn').textContent = name;
      pb.appendChild(r);
      return { bar: r.querySelector('i'), val: r.querySelector('.mv') };
    });
    let last = -1;
    const fill = addFill(pb, hud, (s.title.length + 1) % 2);
    return {
      draw: fill,
      tick(t) {
        if (t - last < 0.7) return;
        last = t;
        for (const r of rows) {
          if (R() < 0.45 && last > 0) continue;
          const v = 0.12 + R() * 0.86;
          r.bar.style.width = (v * 100).toFixed(1) + '%';
          r.val.textContent = s.fmt === 'pct' ? Math.round(v * 100) + '%' : s.fmt === 'usd' ? '$' + (v * 4).toFixed(2) : v.toFixed(2);
        }
      },
    };
  },

  log(pb, s) {
    const box = document.createElement('div');
    box.className = 'log';
    pb.appendChild(box);
    let next = 0, clk = 36000 + Math.floor(R() * 40000);
    const push = (t) => {
      const raw = pick(R, s.pool);
      const line = typeof raw === 'function' ? raw(t) : raw;
      const [tag, msg] = line.includes('|') ? line.split('|') : ['', line];
      clk += 1 + Math.floor(R() * 4);
      const d = document.createElement('div');
      const cls = /err|fail|block|deny|drop/.test(tag) ? ' r' : /ok|pass|done|ship|load/.test(tag) ? ' g' : '';
      d.innerHTML = `<span class="ts">${clock(clk)}</span> ${tag ? `<span class="tg${cls}">[${esc(tag)}]</span> ` : ''}`;
      d.appendChild(document.createTextNode(msg));
      box.appendChild(d);
      while (box.childElementCount > 28) box.firstChild.remove();
    };
    for (let i = 0; i < 12; i++) push(-(12 - i) * 1.3);
    return {
      tick(t) {
        if (t < next) return;
        next = t + (s.every ?? 0.22 + R() * 0.8);
        push(t);
      },
    };
  },

  code(pb, s) {
    const pre = document.createElement('div');
    pre.className = 'code';
    pb.appendChild(pre);
    const src = s.code.replace(/^\n/, '');
    let n = 0, shown = -1, hold = 0;
    return {
      tick(t, dt) {
        if (n >= src.length) {
          hold += dt;
          if (hold > 3.2) { n = 0; hold = 0; }
        } else n = Math.min(src.length, n + dt * (s.cps || 60));
        const c = Math.floor(n);
        if (c === shown) return;
        shown = c;
        pre.innerHTML = highlight(src.slice(0, c)) + '<span class="cur"> </span>';

        const lines = src.slice(0, c).split('\n').length;
        const fit = Math.max(1, Math.floor(pre.clientHeight / 15));
        pre.scrollTop = Math.max(0, (lines - fit) * 15 + 6);
      },
    };
  },

  big(pb, s) {
    pb.innerHTML = '<div class="big"><div class="bv"></div><div class="bs"></div></div>';
    const bv = pb.querySelector('.bv'), bs = pb.querySelector('.bs');
    bs.textContent = s.sub || '';
    let last = -1;
    return {
      tick(t) {
        if (t - last < 0.25) return;
        last = t;
        bv.textContent = typeof s.value === 'function' ? s.value(t) : s.value;
      },
    };
  },

  status(pb, s, hud) {
    const ST = ['ok', 'ok', 'ok', 'run', 'run', 'bad', 'idle'];
    const LBL = { ok: s.ok || 'done', run: 'run', bad: s.bad || 'fail', idle: 'idle' };
    const rows = s.items.map(([name, val]) => {
      const r = document.createElement('div');
      r.className = 'st';
      r.innerHTML = '<span class="chip"></span><span class="sn"></span><span class="sv"></span>';
      r.querySelector('.sn').textContent = name;
      const o = { chip: r.querySelector('.chip'), sv: r.querySelector('.sv'), val };
      pb.appendChild(r);
      return o;
    });
    const set = (o, t = 0) => {
      const st = s.states ? s.states[rows.indexOf(o)] : pick(R, ST);
      o.chip.className = 'chip ' + st;
      o.chip.textContent = LBL[st];
      o.sv.textContent = typeof o.val === 'function' ? o.val(t) : o.val || '';
    };
    rows.forEach((o) => set(o));
    let last = 0;
    const fill = addFill(pb, hud, s.title.length % 2);
    return {
      draw: fill,
      tick(t) {
        if (t - last < 0.6) return;
        last = t;
        if (s.states) rows.forEach((o) => { if (typeof o.val === 'function') o.sv.textContent = o.val(t); });
        else set(pick(R, rows), t);
      },
    };
  },
};

function kpiValue(s, st, t) {
  const j = (R() - 0.5) * 2;
  switch (s.k) {
    case 'count': st.v += (s.rate ?? 1) * (0.4 + R() * 1.2) * 0.2; return s.comma ? fmtComma(st.v) : fmtInt(st.v);
    case 'ms': st.v = (s.v + j * (s.j ?? 20)); return `~${Math.round(st.v)}<small>ms</small>`;
    case 'usd': st.v = s.v + j * (s.j ?? 0.02); return `$${Math.max(0, st.v).toFixed(s.d ?? 2)}`;
    case 'ratio': st.v = clamp(s.v + j * (s.j ?? 0.02), 0, 1); return st.v.toFixed(2);
    case 'pct': st.v = clamp(s.v + j * (s.j ?? 0.6), 0, 100); return `${st.v.toFixed(1)}<small>%</small>`;
    case 'frac': return `${s.v}<small>/${s.of}</small>`;
    case 'fn': return s.fn(t);
    default: return s.v;
  }
}

export class Hud {
  constructor(names, onTab) {
    this.el = document.getElementById('hud');
    this.acc = '#38e8ff';
    this.acc2 = '#ff6a3d';
    this.panels = [];
    this.kpis = [];
    this.lastDraw = 0;
    this.lastKpi = 0;
    this.cmd = { text: '', n: 0, el: null };
    const rays = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2, l = i % 2 ? 6.2 : 9.5;
      return `<line x1="${(Math.cos(a) * 1.8).toFixed(2)}" y1="${(Math.sin(a) * 1.8).toFixed(2)}" x2="${(Math.cos(a) * l).toFixed(2)}" y2="${(Math.sin(a) * l).toFixed(2)}"/>`;
    }).join('');
    this.el.innerHTML = `
      <header class="head">
        <div class="brand">
          <svg class="mark" viewBox="-12 -12 24 24">${rays}</svg>
          <div><div class="ttl"><span class="app">SIGNAL DECK</span><span class="chip">CORE 1.0</span><span class="sep">/</span><span class="scn" id="h-title"></span></div>
          <div class="sub" id="h-sub"></div></div>
        </div>
        <div class="kpis" id="h-kpis"></div>
        <div class="meta">
          <span><span class="live">●</span> <b>LIVE</b></span><span id="h-idx"></span>
          <span id="h-clock"></span><span id="h-fps"></span>
          <span id="h-mode"></span><span id="h-gpu"></span>
        </div>
      </header>
      <nav class="tabs" id="h-tabs"></nav>
      <section class="col left" id="h-left"></section>
      <div id="stage"></div>
      <section class="col right" id="h-right"></section>
      <section class="bottom" id="h-bottom"></section>
      <footer class="cmd"><span class="pr">▸</span><span id="h-cmd"></span><span class="cur">▌</span>
        <span class="hint">drag orbit · wheel zoom · click pulse · ← → scenes · P pause · R reel · H hud · F fullscreen</span></footer>`;
    const $ = (id) => this.el.querySelector('#' + id);
    Object.assign(this, {
      $title: $('h-title'), $sub: $('h-sub'), $kpis: $('h-kpis'), $idx: $('h-idx'), $clock: $('h-clock'),
      $fps: $('h-fps'), $mode: $('h-mode'), $gpu: $('h-gpu'), $tabs: $('h-tabs'), $left: $('h-left'),
      $right: $('h-right'), $bottom: $('h-bottom'), $cmd: $('h-cmd'), stage: $('stage'),
    });
    this.$tabs.innerHTML = names.map((n, i) => `<div class="tab" data-i="${i}"><span class="n">${pad(i + 1)}</span>${n}</div>`).join('') + '<div class="prog"><i></i></div>';
    this.$prog = this.$tabs.querySelector('.prog i');
    this.$tabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.tab');
      if (tab) onTab(+tab.dataset.i);
    });
  }

  setGpu(name) { this.$gpu.textContent = name; }
  setMode(txt) { this.$mode.textContent = txt; }

  setScene(def, i, n) {
    const root = document.documentElement.style;
    this.acc = def.accent;
    this.acc2 = def.accent2 || '#ffffff';
    root.setProperty('--acc', this.acc);
    root.setProperty('--acc2', this.acc2);
    scr.set(this.$title, def.title, 0.5);
    scr.set(this.$sub, def.sub, 0.6);
    this.$idx.textContent = `${pad(i + 1)} / ${pad(n)}`;
    this.$tabs.querySelectorAll('.tab').forEach((t, k) => t.classList.toggle('on', k === i));

    const hud = def.hud || {};
    this.$kpis.textContent = '';
    this.kpis = (hud.kpis || []).slice(0, 4).map((s) => {
      const el = document.createElement('div');
      el.className = 'kpi' + (s.hot ? ' hot' : '');
      el.innerHTML = '<div class="kl"></div><div class="kv"></div>';
      el.querySelector('.kl').textContent = s.l;
      const cv = canvasIn(el, 'ks');
      this.$kpis.appendChild(el);
      const st = { v: s.v ?? 0, hist: Array.from({ length: 40 }, () => 0.5) };
      return { s, el, kv: el.querySelector('.kv'), cv, st };
    });

    for (const host of [this.$left, this.$right, this.$bottom]) host.textContent = '';
    this.panels = [];
    let num = 1, nb = 0;
    for (const spec of hud.panels || []) {
      const el = document.createElement('div');
      el.className = 'panel';
      el.style.animationDelay = `${0.04 + num * 0.045}s`;
      el.innerHTML = '<div class="ph"><span class="pt"><b></b><span class="tt"></span></span><span class="pm"></span></div><div class="pb"></div>';
      el.querySelector('b').textContent = pad(num) + ' /';
      el.querySelector('.pm').textContent = spec.meta || '';
      scr.set(el.querySelector('.tt'), spec.title.toUpperCase(), 0.5 + num * 0.03);
      const host = spec.slot === 'L' ? this.$left : spec.slot === 'R' ? this.$right : this.$bottom;
      if (host === this.$bottom) nb++;
      host.appendChild(el);
      const p = KINDS[spec.t](el.querySelector('.pb'), spec, this);
      this.panels.push(p);
      num++;
    }
    this.$bottom.style.setProperty('--bn', Math.max(1, nb));
    this.cmd = { text: def.cmd || `deck run ${def.id} --live`, n: 0 };
    this.$cmd.textContent = '';
  }

  tick(t, dt, fps, prog) {
    scr.tick(t);
    for (const p of this.panels) p.tick && p.tick(t, dt);

    if (t - this.lastDraw > 0.05) {
      const ddt = t - this.lastDraw;
      this.lastDraw = t;
      for (const p of this.panels) p.draw && p.draw(t, ddt);
      for (const k of this.kpis) {
        const [w, h] = k.cv.fit(), ctx = k.cv.ctx;
        k.st.hist.push(clamp(k.st.hist[k.st.hist.length - 1] + (R() - 0.5) * 0.3, 0.05, 0.95));
        k.st.hist.shift();
        ctx.beginPath();
        k.st.hist.forEach((y, i) => { const x = i / 39 * w, yy = h - y * h; i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); });
        ctx.strokeStyle = k.s.hot ? this.acc : 'rgba(255,255,255,.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    if (t - this.lastKpi > 0.2) {
      this.lastKpi = t;
      for (const k of this.kpis) k.kv.innerHTML = kpiValue(k.s, k.st, t);
      this.$clock.textContent = clock(t);
      this.$fps.textContent = `${Math.round(fps)}FPS`;
    }
    this.$prog.style.width = `${(clamp(prog, 0, 1) * 100).toFixed(2)}%`;

    if (this.cmd.n < this.cmd.text.length) {
      this.cmd.n = Math.min(this.cmd.text.length, this.cmd.n + dt * 38);
      this.$cmd.textContent = ' ' + this.cmd.text.slice(0, Math.floor(this.cmd.n));
    }
  }
}
