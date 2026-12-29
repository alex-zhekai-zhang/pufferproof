import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../js/engine.js';
import { suggest } from '../js/prompts.js';

test('bot-heavy games always end with one winner', () => {
  for (const level of ['easy', 'medium', 'hard', 'mix']) for (let k = 0; k < 15; k++) {
    const topic = ['both', 'math', 'pop'][k % 3];
    let now = 0; const g = new Game({ code: 'TEST', hostId: 'h', now, settings: { level, topic, hearts: 2 } });
    g.join('h', 'Host', now); for (let i = 0; i < 3; i++) g.addBot(now);
    g.start(now);
    let steps = 0;
    while (g.S.phase !== 'over' && steps++ < 60000) {
      now += 100; g.tick(now);
      if (g.S.phase === 'play' && g.S.turn === 'h' && Math.random() < .03) g.answer('h', suggest(g.S.prompt, new Set(g.S.used.map((u) => u.k)), 1)[0]?.raw, g.S.turnNo, now);
    }
    assert.equal(g.S.phase, 'over', `${topic} ${level} never ended`);
    assert.ok(g.S.winner);
    assert.ok(now < 40 * 60000, 'too long');
  }
});
const two = () => { let g = new Game({ code: 'A', hostId: 'a', now: 0, settings: { hearts: 2 } }); g.join('a', 'A', 0); g.join('b', 'B', 0); g.join('c', 'C', 0); g.start(0); g.tick(5000); return g; };
test('turn rules', () => {
  const g = two(); assert.equal(g.S.phase, 'play');
  const t = g.S.turn, other = ['a', 'b', 'c'].find((x) => x !== t), a = suggest(g.S.prompt, new Set(), 1)[0].raw;
  g.answer(other, a, g.S.turnNo, 5100); assert.equal(g.S.used.length, 0);
  g.answer(t, a, g.S.turnNo, 5200); assert.equal(g.S.used.length, 1); assert.notEqual(g.S.turn, t);
  g.answer(g.S.turn, a, g.S.turnNo, 5300); assert.equal(g.S.ev.type, 'no'); assert.match(g.S.ev.why, /already used/);
  assert.ok(g.fuseEnd >= 5200 + 7000);
});
test('the fuse is never sent to players', () => { const g = two(); assert.ok(!JSON.stringify(g.S).includes('fuse')); });
test('quitting on your turn passes the fish; last one left wins', () => {
  const g = two(); const t = g.S.turn; g.leave(t, 5100); assert.notEqual(g.S.turn, t); assert.equal(g.S.phase, 'play');
  g.leave(g.S.turn, 5200); assert.equal(g.S.phase, 'over'); assert.ok(g.S.winner);
});
test('a new host can pick the game up', () => {
  const g = two(); const h = Game.adopt(g.S, 'b', 100, () => {}); assert.equal(h.S.hostId, 'b'); assert.equal(h.S.term, 2);
  let now = 100; while (h.S.phase !== 'boom' && now < 1e5) { now += 100; h.heard('c', now); h.tick(now); } assert.equal(h.S.phase, 'boom');
});
