// efeitos sonoros e música sintetizados (sem arquivos)
let ctx = null, master = null, musicGain = null, musicTimer = null;
export const audio = { sfx: true, music: true };

function ac() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlockAudio() { ac(); }

function tone(f0, f1, dur, type = 'square', vol = 0.25, when = 0, dest) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.3, freq = 800, when = 0) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + when;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master); s.start(t);
}

export function sfx(name) {
  if (!audio.sfx) return;
  switch (name) {
    case 'jump': tone(320, 640, 0.14, 'square', 0.12); break;
    case 'land': noise(0.08, 0.12, 500); break;
    case 'dive': tone(500, 200, 0.2, 'sawtooth', 0.1); noise(0.15, 0.1, 1500); break;
    case 'hit': noise(0.22, 0.35, 900); tone(220, 80, 0.25, 'triangle', 0.3); break;
    case 'bounce': tone(200, 900, 0.3, 'sine', 0.3); break;
    case 'break': noise(0.4, 0.4, 1200); tone(150, 60, 0.3, 'square', 0.15); break;
    case 'fall': tone(700, 120, 0.6, 'sine', 0.2); break;
    case 'beep': tone(660, 660, 0.15, 'square', 0.15); break;
    case 'go': tone(990, 990, 0.35, 'square', 0.18); tone(1320, 1320, 0.35, 'square', 0.1, 0.05); break;
    case 'qualify': [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.18, 'square', 0.13, i * 0.09)); break;
    case 'elim': [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.22, 'triangle', 0.22, i * 0.16)); break;
    case 'win': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.22, 'square', 0.12, i * 0.12)); break;
    case 'click': tone(800, 1200, 0.06, 'square', 0.08); break;
    case 'coin': tone(988, 988, 0.08, 'square', 0.1); tone(1318, 1318, 0.2, 'square', 0.1, 0.08); break;
  }
}

// música animada simples em loop
const MEL = [0, 4, 7, 9, 7, 4, 2, 4, 0, 4, 7, 12, 9, 7, 4, 2, 5, 9, 12, 9, 7, 4, 2, 4, 0, 2, 4, 7, 4, 2, 0, -1];
const BASS = [0, 0, 7, 7, 5, 5, 7, 7];
export function startMusic() {
  if (musicTimer || !audio.music) return;
  const c = ac(); if (!c) return;
  let step = 0, next = c.currentTime + 0.1;
  const spb = 0.16;
  musicTimer = setInterval(() => {
    while (next < c.currentTime + 0.3) {
      const n = MEL[step % MEL.length];
      if (step % 2 === 0 || n !== MEL[(step - 1 + MEL.length) % MEL.length]) {
        const f = 523.25 * Math.pow(2, n / 12);
        sched(f, spb * 0.9, 'square', 0.35, next);
      }
      if (step % 4 === 0) { const bf = 130.8 * Math.pow(2, BASS[(step / 4) % BASS.length] / 12); sched(bf, spb * 3.5, 'triangle', 0.9, next); }
      if (step % 4 === 2) schedNoise(next);
      next += spb; step++;
    }
  }, 100);
}
function sched(f, dur, type, vol, t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.02);
}
let nb = null;
function schedNoise(t) {
  if (!nb) { nb = ctx.createBuffer(1, 2000, ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); }
  const s = ctx.createBufferSource(); s.buffer = nb;
  const g = ctx.createGain(); g.gain.value = 0.25;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000;
  s.connect(f); f.connect(g); g.connect(musicGain); s.start(t);
}
export function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
