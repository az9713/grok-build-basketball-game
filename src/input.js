const KEY = {
  Space: 'pass',
  KeyJ: 'pass',
  KeyK: 'shoot',
  KeyL: 'gather',
  KeyQ: 'switch',
  KeyE: 'steal',
  KeyF: 'jump',
};

const down = {};
const held = {};
let press = {};
let release = {};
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
  if (e.repeat || /INPUT|SELECT|BUTTON/.test(e.target.tagName)) return;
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
  const x = (down.KeyD || down.ArrowRight ? 1 : 0) - (down.KeyA || down.ArrowLeft ? 1 : 0);
  const z = (down.KeyS || down.ArrowDown ? 1 : 0) - (down.KeyW || down.ArrowUp ? 1 : 0);
  const sprint = !!(down.ShiftLeft || down.ShiftRight);
  const h = {};
  for (const k of Object.keys(held)) h[k] = (performance.now() - held[k]) / 1000;
  const out = { mx: x, mz: z, sprint, press, release, held: h };
  press = {};
  release = {};
  return out;
}
