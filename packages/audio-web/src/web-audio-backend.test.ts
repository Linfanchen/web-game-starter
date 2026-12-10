import { describe, expect, it, vi } from 'vitest';
import { WebAudioBackend } from './web-audio-backend.js';

function createFakeContext(): AudioContext {
  const makeGain = () => ({
    gain: { value: 1, setTargetAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  });
  const context = {
    state: 'running',
    sampleRate: 44100,
    currentTime: 0,
    destination: {},
    createGain: vi.fn(makeGain),
    createBuffer: vi.fn((_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      loop: false,
      onended: null as (() => void) | null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(function (this: { onended: (() => void) | null }) {
        this.onended?.();
      }),
    })),
    resume: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  };
  return context as unknown as AudioContext;
}

describe('WebAudioBackend', () => {
  it('registers tones, plays voices and disposes an injected context only when configured', async () => {
    const context = createFakeContext();
    const backend = new WebAudioBackend({ context });
    backend.registerTone('collect', 660, 0.08);
    const voice = backend.play('collect');
    expect(voice).toBe('voice-1');
    backend.setBusVolume('sfx', 0.5);
    backend.stop(voice!);
    await backend.dispose();
    expect(context.close).not.toHaveBeenCalled();
  });

  it('returns null before the audio context is unlocked', () => {
    const context = createFakeContext();
    Object.defineProperty(context, 'state', { value: 'suspended' });
    const backend = new WebAudioBackend({ context });
    backend.registerTone('collect', 660, 0.08);
    expect(backend.play('collect')).toBeNull();
  });
});
