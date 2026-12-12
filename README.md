# Emberwick Labyrinth — 12 seeded mazes, 2 BFS chaser types, fog-of-war minimap, keys + locked exit, timed runs
[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/t8pgfjkrvb-pixel/makefun-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/t8pgfjkrvb-pixel/makefun-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

You are the lantern keeper of Emberwick. Each labyrinth hides ember keys in
the dark; the exit door stays locked until you carry every key. Shades hunt
you relentlessly through the passages, wraiths race ahead to ambush you —
and your lantern only lights the cells around you, while the explored
minimap fills in as you go. Every run is timed and step-counted.

## How to play

| Action | Input |
| --- | --- |
| Move | WASD or arrow keys (smooth, cell to cell) |
| Pathfind | Click / tap any cell — the keeper walks the BFS shortest path |
| Touch | On-screen D-pad, bottom-left of the maze |
| Pause / resume | P or Esc |
| Restart level | R |
| Sound on/off | M |
| Start / next level / retry | Enter (or tap) |

Goal per level: collect all ember keys (1–3), then reach the exit door —
it turns green and reads EXIT OPEN once unlocked. Grab embers for +25
score, keys for +150. Getting caught costs one of 3 hearts (brief
invulnerability, the chaser is stunned); lose all 3 and the dark wins.
Clearing a level pays 300 + a time bonus (faster than par) + 100 per
heart left. Score carries across all 12 levels.

## Features (exact numbers)

- **12 seeded levels**, mazes growing 11×9 → 13×10 → 15×11 → 17×12 →
  19×13 → 21×15 → 23×16 → 25×17 → 27×19 → 29×20 → 31×22 → 31×23 cells.
- **Procedural generation**: recursive backtracker + 14% braiding (extra
  loops so you can dodge chasers), seeded RNG (mulberry32) — same seed,
  same maze; `?seed=` in the URL changes the whole campaign.
- **Exit** placed at the BFS-farthest cell from spawn; **keys** spread at
  distant cells; 8–22 score embers per level.
- **2 enemy AI types, both BFS pathfinding**: Shades repath straight to
  you; Wraiths target 3 cells ahead of your facing, burst at 2.85
  cells/s for 3.2 s, then patrol-cool-down at 1.1 cells/s. Chasers per
  level: 1, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7, **8**; speed scale 0.82×→1.22×.
- **Fog of war**: lantern radius 5.2 cells; explored cells stay dimly
  lit and accumulate on the **minimap** (player, keys, exit, chasers,
  explored %), which fills as you explore.
- **HUD at a glance**: level name + 12 progress dots, hearts, keys x/y,
  objective line, big TIME / STEPS / SCORE tiles, explored %, legend.
- Camera follows the keeper through mazes larger than the 856×672
  viewport; particles on pickups/hits/win; hurt flash; toasts.
- **Synthesized WebAudio** sound (steps, embers, keys, unlock, hurt,
  win/lose jingles) — zero audio files, M toggles.
- Title, pause, level-clear results (time/steps/embers/bonus/score),
  game-over and campaign-complete screens.

## Measured (headless test, this build)

- Solvability: **190 path checks** over 60 mazes (5 seeds × 12 levels) —
  every cell reachable, start→each key and key→exit paths all exist.
- Solution length (spawn→exit): **23–80 cells** across levels/seeds.
- Maze generation: **0.44 ms average** per maze.
- Screenshots are real captures of deterministic `?shot=` scenes
  (cover / chase / map / win), 1280×720.

## Source layout

```
game/index.html        canvas shell (no network, no libraries)
game/src/config.js     12-level table, tile/viewport constants
game/src/rng.js        seeded RNG (mulberry32 + FNV hash)
game/src/maze.js       recursive-backtracker gen, braiding, BFS dist/path, feature placement
game/src/enemies.js    shade/wraith AI (BFS hunt + ambush/burst/patrol)
game/src/input.js      keyboard, click-to-move, touch D-pad
game/src/audio.js      WebAudio synthesized SFX
game/src/render.js     maze viewport, fog, minimap, HUD panel, overlays
game/src/main.js       state, game loop, level flow, ?shot= scenes
main.ts                copies game/ + screenshots/ to output, writes dossier.json
serve.ts               local static server: `node serve.ts`
```

Run locally: `node serve.ts`, open http://localhost:8080.
Deterministic screenshot scenes: `?shot=cover|chase|map|win&seed=emberwick-2026`
(see `shots.json`).
