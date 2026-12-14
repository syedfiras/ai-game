import { KEY_COUNT, TILE_SIZE } from '../../config';
import { computeDistanceField, distanceAt, Grid, TILE_FLOOR, TILE_WALL, tileCenter } from '../../ai/grid';
import { mulberry32, shuffle } from '../../ai/rng';
import type { HidingSpot, TileCoord, Vec2 } from '../../ai/types';
import type { DungeonDefinition } from './types';

export interface DungeonMap {
  definition: DungeonDefinition;
  grid: Grid;
  pixelWidth: number;
  pixelHeight: number;
  playerStart: TileCoord;
  playerStartWorld: Vec2;
  monsterSpawn: TileCoord;
  monsterSpawnWorld: Vec2;
  hidingSpots: HidingSpot[];
  keyTiles: TileCoord[];
  waypoints: TileCoord[];
  exitTiles: TileCoord[];
  exitCenter: Vec2;
}

const KEY_MIN_PLAYER_DISTANCE = 8;
const KEY_MIN_MONSTER_DISTANCE = 7;
const KEY_MIN_EXIT_DISTANCE = 6;
const KEY_MIN_KEY_SPACING = 8;

function carveRect(
  cells: Uint8Array,
  width: number,
  height: number,
  rect: { x: number; y: number; w: number; h: number },
): void {
  for (let y = rect.y; y < rect.y + rect.h; y += 1) {
    for (let x = rect.x; x < rect.x + rect.w; x += 1) {
      if (x <= 0 || y <= 0 || x >= width - 1 || y >= height - 1) continue;
      cells[y * width + x] = TILE_FLOOR;
    }
  }
}

function tileDistance(a: TileCoord, b: TileCoord): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function tileKey(tile: TileCoord): string {
  return `${tile.x},${tile.y}`;
}

function assertWalkable(grid: Grid, tile: TileCoord, label: string): void {
  if (!grid.isWalkable(tile.x, tile.y)) {
    throw new Error(`Map error: ${label} at (${tile.x}, ${tile.y}) is not walkable.`);
  }
}

function forbiddenTiles(
  definition: DungeonDefinition,
  exitTiles: readonly TileCoord[],
): Set<string> {
  const forbidden = new Set<string>();
  forbidden.add(tileKey(definition.playerStart));
  forbidden.add(tileKey(definition.monsterSpawn));
  for (const spot of definition.hidingSpots) forbidden.add(tileKey({ x: spot.x, y: spot.y }));
  for (const exit of exitTiles) forbidden.add(tileKey(exit));
  return forbidden;
}

function roomKeyCandidates(
  definition: DungeonDefinition,
  grid: Grid,
  distances: Int32Array,
  spawn: TileCoord,
  exitTiles: readonly TileCoord[],
  rng: () => number,
): TileCoord[][] {
  const forbidden = forbiddenTiles(definition, exitTiles);
  const pools: TileCoord[][] = [];

  for (const room of definition.rooms) {
    const candidates: TileCoord[] = [];
    for (let y = room.y + 1; y <= room.y + room.h - 2; y += 1) {
      for (let x = room.x + 1; x <= room.x + room.w - 2; x += 1) {
        const tile = { x, y };
        if (!grid.isWalkable(x, y)) continue;
        if (forbidden.has(tileKey(tile))) continue;
        if (distanceAt(distances, grid, tile) < KEY_MIN_PLAYER_DISTANCE) continue;
        if (tileDistance(tile, spawn) < KEY_MIN_MONSTER_DISTANCE) continue;
        if (exitTiles.some((exit) => tileDistance(tile, exit) < KEY_MIN_EXIT_DISTANCE)) continue;
        candidates.push(tile);
      }
    }
    if (candidates.length > 0) pools.push(shuffle(candidates, rng));
  }

  return shuffle(pools, rng);
}

