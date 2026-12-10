export type ScheduledTaskId = number;
export type ScheduledCallback = () => void;

interface ScheduledTask {
  readonly id: ScheduledTaskId;
  readonly callback: ScheduledCallback;
  readonly intervalSeconds: number;
  dueAt: number;
}

export interface SchedulerOptions {
  readonly maxCallbacksPerUpdate?: number;
}

/** Deterministic simulation-time scheduler. It never uses browser timers. */
export class GameScheduler {
  private readonly tasks = new Map<ScheduledTaskId, ScheduledTask>();
  private readonly maxCallbacksPerUpdate: number;
  private currentTime = 0;
  private nextId = 1;

  constructor(options: SchedulerOptions = {}) {
    this.maxCallbacksPerUpdate = options.maxCallbacksPerUpdate ?? 100;
    if (!Number.isInteger(this.maxCallbacksPerUpdate) || this.maxCallbacksPerUpdate < 1) {
      throw new Error('maxCallbacksPerUpdate must be a positive integer.');
    }
  }

  scheduleOnce(delaySeconds: number, callback: ScheduledCallback): ScheduledTaskId {
    return this.schedule(delaySeconds, 0, callback);
  }

  scheduleRepeating(
    intervalSeconds: number,
    callback: ScheduledCallback,
    initialDelaySeconds = intervalSeconds,
  ): ScheduledTaskId {
    if (!Number.isFinite(intervalSeconds) || intervalSeconds <= 0) {
      throw new Error('intervalSeconds must be a finite number greater than zero.');
    }
    return this.schedule(initialDelaySeconds, intervalSeconds, callback);
  }

  cancel(id: ScheduledTaskId): boolean {
    return this.tasks.delete(id);
  }

  update(deltaSeconds: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
      throw new Error('deltaSeconds must be a finite non-negative number.');
    }
    this.currentTime += deltaSeconds;

    let callbacksRun = 0;
    const dueTasks = [...this.tasks.values()]
      .filter((task) => task.dueAt <= this.currentTime)
      .sort((left, right) => left.dueAt - right.dueAt || left.id - right.id);

    for (const task of dueTasks) {
      if (!this.tasks.has(task.id)) continue;
      if (callbacksRun >= this.maxCallbacksPerUpdate) break;
      callbacksRun += 1;

      if (task.intervalSeconds === 0) this.tasks.delete(task.id);
      else {
        // Skip missed intervals rather than creating an unbounded catch-up loop.
        const missed = Math.floor((this.currentTime - task.dueAt) / task.intervalSeconds) + 1;
        task.dueAt += missed * task.intervalSeconds;
      }
      task.callback();
    }
  }

  clear(): void {
    this.tasks.clear();
  }

  get pendingCount(): number {
    return this.tasks.size;
  }

  get elapsedSeconds(): number {
    return this.currentTime;
  }

  private schedule(
    delaySeconds: number,
    intervalSeconds: number,
    callback: ScheduledCallback,
  ): ScheduledTaskId {
    if (!Number.isFinite(delaySeconds) || delaySeconds < 0) {
      throw new Error('delaySeconds must be a finite non-negative number.');
    }
    const id = this.nextId++;
    this.tasks.set(id, {
      id,
      callback,
      intervalSeconds,
      dueAt: this.currentTime + delaySeconds,
    });
    return id;
  }
}
