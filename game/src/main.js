// Emberwick Labyrinth — game state, loop, level flow, shot scenes.
// You are the lantern keeper: grab every ember key, dodge shades (BFS
// hunters) and wraiths (ambushers), escape through the exit door.
// The explored minimap fills in as your lantern reveals the maze.
import { LEVELS, TILE, VIEW, PLAYER_SPEED, FOG_RADIUS } from './config.js';
import { generateMaze, placeFeatures, bfsDistances, bfsPath, openNeighbours } from './maze.js';
import { spawnEnemies, updateEnemies } from './enemies.js';
import { makeRng } from './rng.js';
import { createInput, DIR_VECTORS } from './input.js';
import { render, cameraFor, dpadHit } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const baseSeed = params.get('seed') || 'emberwick-2026';
const shotName = params.get('shot');

const state = {
  mode: 'title', frozen: false, levelIndex: 0, level: LEVELS[0],
  maze: null, exit: { x: 0, y: 0 }, keys: [], embers: [], enemies: [],
  player: { cx: 0, cy: 0, px: 0, py: 0, faceX: 1, faceY: 0, moving: false },
  explored: new Set(), exploredPct: 0, pathQueue: [], particles: [],
  hearts: 3, keysGot: 0, embersGot: 0, time: 0, steps: 0, score: 0,
  invuln: 0, hurtFlash: 0, lastBonus: 0, toast: '', toastT: 0, muted: false,
  rng: makeRng(baseSeed + ':play'),
};

function toast(msg) { state.toast = msg; state.toastT = 2.6; }

function loadLevel(index, keepScore, seedOverride) {
  const level = LEVELS[index];
  const seed = seedOverride || `${baseSeed}:L${index + 1}`;
  const maze = generateMaze(level.cols, level.rows, seed);
  const feats = placeFeatures(maze, seed, level.keys, level.embers);
  const dist = bfsDistances(maze, 0, 0);
  state.levelIndex = index; state.level = level; state.maze = maze;
  state.exit = feats.exit; state.keys = feats.keys; state.embers = feats.embers;
  state.enemies = spawnEnemies(maze, seed, level.shades, level.wraiths, Math.floor(level.cols * 0.55), dist);
  state.player = { cx: 0, cy: 0, px: 0, py: 0, faceX: 1, faceY: 0, moving: false };
  state.explored = new Set(); state.pathQueue = []; state.particles = [];
  state.hearts = 3; state.keysGot = 0; state.embersGot = 0;
  state.time = 0; state.steps = 0; state.invuln = 0; state.hurtFlash = 0;
  if (!keepScore) state.score = 0;
  state.solutionLength = feats.solutionLength;
  revealAround();
}

function revealAround() {
  const { px, py } = state.player;
  const r = Math.ceil(FOG_RADIUS);
  for (let y = Math.max(0, Math.floor(py) - r); y <= Math.min(state.maze.rows - 1, Math.ceil(py) + r); y++)
    for (let x = Math.max(0, Math.floor(px) - r); x <= Math.min(state.maze.cols - 1, Math.ceil(px) + r); x++)
      if (Math.hypot(x - px, y - py) <= FOG_RADIUS) state.explored.add(x + ',' + y);
  state.exploredPct = Math.round(100 * state.explored.size / (state.maze.cols * state.maze.rows));
}

function burst(cx, cy, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.29, sp = 0.8 + Math.random() * 2.2;
    state.particles.push({
      x: cx + (Math.random() - 0.5) * 0.3, y: cy + (Math.random() - 0.5) * 0.3,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.7,
      life: 0.55 + Math.random() * 0.4, maxLife: 0.9, r: 2 + Math.random() * 3, color,
    });
  }
}

function onEnterCell() {
  const p = state.player;
  state.steps++; sfx.step();
  for (const e of state.embers) if (!e.got && e.x === p.cx && e.y === p.cy) {
    e.got = true; state.embersGot++; state.score += 25; sfx.ember();
    burst(p.cx, p.cy, '#ff8a3d', 10);
  }
  for (const k of state.keys) if (!k.got && k.x === p.cx && k.y === p.cy) {
    k.got = true; state.keysGot++; state.score += 150; sfx.key();
    burst(p.cx, p.cy, '#ffc94d', 22);
    if (state.keysGot >= state.keys.length) { sfx.unlock(); toast('All keys found — the EXIT is OPEN!'); }
    else toast(`Key ${state.keysGot} of ${state.keys.length} — keep searching!`);
  }
  if (p.cx === state.exit.x && p.cy === state.exit.y) {
    if (state.keysGot >= state.keys.length) winLevel();
    else toast(`Locked — ${state.keys.length - state.keysGot} key(s) still hidden in the dark`);
  }
}

function winLevel() {
  const par = state.solutionLength * 1.6;
  state.lastBonus = Math.max(0, Math.round((par - state.time) * 5)) + state.hearts * 100;
  state.score += 300 + state.lastBonus;
  sfx.win(); burst(state.exit.x, state.exit.y, '#3ddc97', 40);
  state.mode = state.levelIndex >= LEVELS.length - 1 ? 'campaign' : 'win';
}

