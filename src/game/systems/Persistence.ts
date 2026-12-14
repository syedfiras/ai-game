import { HabitTracker, type HabitSnapshot } from '../../ai/habits';

const STORAGE_KEY = 'dungeon-hunter:monster-memory:v2';
const LEGACY_STORAGE_KEY = 'dungeon-hunter:monster-memory:v1';
const LEGACY_LEVEL_ID = 'dungeon-01';

interface StoredMemory {
  version: 2;
  levels: Record<string, HabitSnapshot>;
}

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function emptyMemory(): StoredMemory {
  return { version: 2, levels: {} };
}

function cleanLevels(input: unknown): Record<string, HabitSnapshot> {
  if (!input || typeof input !== 'object') return {};
  const result: Record<string, HabitSnapshot> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const snapshot = value as Partial<HabitSnapshot>;
    if (snapshot.version !== 1) continue;
    result[key] = snapshot as HabitSnapshot;
  }
  return result;
}

function readMemory(store: Storage): StoredMemory {
  const raw = store.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<StoredMemory>;
      if (parsed.version === 2) {
        return { version: 2, levels: cleanLevels(parsed.levels) };
      }
    } catch {
      // Fall through to legacy migration / empty memory.
    }
  }

  const legacy = store.getItem(LEGACY_STORAGE_KEY);
  if (legacy) {
    try {
      const parsed = JSON.parse(legacy) as Partial<HabitSnapshot>;
      if (parsed.version === 1) {
        const migrated: StoredMemory = {
          version: 2,
          levels: { [LEGACY_LEVEL_ID]: parsed as HabitSnapshot },
        };
        store.setItem(STORAGE_KEY, JSON.stringify(migrated));
        store.removeItem(LEGACY_STORAGE_KEY);
        return migrated;
      }
    } catch {
      // Ignore malformed legacy data.
    }
  }

  return emptyMemory();
}

function writeMemory(store: Storage, memory: StoredMemory): void {
  try {
    if (Object.keys(memory.levels).length === 0) {
      store.removeItem(STORAGE_KEY);
      return;
    }
    store.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Storage can be unavailable (private browsing / quota). Learning simply
    // falls back to the current round.
  }
}

export function loadHabits(levelId: string): HabitTracker {
  const store = storage();
  if (!store) return new HabitTracker();
  try {
    const memory = readMemory(store);
    return new HabitTracker(memory.levels[levelId] ?? null);
  } catch {
    return new HabitTracker();
  }
}

export function saveHabits(levelId: string, tracker: HabitTracker): void {
  const store = storage();
  if (!store) return;
  try {
    const memory = readMemory(store);
    memory.levels[levelId] = tracker.serialise();
    writeMemory(store, memory);
  } catch {
    // Ignore storage failures.
  }
}

export function loadLevelRounds(levelId: string): number {
  return loadHabits(levelId).rounds;
}

export function loadTotalRounds(): number {
  const store = storage();
  if (!store) return 0;
  try {
    const memory = readMemory(store);
    return Object.values(memory.levels).reduce(
      (sum, snapshot) => sum + Math.max(0, Math.floor(snapshot.rounds ?? 0)),
      0,
    );
  } catch {
    return 0;
  }
}

export function resetStoredHabits(levelId?: string): void {
  const store = storage();
  if (!store) return;
  try {
    if (!levelId) {
      store.removeItem(STORAGE_KEY);
      store.removeItem(LEGACY_STORAGE_KEY);
      return;
    }
    const memory = readMemory(store);
    delete memory.levels[levelId];
    writeMemory(store, memory);
  } catch {
    // Ignore storage failures.
  }
}

export { STORAGE_KEY };
