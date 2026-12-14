import { describe, expect, it } from 'vitest';
import { DIFFICULTY_TUNING, TILE_SIZE } from '../src/config';
import { Grid } from '../src/ai/grid';
import { angleWithinCone, hasLineOfSight, normalizeAngle } from '../src/ai/los';
import { hearNoises, noiseLoudnessAt, senseVision } from '../src/ai/senses';
import type { NoiseEvent } from '../src/ai/types';

describe('line of sight', () => {
  it('sees along a clear row', () => {
    const grid = Grid.fromRows([
      '......',
      '......',
      '......',
      '......',
    ]);
    expect(hasLineOfSight(grid, 1.5, 1.5, 5.5, 1.5)).toBe(true);
  });

  it('is blocked by a wall', () => {
    const grid = Grid.fromRows([
      '......',
      '......',
      '..##..',
      '......',
    ]);
    expect(hasLineOfSight(grid, 1.5, 2.5, 5.5, 2.5)).toBe(false);
  });

  it('refuses diagonal corner peeking', () => {
    const grid = Grid.fromRows([
      '....',
      '..#.',
      '.#..',
      '....',
    ]);
    expect(hasLineOfSight(grid, 1.5, 1.5, 2.5, 2.5)).toBe(false);

    const open = Grid.fromRows([
      '....',
      '....',
      '....',
      '....',
    ]);
    expect(hasLineOfSight(open, 0.5, 0.5, 3.5, 3.5)).toBe(true);
  });

  it('treats out-of-bounds tiles as walls', () => {
    const grid = Grid.fromRows(['....', '....']);
    expect(hasLineOfSight(grid, 0.5, 0.5, 6.5, 0.5)).toBe(false);
  });
});

describe('vision cone', () => {
  it('accepts targets inside the half angle and rejects those behind', () => {
    expect(angleWithinCone(0, 0, 0, Math.PI / 4, 2, 2)).toBe(true);
    expect(angleWithinCone(0, 0, 0, Math.PI / 4, 2, 0)).toBe(true);
    expect(angleWithinCone(0, 0, 0, Math.PI / 4, 0, 2)).toBe(false);
    expect(angleWithinCone(0, 0, 0, Math.PI / 4, -2, 0)).toBe(false);
  });

  it('normalizes angles around the wrap point', () => {
    expect(normalizeAngle((Math.PI * 3) / 2)).toBeCloseTo(-Math.PI / 2);
    expect(normalizeAngle((-Math.PI * 3) / 2)).toBeCloseTo(Math.PI / 2);
  });
});

describe('senseVision', () => {
  const tuning = DIFFICULTY_TUNING.normal;
  const grid = Grid.fromRows([
    '..........',
    '..........',
    '....#.....',
    '..........',
    '..........',
    '..........',
    '..........',
    '..........',
  ]);

  it('returns the player position only when visible', () => {
    const monster = { x: 2.5 * TILE_SIZE, y: 4.5 * TILE_SIZE };
    const player = { x: 5.5 * TILE_SIZE, y: 4.5 * TILE_SIZE, hidden: false };
    const result = senseVision(grid, monster, 0, tuning, player);
    expect(result.visible).toBe(true);
    expect(result.seenPosition).toEqual({ x: player.x, y: player.y });
  });

  it('cannot see a hidden player even at point blank range', () => {
    const monster = { x: 2.5 * TILE_SIZE, y: 4.5 * TILE_SIZE };
    const player = { x: 2.6 * TILE_SIZE, y: 4.5 * TILE_SIZE, hidden: true };
    expect(senseVision(grid, monster, 0, tuning, player)).toEqual({
      visible: false,
      seenPosition: null,
    });
  });

  it('cannot see through walls', () => {
    const monster = { x: 2.5 * TILE_SIZE, y: 2.5 * TILE_SIZE };
    const player = { x: 6.5 * TILE_SIZE, y: 2.5 * TILE_SIZE, hidden: false };
    expect(senseVision(grid, monster, 0, tuning, player).visible).toBe(false);
  });

  it('is limited by vision range', () => {
    const monster = { x: 0.5 * TILE_SIZE, y: 7.5 * TILE_SIZE };
    const player = { x: 9.5 * TILE_SIZE, y: 7.5 * TILE_SIZE, hidden: false };
    expect(senseVision(grid, monster, 0, tuning, player).visible).toBe(false);
  });
});

describe('hearing', () => {
  const event: NoiseEvent = {
    id: 1,
    x: 0,
    y: 0,
    radius: 10,
    strength: 1,
    time: 0,
    source: 'run',
  };

  it('weakens with distance and drops to zero at the radius', () => {
    expect(noiseLoudnessAt(event, { x: 5 * TILE_SIZE, y: 0 })).toBeCloseTo(0.5);
    expect(noiseLoudnessAt(event, { x: 10 * TILE_SIZE, y: 0 })).toBe(0);
    expect(noiseLoudnessAt(event, { x: 14 * TILE_SIZE, y: 0 })).toBe(0);
  });

  it('only returns noises above the threshold', () => {
    const near = hearNoises([event], { x: 4 * TILE_SIZE, y: 0 }, 0.35);
    const far = hearNoises([event], { x: 9 * TILE_SIZE, y: 0 }, 0.35);
    expect(near).toHaveLength(1);
    expect(far).toHaveLength(0);
  });
});
