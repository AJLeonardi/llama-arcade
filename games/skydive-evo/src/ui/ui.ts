// The HUD and menus (DOM). Text is only written when it changes, so the old iPad isn't redrawing every frame.
import { BUILD } from '../../../../shared/pwa';
import type { TimeMode } from '../sim/dive';
import { STUNTS, nextStunt, type Stunt } from '../sim/stunts';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export interface ResultLine {
  label: string;
  points: number;
}

export class UI {
  readonly root = document.getElementById('ui')!;
  // HUD
  readonly hud = h('div', 'hud hidden');
  private alt = h('div', 'pill alt');
  private speed = h('div', 'pill speed');
  private coins = h('div', 'pill coins');
  private score = h('div', 'pill score');
  private arrow = h('div', 'pill arrow');
  private arrowHead = h('span', 'arrow-head', '⬆');
  private arrowText = h('span');
  private hint = h('div', 'hint');
  private toasts = h('div', 'toasts');
  readonly action = h('button', 'action-btn', 'JUMP!');
  private stopBtn = h('button', 'stop-btn', '🛑 STOP');
  private clock = h('div', 'pill clock');
  readonly pauseBtn = h('button', 'pause-btn', '⏸');
  private stuntRow = h('div', 'stunts');
  private stuntBtns = new Map<string, HTMLButtonElement>();
  private timeRow = h('div', 'time');
  private timeBtns: HTMLButtonElement[] = [];
  // screens
  private title = h('div', 'screen title');
  private stars = h('div', 'stars-total');
  private nextUp = h('div', 'next-up');
  private updateBtn = h('button', 'update-btn hidden', '✨ New version! Tap to get it');
  private pauseScreen = h('div', 'screen hidden');
  private results = h('div', 'screen results hidden');
  private stuntList = h('div', 'screen stunt-list hidden');
  private last: Record<string, string> = {};

  onStart: (how: 'plane' | 'balloon') => void = () => {};
  onStunt: (s: Stunt) => void = () => {};
  onTime: (mode: TimeMode) => void = () => {};
  onStop: () => void = () => {};
  onResume: () => void = () => {};
  onQuit: () => void = () => {};
  onArcade: () => void = () => {};
  onUpdate: () => void = () => {};

