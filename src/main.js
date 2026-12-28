import * as THREE from 'three';
import { DT, HALF_L, HALF_W } from './sim/court.js';
import { Game, TEAMS } from './sim/game.js';
import { buildArena, ballMesh } from './view/arena.js';
import { Athlete, load } from './view/players.js';
import * as A from './view/audio.js';
import { read, taps } from './input.js';
import * as T from './touch.js';

const $ = (id) => document.getElementById(id);
const Qs = new URLSearchParams(location.search);
const phone = Qs.has('phone') || matchMedia('(pointer: coarse)').matches;
const lite = Qs.has('lite') ? Qs.get('lite') !== '0' : phone;
if (phone) {
  document.body.classList.add('phone');
  T.init();
}
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
let px = Math.min(devicePixelRatio, lite ? 1.25 : 1.5);
renderer.setPixelRatio(px);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
const tv = new THREE.Vector3();
const resize = () => {
  renderer.setPixelRatio(px);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

let scene;
let game;
let ball;
let bodies = [];
let ring;
let paused = false;
let acc = 0;
let last = performance.now();
let conf = { a: 0, b: 1, diff: 0.75, human: 0, quarter: 180, auto: 1 };
let ballMark;
let ballBeacon;
let bannerTimer;
let arrow;
let camMode = 0;
let prevSnap = null;
let replay = null;
let replayWait = 0;
let fpsN = 0;
let fpsT = 0;
let slow = 0;
const snaps = [];
let pendingPress = {};
let pendingRelease = {};
let pendingTo = null;

function clearPending() {
  pendingPress = {};
  pendingRelease = {};
  pendingTo = null;
}

function takeInput() {
  const fresh = read();
  Object.assign(pendingPress, fresh.press);
  Object.assign(pendingRelease, fresh.release);
  if (fresh.to) pendingTo = fresh.to;
  return { ...fresh, press: { ...pendingPress }, release: { ...pendingRelease }, to: pendingTo };
}

function portraitHold() {
  return phone && matchMedia('(orientation: portrait)').matches;
}

function setup() {
  scene = new THREE.Scene();
  buildArena(scene, lite);
  ball = ballMesh();
  scene.add(ball);
  game = new Game({
    teams: [TEAMS[conf.a], TEAMS[conf.b]],
    seed: Math.floor(Math.random() * 1e9),
    human: conf.human,
    difficulty: conf.diff,
    quarterSec: conf.quarter,
    autoSwitch: !!conf.auto,
  });
  rebuildBodies();
  ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.78, 28),
    new THREE.MeshBasicMaterial({ color: 0xffb020, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  scene.add(ring);
  ballMark = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, side: THREE.DoubleSide }),
  );
  ballMark.rotation.x = -Math.PI / 2;
  ballMark.position.y = 0.04;
  scene.add(ballMark);
  ballBeacon = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.34, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
  );
  scene.add(ballBeacon);
  arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.42, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb020 }),
  );
  arrow.rotation.x = Math.PI;
  scene.add(arrow);
  prevSnap = null;
  replay = null;
  replayWait = 0;
  snaps.length = 0;
  $('n0').textContent = game.teams[0].club.code;
  $('n1').textContent = game.teams[1].club.code;
  $('hud').hidden = false;
}

function rebuildBodies() {
  for (const a of bodies) scene.remove(a.root);
  bodies = game.all.map((p) => {
    const a = new Athlete(p, game.teams[p.t].club);
    scene.add(a.root);
    return a;
  });
}

function banner(title, sub = '') {
  $('ban').innerHTML = `${title}<small>${sub}</small>`;
  $('ban').style.opacity = 1;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { $('ban').style.opacity = 0; }, 1600);
}

