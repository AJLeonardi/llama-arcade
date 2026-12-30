# CLAUDE.md: mamma-may.io 2

A 2D canvas territory game (TypeScript, no libraries). How to play is in `README.md`.
The kids chose: the name, wool on grass, "Poof, start over" when yarn is crossed, and picking your llama.
Tests: `npx vitest run games/mamma-may-io-2`.

- `src/sim/` has no DOM, so it runs in the Node tests.
  - `world.ts`: `World`, a 128×128 grid (`owner`, `trail`; 0 = nobody, else llama id from 1) with a round meadow
    (`INSIDE`, radius `R`). `step(dt)` walks everyone; `enter` handles crossing yarn; `claim` flood-fills from the
    grid's corner and takes what the flood can't reach; `poof` clears a llama. Results come out in `events`.
    Your own yarn is safe to cross (kinder than Paper.io). `SPEED`, `TURN` and `HOME_R` are the feel knobs.
  - `bots.ts`: `Bot`: out, sideways, home; runs home if someone is near; `bold` (0..1) sets trip size and chasing.
- `src/llamas.ts`: the eight llamas (name, colours, extra). Add one here and it's in the picker and the game.
- `src/view/llama.ts`: draws a llama into 4 cached walking frames. `src/view/draw.ts`: `View`, everything else.
- `src/main.ts`: loop, steering, screens, scores, saving (`llama`, `best`). `window.__may` has `world()` and `mode()`.
