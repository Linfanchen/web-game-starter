import { describe, expect, it } from 'vitest';
import { BattleModel } from '../domain/battle-model.js';
import { BattleApplication, BattleDriver, battleHash } from './battle-application.js';
import { ReplayPlayer } from '@wgs/replay';

describe('Waypoint', () => {
  it('enforces building rules and disposes pooled resources', () => {
    const model = new BattleModel(42);
    expect(model.apply({ type: 'build', x: 0, y: 3 })).toBe(false);
    expect(model.apply({ type: 'build', x: 2, y: 2 })).toBe(true);
    expect(model.apply({ type: 'build', x: 2, y: 2 })).toBe(false);
    model.apply({ type: 'wave' });
    for (let i = 0; i < 300; i++) model.step();
    expect(model.snapshot().shots).toBeGreaterThan(0);
    model.dispose();
    model.dispose();
    expect(model.projectilePool.stats.active).toBe(0);
    expect(model.effectPool.stats.active).toBe(0);
    expect(model.world.entityCount).toBe(0);
  });
  it('completes three waves with defenses and can lose without them', () => {
    const model = new BattleModel(42);
    for (const [x, y] of [
      [2, 2],
      [6, 2],
      [8, 4],
    ])
      model.apply({ type: 'build', x: x!, y: y! });
    for (let wave = 0; wave < 3; wave++) {
      model.apply({ type: 'wave' });
      for (let i = 0; i < 2000 && model.phase === 'running'; i++) model.step();
    }
    expect(model.phase).toBe('won');
    expect(model.snapshot().defeated).toBeGreaterThan(0);
    model.dispose();
    const undefended = new BattleModel(42);
    for (let wave = 0; wave < 3 && undefended.phase !== 'lost'; wave++) {
      undefended.apply({ type: 'wave' });
      for (let i = 0; i < 2000 && undefended.phase === 'running'; i++) undefended.step();
    }
    expect(undefended.phase).toBe('lost');
    undefended.dispose();
  });
  it('preserves commands across zero-step frames and replays a complete wave from seed and snapshot', async () => {
    const app = new BattleApplication(42);
    await app.commands.execute('tower.build', { x: 2, y: 2 });
    app.advance(0);
    expect(app.snapshot().towers).toHaveLength(0);
    app.advance(1000 / 30);
    expect(app.snapshot().towers).toHaveLength(1);
    await app.commands.execute('wave.start', undefined);
    for (let i = 0; i < 1500; i++) app.advance(1000 / 30);
    const state = app.snapshot();
    const driver = new BattleDriver(42);
    new ReplayPlayer(app.log, driver).advanceTo(state.tick);
    expect(battleHash(driver.capture())).toBe(battleHash(state));
    expect(app.replayWave()).toBe(true);
    app.speed = 4;
    for (let i = 0; i < 1500 && app.replaying; i++) app.advance(1000 / 30);
    expect(app.replayVerified).toBe(true);
    driver.model.dispose();
    app.dispose();
  });
  it('restores a midwave snapshot with projectiles and RNG state', () => {
    const a = new BattleModel(17);
    a.apply({ type: 'build', x: 2, y: 2 });
    a.apply({ type: 'wave' });
    for (let i = 0; i < 100; i++) a.step();
    const b = new BattleModel(17);
    b.restore(a.snapshot());
    for (let i = 0; i < 300; i++) {
      a.step();
      b.step();
    }
    expect(b.snapshot()).toEqual(a.snapshot());
    a.dispose();
    b.dispose();
  });
  it.each([
    ['build', 'before'],
    ['upgrade', 'before'],
    ['build', 'after'],
    ['upgrade', 'after'],
  ] as const)('replays %s %s wave start on the same tick exactly once', async (action, order) => {
    const app = new BattleApplication(42);
    try {
      if (action === 'upgrade') {
        await app.commands.execute('tower.build', { x: 2, y: 2 });
        app.advance(1000 / 30);
      }
      const checkpointTick = app.snapshot().tick;
      if (order === 'after') await app.commands.execute('wave.start', undefined);
      await app.commands.execute(action === 'build' ? 'tower.build' : 'tower.upgrade', {
        x: 2,
        y: 2,
      });
      if (order === 'before') await app.commands.execute('wave.start', undefined);
      app.advance(1000 / 30);
      expect(
        app.log.commands
          .filter((command) => command.tick === checkpointTick + 1)
          .map((command) => command.type),
      ).toEqual(order === 'before' ? [action, 'wave'] : ['wave', action]);
      for (let i = 0; i < 2000 && app.model.phase === 'running'; i++) app.advance(1000 / 30);
      expect(app.model.phase).toBe('planning');
      const expected = app.snapshot();
      expect(app.replayWave()).toBe(true);
      // The checkpoint is the end of the previous tick, before any queued command.
      expect(app.snapshot().tick).toBe(checkpointTick);
      expect(app.snapshot().towers).toHaveLength(action === 'build' ? 0 : 1);
      if (action === 'upgrade') expect(app.snapshot().towers[0]!.level).toBe(1);
      for (let i = 0; i < 2000 && app.replaying; i++) app.advance(1000 / 30);
      expect(app.replaying).toBe(false);
      expect(app.replayVerified).toBe(true);
      expect(app.snapshot()).toEqual(expected);
    } finally {
      app.dispose();
    }
  });
});
