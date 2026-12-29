// The seabed: a small canvas scaled up. A coordinate plane is raked into the sand.
import { BAYER, hex } from './sprites.js';
const RAMP = ['#060a20', '#0b1438', '#112252', '#19376f', '#24538a', '#3a769f', '#5f9bb0', '#93c1bd'].map(hex);
const still = matchMedia('(prefers-reduced-motion: reduce)');
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const css = (i) => `rgb(${RAMP[i]})`;

export class Water {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.heat = 0; this.want = 0; this.shock = null; this.last = 0; this.size(); addEventListener('resize', () => this.size()); }
  size() {
    const w = innerWidth, h = Math.max(innerHeight, w < 700 ? screen.height : 0), S = w < 700 ? 3 : 4, key = w + 'x' + h;
    if (key === this.key) return; this.key = key; this.S = S; this.W = Math.ceil(w / S); this.H = Math.ceil(h / S);
    this.cv.width = this.W; this.cv.height = this.H; this.cv.style.width = this.W * S + 'px'; this.cv.style.height = this.H * S + 'px'; this.paint(); this.last = 0;
  }
  paint() {
    seed = 7; const { W, H } = this, b = (this.base = document.createElement('canvas')); b.width = W; b.height = H; const c = b.getContext('2d'), im = c.createImageData(W, H), d = im.data;
    const mid = W / 2, top = Math.round(H * .17), edge = (x) => top + ((x - mid) / mid) ** 2 * H * .1; this.edge = edge;
    const vy = top - H * .35;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const e = edge(x), k = BAYER[(y & 3) * 4 + (x & 3)]; let v;
      if (y < e) { v = 4.3 - y / Math.max(1, e) * 1.7; const s = (x + y * .55) / W; for (const [a, w] of [[.2, .06], [.42, .03], [.62, .09], [.86, .04]]) if (s > a && s < a + w) v += .9 * (1 - y / (e * 1.25)); }
      else {
        const nx = (x - mid) / (W * .62), ny = (y - H * .5) / (H * .66), r = nx * nx + ny * ny;
        v = 5.5 - r * 4.4 + Math.sin(y * .55 + Math.sin(x * .045) * 2.6 + x * .05) * .32 + (rnd() < .05 ? -1 : 0);
        // the plane: rows spread out toward us, columns fan from a point above
        const z = (y - vy) / (H - vy), col = (x - mid) / z / 26, row = 9.5 / z, fc = Math.abs(col - Math.round(col)) * z * 26, fr = Math.abs(row - Math.round(row)) * z * z * (H - vy) / 9.5;
        if (fc < .5 || fr < .5) v += (Math.round(col) === 0 && fc < .5) || (Math.round(row) === 15 && fr < .5) ? .95 : .5;
      }
      const q = RAMP[Math.max(0, Math.min(7, Math.round(v + k * .95)))], i = (y * W + x) * 4; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
    const rock = (x, y, r, lift = 0) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const f = i * i + j * j * 1.5; if (f > r * r) continue; const v = 2.3 + lift - (i * .7 + j * 1.3) / r * 1.3 + BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] * .8 - (f > (r - 1.3) ** 2 ? 1.6 : 0); c.fillStyle = css(Math.max(0, Math.min(5, Math.round(v)))); c.fillRect(x + i, y + j, 1, 1); } };
    const tube = (x, y, w, h, main, dark) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { c.fillStyle = i === 0 || i === w - 1 ? css(0) : i > w * .6 ? dark : (i + j * 3) % 7 === 0 ? dark : main; c.fillRect(x + i, y - j, 1, 1); } c.fillStyle = main; c.fillRect(x - 1, y - h - 1, w + 2, 3); c.fillStyle = css(0); c.fillRect(x + 1, y - h - 1, w - 2, 2); };
    const fan = (x, y, n, col, dark) => { const grow = (px, py, a, l) => { for (let i = 0; i < l; i++) { c.fillStyle = i % 3 ? col : dark; c.fillRect(Math.round(px), Math.round(py), l > 6 ? 2 : 1, 1); px += Math.cos(a); py += Math.sin(a); } if (l > 3) { grow(px, py, a - .5, l * .68); grow(px, py, a + .45, l * .68); } }; grow(x, y, -Math.PI / 2, n); };
    for (let x = -4; x < W + 6; x += 4 + Math.floor(rnd() * 5)) rock(x, Math.round(edge(x)) + 1, 3 + Math.floor(rnd() * 4), -.4);
    const big = Math.max(.6, Math.min(1, W / 300)), side = (s) => (v) => Math.round(s ? W - 1 - v * big : v * big);
    for (const s of [0, 1]) {
      const X = side(s);
      fan(X(34), H - 14, 13 * big, '#ff6f91', '#b03a72'); fan(X(12), H * .72, 11 * big, '#ffa552', '#c2603a');
      for (let i = 0; i < 26; i++) { const a = i / 26; rock(X(Math.pow(rnd(), 1.4) * 58 * (1 - a * .4) - 3), Math.round(H - 2 - a * H * .34 + rnd() * 6), Math.round((5 + rnd() * 9) * big), .1 - rnd() * .8); }
      tube(X(20) - 4, Math.round(H * .8), 8, Math.round(20 * big), '#8f6bd8', '#573a9c'); tube(X(9) - 4, Math.round(H * .84), 7, Math.round(13 * big), '#8f6bd8', '#573a9c');
      for (let i = 0; i < 9; i++) { c.fillStyle = ['#7df0e0', '#ff9ac0', '#ffe27a'][i % 3]; c.fillRect(X(rnd() * 46), Math.round(H - 4 - rnd() * H * .25), 1, 1); }
    }
    this.kelp = [];
    for (let i = 0; i < W / 11; i++) { const x = rnd() * W; this.kelp.push({ x, y: edge(x) + 2, h: 9 + rnd() * H * .11, c: css(2), l: css(3), f: rnd() * 6 }); }
    for (const s of [0, 1]) for (let i = 0; i < 5; i++) this.kelp.push({ x: side(s)(rnd() * 30 - 2), y: H * (.62 + i * .1), h: H * (.22 + rnd() * .2), c: css(0), l: css(1), f: rnd() * 6, big: 1 });
    this.bub = Array.from({ length: 16 }, () => ({ x: rnd() * W, y: rnd() * H, v: 5 + rnd() * 9, r: rnd() < .3 ? 2 : 1 }));
    this.fish = Array.from({ length: 5 }, (_, i) => ({ x: rnd() * W, y: 6 + rnd() * top * .7, v: (rnd() < .5 ? -1 : 1) * (4 + rnd() * 7), c: ['#ffb060', '#7df0e0', '#ff8ab0'][i % 3] }));
  }
  boom(x, y) { this.shock = { x: x / this.S, y: y / this.S, t: performance.now() }; }
  draw(t) {
    this.heat += (this.want - this.heat) * .05;
    if (t - this.last < 66) return; this.last = t;
    const { c, W, H } = this, T = still.matches ? 0 : t / 1000; let ox = 0, oy = 0, age = 9;
    if (this.shock) { age = (t - this.shock.t) / 1000; if (age > 1 || !T) this.shock = null; else if (age < .4) { ox = Math.round((Math.random() - .5) * 6 * (1 - age * 2)); oy = Math.round((Math.random() - .5) * 6 * (1 - age * 2)); } }
    c.drawImage(this.base, 0, 0); if (ox || oy) c.drawImage(this.base, ox, oy);
    for (const f of this.fish) { const x = Math.round((((f.x + T * f.v) % (W + 20)) + W + 20) % (W + 20) - 10), y = Math.round(f.y + Math.sin(T + f.x) * 2), s = f.v > 0 ? 1 : -1; c.fillStyle = f.c; c.fillRect(x - 2, y, 5, 2); c.fillRect(x - 1, y - 1, 3, 4); c.fillRect(x - s * 4, y - 1, 2, 4); c.fillStyle = css(0); c.fillRect(x + s * 2, y, 1, 1); }
    for (const k of this.kelp) for (let i = 0; i < k.h; i++) { const x = Math.round(k.x + Math.sin(T * 1.1 + k.f + i * .09) * (i / k.h) * (k.big ? 5 : 2)), y = Math.round(k.y - i), n = i % 6; c.fillStyle = i % 4 ? k.c : k.l; c.fillRect(x, y, k.big ? 2 : 1, 1); if (n < 3 && i > 3) { const l = Math.max(1, Math.round((3 - n) * (k.big ? 1.9 : 1) * (1 - i / k.h * .5))); (Math.floor(i / 6) & 1) ? c.fillRect(x - l, y, l, 1) : c.fillRect(x + 1, y, l, 1); } }
    c.fillStyle = css(7); for (const b of this.bub) { const y = Math.round((((b.y - T * b.v) % H) + H) % H), x = Math.round(b.x + Math.sin(T * 2 + b.y) * 2); c.fillRect(x, y, b.r, b.r); }
    if (this.shock && T) { const r = age * W * .75; c.fillStyle = '#fffbea'; for (let a = 0; a < 6.283; a += .012) if (Math.floor(a * 40) % 3 || age < .3) c.fillRect(Math.round(this.shock.x + Math.cos(a) * r), Math.round(this.shock.y + Math.sin(a) * r * .8), 2, 2); }
    if (this.heat > .02) { c.globalCompositeOperation = 'color'; c.globalAlpha = Math.min(.85, this.heat * .95); const m = Math.max(0, Math.min(1, this.heat * 1.6 - .4)), z = (a, b) => Math.round(a + (b - a) * m); c.fillStyle = `rgb(${z(96, 176)},${z(58, 36)},${z(160, 56)})`; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
  }
}