function hurt(enemy) {
  state.hearts--; state.invuln = 2.2; state.hurtFlash = 1; sfx.hurt();
  burst(state.player.cx, state.player.cy, '#ff5d73', 20);
  enemy.stun = 1.6; enemy.cooldown = Math.max(enemy.cooldown || 0, 1.6);
  if (state.hearts <= 0) { state.mode = 'lose'; sfx.lose(); }
  else toast(`Caught by a ${enemy.type}! ${state.hearts} heart(s) left`);
}

function tryStep(dirName) {
  const [dx, dy] = DIR_VECTORS[dirName];
  const p = state.player;
  p.faceX = dx; p.faceY = dy;
  const cell = state.maze.at(p.cx, p.cy);
  const wall = dy === -1 ? cell.n : dy === 1 ? cell.s : dx === 1 ? cell.e : cell.w;
  if (wall) return false;
  p.cx += dx; p.cy += dy; p.moving = true;
  return true;
}

function updatePlayer(dt) {
  const p = state.player;
  const dx = p.cx - p.px, dy = p.cy - p.py, d = Math.hypot(dx, dy);
  if (d > 0.001) {
    const step = Math.min(d, PLAYER_SPEED * dt);
    p.px += (dx / d) * step; p.py += (dy / d) * step;
    if (Math.hypot(p.cx - p.px, p.cy - p.py) < 0.02) { p.px = p.cx; p.py = p.cy; onEnterCell(); }
    revealAround();
    return;
  }
  p.moving = false;
  if (state.pathQueue.length) {
    const next = state.pathQueue[0];
    const dirName = next.x > p.cx ? 'right' : next.x < p.cx ? 'left' : next.y > p.cy ? 'down' : 'up';
    if (tryStep(dirName)) state.pathQueue.shift(); else state.pathQueue = [];
    return;
  }
  const dir = input.heldDirection();
  if (dir) tryStep(dir);
}

function update(dt) {
  if (state.toastT > 0) state.toastT -= dt;
  state.particles = state.particles.filter(pt => {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 2.4 * dt;
    return pt.life > 0;
  });
  if (state.mode !== 'playing') return;
  state.time += dt;
  if (state.invuln > 0) state.invuln -= dt;
  if (state.hurtFlash > 0) state.hurtFlash = Math.max(0, state.hurtFlash - dt * 2.2);
  updatePlayer(dt);
  for (const e of state.enemies) if (e.stun > 0) e.stun -= dt;
  updateEnemies(state.enemies.filter(e => !(e.stun > 0)), state.maze, state.player, dt, state.rng, state.level.speed);
  if (state.invuln <= 0) for (const e of state.enemies) {
    if (Math.hypot(e.px - state.player.px, e.py - state.player.py) < 0.55) { hurt(e); break; }
  }
}

function startRun() { loadLevel(0, false); state.mode = 'playing'; toast('Find the ember key, then reach the exit!'); }

const input = createInput(canvas, {
  dpadHit,
  onAnyKey() {},
  onPause() {
    if (state.mode === 'playing') { state.mode = 'paused'; sfx.click(); }
    else if (state.mode === 'paused') { state.mode = 'playing'; sfx.click(); }
  },
  onMute() { state.muted = !state.muted; setMuted(state.muted); toast(state.muted ? 'Sound off' : 'Sound on'); },
  onRestart() {
    if (state.mode === 'playing' || state.mode === 'paused' || state.mode === 'lose') {
      const keep = state.score; loadLevel(state.levelIndex, true); state.score = keep;
      state.mode = 'playing'; toast('Level restarted — fresh lantern oil');
    }
  },
  onConfirm() {
    if (state.mode === 'title') startRun();
    else if (state.mode === 'win') { loadLevel(state.levelIndex + 1, true); state.mode = 'playing'; toast(`Level ${state.levelIndex + 1}: ${state.level.name}`); }
    else if (state.mode === 'campaign') startRun();
    else if (state.mode === 'lose') { loadLevel(state.levelIndex, true); state.mode = 'playing'; }
  },
  onTap(x, y) {
    if (state.mode === 'title') { startRun(); return; }
    if (state.mode === 'win' || state.mode === 'campaign' || state.mode === 'lose') { this.onConfirm(); return; }
    if (state.mode !== 'playing') return;
    const { cx, cy } = cameraFor(state);
    const tx = Math.floor((x - VIEW.x + cx) / TILE), ty = Math.floor((y - VIEW.y + cy) / TILE);
    if (tx < 0 || ty < 0 || tx >= state.maze.cols || ty >= state.maze.rows) return;
    const path = bfsPath(state.maze, state.player.cx, state.player.cy, tx, ty);
    if (path && path.length > 1) { state.pathQueue = path.slice(1); sfx.click(); }
  },
});

