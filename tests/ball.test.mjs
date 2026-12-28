import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL_R, HOOP_Y, hoopX } from '../src/sim/court.js';
import { newBall, outOfBounds, solveArc, stepBall } from '../src/sim/ball.js';

test('a dropped ball bounces and stays finite', () => {
  const b = newBall();
  b.y = 2.4;
  b.vy = 0;
  let bounced = false;
  for (let i = 0; i < 180; i++) {
    stepBall(b, 1 / 60, (kind) => { if (kind === 'bounce') bounced = true; });
    assert.equal(Number.isFinite(b.x + b.y + b.z + b.vy), true);
  }
  assert.equal(bounced, true);
  assert.ok(b.y >= BALL_R - 1e-6);
});

test('a ball dropped through the rim counts as a make', () => {
  const b = newBall();
  b.x = hoopX(1);
  b.y = HOOP_Y + 0.35;
  b.z = 0;
  b.vy = -2;
  let scored = 0;
  for (let i = 0; i < 40; i++) scored = stepBall(b) || scored;
  assert.equal(scored, 1);
});

test('a ball aimed at the rim can hit iron', () => {
  const b = newBall();
  b.x = hoopX(1) + 0.23;
  b.y = HOOP_Y + 0.2;
  b.z = 0;
  b.vy = -1.5;
  let rim = false;
  for (let i = 0; i < 30; i++) stepBall(b, 1 / 60, (kind) => { if (kind === 'rim') rim = true; });
  assert.equal(rim, true);
});

test('solveArc reaches the hoop area', () => {
  const from = { x: 4, y: 2.1, z: 1.2 };
  const hx = hoopX(1);
  const v = solveArc(from, hx, HOOP_Y, 0, 1.05);
  const b = { ...newBall(), ...from, ...v };
  let closest = 99;
  for (let i = 0; i < 80; i++) {
    stepBall(b);
    closest = Math.min(closest, Math.hypot(b.x - hx, b.y - HOOP_Y, b.z));
  }
  assert.ok(closest < 0.45, `closest ${closest}`);
});

test('out of bounds uses the ball, not a goal line', () => {
  const b = newBall();
  b.x = 20;
  assert.equal(outOfBounds(b), true);
  b.x = 0;
  b.z = 0;
  assert.equal(outOfBounds(b), false);
});
