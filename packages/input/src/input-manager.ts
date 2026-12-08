import type { InputPort, InputSnapshot } from '@wgs/contracts';

/**
 * Merges action states from multiple physical/logical input sources.
 * Call advanceFrame() once per frame before polling the snapshot.
 */
export class InputManager implements InputPort {
  private readonly sources = new Map<string, Map<string, boolean>>();
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  private disposed = false;

  setActionState(sourceId: string, action: string, isDown: boolean): void {
    this.assertActive();
    this.validateId(sourceId, 'sourceId');
    this.validateId(action, 'action');

    const source = this.sources.get(sourceId) ?? new Map<string, boolean>();
    if (isDown) source.set(action, true);
    else source.delete(action);

    if (source.size === 0) this.sources.delete(sourceId);
    else this.sources.set(sourceId, source);
  }

  removeSource(sourceId: string): boolean {
    this.assertActive();
    return this.sources.delete(sourceId);
  }

  advanceFrame(): void {
    this.assertActive();
    const nextDown = new Set<string>();
    for (const source of this.sources.values()) {
      for (const [action, isDown] of source) {
        if (isDown) nextDown.add(action);
      }
    }

    this.pressed = new Set([...nextDown].filter((action) => !this.down.has(action)));
    this.released = new Set([...this.down].filter((action) => !nextDown.has(action)));
    this.down = nextDown;
  }

  poll(): InputSnapshot {
    this.assertActive();
    const down = new Set(this.down);
    const pressed = new Set(this.pressed);
    const released = new Set(this.released);
    return {
      isDown: (action) => down.has(action),
      wasPressed: (action) => pressed.has(action),
      wasReleased: (action) => released.has(action),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sources.clear();
    this.down.clear();
    this.pressed.clear();
    this.released.clear();
  }

  private validateId(value: string, name: string): void {
    if (!value.trim()) throw new Error(`${name} cannot be empty.`);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('InputManager has been disposed.');
  }
}
