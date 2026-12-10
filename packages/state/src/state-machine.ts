export interface StateContext<TState extends string> {
  readonly from: TState | null;
  readonly to: TState;
}

export interface StateDefinition<TState extends string> {
  readonly onEnter?: (context: StateContext<TState>) => void;
  readonly onUpdate?: (deltaSeconds: number) => void;
  readonly onExit?: (context: StateContext<TState>) => void;
}

export interface StateMachineOptions<TState extends string> {
  readonly initial: TState;
  readonly states: Readonly<Record<TState, StateDefinition<TState>>>;
  readonly transitions?: Readonly<Partial<Record<TState, readonly TState[]>>>;
}

/** Small synchronous state machine for deterministic gameplay and UI flows. */
export class StateMachine<TState extends string> {
  private current: TState;
  private transitioning = false;

  constructor(private readonly options: StateMachineOptions<TState>) {
    if (!options.states[options.initial]) {
      throw new Error(`Initial state "${options.initial}" is not defined.`);
    }
    if (options.transitions) {
      const transitions = options.transitions;
      for (const from of Object.keys(transitions) as TState[]) {
        const destinations = transitions[from] ?? [];
        if (!options.states[from]) {
          throw new Error(`Transition source state "${from}" is not defined.`);
        }
        if (new Set(destinations).size !== destinations.length) {
          throw new Error(`State "${from}" contains duplicate transition targets.`);
        }
        for (const destination of destinations) {
          if (!options.states[destination]) {
            throw new Error(`Transition target state "${destination}" is not defined.`);
          }
        }
      }
    }
    this.current = options.initial;
    options.states[options.initial].onEnter?.({ from: null, to: options.initial });
  }

  get state(): TState {
    return this.current;
  }

  canTransition(next: TState): boolean {
    if (next === this.current) return true;
    const allowed = this.options.transitions?.[this.current];
    return allowed === undefined ? Boolean(this.options.states[next]) : allowed.includes(next);
  }

  transition(next: TState): void {
    if (this.transitioning) throw new Error('Nested state transitions are not allowed.');
    if (next === this.current) return;
    if (!this.options.states[next]) throw new Error(`State "${next}" is not defined.`);
    if (!this.canTransition(next)) {
      throw new Error(`Transition from "${this.current}" to "${next}" is not allowed.`);
    }

    const previous = this.current;
    const context = { from: previous, to: next };
    let previousExited = false;
    let targetEnterStarted = false;
    this.transitioning = true;
    try {
      this.options.states[previous].onExit?.(context);
      previousExited = true;
      this.current = next;
      targetEnterStarted = true;
      this.options.states[next].onEnter?.(context);
    } catch (transitionError) {
      const rollbackErrors: unknown[] = [];
      if (targetEnterStarted) {
        try {
          this.options.states[next].onExit?.(context);
        } catch (error) {
          rollbackErrors.push(error);
        }
      }
      this.current = previous;
      if (previousExited) {
        try {
          this.options.states[previous].onEnter?.({ from: next, to: previous });
        } catch (error) {
          rollbackErrors.push(error);
        }
      }
      if (rollbackErrors.length > 0) {
        throw new AggregateError(
          [transitionError, ...rollbackErrors],
          'State transition failed and rollback reported errors.',
        );
      }
      throw transitionError;
    } finally {
      this.transitioning = false;
    }
  }

  update(deltaSeconds: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
      throw new Error('deltaSeconds must be a finite non-negative number.');
    }
    this.options.states[this.current].onUpdate?.(deltaSeconds);
  }
}
