import { DUNGEON_01 } from './dungeon01';
import { DUNGEON_02 } from './dungeon02';
import { DUNGEON_03 } from './dungeon03';
import { DUNGEON_04 } from './dungeon04';
import type { DungeonDefinition } from './types';

export const DUNGEONS: readonly DungeonDefinition[] = [
  DUNGEON_01,
  DUNGEON_02,
  DUNGEON_03,
  DUNGEON_04,
];

export function getDungeonAt(index: number): DungeonDefinition {
  const clamped = Math.max(0, Math.min(DUNGEONS.length - 1, Math.floor(index)));
  return DUNGEONS[clamped] ?? DUNGEON_01;
}

export function getDungeonById(id: string): DungeonDefinition | null {
  return DUNGEONS.find((dungeon) => dungeon.id === id) ?? null;
}

export { DUNGEON_01, DUNGEON_02, DUNGEON_03, DUNGEON_04 };
export type { DungeonDefinition, HidingSpotDef, RectDef } from './types';
