import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/config';
import { Grid } from '../src/ai/grid';
import { HabitTracker } from '../src/ai/habits';
import { MonsterMemory, pickSearchTarget } from '../src/ai/memory';
import { mulberry32 } from '../src/ai/rng';

function world(tileX: number, tileY: number): { x: number; y: number } {
  return { x: (tileX + 0.5) * TILE_SIZE, y: (tileY + 0.5) * TILE_SIZE };
}

function testGrid(): Grid {
  return Grid.fromRows([
    '.......',
    '.......',
    '...#...',
    '.......',
    '.......',
    '.......',
    '.......',
  ]);
}

describe('probability memory', () => {
  it('diffuses probability into walkable neighbours but never into walls', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    memory.addNoise(world(2, 2), 1);
    const before = memory.probabilityAt(2, 2);
    memory.tick(0.6, 0.6);
    const after = memory.probabilityAt(2, 2);

    expect(after).toBeLessThan(before);
    expect(memory.probabilityAt(2, 1)).toBeGreaterThan(0);
    expect(memory.probabilityAt(1, 2)).toBeGreaterThan(0);
    expect(memory.probabilityAt(3, 2)).toBe(0);
    expect(memory.probabilityAt(4, 2)).toBe(0);
  });

  it('raises confidence sharply at a seen position and records last seen', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    memory.observeSight(world(2, 4), 10);
    expect(memory.lastSeen).toEqual({ tile: { x: 2, y: 4 }, at: 10 });
    expect(memory.probabilityAt(2, 4)).toBeGreaterThan(0.9);
    expect(memory.peak().tile).toEqual({ x: 2, y: 4 });
  });

  it('drops probability to near zero in searched tiles', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    memory.observeSight(world(2, 4), 1);
    memory.markSearched({ x: 2, y: 4 }, 2, 1.5);
    expect(memory.probabilityAt(2, 4)).toBeLessThan(0.05);
    expect(memory.searchedUntil[4 * grid.width + 2]).toBeGreaterThan(2);
  });

  it('decays and diffuses over time', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    memory.observeSight(world(2, 4), 0);
    const initialPeak = memory.peak().value;
    for (let index = 0; index < 30; index += 1) {
      memory.tick(0.6, (index + 1) * 0.6);
    }
    expect(memory.peak().value).toBeLessThan(initialPeak);
  });

  it('clears learned probability on reset', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    memory.observeSight(world(2, 4), 1);
    memory.clearLearned();
    expect(memory.probabilityAt(2, 4)).toBe(0);
    expect(memory.lastSeen).toBeNull();
  });
});

describe('search target selection', () => {
  it('returns null when there is no evidence and no learned habits', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    const target = pickSearchTarget(grid, memory, {
      hidingSpots: [],
      rng: mulberry32(1),
    });
    expect(target).toBeNull();
  });

  it('samples from the probability map and respects the excluded tile', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    memory.observeSight(world(2, 4), 0);
    const target = pickSearchTarget(grid, memory, {
      hidingSpots: [],
      rng: mulberry32(2),
      exclude: { x: 2, y: 4 },
    });
    expect(target).not.toBeNull();
    expect(grid.isWalkable(target!.x, target!.y)).toBe(true);
    expect(target).not.toEqual({ x: 2, y: 4 });
  });

  it('adds learned hiding spots even when the probability map is cold', () => {
    const grid = testGrid();
    const memory = new MonsterMemory(grid);
    const habits = new HabitTracker({
      rounds: 2,
      hidingSpotVisits: { 'hide-a': 4 },
      routeHeat: {},
    });
    const target = pickSearchTarget(grid, memory, {
      habits,
      hidingSpots: [{ id: 'hide-a', tile: { x: 5, y: 5 } }],
      rng: mulberry32(3),
    });
    expect(target).toEqual({ x: 5, y: 5 });
  });
});

describe('learned habits', () => {
  it('counts hiding spots and routes across rounds', () => {
    const habits = new HabitTracker();
    habits.recordHiding('hide-a');
    habits.recordHiding('hide-a');
    habits.recordHiding('hide-b');
    habits.recordRoute({ x: 1, y: 1 });
    habits.recordRoute({ x: 2, y: 2 });
    habits.endRound();

    expect(habits.hideCount('hide-a')).toBe(2);
    expect(habits.hideCount('hide-b')).toBe(1);
    expect(habits.routeCount({ x: 1, y: 1 })).toBe(2);
    expect(habits.rounds).toBe(1);
    expect(
      habits.favouriteHidingSpot([
        { id: 'hide-a', tile: { x: 1, y: 1 } },
        { id: 'hide-b', tile: { x: 2, y: 2 } },
      ])?.id,
    ).toBe('hide-a');
  });

  it('round-trips through serialisation', () => {
    const original = new HabitTracker();
    original.recordHiding('hide-a');
    original.recordRoute({ x: 4, y: 4 });
    original.endRound();

    const restored = new HabitTracker(original.serialise());
    expect(restored.rounds).toBe(original.rounds);
    expect(restored.hideCount('hide-a')).toBe(1);
    expect(restored.routeCount({ x: 4, y: 4 })).toBe(1);
  });

  it('resets all learned data', () => {
    const habits = new HabitTracker({
      rounds: 3,
      hidingSpotVisits: { 'hide-a': 2 },
      routeHeat: { '1,1': 5 },
    });
    habits.reset();
    expect(habits.rounds).toBe(0);
    expect(habits.hideCount('hide-a')).toBe(0);
    expect(habits.routeCount({ x: 4, y: 4 })).toBe(0);
  });
});
