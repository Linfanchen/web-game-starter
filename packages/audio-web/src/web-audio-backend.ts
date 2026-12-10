import type { AudioPort } from '@wgs/contracts';

interface RegisteredSound {
  readonly buffer: AudioBuffer;
  readonly busId: string;
}

interface ActiveVoice {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

export interface WebAudioBackendOptions {
  readonly context?: AudioContext;
  readonly contextFactory?: () => AudioContext;
  /** When an existing context is injected, it is not closed unless this is true. */
  readonly closeInjectedContext?: boolean;
}

/** Browser WebAudio backend with explicit user-gesture unlock and named volume buses. */
export class WebAudioBackend implements AudioPort {
  readonly context: AudioContext;
  private readonly ownsContext: boolean;
  private readonly master: GainNode;
  private readonly sounds = new Map<string, RegisteredSound>();
  private readonly buses = new Map<string, GainNode>();
  private readonly voices = new Map<string, ActiveVoice>();
  private nextVoiceId = 1;
  private disposed = false;
  private disposeOperation?: Promise<void>;

  constructor(options: WebAudioBackendOptions = {}) {
    const factory =
      options.contextFactory ??
      (() => {
        const Context = window.AudioContext;
        if (!Context) throw new Error('Web Audio API is not supported by this browser.');
        return new Context();
      });
    this.context = options.context ?? factory();
    this.ownsContext = options.context ? (options.closeInjectedContext ?? false) : true;
    this.master = this.context.createGain();
    this.master.gain.value = 1;
    this.master.connect(this.context.destination);
    this.createBus('sfx');
    this.createBus('music');
    this.createBus('ui');
  }

  async unlock(): Promise<void> {
    this.assertActive();
    if (this.context.state !== 'running') await this.context.resume();
  }

  registerSound(soundId: string, buffer: AudioBuffer, busId = 'sfx'): void {
    this.assertActive();
    this.validateId(soundId, 'soundId');
    this.validateId(busId, 'busId');
    if (this.sounds.has(soundId)) throw new Error(`Sound "${soundId}" is already registered.`);
    this.createBus(busId);
    this.sounds.set(soundId, { buffer, busId });
  }

  registerTone(soundId: string, frequencyHz: number, durationSeconds: number, busId = 'sfx'): void {
    this.assertActive();
    if (
      !Number.isFinite(frequencyHz) ||
      frequencyHz <= 0 ||
      frequencyHz >= this.context.sampleRate / 2
    ) {
      throw new Error('Tone frequency must be positive and below the Nyquist frequency.');
    }
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 10) {
      throw new Error('Tone duration must be greater than zero and no more than ten seconds.');
    }
    const frameCount = Math.max(1, Math.floor(this.context.sampleRate * durationSeconds));
    const buffer = this.context.createBuffer(1, frameCount, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i += 1) {
      const envelope = Math.min(1, i / 64, (frameCount - i) / 256);
      channel[i] =
        Math.sin((2 * Math.PI * frequencyHz * i) / this.context.sampleRate) *
        Math.max(0, envelope) *
        0.25;
    }
    this.registerSound(soundId, buffer, busId);
  }

  play(soundId: string, options: { volume?: number; loop?: boolean } = {}): string | null {
    this.assertActive();
    const sound = this.sounds.get(soundId);
    if (!sound) throw new Error(`Sound "${soundId}" has not been registered.`);
    if (this.context.state !== 'running') return null;
    const volume = this.normalizeVolume(options.volume ?? 1);
    const source = this.context.createBufferSource();
    const voiceGain = this.context.createGain();
    const voiceId = `voice-${this.nextVoiceId++}`;
    source.buffer = sound.buffer;
    source.loop = options.loop ?? false;
    voiceGain.gain.value = volume;
    source.connect(voiceGain);
    voiceGain.connect(this.getBus(sound.busId));
    this.voices.set(voiceId, { source, gain: voiceGain });
    source.onended = () => this.releaseVoice(voiceId);
    source.start();
    return voiceId;
  }

  stop(instanceId: string): void {
    this.assertActive();
    const voice = this.voices.get(instanceId);
    if (!voice) return;
    try {
      voice.source.stop();
    } catch {
      /* already stopped */
    }
    this.releaseVoice(instanceId);
  }

  stopAll(): void {
    if (this.disposed) return;
    for (const id of [...this.voices.keys()]) this.stop(id);
  }

  setMasterVolume(volume: number): void {
    this.assertActive();
    this.master.gain.setTargetAtTime(this.normalizeVolume(volume), this.context.currentTime, 0.01);
  }

  setBusVolume(busId: string, volume: number): void {
    this.assertActive();
    this.getBus(busId).gain.setTargetAtTime(
      this.normalizeVolume(volume),
      this.context.currentTime,
      0.01,
    );
  }

  dispose(): Promise<void> {
    if (this.disposeOperation) return this.disposeOperation;
    if (this.disposed) return Promise.resolve();
    this.disposed = true;
    this.stopAllInternal();
    for (const bus of this.buses.values()) bus.disconnect();
    this.buses.clear();
    this.sounds.clear();
    this.master.disconnect();
    this.disposeOperation = this.ownsContext ? this.context.close() : Promise.resolve();
    return this.disposeOperation;
  }

  private createBus(busId: string): GainNode {
    const existing = this.buses.get(busId);
    if (existing) return existing;
    const bus = this.context.createGain();
    bus.gain.value = 1;
    bus.connect(this.master);
    this.buses.set(busId, bus);
    return bus;
  }

  private getBus(busId: string): GainNode {
    return this.buses.get(busId) ?? this.createBus(busId);
  }

  private releaseVoice(voiceId: string): void {
    const voice = this.voices.get(voiceId);
    if (!voice) return;
    this.voices.delete(voiceId);
    voice.source.onended = null;
    voice.source.disconnect();
    voice.gain.disconnect();
  }

  private stopAllInternal(): void {
    for (const [id, voice] of this.voices) {
      try {
        voice.source.stop();
      } catch {
        /* already stopped */
      }
      this.releaseVoice(id);
    }
  }

  private normalizeVolume(value: number): number {
    if (!Number.isFinite(value)) throw new Error('Volume must be a finite number.');
    return Math.min(1, Math.max(0, value));
  }

  private validateId(value: string, name: string): void {
    if (!value.trim()) throw new Error(`${name} cannot be empty.`);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('WebAudioBackend has been disposed.');
  }
}
