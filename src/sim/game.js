// Five-on-five match rules. No drawing here, so Node can run it.
import {
  BALL_R, COURT_L, COURT_W, DT, HALF_L, HALF_W, HOOP_Y, hoopX,
} from './court.js';
import { copyBall, isThree, newBall, outOfBounds, path, solveArc, stepBall } from './ball.js';
import { roster, TEAMS } from './data.js';
import { clamp, dist, hyp, rng, wrap } from './rng.js';
import * as AI from './ai.js';

export { TEAMS };

const QUARTER_REAL = 180;
const GAME_QUARTER = 12 * 60;

export class Game {
  constructor({
    teams = [TEAMS[0], TEAMS[1]],
    seed = 1,
    human = 0,
    quarterSec = QUARTER_REAL,
    difficulty = 1,
    autoSwitch = true,
  } = {}) {
    this.rnd = rng(seed);
    this.seed = seed;
    this.human = human;
    this.difficulty = difficulty;
    this.autoSwitch = autoSwitch;
    this.quarterSec = quarterSec;
    this.subs = [3, 3];
    this.rate = GAME_QUARTER / quarterSec;
    this.teams = teams.map((club, t) => ({
      club,
      t,
      players: roster(club, this.rnd, 5).map((a, i) => this.makePlayer(a, t, i)),
      bench: roster(club, this.rnd, 2).map((a, i) => this.makePlayer(a, t, 5 + i)),
    }));
    this.all = [...this.teams[0].players, ...this.teams[1].players];
    this.score = [0, 0];
    this.fouls = [0, 0];
    this.teamFouls = [0, 0];
    this.quarter = 1;
    this.clock = GAME_QUARTER;
    this.shotClock = 24;
    this.state = 'tipoff';
    this.ball = newBall();
    this.owner = null;
    this.dribbling = false;
    this.gathered = false;
    this.lastTouch = null;
    this.possession = 0;
    this.attack = [1, -1];
    this.ctrl = human >= 0 ? this.teams[human].players[0] : null;
    this.events = [];
    this.stats = [0, 1].map(() => ({
      fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
      reb: 0, ast: 0, stl: 0, blk: 0, to: 0, pf: 0,
    }));
    this.shot = null;
    this.pass = null;
    this.inbound = null;
    this.freeThrow = null;
    this.tip = { t: 0, jumped: false };
    this.deadT = 0;
    this.message = '';
    this.placeTipoff();
  }

  makePlayer(a, t, i) {
    return {
      a, t, i, id: t * 5 + i,
      x: 0, z: 0, vx: 0, vz: 0, h: 0,
      y: 0, vy: 0, jump: 0,
      sta: 1, fouls: 0,
      tx: 0, tz: 0, sp: 4,
      act: null, think: this.rnd() * 0.3,
      dribbleT: 0,
    };
  }

  ev(type, extra = {}) {
    this.events.push({ type, ...extra });
  }

  attackDir(team) {
    return this.attack[team];
  }

  hoop(team) {
    return { x: hoopX(this.attack[team]), y: HOOP_Y, z: 0 };
  }

  live() {
    return this.all.filter((p) => p.fouls < 6);
  }

  vmax(p) {
    const base = 5.4 + (p.a.speed - 60) * 0.035;
    return base * (0.82 + 0.18 * p.sta) * (p.t === this.human ? 1 : 0.92 + 0.08 * this.difficulty);
  }

  placeTipoff() {
    this.state = 'tipoff';
    this.owner = null;
    this.dribbling = false;
    this.gathered = false;
    this.shotClock = 24;
    this.ball = newBall();
    this.ball.y = 3.2;
    this.tip = { t: 0, jumped: false };
    const spots = [
      [-1.1, 0], [-3.4, -3.2], [-3.4, 3.2], [-6.2, -5.4], [-6.2, 5.4],
    ];
    for (const team of this.teams) {
      const dir = team.t === 0 ? -1 : 1;
      team.players.forEach((p, i) => {
        p.x = spots[i][0] * dir;
        p.z = spots[i][1];
        p.vx = p.vz = 0;
        p.y = 0;
        p.h = dir > 0 ? 0 : Math.PI;
        p.act = null;
      });
    }
    if (this.human >= 0) this.ctrl = this.teams[this.human].players[0];
    else this.ctrl = null;
  }

