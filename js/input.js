// joystick virtual + botões + teclado
export const inp = { x: 0, y: 0, jump: false, dive: false, camDX: 0, camDY: 0 };
const keys = new Set();

export function setupInput(canvas) {
  const joy = document.getElementById('joy'), knob = document.getElementById('knob');
  const zone = document.getElementById('joyZone');
  let joyId = null, jx0 = 0, jy0 = 0;
  const RAD = 56;
  zone.addEventListener('pointerdown', e => {
    if (joyId !== null) return;
    joyId = e.pointerId; jx0 = e.clientX; jy0 = e.clientY;
    joy.style.left = jx0 + 'px'; joy.style.top = jy0 + 'px'; joy.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
    zone.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - jx0, dy = e.clientY - jy0;
    const d = Math.hypot(dx, dy);
    if (d > RAD) { dx = dx / d * RAD; dy = dy / d * RAD; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    inp.x = dx / RAD; inp.y = -dy / RAD;
    const m = Math.hypot(inp.x, inp.y);
    if (m < 0.15) { inp.x = 0; inp.y = 0; } else if (m > 0.85) { inp.x /= m; inp.y /= m; }
  });
  const end = e => {
    if (e.pointerId !== joyId) return;
    joyId = null; inp.x = 0; inp.y = 0; joy.classList.remove('on');
  };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);

  // câmera: arrastar na metade direita
  const cz = document.getElementById('camZone');
  let camId = null, cx = 0, cy = 0;
  cz.addEventListener('pointerdown', e => { if (camId !== null) return; camId = e.pointerId; cx = e.clientX; cy = e.clientY; cz.setPointerCapture(e.pointerId); });
  cz.addEventListener('pointermove', e => {
    if (e.pointerId !== camId) return;
    inp.camDX += e.clientX - cx; inp.camDY += e.clientY - cy; cx = e.clientX; cy = e.clientY;
  });
  const cend = e => { if (e.pointerId === camId) camId = null; };
  cz.addEventListener('pointerup', cend); cz.addEventListener('pointercancel', cend);

  const bj = document.getElementById('btnJump'), bd = document.getElementById('btnDive');
  bj.addEventListener('pointerdown', e => { inp.jump = true; bj.classList.add('press'); e.preventDefault(); });
  bd.addEventListener('pointerdown', e => { inp.dive = true; bd.classList.add('press'); e.preventDefault(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => { bj.addEventListener(ev, () => bj.classList.remove('press')); bd.addEventListener(ev, () => bd.classList.remove('press')); });

  addEventListener('keydown', e => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') { inp.jump = true; e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK') inp.dive = true;
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
}

export function readKeys() {
  let x = 0, y = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  let cam = 0;
  if (keys.has('KeyQ')) cam -= 1;
  if (keys.has('KeyE')) cam += 1;
  return { x, y, cam, any: x !== 0 || y !== 0 };
}
