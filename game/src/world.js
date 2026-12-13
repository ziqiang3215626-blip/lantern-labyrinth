// Lantern Labyrinth — pure rules and state. No drawing, no sound, no DOM.
// The maze is a grid of cells with four walls each, carved by an iterative
// recursive-backtracker walk over a seeded RNG, so a seed always rebuilds
// the same maze. The player carries a lantern: cells it has stood on are
// "seen" and stay on the map; cells near the player are lit; everything
// else is dark. The exit is the cell farthest from the start by BFS.

import { LEVELS, MOVE_SECONDS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LEVEL = 'level';
export const SCREEN_OVER = 'over';

export const EVENT_MOVE = 'MOVE';
export const EVENT_PICKUP = 'PICKUP';
export const EVENT_EXIT = 'EXIT';
export const EVENT_LEVEL = 'LEVEL';
export const EVENT_OVER = 'OVER';

// Wall bits.
const N = 1, E = 2, S = 4, W = 8;
const DIRS = [
  { dx: 0, dy: -1, bit: N, opposite: S },
  { dx: 1, dy: 0, bit: E, opposite: W },
  { dx: 0, dy: 1, bit: S, opposite: N },
  { dx: -1, dy: 0, bit: W, opposite: E },
];

export function cellSize(level) {
  const { cols, rows } = LEVELS[level];
  return Math.min(940 / cols, 600 / rows);
}

export function cellCenter(level, cx, cy) {
  const size = cellSize(level);
  const { cols, rows } = LEVELS[level];
  const ox = 24 + (940 - cols * size) / 2;
  const oy = 84 + (600 - rows * size) / 2;
  return { x: ox + (cx + 0.5) * size, y: oy + (cy + 0.5) * size };
}

function carveMaze(cols, rows, random) {
  const walls = new Uint8Array(cols * rows).fill(N | E | S | W);
  const at = (x, y) => y * cols + x;
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  seen[0] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (seen[at(nx, ny)]) continue;
      options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(random() * options.length)];
    const nx = x + d.dx, ny = y + d.dy;
    walls[at(x, y)] &= ~d.bit;
    walls[at(nx, ny)] &= ~d.opposite;
    seen[at(nx, ny)] = 1;
    stack.push([nx, ny]);
  }
  return walls;
}

// BFS distances from (sx, sy) over open passages.
function bfs(cols, rows, walls, sx, sy) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const prev = new Int32Array(cols * rows).fill(-1);
  const at = (x, y) => y * cols + x;
  const queue = [at(sx, sy)];
  dist[at(sx, sy)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const x = cur % cols, y = Math.floor(cur / cols);
    for (const d of DIRS) {
      if (walls[cur] & d.bit) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = at(nx, ny);
      if (dist[n] >= 0) continue;
      dist[n] = dist[cur] + 1;
      prev[n] = cur;
      queue.push(n);
    }
  }
  return { dist, prev };
}

