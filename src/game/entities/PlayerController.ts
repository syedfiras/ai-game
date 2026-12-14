import { PLAYER } from '../../config';
import { tileCenter, type Grid } from '../../ai/grid';
import type { HidingSpot, Vec2 } from '../../ai/types';
import { moveWithCollision } from '../systems/movement';

export interface MoveResult {
  moved: boolean;
  running: boolean;
}

export interface StoneThrow {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
}

export class PlayerController {
  position: Vec2;
  facing = -Math.PI / 2;
  hidden = false;
  hidingSpotId: string | null = null;
  stoneCooldown = 0;
  noiseTimer = 0;

  constructor(startWorld: Vec2) {
    this.position = { ...startWorld };
  }

  tick(dt: number): void {
    this.stoneCooldown = Math.max(0, this.stoneCooldown - dt);
    this.noiseTimer = Math.max(0, this.noiseTimer - dt);
  }

  move(dt: number, inputX: number, inputY: number, wantsRun: boolean, grid: Grid): MoveResult {
    if (this.hidden) return { moved: false, running: false };

    const length = Math.hypot(inputX, inputY);
    if (length <= 0) return { moved: false, running: false };

    const dirX = inputX / length;
    const dirY = inputY / length;
    const running = wantsRun;
    const speed = running ? PLAYER.runSpeed : PLAYER.walkSpeed;
    const beforeX = this.position.x;
    const beforeY = this.position.y;
    const next = moveWithCollision(
      grid,
      this.position,
      PLAYER.radius,
      dirX * speed * dt,
      dirY * speed * dt,
    );
    this.position = next;
    const moved = Math.hypot(next.x - beforeX, next.y - beforeY) > 0.01;
    if (moved) this.facing = Math.atan2(dirY, dirX);
    return { moved, running: running && moved };
  }

  hide(spot: HidingSpot): boolean {
    if (this.hidden) return false;
    this.position = tileCenter(spot.tile);
    this.hidden = true;
    this.hidingSpotId = spot.id;
    return true;
  }

  leaveHiding(): void {
    this.hidden = false;
    this.hidingSpotId = null;
  }

  canThrowStone(): boolean {
    return this.stoneCooldown <= 0;
  }

  throwStone(): StoneThrow | null {
    if (!this.canThrowStone()) return null;
    this.stoneCooldown = PLAYER.stoneCooldown;
    return {
      x: this.position.x,
      y: this.position.y,
      dirX: Math.cos(this.facing),
      dirY: Math.sin(this.facing),
    };
  }
}
