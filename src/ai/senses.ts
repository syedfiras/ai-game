import { TILE_SIZE, type AiTuning } from '../config';
import type { Grid } from './grid';
import { angleWithinCone, hasLineOfSight } from './los';
import type { AudibleNoise, NoiseEvent, PlayerPerception, PlayerSnapshot, Vec2 } from './types';

/**
 * The sense organ is allowed to inspect the true player snapshot, but it only
 * exposes a position when the player is actually visible (cone + range + LOS,
 * and not hidden). The agent never sees raw coordinates outside this result.
 */
export function senseVision(
  grid: Grid,
  monsterPosition: Vec2,
  facing: number,
  tuning: AiTuning,
  player: PlayerSnapshot,
): PlayerPerception {
  if (player.hidden) return { visible: false, seenPosition: null };

  const mx = monsterPosition.x / TILE_SIZE;
  const my = monsterPosition.y / TILE_SIZE;
  const px = player.x / TILE_SIZE;
  const py = player.y / TILE_SIZE;

  const distance = Math.hypot(px - mx, py - my);
  if (distance > tuning.visionRangeTiles) return { visible: false, seenPosition: null };

  const halfAngle = (tuning.visionHalfAngleDeg * Math.PI) / 180;
  if (!angleWithinCone(mx, my, facing, halfAngle, px, py)) {
    return { visible: false, seenPosition: null };
  }

  if (!hasLineOfSight(grid, mx, my, px, py)) return { visible: false, seenPosition: null };

  return { visible: true, seenPosition: { x: player.x, y: player.y } };
}

/** Loudness is strongest at the source and drops linearly to the radius edge. */
export function noiseLoudnessAt(event: NoiseEvent, listener: Vec2): number {
  const distance = Math.hypot(event.x - listener.x, event.y - listener.y) / TILE_SIZE;
  if (distance > event.radius) return 0;
  return Math.max(0, event.strength * (1 - distance / event.radius));
}

export function hearNoises(
  events: readonly NoiseEvent[],
  listener: Vec2,
  threshold: number,
): AudibleNoise[] {
  const heard: AudibleNoise[] = [];
  for (const event of events) {
    const loudness = noiseLoudnessAt(event, listener);
    if (loudness > threshold) heard.push({ event, loudness });
  }
  return heard;
}
