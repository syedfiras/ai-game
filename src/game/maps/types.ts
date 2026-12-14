import type { TileCoord } from '../../ai/types';

export interface RectDef {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HidingSpotDef {
  id: string;
  x: number;
  y: number;
}

export interface DungeonDefinition {
  id: string;
  order: number;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  rooms: readonly RectDef[];
  corridors: readonly RectDef[];
  playerStart: TileCoord;
  monsterSpawn: TileCoord;
  exitTiles: readonly TileCoord[];
  hidingSpots: readonly HidingSpotDef[];
  waypoints: readonly TileCoord[];
}
