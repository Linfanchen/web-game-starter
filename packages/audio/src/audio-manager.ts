import type { AudioPort } from '@wgs/contracts';

/** Engine-independent audio policy layer around a concrete audio backend. */
export class AudioManager implements AudioPort {
  private readonly soundVolumes = new Map<string, number>();
  private masterVolume = 1;
  private muted = false;
  private disposed = false;
  private disposeOperation?: Promise<void>;

  constructor(private readonly backend: AudioPort) {}

  play(soundId: string, options?: { volume?: number; loop?: boolean }): string | null {
    this.assertActive();
    if (!soundId.trim()) throw new Error('soundId cannot be empty.');
    const requestedVolume = this.normalizeVolume(options?.volume ?? 1);
    const soundVolume = this.soundVolumes.get(soundId) ?? 1;
    return this.backend.play(soundId, {
      ...options,
      volume: requestedVolume * soundVolume,
    });
  }

  stop(instanceId: string): void {
    this.assertActive();
    this.backend.stop(instanceId);
  }

  stopAll(): void {
    if (this.disposed) return;
    this.backend.stopAll();
  }

  setMasterVolume(volume: number): void {
    this.assertActive();
    this.masterVolume = this.normalizeVolume(volume);
    this.backend.setMasterVolume(this.muted ? 0 : this.masterVolume);
  }

  setSoundVolume(soundId: string, volume: number): void {
    this.assertActive();
    if (!soundId.trim()) throw new Error('soundId cannot be empty.');
    this.soundVolumes.set(soundId, this.normalizeVolume(volume));
  }

  /** Delegates named bus control when the selected backend supports it. */
  setBusVolume(busId: string, volume: number): void {
    this.assertActive();
    if (!busId.trim()) throw new Error('busId cannot be empty.');
    const backend = this.backend as AudioPort & {
      setBusVolume?: (id: string, value: number) => void;
    };
    if (!backend.setBusVolume)
      throw new Error('The configured audio backend does not support named buses.');
    backend.setBusVolume(busId, this.normalizeVolume(volume));
  }

  setMuted(muted: boolean): void {
    this.assertActive();
    this.muted = muted;
    this.backend.setMasterVolume(this.muted ? 0 : this.masterVolume);
  }

  dispose(): Promise<void> {
    if (this.disposeOperation) return this.disposeOperation;
    if (this.disposed) return Promise.resolve();
    this.disposed = true;
    const operation = this.disposeBackend();
    this.disposeOperation = operation;
    return operation;
  }

  private async disposeBackend(): Promise<void> {
    const errors: unknown[] = [];
    try {
      this.backend.stopAll();
    } catch (error) {
      errors.push(error);
    }
    try {
      await this.backend.dispose();
    } catch (error) {
      errors.push(error);
    }
    this.soundVolumes.clear();
    if (errors.length > 0) throw new AggregateError(errors, 'Audio backend disposal failed.');
  }

  private normalizeVolume(volume: number): number {
    if (!Number.isFinite(volume)) throw new Error('Volume must be a finite number.');
    return Math.min(1, Math.max(0, volume));
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('AudioManager has been disposed.');
  }
}
