// The puffer, painted pixel by pixel. The more it swells, the redder and spikier it gets.
import { BAYER, hex } from './sprites.js';
const N = 112, C = 56, INK = hex('#1a0d1e');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const CALM = ['#fff0a0', '#ffd04a', '#f0a02a', '#b8651f'].map(hex), HOT = ['#ffc890', '#ff8650', '#e64a38', '#9c2440'].map(hex);
const BELLY = ['#fffbea', '#fbe6b8', '#d9ab80', '#a87a68'].map(hex);
const SPOTS = [[-.52, -.6, 3], [.02, -.74, 3], [.5, -.62, 2.6], [-.8, -.18, 2], [.82, -.2, 2.2], [.26, -.5, 1.6], [-.24, -.5, 1.8]];
const still = matchMedia('(prefers-reduced-motion: reduce)');

export class Puffer {
  constructor(cv) {
    cv.width = cv.height = N; this.c = cv.getContext('2d'); this.img = this.c.createImageData(N, N);
    this.puff = 0; this.want = 0; this.look = [0, 0]; this.eye = [0, 0]; this.kick = 0; this.popped = 0; this.next = 2000; this.last = 0;
  }
  pop() {
    this.popped = performance.now();
    this.bits = Array.from({ length: 54 }, (_, i) => { const a = i / 54 * 6.283 + Math.random() * .2; return { a, v: 14 + Math.random() * 46, r: 1 + Math.floor(Math.random() * 4), c: ['#ffd04a', '#ff8650', '#fffbea', '#e64a38', '#1a0d1e'][i % 5] }; });
  }
  reset() { this.popped = 0; this.puff = 0; this.want = 0; }
  put(x, y, c) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= N || y >= N) return; const i = (y * N + x) * 4, d = this.img.data; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  disc(cx, cy, r, c) { for (let y = Math.floor(-r); y <= r; y++) for (let x = Math.floor(-r); x <= r; x++) if (x * x + y * y <= r * r + r * .6) this.put(cx + x, cy + y, c); }
  draw(t) {
    this.puff += (this.want - this.puff) * .09; this.kick *= .9; this.eye = this.eye.map((v, i) => v + (this.look[i] - v) * .15);
    if (t - this.last < 62) return; this.last = t; // about 16 frames a second, like the real thing
    const c = this.c;
    if (this.popped) {
      const age = (t - this.popped) / 1000; c.clearRect(0, 0, N, N); if (age > 1.2) return;
      if (age < .16) { c.fillStyle = '#fffbea'; for (let y = -34; y <= 34; y++) { const w = Math.round((34 - Math.abs(y)) * (y % 6 < 2 ? 1.25 : .8)); c.fillRect(C - w, C + y, w * 2, 1); } }
      for (const b of this.bits) { const r = 12 + b.v * (1 - Math.exp(-4 * age)), s = Math.max(0, Math.round(b.r * (1 - age / 1.2) + .4)); c.fillStyle = b.c; c.fillRect(Math.round(C + Math.cos(b.a) * r), Math.round(C + Math.sin(b.a) * r + age * age * 26), s, s); }
      return;
    }
    const T = still.matches ? 0 : t / 1000, p = this.puff; this.img.data.fill(0);
    const ramp = CALM.map((v, i) => mix(v, HOT[i], Math.min(1, p * p * 1.2)));
    const beat = Math.sin(T * (2.4 + p * 9)), R = 17 + p * 13 + this.kick * 3 + beat * (.5 + p), rx = R * (1 + beat * .02) + 1, ry = R * (.93 - beat * .02);
    const cx = C + (T ? Math.round(Math.sin(T * 41) * p * p * 1.4) : 0), cy = C + Math.round(Math.sin(T * 1.7) * 1.6);
    // side fins
    const flap = Math.round(Math.sin(T * (6 + p * 16)) * 2.4);
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const h = 2 + Math.round(i * .62), x = cx + s * (Math.round(rx) - 3 + i), y = cy + 1 + Math.round(flap * i / 10); for (let j = -h; j <= h - 1; j++) this.put(x, y + j, i === 10 || j === -h || j === h - 1 ? INK : (j + i) % 4 === 0 ? ramp[3] : ramp[2]); }
    // spines
    const n = 9 + Math.round(p * 15), L = 3 + p * 8;
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i + .5) / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); for (let r = -1; r <= L + 1; r += .5) { const x = Math.round(cx + ca * (rx + r)), y = Math.round(cy + sa * (ry + r)); for (const [ox, oy] of r < L * .55 ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) this.put(x + ox, y + oy, INK); } for (let r = -1; r < L * .8; r += .5) this.put(Math.round(cx + ca * (rx + r)), Math.round(cy + sa * (ry + r)), BELLY[1]); }
    // body
    const inside = (x, y) => (x / rx) ** 2 + (y / ry) ** 2 <= 1, m = Math.ceil(rx) + 1;
    for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1)) { this.put(cx + x, cy + y, INK); continue; }
      const nx = x / rx, ny = y / ry, belly = ny > .34 - .16 * Math.cos(nx * 2.6), k = BAYER[((y + 64) & 3) * 4 + ((x + 64) & 3)] * .5;
      let v = 1.15 + (nx * .55 + ny * (belly ? .55 : 1.05)) * 1.25 + (nx * nx + ny * ny) * .5 + k - (belly ? .75 : 0);
      if (!belly) for (const [sx, sy, r] of SPOTS) if (Math.hypot(x - sx * rx, y - sy * ry) < r * (1 + p * .5)) v += 1.4;
      this.put(cx + x, cy + y, (belly ? BELLY : ramp)[Math.max(0, Math.min(3, Math.round(v)))]);
    }
    // face
    if (t > this.next) this.next = t + 2200 + Math.random() * 3500;
    const blink = T && this.next - t < 140, er = Math.round(4 + p * 2.6), gap = Math.round(R * .43), ey = cy - Math.round(R * .14), px = Math.round(this.eye[0] * er * .42), py = Math.round(this.eye[1] * er * .42);
    for (const s of [-1, 1]) {
      const x = cx + s * gap; this.disc(x, ey, er + 1, INK);
      if (blink) { this.disc(x, ey, er, ramp[1]); for (let i = -er; i <= er; i++) this.put(x + i, ey, INK); continue; }
      this.disc(x, ey, er, hex('#ffffff')); this.disc(x + px, ey + py, Math.max(1.4, er * (.62 - p * .3)), INK); this.put(x + px - 1, ey + py - 1, hex('#ffffff'));
      if (p > .42) for (let i = -er; i <= er; i++) for (let q = 0; q < 2; q++) this.put(x + i, ey - er - 3 + q + Math.round(-s * i * .4 * p) * -1, INK);
      this.put(x + s * (er - 1), ey + er + 3, hex('#ff8a7a')); this.put(x + s * er, ey + er + 3, hex('#ff8a7a')); this.put(x + s * (er + 1), ey + er + 3, hex('#ff8a7a'));
    }
    const my = cy + Math.round(R * .34), mh = 2 + Math.round(p * 3.4), mw = 3 + Math.round(p * 1.5);
    for (let y = 0; y <= mh; y++) for (let x = -mw; x <= mw; x++) if (!((y === 0 || y === mh) && Math.abs(x) === mw)) this.put(cx + x, my + y, y > 0 && y < 2 + (p > .5) && Math.abs(x) < 3 ? (x === 0 ? INK : hex('#ffffff')) : INK);
    c.putImageData(this.img, 0, 0);
  }
}