function events() {
  for (const e of game.events) {
    if (e.type === 'bounce') A.play('bounce', e.v);
    if (e.type === 'dribble') A.play('dribble');
    if (e.type === 'rim') A.play('rim');
    if (e.type === 'board') A.play('board');
    if (e.type === 'whistle' || e.type === 'foul') A.play('whistle');
    if (e.type === 'shot' && e.p.t === game.human) banner(e.three ? 'THREE' : 'SHOT', 'Ball is in the air');
    if (e.type === 'score') {
      A.play('swish');
      A.play('score');
      A.crowd(1.2);
      A.say(`${e.pts} points, ${game.teams[e.t].club.name}`, 1);
      banner(`${e.pts} POINTS`, game.teams[e.t].club.name);
      if (snaps.length > 40) replayWait = 1.8;
    }
    if (e.type === 'steal') { banner('STEAL', e.p.a.name); A.say(`Steal by ${e.p.a.name}`); }
    if (e.type === 'block') { banner('BLOCK', e.p.a.name); A.say(`Blocked by ${e.p.a.name}`); }
    if (e.type === 'rebound') banner('REBOUND', e.p.a.name);
    if (e.type === 'foul') { banner('FOUL', e.p.a.name); A.say('Foul'); }
    if (e.type === 'turnover') banner('TURNOVER', e.why || '');
    if (e.type === 'tip') banner('TIP OFF', e.p.a.name);
    if (e.type === 'sub') {
      banner('SUB', `${e.out.a.name} out, ${e.in.a.name} in`);
      rebuildBodies();
    }
    if (e.type === 'end') {
      banner('FINAL', `${game.score[0]} - ${game.score[1]}`);
      setTimeout(() => menu('end'), 1800);
    }
  }
  game.events.length = 0;
}

function hud(held) {
  $('sc').textContent = `${game.score[0]} - ${game.score[1]}`;
  const m = Math.floor(game.clock / 60);
  const s = Math.floor(game.clock % 60);
  $('ck').textContent = `${m}:${String(s).padStart(2, '0')}`;
  $('shot').querySelector('span').textContent = String(Math.ceil(game.shotClock));
  $('shot').classList.toggle('hot', game.shotClock <= 5);
  const c = game.ctrl;
  $('me').style.display = c ? '' : 'none';
  $('mn').textContent = c ? `${c.a.num}  ${c.a.name}  ${c.a.role}` : '';
  $('st').style.width = `${(c?.sta || 0) * 100}%`;
  const shootHeld = held?.shoot;
  $('pow').style.visibility = shootHeld > 0.08 ? 'visible' : 'hidden';
  if (shootHeld) $('pow').firstChild.style.width = `${Math.min(1, shootHeld / 0.7) * 100}%`;
  const watching = game.human < 0;
  const youHave = !watching && game.owner && game.owner.t === game.human;
  const theyHave = !watching && game.owner && game.owner.t !== game.human;
  const attack = game.human >= 0 ? game.attack[game.human] : 1;
  $('dir').textContent = watching ? 'Watch only' : (attack > 0 ? 'Attack the right basket' : 'Attack the left basket');
  if (watching) $('poss').textContent = 'Computer players have the ball';
  else if (game.state === 'tipoff') $('poss').textContent = 'Tip-off — watch the jump';
  else if (game.state === 'inbound') $('poss').textContent = game.human === game.inbound?.team ? 'Your inbound' : 'Opponent inbound';
  else if (game.state === 'freethrow') $('poss').textContent = 'Free throw';
  else if (game.shot) $('poss').textContent = 'Shot in the air — watch the ball';
  else if (youHave) $('poss').textContent = game.owner === c ? 'You have the ball' : `Teammate ${game.owner.a.name} has the ball`;
  else if (theyHave) $('poss').textContent = phone ? 'Opponent has the ball — Steal or tap a teammate' : 'Opponent has the ball — press E to steal';
  else if (game.pass) $('poss').textContent = game.pass.from?.t === game.human ? 'Pass in the air' : 'Opponent pass in the air';
  else $('poss').textContent = 'Loose ball — run to it';
  if (replay) $('cap').textContent = phone ? 'Replay — tap to skip' : 'Replay — press Space to skip';
  else if (watching) $('cap').textContent = 'Watching the match';
  else if (game.state === 'play' && game.shot) $('cap').textContent = phone ? 'Rebound: move to the ball · Jump' : 'Rebound: run to the ball · F jump';
  else if (game.state === 'play' && youHave) {
    const hoop = game.hoop(game.human);
    const far = c && Math.hypot(c.x - hoop.x, c.z - hoop.z) > 8.5;
    $('cap').textContent = far
      ? (phone ? 'Move closer, then hold Shoot and release' : 'Move closer to the basket, then hold K and release to shoot')
      : (phone ? 'Tap a teammate to pass · Hold Shoot and release' : 'Space pass · Hold K and release to shoot · L gather');
  }
  else if (game.state === 'play' && theyHave) $('cap').textContent = phone ? 'Defend: Steal · Switch · Jump. Tap a player to take over' : 'Defend: E steal · Q switch · F jump';
  else if (game.state === 'play' && game.pass) $('cap').textContent = 'Pass in the air';
  else if (game.state === 'play') $('cap').textContent = 'Loose ball: run to it';
  else if (game.state === 'inbound') $('cap').textContent = game.human === game.inbound?.team ? (phone ? 'Inbound — tap Pass or a teammate' : 'Inbound — press Space to pass') : 'Opponent inbound';
  else if (game.state === 'freethrow') $('cap').textContent = phone ? 'Free throw — hold Shoot, then release' : 'Free throw — hold K, then release';
  else if (game.state === 'tipoff') $('cap').textContent = 'Tip-off — find the orange ring and arrow';
  else $('cap').textContent = '';
  if ($('help')) {
    $('help').innerHTML = watching
      ? '<b>Pause</b> or <b>Esc</b> · <b>C</b> camera · watching the match'
      : '<b>WASD</b> move · <b>Space</b> pass · <b>Hold K</b> shoot · <b>F</b> jump · <b>E</b> steal · <b>Q</b> switch · <b>Pause</b> or <b>Esc</b>';
  }
  if ($('radarlab')) {
    const cam = ['Sideline', 'High', 'Baseline'][camMode] || 'Sideline';
    $('radarlab').textContent = `Gold ball · ${cam}`;
  }
  drawRadar();
}

