import { TILE_SIZE } from '../../config';
import type { Grid } from '../../ai/grid';
import type { Vec2 } from '../../ai/types';

export function collidesWithWall(grid: Grid, x: number, y: number, radius: number): boolean {
  const left = Math.floor((x - radius) / TILE_SIZE);
  const right = Math.floor((x + radius - 0.001) / TILE_SIZE);
  const top = Math.floor((y - radius) / TILE_SIZE);
  const bottom = Math.floor((y + radius - 0.001) / TILE_SIZE);
  for (let ty = top; ty <= bottom; ty += 1) {
    for (let tx = left; tx <= right; tx += 1) {
      if (grid.isWall(tx, ty)) return true;
    }
  }
  return false;
}

export function moveWithCollision(
  grid: Grid,
  position: Vec2,
  radius: number,
  dx: number,
  dy: number,
): Vec2 {
  let x = position.x;
  let y = position.y;

  if (dx !== 0 && !collidesWithWall(grid, x + dx, y, radius)) {
    x += dx;
  }
  if (dy !== 0 && !collidesWithWall(grid, x, y + dy, radius)) {
    y += dy;
  }
  return { x, y };
}
