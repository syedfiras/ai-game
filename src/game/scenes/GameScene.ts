import Phaser from 'phaser';
import {
  DEPTH,
  DIFFICULTY_INFO,
  DIFFICULTY_TUNING,
  GAME_HEIGHT,
  GAME_WIDTH,
  KEY_COUNT,
  NOISE,
  PLAYER,
  ROUTE_SAMPLE_SECONDS,
  TILE_SIZE,
  type AiTuning,
  type Difficulty,
} from '../../config';
import type { HabitTracker } from '../../ai/habits';
import { tileCenter, worldToTile } from '../../ai/grid';
import { hasLineOfSight } from '../../ai/los';
import { MonsterAgent } from '../../ai/MonsterAgent';
import type { HidingSpot, TileCoord, Vec2 } from '../../ai/types';
import { PlayerController } from '../entities/PlayerController';
import { buildDungeon, type DungeonMap } from '../maps/mapBuilder';
import { DUNGEONS, getDungeonAt, type DungeonDefinition } from '../maps';
import { createTextures } from '../textures';
import { DebugView } from '../systems/DebugView';
import { Lighting } from '../systems/Lighting';
import { NoiseSystem } from '../systems/NoiseSystem';
import { loadHabits, resetStoredHabits, saveHabits } from '../systems/Persistence';
import { sfx } from '../systems/sfx';
import { makeButton } from '../ui/button';
import { formatTime, Hud } from '../ui/Hud';
import { Minimap } from '../ui/Minimap';

const FONT = 'ui-monospace, Consolas, monospace';
const MINIMAP_KEY_REVEAL_TILES = 8;

interface KeyPickup {
  tile: TileCoord;
  position: Vec2;
  sprite: Phaser.GameObjects.Image;
  discovered: boolean;
  collected: boolean;
}

interface StoneProjectile {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  travelled: number;
}

export class GameScene extends Phaser.Scene {
  private difficulty: Difficulty = 'normal';
  private levelIndex = 0;
  private dungeon!: DungeonDefinition;
  private tuning!: AiTuning;
  private map!: DungeonMap;
  private player!: PlayerController;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private agent!: MonsterAgent;
  private monsterSprite!: Phaser.GameObjects.Sprite;
  private exitSprite!: Phaser.GameObjects.Image;
  private keyPickups: KeyPickup[] = [];
  private stones: StoneProjectile[] = [];
  private habits!: HabitTracker;
  private noises!: NoiseSystem;
  private lighting!: Lighting;
  private hud!: Hud;
  private minimap!: Minimap;
  private debug!: DebugView;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keyE!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyTab!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;