function drawRadar() {
  const canvas = $('radar');
  if (!canvas || !game) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#475569';
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.beginPath();
  ctx.moveTo(w / 2, 4);
  ctx.lineTo(w / 2, h - 4);
  ctx.stroke();
  const px = (x) => 4 + ((x + HALF_L) / (HALF_L * 2)) * (w - 8);
  const pz = (z) => 4 + ((z + HALF_W) / (HALF_W * 2)) * (h - 8);
  for (const p of game.all) {
    ctx.fillStyle = p.t === 0 ? '#60a5fa' : '#fb7185';
    ctx.beginPath();
    ctx.arc(px(p.x), pz(p.z), p === game.ctrl ? 4 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(px(game.ball.x), pz(game.ball.z), 2.6, 0, Math.PI * 2);
  ctx.fill();
}

function cameraFollow(dt) {
  const focus = game.ball;
  const inbound = game.state === 'inbound';
  const flying = !!game.shot;
  const tx = inbound
    ? (game.inbound?.taker?.x ?? focus.x) * 0.62
    : flying
      ? focus.x * 0.82
      : ((game.ctrl?.x ?? focus.x) * 0.35) + focus.x * 0.45;
  const tz = inbound ? 0 : flying ? focus.z * 0.55 : ((game.ctrl?.z ?? focus.z) * 0.25) + focus.z * 0.35;
  const high = camMode === 1;
  const baseline = camMode === 2;
  camera.position.x += ((baseline ? tx * 0.2 : tx) - camera.position.x) * Math.min(1, dt * 2.4);
  camera.position.y += ((inbound ? 10.2 : flying ? 8.2 : high ? 12.5 : 7.4) - camera.position.y) * Math.min(1, dt * 2);
  camera.position.z += ((baseline ? 4.2 : inbound ? 17.5 : high ? 16.5 : 13.4) - camera.position.z) * Math.min(1, dt * 2);
  camera.lookAt(inbound ? tx * 0.7 : flying ? focus.x : tx * 0.55, flying ? Math.max(1.4, focus.y) : 1.15, inbound ? 0 : tz * 0.25);
}

function takeSnap() {
  return {
    ball: { x: game.ball.x, y: game.ball.y, z: game.ball.z },
    players: game.all.map((p) => ({ x: p.x, y: p.y, z: p.z, h: p.h })),
  };
}

function drawSnap(a, b, t) {
  const mix = (u, v) => u + (v - u) * t;
  const ballS = b?.ball || a.ball;
  const ballA = a?.ball || ballS;
  ball.position.set(mix(ballA.x, ballS.x), mix(ballA.y, ballS.y), mix(ballA.z, ballS.z));
  game.all.forEach((p, i) => {
    const pa = a?.players[i] || p;
    const pb = b?.players[i] || p;
    bodies[i].update({
      ...p,
      x: mix(pa.x, pb.x),
      y: mix(pa.y, pb.y),
      z: mix(pa.z, pb.z),
      h: pb.h,
      dribbling: game.owner === p && game.dribbling,
    }, 0.016);
  });
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!game) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fpsN += 1;
  fpsT += dt;
  if (fpsT > 1) {
    const f = fpsN / fpsT;
    if ($('fps')) $('fps').textContent = `${f.toFixed(0)} fps`;
    if (!Qs.has('test') && f < 42 && ++slow > 3 && px > 0.7) {
      px = Math.max(0.7, px - 0.2);
      slow = 0;
      resize();
    }
    if (f >= 42) slow = 0;
    fpsN = 0;
    fpsT = 0;
  }
  for (const k of taps) {
    if (k === 'Escape' || k === 'KeyP') paused ? resume() : menu('pause');
    if (k === 'KeyM') A.mute(A.opt.sound);
    if (k === 'KeyV') A.muteVoice(A.opt.voice);
    if (k === 'KeyC') camMode = (camMode + 1) % 3;
    if (k === 'KeyR' && !replay && (paused || game.state !== 'play') && snaps.length > 40) {
      replay = { i: Math.max(0, snaps.length - 90), t: 0 };
    } else if (replay && /Space|KeyR|Enter|KeyJ|Touch/.test(k)) {
      replay = null;
      T.tapped.length = 0;
    }
  }
  taps.clear();
  let input = { held: {} };
  if (replayWait > 0 && !paused && !portraitHold()) {
    replayWait -= dt;
    if (replayWait <= 0 && snaps.length > 40 && game.state === 'play' && !game.pass && !game.shot) replay = { i: Math.max(0, snaps.length - 90), t: 0 };
    else if (replayWait <= 0) replayWait = 0.15;
  }
  if (portraitHold()) {
    read();
    clearPending();
  } else if (!paused && !replay) {
    input = takeInput();
    touch(input);
    Object.assign(pendingPress, input.press);
    Object.assign(pendingRelease, input.release);
    if (input.to) pendingTo = input.to;
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      prevSnap = takeSnap();
      game.step(input);
      events();
      snaps.push(takeSnap());
      if (snaps.length > 240) snaps.shift();
      acc -= DT;
      clearPending();
      input = { ...input, press: {}, release: {}, to: null };
    }
  }
  ball.scale.setScalar(1.7);
  if (replay) {
    $('rep').style.display = 'block';
    replay.t += dt * 0.55;
    const idx = Math.min(snaps.length - 1, replay.i + Math.floor(replay.t * 60));
    drawSnap(snaps[idx], snaps[Math.min(snaps.length - 1, idx + 1)], (replay.t * 60) % 1);
    if (idx >= snaps.length - 1) replay = null;
  } else {
    $('rep').style.display = 'none';
    drawSnap(prevSnap || takeSnap(), takeSnap(), Math.min(1, acc / DT));
  }
  if (ballMark) {
    ballMark.position.x = ball.position.x;
    ballMark.position.z = ball.position.z;
  }
  if (ballBeacon) {
    ballBeacon.position.set(ball.position.x, ball.position.y + 0.55, ball.position.z);
  }
  if (game.ctrl && !replay) {
    ring.visible = true;
    ring.position.x = game.ctrl.x;
    ring.position.z = game.ctrl.z;
    arrow.visible = true;
    arrow.position.set(game.ctrl.x, 2.35 + game.ctrl.y + Math.sin(now / 180) * 0.05, game.ctrl.z);
  } else {
    if (ring) ring.visible = false;
    if (arrow) arrow.visible = false;
  }
  A.crowd(game.shot ? 0.8 : game.owner ? 0.35 : 0.2);
  cameraFollow(dt);
  hud(input.held);
  renderer.render(scene, camera);
}

