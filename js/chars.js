import * as THREE from './three.module.min.js';
import { toon, outline } from './toon.js';

export const CHARS = [
  { id: 'pipo', name: 'Pipo', desc: 'O feijãozinho veloz de boné', color: 0xffc928, belly: 0xfff0b3, acc: 'cap', accColor: 0xff3b4e },
  { id: 'melancita', name: 'Melancita', desc: 'Docinha e cheia de energia', color: 0x3fcf63, belly: 0xff7a96, acc: 'leaf', accColor: 0x2a8f3c },
  { id: 'robozinho', name: 'Robozinho', desc: 'Calcula cada pulo', color: 0x8fb8e6, belly: 0xdfeeff, acc: 'antenna', accColor: 0xff4f6e },
  { id: 'dina', name: 'Dina', desc: 'Pequena dinossaura valente', color: 0xa46bff, belly: 0xf3d9ff, acc: 'spikes', accColor: 0xffd23a },
  { id: 'gatuna', name: 'Gatuna', desc: 'Cai sempre de pé (quase)', color: 0xff9a3c, belly: 0xfff1dd, acc: 'cat', accColor: 0xffd9b8 },
];

const G = {};
function geo(name, make) {
  if (!G[name]) { G[name] = make(); G[name].userData.shared = true; }
  return G[name];
}

export const R = 0.45, H = 1.45;

let melon = null;
function melonMat(def) {
  if (melon) return melon;
  const c = document.createElement('canvas'); c.width = 128; c.height = 8;
  const x = c.getContext('2d');
  x.fillStyle = '#' + def.color.toString(16).padStart(6, '0'); x.fillRect(0, 0, 128, 8);
  x.fillStyle = '#1f8a3a';
  for (let i = 0; i < 8; i++) x.fillRect(i * 16 + 3, 0, 6, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  melon = toon(0xffffff, { map: t }); melon.userData.shared = true;
  return melon;
}

export function buildChar(def) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const bodyMesh = new THREE.Mesh(geo('body', () => new THREE.CapsuleGeometry(0.45, 0.5, 6, 16)), def.acc === 'leaf' ? melonMat(def) : toon(def.color));
  bodyMesh.position.y = 0.72;
  bodyMesh.castShadow = true;
  outline(bodyMesh, 1.07);
  body.add(bodyMesh);

  const belly = new THREE.Mesh(geo('belly', () => new THREE.SphereGeometry(0.34, 16, 12)), toon(def.belly));
  belly.scale.set(1, 1.05, 0.55);
  belly.position.set(0, 0.6, 0.24);
  body.add(belly);

  // olhos
  const eyeG = geo('eye', () => new THREE.SphereGeometry(0.13, 14, 10));
  const pupG = geo('pupil', () => new THREE.SphereGeometry(0.068, 10, 8));
  const white = toon(0xffffff), black = toon(0x161020);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeG, white);
    e.position.set(0.155 * s, 1.07, 0.36);
    e.scale.set(1, 1.15, 0.8);
    const p = new THREE.Mesh(pupG, black);
    p.position.set(0, 0.01, 0.1);
    e.add(p);
    body.add(e);
    eyes.push(e);
  }
  if (def.acc === 'antenna') {
    // viseira do robô
    const v = new THREE.Mesh(geo('visor', () => new THREE.BoxGeometry(0.56, 0.26, 0.1)), toon(0x2a3a5a));
    v.position.set(0, 1.07, 0.37);
    body.add(v);
    eyes.forEach(e => { e.scale.set(0.8, 0.8, 0.5); e.position.z = 0.42; e.material = toon(0x6ff6ff); e.children[0].visible = false; });
  }

  // braços
  const armG = geo('arm', () => new THREE.CapsuleGeometry(0.1, 0.22, 4, 8));
  const handG = geo('hand', () => new THREE.SphereGeometry(0.12, 10, 8));
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.46 * s, 0.86, 0);
    const a = new THREE.Mesh(armG, toon(def.color));
    a.position.y = -0.2; a.castShadow = true;
    const hnd = new THREE.Mesh(handG, toon(def.belly));
    hnd.position.y = -0.38;
    pivot.add(a, hnd);
    pivot.rotation.z = 0.35 * s;
    body.add(pivot);
    arms.push(pivot);
  }
  // pés
  const footG = geo('foot', () => new THREE.SphereGeometry(0.17, 12, 8));
  const feet = [];
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(footG, toon(0x3a2a4a));
    f.scale.set(1, 0.6, 1.35);
    f.position.set(0.19 * s, 0.08, 0.06);
    f.castShadow = true;
    body.add(f);
    feet.push(f);
  }

  addAccessory(body, def);
  return { root, body, arms, feet, eyes, def, phase: Math.random() * 6, squash: 0, spin: 0 };
}

