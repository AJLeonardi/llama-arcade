// mamma-may.io 2: the loop, steering, the score list, and the title / poof / pause screens.
import { BUILD, startPwa, reloadForUpdate } from '../../../shared/pwa';
import { gameStorage } from '../../../shared/storage';
import { goToArcade } from '../../../shared/home';
import { tone, unlock } from '../../../shared/sfx';
import { LOOKS, type Look } from './llamas';
import { Bot } from './sim/bots';
import { World } from './sim/world';
import { View } from './view/draw';
import { llamaFrames } from './view/llama';

const store = gameStorage('mamma-may-io-2');
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d')!;
const view = new View(ctx);
const YOU = 1;
const STEP = 1 / 60;
const PARTIES = [10, 25, 50, 75]; // percents worth a cheer
const WIN = 99;

let W = 0, H = 0;
function fit() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', fit);
fit();

// ---- the game ----
let mode: 'title' | 'play' | 'over' | 'paused' = 'title';
let pick = LOOKS.findIndex((l) => l.name === store.load<string>('llama'));
if (pick < 0) pick = 0;
let best = store.load<number>('best') ?? 0;
let world: World, bots: Bot[], looks: Look[];
let party = 0, top = 0;

function newMeadow() {
  looks = [LOOKS[pick], ...LOOKS.filter((_, i) => i !== pick)];
  world = new World(LOOKS.length);
  bots = [];
  for (const l of world.llamas) {
    world.spawn(l.id);
    if (l.id !== YOU) bots.push(new Bot(l.id, (l.id - 1) / LOOKS.length));
  }
  world.events = [];
  view.clear();
  party = top = 0;
  const me = world.get(YOU);
  Object.assign(view.cam, { x: me.x, y: me.y, cells: 26 });
}

function show(m: typeof mode) {
  mode = m;
  $('title').hidden = m !== 'title';
  $('over').hidden = m !== 'over';
  $('paused').hidden = m !== 'paused';
  $('pause').hidden = m !== 'play';
  finger = null;
}
function play() {
  unlock();
  newMeadow();
  show('play');
}
function over(title: string, text: string) {
  const record = top > best;
  if (record) store.save('best', (best = top));
  $('over-title').textContent = title;
  $('over-text').textContent = `${text} Your most wool: ${top.toFixed(1)}%.` + (record ? ' That’s your new best!' : ` Your best ever: ${best.toFixed(1)}%.`);
  show('over');
}

function handleEvents() {
  for (const e of world.events) {
    if (e.type === 'claim' && e.id === YOU && mode === 'play') {
      const me = world.get(YOU), pct = world.percent(YOU);
      top = Math.max(top, pct);
      const notes = e.cells > 250 ? 5 : e.cells > 60 ? 4 : 2;
      for (let i = 0; i < notes; i++) tone([523, 659, 784, 1047, 1319][i], 0.16, { type: 'triangle', vol: 0.12, at: i * 0.06 });
      if (e.cells > 15) view.say(me.x, me.y - 5, `+${Math.max(0.1, (e.cells / (me.land || 1)) * pct).toFixed(1)}%`);
      if (pct >= WIN) {
        view.puff(me.x, me.y, looks[0].wool, 90, 25);
        over('You did it!', 'The whole meadow is your wool!');
      } else if (pct >= (PARTIES[party] ?? 1000)) {
        while (pct >= (PARTIES[party] ?? 1000)) party++;
        view.say(me.x, me.y - 7.5, `${PARTIES[party - 1]}% woolly!`);
        for (const l of LOOKS) view.puff(me.x, me.y, l.wool, 8, 18);
      }
    } else if (e.type === 'poof') {
      view.puff(e.x, e.y, looks[e.id - 1].wool, e.id === YOU ? 60 : 30, e.id === YOU ? 16 : 10);
      view.puff(e.x, e.y, '#ffffff', 14);
      if (e.id === YOU && mode === 'play') {
        tone(500, 0.5, { to: 70, type: 'sawtooth', vol: 0.12 });
        over('Poof!', `${looks[e.by - 1].name} got you.`);
      } else if (e.by === YOU && mode === 'play') {
        tone(300, 0.15, { to: 900, type: 'square', vol: 0.07 });
        view.say(e.x, e.y - 4, `Poof, ${looks[e.id - 1].name}!`);
      }
    }
  }
  world.events = [];
}

