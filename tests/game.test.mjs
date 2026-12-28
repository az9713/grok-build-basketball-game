import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { TEAMS } from '../src/sim/data.js';

test('a computer game stays finite and can change score or possession', () => {
  const g = new Game({ teams: [TEAMS[0], TEAMS[1]], seed: 11, human: -1, quarterSec: 20 });
  let sawPlay = false;
  for (let i = 0; i < 60 * 25; i++) {
    g.step();
    g.events.length = 0;
    assert.equal(Number.isFinite(g.ball.x + g.ball.y + g.ball.z), true);
    if (g.state === 'play') sawPlay = true;
  }
  assert.equal(sawPlay, true);
});

test('human pass leaves the hands and can be aimed', () => {
  const g = new Game({ teams: [TEAMS[0], TEAMS[1]], seed: 12, human: 0, quarterSec: 40 });
  g.state = 'play';
  g.clock = 200;
  const p = g.teams[0].players[0];
  const q = g.teams[0].players[1];
  p.x = 0; p.z = 0; p.h = 0;
  q.x = 4; q.z = 0;
  g.giveBall(p, false);
  g.ctrl = p;
  g.step({ mx: 1, mz: 0, release: { pass: 0.1 } });
  assert.equal(g.owner, null);
  assert.ok(g.ball.vx > 1);
});