  step(input = {}) {
    if (this.state === 'end') return;
    this.tickPlayers(input);
    if (this.state === 'tipoff') return this.stepTipoff();
    if (this.state === 'dead' || this.state === 'quarter' || this.state === 'inbound' || this.state === 'freethrow') {
      return this.stepDead(input);
    }
    this.clock = Math.max(0, this.clock - DT * this.rate);
    this.shotClock = Math.max(0, this.shotClock - DT);
    if (this.clock <= 0) return this.endQuarter();
    if (this.shotClock <= 0) return this.turnover('shotclock');

    AI.think(this);
    this.movePlayers();
    this.handleBall(input);
    this.checkBounds();
  }

  tickPlayers(input) {
    for (const p of this.all) {
      if (p.act) {
        p.act.t += DT;
        if (p.act.t >= p.act.dur) p.act = null;
      }
      if (p.jump > 0) {
        p.vy -= 18 * DT;
        p.y += p.vy * DT;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
          p.jump = 0;
        }
      }
    }
    if (this.human >= 0) this.control(input);
    if (this.owner && !this.dribbling && !this.gathered && hyp(this.owner.vx, this.owner.vz) > 0.7) {
      this.startDribble(this.owner);
    }
    if (this.owner && this.gathered && this.gatherAt && dist(this.owner, this.gatherAt) > 1.15) {
      this.stats[this.owner.t].to += 1;
      this.ev('turnover', { why: 'travel', t: this.owner.t });
      this.startInbound(1 - this.owner.t, 0, HALF_W - 0.2);
    }
  }

  control(input) {
    const i = { mx: 0, mz: 0, sprint: false, press: {}, release: {}, held: {}, ...input };
    let c = this.ctrl;
    if (!c || c.t !== this.human) c = this.ctrl = this.teams[this.human].players[0];
    const mag = hyp(i.mx, i.mz);
    c.input = mag > 0.15 ? { x: i.mx / Math.max(1, mag), z: i.mz / Math.max(1, mag), sprint: i.sprint } : null;

    if (this.state === 'tipoff' && i.press.jump) this.jump(c);
    if (this.state === 'freethrow' && this.freeThrow?.shooter === c && i.release.shoot != null) {
      this.releaseShot(c, i.release.shoot, true);
    }
    if (this.state !== 'play') return;

    if (this.owner === c) {
      if (i.release.pass != null) this.passBall(c, i.mx, i.mz, i.to, i.release.pass);
      else if (i.release.shoot != null) this.releaseShot(c, i.release.shoot, false);
      else if (i.press.gather && this.dribbling) this.gather(c);
    } else if (i.to && i.to.t === this.human) {
      this.ctrl = i.to;
    } else if (i.press.switch || i.press.pass) {
      this.ctrl = AI.bestSwitch(this, this.human, c) || c;
    } else if (i.press.steal) {
      this.trySteal(c);
    } else if (i.press.jump || i.press.shoot) {
      this.jump(c);
    }

    if (this.owner && this.owner.t === this.human && this.owner !== this.ctrl && !this.shot) {
      this.ctrl = this.owner;
    }
    if (this.autoSwitch && this.human >= 0 && this.owner && this.owner.t !== this.human && !i.to) {
      const near = AI.bestSwitch(this, this.human, null);
      if (near && dist(near, this.owner) + 1.4 < dist(this.ctrl, this.owner)) this.ctrl = near;
    }
  }

  subTired(team = this.human) {
    if (team < 0 || this.subs[team] <= 0) return null;
    const side = this.teams[team];
    if (!side.bench.length) return null;
    let tired = side.players[0];
    for (const p of side.players) if (p.sta < tired.sta) tired = p;
    const incoming = side.bench.shift();
    incoming.x = tired.x;
    incoming.z = tired.z;
    incoming.i = tired.i;
    incoming.sta = 1;
    side.bench.push(tired);
    side.players[tired.i] = incoming;
    this.all = [...this.teams[0].players, ...this.teams[1].players];
    if (this.owner === tired) this.giveBall(incoming, this.dribbling);
    if (this.ctrl === tired) this.ctrl = incoming;
    this.subs[team] -= 1;
    this.ev('sub', { out: tired, in: incoming, t: team });
    return incoming;
  }

  jump(p) {
    if (p.jump || p.y > 0.02) return;
    p.jump = 1;
    p.vy = 4.6 + (p.a.rebound - 60) * 0.012;
    p.act = { n: 'jump', t: 0, dur: 0.7 };
  }

  stepTipoff() {
    this.tip.t += DT;
    this.ball.vy -= 9.81 * DT;
    this.ball.y = Math.max(BALL_R, this.ball.y + this.ball.vy * DT);
    const a = this.teams[0].players[4];
    const b = this.teams[1].players[4];
    if (this.tip.t > 0.55 && !this.tip.jumped) {
      this.jump(a);
      this.jump(b);
      this.tip.jumped = true;
    }
    if (this.tip.t > 0.85) {
      const winner = (a.y + a.a.rebound * 0.01) >= (b.y + b.a.rebound * 0.01) ? a : b;
      const mate = this.teams[winner.t].players[0];
      this.giveBall(mate, false);
      this.state = 'play';
      this.possession = winner.t;
      this.ev('tip', { p: winner });
    }
  }

  stepDead(input) {
    this.deadT += DT;
    if (this.state === 'quarter' && this.deadT > 2.2) {
      this.quarter += 1;
      if (this.quarter > 4) {
        this.state = 'end';
        this.ev('end');
        return;
      }
      this.clock = GAME_QUARTER;
      this.teamFouls = [0, 0];
      this.attack = this.quarter === 3 ? [-1, 1] : [1, -1];
      this.placeTipoff();
      this.ev('quarter', { q: this.quarter });
      return;
    }
    if (this.state === 'inbound' && this.inbound) {
      const taker = this.inbound.taker;
      this.ball.x = taker.x;
      this.ball.z = taker.z;
      this.ball.y = 1.3;
      if (this.human === taker.t && input.release?.pass != null) {
        this.giveBall(taker, false);
        this.state = 'play';
        const mate = input.to && input.to.t === taker.t ? input.to : AI.bestPass(this, taker);
        this.passBall(taker, mate ? mate.x - taker.x : input.mx, mate ? mate.z - taker.z : input.mz, mate);
        return;
      }
      if (this.deadT > (this.human === taker.t ? 8 : 1.1)) {
        this.giveBall(taker, false);
        this.state = 'play';
        AI.takeInbound(this, taker);
      }
      return;
    }
    if (this.state === 'freethrow' && this.freeThrow) {
      const s = this.freeThrow.shooter;
      this.ball.x = s.x + this.attack[s.t] * 0.25;
      this.ball.z = s.z;
      this.ball.y = 1.35;
      if (this.human !== s.t && this.deadT > 1.0) this.releaseShot(s, 0.55, true);
      if (this.deadT > 8 && this.human === s.t) this.releaseShot(s, 0.55, true);
    }
  }

  movePlayers() {
    for (const p of this.all) {
      let dx = p.tx - p.x;
      let dz = p.tz - p.z;
      const d = hyp(dx, dz);
      let sp = Math.min(p.sp, this.vmax(p), d * 3.2);
      if (p.input) {
        const sprint = p.input.sprint && p.sta > 0.28;
        sp = sprint ? this.vmax(p) : this.vmax(p) * 0.72;
        p.tx = p.x + p.input.x * 4;
        p.tz = p.z + p.input.z * 4;
        dx = p.tx - p.x;
        dz = p.tz - p.z;
      }
      const wx = d > 0.02 ? (dx / (hyp(dx, dz) || 1)) * sp : 0;
      const wz = d > 0.02 ? (dz / (hyp(dx, dz) || 1)) * sp : 0;
      const ax = wx - p.vx;
      const az = wz - p.vz;
      const e = hyp(ax, az);
      const m = Math.min(e, 14 * DT);
      if (e > 1e-6) {
        p.vx += (ax / e) * m;
        p.vz += (az / e) * m;
      }
      p.x = clamp(p.x + p.vx * DT, -HALF_L + 0.3, HALF_L - 0.3);
      p.z = clamp(p.z + p.vz * DT, -HALF_W + 0.3, HALF_W - 0.3);
      const spd = hyp(p.vx, p.vz);
      p.sta = clamp(p.sta - (spd > 6.2 ? 0.035 : spd > 3.4 ? 0.012 : -0.02) * DT, 0.35, 1);
      const want = spd > 0.4 ? Math.atan2(p.vz, p.vx) : p.h;
      p.h = wrap(p.h + clamp(wrap(want - p.h), -9 * DT, 9 * DT));
    }
    for (let i = 0; i < this.all.length; i++) {
      for (let j = i + 1; j < this.all.length; j++) {
        const p = this.all[i];
        const q = this.all[j];
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const d = hyp(dx, dz);
        if (d < 1.28 && d > 1e-4) {
          const k = ((1.28 - d) / d) * 0.62;
          p.x -= dx * k;
          p.z -= dz * k;
          q.x += dx * k;
          q.z += dz * k;
        }
      }
    }
  }

  handleBall() {
    if (this.owner) {
      this.carry(this.owner);
      return;
    }
    const scoredDir = stepBall(this.ball, DT, (kind, v) => this.ev(kind, { v }));
    if (this.noCatch) {
      this.noCatch.until -= DT;
      if (this.noCatch.until <= 0) this.noCatch = null;
    }
    if (this.pass) this.pass.t += DT;
    if (scoredDir) return this.madeBasket(scoredDir);
    this.tryCatch();
    this.tryBlock();
  }

  carry(p) {
    const b = this.ball;
    if (this.dribbling) {
      p.dribbleT += DT;
      const hx = p.x + Math.cos(p.h) * 0.34;
      const hz = p.z + Math.sin(p.h) * 0.34;
      b.x += (hx - b.x) * 0.28;
      b.z += (hz - b.z) * 0.28;
      const reach = dist(p, b);
      if (reach > 1.35) {
        this.owner = null;
        this.dribbling = false;
        this.ev('loose', { p });
        return;
      }
      if (b.vy > -0.2 && b.y >= 0.78 + p.y) {
        b.vy = -4.4 - hyp(p.vx, p.vz) * 0.08;
        b.y = 0.82 + p.y;
        this.ev('dribble', { p });
      }
      stepBall(b, DT, (kind, v) => this.ev(kind, { v }));
      this.lastTouch = p;
      return;
    }
    b.x = p.x + Math.cos(p.h) * 0.28;
    b.z = p.z + Math.sin(p.h) * 0.28;
    b.y = 1.15 + p.y;
    b.vx = p.vx;
    b.vy = 0;
    b.vz = p.vz;
  }

  giveBall(p, dribble) {
    this.owner = p;
    this.dribbling = !!dribble;
    this.gathered = false;
    this.gatherAt = null;
    const changed = this.possession !== p.t;
    this.lastTouch = p;
    this.possession = p.t;
    this.pass = null;
    this.shot = null;
    this.noCatch = null;
    this.freeThrow = this.state === 'freethrow' ? this.freeThrow : null;
    if (changed) this.shotClock = 24;
    if (this.human === p.t) this.ctrl = p;
    this.ev('catch', { p });
  }

  gather(p) {
    if (this.owner !== p) return;
    this.dribbling = false;
    this.gathered = true;
    this.gatherAt = { x: p.x, z: p.z };
  }

  startDribble(p) {
    if (this.owner !== p) return;
    this.dribbling = true;
    this.gathered = false;
    this.ball.vy = -2.2;
  }

  passBall(p, mx, mz, to, held = 0) {
    if (this.owner !== p) return;
    const mate = to && to.t === p.t ? to : AI.pickMate(this, p, mx, mz, held);
    const target = mate || {
      x: p.x + (mx || Math.cos(p.h)) * 6,
      z: p.z + (mz || Math.sin(p.h)) * 6,
    };
    const hang = 0.28 + dist(p, target) * 0.035;
    const from = { x: this.ball.x, y: 1.35 + p.y, z: this.ball.z };
    const v = solveArc(from, target.x, 1.25, target.z, hang);
    this.owner = null;
    this.dribbling = false;
    Object.assign(this.ball, from, v);
    this.pass = { from: p, to: mate, t: 0 };
    this.lastTouch = p;
    this.noCatch = { p, until: 0.28 };
    p.act = { n: 'pass', t: 0, dur: 0.35 };
    this.ev('pass', { p, to: mate });
  }

  releaseShot(p, held, free) {
    if (!free && this.owner !== p) return;
    const hoop = this.hoop(p.t);
    const three = !free && isThree(p.x, p.z, this.attack[p.t]);
    const power = clamp(held / 0.7, 0.25, 1);
    const distHoop = dist(p, hoop);
    const hang = clamp(0.72 + distHoop * 0.045, 0.7, 1.35) * (1.28 - 0.42 * power);
    const contest = AI.contestLevel(this, p);
    const skill = free ? 0.78 : three ? p.a.three : p.a.shot;
    const err = (0.028 + (100 - skill) * 0.0016 + contest * 0.07 + (1 - power) * 0.025)
      * (p.t === this.human ? 1 : 1.15 - 0.15 * this.difficulty);
    const jx = (this.rnd() + this.rnd() - 1) * err * 2.4;
    const jz = (this.rnd() + this.rnd() - 1) * err * 2.4;
    this.jump(p);
    const from = { x: p.x, y: 2.05 + p.y, z: p.z };
    const v = solveArc(from, hoop.x + jx, hoop.y + 0.02, hoop.z + jz, hang);
    this.owner = null;
    this.dribbling = false;
    Object.assign(this.ball, from, v);
    this.shot = { p, t: p.t, three, free, contest };
    this.lastTouch = p;
    this.noCatch = { p, until: 0.35 };
    if (free) this.stats[p.t].fta += 1;
    else {
      this.stats[p.t].fga += 1;
      if (three) this.stats[p.t].tpa += 1;
    }
    p.act = { n: 'shoot', t: 0, dur: 0.55 };
    this.state = 'play';
    this.ev('shot', { p, three, free });
  }

  tryCatch() {
    const b = this.ball;
    if (b.y > 2.7) return;
    let best = null;
    let bestD = 0.95;
    for (const p of this.all) {
      const d = dist(p, b);
      const reach = (this.pass && this.pass.to === p ? 1.15 : 0.78) + p.y * 0.25;
      if (this.noCatch && this.noCatch.p === p) continue;
      if (d < reach && d < bestD && b.y < 2.15 + p.y) {
        best = p;
        bestD = d;
      }
    }
    if (!best) return;
    if (this.pass && this.pass.to === best) {
      if (this.pass.from.t === best.t) this.stats[best.t].ast += 0;
      this.giveBall(best, false);
      this.shotClock = Math.max(this.shotClock, 0);
      return;
    }
    if (this.shot && this.shot.t !== best.t) this.stats[best.t].reb += 1;
    if (this.shot && this.shot.t === best.t) this.stats[best.t].reb += 1;
    const offensive = this.shot && best.t === this.shot.t;
    const missed = this.shot;
    this.giveBall(best, false);
    if (missed) {
      this.ev('rebound', { p: best, offensive });
      this.shotClock = offensive ? Math.max(this.shotClock, 14) : 24;
      this.shot = null;
    } else if (this.lastTouch && this.lastTouch.t !== best.t) {
      this.shotClock = 24;
    }
  }

  tryBlock() {
    if (!this.shot) return;
    const b = this.ball;
    for (const p of this.all) {
      if (p.t === this.shot.t || p.y < 0.35) continue;
      if (dist(p, b) < 0.55 && b.y > 2.1 && b.y < 3.3) {
        b.vx *= -0.25;
        b.vy = Math.min(b.vy, -1.2);
        b.vz += (this.rnd() - 0.5) * 3;
        this.stats[p.t].blk += 1;
        this.ev('block', { p });
        this.shot = null;
        return;
      }
    }
  }

  trySteal(p) {
    const o = this.owner;
    if (!o || o.t === p.t) return;
    p.act = { n: 'steal', t: 0, dur: 0.35 };
    const close = dist(p, o) < 1.05;
    const low = this.dribbling && this.ball.y < 0.7;
    const chance = 0.18 + (p.a.steal - o.a.handle) * 0.006 + (low ? 0.12 : 0);
    if (close && this.rnd() < chance) {
      this.stats[p.t].stl += 1;
      this.stats[o.t].to += 1;
      this.giveBall(p, false);
      this.shotClock = 24;
      this.ev('steal', { p, o });
      return;
    }
    if (close && this.rnd() < 0.22) this.foul(p, o, false);
  }

  foul(p, o, shooting) {
    p.fouls += 1;
    this.stats[p.t].pf += 1;
    this.teamFouls[p.t] += 1;
    this.ev('foul', { p, o, shooting });
    this.ev('whistle');
    if (shooting) {
      const three = this.shot?.three;
      this.startFreeThrows(o, three ? 3 : 2);
    } else if (this.teamFouls[p.t] >= 5) {
      this.startFreeThrows(o, 2);
    } else {
      this.startInbound(o.t, o.x, clamp(o.z, -HALF_W + 0.4, HALF_W - 0.4));
    }
  }

  startFreeThrows(shooter, n) {
    this.state = 'freethrow';
    this.deadT = 0;
    this.owner = null;
    this.freeThrow = { shooter, left: n, made: 0 };
    const dir = this.attack[shooter.t];
    shooter.x = dir * (HALF_L - 19 * 0.3048);
    shooter.z = 0;
    shooter.vx = shooter.vz = 0;
    this.ctrl = shooter.t === this.human ? shooter : this.ctrl;
    this.ev('freethrow', { p: shooter, n });
  }

  madeBasket(dir) {
    const team = this.attack[0] === dir ? 0 : 1;
    const shot = this.shot;
    const pts = shot?.free ? 1 : shot?.three ? 3 : 2;
    this.score[team] += pts;
    if (shot?.free) this.stats[team].ftm += 1;
    else {
      this.stats[team].fgm += 1;
      if (shot?.three) this.stats[team].tpm += 1;
    }
    this.ev('score', { t: team, pts, p: shot?.p || this.lastTouch });
    if (this.freeThrow) {
      this.freeThrow.left -= 1;
      if (this.freeThrow.left > 0) {
        this.state = 'freethrow';
        this.deadT = 0;
        this.shot = null;
        return;
      }
      this.freeThrow = null;
    }
    this.shot = null;
    this.startInbound(1 - team, dir * (HALF_L - 0.4), 0);
  }

  checkBounds() {
    if (this.owner) {
      const p = this.owner;
      if (Math.abs(p.x) > HALF_L - 0.05 || Math.abs(p.z) > HALF_W - 0.05) {
        this.stats[p.t].to += 1;
        this.startInbound(1 - p.t, clamp(p.x, -HALF_L + 0.2, HALF_L - 0.2), Math.sign(p.z || 1) * (HALF_W - 0.15));
      }
      return;
    }
    if (!outOfBounds(this.ball)) return;
    const last = this.lastTouch;
    const team = last ? 1 - last.t : 1 - this.possession;
    this.startInbound(
      team,
      clamp(this.ball.x, -HALF_L + 0.2, HALF_L - 0.2),
      Math.abs(this.ball.z) > HALF_W ? Math.sign(this.ball.z) * (HALF_W - 0.15) : this.ball.z,
    );
  }

  startInbound(team, x, z) {
    this.state = 'inbound';
    this.deadT = 0;
    this.owner = null;
    this.dribbling = false;
    this.shot = null;
    this.pass = null;
    const taker = this.teams[team].players[0];
    taker.x = x;
    taker.z = z;
    const inwardX = x >= 0 ? -1 : 1;
    const spots = [-6.2, 6.2, -2.4, 2.4];
    this.teams[team].players.slice(1).forEach((p, i) => {
      p.x = clamp(x + inwardX * (5.2 + i * 1.3), -HALF_L + 1.2, HALF_L - 1.2);
      p.z = clamp(spots[i], -HALF_W + 1.2, HALF_W - 1.2);
    });
    this.teams[1 - team].players.forEach((p, i) => {
      p.x = clamp(x + inwardX * (6.8 + i * 0.9), -HALF_L + 1.2, HALF_L - 1.2);
      p.z = clamp((i - 2) * 2.8, -HALF_W + 1.2, HALF_W - 1.2);
    });
    this.inbound = { team, taker, x, z };
    this.possession = team;
    this.shotClock = 24;
    if (this.human === team) this.ctrl = taker;
    this.ev('inbound', { t: team });
  }

  turnover(why) {
    const team = this.possession;
    this.stats[team].to += 1;
    this.ev('turnover', { why, t: team });
    this.startInbound(1 - team, 0, HALF_W - 0.2);
  }

  endQuarter() {
    this.state = this.quarter >= 4 ? 'end' : 'quarter';
    this.deadT = 0;
    this.owner = null;
    this.ev(this.state === 'end' ? 'end' : 'horn');
  }
}

export { path, isThree, copyBall };