function selectKeyTiles(
  definition: DungeonDefinition,
  grid: Grid,
  distances: Int32Array,
  spawn: TileCoord,
  exitTiles: readonly TileCoord[],
  rng: () => number,
): TileCoord[] {
  const pools = roomKeyCandidates(definition, grid, distances, spawn, exitTiles, rng);
  const selected: TileCoord[] = [];

  for (const pool of pools) {
    const tile = pool.find((candidate) =>
      selected.every((chosen) => tileDistance(chosen, candidate) >= KEY_MIN_KEY_SPACING),
    );
    if (!tile) continue;
    selected.push(tile);
    if (selected.length === KEY_COUNT) break;
  }

  if (selected.length < KEY_COUNT) {
    const fallback = shuffle(
      pools.flat().filter((tile) => !selected.some((chosen) => tileKey(chosen) === tileKey(tile))),
      rng,
    );
    for (const tile of fallback) {
      if (selected.some((chosen) => tileDistance(chosen, tile) < KEY_MIN_KEY_SPACING)) continue;
      selected.push(tile);
      if (selected.length === KEY_COUNT) break;
    }
  }

  if (selected.length < KEY_COUNT) {
    throw new Error(`Map error: ${definition.name} cannot place ${KEY_COUNT} distinct keys.`);
  }

  return selected;
}

export function buildDungeon(definition: DungeonDefinition, seed = Date.now()): DungeonMap {
  const { width, height } = definition;
  const cells = new Uint8Array(width * height).fill(TILE_WALL);

  for (const room of definition.rooms) {
    carveRect(cells, width, height, {
      x: room.x + 1,
      y: room.y + 1,
      w: room.w - 2,
      h: room.h - 2,
    });
  }
  for (const corridor of definition.corridors) {
    carveRect(cells, width, height, corridor);
  }
  for (const exit of definition.exitTiles) {
    if (exit.x > 0 && exit.y > 0 && exit.x < width - 1 && exit.y < height - 1) {
      cells[exit.y * width + exit.x] = TILE_FLOOR;
    }
  }

  const grid = new Grid(width, height, cells);
  const distances = computeDistanceField(grid, definition.playerStart);

  assertWalkable(grid, definition.playerStart, 'player start');
  assertWalkable(grid, definition.monsterSpawn, 'monster spawn');
  for (const spot of definition.hidingSpots) {
    assertWalkable(grid, spot, `hiding spot ${spot.id}`);
    if (distanceAt(distances, grid, spot) < 0) {
      throw new Error(`Map error: hiding spot ${spot.id} is unreachable.`);
    }
  }
  for (const waypoint of definition.waypoints) {
    assertWalkable(grid, waypoint, 'patrol waypoint');
    if (distanceAt(distances, grid, waypoint) < 0) {
      throw new Error(`Map error: waypoint at (${waypoint.x}, ${waypoint.y}) is unreachable.`);
    }
  }
  for (const exit of definition.exitTiles) {
    assertWalkable(grid, exit, 'exit');
    if (distanceAt(distances, grid, exit) < 0) {
      throw new Error('Map error: exit is unreachable.');
    }
  }

  const rng = mulberry32(seed);
  let monsterSpawn = definition.monsterSpawn;
  const spawnPathDistance = distanceAt(distances, grid, monsterSpawn);
  if (spawnPathDistance < 20) {
    let best: TileCoord = monsterSpawn;
    let bestDistance = spawnPathDistance;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (!grid.isWalkable(x, y)) continue;
        const distance = distanceAt(distances, grid, { x, y });
        if (distance > bestDistance) {
          bestDistance = distance;
          best = { x, y };
        }
      }
    }
    monsterSpawn = best;
  }

  const exitTiles = definition.exitTiles.map((tile) => ({ ...tile }));
  const keyTiles = selectKeyTiles(definition, grid, distances, monsterSpawn, exitTiles, rng);

  const exitCenter = (() => {
    const first = exitTiles[0]!;
    const last = exitTiles[exitTiles.length - 1]!;
    const a = tileCenter(first);
    const b = tileCenter(last);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  })();

  return {
    definition,
    grid,
    pixelWidth: width * TILE_SIZE,
    pixelHeight: height * TILE_SIZE,
    playerStart: { ...definition.playerStart },
    playerStartWorld: tileCenter(definition.playerStart),
    monsterSpawn,
    monsterSpawnWorld: tileCenter(monsterSpawn),
    hidingSpots: definition.hidingSpots.map((spot) => ({
      id: spot.id,
      tile: { x: spot.x, y: spot.y },
    })),
    keyTiles,
    waypoints: definition.waypoints.map((waypoint) => ({ ...waypoint })),
    exitTiles,
    exitCenter,
  };
}
