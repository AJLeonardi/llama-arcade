// "Am I safe in here?" Spreads out from the player through every open space, like water or wind would.
// Reaching the sky means there's a hole. Otherwise the blocks it touched are the shelter's walls.
import { BLOCKS } from './blocks';
import type { World } from './world';

export interface Wall { x: number; y: number; z: number; strength: number; /** Blocks below natural ground. */ depth: number; /** Steps from the player. */ far: number }

export interface Shelter {
  sealed: boolean;
  /** Steps to the open sky: 0 = standing outside. Infinity when sealed. */
  path: number;
  cells: [number, number, number][];
  walls: Wall[];
  /** Natural rock or dirt in the ceiling near the player, which an earthquake shakes loose. */
  loose: Wall[];
  /** Player's height above the natural ground (negative = underground). */
  height: number;
}

const MAX_CELLS = 5000;
const DIRS = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];

export function checkShelter(w: World, px: number, py: number, pz: number): Shelter {
  const x0 = Math.floor(px), y0 = Math.floor(py + 0.01), z0 = Math.floor(pz);
  const cells: [number, number, number][] = [[x0, y0, z0]], far = [0];
  const seen = new Set<string>([`${x0},${y0},${z0}`]);
  const walls: Wall[] = [], loose: Wall[] = [];
  let path = Infinity;
  for (let i = 0; i < cells.length && i < MAX_CELLS; i++) {
    const [x, y, z] = cells[i];
    if (path === Infinity && y > w.sealTop(x, z) && y > w.ground(x, z) - 2) { // the bottom of a deep shaft is not "outside"
      path = far[i];
      if (i > 400) break;
    }
    if (path < Infinity && far[i] > 6) break; // open: only the ceiling close by still matters
    for (const [dx, dy, dz] of DIRS) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      const k = `${nx},${ny},${nz}`;
      const b = BLOCKS[w.get(nx, ny, nz)];
      if (b.seals) {
        const wall = { x: nx, y: ny, z: nz, strength: b.strength, depth: w.ground(nx, nz) - ny, far: far[i] };
        if (dy === 1 && !b.built && Math.abs(nx - x0) <= 3 && Math.abs(nz - z0) <= 3 && ny > y0 && ny < y0 + 9) loose.push(wall);
        if (!seen.has(k)) walls.push(wall);
        seen.add(k);
      } else if (!seen.has(k)) {
        seen.add(k);
        cells.push([nx, ny, nz]);
        far.push(far[i] + 1);
      }
    }
  }
  return { sealed: path === Infinity, path, cells, walls, loose, height: y0 - 1 - w.ground(x0, z0) };
}
