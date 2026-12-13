// Lantern Labyrinth — canvas renderer. Everything is drawn with plain
// canvas 2D calls so the same code renders in a browser and in the
// headless screenshot harness (pureimage). Fog is per-cell alpha, never
// a composite mode, so it survives both.
import { FIELD, FONT, FOG, LEVELS, MAZE_AREA, PALETTE } from './config.js';
import { SCREEN_LEVEL, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, cellCenter, cellSize } from './world.js';

function fmtTime(seconds) {
  const total = Math.max(0, seconds);
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const fonts = new Map();
  function font(size, weight = 400) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }
  function text(str, x, y, size, color, align = 'left', baseline = 'alphabetic', weight = 400) {
    context.fillStyle = color;
    context.font = font(size, weight);
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(str, x, y);
  }
  function rect(x, y, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  }
  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }
  function roundedRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }
  function panel(x, y, w, h) {
    context.fillStyle = 'rgba(20, 16, 31, 0.92)';
    roundedRect(x, y, w, h, 12);
    context.fill();
    context.strokeStyle = PALETTE.wallTop;
    context.lineWidth = 2;
    roundedRect(x, y, w, h, 12);
    context.stroke();
  }

  function mazeOrigin(level) {
    const size = cellSize(level);
    const { cols, rows } = LEVELS[level];
    return {
      size,
      ox: MAZE_AREA.x + (MAZE_AREA.w - cols * size) / 2,
      oy: MAZE_AREA.y + (MAZE_AREA.h - rows * size) / 2,
    };
  }

  function drawMaze(world, state, t) {
    const level = world.level;
    const { cols, rows } = LEVELS[level];
    const { size, ox, oy } = mazeOrigin(level);
    const wallT = Math.max(2, size * 0.14);
    // Floor.
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const idx = y * cols + x;
        rect(ox + x * size, oy + y * size, size, size, state.seen[idx] ? PALETTE.floorSeen : PALETTE.floor);
      }
    }
    // Walls: N=1 E=2 S=4 W=8.
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const w = state.walls[y * cols + x];
        const px = ox + x * size, py = oy + y * size;
        if (w & 1) rect(px, py, size, wallT, PALETTE.wall);
        if (w & 4) rect(px, py + size - wallT, size, wallT, PALETTE.wall);
        if (w & 8) rect(px, py, wallT, size, PALETTE.wall);
        if (w & 2) rect(px + size - wallT, py, wallT, size, PALETTE.wall);
        if (w & 1) rect(px, py, size, Math.max(1, wallT * 0.4), PALETTE.wallTop);
      }
    }
    // Exit portal: a glowing gate at the farthest cell.
    const ec = cellCenter(level, state.exitX, state.exitY);
    const pulse = 0.7 + 0.3 * Math.sin(t * 3);
    circle(ec.x, ec.y, size * 0.32 * pulse, PALETTE.exitGlow);
    circle(ec.x, ec.y, size * 0.2, PALETTE.exit);
    text('✦', ec.x, ec.y + size * 0.08, Math.round(size * 0.42), '#0b3d2c', 'center', 'middle', 700);
    // Fireflies: they glow in the dark, so they are drawn after the fog.
    // (Positions are computed here; the actual dots are painted in drawFog.)
    // Player lantern glow is painted in drawFog too.
    return { size, ox, oy };
  }

  function drawFog(world, state, t) {
    const level = world.level;
    const { cols, rows } = LEVELS[level];
    const { size, ox, oy } = mazeOrigin(level);
    // Player pixel position, interpolated while sliding.
    const from = cellCenter(level, state.px, state.py);
    const to = cellCenter(level, state.tx, state.ty);
    const k = state.moving ? Math.min(1, state.moveT) : 1;
    const px = from.x + (to.x - from.x) * k;
    const py = from.y + (to.y - from.y) * k;
    // Per-cell darkness by distance from the player.
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const idx = y * cols + x;
        const cx = ox + (x + 0.5) * size, cy = oy + (y + 0.5) * size;
        const d = Math.hypot(cx - px, cy - py) / size;
        let alpha;
        if (d <= state.lantern) alpha = state.seen[idx] ? FOG.seen : FOG.unseenNear;
        else alpha = FOG.unseenFar;
        if (alpha <= 0) continue;
        context.globalAlpha = alpha;
        rect(ox + x * size, oy + y * size, size, size, PALETTE.fog);
      }
    }
    context.globalAlpha = 1;
    // The exit beacon shines through the dark: a light column over its cell.
    const ec = cellCenter(level, state.exitX, state.exitY);
    const beam = context.createLinearGradient(0, oy, 0, ec.y + size / 2);
    beam.addColorStop(0, 'rgba(124, 242, 199, 0.0)');
    beam.addColorStop(1, 'rgba(124, 242, 199, 0.28)');
    context.fillStyle = beam;
    context.fillRect(ec.x - size * 0.22, oy, size * 0.44, ec.y + size / 2 - oy);
    // Lantern halo around the player.
    const halo = context.createRadialGradient(px, py, size * 0.2, px, py, size * state.lantern * 0.62);
    halo.addColorStop(0, 'rgba(255, 214, 106, 0.30)');
    halo.addColorStop(1, 'rgba(255, 214, 106, 0)');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(px, py, size * state.lantern * 0.62, 0, Math.PI * 2);
    context.fill();
    // Fireflies glow even in the dark.
    const tw = 0.7 + 0.3 * Math.sin(t * 4);
    for (const f of state.fireflies) {
      if (f.taken) continue;
      const c = cellCenter(level, f.x, f.y);
      circle(c.x, c.y, size * 0.16 * tw, PALETTE.firefly);
      circle(c.x, c.y, size * 0.07, '#fffbe0');
    }
    // The player: a small lantern-bearer.
    circle(px, py, size * 0.26, PALETTE.playerRing);
    circle(px, py, size * 0.19, PALETTE.player);
    circle(px - size * 0.06, py - size * 0.05, size * 0.035, '#241d38');
    circle(px + size * 0.06, py - size * 0.05, size * 0.035, '#241d38');
    return { px, py };
  }

  function drawMinimap(world, state) {
    const level = world.level;
    const { cols, rows } = LEVELS[level];
    const x0 = 988, y0 = 84, w = 268, h = 232;
    panel(x0, y0, w, h);
    text('MAP — fills as you explore', x0 + 14, y0 + 26, 15, PALETTE.muted, 'left', 'middle', 600);
    const m = Math.min((w - 28) / cols, (h - 52) / rows);
    const ox = x0 + (w - cols * m) / 2;
    const oy = y0 + 34 + (h - 52 - rows * m) / 2;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const idx = y * cols + x;
        if (!state.seen[idx]) continue;
        rect(ox + x * m, oy + y * m, m - 0.5, m - 0.5, PALETTE.floorSeen);
      }
    }
    // Exit marker (the beacon tells you the direction; the map marks it).
    const ex = ox + (state.exitX + 0.5) * m, ey = oy + (state.exitY + 0.5) * m;
    context.fillStyle = PALETTE.exit;
    context.beginPath();
    context.moveTo(ex, ey - m * 0.6);
    context.lineTo(ex + m * 0.6, ey);
    context.lineTo(ex, ey + m * 0.6);
    context.lineTo(ex - m * 0.6, ey);
    context.closePath();
    context.fill();
    // Player dot.
    const from = cellCenter(level, state.px, state.py);
    const to = cellCenter(level, state.tx, state.ty);
    const k = state.moving ? Math.min(1, state.moveT) : 1;
    const fx = (from.x + (to.x - from.x) * k - 24) / 940;
    const fy = (from.y + (to.y - from.y) * k - 84) / 600;
    circle(ox + fx * cols * m, oy + fy * rows * m, Math.max(3, m * 0.4), PALETTE.player);
    const seenCount = state.seen.reduce((a, b) => a + b, 0);
    text(`Explored ${seenCount}/${cols * rows} cells`, x0 + 14, y0 + h - 12, 14, PALETTE.muted, 'left', 'middle');
  }

  function drawSide(world, state) {
    const x0 = 988, y0 = 332, w = 268, h = 360;
    panel(x0, y0, w, h);
    text('LANTERN LABYRINTH', x0 + 14, y0 + 30, 17, PALETTE.accent, 'left', 'middle', 700);
    const level = LEVELS[world.level];
    text(`Level ${world.level + 1} of 3 — ${level.name}`, x0 + 14, y0 + 58, 15, PALETTE.text, 'left', 'middle', 600);
    text(`Maze ${level.cols} × ${level.rows} · ${level.fireflies} fireflies`, x0 + 14, y0 + 82, 14, PALETTE.muted, 'left', 'middle');
    const lines = [
      ['Move', 'WASD / arrows'],
      ['Click', 'mouse — pathfinds'],
      ['Pause', 'P / Esc'],
      ['Restart', 'R'],
      ['Mute', 'M'],
    ];
    let y = y0 + 120;
    for (const [a, b] of lines) {
      text(a, x0 + 14, y, 15, PALETTE.text, 'left', 'middle', 600);
      text(b, x0 + w - 14, y, 14, PALETTE.muted, 'right', 'middle');
      y += 24;
    }
    y += 6;
    text('How to win', x0 + 14, y, 15, PALETTE.accent, 'left', 'middle', 700);
    y += 24;
    const tips = [
      'Reach the green ✦ gate.',
      'Fireflies widen your light.',
      'Wrong turns cost time.',
      'The map fills where you walk.',
    ];
    for (const tip of tips) {
      text(tip, x0 + 14, y, 14, PALETTE.muted, 'left', 'middle');
      y += 20;
    }
  }

  function drawHud(world, state, best) {
    rect(0, 0, FIELD.width, 64, PALETTE.hud);
    rect(0, 64, FIELD.width, 2, PALETTE.wallTop);
    const level = LEVELS[world.level];
    text(`Lantern Labyrinth`, 24, 33, 22, PALETTE.accent, 'left', 'middle', 700);
    text(`Level ${world.level + 1}/3 · ${level.name}`, 280, 33, 16, PALETTE.text, 'left', 'middle', 600);
    text(`Time ${fmtTime(state.time)}`, 560, 33, 18, PALETTE.text, 'left', 'middle', 600);
    text(`Steps ${state.steps}`, 700, 33, 16, PALETTE.text, 'left', 'middle');
    const flies = state.fireflies.filter((f) => !f.taken).length;
    text(`✦ Fireflies ${state.fliesGot}/${state.fireflies.length}`, 830, 33, 16, PALETTE.text, 'left', 'middle');
    if (best != null) text(`Best ${fmtTime(best)}`, 1080, 33, 16, PALETTE.muted, 'left', 'middle');
    if (flies > 0) text(`${flies} left`, 830, 52, 12, PALETTE.muted, 'left', 'middle');
  }

  function drawTitle(world, state, best) {
    drawMaze(world, state, 0);
    context.fillStyle = 'rgba(11, 8, 23, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(340, 130, 600, 440);
    text('LANTERN', 640, 210, 64, PALETTE.accent, 'center', 'middle', 800);
    text('LABYRINTH', 640, 278, 64, PALETTE.text, 'center', 'middle', 800);
    text('A maze you can only see by lamplight.', 640, 330, 19, PALETTE.muted, 'center', 'middle');
    text('Find the green ✦ gate. The map fills as you explore.', 640, 360, 17, PALETTE.text, 'center', 'middle');
    text('Fireflies widen your light. Wrong turns cost time.', 640, 386, 17, PALETTE.text, 'center', 'middle');
    text('Move: WASD / arrows · Click to walk · 3 levels', 640, 430, 16, PALETTE.muted, 'center', 'middle');
    text('Press Enter or click to begin', 640, 486, 20, PALETTE.player, 'center', 'middle', 700);
    if (best != null) text(`Best full run: ${fmtTime(best)}`, 640, 522, 16, PALETTE.muted, 'center', 'middle');
  }

  function drawPaused(world, state, best, t) {
    drawMaze(world, state, t);
    drawFog(world, state, t);
    drawMinimap(world, state);
    drawSide(world, state);
    drawHud(world, state, best);
    context.fillStyle = 'rgba(11, 8, 23, 0.66)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 280, 400, 160);
    text('Paused', 640, 330, 34, PALETTE.text, 'center', 'middle', 700);
    text('P / Esc to resume · R to restart', 640, 380, 17, PALETTE.muted, 'center', 'middle');
  }

  function drawLevel(world, state, best, t) {
    drawMaze(world, state, t);
    drawFog(world, state, t);
    drawMinimap(world, state);
    drawSide(world, state);
    drawHud(world, state, best);
    context.fillStyle = 'rgba(11, 8, 23, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(390, 240, 500, 240);
    const level = LEVELS[world.level];
    text(`Level ${world.level + 1} clear — ${level.name}`, 640, 300, 26, PALETTE.exit, 'center', 'middle', 700);
    text(`Time ${fmtTime(state.time)} · Steps ${state.steps} · Fireflies ${state.fliesGot}/${state.fireflies.length}`, 640, 348, 18, PALETTE.text, 'center', 'middle');
    text(`Total so far ${fmtTime(state.timeTotal + state.time)}`, 640, 382, 16, PALETTE.muted, 'center', 'middle');
    text('Press Enter for the next maze', 640, 428, 19, PALETTE.player, 'center', 'middle', 700);
  }

  function drawOver(world, state, best, t) {
    drawMaze(world, state, t);
    drawFog(world, state, t);
    drawMinimap(world, state);
    drawSide(world, state);
    drawHud(world, state, best);
    context.fillStyle = 'rgba(11, 8, 23, 0.66)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(360, 200, 560, 320);
    text('The Long Night is lit.', 640, 268, 30, PALETTE.exit, 'center', 'middle', 700);
    const totalTime = state.timeTotal + state.time;
    const totalSteps = state.stepsTotal + state.steps;
    const totalFlies = state.fliesTotal + state.fliesGot;
    text(`Total time ${fmtTime(totalTime)}`, 640, 322, 20, PALETTE.text, 'center', 'middle', 600);
    text(`Total steps ${totalSteps} · Fireflies ${totalFlies}/12`, 640, 356, 18, PALETTE.text, 'center', 'middle');
    if (best != null) text(`Best full run: ${fmtTime(best)}`, 640, 392, 17, PALETTE.muted, 'center', 'middle');
    text('Press Enter to play again', 640, 452, 19, PALETTE.player, 'center', 'middle', 700);
  }

  return {
    draw(world, state, screen, best, t) {
      const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
      gradient.addColorStop(0, '#171226');
      gradient.addColorStop(1, '#0e0a1a');
      context.fillStyle = gradient;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      if (screen === SCREEN_TITLE) { drawTitle(world, state, best); return; }
      if (screen === SCREEN_PAUSED) { drawPaused(world, state, best, t); return; }
      if (screen === SCREEN_LEVEL) { drawLevel(world, state, best, t); return; }
      if (screen === SCREEN_OVER) { drawOver(world, state, best, t); return; }
      drawMaze(world, state, t);
      drawFog(world, state, t);
      drawMinimap(world, state);
      drawSide(world, state);
      drawHud(world, state, best);
    },
  };
}
