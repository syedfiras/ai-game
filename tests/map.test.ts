import { describe, expect, it } from 'vitest';
import { KEY_COUNT } from '../src/config';
import { computeDistanceField, distanceAt } from '../src/ai/grid';
import { buildDungeon, type DungeonMap } from '../src/game/maps/mapBuilder';
import { DUNGEONS } from '../src/game/maps';

function tileKey(tile: { x: number; y: number }): string {
  return `${tile.x},${tile.y}`;
}

function keySet(map: DungeonMap): string[] {
  return map.keyTiles.map(tileKey).sort();
}

function roomIndexFor(map: DungeonMap, tile: { x: number; y: number }): number {
  return map.definition.rooms.findIndex(
    (room) =>
      tile.x >= room.x + 1 &&
      tile.x <= room.x + room.w - 2 &&
      tile.y >= room.y + 1 &&
      tile.y <= room.y + room.h - 2,
  );
}

describe('dungeon catalogue', () => {
  it('contains four unique dungeons in campaign order', () => {
    expect(DUNGEONS).toHaveLength(4);
    expect(new Set(DUNGEONS.map((dungeon) => dungeon.id)).size).toBe(4);
    expect(DUNGEONS.map((dungeon) => dungeon.order)).toEqual([1, 2, 3, 4]);
  });
});

describe.each(DUNGEONS)('$name', (definition) => {
  const map = buildDungeon(definition, 123456);

  it('contains at least eight hiding spots', () => {
    expect(map.hidingSpots.length).toBeGreaterThanOrEqual(8);
  });

  it('spawns exactly three distinct keys on valid, reachable tiles', () => {
    expect(map.keyTiles).toHaveLength(KEY_COUNT);
    expect(new Set(map.keyTiles.map(tileKey)).size).toBe(KEY_COUNT);

    const distances = computeDistanceField(map.grid, map.playerStart);
    const hidingTiles = new Set(map.hidingSpots.map((spot) => tileKey(spot.tile)));
    const exitTiles = new Set(map.exitTiles.map(tileKey));

    for (const key of map.keyTiles) {
      expect(map.grid.isWalkable(key.x, key.y)).toBe(true);
      expect(distanceAt(distances, map.grid, key)).toBeGreaterThanOrEqual(8);
      expect(hidingTiles.has(tileKey(key))).toBe(false);
      expect(exitTiles.has(tileKey(key))).toBe(false);
      expect(tileKey(key)).not.toBe(tileKey(map.playerStart));
      expect(tileKey(key)).not.toBe(tileKey(map.monsterSpawn));
    }
  });

  it('places keys in three different rooms with breathing room between them', () => {
    const roomIndices = map.keyTiles.map((tile) => roomIndexFor(map, tile));
    expect(roomIndices.every((index) => index >= 0)).toBe(true);
    expect(new Set(roomIndices).size).toBe(KEY_COUNT);

    for (let a = 0; a < map.keyTiles.length; a += 1) {
      for (let b = a + 1; b < map.keyTiles.length; b += 1) {
        const first = map.keyTiles[a]!;
        const second = map.keyTiles[b]!;
        expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it('keeps the monster spawn far from the player start', () => {
    const distances = computeDistanceField(map.grid, map.playerStart);
    expect(distanceAt(distances, map.grid, map.monsterSpawn)).toBeGreaterThanOrEqual(20);
    expect(
      Math.hypot(
        map.monsterSpawn.x - map.playerStart.x,
        map.monsterSpawn.y - map.playerStart.y,
      ),
    ).toBeGreaterThan(10);
  });

  it('makes the player start, exit, hiding spots and waypoints reachable', () => {
    expect(map.grid.isWalkable(map.playerStart.x, map.playerStart.y)).toBe(true);
    const distances = computeDistanceField(map.grid, map.playerStart);
    for (const spot of map.hidingSpots) {
      expect(distanceAt(distances, map.grid, spot.tile)).toBeGreaterThanOrEqual(0);
    }
    for (const waypoint of map.waypoints) {
      expect(distanceAt(distances, map.grid, waypoint)).toBeGreaterThanOrEqual(0);
    }
    for (const exit of map.exitTiles) {
      expect(distanceAt(distances, map.grid, exit)).toBeGreaterThanOrEqual(0);
    }
  });

  it('has no walkable islands cut off from the player', () => {
    const distances = computeDistanceField(map.grid, map.playerStart);
    for (let y = 0; y < map.grid.height; y += 1) {
      for (let x = 0; x < map.grid.width; x += 1) {
        if (!map.grid.isWalkable(x, y)) continue;
        expect(distanceAt(distances, map.grid, { x, y })).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('produces fresh key layouts for different rounds but is seed-deterministic', () => {
    const repeat = buildDungeon(definition, 123456);
    const anotherRound = buildDungeon(definition, 999999);

    expect(keySet(repeat)).toEqual(keySet(map));
    expect(keySet(anotherRound)).not.toEqual(keySet(map));
  });
});
