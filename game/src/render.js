// Rendering: lantern-lit maze viewport (camera follows the keeper),
// fog-of-war, explored minimap that fills as you go, HUD panel, overlays.
import { TILE, VIEW, PANEL, FOG_RADIUS } from './config.js';

export const COL = {
  bg: '#0b0e1a', panel: '#141a2e', panelEdge: '#2a3357',
  floorA: '#1c2340', floorB: '#181f38', floorDim: '#1a2140', floorDark: '#0d1120',
  wall: '#4a5a96', wallTop: '#7d92d6', wallDim: '#46548c', wallDark: '#161d38',
  gold: '#ffc94d', ember: '#ff8a3d', exit: '#3ddc97', exitLocked: '#8a5a2b',
  player: '#ffd166', shade: '#b388ff', wraith: '#4dd8e6',
  text: '#eef1ff', muted: '#9aa6cc', heart: '#ff5d73',
};

export function cameraFor(state) {
  const mw = state.maze.cols * TILE, mh = state.maze.rows * TILE;
  let cx = (state.player.px + 0.5) * TILE - VIEW.w / 2;
  let cy = (state.player.py + 0.5) * TILE - VIEW.h / 2;
  cx = mw <= VIEW.w ? (mw - VIEW.w) / 2 : Math.max(0, Math.min(mw - VIEW.w, cx));
  cy = mh <= VIEW.h ? (mh - VIEW.h) / 2 : Math.max(0, Math.min(mh - VIEW.h, cy));
  return { cx, cy };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function cellLight(state, x, y) {
  const d = Math.hypot(x - state.player.px, y - state.player.py);
  if (d <= FOG_RADIUS) return 1 - 0.35 * (d / FOG_RADIUS);
  return state.explored.has(x + ',' + y) ? 0.55 : 0;
}

export function drawMaze(ctx, state, t) {
  const { cx, cy } = cameraFor(state);
  ctx.save();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14); ctx.clip();
  ctx.fillStyle = COL.floorDark; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(state.maze.cols - 1, Math.ceil((cx + VIEW.w) / TILE));
  const y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(state.maze.rows - 1, Math.ceil((cy + VIEW.h) / TILE));
  // Floors
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const light = cellLight(state, x, y);
    const sx = VIEW.x + x * TILE - cx, sy = VIEW.y + y * TILE - cy;
    ctx.fillStyle = light === 0 ? COL.floorDark : light < 0.6 ? COL.floorDim : ((x + y) % 2 ? COL.floorA : COL.floorB);
    ctx.fillRect(sx, sy, TILE, TILE);
    if (light > 0.5 && (x * 7 + y * 13) % 11 === 0) { // faint stone speckle
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(sx + 9, sy + 12, 5, 3); ctx.fillRect(sx + 28, sy + 30, 6, 3);
    }
  }
  drawExit(ctx, state, cx, cy, t);
  for (const e of state.embers) if (!e.got) drawEmber(ctx, e, cx, cy, t, cellLight(state, e.x, e.y));
  for (const k of state.keys) if (!k.got) drawKey(ctx, k, cx, cy, t, cellLight(state, k.x, k.y));
  drawPathHint(ctx, state, cx, cy);
  // Walls (drawn after floor/items so passages read clearly)
  ctx.lineCap = 'round';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = state.maze.at(x, y), light = cellLight(state, x, y);
    const sx = VIEW.x + x * TILE - cx, sy = VIEW.y + y * TILE - cy;
    const segs = [];
    if (c.n) segs.push([sx, sy, sx + TILE, sy]);
    if (c.w) segs.push([sx, sy, sx, sy + TILE]);
    if (x === state.maze.cols - 1 && c.e) segs.push([sx + TILE, sy, sx + TILE, sy + TILE]);
    if (y === state.maze.rows - 1 && c.s) segs.push([sx, sy + TILE, sx + TILE, sy + TILE]);
    for (const [ax, ay, bx, by] of segs) {
      ctx.strokeStyle = light === 0 ? COL.wallDark : light < 0.6 ? COL.wallDim : COL.wall;
      ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      if (light >= 0.5) {
        ctx.strokeStyle = COL.wallTop; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ax, ay - 2); ctx.lineTo(bx, by - 2); ctx.stroke();
      }
    }
  }
  for (const e of state.enemies) drawEnemy(ctx, e, cx, cy, t, cellLight(state, Math.round(e.px), Math.round(e.py)));
  drawParticles(ctx, state, cx, cy);
  drawPlayer(ctx, state, cx, cy, t);
  // Lantern glow + vignette
  const px = VIEW.x + (state.player.px + 0.5) * TILE - cx, py = VIEW.y + (state.player.py + 0.5) * TILE - cy;
  const glow = ctx.createRadialGradient(px, py, 30, px, py, TILE * (FOG_RADIUS + 0.6));
  glow.addColorStop(0, 'rgba(255,190,80,0.16)'); glow.addColorStop(0.7, 'rgba(255,170,60,0.05)'); glow.addColorStop(1, 'rgba(4,6,16,0.34)');
  ctx.fillStyle = glow; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  if (state.hurtFlash > 0) { ctx.fillStyle = `rgba(255,60,80,${state.hurtFlash * 0.35})`; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h); }
  drawDpad(ctx);
  ctx.restore();
  ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 2;
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14); ctx.stroke();
}

