// Drawing the board and the players panel (DOM, no canvas). `render(g)` updates everything from
// the game state; tokens are drawn where `shownPos` says, so moves can be animated step by step.
import { SPACES, GROUPS, isOwnable } from '../sim/board';
import { Game, BANK, HOTEL, ownedBy, money } from '../sim/rules';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

/** Where each token is drawn right now (may lag behind the state while a move animates). */
export const shownPos: number[] = [];
export let current = -1;
export const setCurrent = (pid: number) => (current = pid);

/** Grid cell and which side of the board each space is on. */
export function cell(i: number): { row: number; col: number; side: 'b' | 'l' | 't' | 'r' | 'c' } {
  if (i % 10 === 0) {
    const pos = [[11, 11], [11, 1], [1, 1], [1, 11]][i / 10];
    return { row: pos[0], col: pos[1], side: 'c' };
  }
  if (i < 10) return { row: 11, col: 11 - i, side: 'b' };
  if (i < 20) return { row: 11 - (i - 10), col: 1, side: 'l' };
  if (i < 30) return { row: 1, col: 1 + (i - 20), side: 't' };
  return { row: 1 + (i - 30), col: 11, side: 'r' };
}

const short = (name: string) => name.replace(' Road', ' Rd').replace(' Boulevard', ' Blvd').replace(' Avenue', ' Ave');

