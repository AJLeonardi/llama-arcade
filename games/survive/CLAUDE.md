# CLAUDE.md: Survive

A first-person block world with disasters (three.js, TypeScript, no physics engine). How to play is in
`README.md`. Run commands from the repo root; this game's tests: `npx vitest run games/survive`.

## Code map

- `src/sim/`: rules, **no three.js or DOM**.
  - `blocks.ts`: `B` (ids; saved worlds use them, so only add at the end, and keep them under 64), `BLOCKS`
    (strength, `solid` = you bump into it, `opaque` = stops daylight, `seals` = keeps disasters out, `built` = holds
    in an earthquake), `TILES`, `PALETTE` (the block bar).
  - `world.ts`: `World`: 16³ chunks in all three directions, made from the seed when needed, plus `edits` (every
    change). `ground(x,z)` is the *natural* height, `sealTop` / `darkTop` the real highest block. `set()` marks
    chunks `dirty`. `worthDrawing()` skips buried and empty chunks. `blastAway()` is a world-ender: lowers `drop`
    everywhere, changes `skin` (`SKINS`), deletes edits above the new ground except Star Blocks, doors and the
    player's shelter. `save()` / `load()`: three letters per edit. `lookAt()`: what you're aiming at.
  - `shelter.ts`: `checkShelter()` spreads out from the player through open space: is it sealed, how far to the sky,
    which walls it touched, which ceiling blocks are loose.
  - `disasters.ts`: `DISASTERS` (`power` = wall strength needed, `depth` = or this deep, `tunnel` = open tunnel this
    long is safe, 0 = close every hole), `ready()` (used by the HUD, the cards and the hits alike), `exposure()`,
    `weakWalls()`, `crater()`, `crack()`.
  - `player.ts`: walking, auto-hop, flying, bumping.
- `src/run.ts`: `DisasterRun`, one disaster from countdown to end: the timeline, what it smashes, hearts lost.
- `src/view/`: `chunks.ts` (meshes + the world's shader: daylight, torches, the lamp you carry, fog; a few ms per
  frame), `textures.ts` (all block pictures, painted in code into one array texture), `sky.ts` (its own scene, drawn
  first; `MOODS`, `SKIES`, the huge things in the sky), `fx.ts` (bits, rain, bolts, falling rocks, the wave).
- `src/ui.ts`, `src/style.css`: HUD and screens. `src/sfx.ts`: its own sounds (needs noise).
- `src/main.ts`: input, digging/building, the loop, the 📺 second camera, saving (`gameStorage('survive')`: `world`,
  `me`). `window.__survive` has `player`, `world`, `B`, `run`, `health` for testing.

## Notes

- A world-ender's `depth` must be more than its `blast`, or a "safe" shelter loses its roof (tested).
- The world and sky shaders use plain screen colours (no three.js colour conversion); normal materials convert.
- Check screens at 844×390 (phone on its side).

## Ideas for later

Chaos mode (random disasters), furniture, volcanoes, animals to bring into the shelter, building together.
