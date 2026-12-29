// Prompts ask for something by name, and rarer names score more. A prompt travels
// over the wire as { id, p } and each browser rebuilds the text and checker from it.
import { parse, pretty } from './expr.js';
import LISTS from './lists.js';
import POP from './pop.js';

const isInt = Number.isInteger;

const pick = (rng, a) => a[Math.floor(rng() * a.length)];
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const no = (why) => ({ why });
const shuffled = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const PROMPTS = {};
const add = (id, def) => { PROMPTS[id] = { ...def, id, topic: def.topic || 'math', slow: def.slow || 1, make: def.make || (() => []) }; };

/* ---------- matching names ----------
   In order: exact, ignoring filler words; typos; sounds-alike; then partial names.
   A guess that is equally close to several answers comes back as "did you mean". */
const FILLER = new Set('the a an of and for on in to'.split(' '));
const GENERIC = new Set('theorem thm lemma conjecture hypothesi inequality inequalitie paradox curve constant distribution matrix matrice equation graph algorithm surface space axiom function polynomial number prime group law formula problem sequence rule principle'.split(' '));
const DIGIT = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine' };
const words = (s) => { const all = tokens(s), w = all.filter((x) => !FILLER.has(x)); return w.length && !w.every((x) => GENERIC.has(x)) ? w : all.filter((x) => x.length === 1 || !FILLER.has(x)); };
const tokens = (s) => s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[øö]/g, 'o').replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/æ/g, 'ae')
  .replace(/\([^)]*\)/g, ' ').replace(/['’`´]s\b/g, '').replace(/['’`´.]/g, '').replace(/&/g, ' ').replace(/[^a-z0-9+*]+/g, ' ').trim()
  .split(' ').filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, '') : DIGIT[w] || w));
const KIND = new Set('theorem thm theorm lemma conjecture hypothesi inequality paradox'.split(' '));
const FUZZY = [...GENERIC].filter((g) => g.length > 6);
const generic = (w) => GENERIC.has(w) || (w.length > 5 && FUZZY.some((g) => g[0] === w[0] && dist(w, g, w.length > 7 ? 2 : 1) <= (w.length > 7 ? 2 : 1)));
const core = (ws) => { const c = ws.filter((w) => !generic(w)); if (c.length) return c; const k = ws.filter((w) => !KIND.has(w)); return k.length ? k : ws; };
const sound = (s) => s.replace(/sch|tsch|tch|sh|ch|cz/g, 'S').replace(/ph|v|w/g, 'f').replace(/ck|c|q|kh|x/g, 'k').replace(/z/g, 's').replace(/dg|j/g, 'g').replace(/th|dt|d/g, 't').replace(/au|aw|oe|oo|ou|u/g, 'o').replace(/ei|ie|ey|ee|ai|ea|y|i/g, 'e').replace(/h/g, '').replace(/S/g, 's').replace(/(.)\1+/g, '$1');
// Edit distance where swapping two neighbouring letters counts once. Stops past k.
function dist(a, b, k) {
  if (Math.abs(a.length - b.length) > k) return k + 1;
  let pp = null, p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
      if (pp && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1);
      low = Math.min(low, c[j]);
    }
    if (low > k) return k + 1;
    pp = p; p = c;
  }
  return p[b.length];
}
const slack = (n) => (n < 4 ? 0 : n < 8 ? 1 : n < 12 ? 2 : n < 18 ? 3 : 4);
const nums = (s) => s.replace(/\D/g, '');
const near1 = (q, w) => q === w || (w.length > 3 && q.length > 3 && (dist(q, w, slack(w.length)) <= slack(w.length) || (q.length > 4 && sound(q) === sound(w)) || (q.length > 4 && w.startsWith(q))));

// Titles and stage names: no word is filler-by-meaning ("The Matrix", "Prime"), and
// sequel numbers have to agree, however they're written ("Rocky II", "rocky 2").
const ROMAN = { ii: 'two', iii: 'three', iv: 'four', vi: 'six', vii: 'seven', viii: 'eight', ix: 'nine' };
const COUNT = new Set([...Object.values(DIGIT), 'ten']);
const titleWords = (s) => { const all = tokens(s).map((w) => ROMAN[w] || w), w = all.filter((x) => !FILLER.has(x)); return w.length ? w : all; };
const count = (ws) => ws.filter((w) => COUNT.has(w) || /\d/.test(w)).sort().join();

class Book {
  constructor(rows, people, title) {
    this.words = title ? titleWords : words; this.core = title ? (ws) => ws : core; this.title = title;
    const words_ = this.words, core_ = this.core;
    this.items = rows.map((r) => r.split('|')); this.names = this.items.map((x) => x[0].replace(/^./u, (ch) => ch.toUpperCase())); this.exact = new Map(); this.loose = new Map(); this.forms = [];
    const put = (m, k, i) => { if (k && !m.has(k)) m.set(k, i); };
    // Main names first, so another entry's nickname never steals them.
    for (const alt of [false, true]) this.items.forEach((x, i) => (alt ? x.slice(1) : x.slice(0, 1)).forEach((n) => {
      const ws = words_(n), c = core_(ws), f = ws.join(''), b = c.join('');
      put(this.exact, f, i); put(this.loose, b, i); put(this.loose, c.slice().sort().join(' '), i);
      this.forms.push({ i, c, b, s: sound(b), n: title ? count(c) : nums(b), proper: new Set(words_((n.match(/\p{Lu}[\p{L}’']+/gu) || []).join(' '))) });
    }));
    if (people) this.items.forEach((x, i) => { const w = words_(x[0]).at(-1) || ''; if (!this.loose.has(w)) { this.loose.set(w, i); this.forms.push({ i, c: [w], b: w, s: sound(w), n: '', proper: new Set([w]) }); } });
  }
  // → { i } for a match, { ask: [i, …] } when it could be several, or null
  find(raw) {
    const ws = this.words(raw), c = this.core(ws), f = ws.join(''), b = c.join('');
    if (!f || (!this.title && ws.length === 1 && ws[0] !== 'prime' && GENERIC.has(ws[0]))) return null;
    const hit = this.exact.get(f) ?? this.loose.get(b) ?? this.loose.get(c.slice().sort().join(' '));
    if (hit !== undefined) return { i: hit };
    if (b.length < 3 || (!this.title && c.every((w) => KIND.has(w)))) return null;
    if (this.title && b.length > 3) {
      // A real word from the name beats a typo of something else ("denzel" isn't Menzel).
      const has = []; for (const o of this.forms) if (!has.includes(o.i) && o.n.includes(count(c)) && c.every((w) => o.c.includes(w))) { has.push(o.i); if (has.length > 40) break; }
      if (has.length) { has.sort((x, y) => x - y); return has.length === 1 ? { i: has[0] } : { ask: has.slice(0, 3) }; }
    }
    const best = new Map(), k = slack(b.length), sb = sound(b), n = this.title ? count(c) : nums(b), srt = c.slice().sort().join('');
    for (const o of this.forms) {
      if (o.n !== n) continue;
      let d = dist(b, o.b, k);
      if (d > 1 && c.length > 1 && c.length === o.c.length) d = Math.min(d, dist(srt, o.c.slice().sort().join(''), k) + .2);
      if (d > 1 && sb.length > 3) { const ks = sb.length < 8 ? 1 : 2; const e = dist(sb, o.s, ks); if (e <= ks) d = Math.min(d, e + 1.1); }
      if (d <= k + (k ? .2 : 0) && d < (best.get(o.i) ?? 99)) best.set(o.i, d);
    }
    if (best.size) {
      const r = [...best].sort((x, y) => x[1] - y[1] || x[0] - y[0]);
      return r.length > 1 && r[1][1] - r[0][1] < .5 ? { ask: r.filter((x) => x[1] - r[0][1] < .5).slice(0, 3).map((x) => x[0]) } : { i: r[0][0] };
    }
    // Every word they typed appears in the name.
    // A lone everyday word ("bound", "construction") isn't enough to count.
    const telling = (o) => sig.some((q) => [...o.proper].some((w) => near1(q, w))) || sig.join('').length >= o.b.length * .45;
    const part = [], sig = c.filter((w) => w.length > 2 || /\d/.test(w));
    if (sig.length && sig.join('').length > 3) for (const o of this.forms) if (!part.includes(o.i) && o.n.includes(n) && sig.every((q) => o.c.some((w) => near1(q, w))) && telling(o)) { part.push(o.i); if (part.length > 12) break; }
    part.sort((x, y) => x - y);
    return part.length === 1 ? { i: part[0] } : part.length ? { ask: part.slice(0, 3) } : null;
  }
}
const cache = new Map();
const book = (key, make, people, title) => { if (!cache.has(key)) cache.set(key, new Book(make(), people, title)); return cache.get(key); };
// Famous answers score near 0, the most obscure near 1.
const rarity = (i, n) => Math.pow(Math.log(1 + i) / Math.log(1 + Math.max(2, n)), 1.5);

function named(id, { lvl, text, make, rows, test, what, slow, people, topic }) {
  // rows(...p) narrows the list; test explains a real name that misses the narrower ask.
  const get = (p) => book(id + JSON.stringify(p), () => rows(...p), people, topic === 'pop');
  add(id, {
    lvl, slow, make, text, topic, kind: 'word', format: 'type a name', size: (p) => get(p).items.length, samples: (p) => get(p).names,
    check(p, raw) {
      const b = get(p), m = b.find(raw);
      if (m?.ask) return { why: 'Did you mean one of these?', ask: m.ask.map((j) => b.names[j]) };
      if (!m) { const r = test?.(raw, ...p); return no(r || `Not one of our ${b.items.length.toLocaleString('en')} ${what}`); }
      const i = m.i;
      return { key: b.names[i], show: b.names[i], rare: rarity(i, b.items.length) };
    },
  });
}
const list = (id, lvl, text, what, o = {}) => named(id, { lvl, text: () => text, what, rows: () => o.rows || LISTS[id], ...o, ...(o.rows ? { rows: () => o.rows } : {}) });
const split = (s) => s.split(',').map((x) => x.trim());

/* ---------- things with names ---------- */
list('theorem', 1, 'a theorem', 'theorems');
list('mathematician', 1, 'a mathematician', 'mathematicians', { people: true });
list('curve', 1, 'a curve with a name', 'curves');
list('integers', 1, 'a special kind of whole number', 'kinds of number');
list('polyhedron', 1, 'a polyhedron', 'polyhedra');
list('paradox', 1, 'a paradox from math, logic or probability', 'paradoxes', { rows: split('Monty Hall problem|Monty Hall paradox,Birthday paradox|Birthday problem,Zeno’s paradoxes|Zeno|Achilles and the tortoise|Dichotomy paradox|Arrow paradox,Russell’s paradox,Liar paradox|Epimenides paradox|Liar,Simpson’s paradox,Barber paradox,Banach–Tarski paradox,Hilbert’s hotel|Hilbert’s Grand Hotel|Infinite hotel paradox|Hilbert hotel,Coastline paradox,Gabriel’s horn|Torricelli’s trumpet|Painter’s paradox,Boy or girl paradox|Two child problem,Sorites paradox|Paradox of the heap|Heap,Two envelopes problem|Two envelopes paradox|Envelope paradox,St. Petersburg paradox|Saint Petersburg paradox,Sleeping Beauty problem|Sleeping Beauty,Galileo’s paradox,Cantor’s paradox,Burali-Forti paradox,Unexpected hanging paradox|Surprise exam paradox|Surprise test paradox,Bertrand paradox,Bertrand’s box paradox,Newcomb’s paradox|Newcomb’s problem,Berry paradox,Richard’s paradox,Skolem’s paradox,Parrondo’s paradox,Raven paradox|Hempel’s paradox,Berkson’s paradox,Curry’s paradox,Condorcet paradox|Voting paradox,Arrow’s impossibility paradox|Arrow’s paradox,Interesting number paradox,Missing square puzzle|Missing dollar riddle,Potato paradox,Three prisoners problem,Grelling–Nelson paradox|Grelling’s paradox|Heterological paradox,Hausdorff paradox,Aristotle’s wheel paradox,Ross–Littlewood paradox|Balls and vase problem,Thomson’s lamp,Necktie paradox,Friendship paradox,Low birth-weight paradox,Will Rogers phenomenon,Lindley’s paradox,Stein’s paradox|Stein’s example,Borel–Kolmogorov paradox|Borel’s paradox,Smale’s paradox|Sphere eversion,Yablo’s paradox,Kleene–Rosser paradox,Girard’s paradox,Von Neumann paradox,Schwarz lantern,String girdling Earth,Staircase paradox|Pi equals 4,Braess’s paradox,Alabama paradox|Apportionment paradox,Elevator paradox,Inspection paradox|Waiting time paradox,False positive paradox|Base rate fallacy,Ellsberg paradox,Allais paradox,Bottle imp paradox,Intransitive dice|Nontransitive dice,Freedman’s paradox,Accuracy paradox,Abelson’s paradox,Tea leaf paradox,Sierpiński–Mazurkiewicz paradox,Cramer’s paradox,Knower paradox,Hooper’s paradox,Lord’s paradox') });
list('branch', 1, 'a field of mathematics', 'fields', { rows: split('Algebra,Geometry,Calculus,Trigonometry|Trig,Statistics|Stats,Probability theory|Probability,Arithmetic,Number theory,Topology,Linear algebra,Graph theory,Set theory,Combinatorics,Game theory,Logic|Mathematical logic,Analysis|Mathematical analysis,Real analysis,Complex analysis,Group theory,Abstract algebra|Modern algebra,Discrete mathematics|Discrete math,Differential equations,Category theory,Knot theory,Chaos theory|Dynamical systems,Differential geometry,Algebraic geometry,Algebraic topology,Functional analysis,Measure theory,Cryptography,Numerical analysis,Optimization,Information theory,Ring theory,Field theory,Galois theory,Representation theory,Lie theory,Model theory,Proof theory,Computability theory|Recursion theory,Type theory,Homotopy theory,Homological algebra,Commutative algebra,Noncommutative geometry,Riemannian geometry,Symplectic geometry,Projective geometry,Hyperbolic geometry,Euclidean geometry,Non-Euclidean geometry,Affine geometry,Convex geometry,Fractal geometry,Tropical geometry,Arithmetic geometry,Computational geometry,Discrete geometry,Integral geometry,Information geometry,Differential topology,Geometric topology,Low-dimensional topology,General topology|Point-set topology,Analytic number theory,Algebraic number theory,Additive number theory,Computational number theory,Additive combinatorics,Extremal combinatorics,Enumerative combinatorics,Algebraic combinatorics,Ramsey theory,Order theory,Lattice theory,Universal algebra,Harmonic analysis|Fourier analysis,Operator theory,Spectral theory,Ergodic theory,Potential theory,Approximation theory,Calculus of variations,Vector calculus|Multivariable calculus,Tensor calculus,Stochastic calculus,Stochastic processes,Queueing theory,Percolation theory,Random matrix theory,Control theory,Coding theory,Matroid theory,Sieve theory,K-theory,Hodge theory,Morse theory,Iwasawa theory,Class field theory,Intersection theory,Sheaf theory,Topos theory,Geometric group theory,Geometric measure theory,Descriptive set theory,Reverse mathematics,Catastrophe theory,Singularity theory,Bifurcation theory,Operations research,Mathematical physics,Mathematical biology,Transcendental number theory,Diophantine geometry|Diophantine approximation,P-adic analysis,Umbral calculus,Nonstandard analysis,Quantum topology,Vertex algebra theory') });

const known = (raw) => book('theorem[]', () => LISTS.theorem).find(raw)?.i !== undefined;
const two = LISTS.theorem.filter((r) => /[\p{Lu}][\p{L}’']+[–-][\p{Lu}]/u.test(r.split('|')[0]));
named('twonames', {
  lvl: 2, text: () => 'a theorem named after two or more people', what: 'theorems named after two or more people', rows: () => two,
  test: (raw) => { return known(raw) ? 'That’s a theorem, but not named after two people' : ''; },
});
const first = (r) => words(r.split('|')[0]).join('')[0]?.toUpperCase();
const byLetter = (min, max) => { const c = {}; LISTS.theorem.forEach((r) => { const l = first(r); c[l] = (c[l] || 0) + 1; }); return Object.keys(c).filter((l) => /[A-Z]/.test(l) && c[l] >= min && c[l] <= max); };
const letterRule = (raw, l) => { return known(raw) ? `That one doesn’t start with ${l}` : ''; };
named('letter', { lvl: 2, make: (r) => [pick(r, byLetter(120, 1e4))], text: (l) => `a theorem that starts with the letter ${l}`, what: 'matching theorems', rows: (l) => LISTS.theorem.filter((r) => first(r) === l), test: letterRule });
named('rareletter', { lvl: 3, make: (r) => [pick(r, byLetter(30, 119))], text: (l) => `a theorem that starts with the letter ${l}`, what: 'matching theorems', rows: (l) => LISTS.theorem.filter((r) => first(r) === l), test: letterRule });

named('eponym', { lvl: 2, make: (r) => [pick(r, Object.keys(LISTS.after))], text: (w) => `something in math or science named after ${w}`, what: 'answers for this one', rows: (w) => LISTS.after[w] });

list('conjecture', 2, 'a conjecture, proved or not', 'conjectures');
list('inequality', 2, 'an inequality with a name', 'inequalities');
list('distribution', 2, 'a probability distribution', 'distributions');
list('matrix', 2, 'a type of matrix', 'kinds of matrix');
list('equation', 2, 'a famous equation, like a differential equation', 'equations');
list('specialfn', 2, 'a special function or family of polynomials', 'special functions');
list('primes', 2, 'a special type of prime number', 'kinds of prime');
list('fields', 2, 'a Fields Medal winner', 'Fields medalists', { people: true });
list('constant', 2, 'a mathematical constant', 'constants');
list('graphalgo', 2, 'a graph algorithm', 'graph algorithms');

list('lemma', 3, 'a lemma', 'lemmas');
list('axiom', 3, 'an axiom', 'axioms');
list('space', 3, 'a kind of topological space', 'topological spaces');
list('graph', 3, 'a graph (the dots and lines kind) with a name', 'named graphs');
list('surface', 3, 'a surface with a name', 'surfaces');
list('fractal', 3, 'a fractal', 'fractals');
list('abel', 3, 'an Abel Prize winner', 'Abel laureates', { people: true });
list('sporadic', 3, 'a sporadic simple group', 'sporadic groups', { rows: split('Monster group|M|Friendly Giant|Fischer–Griess Monster,Baby monster group|B|Baby Monster,Mathieu group M24|M24,Mathieu group M11|M11,Mathieu group M12|M12,Mathieu group M22|M22,Mathieu group M23|M23,Conway group Co1|Co1|Conway 1|Conway group,Conway group Co2|Co2|Conway 2,Conway group Co3|Co3|Conway 3,Janko group J1|J1|Janko group,Janko group J2|J2|Hall–Janko group,Janko group J3|J3|Higman–Janko–McKay group,Janko group J4|J4,Fischer group Fi22|Fi22|Fischer group,Fischer group Fi23|Fi23,Fischer group Fi24|Fi24,Higman–Sims group|HS,McLaughlin group|McL,Held group|He,Suzuki group|Suz|Suzuki sporadic group,Rudvalis group|Ru,O’Nan group|ON|O’Nan–Sims group,Lyons group|Ly,Harada–Norton group|HN,Thompson group|Th,Tits group') });

/* ---------- a few to build yourself ---------- */
function tuple(raw, n) {
  const s = raw.replace(/[−–]/g, '-').replace(/[()[\]]/g, ' ').trim().split(/[\s,;]+/);
  return s.length === n && s.every((t) => /^-?\d{1,6}$/.test(t)) ? s.map(Number) : null;
}
function tup(id, { n, format, test, samples, ...rest }) {
  add(id, {
    lvl: 3, kind: 'tuple', format, size: () => 60, samples: (p) => samples(...p).map((t) => t.join(', ')), ...rest,
    check(p, raw) {
      const t = tuple(raw, n); if (!t) return no(`Type ${n === 3 ? 'three' : 'four'} whole numbers, like ${format}`);
      const r = test(t, ...p); if (r !== true) return no(r);
      return { key: t.join(), show: t.join(', '), rare: Math.min(.6, Math.max(...t.map(Math.abs)) / 60) };
    },
  });
}
tup('perp', {
  n: 3, format: 'x, y, z', make: (r) => [pick(r, [[1, 2, 3], [2, -1, 1], [1, 1, -2], [3, 2, -1]])],
  text: (v) => `a vector perpendicular to (${v.join(', ').replace(/-/g, '−')}), no zeros`,
  test: (t, v) => { const d = t.reduce((s, x, i) => s + x * v[i], 0); return t.some((x) => !x) ? 'No zeros allowed' : d === 0 || `The dot product is ${d}`; },
  samples: (v) => { const o = []; for (let a = -6; a < 7; a++) for (let b = -6; b < 7; b++) { const c = -(a * v[0] + b * v[1]) / v[2]; if (a && b && c && isInt(c)) o.push([a, b, c]); } return o; },
});
tup('det', {
  n: 4, format: 'a, b, c, d', slow: 1.2, make: (r) => [pick(r, [1, 2, 5, 6, 10, -1])],
  text: (k) => `a 2×2 matrix (a b / c d) with determinant ${k < 0 ? '−' + -k : k} and no zeros`,
  test: (t, k) => { const d = t[0] * t[3] - t[1] * t[2]; return t.some((x) => !x) ? 'No zeros allowed' : d === k || `ad − bc = ${d}`; },
  samples: (k) => { const o = []; for (let a = 1; a < 8; a++) for (let d = 1; d < 8; d++) { const m = a * d - k; if (m) o.push([a, 1, m, d]); } return o; },
});
add('fourfours', {
  lvl: 3, kind: 'expr', format: 'like 4 + 4 …', slow: 1.3,
  text: () => 'a whole number built from exactly four 4s (44 counts as two)', size: () => 40,
  samples: () => ['4+4-4-4', '44/44', '4/4+4/4', '(4+4+4)/4', '4+4*(4-4)', '(4*4+4)/4', '(4+4)/4+4', '4+4-4/4', '4+4+4-4', '4+4+4/4', '(44-4)/4', '(44+4)/4', '4*4-4/4', '4*4+4-4', '4*4+4/4', '4*4+4+4', '44-4*4', '4*4+4*4', '44-4-4', '44-4/4', '44+4-4', '44+4/4', '44+4+4', '44+4*4', '(4+4)*(4+4)', '4*4*4+4', '4*4*4*4', '(4+4/4)*4'],
  check(p, raw) {
    const e = parse(raw); if (!e) return no('That doesn’t read as an expression');
    const s = e.nums.map((n) => n.s).join(''), v = e.ev(0), w = Math.round(v);
    if (e.hasX || !/^4+$/.test(s)) return no('Only 4s allowed');
    if (s.length !== 4) return no(`You used ${s.length} fours`);
    if (!(v >= 0 && v < 1e6 && near(v, w, 1e-6))) return no('It has to come out whole and not negative');
    return { key: String(w), show: `${pretty(raw)} = ${w}`, rare: Math.min(1, e.ops.size * .2) };
  },
});
const PTS = [0.37, 1.21, 2.3, -0.71, -1.9, 3.6];
function func(id, { test, ...rest }) {
  add(id, {
    kind: 'func', format: 'a function of x', lvl: 2, slow: 1.1, size: () => 200, ...rest,
    check(p, raw) {
      const e = parse(raw); if (!e) return no('That doesn’t read as a function');
      if (!e.hasX) return no('It needs an x in it');
      const vals = PTS.map(e.ev).filter(isFinite);
      if (vals.length > 1 && vals.every((v) => near(v, vals[0]))) return no('That’s just a constant');
      const bad = test(e.ev, ...p); if (bad) return no(bad);
      const key = PTS.map((x) => { const v = e.ev(x); return isFinite(v) ? v.toPrecision(7) : 'n'; }).join('|');
      return { key, show: pretty(raw), rare: Math.min(.7, [...e.ops].filter((o) => /[a-z]/.test(o)).length * .35 + .05) };
    },
  });
}
const r3 = (v) => (isFinite(v) ? +v.toFixed(3) : 'undefined');
const parity = (sign, msg) => (f) => { let n = 0; for (const x of PTS) { const a = f(x), b = f(-x); if (isFinite(a) !== isFinite(b)) return 'It’s only defined on one side'; if (isFinite(a)) { n++; if (!near(a, sign * b, 1e-6 * (1 + Math.abs(a)))) return msg(Math.abs(x)); } } return n < 3 ? 'That’s barely defined anywhere' : ''; };
func('even', {
  text: () => 'an even function, where f(−x) = f(x)', test: parity(1, (x) => `f(${x}) and f(−${x}) don’t match`),
  samples: () => ['x^2', 'cos(x)', 'abs(x)', 'x^4', '1/x^2', 'x^2+1', 'x sin(x)', 'cos(2x)', 'e^(-x^2)', 'cosh(x)', 'x^6', '3x^2', 'cos(x)^2', 'sin(x)^2', 'x^4-x^2', 'x^2+cos(x)'],
});
func('odd', {
  text: () => 'an odd function, where f(−x) = −f(x)', test: parity(-1, (x) => `f(${x}) and f(−${x}) aren’t opposites`),
  samples: () => ['x', 'x^3', 'sin(x)', 'tan(x)', '1/x', 'x^5', '2x', 'x cos(x)', 'sin(2x)', 'x^3+x', 'arctan(x)', 'sinh(x)', '-x', 'x^3-x', 'x abs(x)', '5x'],
});
func('slope', {
  make: (r) => [pick(r, [1, 2, 3])], text: (k) => `a function whose derivative at 0 is ${k}`,
  test: (f, k) => { const h = 1e-4, l = (f(0) - f(-h)) / h, r = (f(h) - f(0)) / h; if (!isFinite(l) || !isFinite(r)) return 'It isn’t smooth at x = 0'; if (Math.abs(l - r) > 0.02) return 'It has a corner at x = 0'; const m = (f(h) - f(-h)) / (2 * h); return near(m, k, 1e-4) ? '' : `f′(0) = ${r3(m)}`; },
  samples: ([k]) => ['x', 'x^2+x', 'sin(x)', 'e^x', 'tan(x)', 'x^3+x', 'x+1', 'x-4', 'arctan(x)', 'x+7', 'x cos(x)', 'x-x^2', 'sinh(x)', 'x+cos(x)'].map((s) => (k === 1 ? s : `${k}(${s})`)),
});

/* ---------- pop culture ---------- */
const pop = (id, lvl, text, what, o = {}) => named(id, { lvl, text: () => text, what, rows: () => POP[id], topic: 'pop', ...o });
const per = (id, lvl, text, what) => named(id, { lvl, make: (r) => [pick(r, Object.keys(POP[id]))], text, what, rows: (w) => POP[id][w], topic: 'pop' });
pop('movie', 1, 'a movie', 'movies');
pop('tv', 1, 'a TV show', 'shows');
pop('singer', 1, 'a singer', 'singers', { people: true });
pop('band', 1, 'a band or music group', 'bands');
pop('actor', 1, 'a movie or TV actor', 'actors', { people: true });
pop('game', 1, 'a video game', 'games');
pop('pokemon', 1, 'a Pokémon', 'Pokémon');
pop('disney', 1, 'a Disney or Pixar movie', 'movies');
pop('hero', 1, 'a Marvel or DC character', 'characters');

per('songs', 2, (w) => `a ${w} song`.replace(/^a (?=[AEIO])/, 'an '), 'songs for this one');
per('cast', 2, (w) => `a movie with ${w} in it`, 'movies for this one');
pop('pixar', 2, 'a Pixar movie', 'movies');
pop('mcu', 2, 'a Marvel Cinematic Universe movie', 'movies');
pop('sitcom', 2, 'a sitcom', 'sitcoms');
pop('cartoon', 2, 'an animated TV show', 'shows');
pop('anime', 2, 'an anime', 'anime');
pop('rapper', 2, 'a rapper', 'rappers', { people: true });
pop('boardgame', 2, 'a board game', 'board games');
pop('restaurant', 2, 'a restaurant chain', 'chains');

per('directed', 3, (w) => `a movie directed by ${w}`, 'movies for this one');
pop('bestpicture', 3, 'a movie that won the Oscar for Best Picture', 'winners');
pop('ghibli', 3, 'a Studio Ghibli movie', 'movies');
pop('musical', 3, 'a stage or screen musical', 'musicals');
pop('meme', 3, 'an internet meme', 'memes');
pop('girlgroup', 3, 'a girl group', 'girl groups');
pop('boyband', 3, 'a boy band', 'boy bands');
pop('youtuber', 3, 'a YouTuber', 'YouTubers', { people: true });
pop('console', 3, 'a video game console', 'consoles');

/* ---------- public helpers ---------- */
export const LEVELS = { easy: [1], medium: [2], hard: [3], mix: [1, 2, 3] };
export const TOPICS = { both: ['math', 'pop'], math: ['math'], pop: ['pop'] };

export function newPrompt(level, recent = [], rng = Math.random, topic = 'both') {
  const want = pick(rng, LEVELS[level] || LEVELS.mix), about = pick(rng, TOPICS[topic] || TOPICS.both);
  let pool = Object.values(PROMPTS).filter((d) => d.lvl === want && d.topic === about);
  const fresh = pool.filter((d) => !recent.includes(d.id));
  if (fresh.length) pool = fresh;
  const d = pick(rng, pool);
  return { id: d.id, p: d.make(rng) };
}
export const promptText = (s) => PROMPTS[s.id].text(...s.p);
export const promptInfo = (s) => PROMPTS[s.id];
export const promptSize = (s) => PROMPTS[s.id].size(s.p);
export function check(s, raw) {
  raw = String(raw ?? '').trim().slice(0, 80);
  if (!raw) return no('Type an answer');
  return PROMPTS[s.id].check(s.p, raw);
}
// Unused answers, for bots and for "you could have said". Easy ones are the best known.
export function suggest(s, usedKeys, n = 3, easy = false) {
  let all = PROMPTS[s.id].samples(s.p);
  if (easy) all = all.slice(0, Math.max(24, Math.min(70, Math.ceil(all.length / 3))));
  const out = [];
  for (const raw of shuffled(all)) {
    const r = check(s, raw);
    if (r.key !== undefined && !usedKeys.has(r.key)) { out.push({ raw, show: r.show }); if (out.length >= n) break; }
  }
  return out;
}

