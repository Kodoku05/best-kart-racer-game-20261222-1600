# Mango Drift GP — 8 karts, 3 tracks, drift-boosts, comeback items, hidden shortcuts

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Kodoku05/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Kodoku05/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original kart racer that runs in a desktop browser from static files —
no build step, no network requests, no assets. Every kart, palm tree,
item icon and sound is drawn or synthesized in code.

## The game

- **8 racers, 3 laps** on three hand-built circuits: Papaya Bay Circuit
  (sunset coast), Tamarind Ridge (highland switchbacks) and Lantern
  Market GP (night bazaar streets). You start P5 and fight through.
- **Drift-boosts**: hold SHIFT through a bend, charge blue then orange,
  release for the boost. Skid marks, smoke and a charge meter sell it.
- **Comeback items** from `?` boxes, weighted by race position — leaders
  draw defence, last place draws the race-flipping Starfruit:
  Turbo Chili (boost), Coconut (homing, spins one kart exactly once),
  Papaya Slick (dropped trap), Bubble Shield (blocks one hit) and
  Starfruit (fast, untouchable, spins rivals on contact).
- **A dirt shortcut on every track**, signposted but risky: cut the
  hairpin, keep it tidy, gain about two seconds.
- Boost pads, off-road slowdown, rubber-banded rival AI that brakes for
  curvature, drifts the long bends and spends its items.
- Full race HUD: position, lap counter, race clock, best lap, standings
  tower with held items, item slot, speedometer, drift meter and a live
  minimap with the shortcut dashed in.
- Synthesized WebAudio: engine pitch follows speed, drift skid, item
  jingles, countdown, lap and finish fanfares, and a marimba race loop.
  M or the Sound button mutes.

## Controls

| Input | Action |
| --- | --- |
| Arrows / WASD | drive |
| SHIFT (or X) | drift — release for boost |
| SPACE / right-click | use item |
| Hold left mouse | steer toward the pointer (and accelerate) |
| P / ESC | pause |
| R | restart |
| M | mute |

## Run it

Serve `game/` with any static HTTP server, or:

```sh
node serve.ts   # http://localhost:8080
```

Hand-in program (Node 22, standard library only): `node main.ts` copies
`game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and
writes `dossier.json` via the kit's `buildDossier`.

## Layout

- `game/src/tracks.js` — circuit definitions, spline centreline, scenery
- `game/src/kart.js` — kart physics, drift-boost, rival AI, lap progress
- `game/src/items.js` — item boxes, position-weighted draws, projectiles
- `game/src/render.js` — world, karts, HUD, menu and results rendering
- `game/src/audio.js` — synthesized engine, SFX and music
- `game/src/input.js` — keyboard + mouse
- `game/src/main.js` — race state machine, collisions, screenshot staging

MIT licensed. Built for the make.fun kart racer bounty.
