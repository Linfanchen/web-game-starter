import type { InputManager } from '@wgs/input';

export const DEFAULT_KEY_ACTIONS: Readonly<Record<string, string>> = Object.freeze({
  ArrowUp: 'move.up',
  KeyW: 'move.up',
  ArrowDown: 'move.down',
  KeyS: 'move.down',
  ArrowLeft: 'move.left',
  KeyA: 'move.left',
  ArrowRight: 'move.right',
  KeyD: 'move.right',
  Space: 'confirm',
  Enter: 'confirm',
  Escape: 'pause',
});

export interface KeyboardInputAdapterOptions {
  readonly target?: Window;
  readonly sourceId?: string;
  readonly keyActions?: Readonly<Record<string, string>>;
  readonly preventDefault?: readonly string[];
}

export class KeyboardInputAdapter {
  private readonly target: Window;
  private readonly sourceId: string;
  private readonly keyActions: Readonly<Record<string, string>>;
  private readonly preventDefault: Set<string>;
  private readonly pressed = new Set<string>();
  private disposed = false;

  constructor(
    private readonly input: InputManager,
    options: KeyboardInputAdapterOptions = {},
  ) {
    this.target = options.target ?? window;
    this.sourceId = options.sourceId ?? 'keyboard';
    this.keyActions = options.keyActions ?? DEFAULT_KEY_ACTIONS;
    this.preventDefault = new Set(
      options.preventDefault ?? ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'],
    );
    this.target.addEventListener('keydown', this.onKeyDown);
    this.target.addEventListener('keyup', this.onKeyUp);
    this.target.addEventListener('blur', this.onBlur);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.input.removeSource(this.sourceId);
    this.pressed.clear();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed || this.isEditableTarget(event.target)) return;
    const action = this.keyActions[event.code];
    if (!action) return;
    if (this.preventDefault.has(event.code)) event.preventDefault();
    if (event.repeat || this.pressed.has(event.code)) return;
    this.pressed.add(event.code);
    this.syncAction(action);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const action = this.keyActions[event.code];
    if (!action || !this.pressed.delete(event.code)) return;
    this.syncAction(action);
  };

  private syncAction(action: string): void {
    const isDown = [...this.pressed].some((code) => this.keyActions[code] === action);
    this.input.setActionState(this.sourceId, action, isDown);
  }

  private readonly onBlur = (): void => {
    this.pressed.clear();
    this.input.removeSource(this.sourceId);
  };

  private isEditableTarget(target: EventTarget | null): boolean {
    if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
  }
}
