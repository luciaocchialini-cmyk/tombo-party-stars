// Física simples de plataforma: jogadores são cilindros verticais (raio R, altura H)
import { R, H } from './chars.js';

export const GRAV = -34;
export const RUN = 7.6;
export const JUMP = 12;
const STEP = 0.5;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class World {
  constructor() {
    this.solids = []; // box | cyl
    this.hazards = []; // bar | sphere | log
    this.t = 0;
  }
  box(min, max, opt = {}) {
    const b = Object.assign({ type: 'box', min: { ...min }, max: { ...max }, active: true, dx: 0, dy: 0, dz: 0 }, opt);
    this.solids.push(b);
    return b;
  }
  cyl(x, z, r, top, bottom, opt = {}) {
    const c = Object.assign({ type: 'cyl', x, z, r, top, bottom, active: true, angVel: 0, dx: 0, dy: 0, dz: 0 }, opt);
    this.solids.push(c);
    return c;
  }
  // move uma caixa para um novo centro, guardando o deslocamento (para carregar quem está em cima)
  moveBox(b, cx, cy, cz) {
    const ox = (b.min.x + b.max.x) / 2, oy = (b.min.y + b.max.y) / 2, oz = (b.min.z + b.max.z) / 2;
    const dx = cx - ox, dy = cy - oy, dz = cz - oz;
    b.min.x += dx; b.max.x += dx; b.min.y += dy; b.max.y += dy; b.min.z += dz; b.max.z += dz;
    b.dx = dx; b.dy = dy; b.dz = dz;
  }
  // altura do chão mais alto sob (x,z) que não esteja acima de yMax
  supportAt(x, z, yMax, rr = 0.2) {
    let best = null;
    for (const s of this.solids) {
      if (!s.active || s.noSupport) continue;
      let inside;
      if (s.type === 'box') inside = x > s.min.x - rr && x < s.max.x + rr && z > s.min.z - rr && z < s.max.z + rr;
      else { const dx = x - s.x, dz = z - s.z; inside = dx * dx + dz * dz < (s.r + rr) * (s.r + rr); }
      if (!inside) continue;
      const top = s.type === 'box' ? s.max.y : s.top;
      if (top <= yMax + 0.6 && (best === null || top > best.top)) best = { top, s };
    }
    return best;
  }
}

export function makeBody(x, y, z) {
  return {
    pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, face: 0,
    ground: null, onGround: false, wasGround: false,
    mode: 'run', stun: 0, diveT: 0, hitCd: 0, inv: 0,
    jumpBuf: 0, coyote: 0, landed: 0,
    input: { x: 0, z: 0, jump: false, dive: false },
    events: [],
  };
}

export function knock(p, vx, vy, vz, stun = 0.85) {
  if (p.inv > 0 || p.hitCd > 0) return false;
  p.vel.x = vx; p.vel.y = vy; p.vel.z = vz;
  p.mode = 'tumble'; p.stun = stun; p.hitCd = 0.35;
  p.onGround = false; p.ground = null;
  p.events.push('hit');
  return true;
}

