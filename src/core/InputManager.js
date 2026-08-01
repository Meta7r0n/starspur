// Unified input abstraction: keyboard + mouse, gamepad (Gamepad API) and touch.
// Downstream systems only ever ask InputManager for logical actions/axes, never
// raw key codes, so rebinding is a matter of editing `defaultBindings`.

export const defaultBindings = {
  moveForward: ['KeyW', 'ArrowUp'],
  moveBack: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  dodge: ['ShiftLeft', 'ShiftRight'],
  lariat: ['KeyJ'],
  sidearm: ['KeyK'],
  interact: ['KeyE'],
  recenterCamera: ['KeyQ'],
  bootSlam: ['ControlLeft', 'ControlRight'],
  pause: ['Escape'],
  respawn: ['KeyR'],
  mute: ['KeyM'],
  debug: ['F1'],
};

const AXIS_DEAD_ZONE = 0.18;

export class InputManager {
  constructor(canvas, bindings = defaultBindings) {
    this.canvas = canvas;
    this.bindings = bindings;
    this.keysDown = new Set();
    this.keysPressed = new Set();
    this.keysReleased = new Set();

    this.mouseButtons = new Set();
    this.mouseButtonsPressed = new Set();
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.pointerLocked = false;
    this.wheelDelta = 0;

    this.touchMove = { x: 0, y: 0 };
    this.touchLook = { x: 0, y: 0 };
    this.touchButtons = new Set();
    this.touchButtonsPressed = new Set();

    this.gamepadIndex = null;
    this.gamepadMove = { x: 0, y: 0 };
    this.gamepadLook = { x: 0, y: 0 };
    this.gamepadButtonsDown = new Set();
    this.gamepadButtonsPressed = new Set();
    this._prevGamepadButtonsDown = new Set();

    this.sensitivity = 1.0;
    this.invertY = false;

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.keysDown.has(e.code)) this.keysPressed.add(e.code);
      this.keysDown.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
      this.keysReleased.add(e.code);
    });
    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.mouseButtons.clear();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.mouseButtons.has(e.button)) this.mouseButtonsPressed.add(e.button);
      this.mouseButtons.add(e.button);
    });
    window.addEventListener('mouseup', (e) => {
      this.mouseButtons.delete(e.button);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.mouseDeltaX += e.movementX || 0;
        this.mouseDeltaY += e.movementY || 0;
      }
    });
    this.canvas.addEventListener('wheel', (e) => {
      this.wheelDelta += e.deltaY;
      e.preventDefault();
    }, { passive: false });

    this.canvas.addEventListener('click', () => {
      if (!this.pointerLocked && this._pointerLockEnabled) {
        this.canvas.requestPointerLock?.();
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  enablePointerLock() {
    this._pointerLockEnabled = true;
  }

  setGamepadIndex(i) { this.gamepadIndex = i; }

  isDown(action) {
    const codes = this.bindings[action];
    if (!codes) return false;
    for (const c of codes) if (this.keysDown.has(c)) return true;
    if (action === 'lariat' && this.mouseButtons.has(0)) return true;
    if (action === 'sidearm' && this.mouseButtons.has(2)) return true;
    if (this.touchButtons.has(action)) return true;
    if (this.gamepadButtonsDown.has(action)) return true;
    return false;
  }

  justPressed(action) {
    const codes = this.bindings[action];
    if (codes) for (const c of codes) if (this.keysPressed.has(c)) return true;
    if (action === 'lariat' && this.mouseButtonsPressed.has(0)) return true;
    if (action === 'sidearm' && this.mouseButtonsPressed.has(2)) return true;
    if (this.touchButtonsPressed.has(action)) return true;
    if (this.gamepadButtonsPressed.has(action)) return true;
    return false;
  }

  // Movement axis in [-1,1] local space: x = strafe, y = forward
  getMoveAxis() {
    let x = 0, y = 0;
    if (this.isDown('moveForward')) y += 1;
    if (this.isDown('moveBack')) y -= 1;
    if (this.isDown('moveRight')) x += 1;
    if (this.isDown('moveLeft')) x -= 1;
    x += this.touchMove.x;
    y += this.touchMove.y;
    x += this.gamepadMove.x;
    y -= this.gamepadMove.y;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    if (len < AXIS_DEAD_ZONE && this.touchMove.x === 0 && this.touchMove.y === 0 && this.gamepadMove.x === 0 && this.gamepadMove.y === 0) {
      return { x: 0, y: 0, magnitude: 0 };
    }
    return { x, y, magnitude: Math.min(1, len) };
  }

  // Look delta this frame (mouse px + gamepad stick + touch drag), pre-sensitivity
  consumeLookDelta() {
    let dx = this.mouseDeltaX + this.touchLook.x * 18 + this.gamepadLook.x * 10;
    let dy = this.mouseDeltaY + this.touchLook.y * 18 + this.gamepadLook.y * 10;
    dx *= this.sensitivity;
    dy *= this.sensitivity * (this.invertY ? -1 : 1);
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    return { dx, dy };
  }

  consumeWheel() {
    const w = this.wheelDelta;
    this.wheelDelta = 0;
    return w;
  }

  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    if (this.gamepadIndex != null) pad = pads[this.gamepadIndex];
    if (!pad) {
      for (const p of pads) if (p) { pad = p; this.gamepadIndex = p.index; break; }
    }
    this.gamepadMove = { x: 0, y: 0 };
    this.gamepadLook = { x: 0, y: 0 };
    this._prevGamepadButtonsDown = new Set(this.gamepadButtonsDown);
    this.gamepadButtonsDown.clear();
    if (!pad) return;

    const ax = pad.axes || [];
    const lx = ax[0] || 0, ly = ax[1] || 0, rx = ax[2] || 0, ry = ax[3] || 0;
    if (Math.hypot(lx, ly) > AXIS_DEAD_ZONE) this.gamepadMove = { x: lx, y: ly };
    if (Math.hypot(rx, ry) > AXIS_DEAD_ZONE) this.gamepadLook = { x: rx, y: ry };

    const btn = (i) => pad.buttons[i] && pad.buttons[i].pressed;
    if (btn(0)) this.gamepadButtonsDown.add('jump');        // A
    if (btn(1)) this.gamepadButtonsDown.add('dodge');        // B
    if (btn(2)) this.gamepadButtonsDown.add('sidearm');      // X
    if (btn(3)) this.gamepadButtonsDown.add('interact');     // Y
    if (btn(5)) this.gamepadButtonsDown.add('lariat');       // RB
    if (btn(4)) this.gamepadButtonsDown.add('bootSlam');     // LB
    if (btn(7)) this.gamepadButtonsDown.add('lariat');       // RT
    if (btn(9)) this.gamepadButtonsDown.add('pause');        // start
    if (btn(10)) this.gamepadButtonsDown.add('recenterCamera'); // stick click

    this.gamepadButtonsPressed.clear();
    for (const a of this.gamepadButtonsDown) {
      if (!this._prevGamepadButtonsDown.has(a)) this.gamepadButtonsPressed.add(a);
    }
  }

  // Call once per frame, after all systems have read this frame's input.
  endFrame() {
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mouseButtonsPressed.clear();
    this.touchButtonsPressed.clear();
    this.gamepadButtonsPressed.clear();
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
  }

  setTouchMove(x, y) { this.touchMove = { x, y }; }
  setTouchLook(x, y) { this.touchLook = { x, y }; }
  setTouchButton(action, down) {
    if (down) {
      if (!this.touchButtons.has(action)) this.touchButtonsPressed.add(action);
      this.touchButtons.add(action);
    } else {
      this.touchButtons.delete(action);
    }
  }
}
