// WebAudio synthesized sounds — no audio files. Lazy init on first gesture.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination); osc.start(t0); osc.stop(t0 + dur + 0.02);
}
export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.025); },
  ember() { tone(880, 0.12, 'sine', 0.09, 1320); },
  key() { tone(659, 0.14, 'triangle', 0.12); tone(988, 0.22, 'triangle', 0.12, null, 0.1); },
  unlock() { tone(392, 0.16, 'square', 0.06); tone(587, 0.24, 'square', 0.06, null, 0.13); },
  hurt() { tone(220, 0.3, 'sawtooth', 0.13, 70); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, null, i * 0.16)); },
  click() { tone(620, 0.06, 'sine', 0.07); },
};
