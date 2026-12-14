import type { Grid } from './grid';
import { worldToTile } from './grid';
import type { HabitTracker } from './habits';
import { pickWeighted } from './rng';
import type { HidingSpot, TileCoord, Vec2 } from './types';

export interface SeenRecord {
  tile: TileCoord;
  at: number;
}

export interface PeakProbability {
  tile: TileCoord;
  value: number;
}

const DIFFUSE_INTERVAL = 0.5;
const DECAY = 0.985;

/**
 * Probability-style heat map of where the player might be.
 * - Sight raises confidence sharply at the seen tile.
 * - Noise raises confidence more weakly at the noise origin.
 * - Every half second the map diffuses into walkable neighbours and decays.
 * - Searched areas are pushed to almost zero for a few seconds.
 */
export class MonsterMemory {
  readonly width: number;
  readonly height: number;
  readonly probability: Float32Array;
  readonly searchedUntil: Float32Array;
  lastSeen: SeenRecord | null = null;
  private diffusionClock = 0;

  constructor(private readonly grid: Grid) {
    this.width = grid.width;
    this.height = grid.height;
    this.probability = new Float32Array(this.width * this.height);
    this.searchedUntil = new Float32Array(this.width * this.height);
  }

  private index(tx: number, ty: number): number {
    return ty * this.width + tx;
  }

  private addAt(tx: number, ty: number, amount: number): void {
    if (!this.grid.isWalkable(tx, ty)) return;
    const index = this.index(tx, ty);
    this.probability[index] = Math.min(1, (this.probability[index] ?? 0) + amount);
  }

  observeSight(position: Vec2, now: number): void {
    const tile = worldToTile(position.x, position.y);
    this.lastSeen = { tile: { ...tile }, at: now };
    this.addAt(tile.x, tile.y, 1);
    for (const [dx, dy, amount] of [
      [1, 0, 0.45],
      [-1, 0, 0.45],
      [0, 1, 0.45],
      [0, -1, 0.45],
      [1, 1, 0.2],
      [1, -1, 0.2],
      [-1, 1, 0.2],
      [-1, -1, 0.2],
    ] as const) {
      this.addAt(tile.x + dx, tile.y + dy, amount);
    }
  }

  addNoise(position: Vec2, strength: number): void {
    const tile = worldToTile(position.x, position.y);
    const amount = Math.min(1, 0.45 * Math.max(0, strength));
    this.addAt(tile.x, tile.y, amount);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      this.addAt(tile.x + dx, tile.y + dy, amount * 0.35);
    }
  }

  tick(dt: number, now: number): void {
    this.diffusionClock += dt;
    let steps = 0;
    while (this.diffusionClock >= DIFFUSE_INTERVAL && steps < 4) {
      this.diffusionClock -= DIFFUSE_INTERVAL;
      this.diffuse();
      this.decay();
      this.suppressSearched(now);
      steps += 1;
    }
  }

  private diffuse(): void {
    const next = new Float32Array(this.probability.length);
    const neighbourWeights = [
      [1, 0, 0.08],
      [-1, 0, 0.08],
      [0, 1, 0.08],
      [0, -1, 0.08],
      [1, 1, 0.04],
      [1, -1, 0.04],
      [-1, 1, 0.04],
      [-1, -1, 0.04],
    ] as const;

    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const index = this.index(x, y);
        const value = this.probability[index] ?? 0;
        if (value <= 0.00001) continue;
        let keep = value * 0.52;
        for (const [dx, dy, weight] of neighbourWeights) {
          const nx = x + dx;
          const ny = y + dy;
          if (!this.grid.isWalkable(nx, ny)) {
            keep += value * weight;
          } else {
            next[this.index(nx, ny)] = (next[this.index(nx, ny)] ?? 0) + value * weight;
          }
        }
        next[index] = (next[index] ?? 0) + keep;
      }
    }

    for (let i = 0; i < next.length; i += 1) {
      this.probability[i] = Math.min(1, next[i] ?? 0);
    }
  }

  private decay(): void {
    for (let i = 0; i < this.probability.length; i += 1) {
      this.probability[i] = (this.probability[i] ?? 0) * DECAY;
    }
  }

  private suppressSearched(now: number): void {
    for (let i = 0; i < this.searchedUntil.length; i += 1) {
      if ((this.searchedUntil[i] ?? 0) > now) {
        this.probability[i] = (this.probability[i] ?? 0) * 0.05;
      }
    }
  }

  markSearched(tile: TileCoord, now: number, radiusTiles = 1.9, holdSeconds = 5): void {
    const radius = Math.ceil(radiusTiles);
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.hypot(dx, dy) > radiusTiles) continue;
        const tx = tile.x + dx;
        const ty = tile.y + dy;
        if (!this.grid.isWalkable(tx, ty)) continue;
        const index = this.index(tx, ty);
        this.probability[index] = (this.probability[index] ?? 0) * 0.03;
        this.searchedUntil[index] = Math.max(this.searchedUntil[index] ?? 0, now + holdSeconds);
      }
    }
  }

  probabilityAt(tx: number, ty: number): number {
    if (!this.grid.inBounds(tx, ty)) return 0;
    return this.probability[this.index(tx, ty)] ?? 0;
  }

  peak(): PeakProbability {
    let bestTile: TileCoord = { x: -1, y: -1 };
    let best = 0;
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const value = this.probability[this.index(x, y)] ?? 0;
        if (value > best) {
          best = value;
          bestTile = { x, y };
        }
      }
    }
    return { tile: bestTile, value: best };
  }

  clearLearned(): void {
    this.probability.fill(0);
    this.searchedUntil.fill(0);
    this.lastSeen = null;
    this.diffusionClock = 0;
  }
}

export interface SearchTargetContext {
  habits?: HabitTracker;
  hidingSpots: readonly HidingSpot[];
  rng: () => number;
  exclude?: TileCoord;
}

/**
 * Weighted sample of the probability map, blended with learned route heat and
 * favourite hiding spots. This is how SEARCH uses both current evidence and
 * experience from earlier rounds.
 */
export function pickSearchTarget(
  grid: Grid,
  memory: MonsterMemory,
  context: SearchTargetContext,
): TileCoord | null {
  const candidates: TileCoord[] = [];
  const weights: number[] = [];

  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      if (!grid.isWalkable(x, y)) continue;
      if (context.exclude && context.exclude.x === x && context.exclude.y === y) continue;
      const probability = memory.probabilityAt(x, y);
      if (probability <= 0.012) continue;
      const route = context.habits ? context.habits.routeBonus({ x, y }) : 0;
      candidates.push({ x, y });
      weights.push(Math.pow(probability, 1.35) * (1 + route * 1.4));
    }
  }

  for (const spot of context.hidingSpots) {
    if (!grid.isWalkable(spot.tile.x, spot.tile.y)) continue;
    if (context.exclude && context.exclude.x === spot.tile.x && context.exclude.y === spot.tile.y) continue;
    const hideBonus = context.habits ? context.habits.hideBonus(spot.id) : 0;
    if (hideBonus <= 0) continue;
    candidates.push({ ...spot.tile });
    weights.push(0.18 + hideBonus * 0.9);
  }

  if (candidates.length === 0) return null;
  return pickWeighted(candidates, weights, context.rng);
}
