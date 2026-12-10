import { describe, expect, it, vi } from 'vitest';
import { AudioManager } from './audio-manager.js';
import type { AudioPort } from '@wgs/contracts';

function createBackend() {
  return {
    play: vi.fn<AudioPort['play']>(() => 'voice-1'),
    stop: vi.fn(),
    stopAll: vi.fn(),
    setMasterVolume: vi.fn(),
    dispose: vi.fn(async () => undefined),
  };
}

describe('AudioManager', () => {
  it('applies per-sound volume to new playback instances', () => {
    const backend = createBackend();
    const audio = new AudioManager(backend);
    audio.setSoundVolume('coin', 0.5);
    expect(audio.play('coin', { volume: 0.8 })).toBe('voice-1');
    expect(backend.play).toHaveBeenCalledWith('coin', { volume: 0.4 });
  });

  it('preserves master volume while muted and restores it on unmute', () => {
    const backend = createBackend();
    const audio = new AudioManager(backend);
    audio.setMasterVolume(0.7);
    audio.setMuted(true);
    audio.setMuted(false);
    expect(backend.setMasterVolume).toHaveBeenNthCalledWith(1, 0.7);
    expect(backend.setMasterVolume).toHaveBeenNthCalledWith(2, 0);
    expect(backend.setMasterVolume).toHaveBeenNthCalledWith(3, 0.7);
  });

  it('stops and disposes the backend once', async () => {
    const backend = createBackend();
    const audio = new AudioManager(backend);
    const first = audio.dispose();
    const second = audio.dispose();
    expect(first).toBe(second);
    await Promise.all([first, second]);
    expect(backend.stopAll).toHaveBeenCalledTimes(1);
    expect(backend.dispose).toHaveBeenCalledTimes(1);
    expect(() => audio.play('coin')).toThrow('disposed');
  });
});
