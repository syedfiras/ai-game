import type { AiTuning } from '../config';
import { findPath } from './astar';
import { tileCenter, worldToTile, type Grid } from './grid';
import { HabitTracker } from './habits';
import { normalizeAngle } from './los';
import { MonsterMemory, pickSearchTarget, type PeakProbability } from './memory';
import { pickWeighted } from './rng';
import { hearNoises, senseVision } from './senses';
import { decideState } from './stateMachine';
import {
  tileEquals,
  type AudibleNoise,
  type HidingSpot,
  type MonsterState,
  type NoiseEvent,
  type PlayerSnapshot,
  type TileCoord,
  type Vec2,
} from './types';

export interface AgentWorldFrame {
  now: number;
  player: PlayerSnapshot;
  noises: readonly NoiseEvent[];
  remainingKeyTiles: readonly TileCoord[];
}

export interface MonsterAgentOptions {
  grid: Grid;
  spawn: Vec2;
  tuning: AiTuning;
  habits: HabitTracker;
  waypoints: readonly TileCoord[];
  hidingSpots: readonly HidingSpot[];
  rng?: () => number;
}

export interface MonsterDebugInfo {
  state: MonsterState;
  reason: string;
  target: TileCoord | null;
  path: TileCoord[];
  searchAttempts: number;
  stateElapsed: number;
  lastSeen: { tile: TileCoord; at: number } | null;
  peak: PeakProbability;
  lastHeardTile: TileCoord | null;
  lastHeardAt: number;
}

type AmbushTargetKind = 'key' | 'hiding' | null;

/**
 * The complete monster brain. It owns position, senses, memory, FSM and path
 * following, but knows nothing about Phaser. The scene only feeds it a player
 * snapshot, noise events and key information, then reads back the position.
 */
export class MonsterAgent {
  readonly memory: MonsterMemory;
  readonly tuning: AiTuning;
  position: Vec2;
  facing = 0;
  state: MonsterState = 'PATROL';
  reason = 'Patrolling the dungeon.';
  target: TileCoord | null = null;
  path: TileCoord[] = [];
  searchAttempts = 0;
  stateElapsed = 0;

  private readonly grid: Grid;
  private readonly habits: HabitTracker;
  private readonly waypoints: readonly TileCoord[];
  private readonly hidingSpots: readonly HidingSpot[];
  private readonly rng: () => number;
  private readonly heardNoiseIds = new Set<number>();

  private lastHeardTile: TileCoord | null = null;
  private lastHeardAt = -Infinity;
  private scanning = false;
  private scanRemaining = 0;
  private arrived = false;
  private investigationComplete = false;
  private searchExhausted = false;
  private pathRefresh = 0;
  private ambushTargetKind: AmbushTargetKind = null;

  constructor(options: MonsterAgentOptions) {
    this.grid = options.grid;
    this.tuning = options.tuning;
    this.habits = options.habits;
    this.waypoints = options.waypoints;
    this.hidingSpots = options.hidingSpots;
    this.rng = options.rng ?? Math.random;
    this.position = { ...options.spawn };
    this.memory = new MonsterMemory(options.grid);
    this.choosePatrolTarget('Starting a patrol.');
  }

  update(dtInput: number, world: AgentWorldFrame): void {
    const dt = Math.min(Math.max(dtInput, 0), 0.1);
    const now = world.now;
    this.stateElapsed += dt;
    this.pathRefresh = Math.max(0, this.pathRefresh - dt);

    const vision = senseVision(this.grid, this.position, this.facing, this.tuning, world.player);
    if (vision.visible && vision.seenPosition) {
      this.memory.observeSight(vision.seenPosition, now);
    }

    const audible = hearNoises(world.noises, this.position, this.tuning.hearingThreshold);
    let newHeard: AudibleNoise | null = null;
    for (const item of audible) {
      if (this.heardNoiseIds.has(item.event.id)) continue;
      this.heardNoiseIds.add(item.event.id);
      this.memory.addNoise({ x: item.event.x, y: item.event.y }, item.event.strength);
      if (!newHeard || item.event.time >= newHeard.event.time) newHeard = item;
    }
    if (newHeard) {
      this.lastHeardTile = worldToTile(newHeard.event.x, newHeard.event.y);
      this.lastHeardAt = now;
    }

    this.memory.tick(dt, now);
    const peak = this.memory.peak();
    const secondsSinceSeen = this.memory.lastSeen ? now - this.memory.lastSeen.at : null;

    const decision = decideState({
      state: this.state,
      canSeePlayer: vision.visible,
      secondsSinceSeen,
      heardNewNoise: newHeard !== null,
      patrolSeconds: this.stateElapsed,
      investigationComplete: this.investigationComplete,
      searchAttempts: this.searchAttempts,
      searchExhausted: this.searchExhausted || this.stateElapsed > this.tuning.searchSeconds,
      ambushExpired: this.stateElapsed > this.tuning.ambushSeconds,
      probabilityPeak: peak.value,
      keysRemaining: world.remainingKeyTiles.length,
      tuning: this.tuning,
    });

    if (decision.changed) {
      this.enterState(decision.state, decision.reason, world);
    } else if (newHeard && this.state === 'INVESTIGATE') {
      this.retargetInvestigation();
    }

    this.updateAction(dt, world, vision.visible);
  }

