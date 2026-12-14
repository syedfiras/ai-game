import Phaser from 'phaser';
import { DEPTH, DIFFICULTY_INFO, GAME_HEIGHT, GAME_WIDTH, KEY_COUNT, type Difficulty } from '../../config';

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

const FONT = 'ui-monospace, Consolas, monospace';

export class Hud {
  private readonly keyIcons: Phaser.GameObjects.Image[] = [];
  private readonly keyCountText: Phaser.GameObjects.Text;
  private readonly timerText: Phaser.GameObjects.Text;
  private readonly promptText: Phaser.GameObjects.Text;
  private readonly hiddenText: Phaser.GameObjects.Text;
  private readonly toastText: Phaser.GameObjects.Text;
  private toastTween: Phaser.Tweens.Tween | null = null;

  constructor(scene: Phaser.Scene, difficulty: Difficulty) {
    for (let i = 0; i < KEY_COUNT; i += 1) {
      const icon = scene.add
        .image(28 + i * 25, 28, 'dh-key')
        .setScrollFactor(0)
        .setDepth(DEPTH.hud)
        .setAlpha(0.25);
      this.keyIcons.push(icon);
    }

    this.keyCountText = scene.add
      .text(112, 28, `0/${KEY_COUNT}`, {
        fontFamily: FONT,
        fontSize: '16px',
        color: '#cfe9f2',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.timerText = scene.add
      .text(GAME_WIDTH / 2, 24, '00:00', {
        fontFamily: FONT,
        fontSize: '24px',
        color: '#e8fbff',
        stroke: '#04070c',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    scene.add
      .text(GAME_WIDTH - 20, 22, DIFFICULTY_INFO[difficulty].label.toUpperCase(), {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#7f93a8',
        stroke: '#04070c',
        strokeThickness: 3,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.hiddenText = scene.add
      .text(GAME_WIDTH / 2, 64, 'HIDDEN', {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#9dffd0',
        backgroundColor: '#0b2019',
        padding: { x: 10, y: 3 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);

    this.promptText = scene.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 38, '', {
        fontFamily: FONT,
        fontSize: '15px',
        color: '#d7ecf5',
        stroke: '#04070c',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    scene.add
      .text(GAME_WIDTH - 18, GAME_HEIGHT - 16, 'WASD move · Shift run · E hide · Space stone · Esc pause · Tab debug', {
        fontFamily: FONT,
        fontSize: '11px',
        color: '#5c6b7c',
      })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.toastText = scene.add
      .text(GAME_WIDTH / 2, 112, '', {
        fontFamily: FONT,
        fontSize: '16px',
        color: '#ffe6a3',
        stroke: '#04070c',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.toast)
      .setAlpha(0);
  }

  setKeys(collected: number): void {
    this.keyCountText.setText(`${collected}/${KEY_COUNT}`);
    this.keyIcons.forEach((icon, index) => {
      icon.setAlpha(index < collected ? 1 : 0.25);
      icon.setTint(index < collected ? 0xffffff : 0x65717f);
    });
  }

  setTime(seconds: number): void {
    this.timerText.setText(formatTime(seconds));
  }

  setHidden(hidden: boolean): void {
    this.hiddenText.setVisible(hidden);
  }

  setPrompt(text: string): void {
    this.promptText.setText(text);
  }

  toast(scene: Phaser.Scene, message: string): void {
    this.toastText.setText(message).setAlpha(1);
    this.toastTween?.remove();
    this.toastTween = scene.tweens.add({
      targets: this.toastText,
      alpha: 0,
      delay: 1500,
      duration: 500,
      ease: 'Sine.easeIn',
    });
  }
}
