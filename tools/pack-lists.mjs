// Turns the raw Wikidata lists into js/lists.js. Each entry is "Name|other name|…",
// most widely covered first. Run: node tools/pack-lists.mjs raw.json [more.json]
import { readFileSync, writeFileSync } from 'node:fs';
const D = Object.assign({}, ...process.argv.slice(2).map((f) => JSON.parse(readFileSync(f))));
const merge = (...ls) => { const m = new Map(); for (const x of ls.flat()) { const k = x.t.toLowerCase(), o = m.get(k); if (!o) m.set(k, { ...x }); else { o.v = Math.max(o.v, x.v); o.a = [...new Set([...o.a, ...x.a])]; } } return [...m.values()].sort((a, b) => b.v - a.v); };
const has = (re, ...ls) => ls.flat().filter((x) => re.test(x.t));
const drop = (l, re) => l.filter((x) => !re.test(x.t));
const { theorem: T, lemma: L, conjecture: C, inequality: I } = D;
const X = (t, ...a) => ({ t, v: 30, a });
C.push(X('P versus NP problem', 'P vs NP', 'P = NP', 'P equals NP'), X('Yang–Mills existence and mass gap', 'Yang–Mills mass gap'), X('Navier–Stokes existence and smoothness', 'Navier–Stokes problem'));
D.curve.push(X('Lemniscate of Bernoulli'), X('Brachistochrone curve', 'Brachistochrone'), X('Tautochrone curve', 'Tautochrone', 'Isochrone'), X('Helix'), X('Hilbert curve'), X('Cardioid'));
const G = {
  theorem: drop(merge(T, L), /conjecture|hypothesis|paradox|^(scallop|thévenin|norton|bell)|economics|problem$/i),
  lemma: merge(L, has(/lemma/i, T)), conjecture: merge(has(/conjecture|hypothesis|problem|moonshine|mass gap|smoothness/i, C), has(/conjecture|hypothesis/i, T)), inequality: drop(merge(I, has(/inequality|inequalities/i, T)), /^(linear|less|greater|income)|bell/i),
  curve: drop(merge(D.curve), /trajector|airfoil|contour|light curve|gauge|receiver|galaxy|thermal|income|loop$|cooling|adiabatic|oxygen|raurimu|tunnel|swastika|theorem|formula|railway|demand|supply|phillips|yield|learning|dissociation|ogee|^arc$|bridge|road|growth|rating|hydro|isoquant|indifference|lorenz curve|laffer|titration|spline$|transition/i),
  constant: drop(D.constant, /magic|twelfth|shannon/i), specialfn: drop(D.specialfn, /^(greatest|least)|3-j|6-j|clebsch/i),
  distribution: has(/distribution|law$|profile/i, D.distribution).filter((x) => !/quasi|prior|posterior|marginal|conditional|sampling|degree|mass|charge|size/i.test(x.t)),
  matrix: drop(has(/matri/i, D.matrix), /^matrix$|risk|substitution|document|confusion|general matrix|traceability|responsib|inverse matrix/i),
  equation: drop(has(/equation/i, D.equation), /^(partial|ordinary|linear|nonlinear|homogeneous|exact|stochastic|hyperbolic|parabolic|elliptic)? ?(differential |partial differential )?equations?$|equations of motion|rate equation/i),
  fractal: drop(D.fractal, /^(circular fractal|fractal curve|oscillating|multifractal|abacaba)/i),
  surface: drop(D.surface, /^(face|cross section|surface|slope|white space|lemon|regular surface)$|water|helio|base level|fermi|potential|area$|equidens|weaire|burned|flux|isosurface|theorem/i),
  axiom: drop(D.axiom, /world|irrelevant|causation|dissipation|clausius|prescript|church|fundamental geometric|logical axiom|proper axiom|peripatetic|action axiom|sure-thing/i),
  space: drop(D.space, /^(surface|manifold|ellipsoid|solid figure|rose|join|suspension|continuum|connected sum|configuration space)$|icosahedron|noperth|orthogonal group|spectrum of/i),
  graph: drop(has(/graph|cage|snark|ladder|cube$|mycielsk|tree$/i, D.graph), /^(subgraph|minor graph|snark|cage|spanning tree|hyetograph|phylo)/i),
  primes: drop(has(/prime|number|emirp/i, D.primes), /factor|power|semiprime|interprime|largest|composite|almost|pseudo|gap|formula|divisor/i),
  polyhedron: drop(D.polyhedron, /with |archimedean solid|platonic|johnson|catalan|tiling|honeycomb|abstract|regular polyhedr/i),
  graphalgo: D.graphalgo, integers: drop(has(/number|prime|integer|factorial|sequence/i, D.integers), /^integer sequence|telephone|theorem/i),
  fields: D.fields, abel: D.abel,
  mathematician: drop(D.mathematician, /^(Leonardo da Vinci|Thomas Edison|Albert Einstein|Lewis Carroll|Dante|Napoleon|Immanuel|Nicolaus Cop|Michael Faraday|James Clerk|Werner|Erwin|Max |Ernst Mach|Aristotle|Plato$|Vitruv|Edwin Hubble|Lord |Al Gore|Nostr)/i),
};
const ok = (s) => s && !/^(theorem|lemma|conjecture|hypothesis|inequality|equation|matrix|graph|curve|surface|space|axiom|constant|number|algorithm|fractal|polyhedron)s?$/i.test(s) && s.length < 60 && !/[|\u0370-\u05ff\u4e00-\u9fff\\$\u2200-\u22ff]/.test(s);
const out = {};
for (const n in G) out[n] = G[n].filter((x) => ok(x.t)).map((x) => [x.t, ...x.a.filter((a) => ok(a) && a.length > 2).slice(0, 8)].join('|'));
// Things named after someone: Wikidata's "named after" links plus anything above that carries the name.
const all = merge(...Object.entries(G).filter(([n]) => !['mathematician', 'fields', 'abel'].includes(n)).map(([, l]) => l));
const NOTMATH = /prize|medal|award|lecture|institut|school|lycée|universi|street|rue |square$|crater|museum|building|station|^\d{2,}|asteroid|satellite|spacecraft|telescope|observatory|building|hall$|society|foundation|building|ship|programming language|microarch|building|cygni|charge|wager|calculator|screw|tower|house|fellowship|journal|centre|center$|building|geforce|supercomputer|statue|monument|bridge|island|glacier|mount |college|chair|building|day$|gymnasium|laborator|tesla|crat|satel|cluster/i;
out.after = {};
for (const [who, l] of Object.entries(D.after)) {
  const w = who.toLowerCase(), re = new RegExp(`(^|[^\\p{L}])${who}(?![\\p{L}])`, 'iu');
  const m = merge(l, all.filter((x) => re.test(x.t))).filter((x) => ok(x.t) && !NOTMATH.test(x.t) && x.t.toLowerCase() !== w && !/^\S+$/.test(x.t.replace(/[-–]/g, ' ').trim()) | /^(jacobian|normal|1729)/i.test(x.t));
  if (m.length >= 18) out.after[who] = m.map((x) => [x.t, ...x.a.filter((a) => ok(a) && a.length > 2).slice(0, 8)].join('|'));
}
console.log('named after:', Object.entries(out.after).map(([k, v]) => k + ' ' + v.length).join(', '));
writeFileSync('js/lists.js', '// Generated by tools/pack-lists.mjs from Wikidata (CC0). Most widely known first.\nexport default ' + JSON.stringify(out).replace(/\],/g, '],\n') + ';\n');
for (const n in G) console.log(n.padEnd(14), out[n].length, '|', out[n].slice(0, 7).map((x) => x.split('|')[0]).join('; '));