  private enterState(next: MonsterState, reason: string, world: AgentWorldFrame): void {
    this.state = next;
    this.stateElapsed = 0;
    this.scanning = false;
    this.scanRemaining = 0;
    this.arrived = false;
    this.path = [];
    this.pathRefresh = 0;
    this.reason = reason;
    this.ambushTargetKind = null;

    switch (next) {
      case 'PATROL':
        this.investigationComplete = false;
        this.searchExhausted = false;
        this.choosePatrolTarget(reason);
        break;
      case 'INVESTIGATE':
        this.investigationComplete = false;
        if (this.lastHeardTile) {
          this.setTarget(this.lastHeardTile, reason);
        } else if (this.memory.lastSeen) {
          this.setTarget(this.memory.lastSeen.tile, reason);
        } else {
          this.choosePatrolTarget(reason);
        }
        break;
      case 'CHASE': {
        const tile = this.memory.lastSeen?.tile ?? null;
        if (tile) this.setTarget(tile, reason);
        else this.target = null;
        break;
      }
      case 'SEARCH':
        this.searchAttempts = 0;
        this.searchExhausted = false;
        this.chooseSearchTarget(reason);
        break;
      case 'AMBUSH':
        this.chooseAmbushTarget(world, reason);
        break;
    }
  }

  private retargetInvestigation(): void {
    if (!this.lastHeardTile) return;
    if (!tileEquals(this.target, this.lastHeardTile)) {
      this.investigationComplete = false;
      this.setTarget(this.lastHeardTile, 'Heard a newer sound — changing course.');
    }
  }

  private setTarget(tile: TileCoord, reason: string): void {
    this.target = { x: tile.x, y: tile.y };
    this.path = [];
    this.arrived = false;
    this.scanning = false;
    this.scanRemaining = 0;
    this.reason = reason;
  }

  private choosePatrolTarget(reason = 'Following a patrol route.'): void {
    if (this.waypoints.length === 0) {
      this.target = null;
      this.reason = 'No patrol route available.';
      return;
    }
    let candidates = this.waypoints.filter((waypoint) => !tileEquals(waypoint, this.target));
    if (candidates.length === 0) candidates = [...this.waypoints];
    const weights = candidates.map((waypoint) => 1 + this.habits.routeBonus(waypoint) * 2);
    const picked = pickWeighted(candidates, weights, this.rng) ?? candidates[0] ?? null;
    if (picked) this.setTarget(picked, reason);
  }

  private chooseSearchTarget(reason = 'Searching a likely spot.'): void {
    const currentTile = worldToTile(this.position.x, this.position.y);
    const tile = pickSearchTarget(this.grid, this.memory, {
      habits: this.habits,
      hidingSpots: this.hidingSpots,
      rng: this.rng,
      exclude: currentTile,
    });
    if (tile) {
      this.setTarget(tile, reason);
    } else {
      this.target = null;
      this.path = [];
      this.searchExhausted = true;
      this.reason = 'No likely spots left to search.';
    }
  }

