import * as THREE from 'three';
import { DT, HALF_L, HALF_W } from './sim/court.js';
import { Game, TEAMS } from './sim/game.js';
import { buildArena, ballMesh } from './view/arena.js';
import { Athlete, load } from './view/players.js';
import * as A from './view/audio.js';
import { read, taps } from './input.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
const resize = () => {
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
let conf = { a: 0, b: 1, diff: 0.75, human: 0 };
let ballMark;
let ballBeacon;
let bannerTimer;

function setup() {
  scene = new THREE.Scene();
  buildArena(scene);
  ball = ballMesh();
  scene.add(ball);
  game = new Game({
    teams: [TEAMS[conf.a], TEAMS[conf.b]],
    seed: Math.floor(Math.random() * 1e9),
    human: conf.human,
    difficulty: conf.diff,
  });
  bodies = game.all.map((p) => {
    const a = new Athlete(p, game.teams[p.t].club);
    scene.add(a.root);
    return a;
  });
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
  $('n0').textContent = game.teams[0].club.code;
  $('n1').textContent = game.teams[1].club.code;
  $('hud').hidden = false;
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
      banner(`${e.pts} POINTS`, game.teams[e.t].club.name);
    }
    if (e.type === 'steal') banner('STEAL', e.p.a.name);
    if (e.type === 'block') banner('BLOCK', e.p.a.name);
    if (e.type === 'rebound') banner('REBOUND', e.p.a.name);
    if (e.type === 'foul') banner('FOUL', e.p.a.name);
    if (e.type === 'turnover') banner('TURNOVER', e.why || '');
    if (e.type === 'tip') banner('TIP OFF', e.p.a.name);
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
  $('mn').textContent = c ? `${c.a.num}  ${c.a.name}  ${c.a.role}` : '';
  $('st').style.width = `${(c?.sta || 0) * 100}%`;
  const shootHeld = held?.shoot;
  $('pow').style.visibility = shootHeld > 0.08 ? 'visible' : 'hidden';
  if (shootHeld) $('pow').firstChild.style.width = `${Math.min(1, shootHeld / 0.7) * 100}%`;
  const youHave = game.owner && game.owner.t === game.human;
  const theyHave = game.owner && game.owner.t !== game.human;
  const attack = game.human >= 0 ? game.attack[game.human] : 1;
  $('dir').textContent = attack > 0 ? 'Attack the right basket' : 'Attack the left basket';
  if (game.state === 'tipoff') $('poss').textContent = 'Tip-off — watch the jump';
  else if (game.state === 'inbound') $('poss').textContent = game.human === game.inbound?.team ? 'Your inbound' : 'Opponent inbound';
  else if (game.state === 'freethrow') $('poss').textContent = 'Free throw';
  else if (game.shot) $('poss').textContent = 'Shot in the air — watch the ball';
  else if (youHave) $('poss').textContent = game.owner === c ? 'You have the ball' : `Teammate ${game.owner.a.name} has the ball`;
  else if (theyHave) $('poss').textContent = 'Opponent has the ball — press E to steal';
  else $('poss').textContent = 'Loose ball — run to it';
  if (game.state === 'play' && game.shot) $('cap').textContent = 'Rebound: run to the ball · F jump';
  else if (game.state === 'play' && youHave) {
    const hoop = game.hoop(game.human);
    const far = c && Math.hypot(c.x - hoop.x, c.z - hoop.z) > 8.5;
    $('cap').textContent = far
      ? 'Move closer to the basket, then hold K and release to shoot'
      : 'Space pass · Hold K and release to shoot · L gather';
  }
  else if (game.state === 'play' && theyHave) $('cap').textContent = 'Defend: E steal · Q switch · F jump';
  else if (game.state === 'play') $('cap').textContent = 'Loose ball: run to it';
  else if (game.state === 'inbound') $('cap').textContent = game.human === game.inbound?.team ? 'Inbound — press Space to pass' : 'Opponent inbound';
  else if (game.state === 'freethrow') $('cap').textContent = 'Free throw — hold K, then release';
  else if (game.state === 'tipoff') $('cap').textContent = 'Tip-off';
  else $('cap').textContent = '';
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
  camera.position.x += (tx - camera.position.x) * Math.min(1, dt * 2.4);
  camera.position.y += ((inbound ? 10.2 : flying ? 8.2 : 7.4) - camera.position.y) * Math.min(1, dt * 2);
  camera.position.z += ((inbound ? 17.5 : 13.4) - camera.position.z) * Math.min(1, dt * 2);
  camera.lookAt(inbound ? tx * 0.7 : flying ? focus.x : tx * 0.55, flying ? Math.max(1.4, focus.y) : 1.15, inbound ? 0 : tz * 0.25);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!game) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const k of taps) {
    if (k === 'Escape' || k === 'KeyP') paused ? resume() : menu('pause');
    if (k === 'KeyM') A.mute(A.opt.sound);
  }
  taps.clear();
  let input = { held: {} };
  if (!paused) {
    input = read();
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      game.step(input);
      events();
      acc -= DT;
      input = { ...input, press: {}, release: {} };
    }
  }
  ball.position.set(game.ball.x, game.ball.y, game.ball.z);
  ball.scale.setScalar(1.7);
  if (ballMark) {
    ballMark.position.x = game.ball.x;
    ballMark.position.z = game.ball.z;
  }
  if (ballBeacon) {
    ballBeacon.position.set(game.ball.x, game.ball.y + 0.55, game.ball.z);
  }
  game.all.forEach((p, i) => bodies[i].update({
    ...p,
    dribbling: game.owner === p && game.dribbling,
  }, dt));
  if (game.ctrl) {
    ring.visible = true;
    ring.position.x = game.ctrl.x;
    ring.position.z = game.ctrl.z;
  }
  cameraFollow(dt);
  hud(input.held);
  renderer.render(scene, camera);
}

