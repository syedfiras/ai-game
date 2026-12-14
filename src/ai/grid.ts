import { TILE_SIZE } from '../config';
import type { TileCoord, Vec2 } from './types';

export const TILE_FLOOR = 0;
export const TILE_WALL = 1;

export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly cells: Uint8Array;

  constructor(width: number, height: number, cells?: Uint8Array) {
    this.width = width;
    this.height = height;
    this.cells = cells ? new Uint8Array(cells) : new Uint8Array(width * height);
  }

  static fromRows(rows: readonly string[], wallChar = '#'): Grid {
    const height = rows.length;
    const width = rows[0]?.length ?? 0;
    const cells = new Uint8Array(width * height);
    for (let y = 0; y < height; y += 1) {
      const row = rows[y] ?? '';
      for (let x = 0; x < width; x += 1) {
        cells[y * width + x] = row[x] === wallChar ? TILE_WALL : TILE_FLOOR;
      }
    }
    return new Grid(width, height, cells);
  }

  inBounds(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height;
  }

  isWalkable(tx: number, ty: number): boolean {
    return this.inBounds(tx, ty) && this.cells[ty * this.width + tx] === TILE_FLOOR;
  }

  isWall(tx: number, ty: number): boolean {
    return !this.inBounds(tx, ty) || this.cells[ty * this.width + tx] === TILE_WALL;
  }

  set(tx: number, ty: number, wall: boolean): void {
    if (!this.inBounds(tx, ty)) return;
    this.cells[ty * this.width + tx] = wall ? TILE_WALL : TILE_FLOOR;
  }

  clone(): Grid {
    return new Grid(this.width, this.height, this.cells);
  }
}

export function worldToTile(x: number, y: number): TileCoord {
  return { x: Math.floor(x / TILE_SIZE), y: Math.floor(y / TILE_SIZE) };
}

export function tileCenter(tile: TileCoord): Vec2 {
  return { x: (tile.x + 0.5) * TILE_SIZE, y: (tile.y + 0.5) * TILE_SIZE };
}

export function tileCenterValues(x: number, y: number): Vec2 {
  return { x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE };
}

export function computeDistanceField(grid: Grid, start: TileCoord): Int32Array {
  const distances = new Int32Array(grid.width * grid.height).fill(-1);
  if (!grid.isWalkable(start.x, start.y)) return distances;
  const queue: number[] = [];
  const startIndex = start.y * grid.width + start.x;
  distances[startIndex] = 0;
  queue.push(startIndex);

  const neighbours = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head]!;
    const x = index % grid.width;
    const y = Math.floor(index / grid.width);
    const nextDistance = (distances[index] ?? 0) + 1;
    for (const [dx, dy] of neighbours) {
      const nx = x + dx;
      const ny = y + dy;
      if (!grid.isWalkable(nx, ny)) continue;
      const nIndex = ny * grid.width + nx;
      if (distances[nIndex] !== -1) continue;
      distances[nIndex] = nextDistance;
      queue.push(nIndex);
    }
  }
  return distances;
}

export function distanceAt(field: Int32Array, grid: Grid, tile: TileCoord): number {
  if (!grid.inBounds(tile.x, tile.y)) return -1;
  return field[tile.y * grid.width + tile.x] ?? -1;
}
