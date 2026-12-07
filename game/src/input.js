// Keyboard and mouse, read as actions the world understands: a move
// direction, and one-shot pass, shoot and sprint intents.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';

/** The keys that steer the controlled player. */
const MOVE_KEYS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyW: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

/**
 * Listen on `element` and return the live input state. `onAction` is called
 * once per press of Enter/Space-on-a-menu, Escape/P and R.
 */
export function createInput(element, onAction) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
  let passPressed = false;
  let shootPressed = false;
  let shootHeld = 0;
  let shootPower = 0;

  function keyName(event) {
    return event.code;
  }

  function onKeyDown(event) {
    if (MOVE_KEYS[keyName(event)] !== undefined || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    keys.add(keyName(event));
    if (event.code === 'Space') passPressed = true;
    if (event.code === 'Enter' || event.code === 'Space') onAction(ACTION_CONFIRM);
    if (event.code === 'Escape' || event.code === 'KeyP') onAction(ACTION_PAUSE);
    if (event.code === 'KeyR') onAction(ACTION_RESTART);
  }

  function onKeyUp(event) {
    keys.delete(keyName(event));
    // A shot fires when the key is released, charged by how long it was held.
    if (event.code === 'KeyX' || event.code === 'KeyJ') {
      shootPressed = true;
      shootPower = Math.min(1, shootHeld / 0.45);
      shootHeld = 0;
    }
  }

  function onMouseMove(event) {
    const rect = element.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  element.addEventListener('mousemove', onMouseMove);
  element.addEventListener('mousedown', onMouseDown);

  return {
    /**
     * Read this frame's steering and consume the one-shot intents. `dt` is the
     * frame length, used to measure how long the shoot key has been held.
     */
    read(dt) {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const move = MOVE_KEYS[code];
        if (move !== undefined) {
          x += move.x;
          y += move.y;
        }
      }
      const length = Math.hypot(x, y);
      if (length > 0) {
        x /= length;
        y /= length;
      }
      const shooting = keys.has('KeyX') || keys.has('KeyJ');
      shootHeld = shooting ? shootHeld + dt : shootHeld;
      const pass = passPressed;
      const shoot = shootPressed;
      const power = shootPower;
      passPressed = false;
      shootPressed = false;
      shootPower = 0;
      const click = mouse.clicked;
      const clickX = mouse.clickX;
      const clickY = mouse.clickY;
      mouse.clicked = false;
      return {
        move: { x, y },
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        pass,
        shoot,
        shootPower: power,
        click,
        clickX,
        clickY,
      };
    },
  };
}
