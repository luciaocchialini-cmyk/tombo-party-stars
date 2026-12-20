import * as THREE from './three.module.min.js';
import { toon, outline, shade } from './toon.js';

// ---------- utilidades de construção ----------
function mesh(ctx, geom, color, x, y, z, opt = {}) {
  const m = new THREE.Mesh(geom, typeof color === 'object' ? color : toon(color));
  m.position.set(x, y, z);
  m.receiveShadow = opt.receive !== false;
  m.castShadow = !!opt.cast;
  (opt.parent || ctx.g).add(m);
  return m;
}

// plataforma com "tampa" colorida por cima
function platform(ctx, x0, y0, z0, x1, y1, z1, top, side, opt = {}) {
  const grp = new THREE.Group();
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  grp.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const capH = Math.min(0.3, h * 0.4);
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h - capH, d), toon(side));
  base.position.y = -capH / 2; base.receiveShadow = true; base.castShadow = !!opt.cast;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, capH, d + 0.08), toon(top));
  cap.position.y = h / 2 - capH / 2; cap.receiveShadow = true; cap.castShadow = !!opt.cast;
  grp.add(base, cap);
  ctx.g.add(grp);
  const b = ctx.w.box({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }, opt.col || {});
  b.mesh = grp;
  return b;
}

function syncBox(b) {
  b.mesh.position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
}

function finishArch(ctx, z, y, width, color) {
  const pg = new THREE.CylinderGeometry(0.45, 0.45, 6, 12);
  for (const s of [-1, 1]) mesh(ctx, pg, color, s * (width / 2 + 0.6), y + 3, z, { cast: true });
  const banner = mesh(ctx, new THREE.BoxGeometry(width + 2.2, 1.4, 0.5), 0xffffff, 0, y + 6, z, { cast: true });
  // faixa xadrez
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const x = c.getContext('2d');
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const line = mesh(ctx, new THREE.PlaneGeometry(width, 1), new THREE.MeshBasicMaterial({ map: tex }), 0, y + 0.02, z);
  line.rotation.x = -Math.PI / 2;
  // texto CHEGADA
  const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 128;
  const x2 = c2.getContext('2d');
  x2.fillStyle = '#ff3b6b'; x2.fillRect(0, 0, 512, 128);
  x2.font = 'bold 84px Lilita One, Arial Black, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
  x2.lineWidth = 10; x2.strokeStyle = '#1a1024'; x2.strokeText('CHEGADA', 256, 68); x2.fillStyle = '#fff'; x2.fillText('CHEGADA', 256, 68);
  const t2 = new THREE.CanvasTexture(c2); t2.colorSpace = THREE.SRGBColorSpace;
  const m2 = new THREE.MeshBasicMaterial({ map: t2 });
  const front = mesh(ctx, new THREE.PlaneGeometry(width + 2, 1.3), m2, 0, y + 6, z - 0.26);
  front.rotation.y = Math.PI;
}

function cloud(ctx, x, y, z, s) {
  const g = new THREE.Group();
  const sg = new THREE.SphereGeometry(1, 10, 8);
  const m = toon(0xffffff);
  [[0, 0, 0, 1.4], [1.4, -0.2, 0, 1], [-1.4, -0.3, 0.2, 1.1], [0.5, 0.6, 0.3, 0.9]].forEach(([a, b, c, r]) => {
    const k = new THREE.Mesh(sg, m); k.position.set(a, b, c); k.scale.setScalar(r); g.add(k);
  });
  g.position.set(x, y, z); g.scale.setScalar(s);
  ctx.g.add(g);
  return g;
}

function sea(ctx, y, color) {
  const m = mesh(ctx, new THREE.PlaneGeometry(600, 600), toon(color, { transparent: true, opacity: 0.92 }), 0, y, 60, { receive: false });
  m.rotation.x = -Math.PI / 2;
  return m;
}

// barra giratória com poste
function sweeper(ctx, x, z, y, len, angVel, color, phase = 0) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); ctx.g.add(grp);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, y + 0.8, 14), toon(0x50406a));
  post.position.y = (y + 0.8) / 2; post.castShadow = true; grp.add(post);
  const rot = new THREE.Group(); rot.position.y = y; grp.add(rot);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, len * 2, 12), toon(color));
  bar.rotation.z = Math.PI / 2; bar.castShadow = true; outline(bar, 1.12);
  rot.add(bar);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), toon(0xffffff));
    cap.position.x = s * len; rot.add(cap);
  }
  ctx.w.cyl(x, z, 0.55, y + 0.8, -1);
  const h = { type: 'bar', active: true, x, z, y, len, r: 0.3, ang: phase, angVel, power: 10 };
  ctx.w.hazards.push(h);
  return { h, rot };
}