function drawExit(ctx, state, cx, cy, t) {
  const { x, y } = state.exit, light = cellLight(state, x, y);
  if (light === 0 && !state.explored.has(x + ',' + y)) return;
  const sx = VIEW.x + x * TILE - cx, sy = VIEW.y + y * TILE - cy;
  const open = state.keysGot >= state.keys.length;
  const pulse = 0.75 + 0.25 * Math.sin(t * 3.2);
  ctx.save(); ctx.globalAlpha = Math.max(0.45, light);
  ctx.fillStyle = open ? 'rgba(61,220,151,0.25)' : 'rgba(255,170,60,0.16)';
  roundRect(ctx, sx + 4, sy + 4, TILE - 8, TILE - 8, 8); ctx.fill();
  // Door arch
  ctx.strokeStyle = open ? COL.exit : COL.gold; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(sx + TILE / 2, sy + TILE / 2 + 4, 13, Math.PI, 0);
  ctx.lineTo(sx + TILE / 2 + 13, sy + TILE - 7); ctx.lineTo(sx + TILE / 2 - 13, sy + TILE - 7); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = open ? COL.exit : COL.gold;
  ctx.globalAlpha *= pulse;
  ctx.beginPath(); ctx.arc(sx + TILE / 2, sy + TILE / 2 + 3, open ? 5 : 4, 0, 6.29); ctx.fill();
  ctx.globalAlpha = Math.max(0.45, light);
  ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(open ? 'EXIT OPEN' : 'LOCKED', sx + TILE / 2, sy + 11);
  ctx.restore();
}

function drawKey(ctx, k, cx, cy, t, light) {
  if (light === 0) return;
  const sx = VIEW.x + (k.x + 0.5) * TILE - cx, sy = VIEW.y + (k.y + 0.5) * TILE - cy + Math.sin(t * 2.6 + k.x) * 3;
  ctx.save(); ctx.globalAlpha = Math.max(0.5, light);
  const halo = ctx.createRadialGradient(sx, sy, 2, sx, sy, 24);
  halo.addColorStop(0, 'rgba(255,201,77,0.5)'); halo.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, 24, 0, 6.29); ctx.fill();
  ctx.strokeStyle = COL.gold; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(sx - 6, sy - 4, 6.5, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx - 1, sy + 1); ctx.lineTo(sx + 12, sy + 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 7, sy + 7); ctx.lineTo(sx + 12, sy + 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 11, sy + 11); ctx.lineTo(sx + 15, sy + 7); ctx.stroke();
  ctx.restore();
}

