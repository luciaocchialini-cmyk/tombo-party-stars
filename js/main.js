import * as THREE from './three.module.min.js';
import { CHARS, buildChar, animChar } from './chars.js';
import { MAPS } from './maps.js';
import { World, makeBody, stepBody, collidePlayers } from './physics.js';
import { initBot, botThink } from './bots.js';
import { inp, setupInput, readKeys } from './input.js';
import { sfx, unlockAudio, startMusic, stopMusic, audio } from './audio.js';
import { toon, disposeTree } from './toon.js';

export const VERSION = '1.0';
const $ = id => document.getElementById(id);
const AUTO = location.hash.includes('auto'); // teste: jogador controlado pela IA

// ---------- salvamento ----------
const SAVE_KEY = 'tombo-party-v1';
const S = Object.assign({ coins: 0, crowns: 0, wins: 0, played: 0, char: 0, sfx: true, music: true, best: 0 }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(S));
audio.sfx = S.sfx; audio.music = S.music;

// ---------- renderização ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7ab8, 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
sun.shadow.bias = -0.0015;
scene.add(sun, sun.target);
let roundGroup = new THREE.Group();
scene.add(roundGroup);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 75 : 60;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- partículas ----------
const parts = [];
const pGeo = new THREE.SphereGeometry(0.12, 6, 4);
const pGeoS = new THREE.OctahedronGeometry(0.16);
function fx(type, x, y, z) {
  const n = { hit: 8, land: 5, break: 12, confetti: 40, splash: 14, qualify: 24 }[type] || 6;
  for (let i = 0; i < n; i++) {
    if (parts.length > 220) break;
    let color = 0xffffff, g = pGeo, sp = 4, up = 4, life = 0.6;
    if (type === 'hit') { color = [0xffe066, 0xffffff, 0xff8a3a][i % 3]; g = pGeoS; sp = 6; up = 5; }
    if (type === 'land') { color = 0xffffff; sp = 2.5; up = 1.5; life = 0.35; }
    if (type === 'break') { color = [0xb77a45, 0xffd23a, 0xff5a5a][i % 3]; g = pGeoS; sp = 6; up = 6; life = 1; }
    if (type === 'confetti' || type === 'qualify') { color = [0xff3b6b, 0xffd23a, 0x3bd1ff, 0x7dff4a, 0xb45aff][i % 5]; g = pGeoS; sp = 7; up = 9; life = 1.6; }
    if (type === 'splash') { color = 0xd8f4ff; sp = 4; up = 7; life = 0.8; }
    const m = new THREE.Mesh(g, toon(color));
    m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2, s = sp * (0.4 + Math.random() * 0.6);
    m.userData = { vx: Math.cos(a) * s, vy: up * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * s, life, max: life };
    scene.add(m); parts.push(m);
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const m = parts[i], u = m.userData;
    u.life -= dt; u.vy -= 18 * dt;
    m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt;
    m.rotation.x += dt * 8; m.rotation.y += dt * 6;
    m.scale.setScalar(Math.max(0.01, u.life / u.max));
    if (u.life <= 0) { scene.remove(m); parts.splice(i, 1); }
  }
}

