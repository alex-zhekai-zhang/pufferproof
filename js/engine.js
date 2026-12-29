// The rules of the game. Runs only on whichever browser is hosting.
import { newPrompt, promptInfo, promptSize, check, suggest, LEVELS, TOPICS } from './prompts.js';

export const MAX_PLAYERS = 10;
export const PEARL = 400;            // depth points for an extra heart
export const PACES = { relaxed: 1.6, normal: 1, frantic: 0.65 };
const FUSE = { 1: [15, 34, 10], 2: [18, 40, 12], 3: [22, 46, 14] }; // shortest, longest, minimum on a pass
const READ_MS = 4200, BOOM_MS = 5200;
const BOTS = ['Abacus', 'Cosine', 'Digit', 'Euclaw', 'Fin-ite', 'Gillbert', 'Nautilog', 'Squid Pro', 'Tangent Tuna'];

export const cleanName = (s) => String(s ?? '').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Guest';
export const defaults = { topic: 'both', level: 'medium', hearts: 2, pace: 'normal', public: false };

export function cleanSettings(s, base = defaults) {
  const o = { ...base };
  if (s && Object.hasOwn(TOPICS, s.topic)) o.topic = s.topic;
  if (s && LEVELS[s.level]) o.level = s.level;
  if (s && [1, 2, 3, 4, 5].includes(s.hearts)) o.hearts = s.hearts;
  if (s && PACES[s.pace]) o.pace = s.pace;
  if (s && typeof s.public === 'boolean') o.public = s.public;
  return o;
}

export class Game {
  constructor({ code, hostId, now, settings, onChange, rng = Math.random }) {
    this.rng = rng; this.onChange = onChange || (() => {});
    this.S = {
      code, hostId, term: 1, seq: 0, phase: 'lobby', settings: cleanSettings(settings),
      players: [], turn: null, turnNo: 0, round: 0, prompt: null, used: [], drained: false,
      burn: 0, maxBurn: 30000, winner: null, ev: { n: 0, type: 'none' }, recent: [],
    };
    this.seen = {}; this.litAt = 0; this.fuseEnd = 0; this.phaseEnd = 0; this.bot = null; this.lapStart = 0;
    this.touch(now);
  }

  // Pick up a game whose host vanished.
  static adopt(state, myId, now, onChange, rng = Math.random) {
    const g = Object.create(Game.prototype);
    const old = state.hostId;
    g.rng = rng; g.onChange = onChange; g.S = structuredClone(state);
    g.S.hostId = myId; g.S.term = state.term + 1; g.bot = null; g.lapStart = g.S.turnNo;
    g.seen = Object.fromEntries(g.S.players.map((p) => [p.id, p.id === old ? now - 7000 : now]));
    g.litAt = now - (state.burn || 0);
    g.fuseEnd = now + 12000;
    g.phaseEnd = now + (state.phase === 'read' ? READ_MS : BOOM_MS);
    g.event('host', { id: myId });
    g.commit(now);
    return g;
  }

  touch(now) { this.S.burn = this.S.phase === 'play' ? now - this.litAt : 0; }
  commit(now) { this.S.seq++; this.touch(now); this.onChange(this.S); }
  event(type, o = {}) { this.S.ev = { n: this.S.ev.n + 1, type, ...o }; }
  player(id) { return this.S.players.find((p) => p.id === id); }
  alive() { return this.S.players.filter((p) => p.hearts > 0); }
  get playing() { return ['read', 'play', 'boom'].includes(this.S.phase); }

