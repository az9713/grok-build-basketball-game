// One integrator for live flight, shot preview, and rebound prediction.
import {
  BALL_R, BOARD_BOTTOM, BOARD_TOP, BOARD_W, DT, G, HALF_L, HALF_W,
  HOOP_R, HOOP_Y, RIM_TUBE, THREE_CORNER, THREE_R, boardX, hoopX,
} from './court.js';

export { BALL_R, DT, G };

export function newBall() {
  return {
    x: 0, y: BALL_R, z: 0,
    vx: 0, vy: 0, vz: 0,
    wx: 0, wy: 0, wz: 0,
  };
}

export function copyBall(dst, src) {
  dst.x = src.x; dst.y = src.y; dst.z = src.z;
  dst.vx = src.vx; dst.vy = src.vy; dst.vz = src.vz;
  dst.wx = src.wx; dst.wy = src.wy; dst.wz = src.wz;
  return dst;
}

const tmp = newBall();

export function stepBall(b, dt = DT, hit = null) {
  const speed = Math.hypot(b.vx, b.vy, b.vz);
  const air = b.y > BALL_R + 0.012 || Math.abs(b.vy) > 0.45;
  if (air) {
    const drag = 0.018 * speed;
    b.vx += (-drag * b.vx + 0.0032 * (b.wy * b.vz - b.wz * b.vy)) * dt;
    b.vy += (-drag * b.vy + 0.0032 * (b.wz * b.vx - b.wx * b.vz) - G) * dt;
    b.vz += (-drag * b.vz + 0.0032 * (b.wx * b.vy - b.wy * b.vx)) * dt;
    b.wx *= 1 - 0.28 * dt;
    b.wy *= 1 - 0.28 * dt;
    b.wz *= 1 - 0.28 * dt;
  } else {
    const h = Math.hypot(b.vx, b.vz);
    const loss = Math.min(h, (2.4 + 0.04 * h * h) * dt);
    const f = h ? 1 - loss / h : 0;
    b.vx *= f;
    b.vz *= f;
    b.vy = 0;
    b.y = BALL_R;
    b.wx = b.vz / BALL_R;
    b.wz = -b.vx / BALL_R;
  }

  const px = b.x;
  const py = b.y;
  const pz = b.z;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  if (b.y < BALL_R) {
    b.y = BALL_R;
    const impact = -b.vy;
    if (impact > 0.55) {
      b.vy = impact * 0.76;
      b.vx *= 0.86;
      b.vz *= 0.86;
      b.wx = b.vz / BALL_R;
      b.wz = -b.vx / BALL_R;
      if (hit && impact > 1.1) hit('bounce', impact);
    } else {
      b.vy = 0;
    }
  }

  collideBoard(b, 1, hit);
  collideBoard(b, -1, hit);
  collideRim(b, 1, py, hit);
  collideRim(b, -1, py, hit);
  return scored(b, py);
}

function collideBoard(b, dir, hit) {
  const xBoard = boardX(dir);
  const inward = dir > 0 ? -1 : 1;
  const face = xBoard + inward * 0.02;
  const crossed = dir > 0 ? b.x + BALL_R > face && b.x < face + 0.35 : b.x - BALL_R < face && b.x > face - 0.35;
  if (!crossed) return;
  if (Math.abs(b.z) > BOARD_W / 2 + BALL_R) return;
  if (b.y < BOARD_BOTTOM - BALL_R || b.y > BOARD_TOP + BALL_R) return;
  const hitting = dir > 0 ? b.vx > 0 : b.vx < 0;
  b.x = face - inward * BALL_R;
  if (hitting) {
    b.vx *= -0.62;
    b.vy *= 0.92;
    b.vz *= 0.92;
    if (hit) hit('board', Math.abs(b.vx));
  }
}

function collideRim(b, dir, prevY, hit) {
  const hx = hoopX(dir);
  const dx = b.x - hx;
  const dz = b.z;
  const horiz = Math.hypot(dx, dz);
  if (horiz < 1e-5) return;
  const rx = hx + (dx / horiz) * HOOP_R;
  const rz = (dz / horiz) * HOOP_R;
  const cx = b.x - rx;
  const cy = b.y - HOOP_Y;
  const cz = b.z - rz;
  const d = Math.hypot(cx, cy, cz);
  const minD = BALL_R + RIM_TUBE;
  if (d >= minD || d < 1e-6) return;
  const nx = cx / d;
  const ny = cy / d;
  const nz = cz / d;
  b.x += nx * (minD - d);
  b.y += ny * (minD - d);
  b.z += nz * (minD - d);
  const vn = b.vx * nx + b.vy * ny + b.vz * nz;
  if (vn < 0) {
    const j = -1.55 * vn;
    b.vx += j * nx;
    b.vy += j * ny;
    b.vz += j * nz;
    if (hit) hit('rim', -vn);
  }
}

function scored(b, prevY) {
  for (const dir of [1, -1]) {
    const hx = hoopX(dir);
    const through = prevY > HOOP_Y && b.y <= HOOP_Y && b.vy < 0;
    if (!through) continue;
    const r = Math.hypot(b.x - hx, b.z);
    if (r < HOOP_R - BALL_R * 0.35) return dir;
  }
  return 0;
}

export function path(ball, seconds = 2.4, every = 4) {
  copyBall(tmp, ball);
  const out = [];
  const steps = Math.round(seconds * 60);
  for (let i = 1; i <= steps; i++) {
    stepBall(tmp, DT, null);
    if (i % every === 0) out.push({ t: i * DT, x: tmp.x, y: tmp.y, z: tmp.z });
  }
  return out;
}

export function solveArc(from, tx, ty, tz, hang) {
  let vx = (tx - from.x) / hang;
  let vz = (tz - from.z) / hang;
  let vy = (ty - from.y) / hang + 0.5 * G * hang;
  for (let k = 0; k < 6; k++) {
    copyBall(tmp, { ...from, vx, vy, vz, wx: 0, wy: 0, wz: 0 });
    const n = Math.max(1, Math.round(hang * 60));
    for (let i = 0; i < n; i++) stepBall(tmp, DT, null);
    vx += (tx - tmp.x) / hang;
    vy += (ty - tmp.y) / hang;
    vz += (tz - tmp.z) / hang;
  }
  return { vx, vy, vz };
}

export function outOfBounds(b) {
  return Math.abs(b.x) > HALF_L + BALL_R || Math.abs(b.z) > HALF_W + BALL_R;
}

export function isThree(x, z, attackDir) {
  const hx = hoopX(attackDir);
  const dx = Math.abs(x - hx);
  const distHoop = Math.hypot(x - hx, z);
  const corner = Math.abs(z) > HALF_W - 0.9 && dx < 4.2;
  if (corner) return Math.abs(z) >= THREE_CORNER - 0.05;
  return distHoop >= THREE_R;
}