  private chooseAmbushTarget(world: AgentWorldFrame, reason: string): void {
    if (world.remainingKeyTiles.length > 0) {
      const favourite = this.habits.favouriteHidingSpot(this.hidingSpots);
      const favouriteCount = favourite ? this.habits.hideCount(favourite.id) : 0;
      if (favourite && favouriteCount >= 2 && this.rng() < 0.35) {
        this.ambushTargetKind = 'hiding';
        this.setTarget(favourite.tile, `${reason} Waiting at a favourite hiding spot.`);
        return;
      }
      const keys = world.remainingKeyTiles;
      const weights = keys.map((key) => 1 + this.habits.routeBonus(key) * 2);
      const picked = pickWeighted([...keys], weights, this.rng) ?? keys[0] ?? null;
      if (picked) {
        this.ambushTargetKind = 'key';
        this.setTarget(picked, `${reason} Camping a remaining key.`);
        return;
      }
    }

    const favourite = this.habits.favouriteHidingSpot(this.hidingSpots) ?? this.hidingSpots[0] ?? null;
    if (favourite) {
      this.ambushTargetKind = 'hiding';
      this.setTarget(favourite.tile, `${reason} Waiting at a hiding spot.`);
      return;
    }

    this.target = null;
    this.ambushTargetKind = null;
    this.startScan(Infinity, `${reason} Watching from here.`);
  }

  private updateAction(dt: number, world: AgentWorldFrame, visible: boolean): void {
    if (this.state === 'CHASE') this.refreshChaseTarget(visible);
    if (this.state === 'AMBUSH') this.validateAmbushTarget(world);

    if (this.scanning) {
      this.facing = normalizeAngle(this.facing + this.tuning.scanRotationSpeed * dt);
      this.scanRemaining -= dt;
      if (this.scanRemaining <= 0) {
        this.scanning = false;
        this.onScanComplete(world);
      }
      return;
    }

    if (this.state === 'CHASE' && this.arrived) {
      this.facing = normalizeAngle(this.facing + this.tuning.scanRotationSpeed * dt);
      if (!visible) return;
    }

    if (!this.target) {
      this.onNoTarget();
      return;
    }

    const reached = this.followTarget(dt);
    if (reached && this.state === 'CHASE') {
      this.arrived = true;
    } else if (reached && !this.arrived) {
      this.arrived = true;
      this.beginArrivalScan();
    }
  }

  private refreshChaseTarget(visible: boolean): void {
    if (!visible) return;
    const tile = this.memory.lastSeen?.tile;
    if (!tile) return;
    if (!this.target || (!tileEquals(this.target, tile) && this.pathRefresh <= 0)) {
      this.setTarget(tile, 'Chasing the player!');
      this.pathRefresh = 0.3;
    }
  }

  private validateAmbushTarget(world: AgentWorldFrame): void {
    if (this.ambushTargetKind !== 'key' || !this.target) return;
    const stillAvailable = world.remainingKeyTiles.some((key) => tileEquals(key, this.target));
    if (!stillAvailable) {
      this.chooseAmbushTarget(world, 'That key is gone — repositioning the ambush.');
    }
  }

  private beginArrivalScan(): void {
    switch (this.state) {
      case 'PATROL':
        this.startScan(0.8, 'Pausing to look around the patrol point.');
        break;
      case 'INVESTIGATE':
        this.startScan(
          this.tuning.investigateScanSeconds,
          'Checking the source of the noise and looking around.',
        );
        break;
      case 'SEARCH':
        this.startScan(1.2, 'Scanning this area carefully.');
        break;
      case 'AMBUSH':
        this.startScan(Infinity, 'Watching and waiting from the ambush point.');
        break;
      default:
        break;
    }
  }

  private startScan(seconds: number, reason: string): void {
    this.scanning = true;
    this.scanRemaining = seconds;
    this.arrived = true;
    this.reason = reason;
  }

  private onScanComplete(world: AgentWorldFrame): void {
    const target = this.target;
    switch (this.state) {
      case 'PATROL':
        this.choosePatrolTarget('Continuing the patrol.');
        break;
      case 'INVESTIGATE':
        if (target) this.memory.markSearched(target, world.now, 2.2);
        this.investigationComplete = true;
        this.target = null;
        this.reason = 'Nothing here. Deciding where to look next.';
        break;
      case 'SEARCH':
        if (target) this.memory.markSearched(target, world.now, 2.1);
        this.searchAttempts += 1;
        if (this.searchAttempts >= this.tuning.maxSearchTargets) {
          this.searchExhausted = true;
          this.target = null;
          this.reason = 'Searched as many likely spots as possible.';
        } else {
          this.chooseSearchTarget(
            `Searched a spot. Picking likely target ${this.searchAttempts + 1} of ${
              this.tuning.maxSearchTargets
            }.`,
          );
        }
        break;
      case 'AMBUSH':
        this.startScan(Infinity, 'Still watching.');
        break;
      default:
        break;
    }
  }

