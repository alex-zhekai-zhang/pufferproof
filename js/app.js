import { Net, uid } from './net.js';
import { Room, LOBBY, newCode, cleanCode } from './room.js';
import { MAX_PLAYERS, PEARL } from './engine.js';
import { promptText, promptInfo, check } from './prompts.js';
import { Water } from './water.js';
import { Puffer } from './puffer.js';
import { avatar, LOOKS } from './sprites.js';
import { sfx, unlock, isMuted, setMuted } from './sound.js';

const $ = (id) => document.getElementById(id);
const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) k === 'html' ? (e.innerHTML = o[k]) : k in e ? (e[k] = o[k]) : e.setAttribute(k, o[k]); e.append(...kids.filter((x) => x != null)); return e; };
const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };

const me = store.get('pp-id') || uid(12); store.set('pp-id', me);
const net = new Net();
const water = new Water($('water')), fish = new Puffer($('fish')), hero = new Puffer($('heroFish'));
let room = null, S = null, lastEv = -1, lastTurn = -1, lastPrompt = '', litAt = 0, nextTick = 0, seatSig = '', typedBy = '', busy = false;
const rooms = new Map();

/* ---------- moving between screens ---------- */
function show(view) {
  for (const v of ['home', 'lobby', 'play']) $(v).hidden = v !== view;
  if (view !== 'play') water.want = 0;
}
const NAMES = ['Radius', 'Vertex', 'Integer', 'Factor', 'Slope', 'Axis', 'Theta', 'Delta'];
$('name').value = localStorage.getItem('pp-name') || '';
$('name').placeholder = NAMES[Math.floor(Math.random() * NAMES.length)];
const myName = () => { const n = $('name').value.trim(); if (n) localStorage.setItem('pp-name', n); return n || $('name').placeholder; };

async function enter({ code, host, solo, settings, bots = 0, go }) {
  if (busy) return; busy = true; unlock();
  const name = myName();
  if (!solo) {
    $('homeMsg').textContent = net.online ? '' : 'Connecting…';
    if (!(await net.ready())) { $('homeMsg').textContent = 'Can’t reach the game relays. Check your connection, or practice with bots.'; busy = false; return; }
  }
  net.unsub(LOBBY); S = null; lastEv = -1; lastTurn = -1; lastPrompt = ''; seatSig = '';
  room = new Room({ net: solo ? null : net, code, id: me, name, onState: render, onTyping: typing, onEnd: ended });
  if (!solo) { history.replaceState(null, '', '#' + code); store.set('pp-room', code); }
  if (host) { room.host(settings); for (let i = 0; i < bots; i++) room.game.addBot(room.now()); if (go) room.game.start(room.now()); }
  else { room.join(); $('homeMsg').textContent = `Looking for room ${code}…`; $('invite').hidden || ($('joinInvite').disabled = true); }
  busy = false;
}
function home(msg = '') {
  room = null; S = null; store.set('pp-room', null); history.replaceState(null, '', location.pathname + location.search);
  $('invite').hidden = true; $('choices').hidden = false; $('roomsBox').hidden = false; $('joinInvite').disabled = false;
  $('homeMsg').textContent = msg; show('home'); net.sub(LOBBY, sawRoom);
}
function ended(why) {
  const c = room?.code;
  home({ missing: `Room ${c} isn’t open. Check the code, or host a new room.`, full: `Room ${c} is full (${MAX_PLAYERS} players).`, removed: `You left room ${c}.` }[why] || '');
}
function sawRoom(m) {
  if (typeof m.code !== 'string' || cleanCode(m.code) !== m.code || m.code.length !== 4 || rooms.size > 200) return;
  rooms.set(m.code, { code: m.code, n: m.n | 0, level: { easy: 'known', medium: 'niche', hard: 'obscure' }[m.level] || 'mixed', topic: { math: 'math', pop: 'pop culture' }[m.topic] || 'math and pop culture', open: !!m.open, by: String(m.by || '').slice(0, 14), at: Date.now() }); drawRooms();
}
function drawRooms() {
  for (const [k, r] of rooms) if (Date.now() - r.at > 9000) rooms.delete(k);
  const list = [...rooms.values()].sort((a, b) => b.open - a.open || b.n - a.n).slice(0, 8);
  $('rooms').replaceChildren(...(list.length ? list.map((r) => el('li', {}, el('div', {}, el('strong', { textContent: `${r.by}’s room` }), `${r.n} of ${MAX_PLAYERS} players, ${r.level} ${r.topic}${r.open ? '' : ', game in progress'}`), el('button', { type: 'button', className: 'btn', textContent: r.open ? 'Join' : 'Watch', disabled: r.n >= MAX_PLAYERS, onclick: () => enter({ code: r.code }) })))
    : [el('li', { className: 'none', textContent: 'Nobody’s hosting in public right now. “Play now” opens a room others can find.' })]));
}

