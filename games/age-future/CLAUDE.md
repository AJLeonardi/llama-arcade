# CLAUDE.md: Age Future

A photo toy, not a 3D game: HTML for the screens, 2D canvas for drawings, one raw WebGL shader for the aging.
No libraries. How to play is in `README.md`. Tests: `npx vitest run games/age-future`.

**The kids' rule: store nothing.** No `gameStorage`, no uploads, no microphone. The photo and age
are only variables in `src/main.ts`. `rememberAge()` is the function they asked for: it has the age they picked,
and a second photo in the same visit doesn't ask again. Keep the privacy promise on the title
screen true.

## Code map

- `src/sim/`: no DOM, tested in Node.
  - `age.ts`: slider stops (`snapAge`, `stepAge`), and `changeBetween(photoAge, target)`: how
    much of each effect to use. Effects are the *difference* between the two ages, so at your own age all are
    0 and the photo is untouched. Tune aging by changing the curves in `traits()`.
  - `face.ts`: "face units", made from the three dots: (0,0) between the eyes, eyes at x ±0.5, mouth at y 1.1.
    Wrinkles, warps and costumes are all placed in these.
  - `fun.ts`: the stars and the pretend DNA (seeded from the photo, so it's the same each time).
- `src/view/`: `aging.ts` (the shader: warp, smoothing, wrinkles, hair), `wrinkles.ts` (draws the wrinkle map
  once), `hair.ts` (skin/hair colours, where hair and beard can be, and
  the beard-free skin for kid ages; `hairness()` is in the shader too, keep them the same), `costumes.ts` (one drawing per star),
  `helix.ts`.
- `src/app.ts`: `show(layers, html, onLeave)` starts a screen; `animate()` stops by itself on leaving;
  ask `isOn(screen)` after every `await`. `layers` is any of `video photo aged over`.
- `src/main.ts`: the screens in order: title, camera, dots, how old are you, then ages / star / DNA.

## Lessons from real photos

- Light from a screen turns one cheek purple, so don't decide "is this skin?" by colour alone on the face.
- Hair has a blended edge and the room has dark things in it: `pickHair()` groups colours instead of averaging.
- Strong warps look like a funhouse mirror and bend the background. Keep them tiny in `warp()`; looking
  younger comes from smooth skin and no beard.
