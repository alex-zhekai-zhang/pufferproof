// A small, safe expression parser. No eval: input comes from other players.
const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, cbrt: Math.cbrt,
  ln: Math.log, log: Math.log10, exp: Math.exp, abs: Math.abs,
  arctan: Math.atan, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
};
const NAMES = Object.keys(FUNCS).sort((a, b) => b.length - a.length);

const fact = (n) => {
  if (!Number.isInteger(n) || n < 0 || n > 20) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

export function clean(raw) {
  return String(raw).slice(0, 80).toLowerCase()
    .replace(/[×✕⋅·]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/π/g, 'pi').replace(/√/g, 'sqrt')
    .replace(/\*\*/g, '^').replace(/^\s*(y|f\(x\))\s*=/, '').trim();
}

function lex(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    let m;
    if ((m = /^\s+/.exec(rest))) { i += m[0].length; continue; }
    if ((m = /^(\d+\.?\d*|\.\d+)/.exec(rest))) { out.push({ t: 'n', v: Number(m[0]), s: m[0] }); i += m[0].length; continue; }
    if ('+-*/^()!'.includes(rest[0])) { out.push({ t: rest[0] }); i++; continue; }
    const f = NAMES.find((n) => rest.startsWith(n));
    if (f) { out.push({ t: 'f', v: f }); i += f.length; continue; }
    if (rest.startsWith('pi')) { out.push({ t: 'c', v: 'pi' }); i += 2; continue; }
    if (rest[0] === 'e') { out.push({ t: 'c', v: 'e' }); i++; continue; }
    if (rest[0] === 'x') { out.push({ t: 'x' }); i++; continue; }
    return null;
  }
  return out;
}

// Returns { ev(x), key, nums, ops, hasX } or null when it does not parse.
export function parse(raw) {
  const toks = lex(clean(raw));
  if (!toks || !toks.length) return null;
  let p = 0;
  const nums = [], ops = new Set();
  let hasX = false;
  const peek = () => toks[p]?.t;
  const fail = () => { throw new Error('syntax'); };

  function sum() {
    const terms = [product()];
    while (peek() === '+' || peek() === '-') {
      const op = toks[p++].t; ops.add(op);
      const r = product();
      terms.push(op === '-' ? { ev: (x) => -r.ev(x), key: '-' + r.key } : r);
    }
    if (terms.length === 1) return terms[0];
    return { ev: (x) => terms.reduce((a, t) => a + t.ev(x), 0), key: '(' + terms.map((t) => t.key).sort().join('+') + ')' };
  }
  function product() {
    const fs = [unary()];
    for (;;) {
      const t = peek();
      if (t === '*' || t === '/') {
        p++; ops.add(t);
        const r = unary();
        fs.push(t === '/' ? { ev: (x) => 1 / r.ev(x), div: r, key: '/' + r.key } : r);
      } else if (t === '(' || t === 'x' || t === 'f' || t === 'c') {
        ops.add('*'); fs.push(power());
      } else break;
    }
    if (fs.length === 1) return fs[0];
    return {
      ev: (x) => fs.reduce((a, t) => (t.div ? a / t.div.ev(x) : a * t.ev(x)), 1),
      key: '[' + fs.map((t) => t.key).sort().join('*') + ']',
    };
  }
  function unary() {
    if (peek() === '-') { p++; const r = unary(); return { ev: (x) => -r.ev(x), key: '-' + r.key }; }
    if (peek() === '+') { p++; return unary(); }
    return power();
  }
  function power() {
    const b = postfix();
    if (peek() === '^') {
      p++; ops.add('^');
      const e = unary();
      return { ev: (x) => Math.pow(b.ev(x), e.ev(x)), key: `{${b.key}^${e.key}}` };
    }
    return b;
  }
  function postfix() {
    let a = atom();
    while (peek() === '!') { p++; ops.add('!'); const b = a; a = { ev: (x) => fact(b.ev(x)), key: b.key + '!' }; }
    return a;
  }
  function atom() {
    const t = toks[p++];
    if (!t) fail();
    if (t.t === 'n') { nums.push(t); return { ev: () => t.v, key: String(t.v) }; }
    if (t.t === 'c') { const v = t.v === 'pi' ? Math.PI : Math.E; return { ev: () => v, key: t.v }; }
    if (t.t === 'x') { hasX = true; return { ev: (x) => x, key: 'x' }; }
    if (t.t === '(') { const r = sum(); if (toks[p++]?.t !== ')') fail(); return r; }
    if (t.t === 'f') {
      ops.add(t.v);
      let a;
      if (peek() === '(') { p++; a = sum(); if (toks[p++]?.t !== ')') fail(); }
      else a = power();
      return { ev: (x) => FUNCS[t.v](a.ev(x)), key: `${t.v}(${a.key})` };
    }
    return fail();
  }
  try {
    const root = sum();
    if (p !== toks.length) return null;
    return { ev: root.ev, key: root.key, nums, ops, hasX };
  } catch { return null; }
}

export const pretty = (raw) => clean(raw).replace(/\s+/g, '').replace(/sqrt/g, '√').replace(/pi/g, 'π')
  .replace(/\*/g, '×').replace(/\//g, '÷').replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³').replace(/-/g, '−');
