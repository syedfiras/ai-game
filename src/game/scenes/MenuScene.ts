import Phaser from 'phaser';
import { DIFFICULTY_INFO, GAME_HEIGHT, GAME_WIDTH, type Difficulty } from '../../config';
import { createTextures } from '../textures';
import { DUNGEONS } from '../maps';
import { loadLevelRounds, resetStoredHabits } from '../systems/Persistence';
import { sfx } from '../systems/sfx';
import { makeButton, type UiButton } from '../ui/button';

const FONT = 'ui-monospace, Consolas, monospace';
const TITLE_FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const ROMAN = ['I', 'II', 'III', 'IV'] as const;
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export class MenuScene extends Phaser.Scene {
  private selected: Difficulty = 'normal';
  private selectedLevelIndex = 0;
  private readonly difficultyButtons = new Map<Difficulty, UiButton>();
  private readonly levelButtons: UiButton[] = [];
  private levelBlurbText!: Phaser.GameObjects.Text;
  private blurbText!: Phaser.GameObjects.Text;
  private learnedText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private toastTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super('Menu');
  }

  create(): void {
    createTextures(this);
    this.selectedLevelIndex = 0;
    this.difficultyButtons.clear();
    this.levelButtons.length = 0;
    this.cameras.main.setBackgroundColor('#05060a');

    const background = this.add.graphics();
    background.fillStyle(0x05060a, 1);
    background.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    background.fillStyle(0x0a2831, 0.32);
    background.fillCircle(110, 540, 260);
    background.fillCircle(860, 100, 200);
    background.fillStyle(0x2a0a10, 0.26);
    background.fillCircle(900, 570, 240);
    background.lineStyle(1, 0x12202a, 0.33);
    for (let x = 0; x <= GAME_WIDTH; x += 48) {
      background.lineBetween(x, 0, x, GAME_HEIGHT);
    }
    for (let y = 0; y <= GAME_HEIGHT; y += 48) {
      background.lineBetween(0, y, GAME_WIDTH, y);
    }

    this.add
      .image(160, 104, 'dh-monster')
      .setScale(1.85)
      .setAlpha(0.82)
      .setAngle(-12);
    this.add
      .image(800, 100, 'dh-player')
      .setScale(1.9)
      .setAlpha(0.9)
      .setAngle(8);

    this.add
      .text(GAME_WIDTH / 2, 72, 'DUNGEON HUNTER', {
        fontFamily: TITLE_FONT,
        fontSize: '55px',
        fontStyle: 'bold',
        color: '#e9fbff',
        stroke: '#0a2530',
        strokeThickness: 8,
        shadow: { offsetX: 0, offsetY: 4, color: '#000000', blur: 14, fill: true },
      })
      .setOrigin(0.5, 0);

    this.add
      .text(GAME_WIDTH / 2, 138, 'A stealth game where the monster remembers how you play.', {
        fontFamily: FONT,
        fontSize: '15px',
        color: '#8fb6c6',
      })
      .setOrigin(0.5, 0);

    this.add
      .text(GAME_WIDTH / 2, 164, 'Four dungeons · one hunter · new keys every round', {
        fontFamily: FONT,
        fontSize: '12px',
        color: '#556979',
      })
      .setOrigin(0.5, 0);

    this.add
      .text(GAME_WIDTH / 2, 186, 'CHOOSE YOUR DUNGEON', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#6f8798',
      })
      .setOrigin(0.5, 0);

    DUNGEONS.forEach((dungeon, index) => {
      const button = makeButton(this, {
        x: 171 + index * 206,
        y: 220,
        width: 196,
        height: 38,
        label: `${ROMAN[index] ?? index + 1} · ${dungeon.name.toUpperCase()}`,
        fontSize: 13,
        onClick: () => this.selectLevel(index),
      });
      this.levelButtons.push(button);
    });

    this.levelBlurbText = this.add
      .text(GAME_WIDTH / 2, 246, '', {
        fontFamily: FONT,
        fontSize: '12px',
        color: '#8aa3b4',
      })
      .setOrigin(0.5, 0);

    this.add
      .text(GAME_WIDTH / 2, 268, 'CHOOSE YOUR DIFFICULTY', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#6f8798',
      })
      .setOrigin(0.5, 0);

    DIFFICULTIES.forEach((difficulty, index) => {
      const button = makeButton(this, {
        x: GAME_WIDTH / 2 + (index - 1) * 210,
        y: 304,
        width: 190,
        height: 38,
        label: DIFFICULTY_INFO[difficulty].label,
        onClick: () => this.selectDifficulty(difficulty),
      });
      this.difficultyButtons.set(difficulty, button);
    });

    this.blurbText = this.add
      .text(GAME_WIDTH / 2, 330, '', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#8aa3b4',
      })
      .setOrigin(0.5, 0);

    makeButton(this, {
      x: GAME_WIDTH / 2,
      y: 386,
      width: 320,
      height: 50,
      label: 'ENTER THE DUNGEON',
      fontSize: 19,
      onClick: () => this.startGame(),
    });

    makeButton(this, {
      x: GAME_WIDTH / 2,
      y: 440,
      width: 320,
      height: 38,
      label: 'RESET ALL MONSTER MEMORY',
      fontSize: 14,
      onClick: () => this.resetMemory(),
    });

    this.learnedText = this.add
      .text(GAME_WIDTH / 2, 466, '', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#7fbda0',
      })
      .setOrigin(0.5, 0);

    this.toastText = this.add
      .text(GAME_WIDTH / 2, 492, '', {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#ffe6a3',
      })
      .setOrigin(0.5, 0)
      .setAlpha(0);

    this.add
      .text(GAME_WIDTH / 2, 522, 'CONTROLS', {
        fontFamily: FONT,
        fontSize: '12px',
        color: '#60788a',
      })
      .setOrigin(0.5, 0);

    this.add
      .text(
        GAME_WIDTH / 2,
        542,
        'WASD / Arrows   move        Shift   run (loud)\nE   hide / interact              Space   throw stone\nEsc   pause                         Tab   AI debug view',
        {
          fontFamily: FONT,
          fontSize: '13px',
          color: '#a8c1d0',
          align: 'center',
          lineSpacing: 4,
        },
      )
      .setOrigin(0.5, 0);

    this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 13,
        'Find 3 keys · escape the exit · the hunter learns each dungeon',
        {
          fontFamily: FONT,
          fontSize: '11px',
          color: '#4b5d6d',
        },
      )
      .setOrigin(0.5, 1);

    this.selectLevel(0);
    this.selectDifficulty('normal');

    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.repeat) return;
        sfx.unlock();
        const levelNumber = Number(event.key);
        if (Number.isInteger(levelNumber) && levelNumber >= 1 && levelNumber <= DUNGEONS.length) {
          this.selectLevel(levelNumber - 1);
        } else if (event.key.toLowerCase() === 'f') {
          this.cycleDifficulty();
        } else if (event.key === 'Enter') {
          this.startGame();
        } else if (event.key.toLowerCase() === 'r') {
          this.resetMemory();
        }
      };
      keyboard.on('keydown', onKeyDown);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        keyboard.off('keydown', onKeyDown);
      });
    }
  }

  private selectLevel(index: number): void {
    this.selectedLevelIndex = Math.max(0, Math.min(DUNGEONS.length - 1, index));
    this.levelButtons.forEach((button, buttonIndex) => {
      button.setSelected(buttonIndex === this.selectedLevelIndex);
    });
    const dungeon = DUNGEONS[this.selectedLevelIndex];
    if (dungeon) {
      this.levelBlurbText.setText(`${dungeon.name} — ${dungeon.subtitle}`);
    }
    this.refreshLearnedText();
  }

  private selectDifficulty(difficulty: Difficulty): void {
    this.selected = difficulty;
    for (const [key, button] of this.difficultyButtons) {
      button.setSelected(key === difficulty);
    }
    this.blurbText.setText(DIFFICULTY_INFO[difficulty].blurb);
  }

  private cycleDifficulty(): void {
    const index = DIFFICULTIES.indexOf(this.selected);
    this.selectDifficulty(DIFFICULTIES[(index + 1) % DIFFICULTIES.length] ?? 'normal');
  }

  private refreshLearnedText(): void {
    const dungeon = DUNGEONS[this.selectedLevelIndex];
    if (!dungeon) return;
    const rounds = loadLevelRounds(dungeon.id);
    if (rounds > 0) {
      this.learnedText.setText(
        `The monster remembers ${rounds} previous round${rounds === 1 ? '' : 's'} in ${dungeon.name}.`,
      );
    } else {
      this.learnedText.setText(`The monster has not learned ${dungeon.name} yet.`);
    }
    this.learnedText.setColor(rounds > 0 ? '#7fbda0' : '#6f8798');
  }

  private resetMemory(): void {
    resetStoredHabits();
    this.refreshLearnedText();
    this.toastText.setText('All monster memory cleared.').setAlpha(1);
    this.toastTween?.remove();
    this.toastTween = this.tweens.add({
      targets: this.toastText,
      alpha: 0,
      delay: 1400,
      duration: 500,
    });
  }

  private startGame(): void {
    sfx.unlock();
    this.scene.start('Game', {
      difficulty: this.selected,
      levelIndex: this.selectedLevelIndex,
    });
  }
}
