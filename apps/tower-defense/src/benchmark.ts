import { performance } from 'node:perf_hooks';
import { BattleModel, pointOnPath } from './domain/battle-model.js';
for (const count of [50, 250, 1000]) {
  const model = new BattleModel(42);
  model.apply({ type: 'build', x: 2, y: 2 });
  model.apply({ type: 'wave' });
  const snapshot = model.snapshot();
  snapshot.spawned = count;
  snapshot.spawnTotal = count;
  snapshot.enemies = Array.from({ length: count }, (_, i) => ({
    id: i + 100,
    progress: (i % 180) / 10,
    ...pointOnPath((i % 180) / 10),
    speed: 1.5,
    reward: 12,
    hp: 100,
    maxHp: 100,
  }));
  snapshot.nextId = count + 100;
  model.restore(snapshot);
  const start = performance.now();
  for (let tick = 0; tick < 120; tick++) model.step();
  const elapsed = performance.now() - start;
  console.log(
    JSON.stringify({
      enemies: count,
      ticks: 120,
      totalMs: Number(elapsed.toFixed(2)),
      meanTickMs: Number((elapsed / 120).toFixed(3)),
      shots: model.snapshot().shots,
    }),
  );
  model.dispose();
}
