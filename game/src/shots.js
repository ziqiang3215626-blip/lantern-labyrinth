// Lantern Labyrinth — autopilot for the deterministic screenshots.
// It plays the game with BFS: chase the nearest firefly, then the exit,
// preferring frontier cells (unvisited cells next to visited ones) so the
// play shot shows a half-filled map. Runs the same step loop as a player.
import { LEVELS, STEP } from './config.js';
import { SCREEN_LEVEL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

const START_SECONDS = 45;
const PLAY_TARGET_VISITED = 0.45;

function frontierTarget(world) {
  const s = world.state;
  const { cols, rows } = LEVELS[world.level];
  // Nearest unvisited cell adjacent to a visited one.
  let bestCell = null, bestD = Infinity;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const idx = y * cols + x;
      if (s.seen[idx]) continue;
      const nearSeen =
        (x > 0 && s.seen[idx - 1]) || (x < cols - 1 && s.seen[idx + 1]) ||
        (y > 0 && s.seen[idx - cols]) || (y < rows - 1 && s.seen[idx + cols]);
      if (!nearSeen) continue;
      const d = Math.abs(x - s.px) + Math.abs(y - s.py);
      if (d < bestD) { bestD = d; bestCell = { x, y }; }
    }
  }
  return bestCell;
}

function autopilot(world) {
  const s = world.state;
  if (s.path.length || s.moving) return;
  // Fireflies first when one is closer than the exit.
  const fly = s.fireflies.find((f) => !f.taken);
  let target = null;
  if (fly) {
    const path = world.findPath(s, fly.x, fly.y);
    if (path.length) target = { x: fly.x, y: fly.y };
  }
  if (!target) {
    const frontier = frontierTarget(world);
    if (frontier) target = frontier;
    else target = { x: s.exitX, y: s.exitY };
  }
  const path = world.findPath(s, target.x, target.y);
  if (path.length) world.setPath(s, path);
}

function runSteps(world, seconds) {
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    autopilot(world);
    const events = world.step(STEP, { dx: 0, dy: 0 }, true);
    if (world.state.over) break;
    if (world.state.levelDone) break;
    void events;
  }
}

function visitedShare(world) {
  const s = world.state;
  const { cols, rows } = LEVELS[world.level];
  const seen = s.seen.reduce((a, b) => a + b, 0);
  return seen / (cols * rows);
}

export function stageShot(world, shot) {
  if (shot === 'start') {
    runSteps(world, START_SECONDS);
    return { screen: SCREEN_TITLE, best: null };
  }
  if (shot === 'play') {
    // Wander until the map is about half filled, then freeze mid-run.
    let elapsed = 0;
    while (elapsed < 120 && visitedShare(world) < PLAY_TARGET_VISITED && !world.state.over && !world.state.levelDone) {
      runSteps(world, 1);
      elapsed += 1;
    }
    return { screen: SCREEN_PLAY, best: null };
  }
  // end: play all three levels to the finish (or stop after 8 minutes).
  let elapsed = 0;
  while (!world.state.over && elapsed < 480) {
    runSteps(world, 1);
    elapsed += 1;
    if (world.state.levelDone && !world.state.over) world.nextLevel();
  }
  return { screen: SCREEN_OVER, best: null };
}