// ---------- MAPA 1: Corrida Doce ----------
function buildDoce(ctx) {
  const { w, g } = ctx;
  const P = 0xff8fc8, PS = 0xd65a9a, Y = 0xffe066, YS = 0xd9a520, B = 0x7fd8ff, BS = 0x3f9ccc, M = 0xb98cff, MS = 0x7a52c7;
  sea(ctx, -14, 0x6fd3ff);
  // largada
  platform(ctx, -7, -1, -4, 7, 0, 12, Y, YS);
  // A: barras giratórias
  platform(ctx, -6, -1, 12, 6, 0, 30.1, P, PS);
  const sw = [sweeper(ctx, 0, 17, 0.75, 6, 1.7, 0xff3b6b, 0), sweeper(ctx, 0, 25, 0.75, 6, -2.1, 0x3b8bff, 1.2)];
  // B: plataformas que se movem
  const movers = [];
  const rows = [32.2, 36.4, 40.6, 44.8];
  rows.forEach((zc, i) => {
    for (const side of [-1, 1]) {
      const b = platform(ctx, -2, -1, zc - 2.05, 2, 0, zc + 2.05, i % 2 ? B : M, i % 2 ? BS : MS, { cast: true });
      movers.push({ b, zc, base: side * 3, amp: 2.6, w: 1.2 + i * 0.15, ph: i * 1.3 });
    }
  });
  // checkpoint
  platform(ctx, -6, -1, 46.9, 6, 0, 52, Y, YS);
  // C: martelos-pêndulo
  platform(ctx, -6, -1, 52, 6, 0, 70, P, PS);
  const pends = [];
  [56.5, 62, 67.5].forEach((zz, i) => {
    const frame = new THREE.CylinderGeometry(0.3, 0.3, 8, 10);
    for (const s of [-1, 1]) mesh(ctx, frame, 0x50406a, s * 6.8, 4, zz, { cast: true });
    const beam = mesh(ctx, new THREE.BoxGeometry(14, 0.5, 0.5), 0x50406a, 0, 8, zz, { cast: true });
    const piv = new THREE.Group(); piv.position.set(0, 7.8, zz); g.add(piv);
    const L = 6.4;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, L, 8), toon(0xdddddd)); rod.position.y = -L / 2; piv.add(rod);
    const head = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 14), toon(i % 2 ? 0xff5a3c : 0x8a5cff)); head.position.y = -L; head.castShadow = true;
    outline(head, 1.06);
    for (let k = 0; k < 10; k++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 6), toon(0xffffff));
      const a = k / 10 * Math.PI * 2;
      sp.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0); sp.rotation.z = a - Math.PI / 2;
      head.add(sp);
    }
    piv.add(head);
    const h = { type: 'sphere', active: true, x: 0, y: 0, z: zz, r: 1.1, vx: 0, vz: 0, power: 14 };
    w.hazards.push(h);
    pends.push({ piv, h, L, amp: 1.05, wv: 1.5 + i * 0.25, ph: i * 2.1, zz });
    void beam;
  });
  // D: escada
  for (let i = 0; i < 5; i++) platform(ctx, -6, -1, 70 + i * 1.6, 6, 0.45 * (i + 1), 71.6 + i * 1.6, i % 2 ? Y : M, i % 2 ? YS : MS);
  platform(ctx, -6, -1, 78, 6, 2.25, 86, B, BS);
  // camas elásticas
  const padTop = 2.45;
  for (let i = 0; i < 3; i++) {
    const x = -4 + i * 4;
    const pad = mesh(ctx, new THREE.CylinderGeometry(1.9, 1.9, 0.22, 20), 0x34e06a, x, 2.36, 84.9);
    outline(pad, 1.04);
  }
  const padBox = w.box({ x: -6, y: 2.25, z: 83.8 }, { x: 6, y: padTop, z: 86 }, { bounce: 17.5, boost: { x: 0, z: 3.5 } });
  void padBox;
  // E: chegada
  platform(ctx, -7, -1, 93.5, 7, 1, 112, Y, YS);
  finishArch(ctx, 100, 1, 14, 0xff3b6b);
  // decoração: pirulitos
  const stick = new THREE.CylinderGeometry(0.15, 0.15, 11, 8);
  const pop = new THREE.TorusGeometry(1.3, 0.5, 10, 24);
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1, zz = -2 + i * 8;
    const x = s * (10 + (i * 37 % 5));
    mesh(ctx, stick, 0xffffff, x, 0, zz, { cast: true });
    const lp = mesh(ctx, pop, [0xff5a8c, 0x5ad1ff, 0xffd23a, 0x8a5cff][i % 4], x, 6.3, zz, { cast: true });
    lp.rotation.y = Math.PI / 2;
    mesh(ctx, new THREE.CylinderGeometry(1.6, 2, 6, 12), [0xffb3d9, 0xb3ecff][i % 2], x, -9, zz);
  }
  for (let i = 0; i < 9; i++) cloud(ctx, (i % 2 ? 1 : -1) * (25 + i * 3 % 15), 10 + (i * 7) % 8, i * 14 - 10, 2 + (i % 3));

  return {
    spawnY: 0, finishZ: 100, killY: -12,
    spawns: gridSpawns(0, 0, 3),
    checkpoints: [
      { z: -99, x: 0, y: 0.1, zz: 5 },
      { z: 30.2, x: 0, y: 0.1, zz: 27.5 },
      { z: 47, x: 0, y: 0.1, zz: 50 },
      { z: 78, x: 0, y: 2.35, zz: 80 },
      { z: 93.6, x: 0, y: 1.1, zz: 96 },
    ],
    zones: [{ z0: 29, z1: 47, mode: 'wait' }],
    botLane(r, z, lane) {
      if ((z > 13 && z < 27) && Math.abs(lane) < 1.4) return lane < 0 ? -2.6 : 2.6;
      return lane;
    },
    update(t, dt) {
      sw.forEach(s => { s.h.ang += s.h.angVel * dt; s.rot.rotation.y = -s.h.ang; });
      movers.forEach(m => {
        const x = m.base + Math.sin(t * m.w + m.ph) * m.amp;
        const ox = (m.b.min.x + m.b.max.x) / 2;
        w.moveBox(m.b, x, -0.5, m.zc);
        m.b.vx = (x - ox) / dt;
        syncBox(m.b);
      });
      pends.forEach(p => {
        const a = p.amp * Math.sin(t * p.wv + p.ph);
        const da = p.amp * p.wv * Math.cos(t * p.wv + p.ph);
        p.piv.rotation.z = a;
        p.h.x = p.L * Math.sin(a); p.h.y = 7.8 - p.L * Math.cos(a); p.h.z = p.zz;
        p.h.vx = p.L * Math.cos(a) * da;
      });
    },
  };
}