function menu(kind) {
  paused = kind === 'pause';
  $('menu').style.display = 'flex';
  document.body.classList.add('inmenu');
  const keys = `<table><tr><th>Action</th><th>Key</th></tr>
    <tr><td>Move</td><td>W A S D or arrows</td></tr>
    <tr><td>Sprint</td><td>Shift</td></tr>
    <tr><td>Pass</td><td>Space or J</td></tr>
    <tr><td>Shoot / jump</td><td>Hold K, release to shoot. F jumps</td></tr>
    <tr><td>Gather dribble</td><td>L</td></tr>
    <tr><td>Steal</td><td>E</td></tr>
    <tr><td>Switch player</td><td>Q</td></tr>
    <tr><td>Camera / replay</td><td>C, R</td></tr>
    <tr><td>Pause / mute / voice</td><td>Pause button or Esc, M, V</td></tr>
    <tr><td>Gamepad</td><td>Left stick moves. A pass, B shoot, X steal, Y jump, Start pause</td></tr></table>`;
  const phoneKeys = `<table><tr><th>Action</th><th>Phone</th></tr>
    <tr><td>Move</td><td>Left thumb, anywhere on the left. Push further to sprint</td></tr>
    <tr><td>Pass</td><td>Tap a teammate, or the Pass button</td></tr>
    <tr><td>Shoot</td><td>Hold Shoot for power, let go to shoot</td></tr>
    <tr><td>Defend</td><td>Buttons become Switch, Steal and Jump. Tap a player to take over</td></tr>
    <tr><td>Camera / pause</td><td>View, II</td></tr></table>`;
  const stats = game ? `<table>
    <tr><th></th><th>${game.teams[0].club.code}</th><th>${game.teams[1].club.code}</th></tr>
    <tr><td>FG</td><td>${game.stats[0].fgm}/${game.stats[0].fga}</td><td>${game.stats[1].fgm}/${game.stats[1].fga}</td></tr>
    <tr><td>3PT</td><td>${game.stats[0].tpm}/${game.stats[0].tpa}</td><td>${game.stats[1].tpm}/${game.stats[1].tpa}</td></tr>
    <tr><td>FT</td><td>${game.stats[0].ftm}/${game.stats[0].fta}</td><td>${game.stats[1].ftm}/${game.stats[1].fta}</td></tr>
    <tr><td>REB</td><td>${game.stats[0].reb}</td><td>${game.stats[1].reb}</td></tr>
    <tr><td>STL / BLK</td><td>${game.stats[0].stl} / ${game.stats[0].blk}</td><td>${game.stats[1].stl} / ${game.stats[1].blk}</td></tr>
    <tr><td>TO / PF</td><td>${game.stats[0].to} / ${game.stats[0].pf}</td><td>${game.stats[1].to} / ${game.stats[1].pf}</td></tr>
  </table>` : '';
  if (kind === 'main') {
    const opts = TEAMS.map((t, i) => `<option value="${i}">${t.name}</option>`).join('');
    $('mb').innerHTML = `<h1>NIGHT <em>COURT</em></h1>
      <p class="sub">Five on five. Full court. You control one player. Home attacks the right basket. Find the orange ring and arrow.${portraitHold() ? ' Turn the phone sideways to play.' : ''}</p>
      <div class="g">
        <label>Home<select id="a">${opts}</select></label>
        <label>Away<select id="b">${opts}</select></label>
        <label>You play<select id="side"><option value="0">Home</option><option value="1">Away</option><option value="-1">Watch only</option></select></label>
        <label>Difficulty<select id="diff"><option value="0.75" selected>Rookie</option><option value="1">Pro</option><option value="1.2">All-star</option></select></label>
        <label>Quarter length<select id="qtr"><option value="120">2 minutes</option><option value="180" selected>3 minutes</option><option value="300">5 minutes</option></select></label>
        <label>Switch on defense<select id="auto"><option value="1" selected>Automatic</option><option value="0">With the button</option></select></label>
      </div>
      <button class="go" id="go">Tip off</button>${phone ? phoneKeys : keys}`;
    $('a').value = conf.a;
    $('b').value = conf.b;
    $('side').value = String(conf.human);
    $('go').onclick = () => {
      conf.a = +$('a').value;
      conf.b = +$('b').value;
      if (conf.a === conf.b) conf.b = (conf.a + 1) % TEAMS.length;
      conf.diff = +$('diff').value;
      conf.human = +$('side').value;
      conf.quarter = +$('qtr').value;
      conf.auto = +$('auto').value;
      A.init();
      wide();
      setup();
      resume();
      banner(game.teams[0].club.name, `vs ${game.teams[1].club.name}`);
    };
    return;
  }
  $('mb').innerHTML = `<h1>${kind === 'pause' ? 'Paused' : 'Final'}</h1>
    <p class="sub">${game.teams[0].club.name} ${game.score[0]} – ${game.score[1]} ${game.teams[1].club.name}</p>
    ${kind === 'pause' ? '<button class="go" id="re">Resume</button>' : '<button class="go" id="ag">Play again</button>'}
    ${kind === 'pause' && game.human >= 0 ? `<button id="su">Substitute most tired player (${game.subs[game.human]} left)</button>` : ''}
    <button id="mm">Main menu</button>${stats}${phone ? phoneKeys : keys}`;
  if ($('re')) $('re').onclick = resume;
  if ($('su')) $('su').onclick = () => { game.subTired(game.human); events(); menu('pause'); };
  if ($('ag')) $('ag').onclick = () => { setup(); resume(); };
  $('mm').onclick = () => { paused = false; menu('main'); };
}