  private onNoTarget(): void {
    switch (this.state) {
      case 'PATROL':
        this.choosePatrolTarget('Choosing the next patrol point.');
        break;
      case 'INVESTIGATE':
        if (!this.investigationComplete) {
          this.investigationComplete = true;
          this.reason = 'The trail went cold.';
        }
        break;
      case 'SEARCH':
        if (!this.searchExhausted) {
          this.searchAttempts += 1;
          if (this.searchAttempts >= this.tuning.maxSearchTargets) {
            this.searchExhausted = true;
            this.reason = 'Search limit reached.';
          } else {
            this.chooseSearchTarget('Choosing another likely spot.');
          }
        }
        break;
      case 'AMBUSH':
        this.startScan(Infinity, 'Watching and waiting.');
        break;
      case 'CHASE':
        this.reason = 'Waiting at the last known position.';
        break;
    }
  }

  private followTarget(dt: number): boolean {
    if (this.path.length === 0) {
      if (!this.target) return false;
      const start = worldToTile(this.position.x, this.position.y);
      const path = findPath(this.grid, start, this.target);
      if (!path) {
        this.handleNoPath();
        return false;
      }
      this.path = path;
    }

    let safety = 0;
    while (this.path.length > 0 && safety < 128) {
      safety += 1;
      const next = this.path[0]!;
      const center = tileCenter(next);
      const dx = center.x - this.position.x;
      const dy = center.y - this.position.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 2) {
        this.path.shift();
        continue;
      }
      const step = Math.min(this.tuning.speed * dt, distance);
      this.position.x += (dx / distance) * step;
      this.position.y += (dy / distance) * step;
      this.facing = Math.atan2(dy, dx);
      return false;
    }
    return true;
  }

  private handleNoPath(): void {
    this.path = [];
    this.reason = 'Path blocked — rethinking the target.';
    switch (this.state) {
      case 'PATROL':
        this.choosePatrolTarget('Route blocked. Choosing another patrol point.');
        break;
      case 'INVESTIGATE':
        this.investigationComplete = true;
        this.target = null;
        break;
      case 'SEARCH':
        this.searchAttempts += 1;
        if (this.searchAttempts >= this.tuning.maxSearchTargets) {
          this.searchExhausted = true;
          this.target = null;
        } else {
          this.chooseSearchTarget('Route blocked. Trying another likely spot.');
        }
        break;
      case 'AMBUSH':
        this.target = null;
        this.ambushTargetKind = null;
        this.startScan(Infinity, 'The ambush spot is unreachable. Watching from here.');
        break;
      case 'CHASE':
        this.target = null;
        this.reason = 'Lost the route to the last known position.';
        break;
    }
  }

  /** Called only when the monster physically flushes a hiding spot. */
  forceDiscover(worldPosition: Vec2, now: number, reason: string): void {
    this.state = 'CHASE';
    this.stateElapsed = 0;
    this.scanning = false;
    this.scanRemaining = 0;
    this.arrived = false;
    this.path = [];
    this.pathRefresh = 0;
    this.investigationComplete = false;
    this.searchExhausted = false;
    this.memory.observeSight(worldPosition, now);
    this.target = this.memory.lastSeen?.tile ?? null;
    this.reason = reason;
  }

  resetLearnedMemory(): void {
    this.memory.clearLearned();
    this.heardNoiseIds.clear();
    this.lastHeardTile = null;
    this.lastHeardAt = -Infinity;
    this.reason = 'Learned memory wiped. Back to instinct.';
  }

  getDebugInfo(): MonsterDebugInfo {
    return {
      state: this.state,
      reason: this.reason,
      target: this.target ? { ...this.target } : null,
      path: this.path.map((tile) => ({ ...tile })),
      searchAttempts: this.searchAttempts,
      stateElapsed: this.stateElapsed,
      lastSeen: this.memory.lastSeen
        ? { tile: { ...this.memory.lastSeen.tile }, at: this.memory.lastSeen.at }
        : null,
      peak: this.memory.peak(),
      lastHeardTile: this.lastHeardTile ? { ...this.lastHeardTile } : null,
      lastHeardAt: this.lastHeardAt,
    };
  }
}
