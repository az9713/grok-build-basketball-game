let ac;
let out;
let bed;
let bedG;
let lastSay = 0;
export const opt = { sound: true, voice: true };

export function init() {
  if (ac) return ac.resume();
  ac = new AudioContext();
  out = ac.createGain();
  out.gain.value = 0.7;
  out.connect(ac.destination);
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  bed = ac.createBufferSource();
  bed.buffer = buf;
  bed.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 520;
  bedG = ac.createGain();
  bedG.gain.value = 0.04;
  bed.connect(filter).connect(bedG).connect(out);
  bed.start();
}

export function sleep(v) {
  if (!ac) return;
  if (v) ac.suspend();
  else ac.resume();
}

export function mute(v) {
  opt.sound = !v;
  if (out) out.gain.value = v ? 0 : 0.7;
}

export function muteVoice(v) {
  opt.voice = !v;
  if (v && window.speechSynthesis) speechSynthesis.cancel();
}

export function crowd(x) {
  if (!ac || !bedG) return;
  bedG.gain.setTargetAtTime(0.03 + Math.max(0, x) * 0.16, ac.currentTime, 0.3);
}

export function say(text, pri = 0) {
  if (!opt.voice || !opt.sound || !window.speechSynthesis) return;
  const now = performance.now();
  if (!pri && (speechSynthesis.speaking || now - lastSay < 2800)) return;
  if (pri) speechSynthesis.cancel();
  lastSay = now;
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.08;
  u.volume = 0.85;
  speechSynthesis.speak(u);
}

function env(g, a, p, d) {
  const t = ac.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(p, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function tone(f, type, a, p, d, f2) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = f;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, ac.currentTime + a + d);
  env(g, a, p, d);
  o.connect(g).connect(out);
  o.start();
  o.stop(ac.currentTime + a + d + 0.04);
}

function noise(dur) {
  const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function burst(f, p, d) {
  const s = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const g = ac.createGain();
  s.buffer = noise(d + 0.05);
  filter.type = 'bandpass';
  filter.frequency.value = f;
  env(g, 0.005, p, d);
  s.connect(filter).connect(g).connect(out);
  s.start();
}

export const sfx = {
  bounce: (v) => tone(140, 'sine', 0.004, Math.min(0.45, 0.08 + v * 0.03), 0.08, 70),
  dribble: () => tone(160, 'sine', 0.003, 0.18, 0.06, 80),
  rim: () => { tone(740, 'triangle', 0.002, 0.28, 0.18); tone(1480, 'sine', 0.002, 0.12, 0.12); },
  board: () => tone(220, 'square', 0.002, 0.12, 0.08, 90),
  swish: () => burst(2800, 0.22, 0.22),
  whistle: () => tone(2400, 'square', 0.01, 0.08, 0.22),
  score: () => { burst(700, 0.8, 1.1); burst(1400, 0.35, 0.9); },
};

export function play(name, ...args) {
  if (ac && opt.sound && sfx[name]) sfx[name](...args);
}