// ---------- MAPA 2: Rolo Selvagem ----------
function buildSelva(ctx) {
  const { w, g } = ctx;
  const GR = 0x7ee05a, GS = 0x4f9a35, SA = 0xffd98a, SS = 0xc99a45, WD = 0xb77a45, WS = 0x7a4a25;
  sea(ctx, -14, 0x3ec7c9);
  platform(ctx, -7, -1, -4, 7, 0, 12, SA, SS);
  platform(ctx, -6, -1, 12, 6, 0, 62.4, GR, GS);
  // paredes com portas (algumas quebram!)
  const doorsAnim = [];
  const walls = [];
  const fade = [];
  [18, 27].forEach((zw, wi) => {
    const mats = [];
    const fm = c => { const m = toon(c, { transparent: true }); mats.push(m); return m; };
    fade.push({ z: zw, mats });
    const open = new Set();
    while (open.size < 2 + (Math.random() < 0.5 ? 1 : 0)) open.add(Math.floor(Math.random() * 5));
    const list = [];
    for (let i = 0; i < 5; i++) {
      const xc = -4.8 + i * 2.4;
      const col = [0xff5a5a, 0xffb43a, 0x5ab4ff, 0xb45aff, 0x5aff9a][(i + wi * 2) % 5];
      const dm = mesh(ctx, new THREE.BoxGeometry(2.2, 3.2, 0.9), fm(col), xc, 1.6, zw + 0.45, { cast: true });
      const knob = mesh(ctx, new THREE.SphereGeometry(0.16, 8, 6), 0xffe066, 0.6, 0, -0.5, { parent: dm });
      void knob;
      const b = w.box({ x: xc - 1.1, y: 0, z: zw }, { x: xc + 1.1, y: 3.2, z: zw + 0.9 }, { wall: true });
      b.mesh = dm; b.idx = i;
      if (open.has(i)) {
        b.breakable = true;
        b.onBreak = (p) => {
          b.active = false;
          doorsAnim.push({ m: dm, vx: p.vel.x * 0.4, vz: 6, vy: 5, rx: 0, t: 0 });
          ctx.fx && ctx.fx('break', xc, 1.5, zw);
        };
      }
      list.push(b);
    }
    // postes e verga
    for (let i = 0; i <= 5; i++) {
      const xc = -6 + i * 2.4;
      mesh(ctx, new THREE.BoxGeometry(0.22, 3.4, 1.1), fm(WD), xc, 1.7, zw + 0.45, { cast: true });
      w.box({ x: xc - 0.15, y: 0, z: zw - 0.05 }, { x: xc + 0.15, y: 4.2, z: zw + 0.95 }, { wall: true });
    }
    mesh(ctx, new THREE.BoxGeometry(12.6, 1, 1.2), fm(WD), 0, 3.7, zw + 0.45, { cast: true });
    w.box({ x: -6.3, y: 3.2, z: zw - 0.05 }, { x: 6.3, y: 4.2, z: zw + 0.95 }, { wall: true });
    walls.push({ z: zw, doors: list });
  });
  // troncos rolando
  const logs = [];
  const logGeo = new THREE.CylinderGeometry(0.62, 0.62, 1, 14);
  let logTimer = 0.5;
  // portal de onde saem os troncos
  const pm = toon(WS, { transparent: true });
  fade.push({ z: 58.5, mats: [pm] });
  for (const sx of [-1, 1]) mesh(ctx, new THREE.BoxGeometry(0.8, 3.6, 1.4), pm, sx * 6.4, 1.8, 58.5, { cast: true });
  mesh(ctx, new THREE.BoxGeometry(13.6, 0.9, 1.4), pm, 0, 3.6, 58.5, { cast: true });
  const ringGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.02, 14);
  // discos giratórios
  const disc1 = w.cyl(0, 67, 5, 0, -1, { angVel: 0.75 });
  const disc2 = w.cyl(0, 76.2, 5, 0, -1, { angVel: -0.95 });
  const discMeshes = [disc1, disc2].map((d, i) => {
    const grp = new THREE.Group(); grp.position.set(d.x, 0, d.z); g.add(grp);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5, 4.6, 1, 32), toon(i ? 0x5ab4ff : 0xff8a3a)); base.position.y = -0.5; base.receiveShadow = true; grp.add(base);
    for (let k = 0; k < 8; k++) {
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(5.02, 5.02, 0.06, 32, 1, false, k * Math.PI / 4, Math.PI / 8), toon(0xffffff));
      sl.position.y = 0.005; sl.receiveShadow = true; grp.add(sl);
    }
    return grp;
  });
  // barra sobre o disco 2
  const sw2 = sweeper(ctx, 0, 76.2, 0.75, 4.6, 2.0, 0xff3b6b, 0);
  // esteira contra
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x2 = c.getContext('2d'); x2.fillStyle = '#3a3550'; x2.fillRect(0, 0, 64, 64);
  x2.fillStyle = '#ffd23a'; x2.beginPath(); x2.moveTo(32, 50); x2.lineTo(10, 26); x2.lineTo(22, 26); x2.lineTo(22, 10); x2.lineTo(42, 10); x2.lineTo(42, 26); x2.lineTo(54, 26); x2.closePath(); x2.fill();
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 6); tex.colorSpace = THREE.SRGBColorSpace;
  const belt = mesh(ctx, new THREE.BoxGeometry(10, 1, 15.6), toon(0xffffff, { map: tex }), 0, -0.5, 88.6);
  void belt;
  w.box({ x: -5, y: -1, z: 80.8 }, { x: 5, y: 0, z: 96.4 }, { surf: { x: 0, z: -3.2 } });
  for (const s of [-1, 1]) mesh(ctx, new THREE.BoxGeometry(0.6, 1.2, 15.6), 0x50406a, s * 5.3, 0.1, 88.6, { cast: true });
  for (const s of [-1, 1]) w.box({ x: s * 5.3 - 0.3, y: -1, z: 80.8 }, { x: s * 5.3 + 0.3, y: 0.7, z: 96.4 }, { wall: true });
  // empurradores
  const pushers = [];
  [[85, -1, 0], [89.5, 1, 1.1], [93.5, -1, 0.5]].forEach(([zz, side, ph]) => {
    const b = platform(ctx, -1.6, 0, zz - 0.8, 1.6, 1.4, zz + 0.8, 0xff5a5a, 0xc53a3a, { cast: true, col: { pusher: true } });
    pushers.push({ b, zz, side, ph });
  });
  platform(ctx, -7, -1, 96.3, 7, 0, 112, SA, SS);
  finishArch(ctx, 100, 0, 14, 0x3aa85a);
  // decoração: palmeiras
  const trunkG = new THREE.CylinderGeometry(0.35, 0.5, 7, 8);
  const leafG = new THREE.SphereGeometry(1.4, 8, 6);
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1, zz = i * 8;
    const x = s * (11 + (i * 13 % 6));
    mesh(ctx, new THREE.CylinderGeometry(2, 2.6, 4, 10), SA, x, -11, zz);
    const tr = mesh(ctx, trunkG, WD, x, -5.5, zz, { cast: true }); tr.rotation.z = s * 0.15;
    for (let k = 0; k < 5; k++) {
      const lf = mesh(ctx, leafG, 0x3aa85a, x + Math.cos(k * 1.26) * 1.4 - s * 0.5, -1.6, zz + Math.sin(k * 1.26) * 1.4, { cast: true });
      lf.scale.set(1.3, 0.35, 0.7); lf.rotation.y = -k * 1.26;
    }
  }
  for (let i = 0; i < 8; i++) cloud(ctx, (i % 2 ? 1 : -1) * (26 + i * 3 % 15), 11 + (i * 7) % 8, i * 15 - 10, 2 + (i % 3));

  return {
    spawnY: 0, finishZ: 100, killY: -12, fade,
    spawns: gridSpawns(0, 0, 3),
    checkpoints: [
      { z: -99, x: 0, y: 0.1, zz: 5 },
      { z: 29.5, x: 0, y: 0.1, zz: 31 },
      { z: 62.4, x: 0, y: 0.1, zz: 60.5 },
      { z: 81, x: 0, y: 0.1, zz: 82.5 },
      { z: 96.5, x: 0, y: 0.1, zz: 97.5 },
    ],
    zones: [{ z0: 62, z1: 81, mode: 'wait' }],
    logs,
    botLane(r, z, lane) {
      const ai = r.ai;
      if (!ai.doors) ai.doors = [Math.floor(Math.random() * 5), Math.floor(Math.random() * 5)];
      for (let wi = 0; wi < 2; wi++) {
        const wl = walls[wi];
        if (z < wl.z + 1) {
          // bots espertos preferem portas já abertas
          const broken = wl.doors.filter(d => !d.active);
          if (broken.length && Math.random() < ai.skill * 0.02) ai.doors[wi] = broken[Math.floor(Math.random() * broken.length)].idx;
          return -4.8 + ai.doors[wi] * 2.4;
        }
      }
      if (z > 62 && z < 81) return 0;
      if (z >= 81 && z < 96.5) return Math.max(-3.5, Math.min(3.5, lane));
      return lane;
    },
    onStuck(r, z) {
      for (let wi = 0; wi < 2; wi++) if (z < walls[wi].z + 1) { r.ai.doors[wi] = (r.ai.doors[wi] + 1 + Math.floor(Math.random() * 4)) % 5; return; }
    },
    update(t, dt) {
      // portas caindo
      for (const d of doorsAnim) {
        if (d.t > 2.5) continue;
        d.t += dt; d.vy -= 20 * dt;
        d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
        d.m.rotation.x += dt * 4;
        if (d.t > 2.5) d.m.visible = false;
      }
      // troncos
      logTimer -= dt;
      if (logTimer <= 0) {
        logTimer = 1.5 + Math.random() * 0.9;
        const kind = Math.random();
        let x0 = -6, x1 = 6;
        if (kind < 0.25) x1 = 0; else if (kind < 0.5) x0 = 0;
        const m = new THREE.Mesh(logGeo, toon(0x9a5a2a));
        m.scale.set(1, x1 - x0, 1); m.rotation.z = Math.PI / 2; m.castShadow = true;
        const rings = new THREE.Mesh(ringGeo, toon(0xe8b878));
        m.add(rings);
        const grp = new THREE.Group(); grp.add(m); g.add(grp); grp.scale.setScalar(0.05);
        const h = { type: 'log', active: true, x0, x1, y: 0.62, z: 58.4, r: 0.62, vz: -(5.5 + Math.random() * 2) };
        w.hazards.push(h);
        logs.push({ h, grp, m, roll: 0, x: (x0 + x1) / 2 });
      }
      for (let i = logs.length - 1; i >= 0; i--) {
        const L = logs[i];
        L.h.z += L.h.vz * dt;
        L.roll += L.h.vz / 0.62 * dt;
        L.grp.position.set(L.x, L.h.y, L.h.z);
        L.m.rotation.set(0, 0, Math.PI / 2); L.grp.rotation.x = L.roll;
        L.grp.scale.setScalar(Math.min(1, L.grp.scale.x + dt * 4));
        if (L.h.z < 30.5) {
          L.h.y -= dt * 4; L.h.active = L.h.z > 29.5;
          L.grp.scale.setScalar(Math.max(0, (L.h.z - 29) / 1.5));
          if (L.grp.scale.x < 0.05) {
            g.remove(L.grp); w.hazards.splice(w.hazards.indexOf(L.h), 1); logs.splice(i, 1);
          }
        }
      }
      // discos
      discMeshes[0].rotation.y -= disc1.angVel * dt;
      discMeshes[1].rotation.y -= disc2.angVel * dt;
      sw2.h.ang += sw2.h.angVel * dt; sw2.rot.rotation.y = -sw2.h.ang;
      tex.offset.y = (tex.offset.y + dt * 3.2 / 15.6 * 6) % 1;
      // empurradores
      pushers.forEach(p => {
        const cyc = ((t * 0.55 + p.ph) % 1);
        let k; // 0 = recolhido, 1 = estendido
        if (cyc < 0.12) k = cyc / 0.12; else if (cyc < 0.35) k = 1; else if (cyc < 0.8) k = 1 - (cyc - 0.35) / 0.45; else k = 0;
        const x = p.side * (6.9 - k * 4.4);
        const ox = (p.b.min.x + p.b.max.x) / 2;
        w.moveBox(p.b, x, 0.7, p.zz);
        p.b.vx = (x - ox) / dt; p.b.vz = 0;
        syncBox(p.b);
      });
    },
  };
}

