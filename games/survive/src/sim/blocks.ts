// Every kind of block. No three.js or DOM here.
// `strength` decides which disasters can smash it (see disasters.ts).

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, DEEP: 4, CRYSTONE: 5, MAGMA: 6, LOG: 7, LEAF: 8, PLANK: 9, BRICK: 10,
  GLASS: 11, STEEL: 12, STAR: 13, DOOR: 14, TORCH: 15, RED: 16, YELLOW: 17, BLUE: 18, PINK: 19, GOLD: 20,
  DIAMOND: 21, RUBY: 22, FLOWER: 23, TALL: 24, CHAR: 25, LAVA: 26, ALIEN: 27, ALIENDIRT: 28, MUSH: 29,
  DUST: 30, SHARD: 31, RAINBOW: 32, ICE: 33, SNOW: 34,
} as const;

/** Picture layers in the block texture (view/textures.ts paints them in this order). */
export const TILES = [
  'grassTop', 'grassSide', 'dirt', 'stone', 'deep', 'crystone', 'magma', 'logTop', 'logSide', 'leaf', 'plank', 'brick',
  'glass', 'steel', 'star', 'door', 'torch', 'red', 'yellow', 'blue', 'pink', 'gold', 'diamond', 'ruby', 'flower',
  'tall', 'char', 'lava', 'alienTop', 'alienSide', 'alienDirt', 'mush', 'dust', 'shard', 'rainbow', 'ice', 'snow',
] as const;
export type Tile = (typeof TILES)[number];
const T = (t: Tile) => TILES.indexOf(t);

export interface Block {
  name: string;
  strength: number;
  /** Texture layers: top, side, bottom. */
  tiles: [number, number, number];
  shape: 'none' | 'cube' | 'cross' | 'torch';
  /** You bump into it. */
  solid: boolean;
  /** Hides what's behind it, and stops daylight. */
  opaque: boolean;
  /** Keeps wind, water and blasts out. */
  seals: boolean;
  /** Something a builder makes, so it holds up in an earthquake. */
  built: boolean;
  glow: number;
  gem: boolean;
}

export const BLOCKS: Block[] = [];
function def(id: number, name: string, strength: number, tiles: Tile | [Tile, Tile, Tile], extra: Partial<Block> = {}) {
  const t: [number, number, number] = typeof tiles === 'string' ? [T(tiles), T(tiles), T(tiles)] : [T(tiles[0]), T(tiles[1]), T(tiles[2])];
  BLOCKS[id] = { name, strength, tiles: t, shape: 'cube', solid: true, opaque: true, seals: true, built: false, glow: 0, gem: false, ...extra };
}
const plant: Partial<Block> = { shape: 'cross', solid: false, opaque: false, seals: false };

def(B.AIR, 'Air', 0, 'dirt', { shape: 'none', solid: false, opaque: false, seals: false });
def(B.GRASS, 'Grass', 1, ['grassTop', 'grassSide', 'dirt']);
def(B.DIRT, 'Dirt', 1, 'dirt');
def(B.STONE, 'Stone', 3, 'stone');
def(B.DEEP, 'Deep Stone', 3, 'deep');
def(B.CRYSTONE, 'Crystal Stone', 3, 'crystone');
def(B.MAGMA, 'Magma Stone', 3, 'magma', { glow: 0.35 });
def(B.LOG, 'Log', 2, ['logTop', 'logSide', 'logTop']);
def(B.LEAF, 'Leaves', 0, 'leaf', { seals: false });
def(B.PLANK, 'Wood', 2, 'plank', { built: true });
def(B.BRICK, 'Brick', 4, 'brick', { built: true });
def(B.GLASS, 'Glass', 2, 'glass', { opaque: false, built: true });
def(B.STEEL, 'Steel', 5, 'steel', { built: true });
def(B.STAR, 'Star Block', 9, 'star', { built: true, glow: 0.35 });
def(B.DOOR, 'Magic Door', 9, 'door', { solid: false, built: true });
def(B.TORCH, 'Torch', 0, 'torch', { shape: 'torch', solid: false, opaque: false, seals: false, glow: 1 });
def(B.RED, 'Red', 1, 'red', { built: true });
def(B.YELLOW, 'Yellow', 1, 'yellow', { built: true });
def(B.BLUE, 'Blue', 1, 'blue', { built: true });
def(B.PINK, 'Pink', 1, 'pink', { built: true });
def(B.GOLD, 'Gold', 3, 'gold', { gem: true, glow: 0.25 });
def(B.DIAMOND, 'Diamond', 3, 'diamond', { gem: true, glow: 0.35 });
def(B.RUBY, 'Ruby', 3, 'ruby', { gem: true, glow: 0.35 });
def(B.FLOWER, 'Flower', 0, 'flower', plant);
def(B.TALL, 'Tall Grass', 0, 'tall', plant);
def(B.CHAR, 'Burnt Ground', 1, 'char');
def(B.LAVA, 'Hot Rock', 1, 'lava', { glow: 1 });
def(B.ALIEN, 'Alien Grass', 1, ['alienTop', 'alienSide', 'alienDirt']);
def(B.ALIENDIRT, 'Alien Dirt', 1, 'alienDirt');
def(B.MUSH, 'Mushroom', 0, 'mush', { seals: false, glow: 0.3 });
def(B.DUST, 'Stardust', 1, 'dust', { glow: 0.25 });
def(B.SHARD, 'Star Crystal', 1, 'shard', { glow: 0.7 });
def(B.RAINBOW, 'Rainbow Ground', 1, 'rainbow', { glow: 0.3 });
def(B.ICE, 'Comet Ice', 1, 'ice', { glow: 0.2 });
def(B.SNOW, 'Snow', 1, 'snow');

/** What you can build with, in the order of the bar at the bottom of the screen. */
export const PALETTE: number[] = [
  B.DIRT, B.PLANK, B.STONE, B.BRICK, B.STEEL, B.STAR, B.GLASS, B.DOOR, B.TORCH, B.RED, B.YELLOW, B.BLUE, B.PINK,
];
