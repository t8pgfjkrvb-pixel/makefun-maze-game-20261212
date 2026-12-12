// Emberwick Labyrinth — level table. 12 seeded levels; mazes grow from
// 11x9 to 31x23 cells, keys 1->3, chasers 1->6, enemy speed scales up.
export const LEVELS = [
  { name: 'First Embers',    cols: 11, rows: 9,  keys: 1, shades: 1, wraiths: 0, embers: 8,  speed: 0.82 },
  { name: 'Cinder Rows',     cols: 13, rows: 10, keys: 1, shades: 1, wraiths: 0, embers: 10, speed: 0.88 },
  { name: 'The Cold Hearth', cols: 15, rows: 11, keys: 1, shades: 1, wraiths: 1, embers: 10, speed: 0.92 },
  { name: 'Ashen Gallery',   cols: 17, rows: 12, keys: 2, shades: 2, wraiths: 1, embers: 12, speed: 0.96 },
  { name: 'Lantern Deep',    cols: 19, rows: 13, keys: 2, shades: 2, wraiths: 1, embers: 12, speed: 1.00 },
  { name: 'Smokewick Halls', cols: 21, rows: 15, keys: 2, shades: 2, wraiths: 2, embers: 14, speed: 1.03 },
  { name: 'The Gloaming',    cols: 23, rows: 16, keys: 2, shades: 3, wraiths: 2, embers: 14, speed: 1.06 },
  { name: 'Ember Vaults',    cols: 25, rows: 17, keys: 3, shades: 3, wraiths: 2, embers: 16, speed: 1.09 },
  { name: 'Wraith Warren',   cols: 27, rows: 19, keys: 3, shades: 3, wraiths: 3, embers: 16, speed: 1.12 },
  { name: 'The Long Dark',   cols: 29, rows: 20, keys: 3, shades: 4, wraiths: 3, embers: 18, speed: 1.15 },
  { name: 'Furnace Heart',   cols: 31, rows: 22, keys: 3, shades: 4, wraiths: 3, embers: 20, speed: 1.18 },
  { name: 'Dawn Gate',       cols: 31, rows: 23, keys: 3, shades: 4, wraiths: 4, embers: 22, speed: 1.22 },
];
export const TILE = 46;
export const VIEW = { x: 24, y: 24, w: 856, h: 672 };
export const PANEL = { x: 904, y: 24, w: 352, h: 672 };
export const PLAYER_SPEED = 5.4; // cells per second
export const FOG_RADIUS = 5.2;   // cells of lantern light