  join(id, name, now, bot = false) {
    const S = this.S;
    let p = this.player(id);
    this.seen[id] = now;
    if (p) { const changed = !p.on || (name && p.name !== cleanName(name)); p.on = true; if (name) p.name = cleanName(name); if (changed) this.commit(now); return 'ok'; }
    if (S.players.length >= MAX_PLAYERS) return 'full';
    const taken = new Set(S.players.map((q) => q.look));
    let look = 0; while (taken.has(look)) look++;
    let nm = cleanName(name), k = 2;
    while (S.players.some((q) => q.name === nm)) nm = `${cleanName(name).slice(0, 12)} ${k++}`;
    S.players.push({ id, name: nm, look, bot, on: true, hearts: 0, pearl: 0, wins: 0, said: 0 });
    this.event('join', { id });
    this.commit(now);
    return 'ok';
  }
  addBot(now) {
    const free = BOTS.filter((n) => !this.S.players.some((p) => p.name === n));
    this.join('bot' + Math.floor(this.rng() * 1e9), free[Math.floor(this.rng() * free.length)] || 'Bot', now, true);
  }
  heard(id, now) { this.seen[id] = now; const p = this.player(id); if (p && !p.on) { p.on = true; this.commit(now); } return !!p; }

  leave(id, now) {
    const p = this.player(id); if (!p) return;
    if (!this.playing) this.S.players = this.S.players.filter((q) => q.id !== id);
    else { p.on = false; this.knockOut(p, now, true); }
    this.event('left', { name: p.name });
    this.commit(now);
  }
  // Remove someone from the current game without a popped fish.
  knockOut(p, now, gone) {
    p.hearts = 0; p.gone = gone;
    if (this.finished(now)) return;
    if (this.S.turn === p.id && this.S.phase !== 'boom') this.advance(now);
  }
  setSettings(s, now) { if (this.S.phase !== 'lobby') return; this.S.settings = cleanSettings(s, this.S.settings); this.commit(now); }

  start(now) {
    const S = this.S;
    if (this.playing) return;
    S.players = S.players.filter((p) => p.on || p.bot);
    if (S.players.length < 2) { this.commit(now); return; }
    for (const p of S.players) Object.assign(p, { hearts: S.settings.hearts, pearl: 0, said: 0, gone: false });
    S.round = 0; S.winner = null;
    S.turn = S.players[Math.floor(this.rng() * S.players.length)].id;
    this.newRound(now); this.event('start'); this.commit(now);
  }
  lobby(now) {
    const S = this.S;
    S.phase = 'lobby'; S.players = S.players.filter((p) => p.on || p.bot); S.prompt = null; S.turn = null; S.used = [];
    for (const p of S.players) p.hearts = 0;
    this.event('lobby'); this.commit(now);
  }
  newRound(now, drained = false) {
    const S = this.S;
    S.phase = 'read'; S.round++; S.used = []; S.drained = drained; S.turnNo++;
    S.prompt = newPrompt(S.settings.level, S.recent, this.rng, S.settings.topic);
    S.recent = [...S.recent, S.prompt.id].slice(-8);
    this.phaseEnd = now + READ_MS; this.bot = null;
  }
  timing() {
    const d = promptInfo(this.S.prompt), k = PACES[this.S.settings.pace] * d.slow * 1000;
    return FUSE[d.lvl].map((s) => s * k);
  }
  light(now) {
    const [lo, hi] = this.timing();
    this.S.phase = 'play'; this.litAt = now; this.S.maxBurn = hi; this.lapStart = this.S.turnNo;
    this.fuseEnd = now + lo + this.rng() * (hi - lo);
    this.event('lit'); this.commit(now);
  }
  advance(now) {
    const S = this.S, i = S.players.findIndex((p) => p.id === S.turn);
    for (let k = 1; k <= S.players.length; k++) {
      const p = S.players[(i + k) % S.players.length];
      if (p.hearts > 0) { S.turn = p.id; break; }
    }
    S.turnNo++; this.bot = null;
    if (S.phase === 'play') {
      // Every pass the guaranteed time shrinks, so a prompt can't go on forever.
      const min = this.timing()[2] * Math.max(0.3, 1 - 0.065 * (S.turnNo - this.lapStart));
      this.fuseEnd = Math.max(this.fuseEnd, now + min);
    }
  }