function resume() {
  paused = false;
  $('menu').style.display = 'none';
  document.body.classList.remove('inmenu');
  document.activeElement?.blur?.();
  clearPending();
}

if ($('pauseBtn')) {
  $('pauseBtn').onclick = () => {
    if (!game) return;
    paused ? resume() : menu('pause');
  };
}

function wide() {
  if (!phone) return;
  document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}

function halt() {
  if (phone && game && !paused && game.state !== 'end') menu('pause');
}

function touch(r) {
  if (!phone || !game) return;
  const ours = game.human >= 0 && (game.owner ? game.owner.t === game.human : game.state === 'inbound' ? game.inbound?.team === game.human : false);
  T.label(ours);
  const q = T.tapped.pop();
  T.tapped.length = 0;
  if (!q || game.human < 0) return;
  let best = null;
  let bd = 64;
  for (const p of game.teams[game.human].players) {
    if (p === game.owner || p === game.inbound?.taker) continue;
    const body = bodies[game.all.indexOf(p)];
    if (!body) continue;
    tv.copy(body.root.position).setY(1).project(camera);
    if (tv.z > 1) continue;
    const d = Math.hypot((tv.x + 1) / 2 * innerWidth - q.x, (1 - tv.y) / 2 * innerHeight - q.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  T.ping(q.x, q.y, best);
  if (!best) return;
  if (ours) {
    r.to = best;
    r.release.pass = 0.2;
  } else {
    r.to = best;
  }
}

document.addEventListener('visibilitychange', () => {
  A.sleep(document.hidden);
  if (document.hidden) halt();
});
matchMedia('(orientation: portrait)').addEventListener('change', (e) => { if (e.matches) halt(); });

$('mb').innerHTML = '<h1>NIGHT <em>COURT</em></h1><p id="load">Loading players...</p>';
load().then(() => {
  if (Qs.has('test')) {
    window.G = {
      get game() { return game; },
      get paused() { return paused; },
      set paused(v) { paused = v; },
      camera,
      setup,
      menu,
      resume,
    };
  }
  if (Qs.has('auto')) {
    conf.human = Qs.has('me') ? +Qs.get('me') : 0;
    conf.quarter = +(Qs.get('q') || 180);
    A.init();
    setup();
    resume();
  } else {
    menu('main');
  }
  requestAnimationFrame(frame);
}).catch((err) => {
  $('load').textContent = 'Could not load the player model: ' + err.message;
  console.error(err);
});
