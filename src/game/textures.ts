import Phaser from 'phaser';

type Draw = (graphics: Phaser.GameObjects.Graphics) => void;

function makeTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: Draw,
): void {
  if (scene.textures.exists(key)) return;
  const graphics = scene.add.graphics();
  graphics.setVisible(false);
  draw(graphics);
  graphics.generateTexture(key, width, height);
  graphics.destroy();
}

function makeLightTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists('dh-light')) return;
  const texture = scene.textures.createCanvas('dh-light', 256, 256);
  if (!texture) return;
  const context = texture.getContext();
  const gradient = context.createRadialGradient(128, 128, 6, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.92)');
  gradient.addColorStop(0.72, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  texture.refresh();
}

/**
 * Every visual is generated at runtime from shapes, so the project ships with
 * no external art assets.
 */

function drawPlayer(g: Phaser.GameObjects.Graphics, step: 0 | 1): void {
  const legLift = step === 0 ? 0 : 1;
  const legDrop = step === 0 ? 1 : 0;

  g.fillStyle(0x1a2230, 1);
  g.fillRoundedRect(9, 27 + legLift, 6, 11 - legLift, 2);
  g.fillRoundedRect(19, 27 + legDrop, 6, 11 - legDrop, 2);

  g.fillStyle(0x0b0f16, 1);
  g.fillRoundedRect(8, 35 + legLift, 8, 4, 2);
  g.fillRoundedRect(18, 35 + legDrop, 8, 4, 2);

  g.fillStyle(0x245f6d, 1);
  g.fillRoundedRect(5, 16, 5, 14, 2);
  g.fillRoundedRect(24, 17, 5, 13, 2);

  g.fillStyle(0xe8b98f, 1);
  g.fillCircle(7.5, 30, 3);
  g.fillCircle(26.5, 30, 3);

  g.fillStyle(0x2b7f8f, 1);
  g.fillRoundedRect(9, 14, 16, 18, 5);
  g.fillStyle(0x4fc3d9, 1);
  g.fillRoundedRect(11, 15, 8, 14, 4);
  g.fillStyle(0x1b5663, 1);
  g.fillRect(15, 15, 4, 15);

  g.fillStyle(0x17232e, 1);
  g.fillRect(9, 29, 16, 3);
  g.fillStyle(0xd9a441, 1);
  g.fillRect(15, 29, 4, 3);

  g.fillStyle(0x0e2a33, 1);
  g.fillCircle(17, 9, 8);
  g.fillStyle(0xe8b98f, 1);
  g.fillCircle(17, 8, 5.5);
  g.fillStyle(0x2b1d18, 1);
  g.fillCircle(17, 6, 5.2);
  g.fillRect(11.8, 6, 10.4, 2.4);

  g.fillStyle(0x9ff3ff, 1);
  g.fillCircle(17, 2.4, 1.8);
  g.fillStyle(0x0b5f73, 1);
  g.fillRect(15.8, 1.4, 2.4, 1.6);

  g.lineStyle(1, 0x071016, 0.85);
  g.strokeRoundedRect(9, 14, 16, 18, 5);
  g.strokeCircle(17, 9, 8);
}

