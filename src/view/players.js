// Rigged athletes: one GLB body, cloned per player, posed from packed motion clips.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const ASSET = 'assets/';
const HAIR = ['hair_short02', 'hair_short01', 'hair_short04', 'hair_short03', 'hair_afro01'];
const SKIN_TONE = [0x5c3a2a, 0x8d5a3b, 0xc48a62, 0xe0b394];

let glb;
let clips;
let data;
let boneCount;
const tex = {};

export async function load() {
  const loader = new THREE.TextureLoader();
  const loadTex = async (name, file, srgb = true) => {
    const t = await loader.loadAsync(ASSET + 'tex/' + file);
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    tex[name] = t;
  };
  [glb, clips, data] = await Promise.all([
    new GLTFLoader().loadAsync(ASSET + 'player.glb'),
    fetch(ASSET + 'clips.json').then((r) => r.json()),
    fetch(ASSET + 'clips.bin').then((r) => r.arrayBuffer()).then((b) => new Float32Array(b)),
    loadTex('skin_dark', 'skin_dark.jpg'),
    loadTex('skin_mid', 'skin_mid.jpg'),
    loadTex('skin_light', 'skin_light.jpg'),
    loadTex('hair_afro01', 'hair_afro01.png'),
    loadTex('hair_short01', 'hair_short01.png'),
    loadTex('hair_short02', 'hair_short02.png'),
    loadTex('hair_short03', 'hair_short03.png'),
    loadTex('hair_short04', 'hair_short04.png'),
    loadTex('brow_eyebrow001', 'brow_eyebrow001.png'),
    loadTex('brow_eyebrow009', 'brow_eyebrow009.png'),
    loadTex('lash_eyelashes01', 'lash_eyelashes01.png'),
  ]);
  boneCount = clips.bones.length;
  paintEyes();
  return { clips };
}

function paintEyes() {
  const eyes = glb.scene.getObjectByName('eyes');
  if (!eyes) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#d9d3cc';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#3b2416';
  g.beginPath();
  g.arc(64, 64, 28, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#050404';
  g.beginPath();
  g.arc(64, 64, 12, 0, Math.PI * 2);
  g.fill();
  tex.eye = new THREE.CanvasTexture(canvas);
  tex.eye.colorSpace = THREE.SRGBColorSpace;
  tex.eye.flipY = false;
}

function jerseyTexture(club, player) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  g.fillStyle = club.primary;
  g.fillRect(0, 0, 512, 300);
  g.fillStyle = club.secondary;
  g.fillRect(0, 300, 512, 120);
  g.fillStyle = club.secondary;
  g.fillRect(0, 420, 512, 92);
  g.fillStyle = club.secondary;
  g.font = 'bold 92px Arial';
  g.textAlign = 'center';
  g.fillText(String(player.a.num), 256, 170);
  g.font = 'bold 28px Arial';
  g.fillText(player.a.name.toUpperCase(), 256, 70);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  return map;
}

export class Athlete {
  constructor(player, club) {
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(glb.scene);
    this.root.add(this.model);
    this.model.scale.setScalar(player.a.height / 1.78);
    this.parts = {};
    this.model.traverse((o) => {
      if (o.isMesh) this.parts[o.name] = o;
    });

    const skinKey = player.a.look.skin < 0.34 ? 'skin_dark' : player.a.look.skin > 0.7 ? 'skin_light' : 'skin_mid';
    const skin = new THREE.MeshStandardMaterial({
      map: tex[skinKey],
      color: SKIN_TONE[Math.floor(player.a.look.skin * SKIN_TONE.length) % SKIN_TONE.length],
      roughness: 0.58,
    });
    this.kitTex = jerseyTexture(club, player);
    const kit = new THREE.MeshStandardMaterial({
      map: this.kitTex,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const boots = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.4 });
    const hairName = HAIR[player.a.look.hair % HAIR.length];
    const hair = new THREE.MeshStandardMaterial({
      map: tex[hairName],
      color: 0x2a1c14,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.75,
    });
    const brow = new THREE.MeshStandardMaterial({
      map: tex.brow_eyebrow001,
      color: 0x1a1210,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    });
    const lash = new THREE.MeshStandardMaterial({
      map: tex.lash_eyelashes01,
      color: 0x1a1210,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    });
    const eye = new THREE.MeshStandardMaterial({ map: tex.eye, roughness: 0.12 });

    for (const [name, mesh] of Object.entries(this.parts)) {
      let mat = null;
      if (/socks/.test(name)) {
        mesh.removeFromParent();
        delete this.parts[name];
        continue;
      }
      if (/shirt|shorts|lod_kit/.test(name)) mat = kit;
      else if (/boots/.test(name)) mat = boots;
      else if (/skin/.test(name)) mat = skin;
      else if (name === 'eyes') mat = eye;
      else if (name === hairName) mat = hair;
      else if (name === 'brow_eyebrow001') mat = brow;
      else if (name.startsWith('lash')) mat = lash;
      if (!mat) {
        mesh.removeFromParent();
        delete this.parts[name];
        continue;
      }
      mesh.material = mat;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = !name.startsWith('lod_');
    }

    this.bones = clips.bones.map((name) => this.model.getObjectByName(name));
    this.hips = this.bones[clips.bones.indexOf('Hips')];
    const parent = this.hips.parent;
    this.root.updateWorldMatrix(true, true);
    this.inv = new THREE.Matrix4().copy(this.model.matrixWorld).invert().multiply(parent.matrixWorld).invert();
    this.pose = new Float32Array(3 + boneCount * 4);
    this.tmp = new Float32Array(3 + boneCount * 4);
    this.phase = Math.random();
    this.idleT = Math.random() * 8;
    this.dribbleT = Math.random();
  }

