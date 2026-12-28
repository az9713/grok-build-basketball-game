import * as THREE from 'three';
import {
  BOARD_BOTTOM, BOARD_H, BOARD_W, CENTER_R, COURT_L, COURT_W, HALF_L, HALF_W,
  HOOP_R, HOOP_Y, KEY_W, THREE_CORNER, THREE_R, boardX, hoopX,
} from '../sim/court.js';

export function buildArena(scene, lite = false) {
  scene.background = new THREE.Color(0x07090f);
  scene.fog = new THREE.Fog(0x0b1220, 28, 70);

  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x3a2a18, 0.85);
  const key = new THREE.DirectionalLight(0xfff1d6, 1.35);
  key.position.set(-8, 18, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(lite ? 512 : 1024, lite ? 512 : 1024);
  key.shadow.camera.left = -22;
  key.shadow.camera.right = 22;
  key.shadow.camera.top = 16;
  key.shadow.camera.bottom = -16;
  scene.add(hemi, key, key.target);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT_L + 8, COURT_W + 8),
    new THREE.MeshStandardMaterial({ map: courtTexture(), roughness: 0.48, metalness: 0.04 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  addHoop(scene, 1);
  addHoop(scene, -1);
  addStands(scene, lite);
  addLights(scene);
  return { floor };
}

function courtTexture() {
  const w = 2048;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#c68642';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#b87333';
  for (let i = 0; i < 18; i++) g.fillRect((i * w) / 18, 0, 8, h);

  const x = (m) => ((m + HALF_L + 4) / (COURT_L + 8)) * w;
  const z = (m) => ((m + HALF_W + 4) / (COURT_W + 8)) * h;
  g.strokeStyle = '#f4efe6';
  g.lineWidth = 6;
  g.strokeRect(x(-HALF_L), z(-HALF_W), x(HALF_L) - x(-HALF_L), z(HALF_W) - z(-HALF_W));
  g.beginPath();
  g.moveTo(x(0), z(-HALF_W));
  g.lineTo(x(0), z(HALF_W));
  g.stroke();
  g.beginPath();
  g.arc(x(0), z(0), (CENTER_R / (COURT_L + 8)) * w, 0, Math.PI * 2);
  g.stroke();

  for (const dir of [1, -1]) {
    const hx = hoopX(dir);
    g.strokeRect(
      x(dir > 0 ? HALF_L - 19 * 0.3048 : -HALF_L),
      z(-KEY_W / 2),
      Math.abs(x(dir * HALF_L) - x(dir * (HALF_L - 19 * 0.3048))),
      z(KEY_W / 2) - z(-KEY_W / 2),
    );
    g.beginPath();
    g.arc(x(dir * (HALF_L - 19 * 0.3048)), z(0), (6 * 0.3048 / (COURT_W + 8)) * h, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    const start = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    g.arc(x(hx), z(0), (THREE_R / (COURT_L + 8)) * w, start, start + Math.PI);
    g.stroke();
    g.beginPath();
    g.moveTo(x(dir * HALF_L), z(-THREE_CORNER));
    g.lineTo(x(hx), z(-THREE_CORNER));
    g.moveTo(x(dir * HALF_L), z(THREE_CORNER));
    g.lineTo(x(hx), z(THREE_CORNER));
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function addHoop(scene, dir) {
  const hx = hoopX(dir);
  const bx = boardX(dir);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 3.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.4 }),
  );
  pole.position.set(dir * (HALF_L + 0.55), 1.7, 0);
  pole.castShadow = true;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, BOARD_H, BOARD_W),
    new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.2, transparent: true, opacity: 0.82 }),
  );
  board.position.set(bx, BOARD_BOTTOM + BOARD_H / 2, 0);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(HOOP_R, 0.012, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xe24b1a, roughness: 0.35, metalness: 0.4 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(hx, HOOP_Y, 0);
  const net = new THREE.Mesh(
    new THREE.CylinderGeometry(HOOP_R * 0.92, HOOP_R * 0.55, 0.4, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }),
  );
  net.position.set(hx, HOOP_Y - 0.22, 0);
  scene.add(pole, board, rim, net);
}

function addStands(scene, lite = false) {
  const mat = new THREE.MeshLambertMaterial({ color: 0x1b2433 });
  for (const z of [-HALF_W - 3.2, HALF_W + 3.2]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(COURT_L + 6, 3.2, 3.4), mat);
    s.position.set(0, 1.6, z);
    scene.add(s);
  }
  const n = lite ? 84 : 280;
  const bodies = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.16, 0.42, 3, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    n,
  );
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.13, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xc4a484 }),
    n,
  );
  const m = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const side = i < n / 2 ? -1 : 1;
    const x = ((i % 28) - 13.5) * 1.05;
    const row = Math.floor((i % (n / 2)) / 28);
    const y = 2.15 + row * 0.35;
    const z = side * (HALF_W + 2.2 + row * 0.4);
    m.makeTranslation(x, y, z);
    bodies.setMatrixAt(i, m);
    m.makeTranslation(x, y + 0.42, z);
    heads.setMatrixAt(i, m);
    color.setHSL((i * 0.07) % 1, 0.35, 0.45);
    bodies.setColorAt(i, color);
  }
  scene.add(bodies, heads);
}

function addLights(scene) {
  for (const x of [-10, 10]) {
    const lamp = new THREE.PointLight(0xffe6c2, 18, 36);
    lamp.position.set(x, 11, 0);
    scene.add(lamp);
  }
}

export function ballMesh() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d2651a';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#2a160c';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(128, 64, 50, 0, Math.PI * 2);
  g.moveTo(128, 8);
  g.lineTo(128, 120);
  g.moveTo(20, 64);
  g.lineTo(236, 64);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.119, 24, 16),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, emissive: 0xc45112, emissiveIntensity: 0.55 }),
  );
  mesh.castShadow = true;
  return mesh;
}
