// Lantern Labyrinth — boot and fixed-timestep loop, adapted from the
// kit starter. ?shot=start|play|end stages a deterministic scene for
// screenshots; ?seed=N rebuilds the mazes. Otherwise it is the game.
import { BEST_KEY, FIELD, LEVELS, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createInput, ACTION_CONFIRM, ACTION_MUTE, ACTION_NEXT, ACTION_PAUSE, ACTION_RESTART } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { SCREEN_LEVEL, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, cellSize, createWorld } from './world.js';

const params = new URLSearchParams(globalThis.location?.search ?? '');
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? '1') || 1;

const canvas = globalThis.document?.querySelector('#game') ?? null;
const status = globalThis.document?.querySelector('#status') ?? null;
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = canvas ? createInput(canvas) : null;

let screen = SCREEN_TITLE;
let best = null;
let time = 0;
try {
  const raw = globalThis.localStorage?.getItem(BEST_KEY);
  best = raw == null || raw === '' ? null : Number(raw);
  if (!Number.isFinite(best)) best = null;
} catch { best = null; }

function saveBest(value) {
  best = value;
  try { globalThis.localStorage?.setItem(BEST_KEY, String(value)); } catch { /* storage is a bonus */ }
}

function announce(message) {
  if (status) status.textContent = message;
}

// Convert a canvas click to a maze cell, or null when it misses the maze.
function clickCell(click) {
  const { cols, rows } = LEVELS[world.level];
  const size = cellSize(world.level);
  const ox = 24 + (940 - cols * size) / 2;
  const oy = 84 + (600 - rows * size) / 2;
  const cx = Math.floor((click.x - ox) / size);
  const cy = Math.floor((click.y - oy) / size);
  if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return null;
  return { x: cx, y: cy };
}

function startLevel() {
  world.reset();
  screen = SCREEN_PLAY;
  announce('Find the green gate. The map fills as you explore.');
}

function handleActions() {
  if (!input) return;
  const click = input.takeClick();
  const actions = input.takeActions();
  const step = input.takeStep();
  for (const action of actions) {
    if (action === ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (action === ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      world.reset();
      screen = SCREEN_PLAY;
      announce('Level restarted.');
    }
    if (action === ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Resumed.'); }
    }
    if (action === ACTION_CONFIRM || action === ACTION_NEXT) {
      if (screen === SCREEN_TITLE) startLevel();
      else if (screen === SCREEN_LEVEL) { world.nextLevel(); screen = SCREEN_PLAY; }
      else if (screen === SCREEN_OVER) startLevel();
    }
  }
  if (click && screen === SCREEN_PLAY) {
    const cell = clickCell(click);
    if (cell) {
      const path = world.findPath(world.state, cell.x, cell.y);
      if (path.length) world.setPath(world.state, path);
    }
  }
  if (step && screen === SCREEN_PLAY) world._pendingStep = step;
}

function frame() {
  handleActions();
  const running = screen === SCREEN_PLAY;
  const inputStep = world._pendingStep ?? { dx: 0, dy: 0 };
  world._pendingStep = null;
  const events = world.step(STEP, inputStep, running);
  for (const event of events) {
    if (event.type === 'MOVE') audio.move();
    if (event.type === 'PICKUP') { audio.pickup(); announce('Firefly! Your light grows.'); }
    if (event.type === 'EXIT') audio.exit();
    if (event.type === 'LEVEL') { audio.level(); screen = SCREEN_LEVEL; }
    if (event.type === 'OVER') {
      const total = world.state.timeTotal + world.state.time;
      if (best == null || total < best) saveBest(total);
      screen = SCREEN_OVER;
      announce(`Finished in ${total.toFixed(1)} seconds.`);
    }
  }
  time += STEP;
  renderer.draw(world, world.state, screen, best, time);
}

function runShot() {
  const staged = stageShot(world, shot);
  screen = staged.screen;
  renderer.draw(world, world.state, screen, best, 0);
  renderer.draw(world, world.state, screen, best, 0);
  globalThis.__shotReady = true;
}

function runGame() {
  const loop = () => {
    frame();
    globalThis.requestAnimationFrame?.(loop);
  };
  globalThis.addEventListener?.('visibilitychange', () => {
    if (globalThis.document?.hidden && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
  });
  globalThis.requestAnimationFrame?.(loop);
}

if (shot) runShot();
else {
  globalThis.addEventListener?.('keydown', (event) => input?.onKeyDown(event));
  canvas?.addEventListener?.('pointerdown', (event) => input?.onPointerDown(event));
  runGame();
}
