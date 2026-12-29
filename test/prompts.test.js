import test from 'node:test';
import assert from 'node:assert/strict';
import { PROMPTS, check, promptText, newPrompt } from '../js/prompts.js';
const c = (id, p, raw) => check({ id, p }, raw);

test('every prompt builds, reads cleanly, and accepts its own answers', () => {
  for (const d of Object.values(PROMPTS)) for (let i = 0; i < (d.make(Math.random).length ? 6 : 1); i++) {
    const s = JSON.parse(JSON.stringify({ id: d.id, p: d.make(Math.random) })), t = promptText(s), keys = new Set();
    assert.ok(!/undefined|NaN|\[object/.test(t), t);
    for (const raw of d.samples(s.p)) { const r = check(s, raw); assert.ok(r.key !== undefined, `${t}: ${raw} -> ${r.why}`); assert.ok(r.rare >= 0 && r.rare <= 1); keys.add(r.key); }
    assert.ok(keys.size >= 14, `${t}: only ${keys.size}`);
  }
});
test('garbage never throws and never scores', () => {
  for (const d of Object.values(PROMPTS)) { const p = d.make(Math.random);
    for (const g of ['', ' ', '((((', '99999999999', '√', '^^', 'theorem', 'the', 'banana split', 'asdfghjkl', 'qwerty', '4'.repeat(300)]) assert.equal(check({ id: d.id, p }, g).key, undefined, `${d.id}: ${g}`); }
});
// what people actually type → what they meant
const MESSY = {
  theorem: { pythagoras: 'Pythagorean theorem', 'pythagorus thm': 'Pythagorean theorem', 'pythagorian': 'Pythagorean theorem', 'bolzano weierstrauss': 'Bolzano–Weierstrass', 'weierstrass bolzano': 'Bolzano–Weierstrass', 'bolzanno wierstrass theorm': 'Bolzano–Weierstrass', 'fermats last': 'Fermat\'s Last', 'fermat little theorem': 'Fermat\'s little', 'godel incompletness': 'Gödel', 'goedel incompleteness theorem': 'Gödel', 'centrel limit': 'Central limit', 'chinese remainder': 'Chinese remainder', 'han banach': 'Hahn–Banach', 'cayley hamiltonian': 'Cayley–Hamilton', 'hairy ball': 'Hairy ball', 'ham sandwhich': 'Ham sandwich', 'borsuk-ulam': 'Borsuk–Ulam', 'four colour': 'Four color', '4 color theorem': 'Four color', 'cantor schroder bernstein': 'Schr', 'stokes': 'Stokes', 'radon nikodim': 'Radon–Nikodym', 'heine borell': 'Heine–Borel', 'seifert van kampen': 'Seifert', 'gauss bonet': 'Gauss–Bonnet', 'riemann roch': 'Riemann–Roch', 'noethers theorem': 'Noether', 'rank nullity': 'Rank–nullity', 'lowenheim skolem': 'Löwenheim', 'arzela ascoli': 'Arzel', 'banach steinhouse': 'Banach–Steinhaus|Uniform boundedness', 'dirichlet arithmetic progressions': 'Dirichlet', 'szemeredi': 'Szemer', 'intermediate value': 'Intermediate value', 'IVT': 'Intermediate value', 'squeeze theorm': 'Squeeze', 'sandwich theorem': 'Squeeze|sandwich', 'divergance': 'Divergence|divergence', 'green': 'Green', 'sylow': 'Sylow', 'brouwer fixed point': 'Brouwer', 'brower fixed point theorem': 'Brouwer', 'kuratowskis': 'Kuratowski', 'rice': 'Rice', 'cook levin': 'Cook', 'no free lunch': 'No free lunch|free lunch', 'fundemental theorem of algebra': 'Fundamental theorem of algebra' },
  mathematician: { gauss: 'Gauss', oiler: 'Euler', 'ramanujin': 'Ramanujan', 'erdosh': 'Erdős', 'liebniz': 'Leibniz', 'lagrang': 'Lagrange', 'poincarre': 'Poincaré', 'mirzakani': 'Mirzakhani', 'grothendeick': 'Grothendieck', 'von neuman': 'Neumann', 'terry tao': 'Tao', 'chebychev': 'Chebyshev', 'tchebycheff': 'Chebyshev', 'archemedes': 'Archimedes', 'al kwarizmi': 'Khwarizmi', 'hipatia': 'Hypatia', 'nash': 'Nash' },
  conjecture: { 'p=np': 'P versus NP', 'riemann hypothisis': 'Riemann', goldbachs: 'Goldbach', 'colatz': 'Collatz', '3n+1': 'Collatz', 'birch swinnerton dyer': 'Birch', 'abc': 'Abc', 'twin primes': 'Twin prime', hodge: 'Hodge' },
  paradox: { 'monty hall': 'Monty Hall', 'russel': 'Russell', 'banach tarsky': 'Banach', 'infinite hotel': 'Hilbert', 'gabriels horn': 'Gabriel', 'st petersburg': 'Petersburg', 'zenos': 'Zeno' },
  curve: { 'limacon': 'Lima', 'witch of agnessi': 'Agnesi', 'archimedian spiral': 'Archimedean', 'lemniscate of bernouli': 'emniscate', 'brachistocrone': 'achisto', 'cardiod': 'ardioid', 'clothoid': 'Euler spiral' },
  constant: { pi: 'Pi', e: 'Euler', 'feigenbaum': 'eigenbaum', 'golden ration': 'Golden', 'khinchin': 'Khinchin', 'aperys': 'Apéry', 'sqrt 2': 'Square root of 2' },
  fields: { 'villani': 'Villani', 'perlman': 'Perelman', 'peter scholze': 'Scholze', 'scholtze': 'Scholze', 'viazovska': 'Viazovska', 'witten': 'Witten' },
  sporadic: { monster: 'Monster', 'baby monster': 'Baby', m24: 'M24', 'j3': 'J3', 'conway 2': 'Co2', 'higman sims': 'Higman–Sims' },
};
test('autocorrect understands messy answers', () => {
  const bad = [];
  let n = 0;
  for (const id in MESSY) for (const [q, want] of Object.entries(MESSY[id])) { n++; const r = c(id, [], q), re = new RegExp(want); if (!(re.test(r.show || '') || (r.ask || []).some((a) => re.test(a)))) bad.push(`${id}: "${q}" → ${r.show || r.ask?.join(' / ') || r.why}`); }
  console.log(`${n - bad.length} of ${n} understood` + (bad.length ? '\n' + bad.join('\n') : ''));
  assert.ok(bad.length <= n * 0.05, bad.join('\n'));
});
test('autocorrect does not merge different answers', () => {
  assert.notEqual(c('sporadic', [], 'M23').key, c('sporadic', [], 'M24').key);
  assert.notEqual(c('mathematician', [], 'boole').key, c('mathematician', [], 'borel').key);
  assert.notEqual(c('theorem', [], "fermat's last theorem").key, c('theorem', [], "fermat's little theorem").key);
});
test('matching is quick', () => { const t = performance.now(); for (let i = 0; i < 20; i++) c('theorem', [], 'zzqxv unknownish thing ' + i); assert.ok((performance.now() - t) / 20 < 40, `${(performance.now() - t) / 20} ms each`); });
test('build-your-own prompts', () => {
  assert.equal(c('fourfours', [], '4!+4+4-4').show, '4!+4+4−4 = 28'); assert.ok(c('fourfours', [], '4+4+4').why);
  assert.equal(c('even', [], 'x²').key, c('even', [], 'x*x').key); assert.ok(c('even', [], 'x^3').why); assert.ok(c('odd', [], 'x sin(x)').why);
  assert.ok(c('slope', [1], 'abs(x)+x').why); assert.ok(c('slope', [1], 'ln(x+1)').key);
});
test('levels, and object keys as answers', () => { for (const g of ['constructor', '__proto__', 'toString']) c('theorem', [], g); for (const l of ['easy', 'medium', 'hard', 'mix']) for (let i = 0; i < 200; i++) assert.ok(PROMPTS[newPrompt(l).id]); });
