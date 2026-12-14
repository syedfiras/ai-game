import { describe, expect, it } from 'vitest';
import { DIFFICULTY_TUNING, TILE_SIZE, type AiTuning } from '../src/config';
import { Grid } from '../src/ai/grid';
import { HabitTracker } from '../src/ai/habits';
import { MonsterAgent } from '../src/ai/MonsterAgent';
import { mulberry32 } from '../src/ai/rng';
import type { HidingSpot, NoiseEvent, PlayerSnapshot, TileCoord } from '../src/ai/types';

function world(tileX: number, tileY: number): { x: number; y: number } {
  return { x: (tileX + 0.5) * TILE_SIZE, y: (tileY + 0.5) * TILE_SIZE };
}

const openGrid = Grid.fromRows([
  '........',
  '........',
  '........',
  '........',
  '........',
  '........',
]);

const waypoints: TileCoord[] = [
  { x: 1, y: 1 },
  { x: 6, y: 1 },
  { x: 6, y: 4 },
  { x: 1, y: 4 },
];

const hidingSpots: HidingSpot[] = [{ id: 'h1', tile: { x: 3, y: 3 } }];

function makeTuning(overrides: Partial<AiTuning> = {}): AiTuning {
  return {
    ...DIFFICULTY_TUNING.normal,
    speed: 600,
    patrolToAmbushSeconds: 999,
    ambushSeconds: 999,
    ...overrides,
  };
}

function makeAgent(tuning = makeTuning()): MonsterAgent {
  return new MonsterAgent({
    grid: openGrid,
    spawn: world(1, 1),
    tuning,
    habits: new HabitTracker(),
    waypoints,
    hidingSpots,
    rng: mulberry32(42),
  });
}

interface StepOptions {
  player?: PlayerSnapshot;
  playerTile?: TileCoord;
  hidden?: boolean;
  noises?: NoiseEvent[];
  keys?: TileCoord[];
}

function step(agent: MonsterAgent, now: number, options: StepOptions = {}): number {
  const tile = options.playerTile ?? { x: 1, y: 1 };
  agent.update(0.1, {
    now,
    player: options.player ?? { ...world(tile.x, tile.y), hidden: options.hidden ?? false },
    noises: options.noises ?? [],
    remainingKeyTiles: options.keys ?? [{ x: 6, y: 4 }],
  });
  return now + 0.1;
}

describe('MonsterAgent perception to action', () => {
  it('chases a visible player and remembers exactly where it saw them', () => {
    const agent = makeAgent();
    let now = 0;
    now = step(agent, now, { playerTile: { x: 5, y: 1 } });

    expect(agent.state).toBe('CHASE');
    expect(agent.memory.lastSeen?.tile).toEqual({ x: 5, y: 1 });
    expect(agent.target).toEqual({ x: 5, y: 1 });
  });

  it('never sees a hidden player standing directly in front of it', () => {
    const agent = makeAgent();
    const now = step(agent, 0, { playerTile: { x: 4, y: 1 }, hidden: true });

    expect(agent.state).toBe('PATROL');
    expect(agent.memory.lastSeen).toBeNull();
    expect(now).toBeCloseTo(0.1);
  });

  it('does not see a player outside its vision cone', () => {
    const agent = makeAgent();
    step(agent, 0, { playerTile: { x: 1, y: 5 } });
    expect(agent.state).toBe('PATROL');
    expect(agent.memory.lastSeen).toBeNull();
  });

  it('drops into SEARCH after losing sight for the tuning window', () => {
    const agent = makeAgent(makeTuning({ loseSightSeconds: 0.8 }));
    let now = 0;
    now = step(agent, now, { playerTile: { x: 5, y: 1 } });
    expect(agent.state).toBe('CHASE');

    for (let index = 0; index < 12; index += 1) {
      now = step(agent, now, { playerTile: { x: 5, y: 1 }, hidden: true });
    }

    expect(agent.state).toBe('SEARCH');
    expect(agent.memory.lastSeen?.tile).toEqual({ x: 5, y: 1 });
  });

  it('investigates a fresh noise and clears the area afterwards', () => {
    const agent = makeAgent();
    const noise: NoiseEvent = {
      id: 7,
      ...world(5, 4),
      radius: 12,
      strength: 1,
      time: 0,
      source: 'stone',
    };
    let now = 0;
    now = step(agent, now, { hidden: true, noises: [noise] });

    expect(agent.state).toBe('INVESTIGATE');
    expect(agent.getDebugInfo().lastHeardTile).toEqual({ x: 5, y: 4 });
    expect(agent.target).toEqual({ x: 5, y: 4 });
    expect(agent.memory.peak().value).toBeGreaterThan(0);

    for (let index = 0; index < 80; index += 1) {
      now = step(agent, now, { hidden: true, noises: [noise] });
    }

    expect(agent.state).not.toBe('INVESTIGATE');
    expect(agent.memory.probabilityAt(5, 4)).toBeLessThan(0.2);
  });

  it('turns a long, quiet patrol into an ambush and then resumes patrol', () => {
    const tuning = makeTuning({ patrolToAmbushSeconds: 2, ambushSeconds: 2 });
    const agent = makeAgent(tuning);
    let now = 0;

    for (let index = 0; index < 25; index += 1) {
      now = step(agent, now, { hidden: true });
    }
    expect(agent.state).toBe('AMBUSH');

    for (let index = 0; index < 25; index += 1) {
      now = step(agent, now, { hidden: true });
    }
    expect(agent.state).toBe('PATROL');
  });

  it('forceDiscover is the only way a hiding spot flushes the player', () => {
    const agent = makeAgent();
    agent.forceDiscover(world(3, 3), 4, 'Flushed!');
    expect(agent.state).toBe('CHASE');
    expect(agent.memory.lastSeen?.tile).toEqual({ x: 3, y: 3 });
    expect(agent.reason).toBe('Flushed!');
  });

  it('resetLearnedMemory wipes sight and noise evidence', () => {
    const agent = makeAgent();
    step(agent, 0, { playerTile: { x: 5, y: 1 } });
    agent.resetLearnedMemory();
    expect(agent.memory.probabilityAt(5, 1)).toBe(0);
    expect(agent.memory.lastSeen).toBeNull();
  });
});
