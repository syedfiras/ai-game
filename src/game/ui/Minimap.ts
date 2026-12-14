import Phaser from 'phaser';
import { DEPTH, GAME_WIDTH, TILE_SIZE } from '../../config';
import type { TileCoord, Vec2 } from '../../ai/types';
import type { DungeonMap } from '../maps/mapBuilder';

const FONT = 'ui-monospace, Consolas, monospace';

export interface MinimapKey {
  tile: TileCoord;
  discovered: boolean;
  collected: boolean;
}

export interface MinimapFrame {
  player: Vec2;
  playerFacing: number;
  playerHidden: boolean;
  keys: readonly MinimapKey[];
  exitOpen: boolean;
  monster: Vec2;
  monsterVisible: boolean;
}

/**
 * Compact screen-space map with progressive reveal. The layout and exit are
 * always visible; keys appear once the player has actually spotted them, and
 * the monster blips only when it is close or actively hunting.
 */
export class Minimap {
  private readonly map: DungeonMap;
  private readonly mapLeft: number;
  private readonly mapTop: number;
  private readonly mapWidth: number;
  private readonly mapHeight: number;
  private readonly markers: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, map: DungeonMap, levelNumber: number, totalLevels: number) {
    this.map = map;

    const panelWidth = 198;
    const innerWidth = 176;
    const innerHeight = Math.round((innerWidth * map.grid.height) / map.grid.width);
    const headerHeight = 20;
    const left = GAME_WIDTH - panelWidth - 14;
    const top = 44;
    const panelHeight = headerHeight + innerHeight + 14;

    this.mapLeft = left + (panelWidth - innerWidth) / 2;
    this.mapTop = top + headerHeight;
    this.mapWidth = innerWidth;
    this.mapHeight = innerHeight;

    scene.add
      .rectangle(left + panelWidth / 2, top + panelHeight / 2, panelWidth, panelHeight, 0x050b12, 0.93)
      .setStrokeStyle(1, 0x294459, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.minimap);

    const textureKey = `dh-minimap-${map.definition.id}`;
    if (!scene.textures.exists(textureKey)) {
      const texture = scene.textures.createCanvas(
        textureKey,
        map.grid.width * 2,
        map.grid.height * 2,
      );
      if (texture) {
        const context = texture.getContext();
        context.fillStyle = '#16212b';
        context.fillRect(0, 0, map.grid.width * 2, map.grid.height * 2);
        for (let y = 0; y < map.grid.height; y += 1) {
          for (let x = 0; x < map.grid.width; x += 1) {
            if (map.grid.isWall(x, y)) {
              context.fillStyle = '#3a4a5e';
              context.fillRect(x * 2, y * 2, 2, 2);
            } else {
              context.fillStyle = (x * 7 + y * 13) % 5 === 0 ? '#1b2935' : '#17232e';
              context.fillRect(x * 2, y * 2, 2, 2);
            }
          }
        }
        context.fillStyle = '#6b5a3a';
        for (const spot of map.hidingSpots) {
          context.fillRect(spot.tile.x * 2, spot.tile.y * 2, 2, 2);
        }
        texture.refresh();
      }
    }

    scene.add
      .image(this.mapLeft, this.mapTop, textureKey)
      .setOrigin(0, 0)
      .setDisplaySize(innerWidth, innerHeight)
      .setScrollFactor(0)
      .setDepth(DEPTH.minimap);

    scene.add
      .text(left + 8, top + 5, `${levelNumber}/${totalLevels} · ${map.definition.name.toUpperCase()}`, {
        fontFamily: FONT,
        fontSize: '10px',
        color: '#9fc3d6',
      })
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.minimap);

    scene.add
      .text(left + panelWidth - 8, top + 5, 'MAP', {
        fontFamily: FONT,
        fontSize: '9px',
        color: '#4f6677',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.minimap);

    this.markers = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.minimapMarkers);
  }

  private toScreen(worldX: number, worldY: number): Vec2 {
    return {
      x: this.mapLeft + (worldX / TILE_SIZE / this.map.grid.width) * this.mapWidth,
      y: this.mapTop + (worldY / TILE_SIZE / this.map.grid.height) * this.mapHeight,
    };
  }

  private tileToScreen(tile: TileCoord): Vec2 {
    return this.toScreen((tile.x + 0.5) * TILE_SIZE, (tile.y + 0.5) * TILE_SIZE);
  }

  update(frame: MinimapFrame): void {
    const g = this.markers;
    g.clear();

    const exit = this.toScreen(this.map.exitCenter.x, this.map.exitCenter.y);
    g.fillStyle(frame.exitOpen ? 0x62f0a8 : 0x9b7c3f, 1);
    g.fillRoundedRect(exit.x - 4, exit.y - 3, 8, 6, 2);

    for (const key of frame.keys) {
      if (!key.discovered || key.collected) continue;
      const p = this.tileToScreen(key.tile);
      g.fillStyle(0xf7cf5a, 1);
      g.fillTriangle(p.x, p.y - 4, p.x + 3.5, p.y, p.x, p.y + 4);
      g.fillTriangle(p.x, p.y - 4, p.x - 3.5, p.y, p.x, p.y + 4);
    }

    const player = this.toScreen(frame.player.x, frame.player.y);
    g.fillStyle(0x8ff3ff, frame.playerHidden ? 0.45 : 1);
    const fx = Math.cos(frame.playerFacing);
    const fy = Math.sin(frame.playerFacing);
    g.fillTriangle(
      player.x + fx * 6,
      player.y + fy * 6,
      player.x - fx * 3 - fy * 3.5,
      player.y - fy * 3 + fx * 3.5,
      player.x - fx * 3 + fy * 3.5,
      player.y - fy * 3 - fx * 3.5,
    );

    if (frame.monsterVisible) {
      const monster = this.toScreen(frame.monster.x, frame.monster.y);
      g.fillStyle(0xff4559, 0.95);
      g.fillCircle(monster.x, monster.y, 4);
      g.lineStyle(1, 0xff9aa5, 0.9);
      g.strokeCircle(monster.x, monster.y, 5.5);
    }
  }
}