function addAccessory(body, def) {
  const ac = toon(def.accColor);
  if (def.acc === 'cap') {
    const cap = new THREE.Mesh(geo('cap', () => new THREE.SphereGeometry(0.47, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), ac);
    cap.position.y = 1.2; cap.scale.set(1, 0.7, 1);
    outline(cap, 1.05);
    const brim = new THREE.Mesh(geo('brim', () => new THREE.CylinderGeometry(0.32, 0.32, 0.05, 16, 1, false, -Math.PI / 2, Math.PI)), ac);
    brim.position.set(0, 1.22, 0.32);
    brim.scale.set(1, 1, 1.2);
    body.add(cap, brim);
  } else if (def.acc === 'leaf') {
    const stem = new THREE.Mesh(geo('stem', () => new THREE.CylinderGeometry(0.04, 0.06, 0.25, 6)), toon(0x6b4a2a));
    stem.position.set(0, 1.62, 0);
    const leaf = new THREE.Mesh(geo('leaf', () => new THREE.SphereGeometry(0.2, 10, 8)), ac);
    leaf.scale.set(1.3, 0.25, 0.7); leaf.position.set(0.18, 1.7, 0); leaf.rotation.z = 0.5;
    body.add(stem, leaf);
  } else if (def.acc === 'antenna') {
    const st = new THREE.Mesh(geo('ant', () => new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6)), toon(0x5a6a8a));
    st.position.y = 1.78;
    const ball = new THREE.Mesh(geo('antball', () => new THREE.SphereGeometry(0.1, 10, 8)), toon(def.accColor, { emissive: 0xff2244, emissiveIntensity: 0.5 }));
    ball.position.y = 1.98;
    const bolt = new THREE.Mesh(geo('bolt', () => new THREE.CylinderGeometry(0.09, 0.09, 0.12, 8)), toon(0x5a6a8a));
    bolt.rotation.z = Math.PI / 2;
    const b2 = bolt.clone();
    bolt.position.set(0.47, 0.95, 0); b2.position.set(-0.47, 0.95, 0);
    body.add(st, ball, bolt, b2);
  } else if (def.acc === 'spikes') {
    const g = geo('spike', () => new THREE.ConeGeometry(0.12, 0.26, 6));
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(g, ac);
      const a = -0.2 + i * 0.42;
      sp.position.set(0, 0.72 + Math.cos(a) * 0.62, -Math.sin(a) * 0.5 - 0.05);
      sp.position.set(0, 1.45 - i * 0.24, -0.3 - Math.sin(i / 4 * Math.PI) * 0.18);
      sp.rotation.x = -0.6 - i * 0.25;
      body.add(sp);
    }
    const tail = new THREE.Mesh(geo('dtail', () => new THREE.ConeGeometry(0.2, 0.6, 8)), toon(def.color));
    tail.position.set(0, 0.35, -0.55); tail.rotation.x = -1.9;
    body.add(tail);
  } else if (def.acc === 'cat') {
    const g = geo('ear', () => new THREE.ConeGeometry(0.16, 0.32, 4));
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(g, toon(def.color));
      e.position.set(0.25 * s, 1.55, 0); e.rotation.z = -0.35 * s;
      const inner = new THREE.Mesh(g, toon(0xff7aa8));
      inner.scale.setScalar(0.55); inner.position.set(0, -0.02, 0.06);
      e.add(inner);
      body.add(e);
    }
    const tail = new THREE.Mesh(geo('ctail', () => new THREE.TorusGeometry(0.3, 0.07, 6, 12, Math.PI * 1.2)), toon(def.color));
    tail.position.set(0, 0.45, -0.5); tail.rotation.set(0, Math.PI / 2, 0.4);
    body.add(tail);
    // bigodes
    const wg = geo('whisk', () => new THREE.BoxGeometry(0.22, 0.015, 0.015));
    for (const s of [-1, 1]) for (const k of [0, 1]) {
      const w = new THREE.Mesh(wg, toon(0x3a2a2a));
      w.position.set(0.3 * s, 0.9 - k * 0.06, 0.4); w.rotation.z = (k ? -0.15 : 0.15) * s;
      body.add(w);
    }
  }
}

