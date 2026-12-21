import { BUILD, startPwa, reloadForUpdate } from '../shared/pwa';
import newsJson from '../whats-new.json';
import { sortNews, stickers, shortDate, type NewsItem } from './whats-new';

/** What a game says about itself in games/<id>/game.json. */
interface GameInfo {
  title: string;
  blurb: string;
  color: string;
  order: number;
}

// Every games/<id>/game.json becomes a tile, so a new game shows up here by itself.
const infos = import.meta.glob<GameInfo>('../games/*/game.json', { eager: true, import: 'default' });
const games = Object.entries(infos)
  .map(([path, info]) => ({ id: path.split('/')[2], ...info }))
  .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

const news = sortNews(newsJson as NewsItem[]);
const sticker = stickers(news, new Date());

const list = document.getElementById('games')!;
for (const g of games) {
  const a = document.createElement('a');
  a.className = 'game';
  a.href = `./games/${g.id}/`;
  a.style.setProperty('--tile', g.color);
  a.innerHTML = `<img alt="" src="./games/${g.id}/icon-512.png"><div class="title"></div><div class="blurb"></div>`;
  a.querySelector('.title')!.textContent = g.title;
  a.querySelector('.blurb')!.textContent = g.blurb;
  const s = sticker.get(g.id);
  if (s) {
    const tag = document.createElement('span');
    tag.className = `sticker ${s}`;
    tag.textContent = s === 'new' ? 'NEW!' : 'UPDATED!';
    a.appendChild(tag);
  }
  list.appendChild(a);
}

// What's New: the latest few from whats-new.json, the rest behind "See more".
const SHOWN = 3;
const titles = new Map(games.map((g) => [g.id, g.title]));
const newsList = document.getElementById('news-list')!;
news.forEach((item, i) => {
  if (!titles.has(item.game)) return;
  const li = document.createElement('li');
  if (i >= SHOWN) li.hidden = true;
  li.innerHTML =
    `<a href="./games/${item.game}/"><img alt="" src="./games/${item.game}/icon-192.png">` +
    `<span class="what"><span class="head"><span class="pill ${item.kind}"></span><b></b><time></time></span>` +
    `<span class="text"></span></span></a>`;
  li.querySelector('.pill')!.textContent = item.kind === 'new' ? 'NEW GAME' : 'UPDATE';
  li.querySelector('b')!.textContent = titles.get(item.game)!;
  li.querySelector('time')!.textContent = shortDate(item.date);
  li.querySelector('time')!.setAttribute('datetime', item.date);
  li.querySelector('.text')!.textContent = item.text;
  newsList.appendChild(li);
});
const more = document.getElementById('news-more') as HTMLButtonElement;
more.hidden = news.length <= SHOWN;
more.addEventListener('click', () => {
  const open = more.textContent === 'See more';
  newsList.querySelectorAll<HTMLLIElement>('li').forEach((li, i) => (li.hidden = open ? false : i >= SHOWN));
  more.textContent = open ? 'See less' : 'See more';
});

document.getElementById('build')!.textContent = `build ${BUILD}`;

// Nothing to lose on the menu, so just reload into a newer build.
startPwa({ onUpdate: reloadForUpdate });
