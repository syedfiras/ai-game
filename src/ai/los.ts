import type { Grid } from './grid';
import type { Vec2 } from './types';

export function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let result = angle % twoPi;
  if (result >= Math.PI) result -= twoPi;
  if (result < -Math.PI) result += twoPi;
  return result;
}

/**
 * Grid DDA line-of-sight test in tile coordinates.
 * Walls block the line. Diagonal corner peeking is refused when either
 * orthogonal neighbour at the corner is a wall.
 */
export function hasLineOfSight(
  grid: Grid,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): boolean {
  if (![ax, ay, bx, by].every(Number.isFinite)) return false;

  let tx = Math.floor(ax);
  let ty = Math.floor(ay);
  const ex = Math.floor(bx);
  const ey = Math.floor(by);

  if (!grid.isWalkable(tx, ty) || !grid.isWalkable(ex, ey)) return false;
  if (tx === ex && ty === ey) return true;

  const dx = bx - ax;
  const dy = by - ay;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);

  let tMaxX = dx === 0 ? Infinity : dx > 0 ? (tx + 1 - ax) / dx : (ax - tx) / -dx;
  let tMaxY = dy === 0 ? Infinity : dy > 0 ? (ty + 1 - ay) / dy : (ay - ty) / -dy;

  let guard = 0;
  while ((tx !== ex || ty !== ey) && guard < grid.width * grid.height + 8) {
    guard += 1;
    if (Math.abs(tMaxX - tMaxY) < 1e-9) {
      if (grid.isWall(tx + stepX, ty) || grid.isWall(tx, ty + stepY)) return false;
      tx += stepX;
      ty += stepY;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
    } else if (tMaxX < tMaxY) {
      tx += stepX;
      tMaxX += tDeltaX;
    } else {
      ty += stepY;
      tMaxY += tDeltaY;
    }
    if (!grid.isWalkable(tx, ty)) return false;
  }

  return tx === ex && ty === ey;
}

export function angleWithinCone(
  ax: number,
  ay: number,
  facing: number,
  halfAngle: number,
  bx: number,
  by: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) return true;
  const angle = Math.atan2(dy, dx);
  return Math.abs(normalizeAngle(angle - facing)) <= halfAngle + 1e-9;
}

export function distanceTiles(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
