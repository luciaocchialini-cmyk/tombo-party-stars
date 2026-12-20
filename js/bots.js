// IA dos bots
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function initBot(r, difficulty = 1) {
  const skill = clamp(0.45 + Math.random() * 0.5 * difficulty, 0.35, 0.97);
  r.ai = {
    skill,
    spd: 0.82 + skill * 0.18,
    lane: (Math.random() * 2 - 1) * 4,
    laneT: 2 + Math.random() * 3,
    decideT: 0,
    jumpDecision: null,
    lastZ: 0, stuckT: 0,
    pause: 0,
    target: null,
    reTarget: 0,
  };
}

export function botThink(r, game, dt) {
  const b = r.body, ai = r.ai;
  b.input.x = 0; b.input.z = 0;
  b.speedMul = ai.spd;
  if (r.out) return;
  if (b.mode !== 'run') return;
  if (game.map.type === 'race') race(r, game, dt);
  else survive(r, game, dt);
}

function race(r, game, dt) {
  const b = r.body, ai = r.ai, map = game.map, w = game.world;
  if (r.finished) {
    // passeia na área de chegada
    ai.laneT -= dt;
    if (ai.laneT < 0) { ai.laneT = 1 + Math.random() * 2; ai.wx = (Math.random() * 2 - 1) * 5; ai.wz = 102 + Math.random() * 6; }
    if (ai.wx !== undefined) {
      const dx = ai.wx - b.pos.x, dz = ai.wz - b.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.6) { b.input.x = dx / d * 0.5; b.input.z = dz / d * 0.5; }
    }
    return;
  }
  ai.pause -= dt;
  ai.laneT -= dt;
  if (ai.laneT < 0) { ai.laneT = 2 + Math.random() * 3; ai.lane = clamp(ai.lane + (Math.random() * 2 - 1) * 3, -4.5, 4.5); }
  let lane = map.botLane ? map.botLane(r, b.pos.z, ai.lane) : ai.lane;
  if (ai.laneOverride !== undefined) { ai.laneOverrideT -= dt; if (ai.laneOverrideT > 0) lane = ai.laneOverride; else ai.laneOverride = undefined; }

  let dx = clamp((lane - b.pos.x) * 0.7, -0.9, 0.9), dz = 1;
  const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  let go = 1;

  // buraco à frente?
  if (b.onGround) {
    const ax = b.pos.x + dx * 1.15, az = b.pos.z + dz * 1.15;
    const sup = w.supportAt(ax, az, b.pos.y, 0.05);
    const gap = !sup || sup.top < b.pos.y - 1.2;
    if (gap) {
      const zone = (map.zones || []).find(z => b.pos.z > z.z0 && b.pos.z < z.z1);
      if (zone && zone.mode === 'wait') {
        // procura uma posição lateral com chão à frente
        let best = null;
        for (let off = -3; off <= 3; off += 0.5) {
          const s2 = w.supportAt(b.pos.x + off, b.pos.z + 1.3, b.pos.y, 0.05);
          const here = w.supportAt(b.pos.x + off, b.pos.z, b.pos.y, 0);
          if (s2 && s2.top > b.pos.y - 0.6 && here && here.top > b.pos.y - 0.3) {
            if (best === null || Math.abs(off) < Math.abs(best)) best = off;
          }
        }
        if (best !== null && Math.abs(best) > 0.3) { dx = Math.sign(best) * 0.7; dz = 0.05; }
        else if (best === null) go = 0;
      } else if (Math.random() < 0.5 + ai.skill * 0.5) b.input.jump = true;
    }
  }

  // perigos
  for (const h of w.hazards) {
    if (!h.active) continue;
    if (h.type === 'bar') {
      if (Math.abs(h.y - b.pos.y) > 1.8) continue;
      const ca = Math.cos(h.ang), sa = Math.sin(h.ang);
      const px = b.pos.x - h.x, pz = b.pos.z - h.z;
      const t = clamp(px * ca + pz * sa, -h.len, h.len);
      const qx = h.x + ca * t, qz = h.z + sa * t;
      const ex = b.pos.x - qx, ez = b.pos.z - qz, d = Math.hypot(ex, ez);
      const tvx = -h.angVel * (qz - h.z), tvz = h.angVel * (qx - h.x);
      const approaching = tvx * ex + tvz * ez > 0;
      const speed = Math.max(0.5, Math.hypot(tvx, tvz));
      const tti = (d - 0.78) / speed; // tempo até a barra chegar
      if (approaching && b.onGround && tti < 0.34 + (1 - ai.skill) * 0.08 && tti > 0.02) {
        if (ai.decideT <= 0) { ai.jumpDecision = Math.random() < 0.35 + ai.skill * 0.65; ai.decideT = 0.45; }
        if (ai.jumpDecision) b.input.jump = true;
      }
    } else if (h.type === 'sphere') {
      const ddz = h.z - b.pos.z;
      if (ddz > 0.3 && ddz < 3 && h.y < 2.6) {
        const willCross = Math.abs(h.x - b.pos.x) < 2.6 || Math.sign(h.vx) === Math.sign(b.pos.x - h.x);
        if (willCross && ai.skill > 0.6 && Math.abs(h.x - b.pos.x) < 3.2) go = Math.min(go, 0.0);
      }
    } else if (h.type === 'log') {
      const ddz = h.z - b.pos.z;
      const closing = Math.abs(h.vz) + Math.max(0, b.vel.z);
      const tti = (ddz - 1.07) / closing;
      if (b.pos.x > h.x0 - 0.6 && b.pos.x < h.x1 + 0.6 && tti > 0.03 && tti < 0.3 + (1 - ai.skill) * 0.06 && b.onGround) {
        if (ai.decideT <= 0) { ai.jumpDecision = Math.random() < 0.4 + ai.skill * 0.6; ai.decideT = 0.4; }
        if (ai.jumpDecision) b.input.jump = true;
      }
    }
  }
  ai.decideT -= dt;

  // travado?
  if (b.pos.z > ai.lastZ + 0.5) { ai.lastZ = b.pos.z; ai.stuckT = 0; }
  else if (go > 0) {
    ai.stuckT += dt;
    if (ai.stuckT > 1.1) {
      ai.stuckT = 0; ai.lastZ = b.pos.z;
      if (map.onStuck) map.onStuck(r, b.pos.z);
      ai.laneOverride = clamp(b.pos.x + (Math.random() < 0.5 ? -2.5 : 2.5), -5, 5); ai.laneOverrideT = 1;
      if (Math.random() < 0.4) b.input.jump = true;
    }
  }
  // mergulho na chegada
  if (map.finishZ - b.pos.z < 3.5 && map.finishZ - b.pos.z > 1.5 && b.onGround && Math.random() < 0.03) b.input.dive = true;

  if (ai.pause > 0) go = 0;
  else if (Math.random() < 0.002 * (1 - ai.skill)) ai.pause = 0.4;
  b.input.x = dx * go; b.input.z = dz * go;
}

