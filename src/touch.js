// Phone controls from the football reference: floating left stick, three buttons
// whose job follows possession, and a tap on a team-mate.
import { on, off, stick, taps } from './input.js';

const REACH = 58;
export const tapped = [];
let mine = null;
const buttons = {};

function el(id, text, parent) {
  const node = document.createElement(id === 'stk' ? 'div' : 'button');
  node.id = id;
  node.innerHTML = text;
  parent.append(node);
  return node;
}

export function init() {
  const pad = document.createElement('div');
  pad.id = 'pad';
  document.getElementById('hud').append(pad);
  const st = el('stk', '<i></i>', pad);
  const nub = st.firstChild;
  for (const [id, name] of [['bp', 'pass'], ['bs', 'shoot'], ['bt', 'jump']]) {
    const b = buttons[id] = el(id, '', pad);
    let act = null;
    const up = (e) => {
      e.stopPropagation();
      if (act) off(act);
      act = null;
      b.classList.remove('dn');
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.setPointerCapture(e.pointerId);
      act = id === 'bp' && !mine ? 'switch' : id === 'bs' && !mine ? 'steal' : name;
      on(act);
      taps.add('Touch');
      b.classList.add('dn');
    });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  }
  el('bz', 'II', pad).addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    taps.add('Escape');
  });
  el('bc', 'View', pad).addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    taps.add('KeyC');
  });

  const fingers = new Map();
  let lead = null;
  const clear = () => {
    lead = null;
    stick.x = stick.z = 0;
    stick.s = false;
    st.style.display = 'none';
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), far: 0 });
    if (lead == null && e.clientX < innerWidth * 0.45) lead = e.pointerId;
  });
  pad.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    let dx = e.clientX - f.x;
    let dy = e.clientY - f.y;
    let d = Math.hypot(dx, dy);
    f.far = Math.max(f.far, d);
    if (lead !== e.pointerId || f.far < 8) return;
    if (d > REACH * 1.5) {
      const k = 1 - (REACH * 1.5) / d;
      f.x += dx * k;
      f.y += dy * k;
      dx -= dx * k;
      dy -= dy * k;
      d = REACH * 1.5;
    }
    const k = Math.min(1, d / REACH) / (d || 1);
    stick.x = dx * k;
    stick.z = dy * k;
    stick.s = d > REACH * 1.12;
    st.style.cssText = `display:block;left:${f.x}px;top:${f.y}px`;
    st.className = stick.s ? 'run' : '';
    nub.style.transform = `translate(${dx * k * REACH}px, ${dy * k * REACH}px)`;
  });
  const end = (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (lead === e.pointerId) clear();
    if (e.type === 'pointerup' && f.far < 12) {
      taps.add('Touch');
      tapped.push({ x: e.clientX, y: e.clientY, held: (performance.now() - f.t) / 1000 });
    }
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  addEventListener('blur', () => { fingers.clear(); clear(); });
  addEventListener('contextmenu', (e) => e.preventDefault());
  label(false);
}

export function label(ours) {
  if (ours === mine) return;
  mine = ours;
  buttons.bp.textContent = ours ? 'Pass' : 'Switch';
  buttons.bs.textContent = ours ? 'Shoot' : 'Steal';
  buttons.bt.textContent = 'Jump';
}

export function ping(x, y, hit) {
  const d = document.createElement('div');
  d.className = 'ping' + (hit ? ' hit' : '');
  d.style.cssText = `left:${x}px;top:${y}px`;
  document.getElementById('pad').append(d);
  setTimeout(() => d.remove(), 380);
}