  update(p, dt) {
    const speed = Math.hypot(p.vx, p.vz);
    this.idleT += dt;
    this.dribbleT += dt;
    const rows = [['walk', 1.4], ['jog', 2.8], ['run', 4.2], ['sprint', 6.2]];
    let i = 0;
    while (i < rows.length - 2 && speed > rows[i + 1][1]) i += 1;
    const a = clips.clips[rows[i][0]];
    const b = clips.clips[rows[i + 1][0]];
    const k = clamp((speed - rows[i][1]) / (rows[i + 1][1] - rows[i][1]), 0, 1);
    const stride = Math.max(0.8, 1.1 + speed * 0.18);
    this.phase = (this.phase + clamp(speed / stride, 0, 2.2) * dt) % 1;

    sample(rows[i][0], this.phase * a.dur, this.pose);
    if (k > 0) {
      sample(rows[i + 1][0], this.phase * b.dur, this.tmp);
      mix(this.pose, this.tmp, k);
    }
    const idleMix = 1 - clamp((speed - 0.15) / 0.9, 0, 1);
    if (idleMix > 0) {
      sample('idle', this.idleT % clips.clips.idle.dur, this.tmp);
      mix(this.pose, this.tmp, idleMix);
    }

    if (p.dribbling) {
      sample('jog', (this.dribbleT * 1.6) % clips.clips.jog.dur, this.tmp);
      mix(this.pose, this.tmp, 0.35);
    }

    const act = p.act?.n;
    if (act === 'pass' || act === 'steal') {
      sample('pass', Math.min(clips.clips.pass.dur, p.act.t * 1.4), this.tmp);
      mix(this.pose, this.tmp, 0.9);
    } else if (act === 'shoot') {
      sample('shot', Math.min(clips.clips.shot.dur, p.act.t * 1.5), this.tmp);
      mix(this.pose, this.tmp, 0.92);
    } else if (act === 'jump' || p.y > 0.08) {
      sample('header', Math.min(clips.clips.header.dur, 0.2 + (p.act?.t || 0)), this.tmp);
      mix(this.pose, this.tmp, 0.85);
    }

    const bones = this.bones;
    const hip = V.set(this.pose[0], this.pose[1], this.pose[2]);
    this.hips.position.copy(hip.applyMatrix4(this.inv));
    for (let j = 0; j < boneCount; j++) {
      bones[j].quaternion.set(
        this.pose[3 + j * 4],
        this.pose[4 + j * 4],
        this.pose[5 + j * 4],
        this.pose[6 + j * 4],
      ).normalize();
    }

    if (p.dribbling) this.dribbleArm();

    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(0, Math.PI / 2 - p.h, 0);
  }

  dribbleArm() {
    const arm = this.model.getObjectByName('RightArm');
    const fore = this.model.getObjectByName('RightForeArm');
    if (!arm || !fore) return;
    const pump = Math.sin(this.dribbleT * 10) * 0.55;
    arm.quaternion.multiply(Q.setFromAxisAngle(X, 0.7 + pump));
    fore.quaternion.multiply(Q.setFromAxisAngle(X, 0.35 + pump * 0.4));
  }
}

const V = new THREE.Vector3();
const Q = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function sample(name, t, out) {
  const clip = clips.clips[name];
  const width = 3 + boneCount * 4;
  const frame = clamp(t * clips.fps, 0, clip.loop ? clip.n : clip.n - 1.001);
  const i = Math.floor(frame);
  const k = frame - i;
  const a = clip.at + Math.min(i, clip.n - 1) * width;
  const b = clip.at + (i + 1 >= clip.n ? (clip.loop ? 0 : clip.n - 1) : i + 1) * width;
  for (let j = 0; j < 3; j++) out[j] = data[a + j] * (1 - k) + data[b + j] * k;
  for (let j = 3; j < width; j += 4) nlerp(out, j, data, a + j, data, b + j, k);
}

function nlerp(out, j, A, a, C, b, k) {
  const sign = A[a] * C[b] + A[a + 1] * C[b + 1] + A[a + 2] * C[b + 2] + A[a + 3] * C[b + 3] < 0 ? -k : k;
  const u = 1 - k;
  const x = A[a] * u + C[b] * sign;
  const y = A[a + 1] * u + C[b + 1] * sign;
  const z = A[a + 2] * u + C[b + 2] * sign;
  const w = A[a + 3] * u + C[b + 3] * sign;
  const len = 1 / Math.hypot(x, y, z, w);
  out[j] = x * len;
  out[j + 1] = y * len;
  out[j + 2] = z * len;
  out[j + 3] = w * len;
}

function mix(pose, other, k) {
  for (let j = 0; j < 3; j++) pose[j] += (other[j] - pose[j]) * k;
  for (let j = 3; j < pose.length; j += 4) nlerp(pose, j, pose, j, other, j, k);
}