$('entry').onsubmit = (e) => { e.preventDefault(); if (!$('invite').hidden) enter({ code: invited }); else if (document.activeElement === $('code')) $('joinCode').click(); };
$('quick').onclick = () => { const r = [...rooms.values()].filter((r) => r.open && r.n < MAX_PLAYERS && Date.now() - r.at < 7000).sort((a, b) => b.n - a.n)[0]; enter(r ? { code: r.code } : { code: newCode(), host: true, settings: { public: true, level: 'mix' } }); };
$('host').onclick = () => enter({ code: newCode(), host: true });
$('practice').onclick = () => enter({ code: 'SOLO', host: true, solo: true, bots: 3 });
$('joinCode').onclick = () => { const c = cleanCode($('code').value); if (c.length === 4) enter({ code: c }); else { $('homeMsg').textContent = 'Room codes are 4 letters.'; $('code').focus(); } };
$('notInvite').onclick = () => { if (room) room.leave(); home(); };
document.querySelectorAll('[data-leave]').forEach((b) => (b.onclick = () => { room?.leave(); home(); }));

/* ---------- lobby ---------- */
const OPTIONS = [
  ['topic', 'Topic', [['both', 'Both'], ['math', 'Math'], ['pop', 'Pop culture']]],
  ['level', 'Prompts', [['easy', 'Known'], ['medium', 'Niche'], ['hard', 'Obscure'], ['mix', 'Mix']], (s) => ({
    math: { easy: 'Theorems, mathematicians, curves, paradoxes', medium: 'Conjectures, inequalities, Fields medalists, things named after Euler', hard: 'Lemmas, axioms, topological spaces, sporadic groups' },
    pop: { easy: 'Movies, TV shows, singers, games, Pokémon', medium: 'Taylor Swift songs, Tom Hanks movies, sitcoms, anime', hard: 'Best Picture winners, Hitchcock movies, memes, girl groups' },
    both: { easy: 'Theorems, mathematicians, movies, Pokémon', medium: 'Conjectures, Fields medalists, Taylor Swift songs, anime', hard: 'Lemmas, sporadic groups, Best Picture winners, memes' },
  })[s.topic]?.[s.level] || 'All of it'],
  ['hearts', 'Hearts each', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]],
  ['pace', 'Fuse', [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['frantic', 'Frantic']]],
  ['public', 'Who can join', [[false, 'People with the code'], [true, 'Anyone']]],
];
function drawSettings() {
  const mine = room.hosting, opts = OPTIONS.filter((o) => room.net || o[0] !== 'public');
  const sig = mine + JSON.stringify(S.settings); if ($('settings').dataset.sig === sig) return;
  const f = document.activeElement?.name, was = $('settings').contains(document.activeElement);
  $('settings').dataset.sig = sig;
  $('settings').replaceChildren(...opts.map(([k, title, vals, notes]) => el('fieldset', { disabled: !mine }, el('legend', { textContent: title }),
    el('div', { className: 'seg' }, ...vals.map(([v, label]) => el('label', {}, el('input', { type: 'radio', name: k, checked: S.settings[k] === v, onchange: () => room.game?.setSettings({ [k]: v }, room.now()) }), el('span', { textContent: label })))),
    notes ? el('small', { textContent: notes(S.settings) }) : null)));
  if (was && f) $('settings').querySelector(`input[name="${f}"]:checked`)?.focus();
}
function drawLobby() {
  const host = room.hosting, n = S.players.length, solo = !room.net;
  $('lobbyTitle').textContent = solo ? 'Practice' : 'Room code'; $('bigcode').textContent = solo ? '' : room.code; $('bigcode').hidden = $('copy').hidden = solo;
  $('count').textContent = `${n} player${n === 1 ? '' : 's'}`;
  $('people').replaceChildren(...S.players.map((p) => el('li', { className: p.on ? '' : 'off' }, el('i', { html: avatar(p.look) }), el('span', {}, p.name, ' ', el('em', { textContent: [p.id === me ? 'you' : '', p.id === S.hostId && !solo ? 'host' : '', p.bot ? 'bot' : '', p.on ? '' : 'reconnecting', p.wins ? `${p.wins} win${p.wins > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') })),
    host && p.id !== me ? el('button', { className: 'link', textContent: 'Remove', 'aria-label': `Remove ${p.name}`, onclick: () => room.kick(p.id) }) : null)));
  $('start').hidden = $('addBot').hidden = !host; $('start').disabled = n < 2; $('addBot').disabled = n >= MAX_PLAYERS;
  const h = S.players.find((p) => p.id === S.hostId);
  $('lobbyMsg').textContent = host ? (n < 2 ? 'You need at least one more player. Share the code or add a bot.' : '') : `Waiting for ${h ? h.name : 'the host'} to start.`;
  drawSettings();
}
$('start').onclick = () => { unlock(); room.game?.start(room.now()); };
$('addBot').onclick = () => room.game?.addBot(room.now());
$('copy').onclick = async () => {
  const url = location.origin + location.pathname + '#' + room.code;
  try { await navigator.clipboard.writeText(url); $('copy').textContent = 'Copied'; } catch { prompt('Copy this link', url); }
  setTimeout(() => ($('copy').textContent = 'Copy invite link'), 1800);
};

/* ---------- game ---------- */
const HEART = '<svg viewBox="0 0 7 6" shape-rendering="crispEdges"><path d="M1 0h2v1h1v-1h2v1h1v2h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-2h1z" fill="#ff5a6e"/><path d="M1 1h1v1h-1z" fill="#fff"/></svg>';
const mineNow = () => S?.phase === 'play' && S.turn === me;
function place() {
  const i0 = Math.max(0, S.players.findIndex((p) => p.id === me)), n = S.players.length;
  return S.players.map((p, i) => { const a = Math.PI / 2 + ((i - i0) / n) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
}
function drawSeats() {
  const spots = place(), sig = S.players.map((p) => p.id + p.name + p.look).join();
  if (sig !== seatSig) {
    seatSig = sig; $('ring').classList.toggle('crowd', S.players.length > 6);
    $('seats').replaceChildren(...S.players.map((p, i) => { const s = el('li', { className: 'seat' }, el('div', { className: 'av', html: avatar(p.look) }), el('b', { textContent: p.id === me ? 'You' : p.name }), el('div', { className: 'hearts' }), el('div', { className: 'pearl' }, el('i'))); s.dataset.id = p.id; s.style.setProperty('--x', 50 + spots[i][0] * 41 + '%'); s.style.setProperty('--y', 48 + spots[i][1] * 36 + '%'); return s; }));
  }
  S.players.forEach((p, i) => {
    const s = $('seats').children[i], h = s.querySelector('.hearts'), hs = Math.min(9, Math.max(0, p.hearts | 0));
    s.classList.toggle('turn', S.turn === p.id && S.phase !== 'over'); s.classList.toggle('out', hs === 0); s.classList.toggle('off', !p.on);
    const want = hs ? HEART.repeat(hs) : p.gone ? 'left' : p.on ? (p.said || S.round > 0 && p.gone === false ? 'out' : 'watching') : 'left';
    if (h.dataset.w !== String(want)) { h.dataset.w = want; h.innerHTML = want; h.setAttribute('aria-label', hs ? `${hs} hearts` : want); }
    s.querySelector('i').style.width = Math.min(100, (p.pearl / PEARL) * 100) + '%';
  });
  const t = S.players.findIndex((p) => p.id === (S.phase === 'over' ? S.winner : S.turn)), [x, y] = spots[t] || [0, 0], pull = S.players.length > 6 ? 9 : 12;
  $('fishSpot').style.setProperty('--fx', 50 + x * pull + '%'); $('fishSpot').style.setProperty('--fy', 50 + y * pull * (y > 0 ? .3 : .8) + '%');
  fish.look = [x, y];
}
const seat = (id) => [...$('seats').children].find((s) => s.dataset.id === id);
function flash(id, cls, text) {
  const s = seat(id); if (!s) return;
  s.classList.remove(cls); void s.offsetWidth; s.classList.add(cls); setTimeout(() => s.classList.remove(cls), 600);
  if (text) { s.querySelector('.pop')?.remove(); const p = el('span', { className: 'pop', textContent: text }); s.append(p); setTimeout(() => p.remove(), 1500); }
}
const nameOf = (id) => (id === me ? 'You' : S.players.find((p) => p.id === id)?.name || 'Someone');
const say = (t) => ($('live').textContent = t);
const why = (t, bad) => { $('why').textContent = t; $('why').classList.toggle('bad', !!bad); };
const KEYS = { expr: ['+', '−', '×', '÷', '^', '(', ')', '√', '!'], func: ['x', '^', '(', ')', '+', '−', 'sin(', 'cos(', '√(', 'e^'], tuple: [',', '−'] };
function setKeys(kind) {
  $('keys').replaceChildren(...(KEYS[kind] || []).map((k) => el('button', { type: 'button', textContent: k.length > 1 && k.endsWith('(') ? k.slice(0, -1) : k, onpointerdown: (e) => e.preventDefault(), onclick: () => { const i = $('say'), a = i.selectionStart ?? i.value.length; i.setRangeText(k === ',' ? ', ' : k, a, i.selectionEnd ?? a, 'end'); i.focus(); typedNow(); } })));
  $('say').inputMode = kind === 'tuple' ? 'numeric' : 'text';
}
function upIn() { const a = S.players.filter((p) => p.hearts > 0 || p.id === S.turn), i = a.findIndex((p) => p.id === me), t = a.findIndex((p) => p.id === S.turn); return i < 0 ? 0 : (i - t + a.length) % a.length; }
function idle() {
  const p = S.players.find((q) => q.id === me);
  if (!p || p.hearts <= 0) return why(S.round && p?.gone === false ? 'You’re out. Watch the rest.' : 'You’re watching. You’ll be in the next game.');
  if (S.phase === 'read') return why(S.turn === me ? 'You go first.' : `${nameOf(S.turn)} goes first.`);
  if (mineNow()) return why('Your turn!', true);
  const u = upIn(); why(u === 1 ? 'You’re next. Type ahead if you like.' : `Up in ${u} turns. Type ahead if you like.`);
}

function render(state) {
  const first = !S; S = state;
  if (S.phase === 'lobby') { show('lobby'); drawLobby(); lastEv = S.ev.n; lastPrompt = ''; return; }
  if ($('play').hidden) { show('play'); seatSig = ''; $('say').value = ''; $('say').focus(); }
  litAt = performance.now() - (S.burn || 0);
  $('where').textContent = room.net ? `Room ${room.code}` : 'Practice';
  drawSeats();
  const ev = S.ev, isNew = ev.n !== lastEv; lastEv = ev.n;

  const pk = S.round + JSON.stringify(S.prompt), info = promptInfo(S.prompt);
  if (pk !== lastPrompt) { lastPrompt = pk; $('say').value = ''; $('say').placeholder = info.format; setKeys(info.kind); fish.reset(); $('typed').textContent = ''; }
  if (S.phase !== 'boom' && fish.popped) fish.reset();

  let title, sub = '';
  if (S.phase === 'over') { const w = S.players.find((p) => p.id === S.winner); title = !w ? 'Nobody’s left' : w.id === me ? 'You win!' : `${w.name} wins!`; sub = w ? `${w.said} answer${w.said === 1 ? '' : 's'} right, ${w.hearts} heart${w.hearts === 1 ? '' : 's'} to spare` : ''; }
  else if (S.phase === 'boom' && ev.type === 'boom') { title = `${nameOf(ev.id)} popped${ev.out ? (ev.id === me ? ' and you’re out' : ' and is out') : ''}!`; sub = ev.could?.length ? `${promptText(S.prompt).replace(/^./, (c) => c.toUpperCase())}: ${ev.could.join(info.kind === 'tuple' ? '; ' : ', ')} would have worked` : ''; }
  else { title = 'Name ' + promptText(S.prompt); sub = S.phase === 'read' ? (S.drained ? 'Lots of those are used up. New prompt!' : 'Get ready') : ''; }
  if ($('prompt').textContent !== title) { $('prompt').textContent = title; $('promptBox').classList.toggle('long', title.length > 46); if (S.phase === 'read') say(title); }
  $('sub').textContent = sub;

  $('used').replaceChildren(...S.used.map((u) => { const d = el('i'); d.style.background = LOOKS[Math.abs(u.by | 0) % 10]; return el('li', {}, d, u.show); }));
  $('used').scrollLeft = 1e6;
  const over = S.phase === 'over'; $('answer').hidden = $('used').hidden = over; $('after').hidden = !over;
  $('again').hidden = $('toLobby').hidden = !room.hosting; $('afterMsg').textContent = over && !room.hosting ? `Waiting for ${nameOf(S.hostId)} to start another.` : '';
  $('answer').classList.toggle('mine', mineNow()); $('pass').disabled = !mineNow();

  if (S.turnNo !== lastTurn) {
    lastTurn = S.turnNo; $('typed').textContent = ''; idle();
    if (mineNow()) { sfx.yours(); navigator.vibrate?.(60); $('say').focus(); say('Your turn'); if ($('say').value) typedNow(); }
  } else if (isNew && ['lit', 'round', 'start', 'host'].includes(ev.type)) { idle(); if (ev.type === 'lit' && mineNow()) { sfx.yours(); $('say').focus(); } }

  if (!isNew || first) return;
  if (ev.type === 'yes') {
    flash(ev.id, 'said', ev.heart ? `${ev.show}, extra heart!` : `${ev.pts >= 75 ? 'Deep cut! ' : ''}${ev.show} +${ev.pts}`);
    if (ev.id === me) $('say').value = '';
    ev.heart ? sfx.heart() : mineNow() || sfx.pass();
  } else if (ev.type === 'no') {
    if (ev.id === me) { const r = check(S.prompt, ev.raw); wrong(ev.why, r.why === ev.why ? r.ask : null); } else { flash(ev.id, 'hit', ev.raw); sfx.no(); }
  } else if (ev.type === 'boom') {
    const r = $('fishSpot').getBoundingClientRect(); water.boom(r.x + r.width / 2, r.y + r.height / 2); fish.pop(); sfx.boom(); navigator.vibrate?.([120, 40, 200]);
    flash(ev.id, 'hit', '−1 heart'); $('typed').textContent = ''; $('say').value = ''; why(''); say(title);
  } else if (ev.type === 'over') { fish.reset(); sfx.win(); say(title); }
  else if (ev.type === 'left') why(`${ev.name} left.`);
}
let lastWrong = '', wrongAt = 0;
function wrong(t, ask) {
  if (t === lastWrong && performance.now() - wrongAt < 1500) return;
  lastWrong = t; wrongAt = performance.now(); why(t, true); sfx.no();
  if (ask) $('why').append(el('span', { className: 'asks' }, ...ask.map((a) => el('button', { type: 'button', textContent: a, onpointerdown: (e) => e.preventDefault(), onclick: () => { $('say').value = a; wrongAt = 0; $('answer').requestSubmit(); } }))));
  const r = document.querySelector('.answer-row'); r.classList.remove('shake'); void r.offsetWidth; r.classList.add('shake'); $('say').select();
}
$('answer').onsubmit = (e) => {
  e.preventDefault(); unlock(); const v = $('say').value.trim(); if (!S || !v) return;
  if (!mineNow()) { if (S.phase === 'play') why('Not your turn yet. Your answer will wait here.'); return; }
  const r = check(S.prompt, v), dup = r.key !== undefined && S.used.find((u) => u.k === r.key);
  if (r.key === undefined || dup) wrong(dup ? `${dup.show} was already used` : r.why, r.ask);
  room.answer(v);
};
let typTimer = 0;
function typedNow() { if (!mineNow() || typTimer) return; typTimer = setTimeout(() => { typTimer = 0; if (mineNow()) room.typing($('say').value); }, 130); }
$('say').oninput = typedNow;
function typing(from, s) { if (S?.turn === from && S.phase === 'play' && from !== me) $('typed').textContent = s; }
$('again').onclick = () => room.game?.start(room.now());
$('toLobby').onclick = () => room.game?.lobby(room.now());
const drawMute = () => { $('mute').textContent = isMuted() ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', isMuted()); };
$('mute').onclick = () => { setMuted(!isMuted()); unlock(); drawMute(); }; drawMute();

/* ---------- clocks ---------- */
function frame(t) {
  requestAnimationFrame(frame);
  if (!$('home').hidden) { hero.want = Math.max(0.12, hero.want - 0.0022); hero.draw(t); water.want = Math.max(0, hero.want - 0.3) * .9; }
  if (!$('play').hidden && S) {
    const p = S.phase === 'play' ? Math.min(1, (t - litAt) / (S.maxBurn || 30000)) : 0;
    if (S.phase !== 'boom') { fish.want = p; water.want = p; } else water.want = 0;
    fish.draw(t);
    if (S.phase === 'play' && t > nextTick) { sfx.tick(p); nextTick = t + 950 - p * 720; }
  }
  water.draw(t);
}
requestAnimationFrame(frame);
$('poke').onclick = () => { unlock(); if (hero.want > 0.9) { hero.pop(); sfx.boom(); const r = $('heroFish').getBoundingClientRect(); water.boom(r.x + r.width / 2, r.y + r.height / 2); setTimeout(() => hero.reset(), 1500); } else if (!hero.popped) { hero.want = Math.min(1, hero.want + 0.2); hero.kick = 1; sfx.tick(hero.want); } };

// A worker keeps time even when the host's tab is in the background.
const beat = () => room?.tick();
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),100)']))); w.onmessage = beat; w.onerror = () => setInterval(beat, 100); } catch { setInterval(beat, 100); }
setInterval(() => {
  if (room?.game && room.net && S?.settings.public) net.pub(LOBBY, { code: room.code, n: S.players.length, level: S.settings.level, topic: S.settings.topic, open: S.phase === 'lobby' || S.phase === 'over', by: S.players.find((p) => p.id === S.hostId)?.name });
  if (!$('home').hidden) drawRooms();
}, 2500);
const netMsg = (on) => document.querySelectorAll('[data-net]').forEach((e) => (e.textContent = on || !room?.net ? '' : 'Reconnecting…'));
net.watch.add(netMsg);
addEventListener('pagehide', () => room?.stepAside());
document.addEventListener('visibilitychange', () => { if (!document.hidden) net.wake(); });
// Keep the big fish on whole device pixels so its squares stay square.
const fitFish = () => { const r = $('ring').getBoundingClientRect(), d = devicePixelRatio || 1; if (r.width) $('fishSpot').style.width = 112 * Math.max(1, Math.floor(Math.min(r.width, r.height) * 1.04 / 112 * d) / d) + 'px'; };
new ResizeObserver(fitFish).observe($('ring'));
const fit = () => document.documentElement.style.setProperty('--vh', (visualViewport?.height || innerHeight) + 'px');
visualViewport?.addEventListener('resize', () => { fit(); if (!$('play').hidden) scrollTo(0, 0); }); fit();

/* ---------- arriving ---------- */
const invited = cleanCode(location.hash), back = store.get('pp-room');
drawRooms(); net.sub(LOBBY, sawRoom);
if (invited.length === 4) {
  $('invite').hidden = false; $('choices').hidden = true; $('roomsBox').hidden = true; $('joinInvite').textContent = `Join room ${invited}`;
  if (back === invited) enter({ code: invited }); else if (!$('name').value) $('name').focus();
}
addEventListener('hashchange', () => location.reload());
