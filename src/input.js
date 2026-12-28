const KEY = {
  Space: 'pass',
  KeyJ: 'pass',
  KeyK: 'shoot',
  KeyL: 'gather',
  KeyQ: 'switch',
  KeyE: 'steal',
  KeyF: 'jump',
};
const PAD = { 0: 'pass', 1: 'shoot', 2: 'steal', 3: 'jump', 5: 'switch' };

const down = {};
const held = {};
let press = {};
let release = {};
const padPrev = {};
export const stick = { x: 0, z: 0, s: false };
export const taps = new Set();

export function on(name, t = performance.now()) {
  if (held[name] == null) {
    held[name] = t;
    press[name] = true;
  }
}

export function off(name) {
  if (held[name] != null) {
    release[name] = (performance.now() - held[name]) / 1000;
    delete held[name];
  }
}

addEventListener('keydown', (e) => {
  if (e.repeat || /INPUT|SELECT/.test(e.target.tagName)) return;
  const menuOpen = document.getElementById('menu')?.style.display !== 'none';
  if (e.target.tagName === 'BUTTON' && menuOpen) return;
  down[e.code] = 1;
  taps.add(e.code);
  if (KEY[e.code]) on(KEY[e.code]);
  if (/Space|Arrow/.test(e.code)) e.preventDefault();
});

addEventListener('keyup', (e) => {
  delete down[e.code];
  if (KEY[e.code]) off(KEY[e.code]);
});

addEventListener('blur', () => {
  for (const k of Object.keys(down)) delete down[k];
  for (const k of Object.keys(held)) delete held[k];
});

export function read() {
  let x = (down.KeyD || down.ArrowRight ? 1 : 0) - (down.KeyA || down.ArrowLeft ? 1 : 0);
  let z = (down.KeyS || down.ArrowDown ? 1 : 0) - (down.KeyW || down.ArrowUp ? 1 : 0);
  let sprint = !!(down.ShiftLeft || down.ShiftRight);
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (pad) {
    if (Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > 0.2) {
      x = pad.axes[0];
      z = pad.axes[1];
    }
    sprint ||= !!pad.buttons[7]?.pressed;
    for (const b of Object.keys(PAD)) {
      const v = !!pad.buttons[b]?.pressed;
      if (v && !padPrev[b]) on(PAD[b]);
      if (!v && padPrev[b]) off(PAD[b]);
      padPrev[b] = v;
    }
    if (pad.buttons[9]?.pressed && !padPrev[9]) taps.add('Escape');
    padPrev[9] = !!pad.buttons[9]?.pressed;
  }
  if (stick.x || stick.z) {
    x = stick.x;
    z = stick.z;
    sprint ||= stick.s;
  }
  const h = {};
  for (const k of Object.keys(held)) h[k] = (performance.now() - held[k]) / 1000;
  const out = { mx: x, mz: z, sprint, press, release, held: h };
  press = {};
  release = {};
  return out;
}