// ---------- etiquetas de nome ----------
function nameTag(text, me) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = `bold ${me ? 40 : 34}px Lilita One, Arial Black, sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = '#1a1024'; x.strokeText(text, 128, 34);
  x.fillStyle = me ? '#ffd21f' : '#ffffff'; x.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(me ? 2.2 : 1.7, me ? 0.55 : 0.42, 1);
  s.position.y = 2.2;
  return s;
}

const BOT_NAMES = ['Zeca', 'Bia', 'Tuca', 'Lulu', 'Dudu', 'Nina', 'Kiko', 'Mel', 'Fifi', 'Rafa', 'Juju', 'Teco', 'Bibi', 'Gugu', 'Lola', 'Pepe', 'Cacau', 'Tati', 'Nico', 'Duda', 'Bento', 'Malu', 'Caco', 'Lili'];

// ---------- estado do jogo ----------
let state = 'menu';
let game = null; // rodada atual
let tour = null; // torneio
let camYaw = 0, camPitch = 0.42, camDist = 8.5;
const camTarget = new THREE.Vector3();
let introT = 0, countT = 0, endT = 0;
let menuStage = null;

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function makeParticipants(n) {
  const names = shuffle(BOT_NAMES.slice());
  const list = [{ id: 0, name: 'VOCÊ', char: S.char, isPlayer: true }];
  for (let i = 1; i < n; i++) list.push({ id: i, name: names[i - 1], char: Math.floor(Math.random() * CHARS.length), isPlayer: false, diff: 0.8 + Math.random() * 0.5 });
  return list;
}

function clearRound() {
  scene.remove(roundGroup);
  disposeTree(roundGroup);
  roundGroup = new THREE.Group();
  scene.add(roundGroup);
  for (const p of parts) scene.remove(p);
  parts.length = 0;
}

function startRound(mapIdx, participants, target, label) {
  clearRound();
  menuStage = null;
  const def = MAPS[mapIdx];
  const world = new World();
  const ctx = { g: roundGroup, w: world, fx: (t, x, y, z) => { fx(t, x, y, z); sfx('break'); } };
  const map = Object.assign(def.build(ctx), { type: def.type });
  scene.background = new THREE.Color(def.sky);
  scene.fog = new THREE.Fog(def.fog, 45, 150);
  const spawns = shuffle(map.spawns.slice(0, participants.length));
  const racers = participants.map((p, i) => {
    const sp = spawns[i];
    const body = makeBody(sp.x, sp.y, sp.z);
    body.face = sp.face || 0;
    const ch = buildChar(CHARS[p.char]);
    ch.root.add(nameTag(p.name, p.isPlayer));
    roundGroup.add(ch.root);
    const r = { ...p, body, ch, out: false, finished: false, cp: 0, fallT: 0, place: 0, wasGround: true };
    if (!p.isPlayer || AUTO) initBot(r, p.diff || 1);
    return r;
  });
  game = { def, map, world, racers, t: 0, target, label, qualified: [], elim: [], time: 0, me: racers.find(r => r.isPlayer), meDone: false, specIdx: 0 };
  camYaw = 0;
  state = 'intro'; introT = 0;
  $('menu').classList.add('hide'); $('mapSel').classList.add('hide'); $('results').classList.add('hide');
  $('hud').classList.remove('hide');
  $('intro').classList.remove('hide');
  $('introName').textContent = def.emoji + ' ' + def.name;
  $('introDesc').textContent = def.desc;
  $('introGoal').textContent = def.type === 'race' ? `Chegue entre os ${target} primeiros!` : (target === 1 ? 'Seja o último de pé!' : `Sobreviva! Restam só ${target}.`);
  $('roundLabel').textContent = label;
  updateHud();
  $('ctrls').classList.add('hide');
  startMusic();
}

function respawn(r) {
  const cps = game.map.checkpoints;
  const cp = cps[r.cp];
  const b = r.body;
  b.pos.x = cp.x + (Math.random() - 0.5) * 4; b.pos.y = cp.y + 0.5; b.pos.z = cp.zz + (Math.random() - 0.5);
  b.vel.x = b.vel.y = b.vel.z = 0; b.mode = 'run'; b.inv = 1.4; b.face = 0;
  if (r.ai) { r.ai.lastZ = b.pos.z; r.ai.stuckT = 0; }
}

function setPlayerInput() {
  const me = game.me, b = me.body;
  const k = readKeys();
  let x = inp.x, y = inp.y;
  if (k.any) { x = k.x; y = k.y; const l = Math.hypot(x, y); x /= l; y /= l; }
  camYaw -= inp.camDX * 0.008 + k.cam * 0.04;
  camPitch = Math.max(0.12, Math.min(1.1, camPitch + inp.camDY * 0.004));
  inp.camDX = 0; inp.camDY = 0;
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  b.input.x = fx * y - fz * x;
  b.input.z = fz * y + fx * x;
  if (inp.jump) { b.input.jump = true; inp.jump = false; }
  if (inp.dive) { b.input.dive = true; inp.dive = false; }
}

function step(dt) {
  const g = game;
  g.time += dt;
  if (state === 'play') {
    if (!g.me.out) setPlayerInput();
    for (const r of g.racers) if (!r.isPlayer || AUTO) botThink(r, g, dt);
  } else {
    for (const r of g.racers) { r.body.input.x = 0; r.body.input.z = 0; r.body.input.jump = false; r.body.input.dive = false; }
    inp.jump = inp.dive = false;
  }
  const n = Math.min(4, Math.ceil(dt / (1 / 110)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    g.t += h;
    g.map.update(g.t, h);
    if (state === 'play' || state === 'end') {
      for (const r of g.racers) if (!r.out && r.fallT <= 0) stepBody(r.body, g.world, h);
      collidePlayers(g.racers);
    }
  }
  for (const r of g.racers) {
    const b = r.body;
    // eventos de som/efeito
    for (const e of b.events) {
      const near = r.isPlayer || camTarget.distanceTo(new THREE.Vector3(b.pos.x, b.pos.y, b.pos.z)) < 12;
      if (e === 'jump' && r.isPlayer) sfx('jump');
      if (e === 'land') { r.ch.squash = 1; if (near) fx('land', b.pos.x, b.pos.y + 0.1, b.pos.z); }
      if (e === 'hit') { fx('hit', b.pos.x, b.pos.y + 1.2, b.pos.z); if (near) sfx('hit'); }
      if (e === 'dive' && r.isPlayer) sfx('dive');
      if (e === 'bounce' && near) sfx('bounce');
    }
    b.events.length = 0;
    if (r.out) continue;
    if (r.fallT > 0) {
      r.fallT -= dt;
      if (r.fallT <= 0) respawn(r);
      continue;
    }
    if (state !== 'play' && state !== 'end') continue;
    if (g.map.type === 'race') {
      const cps = g.map.checkpoints;
      if (b.onGround && r.cp + 1 < cps.length && b.pos.z > cps[r.cp + 1].z) r.cp++;
      if (!r.finished && b.pos.z > g.map.finishZ && b.pos.y > -0.5 && state === 'play') {
        r.finished = true; g.qualified.push(r); r.place = g.qualified.length;
        fx('qualify', b.pos.x, b.pos.y + 1, b.pos.z);
        if (r.isPlayer) { sfx('qualify'); banner('CLASSIFICADO!', 'good'); g.meDone = true; }
        if (g.qualified.length >= g.target) endRound();
      }
      if (b.pos.y < g.map.killY) {
        r.fallT = 0.9;
        if (r.isPlayer) sfx('fall');
        fx('splash', b.pos.x, g.map.killY + 1, b.pos.z);
      }
    } else {
      if (b.pos.y < g.map.killY && state === 'play') {
        r.out = true; r.ch.root.visible = false; g.elim.push(r);
        fx('splash', b.pos.x, b.pos.y + 2, b.pos.z);
        if (r.isPlayer) { sfx('elim'); banner('ELIMINADO!', 'bad'); g.meDone = true; }
        else sfx('fall');
        const alive = g.racers.filter(x => !x.out);
        if (alive.length <= g.target) { alive.forEach(a => { g.qualified.push(a); }); endRound(); }
      }
    }
  }
  // tempo limite nas corridas
  if (state === 'play' && g.map.type === 'race') {
    g.left = Math.max(0, 150 - g.time);
    if (g.left <= 0) endRound();
  }
}

function endRound() {
  if (state === 'end') return;
  state = 'end'; endT = 0;
  const g = game;
  if (g.map.type === 'survival') {
    // completa com quem sobrou
    g.racers.filter(r => !r.out && !g.qualified.includes(r)).forEach(r => g.qualified.push(r));
  }
  const meQ = g.qualified.includes(g.me);
  if (!g.meDone) {
    if (meQ) { banner(g.target === 1 ? 'VOCÊ VENCEU!' : 'CLASSIFICADO!', 'good'); sfx('qualify'); }
    else { banner('ELIMINADO!', 'bad'); sfx('elim'); }
  } else setTimeout(() => banner('FIM DA RODADA!', ''), 300);
  if (g.target === 1 && meQ) { sfx('win'); for (let i = 0; i < 4; i++) setTimeout(() => { const b = g.me.body; fx('confetti', b.pos.x, b.pos.y + 3, b.pos.z); }, i * 300); }
}

function banner(text, cls) {
  const el = $('banner');
  el.textContent = text; el.className = 'banner show ' + (cls || '');
  clearTimeout(banner.t);
  banner.t = setTimeout(() => el.classList.remove('show'), 2000);
}

// ---------- resultados / torneio ----------
function showResults() {
  state = 'results';
  const g = game;
  const meQ = g.qualified.includes(g.me);
  $('hud').classList.add('hide');
  const R = $('results'); R.classList.remove('hide');
  const final = g.target === 1;
  let coins = 0;
  let title, sub;
  if (final && meQ) { title = '👑 VOCÊ VENCEU! 👑'; sub = 'Você é o campeão da festa!'; coins = 60; S.crowns++; S.wins++; }
  else if (meQ) { title = '🎉 Classificado!'; sub = tour ? 'Prepare-se para a próxima rodada!' : 'Mandou bem!'; coins = 15; }
  else { title = '💥 Eliminado!'; sub = tour ? `Você caiu na rodada ${tour.round + 1}. Tente de novo!` : 'Não foi dessa vez!'; coins = 5; }
  S.coins += coins; save();
  $('resTitle').textContent = title;
  $('resSub').textContent = sub;
  $('resCoins').textContent = '+' + coins + ' 🪙';
  const list = $('resList'); list.innerHTML = '';
  const order = g.map.type === 'race' ? g.qualified : [...g.qualified, ...g.elim.slice().reverse()];
  const shown = g.map.type === 'race' ? [...g.qualified, ...g.racers.filter(r => !g.qualified.includes(r))] : order;
  shown.forEach((r, i) => {
    const q = g.qualified.includes(r);
    const li = document.createElement('div');
    li.className = 'row' + (r.isPlayer ? ' me' : '') + (q ? '' : ' out');
    const c = CHARS[r.char];
    li.innerHTML = `<span class="pos">${q ? (i + 1) + 'º' : '✖'}</span><span class="dot" style="background:#${c.color.toString(16).padStart(6, '0')}"></span><span class="nm">${r.name}</span><span class="cn">${c.name}</span>`;
    list.appendChild(li);
  });
  const next = $('resNext');
  if (tour && meQ && !final) {
    next.textContent = 'PRÓXIMA RODADA ▶'; next.classList.remove('hide');
    next.onclick = () => { sfx('click'); tour.round++; tour.players = g.qualified.map(r => ({ id: r.id, name: r.name, char: r.char, isPlayer: r.isPlayer, diff: r.diff })); runTourRound(); };
  } else if (!tour) {
    next.textContent = 'JOGAR DE NOVO ↻'; next.classList.remove('hide');
    next.onclick = () => { sfx('click'); startFree(MAPS.indexOf(g.def)); };
  } else next.classList.add('hide');
  if (!tour || !meQ || final) S.played++;
  save();
  refreshMenu();
}

function startTour() {
  const races = shuffle([0, 1]);
  tour = { round: 0, maps: [races[0], races[1], 2], targets: [9, 6, 1], players: makeParticipants(12) };
  runTourRound();
}
function runTourRound() {
  const i = tour.round;
  const labels = ['Rodada 1 de 3', 'Rodada 2 de 3', 'FINAL'];
  startRound(tour.maps[i], tour.players, tour.targets[i], labels[i]);
}
function startFree(mi) {
  tour = null;
  const def = MAPS[mi];
  startRound(mi, makeParticipants(12), def.type === 'race' ? 8 : 1, 'Jogo livre');
}

// ---------- HUD ----------
function updateHud() {
  const g = game; if (!g) return;
  let txt;
  if (g.map.type === 'race') txt = `🏁 ${g.qualified.length}/${g.target}`;
  else txt = `🧍 ${g.racers.filter(r => !r.out).length} vivos`;
  $('count').textContent = txt;
  if (g.map.type === 'race' && state === 'play') {
    const s = Math.ceil(g.left ?? 150);
    $('timer').textContent = `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  } else if (g.map.type !== 'race') {
    const s = Math.floor(g.time); $('timer').textContent = `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  if (g.map.type === 'race' && !g.me.finished) {
    const ahead = g.racers.filter(r => r.finished || r.body.pos.z > g.me.body.pos.z).length;
    $('place').textContent = `${ahead + 1}º`;
  } else if (g.me.finished) $('place').textContent = `${g.me.place}º ✔`;
  else $('place').textContent = g.me.out ? '👀' : '';
}

// ---------- câmera ----------
function followTarget() {
  const g = game;
  let r = g.me;
  if (g.me.out) {
    const alive = g.racers.filter(x => !x.out);
    if (alive.length) {
      if (g.map.type === 'race') r = alive.filter(a => !a.finished).sort((a, b) => b.body.pos.z - a.body.pos.z)[0] || alive[0];
      else r = alive[g.specIdx % alive.length];
    }
  }
  return r;
}

function updateCamera(dt) {
  const g = game;
  if (state === 'intro') {
    const k = Math.min(1, introT / 3.6), e = k * k * (3 - 2 * k);
    if (g.map.type === 'race') {
      const z = g.map.finishZ + 5 - e * (g.map.finishZ + 5 - 2);
      camera.position.set(9 - e * 9, 12 - e * 7, z - 10);
      camera.lookAt(0, 0, z + 4);
      if (k >= 1) { camera.position.set(0, 4.6, g.me.body.pos.z - 7.5); camera.lookAt(0, 1, g.me.body.pos.z + 3); }
    } else {
      const a = introT * 0.5 + 0.5;
      camera.position.set(Math.sin(a) * 20, 14 - e * 4, -Math.cos(a) * 20);
      camera.lookAt(0, -3, 0);
    }
    camTarget.set(g.me.body.pos.x, g.me.body.pos.y + 1.2, g.me.body.pos.z);
    sun.position.set(camTarget.x + 8, camTarget.y + 20, camTarget.z - 6);
    sun.target.position.copy(camTarget);
    return;
  }
  const r = followTarget();
  const b = r.body;
  if (b.onGround) r.groundY = b.pos.y;
  const floorY = g.map.type === 'race' ? (r.groundY ?? 0) - 2.5 : (g.map.killY || -10) + 2;
  const tgt = new THREE.Vector3(b.pos.x, Math.max(b.pos.y, floorY) + 1.2, b.pos.z);
  if (r.fallT > 0) tgt.copy(camTarget);
  camTarget.lerp(tgt, 1 - Math.exp(-dt * 10));
  camDist = innerWidth < innerHeight ? 10.5 : 8.5;
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  const want = new THREE.Vector3(camTarget.x - Math.sin(camYaw) * cp * camDist, camTarget.y + sp * camDist, camTarget.z - Math.cos(camYaw) * cp * camDist);
  camera.position.lerp(want, 1 - Math.exp(-dt * 12));
  camera.lookAt(camTarget.x, camTarget.y + 0.4, camTarget.z);
  sun.position.set(camTarget.x + 8, camTarget.y + 20, camTarget.z - 6);
  sun.target.position.copy(camTarget);
  // paredes ficam transparentes quando atrapalham a visão
  if (g.map.fade) for (const f of g.map.fade) {
    const o = camera.position.z < f.z + 1 && camTarget.z < f.z + 1.5 && camTarget.z > f.z - 9 ? 0.3 : 1;
    for (const m of f.mats) { m.opacity += (o - m.opacity) * Math.min(1, dt * 8); m.depthWrite = m.opacity > 0.9; }
  }
}

function animateRacers(dt) {
  for (const r of game.racers) {
    const b = r.body;
    r.ch.root.position.set(b.pos.x, b.pos.y, b.pos.z);
    r.ch.root.rotation.y = b.face;
    r.ch.root.visible = !r.out && !(r.fallT > 0 && r.fallT < 0.5) && !(b.inv > 0 && Math.floor(b.inv * 12) % 2 === 0);
    animChar(r.ch, { mode: b.mode, ground: b.onGround, speed: Math.hypot(b.vel.x, b.vel.z), lying: b.onGround }, dt);
  }
}

// ---------- menu 3D ----------
function buildMenuStage() {
  clearRound();
  scene.background = new THREE.Color(0x8fd8ff);
  scene.fog = new THREE.Fog(0xc9ecff, 30, 90);
  const g = roundGroup;
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.8, 32), toon(0xffd21f));
  pod.position.set(0, -0.4, 0); pod.receiveShadow = true; g.add(pod);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.12, 32), toon(0xff5a8c)); ring.position.y = 0.0; g.add(ring);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 1, 40), toon(0x8ee07a)); floor.position.y = -1.3; floor.receiveShadow = true; g.add(floor);
  const chars = CHARS.map((d, i) => {
    const c = buildChar(d);
    g.add(c.root);
    return c;
  });
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.SphereGeometry(1.2 + (i % 3) * 0.4, 10, 8), toon([0xff8fc8, 0x7fd8ff, 0xffe066, 0xb98cff][i % 4]));
    t.position.set(Math.cos(a) * 16, -0.6, Math.sin(a) * 16 + 4); g.add(t);
  }
  menuStage = { chars, t: 0 };
}
function updateMenu(dt) {
  if (!menuStage) return;
  menuStage.t += dt;
  const t = menuStage.t;
  const portrait = innerWidth < innerHeight;
  menuStage.chars.forEach((c, i) => {
    const sel = i === S.char;
    const slot = ((i - S.char) + CHARS.length) % CHARS.length;
    const side = slot === 0 ? 0 : slot <= 2 ? slot : slot - 5; // -2..2
    const tx = side * (portrait ? 1.6 : 2.3), tz = sel ? 0 : -2.6 - Math.abs(side) * 0.4;
    c.root.position.x += (tx - c.root.position.x) * Math.min(1, dt * 8);
    c.root.position.z += (tz - c.root.position.z) * Math.min(1, dt * 8);
    const ground = sel ? 0.06 : -0.8;
    const hop = sel ? Math.abs(Math.sin(t * 3)) * 0.4 : 0;
    c.root.position.y = ground + hop;
    const sc = sel ? 1.35 : 0.9;
    c.root.scale.setScalar(c.root.scale.x + (sc - c.root.scale.x) * Math.min(1, dt * 8));
    c.root.rotation.y = sel ? Math.sin(t * 0.8) * 0.6 : -side * 0.25;
    animChar(c, { mode: 'run', ground: !sel || hop < 0.02, speed: 0 }, dt);
  });
  camera.position.set(0, 2.6, portrait ? 9.5 : 7.2);
  camera.lookAt(0, portrait ? 0.3 : 0.5, 0);
  sun.position.set(6, 14, 8); sun.target.position.set(0, 0, 0);
}

function refreshMenu() {
  const d = CHARS[S.char];
  $('charName').textContent = d.name;
  $('charDesc').textContent = d.desc;
  $('coins').textContent = S.coins;
  $('crowns').textContent = S.crowns;
  $('btnSfx').textContent = S.sfx ? '🔊' : '🔇';
  $('btnMusic').textContent = S.music ? '🎵' : '🎵̸';
  $('btnMusic').classList.toggle('off', !S.music);
}

function toMenu() {
  state = 'menu';
  game = null; tour = null;
  ['hud', 'results', 'pause', 'intro', 'mapSel'].forEach(id => $(id).classList.add('hide'));
  $('menu').classList.remove('hide');
  buildMenuStage();
  refreshMenu();
}

// ---------- botões da interface ----------
function bindUI() {
  const tap = (id, fn) => $(id).addEventListener('click', e => { unlockAudio(); sfx('click'); fn(e); });
  tap('btnPlay', () => startTour());
  tap('btnMaps', () => { $('mapSel').classList.remove('hide'); });
  tap('mapBack', () => $('mapSel').classList.add('hide'));
  tap('prevChar', () => { S.char = (S.char + CHARS.length - 1) % CHARS.length; save(); refreshMenu(); });
  tap('nextChar', () => { S.char = (S.char + 1) % CHARS.length; save(); refreshMenu(); });
  tap('btnSfx', () => { S.sfx = !S.sfx; audio.sfx = S.sfx; save(); refreshMenu(); });
  tap('btnMusic', () => { S.music = !S.music; audio.music = S.music; if (S.music) startMusic(); else stopMusic(); save(); refreshMenu(); });
  tap('pauseBtn', () => { if (state === 'play' || state === 'count' || state === 'intro') { $('pause').classList.remove('hide'); paused = true; } });
  tap('resume', () => { $('pause').classList.add('hide'); paused = false; });
  tap('quit', () => { paused = false; toMenu(); });
  tap('resMenu', () => toMenu());
  tap('specBtn', () => { if (game) game.specIdx++; });
  $('intro').addEventListener('click', () => { if (state === 'intro') introT = 99; });
  const cards = $('mapCards');
  MAPS.forEach((m, i) => {
    const c = document.createElement('button');
    c.className = 'mapCard ' + m.id;
    c.innerHTML = `<div class="me">${m.emoji}</div><div class="mn">${m.name}</div><div class="mt">${m.type === 'race' ? 'CORRIDA' : 'SOBREVIVÊNCIA'}</div><div class="md">${m.desc}</div>`;
    c.addEventListener('click', () => { unlockAudio(); sfx('click'); startFree(i); });
    cards.appendChild(c);
  });
  // gesto de troca de personagem no menu
  let sx = null;
  $('menu').addEventListener('pointerdown', e => { if (e.target === $('menu') || e.target.id === 'menuMid') sx = e.clientX; });
  $('menu').addEventListener('pointerup', e => {
    if (sx === null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40) { S.char = (S.char + (dx < 0 ? 1 : CHARS.length - 1)) % CHARS.length; save(); refreshMenu(); sfx('click'); }
  });
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (state === 'play' || state === 'count')) { $('pause').classList.remove('hide'); paused = true; } });
}

// ---------- loop principal ----------
let paused = false, last = performance.now(), hudT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (paused) { renderer.render(scene, camera); return; }
  if (state === 'menu') updateMenu(dt);
  else if (game) {
    if (state === 'intro') {
      introT += dt;
      if (introT > 3.8) { state = 'count'; countT = 3.999; $('intro').classList.add('hide'); $('ctrls').classList.remove('hide'); camYaw = 0; sfx('beep'); banner('3', 'num'); }
    } else if (state === 'count') {
      const prev = Math.ceil(countT);
      countT -= dt;
      const c = Math.ceil(countT);
      if (c !== prev && c > 0) { sfx('beep'); banner(String(c), 'num'); }
      if (countT <= 0) { state = 'play'; sfx('go'); banner('VAI!', 'go'); }
    } else if (state === 'end') {
      endT += dt;
      if (endT > 3.2) showResults();
    }
    if (state !== 'results') {
      step(dt);
      animateRacers(dt);
      updateCamera(dt);
      hudT -= dt;
      if (hudT <= 0) { hudT = 0.2; updateHud(); }
      $('specBtn').classList.toggle('hide', !(game.me.out && game.map.type !== 'race'));
    }
  }
  updateParts(dt);
  renderer.render(scene, camera);
}

setupInput(canvas);
bindUI();
toMenu();
requestAnimationFrame(loop);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);
window.__game = { get state() { return state; }, get game() { return game; }, startFree, startTour, S };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
