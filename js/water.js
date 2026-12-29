// Graph paper seen through moving water. It warms up as the fuse burns.
const STOPS = [[134, 224, 210], [255, 214, 107], [255, 142, 107]];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export const heatColor = (h) => (h < 0.5 ? mix(STOPS[0], STOPS[1], h * 2) : mix(STOPS[1], STOPS[2], h * 2 - 1));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Water {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.heat = 0; this.want = 0; this.shock = null; this.key = ''; this.size(); addEventListener('resize', () => this.size()); }
  size() {
    const d = Math.min(devicePixelRatio || 1, 2); this.w = innerWidth; this.h = Math.max(innerHeight, screen.height * (innerWidth < 700 ? 1 : 0));
    this.cv.width = this.w * d; this.cv.height = this.h * d; this.cv.style.height = this.h + 'px'; this.c.setTransform(d, 0, 0, d, 0, 0); this.key = '';
  }
  boom(x, y) { this.shock = { x, y, t: performance.now() }; }
  draw(t) {
    this.heat += (this.want - this.heat) * 0.05;
    const still = calm.matches, T = still ? 0 : t / 1000, k = still ? this.heat.toFixed(2) : '';
    if (still && k === this.key) return; this.key = k;
    const { c, w, h } = this, rgb = heatColor(this.heat);
    c.fillStyle = `rgb(${rgb})`; c.fillRect(0, 0, w, h);
    const amp = 5 + this.heat * 7, G = 38;
    let s = this.shock, age = 0;
    if (s) { age = (t - s.t) / 1000; if (age > 1.6 || still) s = this.shock = null; }
    const at = (x, y) => {
      let dx = Math.sin(y * 0.013 + T * 0.8) * amp + Math.sin((x + y) * 0.007 - T * 0.5) * amp;
      let dy = Math.cos(x * 0.011 + T * 0.7) * amp + Math.sin((x - y) * 0.008 + T * 0.6) * amp;
      if (s) { const ex = x - s.x, ey = y - s.y, r = Math.hypot(ex, ey) || 1, p = r - age * 900, f = Math.exp(-p * p / 9000) * 60 * (1 - age / 1.6); dx += ex / r * f; dy += ey / r * f; }
      return [x + dx, y + dy];
    };
    for (const heavy of [false, true]) {
      c.beginPath(); c.lineWidth = heavy ? 2 : 1; c.strokeStyle = `rgba(255,255,255,${heavy ? 0.5 : 0.34})`;
      for (let i = -1; i * G < w + G; i++) { if ((i % 5 === 0) !== heavy) continue; for (let y = -30; y <= h + 30; y += 30) { const p = at(i * G, y); y === -30 ? c.moveTo(...p) : c.lineTo(...p); } }
      for (let i = -1; i * G < h + G; i++) { if ((i % 5 === 0) !== heavy) continue; for (let x = -30; x <= w + 30; x += 30) { const p = at(x, i * G); x === -30 ? c.moveTo(...p) : c.lineTo(...p); } }
      c.stroke();
    }
  }
}
