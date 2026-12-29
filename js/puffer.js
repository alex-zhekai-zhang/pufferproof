// The puffer is a regular polygon. As it swells it gains sides, with a spine at
// every corner, closing in on a circle the way Archimedes did.
const INK = '#0b2b40';
export const LOOKS = ['#ff6b57', '#7b61ff', '#ffb01f', '#ff8fc7', '#2f7fe0', '#b5dc3e', '#a03b78', '#f4fbf8', '#1f8a5b', '#c98a5b'];
const pts = (n, r, rot = -Math.PI / 2, wob = () => 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2, R = r + wob(i); return [Math.cos(a) * R, Math.sin(a) * R]; });
const d = (p) => 'M' + p.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z';
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t)))})`;

export function avatar(look) {
  look = Math.abs(look | 0) % 10; const n = look + 3, lift = n === 3 ? 9 : 0;
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="${d(pts(n, n === 3 ? 42 : 38, n === 4 ? -Math.PI / 4 : -Math.PI / 2))}" fill="${LOOKS[look]}" stroke="${LOOKS[look]}" stroke-width="10" stroke-linejoin="round"/><g transform="translate(0 ${lift})"><circle cx="-11" cy="-3" r="8.5" fill="#fff"/><circle cx="11" cy="-3" r="8.5" fill="#fff"/><circle cx="-10" cy="-2" r="4.2" fill="${INK}"/><circle cx="10" cy="-2" r="4.2" fill="${INK}"/><path d="M-6 11q6 6 12 0" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></g></svg>`;
}

