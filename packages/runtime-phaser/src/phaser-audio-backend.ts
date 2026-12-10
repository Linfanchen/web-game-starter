import type { AudioPort } from '@wgs/contracts';

export interface PhaserSoundLike {
  once(event: string, listener: () => void): this;
  play(config?: { volume?: number; loop?: boolean }): boolean;
  stop(): this;
  destroy(): void;
}

export interface PhaserSoundManagerLike {
  add(key: string): PhaserSoundLike;
  setVolume(volume: number): void;
}

/** Uses a Scene's SoundManager; the Scene/Runtime remains the owner of the manager itself. */
export class PhaserAudioBackend implements AudioPort {
  private readonly voices = new Map<string, PhaserSoundLike>();
  private nextId = 1;
  private disposed = false;

  constructor(private readonly soundManager: PhaserSoundManagerLike) {}

  play(soundId: string, options: { volume?: number; loop?: boolean } = {}): string | null {
    this.assertActive();
    if (!soundId.trim()) throw new Error('soundId cannot be empty.');
    const voice = this.soundManager.add(soundId);
    const id = `phaser-voice-${this.nextId++}`;
    this.voices.set(id, voice);
    voice.once('complete', () => this.release(id));
    const started = voice.play({
      volume: this.normalizeVolume(options.volume ?? 1),
      loop: options.loop ?? false,
    });
    if (!started) {
      this.release(id);
      return null;
    }
    return id;
  }

  stop(instanceId: string): void {
    this.assertActive();
    const voice = this.voices.get(instanceId);
    if (!voice) return;
    voice.stop();
    this.release(instanceId);
  }

  stopAll(): void {
    if (this.disposed) return;
    for (const id of [...this.voices.keys()]) this.stop(id);
  }

  setMasterVolume(volume: number): void {
    this.assertActive();
    this.soundManager.setVolume(this.normalizeVolume(volume));
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.stopAll();
    this.disposed = true;
  }

  private release(id: string): void {
    const voice = this.voices.get(id);
    if (!voice) return;
    this.voices.delete(id);
    voice.destroy();
  }

  private normalizeVolume(value: number): number {
    if (!Number.isFinite(value)) throw new Error('Volume must be finite.');
    return Math.min(1, Math.max(0, value));
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('PhaserAudioBackend has been disposed.');
  }
}

export function createPhaserAudioBackend(scene: {
  readonly sound: PhaserSoundManagerLike;
}): PhaserAudioBackend {
  return new PhaserAudioBackend(scene.sound);
}
