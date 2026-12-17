// The Llamapoly board: 40 spaces, going clockwise from Start (bottom-right corner).
// Prices and rents follow the classic property-trading game, so the money feels right.
// Plain data, no DOM: the tests use it too.

export type GroupId = 'mud' | 'sky' | 'pink' | 'orange' | 'red' | 'yellow' | 'green' | 'purple';
export type Kind = 'start' | 'prop' | 'train' | 'util' | 'tax' | 'lucky' | 'hay' | 'pen' | 'nap' | 'gopen';

export interface Space {
  i: number;
  name: string;
  kind: Kind;
  emoji: string;
  price?: number;
  /** Props: rent with 0, 1, 2, 3, 4 houses and with a hotel. */
  rent?: number[];
  /** Props: the cost of one house (a hotel costs the same, plus 4 houses back to the bank). */
  house?: number;
  group?: GroupId;
  /** Tax spaces: how much to pay. */
  tax?: number;
}

export const GROUPS: Record<GroupId, { color: string; label: string }> = {
  mud: { color: '#8a5a3b', label: 'Muddy' },
  sky: { color: '#7fd3f7', label: 'Sky Blue' },
  pink: { color: '#ef6fb6', label: 'Pink' },
  orange: { color: '#f7941d', label: 'Orange' },
  red: { color: '#e63946', label: 'Red' },
  yellow: { color: '#ffd23f', label: 'Yellow' },
  green: { color: '#2fae5a', label: 'Green' },
  purple: { color: '#6a4bc4', label: 'Purple' },
};

const p = (i: number, name: string, emoji: string, group: GroupId, price: number, house: number, rent: number[]): Space => ({
  i, name, emoji, kind: 'prop', group, price, house, rent,
});
const train = (i: number, name: string): Space => ({ i, name, emoji: '🚂', kind: 'train', price: 200 });

export const SPACES: Space[] = [
  { i: 0, name: 'Start', emoji: '🏁', kind: 'start' },
  p(1, 'Mud Puddle Lane', '💧', 'mud', 60, 50, [2, 10, 30, 90, 160, 250]),
  { i: 2, name: 'Hay Bale', emoji: '🌾', kind: 'hay' },
  p(3, 'Dusty Trail', '🌵', 'mud', 60, 50, [4, 20, 60, 180, 320, 450]),
  { i: 4, name: 'Wool Tax', emoji: '🧶', kind: 'tax', tax: 200 },
  train(5, 'Llama Express'),
  p(6, 'Hay Street', '🌾', 'sky', 100, 50, [6, 30, 90, 270, 400, 550]),
  { i: 7, name: 'Lucky Llama', emoji: '🍀', kind: 'lucky' },
  p(8, 'Fluffy Fence Road', '🪵', 'sky', 100, 50, [6, 30, 90, 270, 400, 550]),
  p(9, 'Wool Way', '🐑', 'sky', 120, 50, [8, 40, 100, 300, 450, 600]),
  { i: 10, name: 'Llama Pen', emoji: '🚧', kind: 'pen' },
  p(11, 'Alpaca Avenue', '🦙', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]),
  { i: 12, name: 'Hay Power Plant', emoji: '⚡', kind: 'util', price: 150 },
  p(13, 'Spit Spot Square', '💦', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]),
  p(14, 'Carrot Court', '🥕', 'pink', 160, 100, [12, 60, 180, 500, 700, 900]),
  train(15, 'Woolly Train'),
  p(16, 'Pebble Path', '🪨', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),
  { i: 17, name: 'Hay Bale', emoji: '🌾', kind: 'hay' },
  p(18, 'Cactus Corner', '🌵', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),
  p(19, 'Sunny Hill', '🌞', 'orange', 200, 100, [16, 80, 220, 600, 800, 1000]),
  { i: 20, name: 'Nap Spot', emoji: '💤', kind: 'nap' },
  p(21, 'Llama Lane', '🦙', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),
  { i: 22, name: 'Lucky Llama', emoji: '🍀', kind: 'lucky' },
  p(23, 'Bumpy Bridge', '🌉', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),
  p(24, 'Fuzzy Field', '🌼', 'red', 240, 150, [20, 100, 300, 750, 925, 1100]),
  train(25, 'Hay Wagon Train'),
  p(26, 'Banana Boulevard', '🍌', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]),
  p(27, 'Lemon Lake', '🍋', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]),
  { i: 28, name: 'Water Trough Works', emoji: '🚰', kind: 'util', price: 150 },
  p(29, 'Golden Grass', '✨', 'yellow', 280, 150, [24, 120, 360, 850, 1025, 1200]),
  { i: 30, name: 'Go to the Pen!', emoji: '👮', kind: 'gopen' },
  p(31, 'Mountain Meadow', '⛰️', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),
  p(32, 'Pine Peak', '🌲', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),
  { i: 33, name: 'Hay Bale', emoji: '🌾', kind: 'hay' },
  p(34, 'Cloud Castle Road', '☁️', 'green', 320, 200, [28, 150, 450, 1000, 1200, 1400]),
  train(35, 'Cloud Train'),
  { i: 36, name: 'Lucky Llama', emoji: '🍀', kind: 'lucky' },
  p(37, 'Rainbow Ranch', '🌈', 'purple', 350, 200, [35, 175, 500, 1100, 1300, 1500]),
  { i: 38, name: 'Fancy Hat Tax', emoji: '🎩', kind: 'tax', tax: 100 },
  p(39, 'Llama Palace', '🏰', 'purple', 400, 200, [50, 200, 600, 1400, 1700, 2000]),
];

export const PEN = 10;
export const START_PAY = 200;
export const START_CASH = 1500;
export const PEN_FINE = 50;
/** The bank only has this many houses and hotels. When they run out, nobody can build more. */
export const BANK_HOUSES = 32;
export const BANK_HOTELS = 12;

export const TRAINS = [5, 15, 25, 35];
export const UTILS = [12, 28];

export const isOwnable = (i: number) => {
  const k = SPACES[i].kind;
  return k === 'prop' || k === 'train' || k === 'util';
};
export const OWNABLE = SPACES.filter((s) => isOwnable(s.i)).map((s) => s.i);

export function groupMembers(g: GroupId): number[] {
  return SPACES.filter((s) => s.group === g).map((s) => s.i);
}

export const mortgageValue = (i: number) => (SPACES[i].price ?? 0) / 2;
/** Paying back a mortgage costs the mortgage plus 10%. */
export const unmortgageCost = (i: number) => Math.ceil(mortgageValue(i) * 1.1);