function buildLevel(level, seed) {
  const { cols, rows, fireflies } = LEVELS[level];
  const random = createRandom(seed * 1000 + level * 77 + 13);
  const walls = carveMaze(cols, rows, random);
  const { dist } = bfs(cols, rows, walls, 0, 0);
  // Exit: the farthest cell from the start.
  let exit = 0, best = -1;
  for (let i = 0; i < dist.length; i += 1) {
    if (dist[i] > best) { best = dist[i]; exit = i; }
  }
  const exitX = exit % cols, exitY = Math.floor(exit / cols);
  // Fireflies: far-ish cells that are neither start nor exit.
  const spots = [];
  for (let i = 0; i < dist.length; i += 1) {
    if (dist[i] >= best * 0.35 && i !== 0 && i !== exit) spots.push(i);
  }
  // Shuffle the candidate cells with the seeded RNG.
  for (let i = spots.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const flies = spots.slice(0, fireflies).map((i) => ({
    x: i % cols, y: Math.floor(i / cols), taken: false,
  }));
  return { walls, exitX, exitY, fireflies: flies, longest: best };
}

export function createWorld(seed = 1) {
  const world = {
    seed,
    level: 0,
    state: null,
    reset() {
      this.level = 0;
      this.state = freshState(this.seed, 0, null);
    },
    nextLevel() {
      const prev = this.state;
      const totals = {
        time: prev.timeTotal + prev.time,
        steps: prev.stepsTotal + prev.steps,
        flies: prev.fliesTotal + prev.fliesGot,
      };
      this.level += 1;
      this.state = freshState(this.seed, this.level, totals);
    },
    // One fixed step. input: {dx, dy} for a single-cell step request,
    // {path} for a queued click path (array of {x, y}), {use} unused.
    step(dt, input, running) {
      const events = [];
      const s = this.state;
      if (!running || s.over || s.levelDone) return events;
      s.time += dt;
      // Consume the queued click path one cell at a time.
      if (s.path.length && !s.moving) {
        const next = s.path[0];
        const dx = next.x - s.px, dy = next.y - s.py;
        if (Math.abs(dx) + Math.abs(dy) === 1 && this.canStep(s, dx, dy)) {
          s.path.shift();
          this.beginStep(s, dx, dy);
        } else {
          s.path = [];
        }
      }
      // A single-step key request.
      if (!s.moving && input && (input.dx || input.dy)) {
        if (this.canStep(s, input.dx, input.dy)) {
          s.path = [];
          this.beginStep(s, input.dx, input.dy);
        }
      }
      // Animate the slide.
      if (s.moving) {
        s.moveT += dt / MOVE_SECONDS;
        if (s.moveT >= 1) {
          s.px = s.tx; s.py = s.ty;
          s.moving = false; s.moveT = 0;
          s.steps += 1;
          events.push({ type: EVENT_MOVE });
          this.markSeen(s, s.px, s.py);
          const fly = s.fireflies.find((f) => !f.taken && f.x === s.px && f.y === s.py);
          if (fly) {
            fly.taken = true;
            s.fliesGot += 1;
            s.lantern += 0.4;
            events.push({ type: EVENT_PICKUP });
          }
          if (s.px === s.exitX && s.py === s.exitY) {
            s.levelDone = true;
            events.push({ type: EVENT_EXIT });
            if (this.level >= LEVELS.length - 1) {
              s.over = true;
              events.push({ type: EVENT_OVER });
            } else {
              events.push({ type: EVENT_LEVEL });
            }
          }
        }
      }
      return events;
    },
    canStep(s, dx, dy) {
      const { cols, rows } = LEVELS[this.level];
      const nx = s.px + dx, ny = s.py + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return false;
      const d = DIRS.find((v) => v.dx === dx && v.dy === dy);
      if (!d) return false;
      const idx = s.py * cols + s.px;
      return (s.walls[idx] & d.bit) === 0;
    },
    beginStep(s, dx, dy) {
      s.tx = s.px + dx; s.ty = s.py + dy;
      s.moving = true; s.moveT = 0;
    },
    markSeen(s, x, y) {
      s.seen[y * LEVELS[this.level].cols + x] = 1;
    },
    // BFS path from the player to (tx, ty); [] when unreachable.
    findPath(s, tx, ty) {
      const { cols, rows } = LEVELS[this.level];
      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return [];
      const { prev } = bfs(cols, rows, s.walls, s.px, s.py);
      const at = (x, y) => y * cols + x;
      const target = at(tx, ty);
      if (prev[target] < 0 && target !== at(s.px, s.py)) return [];
      const path = [];
      let cur = target;
      while (cur !== at(s.px, s.py)) {
        path.unshift({ x: cur % cols, y: Math.floor(cur / cols) });
        cur = prev[cur];
        if (cur < 0) return [];
      }
      return path;
    },
    setPath(s, path) {
      s.path = path;
    },
  };
  world.reset();
  return world;
}

function freshState(seed, level, totals) {
  const built = buildLevel(level, seed);
  const { cols, rows } = LEVELS[level];
  const state = {
    walls: built.walls,
    exitX: built.exitX,
    exitY: built.exitY,
    fireflies: built.fireflies,
    longest: built.longest,
    seen: new Uint8Array(cols * rows),
    px: 0, py: 0, tx: 0, ty: 0,
    moving: false, moveT: 0,
    path: [],
    time: 0, steps: 0, fliesGot: 0,
    lantern: LEVELS[level].lantern,
    timeTotal: totals ? totals.time : 0,
    stepsTotal: totals ? totals.steps : 0,
    fliesTotal: totals ? totals.flies : 0,
    levelDone: false,
    over: false,
  };
  state.seen[0] = 1;
  return state;
}
