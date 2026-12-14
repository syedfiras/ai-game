export interface Vec2 {
  x: number;
  y: number;
}

export interface TileCoord {
  x: number;
  y: number;
}

export type MonsterState = 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'SEARCH' | 'AMBUSH';

export type NoiseSource = 'walk' | 'run' | 'stone';

export interface NoiseEvent {
  id: number;
  x: number;
  y: number;
  /** Audible radius in tiles. */
  radius: number;
  /** Strength at the origin, between 0 and 1+. */
  strength: number;
  time: number;
  source: NoiseSource;
}

export interface PlayerSnapshot {
  x: number;
  y: number;
  hidden: boolean;
}

export interface PlayerPerception {
  visible: boolean;
  /** Populated only when the player is genuinely visible. */
  seenPosition: Vec2 | null;
}

export interface AudibleNoise {
  event: NoiseEvent;
  loudness: number;
}

export interface Perception {
  vision: PlayerPerception;
  noises: AudibleNoise[];
}

export interface HidingSpot {
  id: string;
  tile: TileCoord;
}

export function tileEquals(a: TileCoord | null, b: TileCoord | null): boolean {
  return !!a && !!b && a.x === b.x && a.y === b.y;
}

export function tileDistance(a: TileCoord, b: TileCoord): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