// animação procedural
export function animChar(c, st, dt) {
  const { body, arms, feet } = c;
  const sp = st.speed || 0;
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  c.squash = Math.max(0, c.squash - dt * 4);
  const sq = Math.sin(c.squash * Math.PI) * 0.18;
  if (st.mode === 'dive' || st.mode === 'tumble' && st.lying) {
    body.rotation.x = Math.PI / 2 * 0.95;
    body.position.y = 0.42;
    body.position.z = -0.5;
    arms[0].rotation.set(-2.6, 0, 0.3); arms[1].rotation.set(-2.6, 0, -0.3);
    feet.forEach(f => (f.position.z = 0.06));
    if (st.mode === 'tumble') { c.spin += dt * 10; body.rotation.z = Math.sin(c.spin) * 0.3; }
    body.scale.set(1, 1, 1);
    return;
  }
  if (st.mode === 'tumble') {
    c.spin += dt * 14;
    body.position.y = 0.7;
    body.rotation.x = c.spin;
    body.position.y = 0.72;
    body.children.forEach(() => {});
    arms[0].rotation.set(0, 0, 2.2); arms[1].rotation.set(0, 0, -2.2);
    body.scale.set(1, 1, 1);
    // gira em torno do centro do corpo
    body.position.set(0, 0.72 - Math.cos(c.spin) * 0.72, -Math.sin(c.spin) * 0.72);
    return;
  }
  c.spin = 0;
  if (!st.ground) {
    arms[0].rotation.set(0, 0, 2.4); arms[1].rotation.set(0, 0, -2.4);
    feet[0].position.z = 0.15; feet[1].position.z = -0.05;
    body.scale.set(1 - sq * 0.3, 1 + 0.05, 1 - sq * 0.3);
    return;
  }
  if (sp > 0.5) {
    c.phase += dt * (6 + sp * 1.6);
    const s = Math.sin(c.phase);
    feet[0].position.z = 0.06 + s * 0.25; feet[1].position.z = 0.06 - s * 0.25;
    feet[0].position.y = 0.08 + Math.max(0, s) * 0.12; feet[1].position.y = 0.08 + Math.max(0, -s) * 0.12;
    arms[0].rotation.set(-s * 1.0, 0, 0.35); arms[1].rotation.set(s * 1.0, 0, -0.35);
    body.position.y = Math.abs(Math.cos(c.phase)) * 0.08;
    body.rotation.x = 0.12;
    body.rotation.z = s * 0.06;
  } else {
    c.phase += dt * 2;
    feet[0].position.set(-0.19, 0.08, 0.06); feet[1].position.set(0.19, 0.08, 0.06);
    arms[0].rotation.set(0, 0, 0.35 + Math.sin(c.phase) * 0.08); arms[1].rotation.set(0, 0, -0.35 - Math.sin(c.phase) * 0.08);
  }
  body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
}
