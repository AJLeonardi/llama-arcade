# CLAUDE.md: Llamapoly

A 2D property-trading board game (TypeScript, DOM + CSS, no canvas): the kid against 1–3 computer llamas
on one device. How to play is in `README.md`. Run commands from the repo root; this game's tests:
`npx vitest run games/llamapoly`.

## Code map

- `src/sim/` is plain data and functions, **no DOM**, so the tests play whole games in Node.
  - `board.ts`: `SPACES` (40, clockwise from Start; props have `group`, `price`, `house`, `rent[0..5]`),
    `GROUPS` (colours), constants (`PEN`, `START_PAY`, bank house/hotel counts), mortgage helpers.
  - `cards.ts`: the 🍀 Lucky Llama and 🌾 Hay Bale piles (`CARDS`, each with an `Effect`).
  - `rules.ts`: the `Game` state (plain JSON, saved as is), `newGame`, `rent`, building (`whyNotBuild`,
    `build`, `canSell`, `sell`; `houses = 5` is a hotel), mortgages, `raisable`/`netWorth`, `bankrupt`,
    trades (`whyNotTrade`, `applyTrade`, 10% fee on mortgaged places), `say` (the log) and `youGrammar`
    (the kid's player is called "You", so "You pays" → "You pay").
  - `turn.ts`: `playTurn(g, env)`: the whole turn as async code (manage → Pen → roll/move/land loop with
    doubles → manage), auctions, `pay` (asks the payer to `raise` money, else bankrupt), cards. Every choice
    goes to a `Decider`; everything that happens goes to `env.show(ev)` so the screen can animate it.
  - `ai.ts`: the computer llamas' `Decider` (`aiDecider({ askHuman })`): buying, bidding, building, raising
    money, the Pen, and trades (`aiWantTrade` looks for the last piece of a set; `aiAccepts` judges an offer
    by place value + cash + what it does to colour sets).
- `src/ui/view.ts`: the board (an 11×11 CSS grid; `cell(i)`), `render(g)` (owners, houses, tokens at
  `shownPos`, the players panel), dice, `deedCard`. `style.css`: everything scales with `--b` (board px).
- `src/main.ts`: layout, the side-panel buttons (`ask`), pop-ups (`choose`, `openModal`), the kid's
  `Decider` (`human`), My places / Trade / auction / not-enough-money pop-ups, `env.show` animations, title,
  setup, pause menu, game over. Saves `gameStorage('llamapoly')` key `game` at the start of every turn (and
  while the kid is choosing before their roll); `fast` is the speed setting. `window.__llamapoly` has
  `game()` and `store` for debugging.

## Notes

- Saving happens only at the start of a turn, so quitting mid-turn replays that turn on resume.
- Computer-only games sometimes stall when colours are split three ways; the tests only require most to finish.
