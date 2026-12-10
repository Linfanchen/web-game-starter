import type { InputManager } from '@wgs/input';

export interface PointerActionAdapterOptions {
  readonly target: HTMLElement;
  readonly sourcePrefix?: string;
  readonly pointerType?: 'mouse' | 'touch' | 'pen' | 'any';
  readonly selector?: string;
}

/** Maps elements carrying data-wgs-action="action.name" to pointer/touch actions. */
export class PointerActionAdapter {
  private readonly sourcePrefix: string;
  private readonly selector: string;
  private readonly activePointers = new Set<number>();
  private disposed = false;

  constructor(
    private readonly input: InputManager,
    private readonly options: PointerActionAdapterOptions,
  ) {
    this.sourcePrefix = options.sourcePrefix ?? 'pointer';
    this.selector = options.selector ?? '[data-wgs-action]';
    options.target.addEventListener('pointerdown', this.onPointerDown);
    options.target.addEventListener('pointerup', this.onPointerEnd);
    options.target.addEventListener('pointercancel', this.onPointerEnd);
    options.target.addEventListener('lostpointercapture', this.onPointerEnd);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const target = this.options.target;
    target.removeEventListener('pointerdown', this.onPointerDown);
    target.removeEventListener('pointerup', this.onPointerEnd);
    target.removeEventListener('pointercancel', this.onPointerEnd);
    target.removeEventListener('lostpointercapture', this.onPointerEnd);
    for (const pointerId of this.activePointers)
      this.input.removeSource(`${this.sourcePrefix}:${pointerId}`);
    this.activePointers.clear();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.disposed || !this.acceptsPointer(event)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const actionElement = target.closest<HTMLElement>(this.selector);
    if (!actionElement || !this.options.target.contains(actionElement)) return;
    const action = actionElement.dataset.wgsAction;
    if (!action) return;
    event.preventDefault();
    const sourceId = `${this.sourcePrefix}:${event.pointerId}`;
    this.input.setActionState(sourceId, action, true);
    this.activePointers.add(event.pointerId);
    try {
      actionElement.setPointerCapture(event.pointerId);
    } catch {
      /* capture is not available in every embedded surface */
    }
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (!this.activePointers.delete(event.pointerId)) return;
    this.input.removeSource(`${this.sourcePrefix}:${event.pointerId}`);
  };

  private acceptsPointer(event: PointerEvent): boolean {
    const expected = this.options.pointerType ?? 'any';
    return expected === 'any' || event.pointerType === expected;
  }
}

export class PointerInputAdapter extends PointerActionAdapter {
  constructor(input: InputManager, options: Omit<PointerActionAdapterOptions, 'pointerType'>) {
    super(input, {
      ...options,
      pointerType: 'mouse',
      sourcePrefix: options.sourcePrefix ?? 'mouse',
    });
  }
}

export class TouchInputAdapter extends PointerActionAdapter {
  constructor(input: InputManager, options: Omit<PointerActionAdapterOptions, 'pointerType'>) {
    super(input, {
      ...options,
      pointerType: 'touch',
      sourcePrefix: options.sourcePrefix ?? 'touch',
    });
  }
}