// ---- steering: slide a finger the way you want to go, or use the keys ----
let finger: { id: number; x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (mode === 'play') finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', (e) => {
  if (!finger || e.pointerId !== finger.id) return;
  const dx = e.clientX - finger.x, dy = e.clientY - finger.y, d = Math.hypot(dx, dy);
  if (d < 12) return;
  world.get(YOU).want = Math.atan2(dy, dx);
  if (d > 50) { // the middle follows the finger, so turning back is always a short slide
    finger.x = e.clientX - (dx / d) * 50;
    finger.y = e.clientY - (dy / d) * 50;
  }
});
const lift = (e: PointerEvent) => {
  if (finger?.id === e.pointerId) finger = null;
};
window.addEventListener('pointerup', lift);
window.addEventListener('pointercancel', lift);

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'play') show('paused');
    else if (mode === 'paused') show('play');
  } else if ((e.code === 'Space' || e.code === 'Enter') && !(e.target instanceof HTMLButtonElement)) {
    if (mode === 'title' || mode === 'over') play();
    else if (mode === 'paused') show('play');
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
function steerKeys() {
  const on = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
  const dx = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), dy = on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW');
  if (dx || dy) world.get(YOU).want = Math.atan2(dy, dx);
}

// ---- screens ----
const picks = LOOKS.map((look, i) => {
  const b = document.createElement('button');
  const pic = document.createElement('canvas');
  pic.width = pic.height = 192;
  pic.getContext('2d')!.drawImage(llamaFrames(look)[0], 0, 0);
  b.append(pic, look.name);
  b.onclick = () => {
    unlock();
    pick = i;
    store.save('llama', look.name);
    tone(440 + i * 60, 0.12, { type: 'triangle' });
    marks();
    newMeadow();
  };
  $('picks').append(b);
  return b;
});
const marks = () => picks.forEach((b, i) => b.setAttribute('aria-pressed', String(i === pick)));
marks();
$('play').onclick = $('again').onclick = play;
$('change').onclick = () => {
  newMeadow();
  show('title');
};
$('pause').onclick = () => show('paused');
$('resume').onclick = () => show('play');
$('update').onclick = () => reloadForUpdate();
document.querySelectorAll<HTMLElement>('[data-arcade]').forEach((b) => (b.onclick = () => goToArcade()));
$('build').textContent = `build ${BUILD}`;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'play') show('paused');
});

function scores(ranked: World['llamas']) {
  const me = world.get(YOU), x = W - 16, size = Math.max(14, Math.min(20, H / 26));
  view.label(`${world.percent(YOU).toFixed(1)}%`, W / 2, 34, 34);
  const list = ranked.slice(0, 5);
  if (!list.includes(me)) list[4] = me;
  list.forEach((l, i) => {
    const y = 26 + i * size * 1.5, look = looks[l.id - 1], text = `${ranked.indexOf(l) + 1}. ${l.id === YOU ? 'You' : look.name}  ${world.percent(l.id).toFixed(1)}%`;
    view.label(text, x - size * 1.4, y, l.id === YOU ? size * 1.15 : size, 'right');
    ctx.fillStyle = look.wool;
    ctx.strokeStyle = '#3b2430';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x - size * 0.5, y, size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}

// ---- loop ----
let last = performance.now(), left = 0, time = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (mode === 'play' || mode === 'over') {
    time += dt;
    left += dt;
    while (left >= STEP) {
      left -= STEP;
      if (mode === 'play') steerKeys();
      for (const b of bots) b.step(world, STEP);
      world.step(STEP);
      handleEvents();
    }
  }
  const me = world.get(YOU), ease = 1 - Math.exp(-8 * dt);
  view.cam.x += (me.x - view.cam.x) * ease;
  view.cam.y += (me.y - view.cam.y) * ease;
  view.cam.cells += (26 + Math.min(14, world.percent(YOU) * 0.35) - view.cam.cells) * ease * 0.2; // more wool, wider view
  const ranked = [...world.llamas].sort((a, b) => b.land - a.land);
  view.draw(world, looks, YOU, ranked[0].id, W, H, time, mode === 'paused' ? 0 : dt);
  if (mode === 'play') scores(ranked);
  requestAnimationFrame(frame);
}
newMeadow();
show('title');
requestAnimationFrame(frame);

// For debugging in the console.
(window as unknown as { __may: unknown }).__may = { world: () => world, mode: () => mode };

startPwa({
  onUpdate: () => ($('update').hidden = false),
});
