import { ROUTE_CELL_SIZE } from '../config';
import type { HidingSpot, TileCoord } from './types';

export interface HabitSnapshot {
  version: 1;
  rounds: number;
  hidingSpotVisits: Record<string, number>;
  routeHeat: Record<string, number>;
}

function cleanRecord(input: unknown): Record<string, number> {
  if (!input || typeof input !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      result[key] = Math.floor(value);
    }
  }
  return result;
}

export function emptyHabitSnapshot(): HabitSnapshot {
  return { version: 1, rounds: 0, hidingSpotVisits: {}, routeHeat: {} };
}

function routeKey(tile: TileCoord): string {
  return `${Math.floor(tile.x / ROUTE_CELL_SIZE)},${Math.floor(tile.y / ROUTE_CELL_SIZE)}`;
}

function maxRecordValue(record: Record<string, number>): number {
  let max = 0;
  for (const value of Object.values(record)) max = Math.max(max, value);
  return max;
}

/**
 * Pure, render-independent record of what the player did in previous rounds.
 * The game layer persists this snapshot in localStorage.
 */
export class HabitTracker {
  private data: HabitSnapshot;

  constructor(snapshot?: Partial<HabitSnapshot> | null) {
    this.data = {
      version: 1,
      rounds: Number.isFinite(snapshot?.rounds) ? Math.max(0, Math.floor(snapshot?.rounds ?? 0)) : 0,
      hidingSpotVisits: cleanRecord(snapshot?.hidingSpotVisits),
      routeHeat: cleanRecord(snapshot?.routeHeat),
    };
  }

  get rounds(): number {
    return this.data.rounds;
  }

  recordHiding(spotId: string): void {
    this.data.hidingSpotVisits[spotId] = (this.data.hidingSpotVisits[spotId] ?? 0) + 1;
  }

  recordRoute(tile: TileCoord): void {
    const key = routeKey(tile);
    this.data.routeHeat[key] = (this.data.routeHeat[key] ?? 0) + 1;
  }

  endRound(): void {
    this.data.rounds += 1;
  }

  hideCount(spotId: string): number {
    return this.data.hidingSpotVisits[spotId] ?? 0;
  }

  routeCount(tile: TileCoord): number {
    return this.data.routeHeat[routeKey(tile)] ?? 0;
  }

  hideBonus(spotId: string): number {
    const max = maxRecordValue(this.data.hidingSpotVisits);
    return max > 0 ? this.hideCount(spotId) / max : 0;
  }

  routeBonus(tile: TileCoord): number {
    const max = maxRecordValue(this.data.routeHeat);
    return max > 0 ? this.routeCount(tile) / max : 0;
  }

  favouriteHidingSpot(spots: readonly HidingSpot[]): HidingSpot | null {
    let best: HidingSpot | null = null;
    let bestCount = 0;
    for (const spot of spots) {
      const count = this.hideCount(spot.id);
      if (count > bestCount) {
        best = spot;
        bestCount = count;
      }
    }
    return best;
  }

  serialise(): HabitSnapshot {
    return {
      version: 1,
      rounds: this.data.rounds,
      hidingSpotVisits: { ...this.data.hidingSpotVisits },
      routeHeat: { ...this.data.routeHeat },
    };
  }

  reset(): void {
    this.data = emptyHabitSnapshot();
  }
}
