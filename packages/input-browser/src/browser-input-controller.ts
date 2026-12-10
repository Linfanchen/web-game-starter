import { InputManager, type InputManagerOptions } from '@wgs/input';
import type { InputFrameSnapshot } from '@wgs/contracts';
import { GamepadInputAdapter, type GamepadInputAdapterOptions } from './gamepad-input-adapter.js';
import {
  KeyboardInputAdapter,
  type KeyboardInputAdapterOptions,
} from './keyboard-input-adapter.js';
import {
  PointerInputAdapter,
  TouchInputAdapter,
  type PointerActionAdapterOptions,
} from './pointer-action-adapter.js';

export interface BrowserInputControllerOptions {
  readonly input?: InputManagerOptions;
  readonly keyboard?:
    false | (Omit<KeyboardInputAdapterOptions, 'target'> & { readonly target?: Window });
  readonly pointer?: Omit<PointerActionAdapterOptions, 'pointerType'>;
  readonly touch?: Omit<PointerActionAdapterOptions, 'pointerType'>;
  readonly gamepad?: false | GamepadInputAdapterOptions;
}

/** Owns browser adapters and publishes ordered effective transitions once per render frame. */
export class BrowserInputController {
  readonly manager: InputManager;
  private readonly keyboard?: KeyboardInputAdapter;
  private readonly pointer?: PointerInputAdapter;
  private readonly touch?: TouchInputAdapter;
  private readonly gamepad?: GamepadInputAdapter;
  private disposed = false;

  constructor(options: BrowserInputControllerOptions = {}) {
    this.manager = new InputManager(options.input);
    if (options.keyboard !== false)
      this.keyboard = new KeyboardInputAdapter(this.manager, options.keyboard ?? {});
    if (options.pointer) this.pointer = new PointerInputAdapter(this.manager, options.pointer);
    if (options.touch) this.touch = new TouchInputAdapter(this.manager, options.touch);
    if (options.gamepad !== false)
      this.gamepad = new GamepadInputAdapter(this.manager, options.gamepad ?? {});
  }

  advanceFrame(): InputFrameSnapshot {
    this.assertActive();
    this.gamepad?.poll();
    this.manager.advanceFrame();
    return this.manager.poll();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    // End collection first: removing held sources during shutdown must not overflow a dying buffer.
    this.manager.dispose();
    const errors: unknown[] = [];
    for (const adapter of [this.keyboard, this.pointer, this.touch, this.gamepad]) {
      try {
        adapter?.dispose();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw new AggregateError(errors, 'Browser input cleanup failed.');
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('BrowserInputController has been disposed.');
  }
}
