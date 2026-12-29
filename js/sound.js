let ac = null, muted = localStorage.getItem('pp-mute') === '1';
export const isMuted = () => muted;
export function setMuted(v) { muted = v; localStorage.setItem('pp-mute', v ? '1' : '0'); }
export function unlock() { try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch {} }
function tone(f, len, { type = 'sine', to = f, vol = 0.12, at = 0 } = {}) {
  if (muted || !ac || ac.state !== 'running') return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
export const sfx = {
  tick: (p) => tone(520 + p * 420, 0.05, { type: 'triangle', vol: 0.05 + p * 0.06 }),
  pass: () => { tone(330, 0.16, { to: 700, vol: 0.11 }); },
  yours: () => { tone(660, 0.12, { vol: 0.13 }); tone(990, 0.18, { at: 0.1, vol: 0.13 }); },
  no: () => tone(190, 0.2, { type: 'square', to: 120, vol: 0.05 }),
  heart: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, { at: i * 0.07 })),
  win: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.26, { at: i * 0.1, type: 'triangle' })),
  boom() {
    if (muted || !ac || ac.state !== 'running') return;
    const n = ac.sampleRate * 0.5, b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 0.35; s.buffer = b; s.connect(g).connect(ac.destination); s.start();
    tone(170, 0.45, { to: 40, vol: 0.3 });
  },
};