// ---------- MAPA 3: Chão Que Cai ----------
function buildHex(ctx) {
  const { w, g } = ctx;
  const s = 1.0, N = 7;
  const layers = [
    { y: 0, color: 0xff7ab8 },
    { y: -6, color: 0x7ad8ff },
    { y: -12, color: 0xffd23a },
    { y: -18, color: 0x7dea6a },
  ];
  sea(ctx, -30, 0xff5a3c).material.emissive = new THREE.Color(0x802010);
  const tiles = [];
  const hexGeo = new THREE.CylinderGeometry(s * 0.97, s * 0.97, 0.6, 6);
  const coords = [];
  for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++) {
    if (Math.abs(q + r) > N) continue;
    coords.push([s * Math.sqrt(3) * (q + r / 2), s * 1.5 * r]);
  }
  const tmp = new THREE.Object3D();
  const col = new THREE.Color();
  layers.forEach((L, li) => {
    const im = new THREE.InstancedMesh(hexGeo, toon(0xffffff), coords.length);
    im.receiveShadow = true; im.castShadow = true;
    coords.forEach(([x, z], i) => {
      tmp.position.set(x, L.y - 0.3, z); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
      col.setHex(L.color).multiplyScalar(((Math.round(x * 7 + z * 3)) % 2) ? 1 : 0.88);
      im.setColorAt(i, col);
      const tile = { x, z, li, i, state: 'idle', timer: 0, y: L.y, vy: 0, base: col.getHex() };
      tile.c = w.cyl(x, z, s * 0.9, L.y, L.y - 0.6, {
        onStand: () => { if (tile.state === 'idle') { tile.state = 'warn'; tile.timer = 0.85; } },
      });
      tile.c.tile = tile;
      tiles.push(tile);
    });
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    g.add(im);
    L.im = im;
  });
  // vizinhos (para a IA)
  for (const a of tiles) a.nb = tiles.filter(b => b !== a && b.li === a.li && Math.abs(b.x - a.x) < 2 && Math.abs(b.z - a.z) < 2);
  // pilares decorativos
  const pg = new THREE.CylinderGeometry(1, 1.2, 50, 10);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    mesh(ctx, pg, [0x8a5cff, 0xff5a8c, 0x5ad1ff][i % 3], Math.cos(a) * 20, -14, Math.sin(a) * 20, { cast: false });
    const ball = mesh(ctx, new THREE.SphereGeometry(1.6, 12, 10), 0xffe066, Math.cos(a) * 20, 12, Math.sin(a) * 20);
    void ball;
  }
  for (let i = 0; i < 8; i++) cloud(ctx, Math.cos(i) * 40, 8 + (i % 3) * 4, Math.sin(i) * 40, 2.5);
  const spawns = [];
  for (let i = 0; i < 16; i++) { const a = i / 12 * Math.PI * 2 + (i >= 12 ? 0.26 : 0); const rr = i >= 12 ? 2.5 : 6.5; spawns.push({ x: Math.cos(a) * rr, y: 0.1, z: Math.sin(a) * rr, face: Math.atan2(-Math.cos(a), -Math.sin(a)) }); }
  const warnCol = new THREE.Color(0xff3b3b);
  let crumble = 0;
  return {
    killY: -27, tiles, layers, spawns,
    update(t, dt) {
      // morte súbita: depois de 40s o chão começa a desmoronar sozinho
      if (t > 40) {
        crumble -= dt;
        if (crumble <= 0) {
          crumble = Math.max(0.08, 0.5 - (t - 40) * 0.006);
          const idle = tiles.filter(x => x.state === 'idle');
          if (idle.length) { const x = idle[Math.floor(Math.random() * idle.length)]; x.state = 'warn'; x.timer = 0.85; }
        }
      }
      for (const tile of tiles) {
        if (tile.state === 'idle' || tile.state === 'gone') continue;
        const L = layers[tile.li];
        if (tile.state === 'warn') {
          tile.timer -= dt;
          const k = 1 - tile.timer / 0.85;
          col.setHex(tile.base).lerp(warnCol, k);
          L.im.setColorAt(tile.i, col); L.im.instanceColor.needsUpdate = true;
          tmp.position.set(tile.x + Math.sin(t * 60 + tile.i) * 0.05 * k, tile.y - 0.3, tile.z);
          tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix();
          L.im.setMatrixAt(tile.i, tmp.matrix); L.im.instanceMatrix.needsUpdate = true;
          if (tile.timer <= 0) { tile.state = 'fall'; tile.c.active = false; tile.vy = 0; }
        } else if (tile.state === 'fall') {
          tile.vy -= 25 * dt; tile.y += tile.vy * dt;
          const sc = Math.max(0.01, 1 + (tile.y - L.y) / 6);
          tmp.position.set(tile.x, tile.y - 0.3, tile.z); tmp.rotation.set(0, 0, 0); tmp.scale.set(sc, sc, sc); tmp.updateMatrix();
          L.im.setMatrixAt(tile.i, tmp.matrix); L.im.instanceMatrix.needsUpdate = true;
          if (tile.y < L.y - 5.5) {
            tile.state = 'gone';
            tmp.scale.set(0, 0, 0); tmp.updateMatrix(); L.im.setMatrixAt(tile.i, tmp.matrix);
          }
        }
      }
    },
  };
}

function gridSpawns(x, y, z) {
  const out = [];
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 6), colI = i % 6;
    out.push({ x: x - 5 + colI * 2 + (row % 2) * 0.6, y: y + 0.1, z: z + 4 - row * 2, face: 0 });
  }
  return out;
}

export const MAPS = [
  { id: 'doce', name: 'Corrida Doce', type: 'race', emoji: '🍭', desc: 'Barras giratórias, plataformas dançantes, martelos e camas elásticas!', sky: 0x8fd8ff, fog: 0xc9ecff, build: buildDoce },
  { id: 'selva', name: 'Rolo Selvagem', type: 'race', emoji: '🌴', desc: 'Adivinhe a porta certa, pule os troncos e encare a esteira!', sky: 0x9ff0d8, fog: 0xd2f7ea, build: buildSelva },
  { id: 'hex', name: 'Chão Que Cai', type: 'survival', emoji: '🟪', desc: 'O piso some quando você pisa. Seja o último de pé!', sky: 0xc9a8ff, fog: 0xe2d2ff, build: buildHex },
];

export { shade };