function drawMonster(g: Phaser.GameObjects.Graphics, step: 0 | 1): void {
  const clawShift = step === 0 ? 0 : 2;
  const reverseClaw = step === 0 ? 2 : 0;

  g.fillStyle(0x160409, 0.9);
  g.fillRoundedRect(13, 28, 16, 16, 5);

  g.lineStyle(4, 0x3d0a12, 1);
  g.lineBetween(22, 28, 29, 41);
  g.lineBetween(29, 41, 36, 45);

  g.fillStyle(0x25070d, 1);
  g.fillRoundedRect(3, 17 + clawShift, 8, 18, 3);
  g.fillRoundedRect(31, 17 + reverseClaw, 8, 18, 3);

  g.fillStyle(0xb9a58f, 1);
  g.fillTriangle(4, 34 + clawShift, 9, 31 + clawShift, 8, 38 + clawShift);
  g.fillTriangle(34, 34 + reverseClaw, 39, 31 + reverseClaw, 35, 38 + reverseClaw);

  g.fillStyle(0x2a0810, 1);
  g.fillCircle(21, 21, 12);
  g.fillStyle(0x4b0d17, 1);
  g.fillCircle(21, 19, 9);

  g.fillStyle(0x120306, 1);
  g.fillRoundedRect(12, 31, 7, 13, 2);
  g.fillRoundedRect(23, 31, 7, 13, 2);

  g.fillStyle(0x2a0810, 1);
  g.fillCircle(21, 11, 9);
  g.fillStyle(0x3d0a12, 1);
  g.fillTriangle(13, 8, 7, 1, 17, 5);
  g.fillTriangle(29, 8, 35, 1, 25, 5);

  g.fillStyle(0x1a0307, 1);
  g.fillRoundedRect(14, 10, 14, 8, 4);

  g.fillStyle(0xff4559, 1);
  g.fillCircle(17, 12, 2.8);
  g.fillCircle(25, 12, 2.8);
  g.fillStyle(0xffe1a3, 1);
  g.fillCircle(17.6, 11.4, 1.2);
  g.fillCircle(25.6, 11.4, 1.2);

  g.fillStyle(0xfff1d6, 1);
  g.fillTriangle(16, 16, 18, 19, 20, 16);
  g.fillTriangle(22, 16, 24, 19, 26, 16);

  g.lineStyle(1, 0xff4559, 0.8);
  g.strokeCircle(21, 21, 12);
  g.strokeCircle(21, 11, 9);

  g.fillStyle(0xff7a88, 0.6);
  g.fillCircle(21, 27, 2);
  g.fillCircle(18, 29, 1.4);
  g.fillCircle(24, 29, 1.4);
}

