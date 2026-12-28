import { HALF_L, HALF_W, HOOP_Y, THREE_R, hoopX } from './court.js';
import { isThree, path } from './ball.js';
import { clamp, dist, hyp } from './rng.js';

const OFFENSE_SPOTS = [
  [0.42, 0],
  [0.62, -0.82],
  [0.62, 0.82],
  [0.22, -0.55],
  [0.18, 0.55],
];

export function think(game) {
  for (const p of game.all) {
    p.think -= 1 / 60;
    if (game.human === p.t && game.ctrl === p && game.state === 'play') {
      humanMove(game, p);
      continue;
    }
    if (p.think > 0) continue;
    p.think = 0.22 + game.rnd() * 0.16;
    if (game.owner === p) onBall(game, p);
    else if (game.owner && game.owner.t === p.t) offense(game, p);
    else defense(game, p);
    spread(game, p);
  }
}

function spread(game, p) {
  for (const q of game.teams[p.t].players) {
    if (q === p) continue;
    const d = dist(p, q);
    if (d < 2.1 && d > 0.05) {
      p.tx += ((p.x - q.x) / d) * 1.4;
      p.tz += ((p.z - q.z) / d) * 1.4;
    }
  }
  p.tx = clamp(p.tx, -HALF_L + 0.8, HALF_L - 0.8);
  p.tz = clamp(p.tz, -HALF_W + 0.8, HALF_W - 0.8);
}

function humanMove(game, p) {
  if (p.input) return;
  if (!game.owner && dist(p, game.ball) < 4) {
    p.tx = game.ball.x;
    p.tz = game.ball.z;
    p.sp = 6.2;
    return;
  }
  p.tx = p.x;
  p.tz = p.z;
  p.sp = 2;
}

function onBall(game, p) {
  const hoop = game.hoop(p.t);
  const d = dist(p, hoop);
  const pressure = nearestOpp(game, p);
  const three = isThree(p.x, p.z, game.attack[p.t]);
  if (d < 4.8 && pressure > 1.05) {
    game.releaseShot(p, 0.5, false);
    return;
  }
  if (d < 7.2 && pressure > 1.7 && game.rnd() < 0.55) {
    game.releaseShot(p, 0.52, false);
    return;
  }
  if (three && d < THREE_R + 1.1 && pressure > 2.0 && p.a.three > 70 && game.rnd() < 0.28) {
    game.releaseShot(p, 0.54, false);
    return;
  }
  if ((pressure < 1.15 && game.rnd() < 0.35) || game.shotClock < 6) {
    const mate = bestPass(game, p);
    if (mate) {
      game.passBall(p, mate.x - p.x, mate.z - p.z, mate);
      return;
    }
  }
  if (!game.dribbling) game.startDribble(p);
  const dir = game.attack[p.t];
  p.tx = clamp(p.x + dir * 3.4, -HALF_L + 1, HALF_L - 1);
  p.tz = clamp(p.z * 0.82, -HALF_W + 1, HALF_W - 1);
  p.sp = pressure < 1.5 ? 4.4 : 6.1;
}

function offense(game, p) {
  const dir = game.attack[p.t];
  const spot = OFFENSE_SPOTS[p.i];
  const hoop = hoopX(dir);
  p.tx = hoop - dir * (8.5 - spot[0] * 10);
  p.tz = spot[1] * 8.2;
  if (game.owner) {
    p.tx += (game.owner.x - p.tx) * 0.04;
    p.tz += (game.owner.z - p.tz) * 0.05;
  }
  p.sp = 4.8;
  if (!game.owner) chaseLoose(game, p);
}

function defense(game, p) {
  const mark = game.teams[1 - p.t].players[p.i];
  const ball = game.owner || game.ball;
  const hoop = game.hoop(1 - p.t);
  const hx = hoop.x;
  p.tx = mark.x + (hx - mark.x) * 0.22;
  p.tz = mark.z * 0.92 + Math.sign(mark.z || 1) * 0.55;
  if (game.owner && game.owner.i === p.i) {
    p.tx = game.owner.x + (hx - game.owner.x) * 0.22;
    p.tz = game.owner.z;
    p.sp = 6.3;
    if (dist(p, game.owner) < 1.0 && game.rnd() < 0.08) game.trySteal(p);
    return;
  }
  if (!game.owner) chaseLoose(game, p);
  else p.sp = 5.2;
  if (game.shot && dist(p, game.ball) < 2.2) game.jump(p);
}

function chaseLoose(game, p) {
  const samples = path(game.ball, 1.6, 5);
  const land = samples.find((s) => s.y < 1.4) || game.ball;
  const mates = game.teams[p.t].players
    .slice()
    .sort((a, b) => dist(a, land) - dist(b, land));
  if (mates[0] !== p && mates[1] !== p) {
    p.tx = p.x + (land.x - p.x) * 0.15;
    p.tz = p.z + (land.z - p.z) * 0.15;
    p.sp = 3.4;
    return;
  }
  p.tx = land.x;
  p.tz = land.z;
  p.sp = 6.6;
  if (dist(p, land) < 1.3 && game.ball.y > 1.5) game.jump(p);
}

function nearestOpp(game, p) {
  let m = 9;
  for (const o of game.teams[1 - p.t].players) m = Math.min(m, dist(o, p));
  return m;
}

export function bestPass(game, p) {
  let best = null;
  let score = -1;
  for (const q of game.teams[p.t].players) {
    if (q === p) continue;
    const open = nearestOpp(game, q);
    const toward = (q.x - p.x) * game.attack[p.t];
    const v = open * 0.7 + toward * 0.08 + game.rnd() * 0.3;
    if (v > score) {
      score = v;
      best = q;
    }
  }
  return best;
}

export function pickMate(game, p, mx, mz, held = 0) {
  const mag = hyp(mx || 0, mz || 0);
  const hx = mag > 0.15 ? mx / mag : Math.cos(p.h);
  const hz = mag > 0.15 ? mz / mag : Math.sin(p.h);
  const reach = 0.08 - Math.min(0.06, (held || 0) * 0.08);
  let best = null;
  let bestV = -9;
  for (const q of game.teams[p.t].players) {
    if (q === p) continue;
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const d = hyp(dx, dz) || 1;
    const align = (dx / d) * hx + (dz / d) * hz;
    const v = align * 2.2 - d * reach + nearestOpp(game, q) * 0.08;
    if (v > bestV) {
      bestV = v;
      best = q;
    }
  }
  return best;
}

export function bestSwitch(game, team, not) {
  const ball = game.owner || game.ball;
  let best = null;
  let bestD = 99;
  for (const p of game.teams[team].players) {
    if (p === not) continue;
    const d = dist(p, ball);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function contestLevel(game, shooter) {
  let c = 0;
  for (const o of game.teams[1 - shooter.t].players) {
    const d = dist(o, shooter);
    if (d < 2.2) c = Math.max(c, (2.2 - d) / 2.2 + o.y * 0.25);
  }
  return clamp(c, 0, 1);
}

export function takeInbound(game, taker) {
  const mate = bestPass(game, taker) || game.teams[taker.t].players[1];
  game.passBall(taker, mate.x - taker.x, mate.z - taker.z, mate);
}
