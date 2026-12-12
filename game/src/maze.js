// Maze generation: recursive backtracker on a cell grid, then braiding
// (knocking out extra walls) so loops give escape routes from chasers.
// Grid cells hold wall flags N/E/S/W. BFS gives distances + paths.
import { makeRng, rngInt, shuffle } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opp: 's' },
  { dx: 1, dy: 0, wall: 'e', opp: 'w' },
  { dx: 0, dy: 1, wall: 's', opp: 'n' },
  { dx: -1, dy: 0, wall: 'w', opp: 'e' },
];

export function generateMaze(cols, rows, seed, braidChance = 0.14) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    cells.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  // Recursive backtracker (iterative stack).
  const stack = [at(0, 0)]; at(0, 0).seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = DIRS.filter(d => { const nb = at(cur.x + d.dx, cur.y + d.dy); return nb && !nb.seen; });
    if (!opts.length) { stack.pop(); continue; }
    const d = opts[rngInt(rng, opts.length)];
    const nb = at(cur.x + d.dx, cur.y + d.dy);
    cur[d.wall] = false; nb[d.opp] = false; nb.seen = true; stack.push(nb);
  }
  // Braiding: remove some remaining internal walls to create loops.
  let loops = 0;
  for (const c of cells) for (const d of [DIRS[1], DIRS[2]]) {
    const nb = at(c.x + d.dx, c.y + d.dy);
    if (nb && c[d.wall] && rng() < braidChance) { c[d.wall] = false; nb[d.opp] = false; loops++; }
  }
  for (const c of cells) delete c.seen;
  return { cols, rows, cells, at, loops };
}

export function openNeighbours(maze, x, y) {
  const c = maze.at(x, y); if (!c) return [];
  const out = [];
  for (const d of DIRS) if (!c[d.wall]) { const nb = maze.at(x + d.dx, y + d.dy); if (nb) out.push(nb); }
  return out;
}

// BFS distance field from (sx,sy); -1 = unreachable.
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const q = [[sx, sy]]; dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < q.length; head++) {
    const [x, y] = q[head];
    for (const nb of openNeighbours(maze, x, y)) {
      const i = nb.y * maze.cols + nb.x;
      if (dist[i] === -1) { dist[i] = dist[y * maze.cols + x] + 1; q.push([nb.x, nb.y]); }
    }
  }
  return dist;
}

// BFS shortest path (array of {x,y} incl. both ends) or null.
export function bfsPath(maze, sx, sy, tx, ty) {
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const q = [[sx, sy]]; prev[sy * maze.cols + sx] = -1;
  for (let head = 0; head < q.length; head++) {
    const [x, y] = q[head];
    if (x === tx && y === ty) break;
    for (const nb of openNeighbours(maze, x, y)) {
      const i = nb.y * maze.cols + nb.x;
      if (prev[i] === -2) { prev[i] = y * maze.cols + x; q.push([nb.x, nb.y]); }
    }
  }
  const ti = ty * maze.cols + tx;
  if (prev[ti] === -2) return null;
  const path = []; let cur = ti;
  while (cur !== -1) { path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) }); cur = prev[cur]; }
  return path.reverse();
}

// Place exit at farthest cell from start; keys spread at far dead-ends /
// distant cells; embers (score pickups) scattered. All seeded.
export function placeFeatures(maze, seed, keyCount, emberCount) {
  const rng = makeRng(seed + ':feat');
  const dist = bfsDistances(maze, 0, 0);
  let exit = { x: maze.cols - 1, y: maze.rows - 1 }, best = -1;
  for (const c of maze.cells) { const d = dist[c.y * maze.cols + c.x]; if (d > best) { best = d; exit = { x: c.x, y: c.y }; } }
  const taken = new Set(['0,0', exit.x + ',' + exit.y]);
  const far = maze.cells
    .filter(c => !taken.has(c.x + ',' + c.y))
    .sort((a, b) => dist[b.y * maze.cols + b.x] - dist[a.y * maze.cols + a.x]);
  const keys = [];
  for (const c of far) {
    if (keys.length >= keyCount) break;
    if (keys.every(k => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) >= 4)) { keys.push({ x: c.x, y: c.y, got: false }); taken.add(c.x + ',' + c.y); }
  }
  while (keys.length < keyCount && far.length) { const c = far.shift(); if (!taken.has(c.x + ',' + c.y)) { keys.push({ x: c.x, y: c.y, got: false }); taken.add(c.x + ',' + c.y); } }
  const rest = shuffle(rng, maze.cells.filter(c => !taken.has(c.x + ',' + c.y)).slice());
  const embers = rest.slice(0, emberCount).map(c => ({ x: c.x, y: c.y, got: false }));
  return { exit, keys, embers, solutionLength: best };
}
