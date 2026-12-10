import { describe, expect, it, vi } from 'vitest';
import { SceneManager } from './scene-manager.js';

describe('SceneManager', () => {
  it('starts, pushes, pops and shuts down in lifecycle order', async () => {
    const calls: string[] = [];
    const manager = new SceneManager();
    manager.register({
      id: 'game',
      enter: () => {
        calls.push('game:enter');
      },
      suspend: () => {
        calls.push('game:suspend');
      },
      resume: () => {
        calls.push('game:resume');
      },
      exit: () => {
        calls.push('game:exit');
      },
    });
    manager.register({
      id: 'pause',
      enter: () => {
        calls.push('pause:enter');
      },
      exit: () => {
        calls.push('pause:exit');
      },
    });
    await manager.start('game');
    await manager.push('pause');
    expect(manager.currentSceneId).toBe('pause');
    await manager.pop();
    expect(manager.currentSceneId).toBe('game');
    await manager.shutdown();
    expect(calls).toEqual([
      'game:enter',
      'game:suspend',
      'pause:enter',
      'pause:exit',
      'game:resume',
      'game:exit',
    ]);
  });

  it('restores the previous scene when a replacement fails to enter', async () => {
    const manager = new SceneManager();
    const enterGame = vi.fn();
    manager.register({ id: 'game', enter: enterGame });
    manager.register({
      id: 'broken',
      enter: () => {
        throw new Error('broken scene');
      },
    });
    await manager.start('game');
    await expect(manager.replace('broken')).rejects.toThrow('broken scene');
    expect(manager.currentSceneId).toBe('game');
    expect(enterGame).toHaveBeenCalledTimes(2);
    await manager.shutdown();
  });

  it('serializes concurrent transitions', async () => {
    const manager = new SceneManager();
    const calls: string[] = [];
    manager.register({
      id: 'a',
      enter: async () => {
        await Promise.resolve();
        calls.push('a');
      },
    });
    manager.register({
      id: 'b',
      enter: () => {
        calls.push('b');
      },
    });
    await manager.start('a');
    await Promise.all([manager.replace('b'), manager.replace('a')]);
    expect(manager.currentSceneId).toBe('a');
    expect(calls).toEqual(['a', 'b', 'a']);
    await manager.shutdown();
  });
});

it('does not discard the active scene when a requested replacement is unknown', async () => {
  const manager = new SceneManager();
  manager.register({ id: 'game', enter: () => undefined });
  await manager.start('game');
  await expect(manager.replace('missing')).rejects.toThrow('not registered');
  expect(manager.currentSceneId).toBe('game');
  await manager.shutdown();
});
