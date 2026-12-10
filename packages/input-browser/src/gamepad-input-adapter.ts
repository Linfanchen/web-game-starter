import type { InputManager } from '@wgs/input';

export interface GamepadInputAdapterOptions {
  readonly getGamepads?: () => ArrayLike<Gamepad | null>;
  readonly axisThreshold?: number;
  readonly sourcePrefix?: string;
  readonly buttonActions?: Readonly<Record<number, string>>;
}

const DEFAULT_BUTTON_ACTIONS: Readonly<Record<number, string>> = Object.freeze({
  0: 'confirm',
  1: 'cancel',
  9: 'pause',
  12: 'move.up',
  13: 'move.down',
  14: 'move.left',
  15: 'move.right',
});

/** Poll once at the input-frame boundary; no background timer is created. */
export class GamepadInputAdapter {
  private readonly sourcePrefix: string;
  private readonly threshold: number;
  private readonly buttonActions: Readonly<Record<number, string>>;
  private readonly getGamepads: () => ArrayLike<Gamepad | null>;
  private readonly knownPads = new Set<number>();
  private disposed = false;

  constructor(
    private readonly input: InputManager,
    options: GamepadInputAdapterOptions = {},
  ) {
    this.sourcePrefix = options.sourcePrefix ?? 'gamepad';
    this.threshold = options.axisThreshold ?? 0.35;
    if (!Number.isFinite(this.threshold) || this.threshold <= 0 || this.threshold >= 1) {
      throw new Error('Gamepad axisThreshold must be greater than zero and less than one.');
    }
    this.buttonActions = options.buttonActions ?? DEFAULT_BUTTON_ACTIONS;
    this.getGamepads =
      options.getGamepads ??
      (() => (typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : []));
  }

  poll(): void {
    if (this.disposed) return;
    const active = new Set<number>();
    for (const gamepad of Array.from(this.getGamepads())) {
      if (!gamepad || !gamepad.connected) continue;
      active.add(gamepad.index);
      const sourceId = `${this.sourcePrefix}:${gamepad.index}`;
      const actions = new Map<string, boolean>();
      const merge = (action: string, isDown: boolean) =>
        actions.set(action, (actions.get(action) ?? false) || isDown);
      for (const [buttonIndex, action] of Object.entries(this.buttonActions)) {
        merge(action, gamepad.buttons[Number(buttonIndex)]?.pressed ?? false);
      }
      const x = gamepad.axes[0] ?? 0;
      const y = gamepad.axes[1] ?? 0;
      merge('move.left', x < -this.threshold || (gamepad.buttons[14]?.pressed ?? false));
      merge('move.right', x > this.threshold || (gamepad.buttons[15]?.pressed ?? false));
      merge('move.up', y < -this.threshold || (gamepad.buttons[12]?.pressed ?? false));
      merge('move.down', y > this.threshold || (gamepad.buttons[13]?.pressed ?? false));
      for (const [action, isDown] of actions) this.input.setActionState(sourceId, action, isDown);
    }
    for (const index of this.knownPads) {
      if (!active.has(index)) this.input.removeSource(`${this.sourcePrefix}:${index}`);
    }
    this.knownPads.clear();
    for (const index of active) this.knownPads.add(index);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const index of this.knownPads) this.input.removeSource(`${this.sourcePrefix}:${index}`);
    this.knownPads.clear();
  }
}
