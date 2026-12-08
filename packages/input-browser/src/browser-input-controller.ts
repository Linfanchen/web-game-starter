import { InputManager } from '@wgs/input';
import type { InputSnapshot } from '@wgs/contracts';
import { GamepadInputAdapter, type GamepadInputAdapterOptions } from './gamepad-input-adapter.js';
import { KeyboardInputAdapter, type KeyboardInputAdapterOptions } from './keyboard-input-adapter.js';
import { PointerInputAdapter, TouchInputAdapter, type PointerActionAdapterOptions } from './pointer-action-adapter.js';

export interface BrowserInputControllerOptions {
  readonly keyboard?: false | Omit<KeyboardInputAdapterOptions, 'target'> & { readonly target?: Window };
  readonly pointer?: Omit<PointerActionAdapterOptions, 'pointerType'>;
  readonly touch?: Omit<PointerActionAdapterOptions, 'pointerType'>;
  readonly gamepad?: false | GamepadInputAdapterOptions;
}

/** Owns browser input adapters and provides one deterministic input-frame boundary. */
export class BrowserInputController {
  readonly manager: InputManager;
  private readonly keyboard?: KeyboardInputAdapter;
  private readonly pointer?: PointerInputAdapter;
  private readonly touch?: TouchInputAdapter;
  private readonly gamepad?: GamepadInputAdapter;
  private disposed = false;

  constructor(options: BrowserInputControllerOptions = {}) {
    this.manager = new InputManager();
    if (options.keyboard !== false) this.keyboard = new KeyboardInputAdapter(this.manager, options.keyboard ?? {});
    if (options.pointer) this.pointer = new PointerInputAdapter(this.manager, options.pointer);
    if (options.touch) this.touch = new TouchInputAdapter(this.manager, options.touch);
    if (options.gamepad !== false) this.gamepad = new GamepadInputAdapter(this.manager, options.gamepad ?? {});
  }

  advanceFrame(): InputSnapshot {
    this.assertActive();
    this.gamepad?.poll();
    this.manager.advanceFrame();
    return this.manager.poll();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.keyboard?.dispose();
    this.pointer?.dispose();
    this.touch?.dispose();
    this.gamepad?.dispose();
    this.manager.dispose();
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('BrowserInputController has been disposed.');
  }
}
