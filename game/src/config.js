// Lantern Labyrinth — configuration.
// One canvas, one maze at a time. The maze is drawn in a fixed play area;
// the cell size is computed per level so bigger mazes still fit.
export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const MAZE_AREA = { x: 24, y: 84, w: 940, h: 600 };

// Three levels, each a bigger maze. Wall thickness scales with cell size.
export const LEVELS = [
  { cols: 15, rows: 11, fireflies: 3, lantern: 3.5, name: 'First Light' },
  { cols: 19, rows: 13, fireflies: 4, lantern: 3.2, name: 'Deeper Dark' },
  { cols: 23, rows: 15, fireflies: 5, lantern: 3.0, name: 'The Long Night' },
];

// The player's slide from one cell to the next, in seconds.
export const MOVE_SECONDS = 0.11;

// Fog: alpha of the darkness painted over a cell.
export const FOG = {
  unseenFar: 0.82,
  unseenNear: 0.45,
  seen: 0.28,
};

export const PALETTE = {
  backdrop: '#14101f',
  wall: '#3d2f66',
  wallTop: '#5a4391',
  floor: '#241d38',
  floorSeen: '#2e2547',
  path: '#f2c14e',
  player: '#ffd76a',
  playerRing: '#fff3c4',
  exit: '#7cf2c7',
  exitGlow: '#2fbf8f',
  firefly: '#ffe66d',
  fog: '#0b0817',
  hud: '#1c1530',
  text: '#f4efe6',
  muted: '#b9aed6',
  accent: '#f2c14e',
  danger: '#ff7a6b',
};

export const FONT = 'system-ui, "Segoe UI", sans-serif';
export const BEST_KEY = 'lantern-labyrinth.best';
