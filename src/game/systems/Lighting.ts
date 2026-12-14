import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH } from '../../config';
import type { Vec2 } from '../../ai/types';

/**
 * A full-screen black RenderTexture with a soft radial hole erased around the
 * player. Everything outside the small lit radius is hidden, including the
 * monster. HUD/debug elements are rendered above this layer.
 */
export class Lighting {
  private readonly renderTexture: Phaser.GameObjects.RenderTexture;
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.renderTexture = scene.add
      .renderTexture(0, 0, GAME_WIDTH, GAME_HEIGHT)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.darkness);
  }

  update(playerWorld: Vec2): void {
    const camera = this.scene.cameras.main;
    const screenX = Math.round(playerWorld.x - camera.scrollX);
    const screenY = Math.round(playerWorld.y - camera.scrollY);
    this.renderTexture.clear();
    this.renderTexture.fill(0x05060a, 0.985);
    this.renderTexture.erase('dh-light', screenX - 128, screenY - 128);
  }
}
