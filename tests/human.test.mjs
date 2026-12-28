import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { TEAMS } from '../src/sim/data.js';
import { pickMate } from '../src/sim/ai.js';
import { rng } from '../src/sim/rng.js';

const mk = (human = 0, autoSwitch = true) => new Game({
  teams: [TEAMS[0], TEAMS[1]],
  seed: 21,
  human,
  quarterSec: 40,
  autoSwitch,
});

function live(g) {
  g.state = 'play';
  g.clock = 200;
  g.shotClock = 24;
  return g;
}

test('a held direction picks the teammate on that side', () => {
  const g = mk();
  const p = g.teams[0].players[0];
  const left = g.teams[0].players[1];
  const right = g.teams[0].players[2];
  p.x = 0; p.z = 0; p.h = 0;
  left.x = 3; left.z = -4;
  right.x = 3; right.z = 4;
  assert.equal(pickMate(g, p, 0, -1), left);
  assert.equal(pickMate(g, p, 0, 1), right);
});

test('a longer pass hold prefers a farther teammate in the same direction', () => {
  const g = mk();
  const p = g.teams[0].players[0];
  const near = g.teams[0].players[1];
  const far = g.teams[0].players[2];
  p.x = 0; p.z = 0;
  near.x = 3; near.z = 0;
  far.x = 9; far.z = 0;
  g.teams[0].players[3].x = -8; g.teams[0].players[3].z = 6;
  g.teams[0].players[4].x = -8; g.teams[0].players[4].z = -6;
  assert.equal(pickMate(g, p, 1, 0, 0.05), near);
  assert.equal(pickMate(g, p, 1, 0, 0.8), far);
});

test('a pass leaves the hands toward the aimed teammate', () => {
  const g = live(mk());
  const p = g.teams[0].players[0];
  const q = g.teams[0].players[1];
  p.x = 0; p.z = 0; p.h = 0;
  q.x = 5; q.z = 0;
  g.giveBall(p, false);
  g.ctrl = p;
  g.step({ mx: 1, mz: 0, release: { pass: 0.1 } });
  assert.equal(g.owner, null);
  assert.ok(g.ball.vx > 1);
});

test('a tapped teammate gets the pass even if the stick points elsewhere', () => {
  const g = live(mk());
  const p = g.teams[0].players[0];
  const q = g.teams[0].players[1];
  const r = g.teams[0].players[2];
  p.x = 0; p.z = 0;
  q.x = 2; q.z = 6;
  r.x = 8; r.z = 0;
  g.giveBall(p, false);
  g.ctrl = p;
  g.step({ mx: 1, mz: 0, to: q, release: { pass: 0.2 } });
  assert.equal(g.pass?.to, q);
});

test('a longer shot hold sends the ball faster', () => {
  const speed = (held) => {
    const g = live(mk());
    const p = g.teams[0].players[0];
    p.x = 8; p.z = 0;
    g.giveBall(p, false);
    g.ctrl = p;
    g.step({ release: { shoot: held } });
    return Math.hypot(g.ball.vx, g.ball.vy, g.ball.vz);
  };
  assert.ok(speed(0.7) > speed(0.12) + 0.2);
});

test('sprint is faster than a jog', () => {
  const distRun = (sprint) => {
    const g = live(mk());
    const p = g.teams[0].players[0];
    p.x = 0; p.z = 0; p.vx = 0; p.vz = 0;
    g.owner = null;
    g.ctrl = p;
    for (let i = 0; i < 90; i++) g.step({ mx: 1, sprint });
    return p.x;
  };
  assert.ok(distRun(true) > distRun(false) * 1.15);
});

test('switch on defense can change the controlled player', () => {
  const g = live(mk());
  g.giveBall(g.teams[1].players[0], true);
  g.ctrl = g.teams[0].players[4];
  g.teams[0].players[4].x = -10;
  g.teams[1].players[0].x = 8;
  g.step({ press: { switch: true } });
  assert.equal(g.ctrl.t, 0);
  assert.notEqual(g.ctrl, g.teams[0].players[4]);
});

test('a tap without the ball takes over that teammate', () => {
  const g = live(mk());
  g.giveBall(g.teams[1].players[0], true);
  const q = g.teams[0].players[3];
  g.ctrl = g.teams[0].players[0];
  g.step({ to: q });
  assert.equal(g.ctrl, q);
});

test('automatic switching picks a closer defender, and only when it is on', () => {
  for (const auto of [true, false]) {
    const g = live(mk(0, auto));
    const o = g.teams[1].players[0];
    o.x = 0; o.z = 0;
    g.giveBall(o, true);
    g.teams[0].players.forEach((p, i) => { p.x = 10; p.z = -6 + i * 3; });
    const far = g.teams[0].players[4];
    const near = g.teams[0].players[1];
    far.x = 12; far.z = 6;
    near.x = -1.2; near.z = 0.2;
    g.ctrl = far;
    g.step();
    assert.equal(g.ctrl === near, auto);
  }
});

test('watch-only mode does not require a human controller', () => {
  const g = mk(-1);
  for (let i = 0; i < 90; i++) g.step();
  assert.equal(g.human, -1);
  assert.equal(g.ctrl, null);
  assert.equal(Number.isFinite(g.ball.x), true);
});

test('a substitution replaces the most tired player', () => {
  const g = mk();
  g.teams[0].players[2].sta = 0.4;
  const incoming = g.subTired(0);
  assert.ok(incoming);
  assert.equal(g.subs[0], 2);
  assert.equal(g.teams[0].players.includes(incoming), true);
});

test('quarter length comes from the menu setting', () => {
  const g = new Game({ teams: [TEAMS[0], TEAMS[1]], seed: 3, quarterSec: 120 });
  assert.equal(g.quarterSec, 120);
});

test('random human input never breaks a short match', () => {
  const g = new Game({ teams: [TEAMS[0], TEAMS[1]], seed: 8, human: 0, quarterSec: 8 });
  const r = rng(4);
  for (let n = 0; n < 60 * 40; n++) {
    const buttons = ['pass', 'shoot', 'steal', 'jump', 'switch'];
    const b = buttons[Math.floor(r() * buttons.length)];
    g.step({
      mx: r() * 2 - 1,
      mz: r() * 2 - 1,
      sprint: r() < 0.5,
      press: n % 12 === 0 ? { [b]: true } : {},
      release: n % 12 === 6 ? { [b]: r() } : {},
    });
    g.events.length = 0;
    assert.equal(Number.isFinite(g.ball.x + g.ball.y + g.ball.z), true);
  }
});
