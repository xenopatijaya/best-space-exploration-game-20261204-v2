// Keyboard + mouse input. Held keys are polled each step; discrete actions are
// queued as bit flags the game consumes once. Mouse position is in canvas units.

export const ACT = {
  CONFIRM: 1, PAUSE: 2, MAP: 4, NAV: 8, PULSE: 16, RESTART: 32, MUTE: 64,
  LEFT: 128, RIGHT: 256, UP: 512, DOWN: 1024, UNDOCK: 2048, CLICK: 4096,
  LAND: 8192, CHOICE1: 16384, CHOICE2: 32768, CHOICE3: 65536, CODEX: 131072,
};

const KEYMAP = {
  Enter: ACT.CONFIRM, NumpadEnter: ACT.CONFIRM,
  KeyP: ACT.PAUSE, Escape: ACT.PAUSE,
  KeyM: ACT.MAP, Tab: ACT.MAP,
  KeyQ: ACT.NAV,
  KeyF: ACT.PULSE,
  KeyR: ACT.RESTART,
  KeyU: ACT.UNDOCK,
  KeyL: ACT.LAND,
  KeyC: ACT.CODEX,
  Digit1: ACT.CHOICE1, Numpad1: ACT.CHOICE1,
  Digit2: ACT.CHOICE2, Numpad2: ACT.CHOICE2,
  Digit3: ACT.CHOICE3, Numpad3: ACT.CHOICE3,
  ArrowLeft: ACT.LEFT, ArrowRight: ACT.RIGHT, ArrowUp: ACT.UP, ArrowDown: ACT.DOWN,
};

export function createInput(canvas) {
  const held = new Set();
  let queue = [];
  const mouse = { x: 640, y: 360, down: false, clicked: false, clickX: 0, clickY: 0 };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Tab' || event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (KEYMAP[event.code]) queue.push(KEYMAP[event.code]);
    if (event.code === 'KeyM' && event.shiftKey) queue.push(ACT.MUTE);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x; mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
    mouse.clickX = p.x; mouse.clickY = p.y;
    queue.push(ACT.CLICK);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    mouse,
    /** Flight thrust vector from WASD/arrows, normalized. */
    thrust() {
      let x = 0; let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    boost() { return held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyN'); },
    brake() { return held.has('ControlLeft') || held.has('ControlRight') || held.has('KeyB'); },
    scanHeld() { return held.has('KeyE') || held.has('Space') || mouse.down; },
    held(code) { return held.has(code); },
    /** Discrete presses since last frame, one entry per press (never collapsed). */
    takeActions() {
      const q = queue;
      queue = [];
      return q;
    },
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.clickX, y: mouse.clickY };
    },
  };
}
