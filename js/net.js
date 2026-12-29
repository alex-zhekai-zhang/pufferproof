// Rooms talk through free public MQTT relays over secure WebSockets, so the game
// needs no server of its own. Every message goes out on all connected relays and
// duplicates are dropped, so one relay going down doesn't end a game.
const RELAYS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
const enc = new TextEncoder(), dec = new TextDecoder();
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head, body) {
  const len = []; let n = body.length;
  do { let d = n % 128; n = n >> 7; if (n) d |= 128; len.push(d); } while (n);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = head; out.set(len, 1); out.set(body, 1 + len.length);
  return out;
}
export const uid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 36).toString(36)).join('');

class Relay {
  constructor(url, net) { this.url = url; this.net = net; this.up = false; this.wait = 1000; this.open(); }
  open() {
    if (this.net.closed) return;
    let ws;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { return; }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0); this.heard = Date.now();
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('pp' + uid(14))]));
    ws.onmessage = (e) => { this.heard = Date.now(); this.feed(new Uint8Array(e.data)); };
    ws.onclose = () => this.down(ws);
    ws.onerror = () => {};
    this.guard = setTimeout(() => { if (!this.up && this.ws === ws) { try { ws.close(); } catch {} this.down(ws); } }, 12000);
  }
  down(ws) {
    if (this.ws !== ws) return;
    this.ws = null; clearTimeout(this.guard);
    const was = this.up; this.up = false; if (was) this.net.changed();
    if (!this.net.closed) setTimeout(() => this.open(), this.wait + Math.random() * 500);
    this.wait = Math.min(this.wait * 2, 15000);
  }
  send(p) { if (this.up && this.ws?.readyState === 1) this.ws.send(p); }
  sub(t) { this.send(packet(0x82, [0, 1 + Math.floor(Math.random() * 250), ...str(t), 0])); }
  unsub(t) { this.send(packet(0xa2, [0, 1 + Math.floor(Math.random() * 250), ...str(t)])); }
  beat() {
    if (!this.up) return;
    if (Date.now() - this.heard > 45000) { const w = this.ws; try { w.close(); } catch {} this.down(w); } else this.send(new Uint8Array([0xc0, 0]));
  }
  feed(d) {
    const b = new Uint8Array(this.buf.length + d.length); b.set(this.buf); b.set(d, this.buf.length);
    let p = 0;
    for (;;) {
      if (b.length - p < 2) break;
      let len = 0, sh = 0, q = p + 1, done = false;
      while (q < b.length && sh < 28) { const c = b[q++]; len |= (c & 127) << sh; sh += 7; if (!(c & 128)) { done = true; break; } }
      if (!done || b.length < q + len) break;
      const type = b[p] >> 4, qos = (b[p] >> 1) & 3, body = b.subarray(q, q + len);
      p = q + len;
      if (type === 2) {
        if (body[1] !== 0) { this.ws.close(); return; }
        this.up = true; this.wait = 1000; clearTimeout(this.guard);
        for (const t of this.net.topics.keys()) this.sub(t);
        this.net.changed();
      } else if (type === 3) {
        const tl = (body[0] << 8) | body[1];
        this.net.receive(dec.decode(body.subarray(2, 2 + tl)), body.subarray(2 + tl + (qos ? 2 : 0)));
      }
    }
    this.buf = b.slice(p);
  }
}

export class Net {
  constructor(relays = RELAYS) {
    this.topics = new Map(); this.dedupe = new Set(); this.watch = new Set(); this.closed = false;
    this.relays = relays.map((u) => new Relay(u, this));
    this.timer = setInterval(() => this.relays.forEach((r) => r.beat()), 15000);
  }
  get online() { return this.relays.some((r) => r.up); }
  changed() { this.watch.forEach((f) => f(this.online)); }
  ready(ms = 9000) {
    if (this.online) return Promise.resolve(true);
    return new Promise((res) => {
      const f = (on) => { if (on) { this.watch.delete(f); clearTimeout(t); res(true); } };
      const t = setTimeout(() => { this.watch.delete(f); res(false); }, ms);
      this.watch.add(f);
    });
  }
  sub(t, f) { this.topics.set(t, f); this.relays.forEach((r) => r.sub(t)); }
  unsub(t) { this.topics.delete(t); this.relays.forEach((r) => r.unsub(t)); }
  pub(t, m) {
    const p = packet(0x30, [...str(t), ...enc.encode(JSON.stringify({ ...m, m: uid(8) }))]);
    this.relays.forEach((r) => r.send(p));
  }
  receive(t, bytes) {
    const f = this.topics.get(t); if (!f || bytes.length > 60000) return;
    let m; try { m = JSON.parse(dec.decode(bytes)); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.m !== 'string' || this.dedupe.has(m.m)) return;
    this.dedupe.add(m.m);
    if (this.dedupe.size > 800) { const it = this.dedupe.values(); for (let i = 0; i < 400; i++) this.dedupe.delete(it.next().value); }
    try { f(m); } catch (e) { console.warn('bad message', e); }
  }
  // After a phone wakes up, dead sockets can look open. Start over.
  wake() { this.relays.forEach((r) => { r.wait = 1000; if (r.ws && Date.now() - r.heard > 20000) { const w = r.ws; try { w.close(); } catch {} r.down(w); } }); }
  close() { this.closed = true; clearInterval(this.timer); this.relays.forEach((r) => { try { r.ws?.close(); } catch {} }); }
}
