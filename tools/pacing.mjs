// Simulated game lengths in minutes. Run: node tools/pacing.mjs
import { Game } from '../js/engine.js';
for (const [n, hearts] of [[2, 2], [4, 2], [8, 2], [4, 3]]) for (const topic of ['math', 'pop']) for (const level of ['easy', 'medium', 'hard']) {
  const t = [];
  for (let k = 0; k < 25; k++) {
    let now = 0; const g = new Game({ code: 'T', hostId: 'h', now, settings: { level, topic, hearts } });
    for (let i = 0; i < n; i++) g.addBot(now);
    g.S.players[0].bot = true; g.start(now);
    const fin = g.finished; g.finished = function (x) { if (this.alive().length > 1) return false; return fin.call(this, x); };
    while (g.S.phase !== 'over' && now < 9e6) { now += 200; g.tick(now); }
    t.push(now / 6e4);
  }
  t.sort((a, b) => a - b); console.log(`${n} players, ${hearts} hearts, ${topic} ${level}: median ${t[12].toFixed(1)} min, longest ${t[24].toFixed(1)}`);
}
