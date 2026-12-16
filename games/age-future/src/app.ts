// The frame with the picture in it, the panel with the words and buttons, and moving between screens.
import { sfx, unlock } from './ui/sfx';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const panel = $('panel'), caption = $('caption'), dotsBox = $('dots');

let leave: (() => void) | null = null; // tidies up the screen we're leaving
let screen = 0; // goes up at each new screen, so slow things can tell they're too late

/** The screen we're on now. Keep it, then ask `isOn(it)` after waiting for something. */
export const isOn = (s: number) => s === screen;

/** Starts a new screen: which layers show in the frame, and what's in the panel. `after` runs on leaving. */
export function show(layers: string, html: string, after?: () => void) {
  leave?.();
  leave = after ?? null;
  screen++;
  $('app').dataset.show = layers;
  caption.textContent = '';
  caption.className = '';
  dotsBox.replaceChildren();
  panel.innerHTML = html;
  panel.scrollTop = 0;
  return screen;
}

/** When a button is tapped. */
export function on(id: string, fn: () => void) {
  $(id).addEventListener('click', () => { sfx.tap(); fn(); });
}

/** Calls fn every frame until it returns false or the screen changes. */
export function animate(fn: (seconds: number) => boolean | void) {
  const mine = screen, start = performance.now();
  const step = (now: number) => {
    if (isOn(mine) && fn(Math.max(0, now - start) / 1000) !== false) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);
