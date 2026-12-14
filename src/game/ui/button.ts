import Phaser from 'phaser';

export interface ButtonOptions {
  x: number;
  y: number;
  width?: number;
  height?: number;
  label: string;
  onClick: () => void;
  fontSize?: number;
  accent?: number;
}

export interface UiButton {
  container: Phaser.GameObjects.Container;
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  setSelected: (selected: boolean) => void;
}

export function makeButton(scene: Phaser.Scene, options: ButtonOptions): UiButton {
  const width = options.width ?? 220;
  const height = options.height ?? 44;
  const accent = options.accent ?? 0x6ee7ff;
  const container = scene.add.container(options.x, options.y);
  const rect = scene.add
    .rectangle(0, 0, width, height, 0x18202b, 0.96)
    .setStrokeStyle(1, 0x435063, 1)
    .setInteractive({ useHandCursor: true });
  const label = scene.add
    .text(0, 0, options.label, {
      fontFamily: 'ui-monospace, Consolas, monospace',
      fontSize: `${options.fontSize ?? 17}px`,
      color: '#cfe9f2',
    })
    .setOrigin(0.5);

  let selected = false;
  let hovered = false;

  const paint = (): void => {
    if (selected) {
      rect.setFillStyle(0x0f3542, 1);
      rect.setStrokeStyle(2, accent, 1);
      label.setColor('#d9fbff');
    } else if (hovered) {
      rect.setFillStyle(0x233244, 1);
      rect.setStrokeStyle(1, 0x7f95ad, 1);
      label.setColor('#eaf7ff');
    } else {
      rect.setFillStyle(0x18202b, 0.96);
      rect.setStrokeStyle(1, 0x435063, 1);
      label.setColor('#cfe9f2');
    }
  };

  rect.on('pointerover', () => {
    hovered = true;
    paint();
  });
  rect.on('pointerout', () => {
    hovered = false;
    paint();
  });
  rect.on('pointerdown', (pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
    event?.stopPropagation();
    void pointer;
    options.onClick();
  });

  container.add([rect, label]);
  return {
    container,
    rect,
    label,
    setSelected: (value: boolean) => {
      selected = value;
      paint();
    },
  };
}