function survive(r, game, dt) {
  const b = r.body, ai = r.ai, map = game.map, w = game.world;
  b.speedMul = ai.spd * (0.5 + (1 - ai.skill) * 0.3);
  ai.reTarget -= dt;
  ai.pause -= dt;
  const t = ai.target;
  const bad = !t || t.state !== 'idle' || t.li !== curLayer(map, b.pos.y);
  if (bad || ai.reTarget <= 0 || (Math.hypot(t.x - b.pos.x, t.z - b.pos.z) < 0.7)) pickTile(r, game);
  const tg = ai.target;
  if (!tg) { b.input.x = Math.sin(game.t + r.id); b.input.z = Math.cos(game.t * 0.7 + r.id); return; }
  let dx = tg.x - b.pos.x, dz = tg.z - b.pos.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  if (b.onGround) {
    const sup = w.supportAt(b.pos.x + dx * 1.0, b.pos.z + dz * 1.0, b.pos.y, 0.0);
    if (!sup || sup.top < b.pos.y - 1) { if (Math.random() < 0.35 + ai.skill * 0.6) b.input.jump = true; else ai.reTarget = 0; }
  }
  let go = ai.pause > 0 ? 0 : 1;
  if (Math.random() < 0.003 * (1 - ai.skill)) ai.pause = 0.3;
  b.input.x = dx * go; b.input.z = dz * go;
}

function curLayer(map, y) {
  let best = 0, bd = 1e9;
  map.layers.forEach((L, i) => { const d = Math.abs(L.y - y); if (y > L.y - 3 && d < bd) { bd = d; best = i; } });
  return best;
}

function pickTile(r, game) {
  const b = r.body, ai = r.ai, map = game.map;
  const li = curLayer(map, b.pos.y);
  let best = null, bs = -1e9;
  const others = game.racers.filter(o => o !== r && !o.out);
  for (const tile of map.tiles) {
    if (tile.li !== li || tile.state !== 'idle') continue;
    const d = Math.hypot(tile.x - b.pos.x, tile.z - b.pos.z);
    if (d < 1.2 || d > 5) continue;
    let sc = -Math.abs(d - 3) + Math.random() * 2.5 * (1.2 - ai.skill);
    // vizinhos ainda inteiros = bom
    let n = 0;
    for (const t2 of tile.nb) if (t2.state === 'idle') n++;
    sc += n * 0.5 * ai.skill;
    for (const o of others) { const od = Math.hypot(o.body.pos.x - tile.x, o.body.pos.z - tile.z); if (od < 2) sc -= (2 - od) * ai.skill; }
    sc -= Math.hypot(tile.x, tile.z) * 0.08 * ai.skill;
    if (sc > bs) { bs = sc; best = tile; }
  }
  ai.target = best;
  ai.reTarget = 1.2 + Math.random();
}