const SPOTS = [[-0.5, -0.62, 0.13, 5], [0.02, -0.72, 0.16, 6], [0.52, -0.58, 0.12, 4], [-0.78, -0.2, 0.09, 3], [0.8, -0.22, 0.1, 5], [0.27, -0.5, 0.07, 3], [-0.24, -0.48, 0.08, 4]];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Puffer {
  constructor(svg) {
    this.id = 'c' + Math.random().toString(36).slice(2, 7);
    svg.innerHTML = `<defs><clipPath id="${this.id}"><path data-k="clip"/></clipPath></defs><g data-k="whole"><g data-k="fl"><path d="M0 -26L58 -44L46 -12L62 6L40 18L0 24Z"/></g><g data-k="fr"><path d="M0 -26L-58 -44L-46 -12L-62 6L-40 18L0 24Z"/></g><path data-k="spines" fill="${INK}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path data-k="body" stroke-width="12" stroke-linejoin="round"/><g clip-path="url(#${this.id})"><ellipse data-k="belly" fill="#fff6dc"/><path data-k="spots"/></g><g data-k="face"><circle data-k="el" fill="#fff"/><circle data-k="er" fill="#fff"/><circle data-k="pl" fill="${INK}"/><circle data-k="pr" fill="${INK}"/><ellipse data-k="mouth" fill="${INK}"/><path data-k="brow" fill="none" stroke="${INK}" stroke-linecap="round"/></g></g><g data-k="bits"></g>`;
    this.k = Object.fromEntries([...svg.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e]));
    this.puff = 0; this.want = 0; this.look = [0, 0]; this.eye = [0, 0]; this.sides = 5; this.kick = 0; this.popped = 0; this.onSide = null; this.next = 2000;
  }
  pop() {
    this.popped = performance.now();
    this.shards = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * 6.283 + Math.random() * 0.2; return { a, v: 130 + Math.random() * 230, r: 7 + Math.random() * 17, n: 3 + (i % 4), s: (Math.random() - 0.5) * 9, c: ['#ffc93c', '#ff6b4b', '#fff6dc', INK][i % 4] }; });
  }
  reset() { this.popped = 0; this.puff = 0; this.want = 0; this.k.bits.innerHTML = ''; this.k.whole.style.display = ''; }
  draw(t) {
    const K = this.k, set = (e, o) => { for (const a in o) e.setAttribute(a, o[a]); };
    if (this.popped) {
      const age = (t - this.popped) / 1000; K.whole.style.display = 'none';
      K.bits.innerHTML = age > 1.3 ? '' : this.shards.map((s) => { const r = 90 + s.v * (1 - Math.exp(-3 * age)); return `<path transform="translate(${Math.cos(s.a) * r} ${Math.sin(s.a) * r + age * age * 60}) rotate(${s.s * age * 57})" d="${d(pts(s.n, s.r * Math.max(0, 1 - age / 1.3)))}" fill="${s.c}"/>`; }).join('');
      return;
    }
    const still = calm.matches, T = still ? 0 : t / 1000;
    this.puff += (this.want - this.puff) * 0.09;
    const p = this.puff, n = 5 + Math.round(p * 19);
    if (n !== this.sides) { if (n > this.sides) { this.kick = 1; this.onSide?.(n); } this.sides = n; }
    this.kick *= 0.88;
    const shake = still ? 0 : p * p * 3.2, R = 78 + p * 56 + this.kick * 9 + (still ? 0 : Math.sin(T * (2 + p * 7)) * (2 + p * 3));
    const wob = (i) => (still ? 0 : Math.sin(T * 3 + i * 2.1) * (3 - p * 2));
    const body = pts(n, R, -Math.PI / 2 + Math.PI / n, wob), path = d(body);
    set(K.whole, { transform: `translate(${Math.sin(T * 47) * shake} ${Math.cos(T * 53) * shake + (still ? 0 : Math.sin(T * 1.6) * 5)}) rotate(${still ? 0 : Math.sin(T * 1.1) * 3})` });
    const L = 8 + p * 36;
    set(K.spines, { d: body.map(([x, y]) => { const a = Math.atan2(y, x), w = Math.min(0.13, 1.3 / n); return d([[Math.cos(a - w) * R * 0.96, Math.sin(a - w) * R * 0.96], [Math.cos(a) * (R + 6 + L), Math.sin(a) * (R + 6 + L)], [Math.cos(a + w) * R * 0.96, Math.sin(a + w) * R * 0.96]]); }).join('') });
    const col = rgb([255, 201, 60], [255, 93, 75], p * p), dark = rgb([224, 150, 22], [196, 45, 50], p * p);
    set(K.body, { d: path, fill: col, stroke: col }); set(K.clip, { d: path });
    set(K.belly, { cx: 0, cy: R * 0.86, rx: R * 1.02, ry: R * 0.62 });
    set(K.spots, { fill: dark, d: SPOTS.map(([x, y, r, k]) => d(pts(k, r * R).map(([a, b]) => [a + x * R, b + y * R]))).join('') });
    const flap = still ? 0 : Math.sin(T * (5 + p * 14)) * 16;
    set(K.fl, { transform: `translate(${R * 0.9} ${R * 0.12}) rotate(${flap}) scale(${1 - p * 0.15})`, fill: dark }); set(K.fr, { transform: `translate(${-R * 0.9} ${R * 0.12}) rotate(${-flap}) scale(${1 - p * 0.15})`, fill: dark });
    this.eye = this.eye.map((v, i) => v + (this.look[i] - v) * 0.12);
    if (t > this.next) this.next = t + 2200 + Math.random() * 3500;
    const blink = !still && this.next - t < 130 ? 0.12 : 1, er = R * (0.225 + p * 0.04), pr = er * (0.56 - p * 0.24), ox = this.eye[0] * er * 0.42, oy = this.eye[1] * er * 0.42;
    set(K.face, { transform: `translate(${this.eye[0] * R * 0.07} ${this.eye[1] * R * 0.06})` });
    for (const [e, q, s] of [[K.el, K.pl, -1], [K.er, K.pr, 1]]) { set(e, { cx: s * R * 0.36, cy: -R * 0.13, r: er * (blink < 1 ? 0.35 : 1) }); set(q, { cx: s * R * 0.36 + ox, cy: -R * 0.13 + oy, r: pr }); }
    set(K.mouth, { cx: 0, cy: R * 0.32, rx: R * (0.09 + p * 0.03), ry: R * (0.06 + p * 0.1) });
    const by = -R * 0.13 - er * 1.35, bt = p * R * 0.1;
    set(K.brow, { 'stroke-width': R * 0.05, opacity: Math.max(0, p * 1.6 - 0.4), d: `M${-R * 0.5} ${by + bt}L${-R * 0.24} ${by - bt}M${R * 0.24} ${by - bt}L${R * 0.5} ${by + bt}` });
  }
}
