// One player's view of one room. Whoever hosts runs the Game; everyone else mirrors
// its state. If the host goes silent, the next player in line takes over.
import { Game, cleanName } from './engine.js';

const BASE = 'pufferproof/v1/';
export const LOBBY = BASE + 'lobby';
const ABC = 'BCDFGHJKLMNPQRSTVWXZ';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => ABC[b % 20]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

export class Room {
  // net is null for solo practice
  constructor({ net, code, id, name, onState, onTyping, onEnd }) {
    Object.assign(this, { net, code, id, name: cleanName(name), onState, onTyping, onEnd });
    this.topic = BASE + 'r/' + code; this.game = null; this.S = null; this.quiet = 0; this.echo = 0; this.n = 0; this.closed = false; this.joinTries = 0; this.pending = null;
  }
  now() { return performance.now(); }
  get hosting() { return !!this.game; }
  send(t, o = {}) { this.net?.pub(this.topic, { t, from: this.id, ...o }); }

  listen() { this.net?.sub(this.topic, (m) => this.receive(m)); }
  host(settings) {
    this.listen();
    this.game = new Game({ code: this.code, hostId: this.id, now: this.now(), settings, onChange: (S) => this.publish(S) });
    this.game.join(this.id, this.name, this.now());
  }
  join() { this.listen(); this.send('join', { name: this.name }); }

  publish(S) { this.S = S; this.send('state', { S }); this.onState(S); }

  receive(m) {
    if (this.closed || typeof m.from !== 'string') return;
    if (m.from === this.id) { this.echo = this.now(); if (m.t !== 'state') return; }
    const g = this.game, now = this.now();
    if (m.t === 'state' || m.t === 'hb') {
      const term = m.S?.term ?? m.term, seq = m.S?.seq ?? m.seq;
      if (m.from === this.id || !Number.isFinite(term)) return;
      if (g) {
        // Two hosts: the later term wins, then the lower id.
        if (term > g.S.term || (term === g.S.term && m.from < this.id)) { this.game = null; this.S = null; this.send('join', { name: this.name }); }
        else { this.send('state', { S: g.S }); return; }
      }
      if (this.S && (term < this.S.term || (term === this.S.term && m.from > this.S.hostId))) return;
      this.quiet = 0;
      if (m.t === 'hb') { if (!this.S || this.S.seq < seq || this.S.term < term) this.send('need'); return; }
      if (this.S && this.S.term === term && this.S.hostId === m.from && seq <= this.S.seq) return;
      if (!Array.isArray(m.S.players) || m.S.hostId !== m.from) return;
      const was = this.S?.players.some((p) => p.id === this.id);
      this.S = m.S;
      const me = m.S.players.some((p) => p.id === this.id);
      if (was && !me && m.S.ev.type === 'left') return this.end('removed');
      if (!me) { this.send('join', { name: this.name }); }
      if (this.pending && (m.S.turnNo !== this.pending.turnNo || (m.S.ev.type === 'no' && m.S.ev.id === this.id))) this.pending = null;
      return this.onState(m.S);
    }
    if (m.t === 'typ') return this.onTyping?.(m.from, String(m.s || '').slice(0, 40));
    if (m.t === 'full' && m.to === this.id) return this.end('full');
    if (m.t === 'handoff' && m.to === this.id && !g && this.S && m.from === this.S.hostId) return this.takeOver();
    if (!g) return;
    if (m.t === 'join') { if (g.join(m.from, m.name, now) === 'full') this.send('full', { to: m.from }); else this.send('state', { S: this.fresh() }); }
    else if (m.t === 'need') this.send('state', { S: this.fresh() });
    else if (m.t === 'ping') g.heard(m.from, now);
    else if (m.t === 'bye') g.leave(m.from, now);
    else if (m.t === 'ans' && m.aid !== this.lastAid) { this.lastAid = m.aid; g.heard(m.from, now); g.answer(m.from, m.s, m.turnNo, now); }
  }
  fresh() { this.game.touch(this.now()); return this.game.S; }

  // Called about ten times a second.
  tick() {
    if (this.closed) return;
    const now = this.now(); this.n++;
    if (this.game) {
      this.game.tick(now);
      if (this.net && this.n % 10 === 0) this.send('hb', { term: this.S.term, seq: this.S.seq });
      return;
    }
    if (this.n % 15 === 0) {
      if (this.S?.players.some((p) => p.id === this.id)) this.send('ping');
      else { this.send('join', { name: this.name }); if (++this.joinTries > 20 && !this.S) return this.end('missing'); }
    }
    if (this.pending && now - this.pending.at > 1200 && this.pending.tries++ < 4) { this.pending.at = now; this.send('ans', this.pending.msg); }
    // Only count silence while our own messages are coming back, so a player who
    // merely lost their connection never takes over from a healthy host.
    if (now - this.echo < 3500) this.quiet++; else this.quiet = 0;
    if (this.S && this.quiet > 45) {
      const line = this.S.players.filter((p) => !p.bot && p.on && p.id !== this.S.hostId).map((p) => p.id);
      const rank = line.indexOf(this.id);
      if (rank >= 0 && this.quiet > 45 + rank * 20) {
        this.takeOver();
      }
    }
  }
  takeOver() {
    this.quiet = 0; this.pending = null;
    this.game = Game.adopt(this.S, this.id, this.now(), (S) => this.publish(S));
  }
  // The tab is closing or being put away: let someone else run the game, but keep our seat.
  stepAside() {
    if (!this.game || !this.net) return;
    const next = this.S.players.find((p) => !p.bot && p.on && p.id !== this.id);
    if (!next) return;
    this.send('handoff', { to: next.id }); this.game = null;
  }
  answer(s) {
    if (!this.S) return;
    const turnNo = this.S.turnNo;
    if (this.game) return this.game.answer(this.id, s, turnNo, this.now());
    const msg = { s, turnNo, aid: Math.random().toString(36).slice(2) };
    this.pending = { msg, turnNo, at: this.now(), tries: 0 };
    this.send('ans', msg);
  }
  typing(s) { this.send('typ', { s: s.slice(0, 40) }); }
  kick(id) { this.game?.leave(id, this.now()); }
  end(why) { if (this.closed) return; this.closed = true; this.net?.unsub(this.topic); this.onEnd?.(why); }
  leave() {
    if (this.closed) return;
    if (this.game && this.net) {
      const next = this.S.players.find((p) => !p.bot && p.on && p.id !== this.id);
      if (next) { this.game.leave(this.id, this.now()); this.send('handoff', { to: next.id }); }
    } else this.send('bye');
    this.closed = true; this.net?.unsub(this.topic);
  }
}