  answer(id, raw, turnNo, now) {
    const S = this.S;
    if (S.phase !== 'play' || S.turn !== id || turnNo !== S.turnNo) return;
    const p = this.player(id), r = check(S.prompt, raw);
    const dup = r.key !== undefined && S.used.find((u) => u.k === r.key);
    if (r.key === undefined || dup) {
      this.event('no', { id, raw: String(raw).slice(0, 40), why: dup ? `${dup.show} was already used` : r.why });
      return this.commit(now);
    }
    const pts = 10 + Math.round(r.rare * 90);
    let heart = false;
    p.pearl += pts; p.said++;
    if (p.pearl >= PEARL) { p.pearl -= PEARL; if (p.hearts <= S.settings.hearts) { p.hearts++; heart = true; } else p.pearl = PEARL - 1; }
    S.used.push({ k: r.key, show: r.show, by: p.look, pts });
    this.advance(now);
    this.event('yes', { id, show: r.show, pts, heart });
    if (S.used.length >= Math.max(5, promptSize(S.prompt) * 0.6)) this.newRound(now, true);
    this.commit(now);
  }

  explode(now) {
    const S = this.S, p = this.player(S.turn);
    p.hearts--;
    const could = suggest(S.prompt, new Set(S.used.map((u) => u.k)), 3, true).map((a) => a.show);
    this.event('boom', { id: p.id, could, out: p.hearts <= 0 });
    S.phase = 'boom'; this.phaseEnd = now + BOOM_MS; this.bot = null;
    this.commit(now);
  }
  finished(now) {
    const S = this.S, a = this.alive();
    const humans = S.players.some((p) => !p.bot && p.hearts > 0);
    if (a.length > 1 && humans) return false;
    const w = a.sort((x, y) => y.hearts - x.hearts || y.pearl - x.pearl)[0];
    S.phase = 'over'; S.winner = w ? w.id : null; if (w) w.wins++;
    this.event('over');
    return true;
  }

  tick(now) {
    const S = this.S;
    // The host's device slept: don't blame everyone else for the missing time.
    const gap = now - (this.last ?? now); this.last = now;
    if (gap > 3000) {
      for (const k in this.seen) this.seen[k] += gap;
      this.litAt += gap; this.fuseEnd += gap; this.phaseEnd += gap; if (this.bot) this.bot += gap;
      this.commit(now);
    }
    for (const p of [...S.players]) {
      if (p.bot || p.id === S.hostId) continue;
      const quiet = now - (this.seen[p.id] || 0);
      if (p.on && quiet > 8000) { p.on = false; this.commit(now); }
      if (quiet > 25000 && !p.gone) {
        if (!this.playing) this.leave(p.id, now);
        else if (p.hearts > 0) { this.knockOut(p, now, true); this.commit(now); }
      }
    }
    if (S.phase === 'read' && now >= this.phaseEnd) return this.light(now);
    if (S.phase === 'boom' && now >= this.phaseEnd) {
      if (!this.finished(now)) { this.advance(now); this.newRound(now); this.event('round'); }
      return this.commit(now);
    }
    if (S.phase !== 'play') return;
    if (now >= this.fuseEnd) return this.explode(now);
    const h = this.player(S.turn);
    if (h?.bot) {
      if (!this.bot) {
        const slow = promptInfo(S.prompt).slow * (0.7 + 0.3 * promptInfo(S.prompt).lvl);
        this.bot = now + (1600 + this.rng() * 4200 + (this.rng() < 0.16 ? 14000 : 0)) * slow;
      } else if (now >= this.bot) {
        const a = suggest(S.prompt, new Set(S.used.map((u) => u.k)), 1, true)[0];
        if (a) this.answer(h.id, a.raw, S.turnNo, now); else this.bot = Infinity;
      }
    }
  }
}
