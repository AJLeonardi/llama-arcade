/** One line in whats-new.json: a new game, or something new in a game. */
export interface NewsItem {
  /** YYYY-MM-DD, the day it went live. */
  date: string;
  /** The game's folder name, games/<id>/. */
  game: string;
  kind: 'new' | 'update';
  /** One short sentence a 7-year-old can read. */
  text: string;
}

/** How long a tile wears its NEW! or UPDATED! sticker. */
export const STICKER_DAYS = 14;

const DAY = 24 * 60 * 60 * 1000;

/** Newest first; on the same day, a brand-new game before its updates. */
export function sortNews(items: NewsItem[]): NewsItem[] {
  return [...items].sort((a, b) => b.date.localeCompare(a.date) || (a.kind === 'new' ? -1 : 0) - (b.kind === 'new' ? -1 : 0));
}

/** The sticker for each game that changed in the last STICKER_DAYS days. A new game beats an update. */
export function stickers(items: NewsItem[], now: Date): Map<string, 'new' | 'update'> {
  const out = new Map<string, 'new' | 'update'>();
  for (const item of items) {
    const age = now.getTime() - new Date(`${item.date}T00:00:00`).getTime();
    if (age < 0 || age > STICKER_DAYS * DAY) continue;
    if (item.kind === 'new' || !out.has(item.game)) out.set(item.game, item.kind);
  }
  return out;
}

/** "Dec 15" — short, so it fits on a phone. */
export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