  private keysCollected = 0;
  private exitOpen = false;
  private playTime = 0;
  private routeTimer = 0;
  private heartbeatTimer = 0;
  private paused = false;
  private ended = false;
  private roundRecorded = false;
  private pauseOverlay: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Game');
  }

  init(data: { difficulty?: Difficulty; levelIndex?: number }): void {
    this.difficulty = data.difficulty ?? 'normal';
    this.levelIndex = Math.max(0, Math.min(DUNGEONS.length - 1, Math.floor(data.levelIndex ?? 0)));
    this.dungeon = getDungeonAt(this.levelIndex);
    this.tuning = DIFFICULTY_TUNING[this.difficulty];
    this.keyPickups = [];
    this.stones = [];
    this.keysCollected = 0;
    this.exitOpen = false;
    this.playTime = 0;
    this.routeTimer = 0;
    this.heartbeatTimer = 0;
    this.paused = false;
    this.ended = false;
    this.roundRecorded = false;
    this.pauseOverlay = null;
  }

  create(): void {
    createTextures(this);
    this.ensureAnimations();
    this.habits = loadHabits(this.dungeon.id);
    this.map = buildDungeon(this.dungeon, Date.now());
    this.cameras.main.setBackgroundColor('#05060a');
    this.cameras.main.setBounds(0, 0, this.map.pixelWidth, this.map.pixelHeight);

    this.renderMap();
    for (const spot of this.map.hidingSpots) {
      const center = tileCenter(spot.tile);
      this.add.image(center.x, center.y, 'dh-hiding').setDepth(DEPTH.decor);
    }

    this.exitSprite = this.add
      .image(this.map.exitCenter.x, this.map.exitCenter.y, 'dh-exit-closed')
      .setDepth(DEPTH.decor);

    for (const tile of this.map.keyTiles) {
      const position = tileCenter(tile);
      const sprite = this.add.image(position.x, position.y, 'dh-key').setDepth(DEPTH.items);
      this.tweens.add({
        targets: sprite,
        y: position.y - 3,
        duration: 850,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.keyPickups.push({
        tile: { ...tile },
        position,
        sprite,
        discovered: false,
        collected: false,
      });
    }

    this.player = new PlayerController(this.map.playerStartWorld);
    this.playerSprite = this.add
      .sprite(this.player.position.x, this.player.position.y, 'dh-player')
      .setDepth(DEPTH.player);

    this.agent = new MonsterAgent({
      grid: this.map.grid,
      spawn: this.map.monsterSpawnWorld,
      tuning: this.tuning,
      habits: this.habits,
      waypoints: this.map.waypoints,
      hidingSpots: this.map.hidingSpots,
    });
    this.monsterSprite = this.add
      .sprite(this.agent.position.x, this.agent.position.y, 'dh-monster')
      .setDepth(DEPTH.monster);

    this.noises = new NoiseSystem();
    this.lighting = new Lighting(this);
    this.hud = new Hud(this, this.difficulty);
    this.hud.setKeys(0);
    this.hud.setTime(0);
    this.minimap = new Minimap(this, this.map, this.levelIndex + 1, DUNGEONS.length);
    this.debug = new DebugView(this);

    this.setupInput();

    this.cameras.main.startFollow(this.playerSprite, true, 0.12, 0.12);
    this.cameras.main.fadeIn(420, 5, 6, 10);

    sfx.unlock();
    this.input.once('pointerdown', () => sfx.unlock());
    this.input.keyboard?.once('keydown', () => sfx.unlock());

    this.time.delayedCall(700, () => {
      this.hud.toast(
        this,
        `Dungeon ${this.levelIndex + 1} — ${this.map.definition.name}: find 3 keys and escape south.`,
      );
    });
  }

  private ensureAnimations(): void {
    if (!this.anims.exists('dh-player-walk')) {
      this.anims.create({
        key: 'dh-player-walk',
        frames: [{ key: 'dh-player-step-0' }, { key: 'dh-player-step-1' }],
        frameRate: 8,
        repeat: -1,
      });
    }
    if (!this.anims.exists('dh-monster-walk')) {
      this.anims.create({
        key: 'dh-monster-walk',
        frames: [{ key: 'dh-monster-step-0' }, { key: 'dh-monster-step-1' }],
        frameRate: 6,
        repeat: -1,
      });
    }
  }

  private setupInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    this.cursors = keyboard.createCursorKeys();
    this.keyW = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyA = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyS = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyD = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyShift = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.keyE = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.keySpace = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyTab = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TAB);
    this.keyEsc = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.TAB,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.ESC,
    ]);
  }

  private renderMap(): void {
    const textureKey = `dh-map-${this.map.definition.id}`;
    if (!this.textures.exists(textureKey)) {
      const texture = this.textures.createCanvas(textureKey, this.map.pixelWidth, this.map.pixelHeight);
      if (!texture) return;
      const context = texture.getContext();
      const sources = [
        this.textures.get('dh-floor-0').getSourceImage(),
        this.textures.get('dh-floor-1').getSourceImage(),
        this.textures.get('dh-floor-2').getSourceImage(),
        this.textures.get('dh-wall').getSourceImage(),
      ] as CanvasImageSource[];
      for (let y = 0; y < this.map.grid.height; y += 1) {
        for (let x = 0; x < this.map.grid.width; x += 1) {
          const source = this.map.grid.isWalkable(x, y)
            ? sources[(x * 7 + y * 13) % 3]
            : sources[3];
          if (!source) continue;
          context.drawImage(source, x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
      texture.refresh();
    }
    this.add.image(0, 0, textureKey).setOrigin(0, 0).setDepth(DEPTH.floor);
  }

  update(_time: number, deltaMs: number): void {
    if (!this.player) return;

    if (!this.ended && Phaser.Input.Keyboard.JustDown(this.keyEsc)) {
      this.togglePause();
      return;
    }
    if (this.paused) return;
    if (this.ended) return;

    if (Phaser.Input.Keyboard.JustDown(this.keyTab)) this.debug.toggle();

    const dt = Math.min(deltaMs / 1000, 0.05);
    this.playTime += dt;
    this.player.tick(dt);

    const left = this.cursors.left.isDown || this.keyA.isDown;
    const right = this.cursors.right.isDown || this.keyD.isDown;
    const up = this.cursors.up.isDown || this.keyW.isDown;
    const down = this.cursors.down.isDown || this.keyS.isDown;
    const inputX = (right ? 1 : 0) - (left ? 1 : 0);
    const inputY = (down ? 1 : 0) - (up ? 1 : 0);
    const result = this.player.move(dt, inputX, inputY, this.keyShift.isDown, this.map.grid);

    if (result.moved && result.running && this.player.noiseTimer <= 0) {
      this.noises.emit(
        this.player.position.x,
        this.player.position.y,
        NOISE.run.radiusTiles,
        NOISE.run.strength,
        'run',
        this.playTime,
      );
      this.player.noiseTimer = NOISE.run.intervalSeconds;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keyE)) {
      this.interact();
      if (this.ended) return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keySpace)) {
      this.throwStone();
    }

    this.updateStones(dt);

    const noises = this.noises.active(this.playTime);
    const remainingKeys = this.keyPickups.filter((key) => !key.collected).map((key) => key.tile);
    const monsterBeforeX = this.agent.position.x;
    const monsterBeforeY = this.agent.position.y;
    this.agent.update(dt, {
      now: this.playTime,
      player: {
        x: this.player.position.x,
        y: this.player.position.y,
        hidden: this.player.hidden,
      },
      noises,
      remainingKeyTiles: remainingKeys,
    });
    const monsterMoved =
      Math.hypot(this.agent.position.x - monsterBeforeX, this.agent.position.y - monsterBeforeY) >
      0.2;

    this.syncSprites(result.moved, monsterMoved);
    this.lighting.update(this.player.position);
    this.hud.setTime(this.playTime);

    const monsterDistance = Math.hypot(
      this.agent.position.x - this.player.position.x,
      this.agent.position.y - this.player.position.y,
    );

    if (this.player.hidden) {
      if (
        monsterDistance <= PLAYER.flushRadius &&
        this.clearSightBetween(this.agent.position, this.player.position)
      ) {
        this.player.leaveHiding();
        this.agent.forceDiscover(
          this.player.position,
          this.playTime,
          'Flushed the player out of a hiding spot!',
        );
        sfx.flushed();
        this.hud.toast(this, 'You were found! Run!');
      }
    } else if (monsterDistance <= PLAYER.catchRadius && this.clearSightBetween(this.agent.position, this.player.position)) {
      this.endGame('caught');
      return;
    }

    for (const key of this.keyPickups) {
      if (key.collected) continue;
      const keyDistance = Math.hypot(
        key.position.x - this.player.position.x,
        key.position.y - this.player.position.y,
      );
      if (
        !key.discovered &&
        keyDistance <= MINIMAP_KEY_REVEAL_TILES * TILE_SIZE &&
        this.clearSightBetween(this.player.position, key.position)
      ) {
        key.discovered = true;
      }
      if (keyDistance <= PLAYER.keyPickupRadius) {
        this.collectKey(key);
      }
    }

    this.routeTimer -= dt;
    if (result.moved && this.routeTimer <= 0) {
      this.habits.recordRoute(worldToTile(this.player.position.x, this.player.position.y));
      this.routeTimer = ROUTE_SAMPLE_SECONDS;
    }

    this.heartbeatTimer = Math.max(0, this.heartbeatTimer - dt);
    const heartbeatRange = 7 * TILE_SIZE;
    if (monsterDistance < heartbeatRange && this.heartbeatTimer <= 0) {
      const intensity = 1 - monsterDistance / heartbeatRange;
      sfx.heartbeat(intensity);
      this.heartbeatTimer = 0.55 + intensity * 0.9;
    }

    this.updatePrompt();
    this.minimap.update({
      player: this.player.position,
      playerFacing: this.player.facing,
      playerHidden: this.player.hidden,
      keys: this.keyPickups.map((key) => ({
        tile: key.tile,
        discovered: key.discovered,
        collected: key.collected,
      })),
      exitOpen: this.exitOpen,
      monster: this.agent.position,
      monsterVisible:
        monsterDistance <= 9 * TILE_SIZE ||
        this.agent.state === 'CHASE' ||
        this.agent.state === 'INVESTIGATE' ||
        this.agent.state === 'SEARCH',
    });
    this.debug.update({
      agent: this.agent,
      grid: this.map.grid,
      noises,
      now: this.playTime,
      habits: this.habits,
      hidingSpots: this.map.hidingSpots,
    });
  }

  private syncSprites(playerMoving: boolean, monsterMoving: boolean): void {
    this.playerSprite
      .setPosition(this.player.position.x, this.player.position.y)
      .setRotation(this.player.facing + Math.PI / 2)
      .setAlpha(this.player.hidden ? 0.45 : 1);
    this.monsterSprite
      .setPosition(this.agent.position.x, this.agent.position.y)
      .setRotation(this.agent.facing + Math.PI / 2);

    if (playerMoving && !this.player.hidden) {
      if (!this.playerSprite.anims.isPlaying) this.playerSprite.play('dh-player-walk');
    } else if (this.playerSprite.anims.isPlaying) {
      this.playerSprite.stop();
      this.playerSprite.setTexture('dh-player');
    }

    if (monsterMoving) {
      if (!this.monsterSprite.anims.isPlaying) this.monsterSprite.play('dh-monster-walk');
    } else if (this.monsterSprite.anims.isPlaying) {
      this.monsterSprite.stop();
      this.monsterSprite.setTexture('dh-monster');
    }
  }

  private clearSightBetween(a: Vec2, b: Vec2): boolean {
    return hasLineOfSight(
      this.map.grid,
      a.x / TILE_SIZE,
      a.y / TILE_SIZE,
      b.x / TILE_SIZE,
      b.y / TILE_SIZE,
    );
  }

  private nearbyHidingSpot(): HidingSpot | null {
    let best: HidingSpot | null = null;
    let bestDistance = Infinity;
    for (const spot of this.map.hidingSpots) {
      const center = tileCenter(spot.tile);
      const distance = Math.hypot(
        center.x - this.player.position.x,
        center.y - this.player.position.y,
      );
      if (distance <= PLAYER.hideReach && distance < bestDistance) {
        best = spot;
        bestDistance = distance;
      }
    }
    return best;
  }

  private nearExit(): boolean {
    return (
      Math.hypot(
        this.map.exitCenter.x - this.player.position.x,
        this.map.exitCenter.y - this.player.position.y,
      ) <= PLAYER.exitReach
    );
  }

  private interact(): void {
    if (this.player.hidden) {
      this.player.leaveHiding();
      sfx.hidden();
      return;
    }

    const spot = this.nearbyHidingSpot();
    if (spot) {
      this.player.hide(spot);
      this.habits.recordHiding(spot.id);
      sfx.hidden();
      return;
    }

    if (this.nearExit()) {
      if (this.exitOpen) {
        this.endGame('escaped');
      } else {
        this.hud.toast(this, 'The exit is sealed. Find all three keys.');
      }
    }
  }

  private throwStone(): void {
    const thrown = this.player.throwStone();
    if (!thrown) return;
    const sprite = this.add
      .image(thrown.x, thrown.y, 'dh-stone')
      .setDepth(DEPTH.stone);
    this.stones.push({
      sprite,
      x: thrown.x,
      y: thrown.y,
      dirX: thrown.dirX,
      dirY: thrown.dirY,
      travelled: 0,
    });
    sfx.stoneThrow();
  }

  private updateStones(dt: number): void {
    for (let index = this.stones.length - 1; index >= 0; index -= 1) {
      const stone = this.stones[index];
      if (!stone) continue;
      const step = PLAYER.stoneSpeed * dt;
      const nextX = stone.x + stone.dirX * step;
      const nextY = stone.y + stone.dirY * step;
      const tile = worldToTile(nextX, nextY);
      stone.travelled += step;

      if (
        !this.map.grid.isWalkable(tile.x, tile.y) ||
        stone.travelled >= PLAYER.stoneMaxTiles * TILE_SIZE
      ) {
        this.landStone(stone);
        this.stones.splice(index, 1);
      } else {
        stone.x = nextX;
        stone.y = nextY;
        stone.sprite.setPosition(nextX, nextY);
      }
    }
  }

  private landStone(stone: StoneProjectile): void {
    stone.sprite.destroy();
    this.noises.emit(
      stone.x,
      stone.y,
      NOISE.stone.radiusTiles,
      NOISE.stone.strength,
      'stone',
      this.playTime,
    );
    sfx.stoneLand();
    const ripple = this.add.image(stone.x, stone.y, 'dh-ripple').setDepth(DEPTH.stone);
    this.tweens.add({
      targets: ripple,
      scale: 1.7,
      alpha: 0,
      duration: 480,
      onComplete: () => ripple.destroy(),
    });
  }

  private collectKey(key: KeyPickup): void {
    key.collected = true;
    this.tweens.killTweensOf(key.sprite);
    this.tweens.add({
      targets: key.sprite,
      scale: 1.8,
      alpha: 0,
      duration: 260,
      onComplete: () => key.sprite.destroy(),
    });
    this.keysCollected += 1;
    this.hud.setKeys(this.keysCollected);
    sfx.key(this.keysCollected);

    if (this.keysCollected >= KEY_COUNT && !this.exitOpen) {
      this.exitOpen = true;
      this.exitSprite.setTexture('dh-exit-open');
      this.hud.toast(this, 'All three keys found. The south exit is open!');
    } else {
      this.hud.toast(this, `Key collected — ${this.keysCollected}/${KEY_COUNT}`);
    }
  }

  private updatePrompt(): void {
    const spot = this.nearbyHidingSpot();
    const nearExit = this.nearExit();
    let prompt = '';
    if (this.player.hidden) {
      prompt = 'HIDDEN — press E to leave the hiding spot';
    } else if (nearExit && this.exitOpen) {
      prompt = 'Press E to escape through the open exit!';
    } else if (nearExit) {
      prompt = `The exit is sealed — collect all keys (${this.keysCollected}/${KEY_COUNT})`;
    } else if (spot) {
      prompt = 'Press E to hide in the shadows';
    } else {
      prompt = `Keys ${this.keysCollected}/${KEY_COUNT} · Space throws a noisy stone`;
    }
    this.hud.setPrompt(prompt);
    this.hud.setHidden(this.player.hidden);
  }

  private endGame(result: 'caught' | 'escaped'): void {
    if (this.ended) return;
    this.ended = true;
    this.recordRound();
    this.hud.setPrompt('');
    if (this.debug.isVisible) this.debug.toggle();
    if (result === 'caught') {
      sfx.caught();
      this.cameras.main.shake(220, 0.006);
      this.cameras.main.flash(220, 90, 0, 0);
    } else {
      sfx.win();
    }
    this.time.delayedCall(result === 'caught' ? 280 : 160, () => {
      this.showEndOverlay(result);
    });
  }

  private recordRound(): void {
    if (this.roundRecorded) return;
    this.roundRecorded = true;
    this.habits.endRound();
    saveHabits(this.map.definition.id, this.habits);
  }

  private togglePause(): void {
    if (this.ended) return;
    this.paused = !this.paused;
    if (this.paused) {
      sfx.pause();
      this.openPauseMenu();
    } else {
      this.pauseOverlay?.destroy();
      this.pauseOverlay = null;
      this.cameras.main.startFollow(this.playerSprite, true, 0.12, 0.12);
    }
  }

  private createModalShell(
    title: string,
    subtitle: string,
    panelHeight: number,
    titleColor = '#e9fbff',
  ): { container: Phaser.GameObjects.Container; top: number } {
    const camera = this.cameras.main;
    camera.stopFollow();
    const container = this.add
      .container(Math.round(camera.scrollX), Math.round(camera.scrollY))
      .setDepth(DEPTH.overlay);
    const shade = this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x02050a, 0.88)
      .setOrigin(0, 0);
    const centerY = GAME_HEIGHT / 2;
    const panel = this.add
      .rectangle(GAME_WIDTH / 2, centerY, 530, panelHeight, 0x070d14, 0.985)
      .setStrokeStyle(1, 0x2c485b, 1);
    const titleText = this.add
      .text(GAME_WIDTH / 2, centerY - panelHeight / 2 + 30, title, {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: 'bold',
        color: titleColor,
      })
      .setOrigin(0.5, 0);
    const subtitleText = this.add
      .text(GAME_WIDTH / 2, centerY - panelHeight / 2 + 72, subtitle, {
        fontFamily: FONT,
        fontSize: '13px',
        color: '#849bac',
        align: 'center',
      })
      .setOrigin(0.5, 0);
    container.add([shade, panel, titleText, subtitleText]);
    return { container, top: centerY - panelHeight / 2 + 100 };
  }

  private addModalButton(
    container: Phaser.GameObjects.Container,
    y: number,
    label: string,
    onClick: () => void,
  ): void {
    const button = makeButton(this, {
      x: GAME_WIDTH / 2,
      y,
      width: 320,
      height: 42,
      label,
      fontSize: 15,
      onClick,
    });
    container.add(button.container);
  }

  private openPauseMenu(): void {
    const { container, top } = this.createModalShell(
      'PAUSED',
      `${this.map.definition.name} — the dungeon holds its breath. The monster is still learning.`,
      440,
    );
    const note = this.add
      .text(
        GAME_WIDTH / 2,
        top,
        `Time ${formatTime(this.playTime)}  ·  Keys ${this.keysCollected}/${KEY_COUNT}  ·  ${DIFFICULTY_INFO[this.difficulty].label}`,
        {
          fontFamily: FONT,
          fontSize: '13px',
          color: '#a8c1d0',
        },
      )
      .setOrigin(0.5, 0);
    container.add(note);

    const status = this.add
      .text(GAME_WIDTH / 2, top + 236, '', {
        fontFamily: FONT,
        fontSize: '12px',
        color: '#9dffd0',
        align: 'center',
        wordWrap: { width: 430 },
      })
      .setOrigin(0.5, 0);
    container.add(status);

    const close = (): void => {
      this.pauseOverlay?.destroy();
      this.pauseOverlay = null;
      this.paused = false;
      this.cameras.main.startFollow(this.playerSprite, true, 0.12, 0.12);
    };

    const entries: Array<{ label: string; onClick: () => void }> = [
      { label: 'RESUME', onClick: close },
      {
        label: 'RESTART ROUND',
        onClick: () => {
          close();
          this.recordRound();
          this.scene.restart({ difficulty: this.difficulty, levelIndex: this.levelIndex });
        },
      },
      {
        label: 'RESET THIS DUNGEON MEMORY',
        onClick: () => {
          resetStoredHabits(this.map.definition.id);
          this.habits.reset();
          this.agent.resetLearnedMemory();
          status.setText('Memory cleared for this dungeon: habits and heat wiped.');
          sfx.hidden();
        },
      },
      {
        label: 'MAIN MENU',
        onClick: () => {
          close();
          this.recordRound();
          this.scene.start('Menu');
        },
      },
    ];

    entries.forEach((entry, index) => {
      this.addModalButton(container, top + 34 + index * 52, entry.label, entry.onClick);
    });

    this.pauseOverlay = container;
  }

  private showEndOverlay(result: 'caught' | 'escaped'): void {
    if (!this.scene.isActive()) return;
    const escaped = result === 'escaped';
    const hasNext = this.levelIndex + 1 < DUNGEONS.length;
    const { container, top } = this.createModalShell(
      escaped ? 'YOU ESCAPED' : 'CAUGHT',
      escaped
        ? hasNext
          ? `${this.map.definition.name} is behind you. The next dungeon is waiting.`
          : 'You escaped the Lair. The whole dungeon remembers your route.'
        : `The hunter found you in ${this.map.definition.name}. It will remember this route.`,
      340,
      escaped ? '#9dffd0' : '#ff6675',
    );

    const details = this.add
      .text(
        GAME_WIDTH / 2,
        top,
        `${this.levelIndex + 1}/${DUNGEONS.length} · ${this.map.definition.name}   ·   Time ${formatTime(
          this.playTime,
        )}   ·   Keys ${this.keysCollected}/${KEY_COUNT}   ·   ${
          DIFFICULTY_INFO[this.difficulty].label
        }`,
        {
          fontFamily: FONT,
          fontSize: '13px',
          color: '#cfe9f2',
        },
      )
      .setOrigin(0.5, 0);
    const learned = this.add
      .text(
        GAME_WIDTH / 2,
        top + 30,
        `Monster experience: ${this.habits.rounds} round${
          this.habits.rounds === 1 ? '' : 's'
        } remembered in this dungeon.`,
        {
          fontFamily: FONT,
          fontSize: '12px',
          color: '#7fbda0',
        },
      )
      .setOrigin(0.5, 0);
    container.add([details, learned]);

    const primaryLabel = escaped ? (hasNext ? 'NEXT DUNGEON' : 'NEW CAMPAIGN') : 'TRY AGAIN';
    const primaryLevel = escaped ? (hasNext ? this.levelIndex + 1 : 0) : this.levelIndex;

    this.addModalButton(container, top + 78, primaryLabel, () => {
      this.scene.restart({ difficulty: this.difficulty, levelIndex: primaryLevel });
    });
    this.addModalButton(container, top + 134, 'MAIN MENU', () => {
      this.scene.start('Menu');
    });
  }
}