  constructor() {
    const R = this.root;
    // ---- HUD
    this.arrow.append(this.arrowHead, this.arrowText);
    this.hud.append(this.stopBtn, this.clock, this.alt, this.speed, this.coins, this.score, this.arrow, this.hint, this.toasts, this.timeRow, this.stuntRow, this.action, this.pauseBtn);
    this.stopBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onStop();
    });
    for (const s of [1, 10, 100, 1000, 'light'] as TimeMode[]) {
      const b = h('button', `time-btn ${s === 'light' ? 'light' : ''}`, s === 1 ? '▶ x1' : s === 'light' ? '⚡ Speed of light' : `⏩ x${s}`);
      b.dataset.scale = String(s);
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.onTime(s);
      });
      this.timeBtns.push(b);
      this.timeRow.append(b);
    }
    for (const s of STUNTS) {
      const b = h('button', 'stunt-btn');
      b.innerHTML = `<span class="em">${s.emoji}</span><span class="nm">${s.name}</span>`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onStunt(s);
      });
      this.stuntBtns.set(s.id, b);
      this.stuntRow.append(b);
    }
    this.pauseBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    R.append(this.hud);

    // ---- title
    const logo = h('div', 'logo');
    logo.innerHTML = '<span class="a">SKYDIVING</span><span class="b">SIMULATOR</span><span class="c">EVO</span>';
    const plane = h('button', 'big-btn plane', '✈️ Airplane Jump');
    const balloon = h('button', 'big-btn balloon', '🎈 Balloon to Space');
    const stuntsBtn = h('button', 'small-btn', '🤸 Stunts');
    const arcade = h('button', 'small-btn', '🏠 Arcade');
    const row = h('div', 'row');
    row.append(stuntsBtn, arcade);
    plane.onclick = () => this.onStart('plane');
    balloon.onclick = () => this.onStart('balloon');
    stuntsBtn.onclick = () => this.showStunts(true);
    arcade.onclick = () => this.onArcade();
    this.updateBtn.onclick = () => this.onUpdate();
    const build = h('div', 'build', `build ${BUILD}`);
    this.title.append(logo, this.stars, this.nextUp, plane, balloon, row, this.updateBtn, build);
    R.append(this.title);

    // ---- pause
    const resume = h('button', 'big-btn plane', '▶ Keep going');
    const quit = h('button', 'small-btn', '⬅ Menu');
    const arcade2 = h('button', 'small-btn', '🏠 Arcade');
    resume.onclick = () => this.onResume();
    quit.onclick = () => this.onQuit();
    arcade2.onclick = () => this.onArcade();
    const row2 = h('div', 'row');
    row2.append(quit, arcade2);
    this.pauseScreen.append(h('div', 'panel-title', 'Paused'), resume, row2);
    R.append(this.pauseScreen, this.results, this.stuntList);
  }

  private set(el: HTMLElement, key: string, text: string) {
    if (this.last[key] === text) return;
    this.last[key] = text;
    el.textContent = text;
  }
  private show(el: HTMLElement, on: boolean) {
    el.classList.toggle('hidden', !on);
  }

  showTitle(stars: number, bestHeight: string) {
    this.show(this.title, true);
    this.show(this.hud, false);
    this.show(this.pauseScreen, false);
    this.show(this.results, false);
    this.stars.textContent = `⭐ ${fmt(stars)} stars   ·   🎈 Highest jump: ${bestHeight}`;
    const n = nextStunt(stars);
    this.nextUp.textContent = n ? `Next stunt: ${n.emoji} ${n.name} at ⭐ ${fmt(n.stars)}` : 'You have ALL the stunts! 🏆';
  }
  showPlay() {
    for (const el of [this.title, this.pauseScreen, this.results, this.stuntList]) this.show(el, false);
    this.show(this.hud, true);
    this.toasts.replaceChildren();
  }
  showPause(on: boolean) {
    this.show(this.pauseScreen, on);
  }
  showUpdate() {
    this.show(this.updateBtn, true);
  }

  showStunts(on: boolean, stars = this.starsForList) {
    this.show(this.stuntList, on);
    if (!on) return;
    this.stuntList.replaceChildren();
    this.stuntList.append(h('div', 'panel-title', '🤸 Stunts'));
    const grid = h('div', 'stunt-grid');
    for (const s of STUNTS) {
      const got = stars >= s.stars;
      const card = h('div', `stunt-card ${got ? '' : 'locked'}`);
      card.innerHTML = `<div class="em">${got ? s.emoji : '🔒'}</div><div>${s.name}</div><div class="sub">${
        got ? `${s.points} points · key ${s.key}` : `⭐ ${fmt(s.stars)}`
      }</div>`;
      grid.append(card);
    }
    const back = h('button', 'small-btn', '⬅ Back');
    back.onclick = () => this.showStunts(false);
    this.stuntList.append(grid, h('div', 'sub', 'Do stunts while you fall. Different stunts one after another make a COMBO!'), back);
  }
  starsForList = 0;

  /** Everything on the HUD that changes during a jump. */
  hudUpdate(o: {
    alt: string;
    speed: string;
    coins: number;
    score: number;
    action: string | null;
    hint: string;
    stunts: Stunt[] | null;
    stuntBusy: boolean;
    stuntNow: string | null;
    times: number;
    /** The time button picked (0 = none: the balloon is stopped). */
    timeNow: TimeMode;
    light: boolean;
    stop: string | null;
    clock: string | null;
    arrow: { angle: number; dist: number } | null;
  }) {
    this.set(this.alt, 'alt', `📏 ${o.alt}`);
    this.set(this.speed, 'speed', `💨 ${o.speed}`);
    this.set(this.coins, 'coins', `🪙 ${o.coins}`);
    this.set(this.score, 'score', `⭐ ${fmt(o.score)}`);
    this.set(this.hint, 'hint', o.hint);
    this.show(this.action, !!o.action);
    if (o.action) this.set(this.action, 'action', o.action);
    this.action.classList.toggle('pull', o.action?.includes('PULL') ?? false);

    const have = new Set((o.stunts ?? []).map((s) => s.id));
    this.show(this.stuntRow, !!o.stunts);
    for (const [id, b] of this.stuntBtns) {
      this.show(b, have.has(id));
      b.classList.toggle('busy', o.stuntBusy && o.stuntNow !== id);
      b.classList.toggle('doing', o.stuntNow === id);
    }
    this.show(this.timeRow, o.times > 1 || o.light);
    for (const b of this.timeBtns) {
      const light = b.dataset.scale === 'light';
      const s = light ? 'light' : Number(b.dataset.scale);
      this.show(b, light ? o.light : (s as number) <= o.times);
      b.classList.toggle('on', s === o.timeNow);
    }
    this.show(this.stopBtn, !!o.stop);
    if (o.stop) this.set(this.stopBtn, 'stop', o.stop);
    this.stopBtn.classList.toggle('go', o.stop === '▶ GO');
    this.show(this.clock, !!o.clock);
    if (o.clock) this.set(this.clock, 'clock', o.clock);
    this.show(this.arrow, !!o.arrow);
    if (o.arrow) {
      this.arrowHead.style.transform = `rotate(${o.arrow.angle}rad)`;
      this.set(this.arrowText, 'arrow', ` 🎯 ${fmt(o.arrow.dist)} m`);
    }
  }

  toast(text: string, kind = '') {
    const t = h('div', `toast ${kind}`, text);
    this.toasts.append(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
    setTimeout(() => t.remove(), 2600);
  }

  showResults(o: {
    lines: ResultLine[];
    total: number;
    starsBefore: number;
    starsAfter: number;
    unlocked: Stunt[];
    headline: string;
    again: () => void;
    other: () => void;
    menu: () => void;
    start: 'plane' | 'balloon';
  }) {
    const r = this.results;
    r.replaceChildren();
    r.append(h('div', 'panel-title', o.headline));
    const list = h('div', 'result-list');
    for (const l of o.lines) {
      const row = h('div', 'result-row');
      row.append(h('span', '', l.label), h('span', 'pts', l.points ? `+${fmt(l.points)}` : '—'));
      list.append(row);
    }
    const tot = h('div', 'result-row total');
    tot.append(h('span', '', 'Total'), h('span', 'pts', `⭐ ${fmt(o.total)}`));
    list.append(tot);
    r.append(list, h('div', 'sub', `Stars: ${fmt(o.starsBefore)} → ${fmt(o.starsAfter)}`));
    for (const s of o.unlocked) r.append(h('div', 'unlocked', `🔓 NEW STUNT: ${s.emoji} ${s.name}!`));
    const n = nextStunt(o.starsAfter);
    if (n && !o.unlocked.length) r.append(h('div', 'sub', `Next stunt: ${n.emoji} ${n.name}, ${fmt(n.stars - o.starsAfter)} more stars`));
    const again = h('button', 'big-btn plane', o.start === 'plane' ? '✈️ Jump again' : '🎈 Balloon again');
    const other = h('button', 'small-btn', o.start === 'plane' ? '🎈 Balloon' : '✈️ Plane');
    const menu = h('button', 'small-btn', '⬅ Menu');
    again.onclick = o.again;
    other.onclick = o.other;
    menu.onclick = o.menu;
    const row = h('div', 'row');
    row.append(other, menu);
    r.append(again, row);
    this.show(this.hud, false);
    this.show(r, true);
  }
}

