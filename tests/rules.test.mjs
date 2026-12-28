import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { TEAMS } from '../src/sim/data.js';
import { hoopX, HOOP_Y } from '../src/sim/court.js';
import { isThree } from '../src/sim/ball.js';

const mk = (seed = 3) => new Game({ teams: [TEAMS[0], TEAMS[1]], seed, human: -1, quarterSec: 30 });

test('same seed gives the same tip-off winner path', () => {
  const run = () => {
    const g = mk(9);
    for (let i = 0; i < 80; i++) g.step();
    return `${g.possession}:${g.ball.x.toFixed(4)}:${g.owner?.id}`;
  };
  assert.equal(run(), run());
});

test('a made basket scores two or three from the shot, not a goal line', () => {
  const g = mk(2);
  g.state = 'play';
  g.shot = { p: g.teams[0].players[1], t: 0, three: false, free: false };
  g.madeBasket(1);
  assert.deepEqual(g.score, [2, 0]);
  g.shot = { p: g.teams[0].players[1], t: 0, three: true, free: false };
  g.madeBasket(1);
  assert.deepEqual(g.score, [5, 0]);
  assert.equal(g.state, 'inbound');
  assert.equal(g.inbound.team, 1);
  assert.ok(g.inbound.x > 0);
});

test('three-point line uses distance from the hoop', () => {
  const hx = hoopX(1);
  assert.equal(isThree(hx - 2, 0, 1), false);
  assert.equal(isThree(0, 0, 1), true);
});

test('shot clock violation turns the ball over', () => {
  const g = mk(4);
  g.state = 'play';
  g.clock = 200;
  g.shotClock = 0.001;
  g.giveBall(g.teams[0].players[0], true);
  g.step();
  assert.equal(g.state, 'inbound');
  assert.equal(g.possession, 1);
});

test('a ball out of bounds becomes an inbound for the other team', () => {
  const g = mk(5);
  g.state = 'play';
  g.clock = 200;
  g.owner = null;
  g.lastTouch = g.teams[0].players[2];
  g.ball.x = 0;
  g.ball.z = 9;
  g.ball.y = 1;
  g.step();
  assert.equal(g.state, 'inbound');
  assert.equal(g.inbound.team, 1);
});

test('a free throw make scores one point', () => {
  const g = mk(6);
  g.shot = { p: g.teams[1].players[0], t: 1, three: false, free: true };
  g.freeThrow = { shooter: g.teams[1].players[0], left: 1, made: 0 };
  g.madeBasket(-1);
  assert.deepEqual(g.score, [0, 1]);
});

test('dropping a live ball through the rim scores', () => {
  const g = mk(7);
  g.state = 'play';
  g.clock = 200;
  g.owner = null;
  g.shot = { p: g.teams[0].players[2], t: 0, three: false, free: false };
  g.ball.x = hoopX(1);
  g.ball.y = HOOP_Y + 0.3;
  g.ball.z = 0;
  g.ball.vy = -2.2;
  for (let i = 0; i < 30 && g.score[0] === 0; i++) g.step();
  assert.equal(g.score[0], 2);
});