function menu(kind) {
  paused = kind === 'pause';
  $('menu').style.display = 'flex';
  const keys = `<table><tr><th>Action</th><th>Key</th></tr>
    <tr><td>Move</td><td>W A S D or arrows</td></tr>
    <tr><td>Sprint</td><td>Shift</td></tr>
    <tr><td>Pass</td><td>Space or J</td></tr>
    <tr><td>Shoot / jump</td><td>Hold K, release to shoot. F jumps</td></tr>
    <tr><td>Gather dribble</td><td>L</td></tr>
    <tr><td>Steal</td><td>E</td></tr>
    <tr><td>Switch player</td><td>Q</td></tr>
    <tr><td>Pause / mute</td><td>Esc, M</td></tr></table>`;
  if (kind === 'main') {
    const opts = TEAMS.map((t, i) => `<option value="${i}">${t.name}</option>`).join('');
    $('mb').innerHTML = `<h1>NIGHT <em>COURT</em></h1>
      <p class="sub">Five on five. Full court. You control one player.</p>
      <div class="g">
        <label>Home<select id="a">${opts}</select></label>
        <label>Away<select id="b">${opts}</select></label>
        <label>Difficulty<select id="diff"><option value="0.75" selected>Rookie</option><option value="1">Pro</option><option value="1.2">All-star</option></select></label>
      </div>
      <button class="go" id="go">Tip off</button>${keys}`;
    $('a').value = conf.a;
    $('b').value = conf.b;
    $('go').onclick = () => {
      conf.a = +$('a').value;
      conf.b = +$('b').value;
      if (conf.a === conf.b) conf.b = (conf.a + 1) % TEAMS.length;
      conf.diff = +$('diff').value;
      A.init();
      setup();
      resume();
      banner(game.teams[0].club.name, `vs ${game.teams[1].club.name}`);
    };
    return;
  }
  $('mb').innerHTML = `<h1>${kind === 'pause' ? 'Paused' : 'Final'}</h1>
    <p class="sub">${game.teams[0].club.name} ${game.score[0]} – ${game.score[1]} ${game.teams[1].club.name}</p>
    ${kind === 'pause' ? '<button class="go" id="re">Resume</button>' : '<button class="go" id="ag">Play again</button>'}
    <button id="mm">Main menu</button>${keys}`;
  if ($('re')) $('re').onclick = resume;
  if ($('ag')) $('ag').onclick = () => { setup(); resume(); };
  $('mm').onclick = () => { paused = false; menu('main'); };
}

function resume() {
  paused = false;
  $('menu').style.display = 'none';
}

$('mb').innerHTML = '<h1>NIGHT <em>COURT</em></h1><p id="load">Loading rigged players...</p>';
load().then(() => {
  menu('main');
  requestAnimationFrame(frame);
}).catch((err) => {
  $('load').textContent = 'Could not load the player model: ' + err.message;
  console.error(err);
});
