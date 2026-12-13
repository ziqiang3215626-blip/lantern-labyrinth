// Lantern Labyrinth — keyboard and pointer input.
// Movement is grid-stepped: each key press (or auto-repeat while held)
// requests one cell step; the world slides the player and counts it.
// A click on the maze queues a BFS path to that cell instead.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_NEXT = 'next';

const STEP_KEYS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
};

export function createInput(canvas) {
  const input = {
    actions: [],
    step: null,
    click: null,
    onKeyDown(event) {
      if (event.repeat && !STEP_KEYS[event.code]) return;
      const step = STEP_KEYS[event.code];
      if (step) {
        input.step = step;
        event.preventDefault();
        return;
      }
      if (event.code === 'Enter' || event.code === 'Space') {
        input.actions.push(ACTION_CONFIRM);
        event.preventDefault();
      } else if (event.code === 'KeyP' || event.code === 'Escape') {
        input.actions.push(ACTION_PAUSE);
      } else if (event.code === 'KeyR') {
        input.actions.push(ACTION_RESTART);
      } else if (event.code === 'KeyM') {
        input.actions.push(ACTION_MUTE);
      } else if (event.code === 'KeyN') {
        input.actions.push(ACTION_NEXT);
      }
    },
    onPointerDown(event) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      const x = (event.clientX - rect.left) * scaleX;
      const y = (event.clientY - rect.top) * scaleY;
      input.click = { x, y };
      input.actions.push(ACTION_CONFIRM);
    },
    takeActions() {
      const out = input.actions;
      input.actions = [];
      return out;
    },
    takeStep() {
      const out = input.step;
      input.step = null;
      return out;
    },
    takeClick() {
      const out = input.click;
      input.click = null;
      return out;
    },
  };
  return input;
}
