// Manual check against the real relays: node tools/live.mjs
import { Net } from '../js/net.js';
import { Room, newCode } from '../js/room.js';
import { suggest } from '../js/prompts.js';
const code = newCode(), ps = [], t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
for (const id of ['aa', 'bb', 'cc']) {
  const net = new Net(); await net.ready();
  const p = { id, net, seen: 0 };
  p.room = new Room({ net, code, id, name: id, onTyping() {}, onEnd: (w) => log(id, 'END', w), onState: (S) => { p.S = S; } });
  id === 'aa' ? p.room.host({ hearts: 2 }) : p.room.join();
  p.iv = setInterval(() => p.room.tick(), 100); ps.push(p);
  await new Promise((r) => setTimeout(r, 1500));
}
log('relays', ps.map((p) => p.net.relays.filter((r) => r.up).length), 'players seen', ps.map((p) => p.S?.players.length));
ps[0].room.game.start(ps[0].room.now());
let lat = [], asked = 0, last = -1;
const play = setInterval(() => { for (const p of ps) { const S = p.S; if (!p.dead && S?.phase === 'play' && S.turn === p.id && last !== S.turnNo) { last = S.turnNo; asked = Date.now(); const n = S.turnNo; p.room.answer(suggest(S.prompt, new Set(S.used.map((u) => u.k)), 1)[0].raw);
  const w = setInterval(() => { if (p.S.turnNo !== n) { lat.push(Date.now() - asked); clearInterval(w); } }, 5); } } }, 50);
await new Promise((r) => setTimeout(r, 12000));
log('turns', ps.map((p) => p.S.turnNo), 'answer round trips ms', lat.join(' '));
log('killing host'); ps[0].dead = true; clearInterval(ps[0].iv); ps[0].net.close();
const k = Date.now(); while (ps[2].S.hostId === 'aa' && Date.now() - k < 20000) await new Promise((r) => setTimeout(r, 50));
log('new host', ps.slice(1).map((p) => p.S.hostId), 'after', Date.now() - k, 'ms');
await new Promise((r) => setTimeout(r, 4000)); log('still going, turns', ps.slice(1).map((p) => p.S.turnNo));
ps[1].room.stepAside(); await new Promise((r) => setTimeout(r, 1500)); log('handoff host', ps.slice(1).map((p) => p.S.hostId));
process.exit();
