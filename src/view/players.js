import * as THREE from 'three';

const SKIN = [0x5c3a2a, 0x8d5a3b, 0xc48a62, 0xe0b394, 0xf0cbb0];

export class Athlete {
  constructor(player, club) {
    this.root = new THREE.Group();
    const h = player.a.height;
    const skin = SKIN[Math.floor(player.a.look.skin * SKIN.length) % SKIN.length];
    const jersey = new THREE.MeshStandardMaterial({ color: club.primary, roughness: 0.62 });
    const trim = new THREE.MeshStandardMaterial({ color: club.secondary, roughness: 0.55 });
    const body = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.58 });
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.38, 10), trim);
    shorts.position.y = 0.78 * h / 1.95;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.52, 10), jersey);
    torso.position.y = 1.18 * h / 1.95;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), body);
    head.position.y = 1.58 * h / 1.95;
    this.legL = limb(body, 0.055, 0.72);
    this.legR = limb(body, 0.055, 0.72);
    this.armL = limb(body, 0.045, 0.58);
    this.armR = limb(body, 0.045, 0.58);
    this.legL.position.set(0.08, 0.72 * h / 1.95, 0);
    this.legR.position.set(-0.08, 0.72 * h / 1.95, 0);
    this.armL.position.set(0.24, 1.28 * h / 1.95, 0);
    this.armR.position.set(-0.24, 1.28 * h / 1.95, 0);
    const num = numberSprite(player.a.num, club.secondary);
    num.position.set(0, 1.2 * h / 1.95, 0.17);
    this.root.add(shorts, torso, head, this.legL, this.legR, this.armL, this.armR, num);
    this.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.phase = Math.random() * 6;
  }

  update(p, dt) {
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.y = Math.PI / 2 - p.h;
    const spd = Math.hypot(p.vx, p.vz);
    this.phase += dt * (4 + spd * 1.6);
    const swing = Math.sin(this.phase) * Math.min(0.7, spd * 0.12);
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    const shoot = p.act?.n === 'shoot' || p.act?.n === 'pass';
    this.armL.rotation.x = shoot ? -1.4 : -swing * 0.7;
    this.armR.rotation.x = shoot ? -1.6 : swing * 0.7;
  }
}

function limb(mat, r, len) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 8), mat);
  m.geometry.translate(0, -len / 2, 0);
  return m;
}

function numberSprite(num, color) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.font = 'bold 40px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(num), 32, 34);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.22),
    new THREE.MeshBasicMaterial({ map: t, transparent: true }),
  );
  return m;
}
