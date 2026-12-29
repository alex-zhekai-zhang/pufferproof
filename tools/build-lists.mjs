// Gathers names, alternate names and fame (how many Wikipedia language editions
// cover it) from Wikidata (CC0). Run: node tools/build-lists.mjs out.json
import { writeFileSync } from 'node:fs';
// Each entry is a list of simple queries for ids; results are merged.
const inst = (q) => `?i wdt:P31/wdt:P279* wd:${q}.`, sub = (q) => `?i wdt:P279/wdt:P279* wd:${q}.`;
// Direct members of classes given by name.
const named = (...z) => `hint:Query hint:optimizer "None". VALUES ?z { ${z.map((x) => `"${x}"@en`).join(' ')} } ?c rdfs:label ?z. ?i wdt:P31|wdt:P279 ?c.`;
const CLASSES = {
  theorem: [inst('Q65943')], lemma: [inst('Q207505')], conjecture: [inst('Q319141')], inequality: [inst('Q28113351'), sub('Q28113351')],
  curve: [named('plane curve', 'algebraic curve', 'spiral', 'curve', 'cycloidal curve', 'trochoid', 'quartic plane curve', 'cubic plane curve', 'transcendental curve', 'roulette', 'conic section', 'rational curve')],
  constant: [inst('Q186509')], specialfn: [inst('Q867707'), named('special function', 'orthogonal polynomials', 'polynomial sequence', 'arithmetic function', 'transcendental function')],
  distribution: [named('probability distribution', 'discrete probability distribution', 'continuous probability distribution', 'univariate probability distribution', 'absolutely continuous probability distribution', 'multivariate probability distribution', 'location-scale family', 'exponential family')],
  matrix: [named('matrix', 'square matrix', 'Hermitian matrix', 'normal matrix', 'symmetric matrix', 'binary matrix', 'triangular matrix', 'sparse matrix', 'invertible matrix', 'integer matrix', 'structured matrix')],
  equation: [named('partial differential equation', 'ordinary differential equation', 'differential equation', 'nonlinear partial differential equation', 'linear differential equation', 'hyperbolic partial differential equation', 'elliptic partial differential equation', 'parabolic partial differential equation', 'stochastic differential equation', 'Diophantine equation', 'functional equation', 'integral equation')],
  fractal: [inst('Q81392'), sub('Q81392'), inst('Q24835199')], primes: ['?i wdt:P279 wd:Q49008.'],
  polyhedron: [named('Archimedean solid', 'Platonic solid', 'Johnson solid', 'Catalan solid', 'Kepler–Poinsot polyhedron', 'uniform polyhedron', 'deltahedron')],
  surface: [named('surface', 'minimal surface', 'quadric', 'algebraic surface', 'one-sided surface', 'ruled surface', 'surface of revolution')],
  sporadic: ['?i wdt:P31 wd:Q2682286.'], test: [inst('Q210832'), sub('Q210832')], axiom: [named('axiom', 'axiom of set theory')],
  graphalgo: [inst('Q30503704')], space: [named('topological space', 'Hausdorff space', 'metric space', 'normal space', 'compact space', 'first-countable space', 'topological manifold', 'counterexample')],
  integers: [named('integer sequence', 'type of integer', 'figurate number')],
  graph: [named('graph', 'undirected graph', 'cubic graph', 'regular graph', 'strongly regular graph', 'symmetric graph', 'snark', 'bipartite graph', 'planar graph', 'perfect graph', 'Hamiltonian graph', 'integral graph')],
  fields: ['?i wdt:P166 wd:Q28835.'], abel: ['?i wdt:P166 wd:Q188184.'], mathematician: ['?i wdt:P106 wd:Q170790. ?i wikibase:sitelinks ?n. FILTER(?n > 32)'],
};
async function ask(q, tries = 2) {
  const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'math-list-builder/1.0', accept: 'application/sparql-results+json', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query: q }) });
  if (r.status === 429 && tries) { await new Promise((ok) => setTimeout(ok, Math.min(30, Number(r.headers.get('retry-after')) || 5) * 1000)); return ask(q, tries - 1); }
  if (!r.ok) throw new Error(`${r.status}`);
  return (await r.json()).results.bindings;
}
async function run(name) {
  const ids = new Set(), out = [];
  for (const w of CLASSES[name]) for (const b of await ask(`SELECT DISTINCT ?i WHERE { ${w} } LIMIT 6000`)) ids.add(b.i.value.split('/').pop());
  const all = [...ids].filter((x) => /^Q\d+$/.test(x));
  for (let i = 0; i < all.length; i += 500) {
    const bs = await ask(`SELECT ?i ?l ?s (GROUP_CONCAT(DISTINCT ?x; separator="|") AS ?a) WHERE { hint:Query hint:optimizer "None". VALUES ?i { ${all.slice(i, i + 500).map((x) => 'wd:' + x).join(' ')} } ?i wikibase:sitelinks ?s. FILTER(?s > 0) ?i rdfs:label ?l. FILTER(LANG(?l)="en") OPTIONAL { ?i skos:altLabel ?x. FILTER(LANG(?x)="en") } } GROUP BY ?i ?l ?s`);
    out.push(...bs.map((b) => ({ t: b.l.value, v: Number(b.s.value), a: b.a?.value ? b.a.value.split('|') : [] })));
  }
  return out.sort((a, b) => b.v - a.v);
}
const only = process.argv.slice(3), todo = only.length ? only : Object.keys(CLASSES), out = {};
const work = async () => { for (let n; (n = todo.shift());) try { out[n] = await run(n); console.log(n.padEnd(14), String(out[n].length).padStart(5), out[n].slice(0, 5).map((x) => x.t).join('; '), '…', out[n].slice(-3).map((x) => x.t).join('; ')); } catch (e) { console.log('FAILED', n, e.message); } };
await Promise.all([work(), work()]); // the service throttles anything busier
writeFileSync(process.argv[2], JSON.stringify(out));