function drawEmber(ctx, e, cx, cy, t, light) {
  if (light === 0) return;
  const sx = VIEW.x + (e.x + 0.5) * TILE - cx, sy = VIEW.y + (e.y + 0.5) * TILE - cy + Math.sin(t * 3 + e.x * 2 + e.y) * 2;
  ctx.save(); ctx.globalAlpha = Math.max(0.45, light);
  ctx.fillStyle = COL.ember;
  ctx.beginPath(); ctx.moveTo(sx, sy - 8); ctx.quadraticCurveTo(sx + 6, sy + 2, sx, sy + 7);
  ctx.quadraticCurveTo(sx - 6, sy + 2, sx, sy - 8); ctx.fill();
  ctx.fillStyle = '#ffe3a3'; ctx.beginPath(); ctx.arc(sx, sy + 2, 2.6, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawPathHint(ctx, state, cx, cy) {
  if (!state.pathQueue || !state.pathQueue.length) return;
  ctx.save(); ctx.fillStyle = 'rgba(255,209,102,0.55)';
  for (const c of state.pathQueue) {
    ctx.beginPath();
    ctx.arc(VIEW.x + (c.x + 0.5) * TILE - cx, VIEW.y + (c.y + 0.5) * TILE - cy, 4, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawEnemy(ctx, e, cx, cy, t, light) {
  if (light === 0) return;
  const sx = VIEW.x + (e.px + 0.5) * TILE - cx, sy = VIEW.y + (e.py + 0.5) * TILE - cy + Math.sin(e.phase) * 2.5;
  const col = e.type === 'shade' ? COL.shade : COL.wraith;
  ctx.save(); ctx.globalAlpha = Math.max(0.55, light);
  const halo = ctx.createRadialGradient(sx, sy, 2, sx, sy, 27);
  halo.addColorStop(0, e.type === 'shade' ? 'rgba(179,136,255,0.45)' : 'rgba(77,216,230,0.45)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, 27, 0, 6.29); ctx.fill();
  // Ghost body with wavy hem
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(sx, sy - 4, 13, Math.PI, 0);
  ctx.lineTo(sx + 13, sy + 12);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(sx + 13 - i * 6.5 - 3.2, sy + 6 + Math.sin(t * 6 + i) * 2, sx + 13 - (i + 1) * 6.5, sy + 12);
  ctx.closePath(); ctx.fill();
  // Eyes (angry for wraith)
  ctx.fillStyle = '#10142a';
  ctx.beginPath(); ctx.arc(sx - 5, sy - 5, 2.6, 0, 6.29); ctx.arc(sx + 5, sy - 5, 2.6, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#10142a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  if (e.type === 'wraith') { ctx.moveTo(sx - 8, sy - 11); ctx.lineTo(sx - 2, sy - 8); ctx.moveTo(sx + 8, sy - 11); ctx.lineTo(sx + 2, sy - 8); }
  else { ctx.arc(sx, sy + 3, 4, 3.4, 6.0); }
  ctx.stroke();
  if (e.stun > 0) { ctx.fillStyle = COL.gold; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✦ ✦', sx, sy - 22); }
  ctx.restore();
}

function drawPlayer(ctx, state, cx, cy, t) {
  const p = state.player;
  const sx = VIEW.x + (p.px + 0.5) * TILE - cx, sy = VIEW.y + (p.py + 0.5) * TILE - cy;
  const bob = p.moving ? Math.abs(Math.sin(t * 11)) * 3 : Math.sin(t * 2.2) * 1.2;
  ctx.save();
  if (state.invuln > 0 && Math.floor(t * 9) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 15, 13, 4.5, 0, 0, 6.29); ctx.fill();
  // Cloak
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.moveTo(sx, sy - 17 - bob);
  ctx.quadraticCurveTo(sx + 14, sy - 6 - bob, sx + 12, sy + 14);
  ctx.quadraticCurveTo(sx, sy + 9, sx - 12, sy + 14);
  ctx.quadraticCurveTo(sx - 14, sy - 6 - bob, sx, sy - 17 - bob); ctx.fill();
  ctx.fillStyle = '#c7431f';
  ctx.beginPath(); ctx.moveTo(sx, sy - 17 - bob);
  ctx.quadraticCurveTo(sx + 14, sy - 6 - bob, sx + 12, sy + 14);
  ctx.quadraticCurveTo(sx + 4, sy + 10, sx + 3, sy - 4 - bob); ctx.closePath(); ctx.fill();
  // Hood + face
  ctx.fillStyle = '#f4a259'; ctx.beginPath(); ctx.arc(sx, sy - 10 - bob, 9.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe0bd'; ctx.beginPath(); ctx.arc(sx + p.faceX * 2, sy - 8 - bob, 6.4, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#26304f';
  ctx.beginPath(); ctx.arc(sx - 2.6 + p.faceX * 2, sy - 9 - bob, 1.5, 0, 6.29);
  ctx.arc(sx + 2.6 + p.faceX * 2, sy - 9 - bob, 1.5, 0, 6.29); ctx.fill();
  // Lantern in facing hand
  const lx = sx + (p.faceX !== 0 ? p.faceX * 15 : 14), ly = sy + 4 - bob + (p.faceY > 0 ? 4 : 0);
  const halo = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26);
  halo.addColorStop(0, 'rgba(255,214,120,0.85)'); halo.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(lx, ly, 26, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#5b4636'; ctx.lineWidth = 2.4;
  roundRect(ctx, lx - 5, ly - 7, 10, 13, 3); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(lx, ly, 3.6, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state, cx, cy) {
  ctx.save();
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(VIEW.x + (pt.x + 0.5) * TILE - cx, VIEW.y + (pt.y + 0.5) * TILE - cy, pt.r, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

// On-screen D-pad (touch): bottom-left of the viewport.
export const DPAD = { cx: VIEW.x + 86, cy: VIEW.y + VIEW.h - 86, r: 30, gap: 34 };
export function dpadHit(x, y) {
  const dirs = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];
  for (const [name, dx, dy] of dirs) {
    const bx = DPAD.cx + dx * DPAD.gap, by = DPAD.cy + dy * DPAD.gap;
    if (Math.hypot(x - bx, y - by) <= DPAD.r) return name;
  }
  return null;
}
function drawDpad(ctx) {
  const dirs = [['▲', 0, -1], ['▼', 0, 1], ['◀', -1, 0], ['▶', 1, 0]];
  ctx.save(); ctx.globalAlpha = 0.5;
  for (const [glyph, dx, dy] of dirs) {
    const bx = DPAD.cx + dx * DPAD.gap, by = DPAD.cy + dy * DPAD.gap;
    ctx.fillStyle = '#141a2e'; ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(bx, by, 26, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COL.text; ctx.font = '17px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(glyph, bx, by + 1);
  }
  ctx.restore(); ctx.textBaseline = 'alphabetic';
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
}

export function drawPanel(ctx, state) {
  ctx.save();
  ctx.fillStyle = COL.panel; roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 14); ctx.fill();
  ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  const x = PANEL.x + 24; let y = PANEL.y + 44;
  ctx.textAlign = 'left';
  ctx.fillStyle = COL.gold; ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText('EMBERWICK', x, y); y += 30;
  ctx.fillStyle = COL.text; ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText('LABYRINTH', x, y); y += 26;
  ctx.fillStyle = COL.muted; ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText(`Level ${state.levelIndex + 1} / 12 · ${state.level.name}`, x, y); y += 14;
  // Level progress dots
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i < state.levelIndex ? COL.exit : i === state.levelIndex ? COL.gold : '#2a3357';
    ctx.beginPath(); ctx.arc(x + 8 + i * 25, y + 8, 6, 0, 6.29); ctx.fill();
  }
  y += 44;
  // Hearts + keys
  ctx.font = '24px system-ui'; ctx.fillStyle = COL.heart;
  ctx.fillText('♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, 3 - state.hearts)), x, y);
  ctx.fillStyle = COL.gold; ctx.font = '700 19px system-ui';
  ctx.textAlign = 'right';
  ctx.fillText(`KEYS ${state.keysGot}/${state.keys.length}`, PANEL.x + PANEL.w - 24, y);
  ctx.textAlign = 'left'; y += 22;
  ctx.fillStyle = state.keysGot >= state.keys.length ? COL.exit : COL.muted;
  ctx.font = '700 15.5px system-ui';
  ctx.fillText(state.keysGot >= state.keys.length ? '▸ Exit is OPEN — run for the green door!' : `▸ Find ${state.keys.length - state.keysGot} more key${state.keys.length - state.keysGot > 1 ? 's' : ''} to unlock the exit`, x, y);
  y += 34;
  // Big stats row: time / steps / score
  const stats = [['TIME', fmtTime(state.time)], ['STEPS', String(state.steps)], ['SCORE', String(state.score)]];
  stats.forEach(([label, val], i) => {
    const sx = x + i * 104;
    ctx.fillStyle = '#0e1326'; roundRect(ctx, sx, y - 26, 96, 58, 10); ctx.fill();
    ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = COL.muted; ctx.font = '700 11px system-ui'; ctx.fillText(label, sx + 10, y - 8);
    ctx.fillStyle = COL.text; ctx.font = '900 25px system-ui'; ctx.fillText(val, sx + 10, y + 22);
  });
  y += 58;
  ctx.fillStyle = COL.muted; ctx.font = '600 13.5px system-ui';
  ctx.fillText(`Map explored ${state.exploredPct}% · Embers ${state.embersGot}/${state.embers.length}`, x, y); y += 12;
  drawMinimap(ctx, state, x, y, PANEL.w - 48, 196);
  y += 196 + 30;
  // Legend
  ctx.font = '600 14.5px system-ui';
  const legend = [
    [COL.gold, '✦  Ember key — unlocks the exit'],
    [COL.ember, '◆  Ember — +25 score'],
    [COL.shade, '●  Shade — hunts you relentlessly'],
    [COL.wraith, '●  Wraith — ambushes ahead, bursts fast'],
    [COL.exit, '▣  Exit door — green when open'],
  ];
  for (const [col, txt] of legend) { ctx.fillStyle = col; ctx.fillText(txt, x, y); y += 23; }
  y += 8;
  ctx.fillStyle = COL.muted; ctx.font = '600 13.5px system-ui';
  ctx.fillText('WASD / arrows move · click a cell to pathfind', x, y); y += 21;
  ctx.fillText('Touch D-pad · P pause · R restart · M sound ' + (state.muted ? 'OFF' : 'ON'), x, y);
  ctx.restore();
}

export function drawMinimap(ctx, state, x, y, w, h) {
  const { cols, rows } = state.maze;
  const s = Math.min(w / cols, (h - 24) / rows);
  const ox = x + (w - cols * s) / 2, oy = y + 24 + ((h - 24) - rows * s) / 2;
  ctx.save();
  ctx.fillStyle = '#0a0e1e'; roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = COL.muted; ctx.font = '700 11px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('EXPLORED MAP', x + 10, y + 17);
  for (const key of state.explored) {
    const [cx, cy] = key.split(',').map(Number);
    ctx.fillStyle = '#33406e';
    ctx.fillRect(ox + cx * s + 0.5, oy + cy * s + 0.5, s - 1, s - 1);
  }
  const dot = (cx, cy, col, r) => {
    ctx.fillStyle = col; ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * s, oy + (cy + 0.5) * s, r, 0, 6.29); ctx.fill();
  };
  if (state.explored.has(state.exit.x + ',' + state.exit.y))
    dot(state.exit.x, state.exit.y, state.keysGot >= state.keys.length ? COL.exit : COL.gold, Math.max(3, s * 0.42));
  for (const k of state.keys) if (!k.got && state.explored.has(k.x + ',' + k.y)) dot(k.x, k.y, COL.gold, Math.max(2.4, s * 0.3));
  for (const e of state.enemies) if (state.explored.has(Math.round(e.px) + ',' + Math.round(e.py)))
    dot(e.px, e.py, e.type === 'shade' ? COL.shade : COL.wraith, Math.max(2.4, s * 0.3));
  dot(state.player.px, state.player.py, '#ffffff', Math.max(3.2, s * 0.4));
  dot(state.player.px, state.player.py, COL.player, Math.max(2.2, s * 0.28));
  ctx.restore();
}

export function drawOverlay(ctx, state, t) {
  if (state.mode === 'playing') return;
  ctx.save();
  ctx.fillStyle = 'rgba(6,8,18,0.72)'; ctx.fillRect(0, 0, 1280, 720);
  const cx = 640; let y = 196;
  ctx.textAlign = 'center';
  const card = (h) => {
    ctx.fillStyle = 'rgba(20,26,46,0.96)'; roundRect(ctx, cx - 330, 140, 660, h, 20); ctx.fill();
    ctx.strokeStyle = COL.gold; ctx.lineWidth = 2.5; ctx.stroke();
  };
  if (state.mode === 'title') {
    card(440);
    ctx.fillStyle = COL.gold; ctx.font = '900 54px system-ui';
    ctx.fillText('EMBERWICK', cx, y + 16);
    ctx.fillStyle = COL.text; ctx.fillText('LABYRINTH', cx, y + 76);
    ctx.fillStyle = COL.muted; ctx.font = '600 19px system-ui';
    ctx.fillText('Carry the lantern. Steal the keys. Outrun the dark.', cx, y + 118);
    ctx.fillStyle = COL.text; ctx.font = '600 18px system-ui';
    ctx.fillText('12 seeded mazes · shades hunt, wraiths ambush', cx, y + 162);
    ctx.fillText('Find every ember key, then escape through the green door.', cx, y + 192);
    ctx.fillStyle = COL.gold; ctx.font = '800 22px system-ui';
    if (Math.floor(t * 1.6) % 2 === 0 || state.frozen) ctx.fillText('Press ENTER or tap to begin', cx, y + 252);
    ctx.fillStyle = COL.muted; ctx.font = '600 15px system-ui';
    ctx.fillText('WASD / arrows / click-to-move / touch D-pad · P pause · M sound', cx, y + 292);
  } else if (state.mode === 'paused') {
    card(300);
    ctx.fillStyle = COL.text; ctx.font = '900 46px system-ui'; ctx.fillText('PAUSED', cx, y + 30);
    ctx.fillStyle = COL.muted; ctx.font = '600 19px system-ui';
    ctx.fillText(`Level ${state.levelIndex + 1} · ${fmtTime(state.time)} · ${state.steps} steps`, cx, y + 78);
    ctx.fillStyle = COL.gold; ctx.font = '800 21px system-ui';
    ctx.fillText('P / Esc to resume · R to restart level', cx, y + 132);
  } else if (state.mode === 'win' || state.mode === 'campaign') {
    card(420);
    ctx.fillStyle = COL.exit; ctx.font = '900 46px system-ui';
    ctx.fillText(state.mode === 'campaign' ? 'DAWN BREAKS!' : 'LEVEL CLEAR!', cx, y + 10);
    ctx.fillStyle = COL.muted; ctx.font = '600 18px system-ui';
    ctx.fillText(state.mode === 'campaign' ? 'All 12 labyrinths escaped. The lantern rests.' : `${state.level.name} escaped`, cx, y + 48);
    const rows = [
      ['Time', fmtTime(state.time)], ['Steps', String(state.steps)],
      ['Embers', `${state.embersGot} / ${state.embers.length}`],
      ['Time bonus', '+' + state.lastBonus], ['Score', String(state.score)],
    ];
    ctx.font = '700 22px system-ui';
    rows.forEach(([k, v], i) => {
      ctx.textAlign = 'left'; ctx.fillStyle = COL.muted; ctx.fillText(k, cx - 170, y + 104 + i * 40);
      ctx.textAlign = 'right'; ctx.fillStyle = COL.text; ctx.fillText(v, cx + 170, y + 104 + i * 40);
    });
    ctx.textAlign = 'center'; ctx.fillStyle = COL.gold; ctx.font = '800 22px system-ui';
    ctx.fillText(state.mode === 'campaign' ? 'ENTER — play again from Level 1' : `ENTER — Level ${state.levelIndex + 2}`, cx, y + 340);
  } else if (state.mode === 'lose') {
    card(360);
    ctx.fillStyle = COL.heart; ctx.font = '900 46px system-ui'; ctx.fillText('THE DARK WINS', cx, y + 16);
    ctx.fillStyle = COL.muted; ctx.font = '600 19px system-ui';
    ctx.fillText(`Caught in ${state.level.name} after ${fmtTime(state.time)} · ${state.steps} steps`, cx, y + 64);
    ctx.fillStyle = COL.text; ctx.font = '700 22px system-ui';
    ctx.fillText('Score ' + state.score, cx, y + 112);
    ctx.fillStyle = COL.gold; ctx.font = '800 22px system-ui';
    ctx.fillText('ENTER — retry this level', cx, y + 176);
  }
  ctx.restore();
}

export function render(ctx, state, t) {
  ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, 1280, 720);
  drawMaze(ctx, state, t);
  drawPanel(ctx, state);
  drawOverlay(ctx, state, t);
  if (state.toast && state.toastT > 0) {
    ctx.save(); ctx.globalAlpha = Math.min(1, state.toastT);
    ctx.fillStyle = 'rgba(14,19,38,0.92)';
    const w = ctx.measureText(state.toast).width;
    ctx.font = '800 20px system-ui';
    const tw = ctx.measureText(state.toast).width + 44;
    roundRect(ctx, VIEW.x + (VIEW.w - tw) / 2, VIEW.y + 18, tw, 44, 12); ctx.fill();
    ctx.strokeStyle = COL.gold; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = COL.text; ctx.textAlign = 'center';
    ctx.fillText(state.toast, VIEW.x + VIEW.w / 2, VIEW.y + 47);
    ctx.restore();
  }
}
