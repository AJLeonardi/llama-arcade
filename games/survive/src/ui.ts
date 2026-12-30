// Everything on the screen that isn't the 3D world: buttons, bars, menus. main.ts says what the buttons do.
import { BUILD } from '../../../shared/pwa';
import { BLOCKS, PALETTE } from './sim/blocks';
import { DISASTERS, ready, type Disaster, type DisasterId } from './sim/disasters';
import type { Shelter } from './sim/shelter';
import { blockIcon } from './view/textures';

export type Screen = 'none' | 'title' | 'pick' | 'menu' | 'over';
export type Wins = Partial<Record<DisasterId, number>>;

export interface Actions {
  play(): void;
  newWorld(): void;
  arcade(): void;
  update(): void;
  pick(d: Disaster): void;
  openPick(): void;
  openMenu(): void;
  close(): void;
  goBack(): void;
  title(): void;
  toSurface(): void;
  select(i: number): void;
  fly(): void;
  big(): void;
  now(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export class Ui {
  screen: Screen = 'title';
  private last = new Map<string, string>();

  constructor(a: Actions) {
    $('ui').innerHTML = `
      <div id="hud">
        <div id="aim"></div>
        <div id="left">
          <div class="bar"><i id="hp"></i><b>❤️</b></div>
          <div class="pill" id="where"></div>
          <div class="pill small" id="safe"></div>
        </div>
        <div id="banner"></div>
        <div id="tv">📺 Outside</div>
        <div id="right">
          <button id="bad">🌪️ <span>Disasters</span></button><button id="menu" aria-label="Menu">☰</button>
        </div>
        <div id="side">
          <button id="fly">🪽<small>Fly</small></button>
          <button id="big">⛏️<small>Dig 1</small></button>
        </div>
        <button class="act" id="down">⬇️</button>
        <button class="act" id="jump">⬆️<small>Jump</small></button>
        <button class="act" id="build">🧱<small>Build</small></button>
        <button class="act" id="dig">⛏️<small>Dig</small></button>
        <div id="blocks">${PALETTE.map((id) => `<button data-id="${id}" aria-label="${BLOCKS[id].name}"><img src="${blockIcon(id)}" alt="" /></button>`).join('')}</div>
        <div id="holding"></div>
      </div>
      <div id="toast"></div>
      <div id="flash"></div><div id="ouch"></div>
      <div class="screen" id="s-title">
        <h1>SURVIVE</h1>
        <p>Dig down. Build up. Can you survive the end of the universe?</p>
        <button class="go" id="play">▶ Play</button>
        <div class="row"><button id="fresh">🌱 New World</button><button id="home">🏠 Arcade</button></div>
        <button class="hidden" id="update">✨ New version! Tap to get it</button>
        <small id="ver">build ${BUILD}</small>
      </div>
      <div class="screen" id="s-pick">
        <h2>Send a disaster!</h2>
        <div id="cards">${DISASTERS.map((d) => `<button class="card${d.blast ? ' end' : ''}" data-d="${d.id}"><em>${d.icon}</em><b>${d.name}</b><span class="tip">${d.tip}</span><span class="ok"></span></button>`).join('')}</div>
        <button id="pick-x">✖ Not yet</button>
      </div>
      <div class="screen" id="s-menu">
        <h2>Survive</h2>
        <p id="stats"></p>
        <button class="go" id="resume">▶ Keep playing</button>
        <div class="row"><button id="up">🌤️ Take me up top</button><button id="to-title">🏁 Title screen</button><button id="home2">🏠 Arcade</button></div>
        <p class="keys">Keys: W A S D walk · click to grab the mouse, then left click digs and right click builds · Space jump · F fly · 1–9 pick a block · B big dig · T disasters</p>
      </div>
      <div class="screen" id="s-over">
        <h1>GAME OVER</h1>
        <p id="who"></p><p id="why"></p>
        <button class="go" id="back">↩️ Go Back</button>
        <div class="row"><button id="to-title2">🏁 Title screen</button></div>
      </div>`;
    const on = (id: string, f: () => void) => $(id).addEventListener('click', f);
    on('play', a.play); on('home', a.arcade); on('home2', a.arcade); on('update', a.update);
    on('bad', a.openPick); on('menu', a.openMenu); on('pick-x', a.close); on('resume', a.close);
    on('back', a.goBack); on('to-title', a.title); on('to-title2', a.title); on('up', a.toSurface);
    on('fly', a.fly); on('big', a.big);
    $('banner').addEventListener('click', (e) => (e.target as HTMLElement).closest('button') && a.now());
    // Starting again wipes the world, so it takes two taps.
    let sure = 0;
    on('fresh', () => {
      if (Date.now() - sure < 4000 || !this.hasWorld) {
        sure = 0;
        $('fresh').textContent = '🌱 New World';
        a.newWorld();
      } else {
        sure = Date.now();
        $('fresh').textContent = '⚠️ Lose your old world? Tap again';
        setTimeout(() => ($('fresh').textContent = '🌱 New World'), 4000);
      }
    });
    document.querySelectorAll<HTMLElement>('#blocks button').forEach((b, i) => b.addEventListener('click', () => a.select(i)));
    document.querySelectorAll<HTMLElement>('.card').forEach((c) => c.addEventListener('click', () => a.pick(DISASTERS.find((d) => d.id === c.dataset.d)!)));
    this.show('title');
  }
  hasWorld = false;

  show(s: Screen) {
    this.screen = s;
    for (const n of ['title', 'pick', 'menu', 'over']) $(`s-${n}`).classList.toggle('on', n === s);
    $('hud').classList.toggle('hidden', s !== 'none');
  }

  /** Write text or HTML only when it changes. */
  private put(id: string, html: string) {
    if (this.last.get(id) === html) return;
    this.last.set(id, html);
    $(id).innerHTML = html;
  }

  health(v: number) {
    $('hp').style.width = `${v * 10}%`;
    $('hp').style.background = v > 5 ? '#ff5d6c' : v > 2.5 ? '#ff9f3c' : '#ffe066';
  }

  where(height: number, gems: number) {
    const h = height < 0 ? `⬇️ ${-height} deep` : height === 0 ? '🌱 On the ground' : `⬆️ ${height} high`;
    this.put('where', `${h}${gems ? ` · 💎 ${gems}` : ''}`);
  }

  /** Little pictures of every disaster, lit up when you'd survive it right here. */
  safe(s: Shelter) {
    this.put('safe', `<span>Safe from</span>${DISASTERS.map((d) => `<i class="${ready(d, s).safe ? 'yes' : ''}">${d.icon}</i>`).join('')}`);
  }

  cards(s: Shelter, wins: Wins) {
    document.querySelectorAll<HTMLElement>('.card').forEach((c) => {
      const d = DISASTERS.find((q) => q.id === c.dataset.d)!, r = ready(d, s), n = wins[d.id] ?? 0;
      const ok = c.querySelector('.ok')!;
      ok.textContent = `${r.safe ? '🟢 Ready' : '🔴 Not ready'}${n ? ` · ⭐ ${n}` : ''}`;
      ok.classList.toggle('yes', r.safe);
    });
  }

  banner(html: string) {
    this.put('banner', html);
    $('banner').classList.toggle('on', html !== '');
  }

  tv(box: { x: number; y: number; w: number; h: number } | null) {
    const el = $('tv');
    el.classList.toggle('on', !!box);
    if (box) Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
  }

  selected(i: number) {
    const all = document.querySelectorAll<HTMLElement>('#blocks button');
    all.forEach((b, n) => b.classList.toggle('on', n === i));
    all[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const b = BLOCKS[PALETTE[i]], much = b.strength >= 9 ? 'survives anything' : b.strength > 1 ? `strength ${b.strength}` : '';
    this.put('holding', `${b.name}${much ? ` · ${much}` : ''}`);
  }

  flying(on: boolean) {
    $('fly').classList.toggle('on', on);
    $('down').classList.toggle('hidden', !on);
    this.put('jump', on ? '⬆️<small>Up</small>' : '⬆️<small>Jump</small>');
  }

  bigDig(on: boolean) {
    $('big').classList.toggle('on', on);
    this.put('big', on ? '🚜<small>Dig 9</small>' : '⛏️<small>Dig 1</small>');
  }

  toast(text: string, big = false) {
    const el = $('toast');
    el.textContent = text;
    el.className = '';
    void el.offsetWidth; // start the animation again
    el.className = big ? 'on big' : 'on';
  }

  flash(color: string, strength: number, seconds: number) {
    const el = $('flash');
    el.style.transition = 'none';
    el.style.background = color;
    el.style.opacity = String(strength);
    void el.offsetWidth;
    el.style.transition = `opacity ${seconds * 0.6}s ease-in ${seconds * 0.4}s`;
    el.style.opacity = '0';
  }

  ouch() {
    $('ouch').className = '';
    void $('ouch').offsetWidth;
    $('ouch').className = 'on';
  }

  over(who: string, why: string) {
    $('who').textContent = who;
    $('why').textContent = why;
    this.show('over');
  }

  stats(text: string) {
    $('stats').textContent = text;
  }

  updateReady() {
    $('update').classList.remove('hidden');
  }
}
