// controls.mjs — input keyboard + mouse. Tanpa DOM di luar listener canvas.
// `pressed` = tombol yang baru ditekan sejak frame lalu (edge-triggered).

export function makeControls(canvas) {
  const c = {
    keys: new Set(),
    pressed: new Set(),
    mouseX: 640,
    mouseY: 360,
    mouseMovedAt: 0,
    clickX: null,
    clickY: null,
    clickQueued: false,
    rightClickQueued: false,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    Space: 'shoot',
    KeyX: 'pass',
    KeyZ: 'pass',
    Tab: 'switch',
    KeyP: 'pause',
    KeyR: 'restart',
    KeyM: 'mute',
    Enter: 'enter',
    Digit1: 'diff0', Digit2: 'diff1', Digit3: 'diff2',
    Digit4: 'len0', Digit5: 'len1', Digit6: 'len2',
  };

  function onKeyDown(e) {
    const k = KEYMAP[e.code];
    if (k) {
      if (k === 'shoot' || k === 'switch' || k === 'pass') e.preventDefault();
      if (!c.keys.has(k)) c.pressed.add(k);
      c.keys.add(k);
    }
    if (e.code === 'Tab') e.preventDefault();
  }
  function onKeyUp(e) {
    const k = KEYMAP[e.code];
    if (k) c.keys.delete(k);
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    c.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    c.mouseY = ((e.clientY - r.top) / r.height) * 720;
    c.mouseMovedAt = performance.now();
  }
  function onMouseDown(e) {
    onMouseMove(e);
    if (e.button === 0) {
      c.clickX = c.mouseX;
      c.clickY = c.mouseY;
      c.clickQueued = true;
    } else if (e.button === 2) {
      c.rightClickQueued = true;
    }
  }
  function onContextMenu(e) {
    e.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  c.destroy = () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    canvas.removeEventListener('contextmenu', onContextMenu);
  };
  return c;
}

/** Arah gerak dari tombol yang ditahan: {x, y} ternormalisasi kasar. */
export function moveDir(c) {
  let x = 0;
  let y = 0;
  if (c.keys.has('left')) x -= 1;
  if (c.keys.has('right')) x += 1;
  if (c.keys.has('up')) y -= 1;
  if (c.keys.has('down')) y += 1;
  const l = Math.hypot(x, y);
  if (l > 0) {
    x /= l;
    y /= l;
  }
  return { x, y };
}

/** Dipanggil di akhir tiap frame: bersihkan edge-trigger. */
export function endFrame(c) {
  c.pressed.clear();
  c.clickQueued = false;
  c.rightClickQueued = false;
  c.clickX = null;
  c.clickY = null;
}
