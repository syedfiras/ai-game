import { describe, expect, it } from 'vitest';
import { findPath, simplifyPath } from '../src/ai/astar';
import { Grid } from '../src/ai/grid';
import { hasLineOfSight } from '../src/ai/los';
import type { TileCoord } from '../src/ai/types';

function openGrid(width: number, height: number): Grid {
  return Grid.fromRows(Array.from({ length: height }, () => '.'.repeat(width)));
}

function mid(tile: TileCoord): { x: number; y: number } {
  return { x: tile.x + 0.5, y: tile.y + 0.5 };
}

describe('A* pathfinding', () => {
  it('returns a simple direct path across an open room', () => {
    const grid = openGrid(8, 6);
    const path = findPath(grid, { x: 1, y: 1 }, { x: 6, y: 4 });
    expect(path).not.toBeNull();
    expect(path![0]).toEqual({ x: 1, y: 1 });
    expect(path![path!.length - 1]).toEqual({ x: 6, y: 4 });
    expect(path!.length).toBeLessThanOrEqual(3);
    for (const tile of path!) {
      expect(grid.isWalkable(tile.x, tile.y)).toBe(true);
    }
  });

  it('returns null when the target is sealed off', () => {
    const grid = Grid.fromRows([
      '.....',
      '.###.',
      '.#.#.',
      '.###.',
      '.....',
    ]);
    expect(findPath(grid, { x: 1, y: 1 }, { x: 3, y: 3 })).toBeNull();
  });

  it('detours around walls instead of walking through them', () => {
    const grid = Grid.fromRows([
      '........',
      '..####..',
      '..#..#..',
      '..#..#..',
      '........',
    ]);
    const path = findPath(grid, { x: 1, y: 2 }, { x: 6, y: 2 });
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(2);
    for (const tile of path!) {
      expect(grid.isWalkable(tile.x, tile.y)).toBe(true);
    }
    for (let index = 0; index < path!.length - 1; index += 1) {
      const a = mid(path![index]!);
      const b = mid(path![index + 1]!);
      expect(hasLineOfSight(grid, a.x, a.y, b.x, b.y)).toBe(true);
    }
  });

  it('does not cut diagonally between two wall corners', () => {
    const grid = Grid.fromRows([
      '.....',
      '..#..',
      '.#...',
      '.....',
    ]);
    const cornerCutOnly = findPath(grid, { x: 1, y: 1 }, { x: 2, y: 2 });
    expect(cornerCutOnly).not.toBeNull();
    expect(cornerCutOnly!.length).toBeGreaterThan(2);
  });

  it('handles start equal to goal', () => {
    const grid = openGrid(4, 4);
    expect(findPath(grid, { x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([{ x: 2, y: 2 }]);
  });

  it('simplifies a staircase path into long visible segments', () => {
    const grid = openGrid(8, 8);
    const staircase: TileCoord[] = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 3 },
    ];
    const simplified = simplifyPath(grid, staircase);
    expect(simplified[0]).toEqual({ x: 1, y: 1 });
    expect(simplified[simplified.length - 1]).toEqual({ x: 5, y: 3 });
    expect(simplified.length).toBeLessThan(staircase.length);
  });
});