// ---- Deterministic screenshot scenes (?shot=cover|chase|map|win) ----
function exploreAlong(path, frac) {
  const n = Math.floor(path.length * frac);
  for (let i = 0; i < n; i++) {
    state.player.px = path[i].x; state.player.py = path[i].y;
    revealAround();
  }
}
function setupShot(name) {
  state.frozen = true;
  if (name === 'cover') {
    loadLevel(3, false); // Ashen Gallery 17x12, 2 keys, 3 chasers
    const path = bfsPath(state.maze, 0, 0, state.exit.x, state.exit.y);
    exploreAlong(path, 0.62);
    const at = path[Math.floor(path.length * 0.55)];
    Object.assign(state.player, { cx: at.x, cy: at.y, px: at.x, py: at.y, faceX: 1, faceY: 0, moving: true });
    state.keys[0].got = true; state.keysGot = 1;
    state.embers.slice(0, 5).forEach(e => { e.got = true; }); state.embersGot = 5;
    state.time = 74; state.steps = 118; state.score = 425; state.hearts = 3;
    placeEnemyNear(0, at, 4); placeEnemyNear(1, at, 6); placeEnemyNear(2, at, 7);
    revealAround(); toast('Key 1 of 2 — one more hides in the dark');
    state.mode = 'playing';
  } else if (name === 'chase') {
    let chaseSeed = baseSeed + ':L5';
    for (let v = 0; v < 40; v++) {
      const cand = `${baseSeed}:chase${v}`;
      const mz = generateMaze(LEVELS[4].cols, LEVELS[4].rows, cand);
      const ft = placeFeatures(mz, cand, LEVELS[4].keys, LEVELS[4].embers);
      const k = ft.keys[0];
      if (k.x >= 5 && k.x <= LEVELS[4].cols - 6 && k.y >= 4 && k.y <= LEVELS[4].rows - 5) { chaseSeed = cand; break; }
    }
    loadLevel(4, false, chaseSeed); // Lantern Deep 19x13
    const key = state.keys[0];
    const path = bfsPath(state.maze, 0, 0, key.x, key.y);
    exploreAlong(path, 0.82);
    const at = path[Math.max(0, path.length - 4)];
    Object.assign(state.player, { cx: at.x, cy: at.y, px: at.x, py: at.y, faceX: 1, faceY: 0, moving: true });
    state.time = 96; state.steps = 154; state.score = 300; state.hearts = 2;
    placeEnemyNear(0, at, 2); placeEnemyNear(1, at, 3); placeEnemyNear(2, at, 5);
    revealAround(); toast('The key is close — but so are they!');
    state.mode = 'playing';
  } else if (name === 'map') {
    loadLevel(7, false); // Ember Vaults 25x17, 3 keys
    const path = bfsPath(state.maze, 0, 0, state.exit.x, state.exit.y);
    exploreAlong(path, 0.78);
    const at = path[Math.floor(path.length * 0.7)];
    Object.assign(state.player, { cx: at.x, cy: at.y, px: at.x, py: at.y, faceX: 0, faceY: 1, moving: true });
    state.keys[0].got = true; state.keys[1].got = true; state.keysGot = 2;
    state.embers.slice(0, 9).forEach(e => { e.got = true; }); state.embersGot = 9;
    state.time = 183; state.steps = 342; state.score = 925; state.hearts = 3;
    placeEnemyNear(0, at, 5); placeEnemyNear(3, at, 6);
    revealAround(); state.mode = 'playing';
  } else if (name === 'win') {
    loadLevel(3, false);
    const path = bfsPath(state.maze, 0, 0, state.exit.x, state.exit.y);
    exploreAlong(path, 1);
    Object.assign(state.player, { cx: state.exit.x, cy: state.exit.y, px: state.exit.x, py: state.exit.y, faceX: 1, faceY: 0 });
    state.keys.forEach(k => { k.got = true; }); state.keysGot = state.keys.length;
    state.embers.slice(0, 8).forEach(e => { e.got = true; }); state.embersGot = 8;
    state.time = 88; state.steps = 141; state.hearts = 3;
    state.lastBonus = 415; state.score = 1315;
    revealAround(); state.mode = 'win';
  }
  render(ctx, state, 1.25);
  window.__shotReady = true;
}
function placeEnemyNear(i, at, dist) {
  const e = state.enemies[i]; if (!e) return;
  const distField = bfsDistances(state.maze, at.x, at.y);
  let bestCell = null, bestErr = 1e9;
  for (const c of state.maze.cells) {
    const d = distField[c.y * state.maze.cols + c.x];
    if (d > 0 && Math.abs(d - dist) < bestErr) { bestErr = Math.abs(d - dist); bestCell = c; }
  }
  if (bestCell) Object.assign(e, { cx: bestCell.x, cy: bestCell.y, px: bestCell.x, py: bestCell.y });
}

loadLevel(0, false);
if (shotName) {
  setupShot(shotName);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt);
    render(ctx, state, now / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
window.__emberwick = state; // handy for local testing
