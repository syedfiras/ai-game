import Phaser from 'phaser';
import { DEPTH, NOISE, TILE_SIZE } from '../../config';
import type { Grid } from '../../ai/grid';
import type { HabitTracker } from '../../ai/habits';
import { hasLineOfSight } from '../../ai/los';
import type { MonsterAgent } from '../../ai/MonsterAgent';
import type { HidingSpot, NoiseEvent, TileCoord } from '../../ai/types';

const FONT = 'ui-monospace, Consolas, monospace';

export interface DebugFrame {
  agent: MonsterAgent;
  grid: Grid;
  noises: readonly NoiseEvent[];
  now: number;
  habits: HabitTracker;
  hidingSpots: readonly HidingSpot[];
}

function formatTile(tile: TileCoord | null): string {
  return tile ? `(${tile.x}, ${tile.y})` : '—';
}

/**
 * Tab overlay: draws the AI's current state, A* path, vision cone, noise
 * circles, probability heat map, searched tiles and latest decision reason.
 */
export class DebugView {
  private readonly world: Phaser.GameObjects.Graphics;
  private readonly screen: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private visible = false;

  constructor(scene: Phaser.Scene) {
    this.world = scene.add.graphics().setDepth(DEPTH.debugWorld);
    this.screen = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.debugScreen);
    this.text = scene.add
      .text(20, 88, '', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#d7f7ff',
        lineSpacing: 4,
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.debugScreen)
      .setVisible(false);
    this.setVisible(false);
  }

  get isVisible(): boolean {
    return this.visible;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.setVisible(this.visible);
    if (!this.visible) {
      this.world.clear();
      this.screen.clear();
    }
  }

  private setVisible(value: boolean): void {
    this.world.setVisible(value);
    this.screen.setVisible(value);
    this.text.setVisible(value);
  }

  update(frame: DebugFrame): void {
    if (!this.visible) return;
    const { agent, grid, noises, now, habits, hidingSpots } = frame;
    const memory = agent.memory;
    const info = agent.getDebugInfo();

    this.world.clear();
    this.screen.clear();

    for (let y = 0; y < grid.height; y += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        const probability = memory.probabilityAt(x, y);
        if (probability > 0.015) {
          this.world.fillStyle(0xff453a, Math.min(0.5, probability * 0.55));
          this.world.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
        const searchedUntil = memory.searchedUntil[y * grid.width + x] ?? 0;
        if (searchedUntil > now) {
          const cx = x * TILE_SIZE + TILE_SIZE / 2;
          const cy = y * TILE_SIZE + TILE_SIZE / 2;
          this.world.lineStyle(1, 0x4aa3ff, 0.6);
          this.world.lineBetween(cx - 6, cy - 6, cx + 6, cy + 6);
          this.world.lineBetween(cx - 6, cy + 6, cx + 6, cy - 6);
        }
      }
    }

    this.drawVisionCone(agent, grid);
    this.drawNoiseCircles(noises, now);
    this.drawPath(agent);
    this.drawMarkers(agent, habits, hidingSpots);
    this.drawPanel(info, habits, hidingSpots, now);
  }

  private drawVisionCone(agent: MonsterAgent, grid: Grid): void {
    const halfAngle = (agent.tuning.visionHalfAngleDeg * Math.PI) / 180;
    const range = agent.tuning.visionRangeTiles;
    const mx = agent.position.x / TILE_SIZE;
    const my = agent.position.y / TILE_SIZE;
    const rays = 22;
    const points: Phaser.Types.Math.Vector2Like[] = [{ x: agent.position.x, y: agent.position.y }];

    for (let i = 0; i <= rays; i += 1) {
      const angle = agent.facing - halfAngle + (halfAngle * 2 * i) / rays;
      let visibleDistance = 0;
      for (let distance = 0.15; distance <= range; distance += 0.2) {
        const tx = mx + Math.cos(angle) * distance;
        const ty = my + Math.sin(angle) * distance;
        if (!hasLineOfSight(grid, mx, my, tx, ty)) break;
        visibleDistance = distance;
      }
      points.push({
        x: agent.position.x + Math.cos(angle) * visibleDistance * TILE_SIZE,
        y: agent.position.y + Math.sin(angle) * visibleDistance * TILE_SIZE,
      });
    }

    this.world.fillStyle(0xff4559, 0.08);
    this.world.fillPoints(points, true);
    this.world.lineStyle(1, 0xff6577, 0.5);
    this.world.strokePoints(points, true);
  }

  private drawNoiseCircles(noises: readonly NoiseEvent[], now: number): void {
    for (const event of noises) {
      const age = now - event.time;
      const alpha = Math.max(0.08, 1 - age / NOISE.lifetimeSeconds);
      this.world.lineStyle(2, 0xffd166, alpha * 0.75);
      this.world.strokeCircle(event.x, event.y, event.radius * TILE_SIZE);
      this.world.fillStyle(0xffd166, alpha * 0.05);
      this.world.fillCircle(event.x, event.y, event.radius * TILE_SIZE);
    }
  }

  private drawPath(agent: MonsterAgent): void {
    const path = agent.path;
    if (path.length === 0) return;
    this.world.lineStyle(2, 0x3ce6ff, 0.95);
    this.world.beginPath();
    this.world.moveTo(agent.position.x, agent.position.y);
    for (const tile of path) {
      this.world.lineTo((tile.x + 0.5) * TILE_SIZE, (tile.y + 0.5) * TILE_SIZE);
    }
    this.world.strokePath();
    for (const tile of path) {
      this.world.fillStyle(0x9ff3ff, 0.9);
      this.world.fillCircle((tile.x + 0.5) * TILE_SIZE, (tile.y + 0.5) * TILE_SIZE, 3);
    }
  }

  private drawMarkers(
    agent: MonsterAgent,
    habits: HabitTracker,
    hidingSpots: readonly HidingSpot[],
  ): void {
    const info = agent.getDebugInfo();
    if (info.target) {
      const tx = (info.target.x + 0.5) * TILE_SIZE;
      const ty = (info.target.y + 0.5) * TILE_SIZE;
      this.world.lineStyle(2, 0xffa94d, 0.9);
      this.world.strokeCircle(tx, ty, 12);
      this.world.lineBetween(tx - 16, ty, tx - 6, ty);
      this.world.lineBetween(tx + 6, ty, tx + 16, ty);
    }
    if (info.lastSeen) {
      const lx = (info.lastSeen.tile.x + 0.5) * TILE_SIZE;
      const ly = (info.lastSeen.tile.y + 0.5) * TILE_SIZE;
      this.world.lineStyle(1, 0xff5c5c, 0.8);
      this.world.strokeCircle(lx, ly, 10);
      this.world.lineBetween(lx - 7, ly - 7, lx + 7, ly + 7);
      this.world.lineBetween(lx - 7, ly + 7, lx + 7, ly - 7);
    }

    const favourite = habits.favouriteHidingSpot(hidingSpots);
    for (const spot of hidingSpots) {
      const count = habits.hideCount(spot.id);
      if (count <= 0) continue;
      const sx = (spot.tile.x + 0.5) * TILE_SIZE;
      const sy = (spot.tile.y + 0.5) * TILE_SIZE;
      this.world.lineStyle(favourite?.id === spot.id ? 2 : 1, 0x74f0a7, 0.75);
      this.world.strokeCircle(sx, sy, 15);
    }
  }

  private drawPanel(
    info: ReturnType<MonsterAgent['getDebugInfo']>,
    habits: HabitTracker,
    hidingSpots: readonly HidingSpot[],
    now: number,
  ): void {
    const favourite = habits.favouriteHidingSpot(hidingSpots);
    const seenAge = info.lastSeen ? Math.max(0, now - info.lastSeen.at).toFixed(1) : '—';
    const heardAge =
      info.lastHeardAt > -Infinity ? Math.max(0, now - info.lastHeardAt).toFixed(1) : '—';
    const lines = [
      'DEBUG VIEW — Tab to hide',
      `STATE       ${info.state}`,
      `REASON      ${info.reason}`,
      `TARGET      ${formatTile(info.target)}   PATH ${info.path.length} waypoints`,
      `PROBABILITY peak ${Math.round(info.peak.value * 100)}% at ${formatTile(info.peak.tile)}`,
      `LAST SEEN   ${formatTile(info.lastSeen?.tile ?? null)} · ${seenAge}s ago`,
      `LAST HEARD  ${formatTile(info.lastHeardTile)} · ${heardAge}s ago`,
      `SEARCH      ${info.searchAttempts} target(s) checked`,
      `LEARNED     ${habits.rounds} round(s) · favourite ${
        favourite ? `${favourite.id} (${habits.hideCount(favourite.id)}x)` : 'none yet'
      }`,
    ];
    this.text.setText(lines.join('\n'));
    const width = Math.max(470, this.text.width + 26);
    const height = this.text.height + 22;
    this.screen.fillStyle(0x04080d, 0.84);
    this.screen.fillRoundedRect(10, 78, width, height, 7);
    this.screen.lineStyle(1, 0x294459, 0.9);
    this.screen.strokeRoundedRect(10, 78, width, height, 7);
  }
}