export function createTextures(scene: Phaser.Scene): void {
  makeTexture(scene, 'dh-floor-0', 32, 32, (g) => {
    g.fillStyle(0x15171f, 1);
    g.fillRect(0, 0, 32, 32);
    g.lineStyle(1, 0x1d202b, 0.8);
    g.strokeRect(0.5, 0.5, 31, 31);
    g.fillStyle(0x1a1c25, 0.55);
    g.fillRect(5, 6, 9, 2);
    g.fillRect(19, 22, 7, 2);
  });

  makeTexture(scene, 'dh-floor-1', 32, 32, (g) => {
    g.fillStyle(0x171922, 1);
    g.fillRect(0, 0, 32, 32);
    g.lineStyle(1, 0x1f222c, 0.7);
    g.strokeRect(0.5, 0.5, 31, 31);
    g.fillStyle(0x101219, 0.9);
    g.fillRect(16, 4, 1, 10);
    g.fillRect(7, 20, 1, 8);
    g.fillStyle(0x20232d, 0.4);
    g.fillRect(11, 15, 6, 3);
  });

  makeTexture(scene, 'dh-floor-2', 32, 32, (g) => {
    g.fillStyle(0x13151c, 1);
    g.fillRect(0, 0, 32, 32);
    g.lineStyle(1, 0x1b1e27, 0.65);
    g.strokeRect(0.5, 0.5, 31, 31);
    g.fillStyle(0x23262f, 0.35);
    g.fillRect(3, 24, 8, 2);
    g.fillRect(22, 9, 6, 2);
    g.fillStyle(0x0d0f15, 0.8);
    g.fillRect(24, 25, 4, 3);
  });

  makeTexture(scene, 'dh-wall', 32, 32, (g) => {
    g.fillStyle(0x272b37, 1);
    g.fillRect(0, 0, 32, 32);
    g.fillStyle(0x3a4052, 1);
    g.fillRect(0, 0, 32, 6);
    g.fillStyle(0x1b1e27, 1);
    g.fillRect(0, 29, 32, 3);
    g.lineStyle(1, 0x151820, 0.9);
    g.lineBetween(0, 15, 32, 15);
    g.lineBetween(15, 0, 15, 15);
    g.lineBetween(8, 15, 8, 32);
    g.lineBetween(24, 15, 24, 32);
    g.lineStyle(1, 0x4b5268, 0.35);
    g.lineBetween(0, 6, 32, 6);
  });

  makeTexture(scene, 'dh-player', 34, 40, (g) => drawPlayer(g, 0));
  makeTexture(scene, 'dh-player-step-0', 34, 40, (g) => drawPlayer(g, 0));
  makeTexture(scene, 'dh-player-step-1', 34, 40, (g) => drawPlayer(g, 1));

  makeTexture(scene, 'dh-monster', 42, 48, (g) => drawMonster(g, 0));
  makeTexture(scene, 'dh-monster-step-0', 42, 48, (g) => drawMonster(g, 0));
  makeTexture(scene, 'dh-monster-step-1', 42, 48, (g) => drawMonster(g, 1));

  makeTexture(scene, 'dh-key', 20, 20, (g) => {
    g.lineStyle(3, 0xf7cf5a, 1);
    g.strokeCircle(5, 10, 3.5);
    g.fillStyle(0xf7cf5a, 1);
    g.fillRect(8, 8.5, 9, 3);
    g.fillRect(14, 11, 3, 4);
    g.fillRect(10.5, 11, 3, 3);
    g.fillStyle(0xfff0b0, 0.8);
    g.fillCircle(4, 9, 1.2);
  });

  makeTexture(scene, 'dh-hiding', 30, 30, (g) => {
    g.fillStyle(0x3a2a1d, 1);
    g.fillRect(2, 1, 26, 28);
    g.lineStyle(2, 0x7a5a3a, 1);
    g.strokeRect(2, 1, 26, 28);
    g.lineBetween(15, 2, 15, 28);
    g.lineStyle(1, 0x24180f, 1);
    g.lineBetween(6, 5, 6, 25);
    g.lineBetween(23, 5, 23, 25);
    g.fillStyle(0xc9a46a, 1);
    g.fillCircle(12, 15, 1.5);
    g.fillCircle(18, 15, 1.5);
  });

  makeTexture(scene, 'dh-exit-closed', 64, 38, (g) => {
    g.fillStyle(0x0c0e13, 1);
    g.fillRect(0, 0, 64, 38);
    g.fillStyle(0x2a2418, 1);
    g.fillRect(0, 0, 64, 5);
    g.lineStyle(2, 0x6b5a33, 1);
    g.strokeRect(4, 4, 56, 30);
    g.lineStyle(2, 0x4c4c55, 1);
    for (let x = 12; x <= 52; x += 10) g.lineBetween(x, 6, x, 32);
    g.fillStyle(0x8c783f, 1);
    g.fillRect(27, 16, 10, 9);
    g.fillStyle(0x14161c, 1);
    g.fillCircle(32, 20, 2);
    g.fillRect(31, 20, 2, 4);
  });

  makeTexture(scene, 'dh-exit-open', 64, 38, (g) => {
    g.fillStyle(0x0b2019, 1);
    g.fillRect(0, 0, 64, 38);
    g.fillStyle(0x2b6f51, 1);
    g.fillRect(0, 0, 64, 5);
    g.lineStyle(2, 0x62f0a8, 1);
    g.strokeRect(4, 4, 56, 30);
    g.fillStyle(0xa9ffd4, 0.16);
    g.fillRoundedRect(10, 8, 44, 24, 6);
    g.lineStyle(2, 0x9dffd0, 0.9);
    g.lineBetween(32, 11, 32, 26);
    g.lineBetween(32, 11, 26, 17);
    g.lineBetween(32, 11, 38, 17);
  });

  makeTexture(scene, 'dh-stone', 10, 10, (g) => {
    g.fillStyle(0x9aa0a8, 1);
    g.fillCircle(5, 5, 4);
    g.fillStyle(0xc8ccd2, 0.8);
    g.fillCircle(3.5, 3.5, 1.2);
    g.lineStyle(1, 0x4d525a, 1);
    g.strokeCircle(5, 5, 4);
  });

  makeTexture(scene, 'dh-ripple', 64, 64, (g) => {
    g.lineStyle(2, 0xf6e7b0, 0.9);
    g.strokeCircle(32, 32, 20);
    g.lineStyle(1, 0xf6e7b0, 0.4);
    g.strokeCircle(32, 32, 28);
  });

  makeLightTexture(scene);
}