export function stepBody(p, w, dt) {
  p.hitCd = Math.max(0, p.hitCd - dt);
  p.inv = Math.max(0, p.inv - dt);
  p.jumpBuf = Math.max(0, p.jumpBuf - dt);
  p.coyote = Math.max(0, p.coyote - dt);
  p.launch = Math.max(0, (p.launch || 0) - dt);
  if (p.input.jump) { p.jumpBuf = 0.14; p.input.jump = false; }
  const wantDive = p.input.dive; p.input.dive = false;

  // carrega o jogador com a plataforma em que está
  const g = p.ground;
  if (g && g.active) {
    p.pos.x += g.dx; p.pos.y += g.dy; p.pos.z += g.dz;
    if (g.angVel) {
      const a = g.angVel * dt, dx = p.pos.x - g.x, dz = p.pos.z - g.z;
      const c = Math.cos(a), s = Math.sin(a);
      p.pos.x = g.x + dx * c - dz * s;
      p.pos.z = g.z + dx * s + dz * c;
      p.face += a;
    }
    if (g.surf) { p.pos.x += g.surf.x * dt; p.pos.z += g.surf.z * dt; }
  }

  const ix = p.input.x, iz = p.input.z;
  const ilen = Math.hypot(ix, iz);
  if (p.mode === 'tumble') {
    p.stun -= dt;
    if (p.stun <= 0 && p.onGround) p.mode = 'run';
    if (p.onGround) { const f = Math.exp(-dt * 6); p.vel.x *= f; p.vel.z *= f; }
  } else if (p.mode === 'dive') {
    p.diveT += dt;
    if (p.onGround) {
      const f = Math.exp(-dt * 5); p.vel.x *= f; p.vel.z *= f;
      if (p.diveT > 0.55) { p.mode = 'run'; p.vel.y = 4; p.onGround = false; }
    }
  } else {
    const tx = ix * RUN * (p.speedMul || 1), tz = iz * RUN * (p.speedMul || 1);
    const acc = p.onGround ? 55 : (p.launch > 0 ? 3 : 22);
    const dvx = tx - p.vel.x, dvz = tz - p.vel.z, dl = Math.hypot(dvx, dvz);
    const mx = acc * dt;
    if (dl > mx) { p.vel.x += dvx / dl * mx; p.vel.z += dvz / dl * mx; } else { p.vel.x = tx; p.vel.z = tz; }
    if (ilen > 0.1) {
      const target = Math.atan2(ix, iz);
      let d = target - p.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.face += d * Math.min(1, dt * 14);
    }
    if (p.jumpBuf > 0 && (p.onGround || p.coyote > 0)) {
      p.vel.y = JUMP; p.onGround = false; p.ground = null; p.jumpBuf = 0; p.coyote = 0;
      p.events.push('jump');
    } else if (wantDive) {
      p.mode = 'dive'; p.diveT = 0;
      const fx = Math.sin(p.face), fz = Math.cos(p.face);
      p.vel.x = fx * 11.5; p.vel.z = fz * 11.5;
      p.vel.y = p.onGround ? 5.5 : Math.max(p.vel.y, 3);
      p.onGround = false; p.ground = null;
      p.events.push('dive');
    }
  }

  p.vel.y = Math.max(p.vel.y + GRAV * dt, -40);
  p.pos.x += p.vel.x * dt; p.pos.y += p.vel.y * dt; p.pos.z += p.vel.z * dt;

  p.wasGround = p.onGround;
  const prevGround = p.ground;
  p.onGround = false; p.ground = null;
  for (const s of w.solids) {
    if (!s.active) continue;
    if (s.type === 'box') collideBox(p, s);
    else collideCyl(p, s);
  }
  if (p.onGround) {
    if (!p.wasGround && p.vel.y <= 0) { p.landed = 1; p.events.push('land'); }
    const g2 = p.ground;
    if (g2.bounce) {
      p.vel.y = g2.bounce; p.onGround = false; p.ground = null;
      if (g2.boost) { p.vel.x += g2.boost.x; p.vel.z += g2.boost.z; }
      p.events.push('bounce'); p.launch = 1.1;
    } else if (g2.onStand) g2.onStand(p);
    p.coyote = 0.1;
  } else if (prevGround && p.wasGround) p.coyote = 0.1;
  p.coyote = p.onGround ? 0.1 : p.coyote;

  for (const h of w.hazards) {
    if (!h.active) continue;
    if (h.type === 'bar') hitBar(p, h);
    else if (h.type === 'sphere') hitSphere(p, h);
    else if (h.type === 'log') hitLog(p, h);
  }
}

function landOK(p, pen, d2, r) {
  if (pen < -0.06 || pen > STEP || p.vel.y > 0.5) return false;
  if (d2 < (r * 0.62) * (r * 0.62)) return true;
  return pen > 0.03 && pen < STEP && p.wasGround && p.mode === 'run' && d2 < r * r * 0.95;
}

function collideBox(p, b) {
  const r = R;
  const cx = clamp(p.pos.x, b.min.x, b.max.x), cz = clamp(p.pos.z, b.min.z, b.max.z);
  const dx = p.pos.x - cx, dz = p.pos.z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return;
  const feet = p.pos.y, head = p.pos.y + H;
  if (head <= b.min.y || feet >= b.max.y + 0.06) return;
  const pen = b.max.y - feet;
  if (!b.wall && landOK(p, pen, d2, r)) {
    if (!p.onGround || b.max.y >= p.pos.y) {
      p.pos.y = b.max.y; if (p.vel.y < 0) p.vel.y = 0;
      p.onGround = true; p.ground = b;
    }
    return;
  }
  if (feet >= b.max.y - 0.02) return;
  // teto
  if (p.vel.y > 0 && feet < b.min.y && head - b.min.y < 0.35 && d2 < 1e-6) { p.pos.y = b.min.y - H; p.vel.y = 0; return; }
  let nx, nz, push;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; push = r - d;
  } else {
    const l = p.pos.x - b.min.x, rr = b.max.x - p.pos.x, f = p.pos.z - b.min.z, bk = b.max.z - p.pos.z;
    const m = Math.min(l, rr, f, bk);
    if (m === l) { nx = -1; nz = 0; push = l + r; } else if (m === rr) { nx = 1; nz = 0; push = rr + r; }
    else if (m === f) { nx = 0; nz = -1; push = f + r; } else { nx = 0; nz = 1; push = bk + r; }
  }
  // portas quebráveis
  if (b.breakable && b.onBreak) {
    const into = -(p.vel.x * nx + p.vel.z * nz);
    if (into > 2.5 || p.mode === 'dive') { b.onBreak(p); return; }
  }
  p.pos.x += nx * push; p.pos.z += nz * push;
  const vn = p.vel.x * nx + p.vel.z * nz;
  if (vn < 0) { p.vel.x -= vn * nx; p.vel.z -= vn * nz; }
  if (b.pusher) {
    const bv = (b.vx || 0) * nx + (b.vz || 0) * nz;
    if (bv > 1.5) knock(p, nx * 13, 7, nz * 13 + 1, 0.9);
  }
  p.blocked = 0.15;
}

