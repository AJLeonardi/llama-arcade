import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sortNews, stickers, type NewsItem } from './whats-new';

const root = resolve(import.meta.dirname, '..');
const news: NewsItem[] = JSON.parse(readFileSync(resolve(root, 'whats-new.json'), 'utf8'));

describe('whats-new.json', () => {
  it('every item names a real game, a real date and says something', () => {
    for (const item of news) {
      const where = JSON.stringify(item);
      expect(existsSync(resolve(root, 'games', item.game, 'game.json')), `no games/${item.game}/: ${where}`).toBe(true);
      expect(item.date, where).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(new Date(item.date).getTime()), where).toBe(false);
      expect(['new', 'update'], where).toContain(item.kind);
      expect(item.text.trim().length, where).toBeGreaterThan(0);
    }
  });

  it('is newest first, so new lines go at the top', () => {
    const dates = news.map((n) => n.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('every game has its "new" line', () => {
    const fresh = new Set(news.filter((n) => n.kind === 'new').map((n) => n.game));
    const games = Object.keys(import.meta.glob('../games/*/game.json')).map((p) => p.split('/')[2]);
    for (const id of games) expect(fresh.has(id), `add a "new" line for ${id} to whats-new.json`).toBe(true);
  });
});

describe('stickers', () => {
  const items: NewsItem[] = [
    { date: '2026-12-15', game: 'a', kind: 'update', text: '' },
    { date: '2026-12-10', game: 'a', kind: 'new', text: '' },
    { date: '2026-12-12', game: 'b', kind: 'update', text: '' },
    { date: '2026-10-01', game: 'c', kind: 'new', text: '' },
  ];
  it('shows NEW over UPDATED, and drops old news', () => {
    const s = stickers(items, new Date('2026-12-20T12:00:00'));
    expect(s.get('a')).toBe('new');
    expect(s.get('b')).toBe('update');
    expect(s.has('c')).toBe(false);
  });
  it('sorts newest first with the new game before its same-day update', () => {
    const sorted = sortNews([
      { date: '2026-11-20', game: 'x', kind: 'update', text: '' },
      { date: '2026-11-20', game: 'x', kind: 'new', text: '' },
      { date: '2026-12-01', game: 'y', kind: 'update', text: '' },
    ]);
    expect(sorted.map((n) => `${n.game}-${n.kind}`)).toEqual(['y-update', 'x-new', 'x-update']);
  });
});
