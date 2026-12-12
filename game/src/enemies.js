// Enemy AI: two chaser types, both BFS-pathfind through the maze.
//  - Shade: relentless hunter, repaths to the player every step.
//  - Wraith: ambusher, targets the cell ahead of the player's facing;
//    faster in bursts, then drifts (patrol) while "cooling down".
import { bfsPath, openNeighbours } from './maze.js';
import { makeRng, rngInt } from './rng.js';

export function spawnEnemies(maze, seed, shadeCount, wraithCount, minDist, distFromStart) {
  const rng = makeRng(seed + ':foes');
  const spots = maze.cells.filter(c => distFromStart[c.y * maze.cols + c.x] >= minDist);
  const enemies = [];
  const used = new Set();
  const take = () => {
    for (let tries = 0; tries < 60 && spots.length; tries++) {
      const c = spots[rngInt(rng, spots.length)];
      const k = c.x + ',' + c.y;
      if (!used.has(k)) { used.add(k); return c; }
    }
    return null;
  };
  for (let i = 0; i < shadeCount; i++) { const c = take(); if (c) enemies.push(makeEnemy('shade', c.x, c.y)); }
  for (let i = 0; i < wraithCount; i++) { const c = take(); if (c) enemies.push(makeEnemy('wraith', c.x, c.y)); }
  return enemies;
}

export function makeEnemy(type, x, y) {
  return {
    type, cx: x, cy: y, px: x, py: y, // cell + smooth pixel-cell position
    path: [], stepTimer: 0, phase: Math.random() * 6.28,
    burst: 0, cooldown: 0, patrolTarget: null,
  };
}

// Decide the next cell for an enemy. Returns {x,y} or null (stay).
export function enemyNextCell(enemy, maze, player, rng) {
  let tx = player.cx, ty = player.cy;
  if (enemy.type === 'wraith') {
    if (enemy.cooldown > 0) {
      // Patrol: wander toward a random nearby reachable cell.
      if (!enemy.patrolTarget || (enemy.cx === enemy.patrolTarget.x && enemy.cy === enemy.patrolTarget.y)) {
        const opts = openNeighbours(maze, enemy.cx, enemy.cy);
        if (!opts.length) return null;
        const c = opts[rngInt(rng, opts.length)];
        enemy.patrolTarget = { x: c.x, y: c.y };
      }
      return enemy.patrolTarget;
    }
    // Ambush: aim 3 cells ahead of where the player faces.
    tx = Math.max(0, Math.min(maze.cols - 1, player.cx + player.faceX * 3));
    ty = Math.max(0, Math.min(maze.rows - 1, player.cy + player.faceY * 3));
    if (tx === enemy.cx && ty === enemy.cy) { tx = player.cx; ty = player.cy; }
  }
  const path = bfsPath(maze, enemy.cx, enemy.cy, tx, ty);
  if (!path || path.length < 2) {
    // Already on target (ambush point) — head straight for the player.
    const direct = bfsPath(maze, enemy.cx, enemy.cy, player.cx, player.cy);
    return direct && direct.length > 1 ? direct[1] : null;
  }
  return path[1];
}

// Advance enemies by dt seconds. Speeds are cells/second; wraith bursts.
export function updateEnemies(enemies, maze, player, dt, rng, speedScale) {
  for (const e of enemies) {
    e.phase += dt * 4;
    if (e.type === 'wraith') {
      if (e.cooldown > 0) e.cooldown -= dt;
      else { e.burst += dt; if (e.burst > 3.2) { e.burst = 0; e.cooldown = 2.4; } }
    }
    const base = e.type === 'shade' ? 2.05 : (e.cooldown > 0 ? 1.1 : 2.85);
    const speed = base * speedScale;
    // Smooth-move toward current cell centre; on arrival pick next cell.
    const dx = e.cx - e.px, dy = e.cy - e.py;
    const d = Math.hypot(dx, dy);
    if (d < 0.02) {
      e.px = e.cx; e.py = e.cy;
      e.stepTimer -= dt;
      if (e.stepTimer <= 0) {
        const next = enemyNextCell(e, maze, player, rng);
        if (next) { e.cx = next.x; e.cy = next.y; }
        e.stepTimer = 1 / speed;
      }
    } else {
      const step = Math.min(d, speed * dt);
      e.px += (dx / d) * step; e.py += (dy / d) * step;
    }
  }
}
