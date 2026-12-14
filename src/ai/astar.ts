import type { Grid } from './grid';
import { hasLineOfSight } from './los';
import type { TileCoord } from './types';

interface HeapNode {
  index: number;
  f: number;
}

class MinHeap {
  private readonly items: HeapNode[] = [];

  get size(): number {
    return this.items.length;
  }

  push(node: HeapNode): void {
    this.items.push(node);
    let child = this.items.length - 1;
    while (child > 0) {
      const parent = Math.floor((child - 1) / 2);
      const parentNode = this.items[parent]!;
      if (parentNode.f <= node.f) break;
      this.items[child] = parentNode;
      child = parent;
    }
    this.items[child] = node;
  }

  pop(): HeapNode | undefined {
    const root = this.items[0];
    const last = this.items.pop();
    if (!root || !last || this.items.length === 0) return root;
    let parent = 0;
    for (;;) {
      const left = parent * 2 + 1;
      const right = left + 1;
      if (left >= this.items.length) break;
      let smaller = left;
      if (right < this.items.length && (this.items[right]?.f ?? Infinity) < (this.items[left]?.f ?? Infinity)) {
        smaller = right;
      }
      if ((this.items[smaller]?.f ?? Infinity) >= last.f) break;
      this.items[parent] = this.items[smaller]!;
      parent = smaller;
    }
    this.items[parent] = last;
    return root;
  }
}

const DIRECTIONS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
] as const;

function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
}

function tileMid(tile: TileCoord): { x: number; y: number } {
  return { x: tile.x + 0.5, y: tile.y + 0.5 };
}

export function simplifyPath(grid: Grid, path: readonly TileCoord[]): TileCoord[] {
  if (path.length <= 2) return [...path];
  const result: TileCoord[] = [path[0]!];
  let anchor = 0;
  let safety = 0;
  while (anchor < path.length - 1 && safety < path.length + 4) {
    safety += 1;
    let next = path.length - 1;
    while (
      next > anchor + 1 &&
      !hasLineOfSight(
        grid,
        tileMid(path[anchor]!).x,
        tileMid(path[anchor]!).y,
        tileMid(path[next]!).x,
        tileMid(path[next]!).y,
      )
    ) {
      next -= 1;
    }
    result.push(path[next]!);
    anchor = next;
  }
  return result;
}

/**
 * A* over walkable tiles, 8-directional movement with no diagonal corner cutting.
 * Returns simplified tile waypoints (start + turns + goal) or null.
 */
export function findPath(grid: Grid, start: TileCoord, goal: TileCoord): TileCoord[] | null {
  if (!grid.isWalkable(start.x, start.y) || !grid.isWalkable(goal.x, goal.y)) return null;
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];

  const width = grid.width;
  const startIndex = start.y * width + start.x;
  const goalIndex = goal.y * width + goal.x;
  const gScore = new Float64Array(width * grid.height).fill(Infinity);
  const cameFrom = new Int32Array(width * grid.height).fill(-1);
  const closed = new Uint8Array(width * grid.height);

  gScore[startIndex] = 0;
  const open = new MinHeap();
  open.push({ index: startIndex, f: octile(start.x, start.y, goal.x, goal.y) });

  let guard = 0;
  const maxIterations = width * grid.height * 4;

  while (open.size > 0 && guard < maxIterations) {
    guard += 1;
    const current = open.pop();
    if (!current) break;
    if (closed[current.index]) continue;
    closed[current.index] = 1;
    if (current.index === goalIndex) {
      const reversed: TileCoord[] = [];
      let cursor = goalIndex;
      let safety = 0;
      while (cursor !== -1 && safety < width * grid.height + 2) {
        safety += 1;
        reversed.push({ x: cursor % width, y: Math.floor(cursor / width) });
        cursor = cameFrom[cursor] ?? -1;
      }
      reversed.reverse();
      return simplifyPath(grid, reversed);
    }

    const cx = current.index % width;
    const cy = Math.floor(current.index / width);
    const currentG = gScore[current.index] ?? Infinity;

    for (const [dx, dy, cost] of DIRECTIONS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!grid.isWalkable(nx, ny)) continue;
      if (dx !== 0 && dy !== 0) {
        if (!grid.isWalkable(cx + dx, cy) || !grid.isWalkable(cx, cy + dy)) continue;
      }
      const index = ny * width + nx;
      if (closed[index]) continue;
      const tentative = currentG + cost;
      if (tentative >= (gScore[index] ?? Infinity)) continue;
      gScore[index] = tentative;
      cameFrom[index] = current.index;
      open.push({ index, f: tentative + octile(nx, ny, goal.x, goal.y) });
    }
  }

  return null;
}