function collideCyl(p, c) {
  const r = R;
  const dx = p.pos.x - c.x, dz = p.pos.z - c.z, d2 = dx * dx + dz * dz;
  const rr = c.r + r;
  if (d2 >= rr * rr) return;
  const feet = p.pos.y, head = p.pos.y + H;
  if (head <= c.bottom || feet >= c.top + 0.06) return;
  const pen = c.top - feet;
  const d = Math.sqrt(d2);
  const outside = Math.max(0, d - c.r); // distância horizontal até a borda
  const od2 = outside * outside;
  if (landOK(p, pen, od2, r)) {
    if (!p.onGround || c.top >= p.pos.y) {
      p.pos.y = c.top; if (p.vel.y < 0) p.vel.y = 0;
      p.onGround = true; p.ground = c;
    }
    return;
  }
  if (feet >= c.top - 0.02) return;
  const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
  const push = rr - d;
  p.pos.x += nx * push; p.pos.z += nz * push;
  const vn = p.vel.x * nx + p.vel.z * nz;
  if (vn < 0) { p.vel.x -= vn * nx; p.vel.z -= vn * nz; }
  p.blocked = 0.15;
}

function hitBar(p, h) {
  const feet = p.pos.y, head = feet + H;
  if (head < h.y - h.r || feet > h.y + h.r) return;
  const ca = Math.cos(h.ang), sa = Math.sin(h.ang);
  const dx = p.pos.x - h.x, dz = p.pos.z - h.z;
  let t = dx * ca + dz * sa;
  t = clamp(t, h.oneSided ? 0 : -h.len, h.len);
  const qx = h.x + ca * t, qz = h.z + sa * t;
  const ex = p.pos.x - qx, ez = p.pos.z - qz, d = Math.hypot(ex, ez);
  if (d > R + h.r) return;
  const nx = d > 1e-6 ? ex / d : -sa, nz = d > 1e-6 ? ez / d : ca;
  p.pos.x = qx + nx * (R + h.r + 0.01); p.pos.z = qz + nz * (R + h.r + 0.01);
  // velocidade tangencial da barra
  const tvx = -h.angVel * (qz - h.z), tvz = h.angVel * (qx - h.x);
  const pw = h.power || 9;
  knock(p, nx * pw * 0.5 + tvx * 0.45, 7, nz * pw * 0.5 + tvz * 0.45);
}

function hitSphere(p, h) {
  const cy = clamp(h.y, p.pos.y + R, p.pos.y + H - R);
  const ex = p.pos.x - h.x, ey = cy - h.y, ez = p.pos.z - h.z;
  const d = Math.hypot(ex, ey, ez);
  if (d > R + h.r) return;
  const hd = Math.hypot(ex, ez) || 1;
  const nx = ex / hd, nz = ez / hd;
  const pw = h.power || 12;
  knock(p, nx * pw * 0.7 + (h.vx || 0) * 0.9, 8, nz * pw * 0.7 + (h.vz || 0) * 0.9, 1.0);
}

function hitLog(p, h) {
  if (p.pos.x < h.x0 - R || p.pos.x > h.x1 + R) return;
  const cy = clamp(h.y, p.pos.y + R, p.pos.y + H - R);
  const ey = cy - h.y, ez = p.pos.z - h.z;
  const d = Math.hypot(ey, ez);
  if (d > R + h.r) return;
  if (p.pos.y > h.y + h.r * 0.6 && p.vel.y <= 0) {
    // caiu em cima do tronco: pula de novo
    p.vel.y = 8; p.pos.y = h.y + h.r; return;
  }
  knock(p, (Math.random() - 0.5) * 3, 8, h.vz * 1.1 - 1, 0.8);
}

// empurrão entre jogadores
export function collidePlayers(list) {
  for (let i = 0; i < list.length; i++) {
    const a = list[i].body; if (list[i].out) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j].body; if (list[j].out) continue;
      if (Math.abs(a.pos.y - b.pos.y) > H) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz;
      const m = R * 2;
      if (d2 >= m * m || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = (m - d) / 2;
      a.pos.x -= nx * pen; a.pos.z -= nz * pen; b.pos.x += nx * pen; b.pos.z += nz * pen;
      // mergulho derruba
      if (a.mode === 'dive' && a.diveT < 0.4) knock(b, nx * 9, 6, nz * 9, 0.7);
      if (b.mode === 'dive' && b.diveT < 0.4) knock(a, -nx * 9, 6, -nz * 9, 0.7);
    }
  }
}
