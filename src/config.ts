export const TILE_SIZE = 32;
export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 640;

export const MAP_COLS = 56;
export const MAP_ROWS = 38;
export const MAP_WIDTH = MAP_COLS * TILE_SIZE;
export const MAP_HEIGHT = MAP_ROWS * TILE_SIZE;

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface AiTuning {
  visionRangeTiles: number;
  visionHalfAngleDeg: number;
  hearingThreshold: number;
  speed: number;
  loseSightSeconds: number;
  investigateScanSeconds: number;
  searchSeconds: number;
  maxSearchTargets: number;
  searchProbThreshold: number;
  ambushSeconds: number;
  patrolToAmbushSeconds: number;
  ambushReturnProbThreshold: number;
  scanRotationSpeed: number;
}

export const DIFFICULTY_TUNING: Record<Difficulty, AiTuning> = {
  easy: {
    visionRangeTiles: 4.5,
    visionHalfAngleDeg: 32.5,
    hearingThreshold: 0.5,
    speed: 150,
    loseSightSeconds: 1.0,
    investigateScanSeconds: 1.8,
    searchSeconds: 12,
    maxSearchTargets: 3,
    searchProbThreshold: 0.2,
    ambushSeconds: 14,
    patrolToAmbushSeconds: 38,
    ambushReturnProbThreshold: 0.3,
    scanRotationSpeed: 1.0,
  },
  normal: {
    visionRangeTiles: 6,
    visionHalfAngleDeg: 40,
    hearingThreshold: 0.35,
    speed: 170,
    loseSightSeconds: 1.2,
    investigateScanSeconds: 2.2,
    searchSeconds: 18,
    maxSearchTargets: 4,
    searchProbThreshold: 0.15,
    ambushSeconds: 20,
    patrolToAmbushSeconds: 30,
    ambushReturnProbThreshold: 0.28,
    scanRotationSpeed: 1.2,
  },
  hard: {
    visionRangeTiles: 7.5,
    visionHalfAngleDeg: 50,
    hearingThreshold: 0.22,
    speed: 185,
    loseSightSeconds: 1.55,
    investigateScanSeconds: 2.6,
    searchSeconds: 24,
    maxSearchTargets: 5,
    searchProbThreshold: 0.12,
    ambushSeconds: 26,
    patrolToAmbushSeconds: 22,
    ambushReturnProbThreshold: 0.22,
    scanRotationSpeed: 1.5,
  },
};

export const DIFFICULTY_INFO: Record<Difficulty, { label: string; blurb: string }> = {
  easy: { label: 'Easy', blurb: 'Short sight, dull hearing, slow feet.' },
  normal: { label: 'Normal', blurb: 'A patient hunter with balanced senses.' },
  hard: { label: 'Hard', blurb: 'Long sight, sharp ears, relentless searching.' },
};

export const PLAYER = {
  walkSpeed: 112,
  runSpeed: 200,
  radius: 10,
  hideReach: 30,
  catchRadius: 17,
  flushRadius: 52,
  stoneCooldown: 1.2,
  stoneSpeed: 360,
  stoneMaxTiles: 10,
  keyPickupRadius: 22,
  exitReach: 44,
};

export const NOISE = {
  lifetimeSeconds: 2.8,
  run: { intervalSeconds: 0.45, radiusTiles: 10, strength: 1.0 },
  walk: { intervalSeconds: 0.9, radiusTiles: 2, strength: 0.25 },
  stone: { radiusTiles: 14, strength: 1.3 },
};

export const KEY_COUNT = 3;
export const ROUTE_SAMPLE_SECONDS = 0.5;
export const ROUTE_CELL_SIZE = 4;

export const DEPTH = {
  floor: 0,
  decor: 8,
  items: 10,
  stone: 19,
  monster: 20,
  player: 21,
  darkness: 100,
  debugWorld: 200,
  debugScreen: 201,
  hud: 500,
  minimap: 510,
  minimapMarkers: 511,
  toast: 900,
  overlay: 1000,
};