export function buildBoard(onTap: (i: number) => void) {
  const board = $('#board');
  board.innerHTML = '';
  for (const s of SPACES) {
    const c = cell(s.i);
    const el = document.createElement('div');
    el.className = `sp s-${c.side}${c.side === 'c' ? ' corner' : ''}`;
    el.id = `sp${s.i}`;
    el.style.gridArea = `${c.row} / ${c.col}`;
    const bar = s.group ? `<div class="bar" style="--c:${GROUPS[s.group].color}"></div>` : '';
    const price = s.price ? `<div class="pr">${money(s.price)}</div>` : s.tax ? `<div class="pr">pay ${money(s.tax)}</div>` : '';
    el.innerHTML = `${bar}<div class="em">${s.emoji}</div><div class="nm">${short(s.name)}</div>${price}<div class="own"></div><div class="tokens"></div>`;
    el.addEventListener('click', () => onTap(s.i));
    board.appendChild(el);
  }
  const center = document.createElement('div');
  center.id = 'center';
  center.innerHTML = `<div id="logo">🦙 Llamapoly</div><div id="dice"><div class="die"></div><div class="die"></div></div><div id="msg"></div><div id="log"></div>`;
  board.appendChild(center);
  setDice([5, 6]);
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export function setDice(d: [number, number], shaking = false) {
  document.querySelectorAll('.die').forEach((el, k) => {
    el.classList.toggle('shake', shaking);
    el.innerHTML = Array.from({ length: 9 }, (_, n) => `<i class="${PIPS[d[k]].includes(n) ? 'on' : ''}"></i>`).join('');
  });
}

export const token = (color: string, extra = '') => `<div class="tok ${extra}" style="--pc:${color}">🦙</div>`;

export function render(g: Game) {
  for (const s of SPACES) {
    const el = document.getElementById(`sp${s.i}`);
    if (!el) continue;
    if (isOwnable(s.i)) {
      const d = g.deeds[s.i];
      const own = el.querySelector('.own') as HTMLElement;
      own.style.display = d.owner === BANK ? 'none' : '';
      if (d.owner !== BANK) own.style.setProperty('--oc', g.players[d.owner].color);
      el.classList.toggle('mort', d.mortgaged);
      el.querySelector('.m')?.remove();
      if (d.mortgaged) el.insertAdjacentHTML('beforeend', '<div class="m">MORTGAGED</div>');
      const bar = el.querySelector('.bar');
      if (bar) bar.innerHTML = d.houses === HOTEL ? '<div class="hotel"></div>' : '<div class="house"></div>'.repeat(d.houses);
    }
    const toks = el.querySelector('.tokens')!;
    toks.innerHTML = g.players
      .filter((p) => !p.out && (shownPos[p.id] ?? p.pos) === s.i)
      .map((p) => token(p.color, p.id === current ? 'now' : ''))
      .join('');
  }
  $('#players').innerHTML = g.players
    .map((p) => {
      const n = ownedBy(g, p.id).length;
      const bits = [`${n} place${n === 1 ? '' : 's'}`];
      if (p.inPen) bits.push('🚧 in the Pen');
      if (p.freeCards.length) bits.push(`🎟️×${p.freeCards.length}`);
      return `<div class="pl${p.id === current ? ' now' : ''}${p.out ? ' out' : ''}" id="pl${p.id}">${token(p.color)}
        <div class="who">${p.name}<small>${bits.join(' · ')}</small></div><div class="cash">${money(p.cash)}</div></div>`;
    })
    .join('');
  $('#log').innerHTML = g.log.slice(-3, -1).reverse().map((l) => `<div>${l}</div>`).join('');
}

export function setMsg(text: string) {
  $('#msg').textContent = text;
}

export function floatCash(pid: number, amount: number) {
  const el = document.getElementById(`pl${pid}`);
  if (!el) return;
  el.insertAdjacentHTML('beforeend', `<div class="float ${amount > 0 ? 'plus' : 'minus'}">${amount > 0 ? '+' : '−'}${money(Math.abs(amount))}</div>`);
}

/** The deed card for a place: price, the rent table, the house cost. */
export function deedCard(g: Game, i: number, highlightRent = true) {
  const s = SPACES[i];
  const d = g.deeds[i];
  const owner = d && d.owner !== BANK ? `Owner: ${g.players[d.owner].name}` : s.price ? 'For sale!' : '';
  const color = s.group ? GROUPS[s.group].color : s.kind === 'train' ? '#bbb' : s.kind === 'util' ? '#9fe' : '#ddd';
  let rows = '';
  const here = (k: number) => (highlightRent && d && d.owner !== BANK && k === d.houses ? ' class="here"' : '');
  if (s.kind === 'prop') {
    const labels = ['Rent', 'With 1 🏠', 'With 2 🏠', 'With 3 🏠', 'With 4 🏠', 'With a 🏨'];
    rows = s.rent!.map((r, k) => `<tr${here(k)}><td>${labels[k]}</td><td>${money(r)}</td></tr>`).join('');
    rows += `<tr><td>House cost</td><td>${money(s.house!)}</td></tr><tr><td>Hotel cost</td><td>4 🏠 + ${money(s.house!)}</td></tr>`;
  } else if (s.kind === 'train') {
    rows = [25, 50, 100, 200].map((r, k) => `<tr><td>Own ${k + 1} train${k ? 's' : ''}</td><td>${money(r)}</td></tr>`).join('');
  } else if (s.kind === 'util') {
    rows = `<tr><td>Own 1</td><td>4 × dice</td></tr><tr><td>Own both</td><td>10 × dice</td></tr>`;
  }
  const note: Record<string, string> = {
    start: 'Pass or land here: collect $200!',
    lucky: 'Take a Lucky Llama card.',
    hay: 'Take a Hay Bale card.',
    tax: `Pay ${money(s.tax ?? 0)} to the bank.`,
    pen: 'Just visiting! Llamas sent to the Pen wait here.',
    nap: 'A free nap. Nothing happens.',
    gopen: 'Go straight to the Llama Pen!',
  };
  const extra = s.kind === 'prop' ? 'Own the whole colour: rent ×2 and you can build!' : note[s.kind] ?? '';
  const mort = s.price ? `<tr><td>Mortgage</td><td>${money(s.price / 2)}</td></tr>` : '';
  return `<div class="deed" style="--c:${color}"><div class="top">${s.emoji} ${s.name}<small>${s.price ? `Price ${money(s.price)} · ` : ''}${owner}${d?.mortgaged ? ' · MORTGAGED' : ''}</small></div>
    <table>${rows}${mort}</table><div class="note">${extra}</div></div>`;
}
