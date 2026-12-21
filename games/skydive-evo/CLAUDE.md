# CLAUDE.md: Skydiving Simulator Evo

A blocky 3D skydiving game (three.js, TypeScript, no physics engine). How to play is in `README.md`.
Run commands from the repo root (see the root `CLAUDE.md`); this game's tests: `npx vitest run games/skydive-evo`.

## Code map

- `src/sim/`: plain rules, **no three.js or DOM**, so it runs in the Node tests. Units are metres and seconds;
  y is up and the landing target is at x = z = 0.
  - `dive.ts`: `Dive`, one jump. Phases `plane` → / `balloon` → `freefall` → `canopy` → `landed`.
    `step(dt, input, realDt)`: `dt` is game time (sped up by the time buttons), `realDt` drives stunts so they
    look the same at any speed. The balloon's climb (`dh/dt = RISE + h/GROW`) and the fall above `FAST_FALL`
    (`speed = h / FAST_TAU`) are solved exactly, so one huge step works at x1000. Both are capped at the speed of
    light (`LIGHT`), and the balloon has no top (it stops at `FOREVER` = 1e300 m only so the numbers stay finite);
    `toggleStop()` stops/starts it. `timeScale(mode)` turns the time button (x1…x1000 or `'light'`) into the clock
    speed: in light mode the height grows 10× every `LIGHT_DECADE` (3) real seconds, and near a fly-by the clock
    slows so it lasts `FLYBY_SECONDS`. `maxTimeScale` says how fast
    the clock may run now (x1 once you're below 3 km, so the coins can't be skipped). Coins: a wiggly column
    from 1,450 m down to 350 m drifting toward the target (`makeCoins`), then a line from where the parachute
    opens to the target (`makeCanopyCoins`). Scoring and tuning constants are at the top.
  - `stunts.ts`: `STUNTS` (turns around x/y/z, points, stars to unlock, key), `unlockedStunts`, `nextStunt`.
  - `heights.ts`: `MILESTONES` passed on the balloon (to the edge of the universe and past), `FLYBYS` and
    `flybyAt(h)` (planets, Proxima, Andromeda: a window of ×`FLYBY_BAND` around their distance), `altitudeText`
    (ft → km → million/billion km → light-years), `speedText`, `timeText`.
- `src/view/`: three.js.
  - `models.ts`: `buildDiver` (root → `tilt` for the pose, pivot at the belly → `spin` for stunts), `pose()`,
    `buildChute`, `buildBalloon` (the envelope grows with height), `buildPlane`.
  - `world.ts`: `WorldView`: farmland, the airport (grass, runway along the plane's circle, buildings, trees),
    the target, block clouds, coins (one InstancedMesh), your shadow. Everything is in `group`, which main.ts
    moves to `-player` each frame (floating origin, so nothing shakes far out).
  - `space.ts`: `SpaceView`, a second scene in **kilometres**: the Earth (spins once per game day), its glow,
    the Moon, the Sun, stars, the planets from `planets.ts` (real radii; each slides down past the camera as
    `flybyAt`'s p goes 0→1), and a deep layer (no depth test) with the Milky Way, Andromeda, the Virgo cluster
    and far galaxy specks, faded in by height. Drawn first when you're above `SPACE_AT` (25 km); then the depth is cleared and the
    near scene (you, the balloon) is drawn on top.
- `src/ui/`: `ui.ts` (HUD, stunt and time buttons, title/pause/results/stunt-list screens, toasts; text only
  written on change), `sfx.ts` (sounds from `shared/sfx.ts`'s `tone()`), `style.css`.
- `src/main.ts`: renderer, the mode machine (`title`, `play`, `pause`, `results`), the loop (1/60 s sub-steps
  at x1, one big step when sped up), camera per phase (yaw is the player's in free fall, so steering doesn't
  swing; it follows your heading under the canopy), sky colour by height, wind streaks, re-entry flames,
  saving (`gameStorage('skydive-evo')`, key `save`: `{ stars, bestHeight, jumps }`).
  `window.__skydive` has `dive`, `save` and `start(how)` for poking from the console.

From `shared/`: `Controls`, `BoxBatch`, `Confetti`, `canvasTexture`, `tone()`/`unlock()`, plus `pwa`/`storage`/`home`.

## Tuning notes

- The plane circles the airport at `PLANE_R` = 450 m, so you exit ~450 m from the target. The coin column
  covers 150 m of that; the canopy (glide ratio 1.2) does the rest. The canopy coins aim for at most 1.0 × height.
- The canopy comes down at 10 m/s (really ~5) so a pull at `PULL_MAX` (800 m) is under 90 s of floating.
- Ground: the farmland is a subdivided plane 0.8 m below the airport grass (one big quad z-fought with it).
  The near camera's near/far planes scale with height.

## Ideas for later

Wingsuit, landing on the Moon, a wind that pushes you, friends to jump with, more stunts, outfits bought with stars.
