import { Phaser } from '@wgs/runtime-phaser';
import type { BattleApplication } from '../application/battle-application.js';
import { PATH, isPathCell, type BattleSnapshot } from '../domain/battle-model.js';

const CELL = 60;
export class BattleScene extends Phaser.Scene {
  private graphics!: Phaser.GameObjects.Graphics;
  constructor(
    private readonly application: BattleApplication,
    private readonly refresh: () => void,
  ) {
    super('battle');
  }
  create(): void {
    this.graphics = this.add.graphics();
  }
  update(_time: number, deltaMs: number): void {
    if (!this.graphics) return;
    const measuring = import.meta.env.MODE === 'performance';
    const start = measuring ? performance.now() : 0;
    const step = this.application.advance(deltaMs);
    const simulationEnd = measuring ? performance.now() : 0;
    const state = this.draw();
    this.refresh();
    if (measuring)
      performance.measure('waypoint.frame', {
        start,
        detail: {
          simulationMs: simulationEnd - start,
          steps: step?.steps ?? 0,
          droppedSimulationMs: step?.droppedMs ?? 0,
          tick: state.tick,
          phase: state.phase,
          replaying: this.application.replaying,
          enemies: state.enemies.length,
          towers: state.towers.length,
          projectiles: state.projectiles.length,
          effects: state.effects.length,
          shots: state.shots,
        },
      });
  }
  private draw(): BattleSnapshot {
    const graphics = this.graphics;
    const state = this.application.snapshot();
    graphics.clear();
    graphics.fillStyle(0x1c302b);
    graphics.fillRect(0, 0, 720, 480);
    for (let y = 0; y < 8; y += 1)
      for (let x = 0; x < 12; x += 1) {
        graphics.fillStyle(isPathCell(x, y) ? 0x566052 : (x + y) % 2 ? 0x223a30 : 0x263e33);
        graphics.fillRoundedRect(x * CELL + 2, y * CELL + 2, CELL - 4, CELL - 4, 7);
        if (!isPathCell(x, y)) {
          graphics.fillStyle(0x527455, 0.35);
          graphics.fillCircle(x * CELL + 13, y * CELL + 15, 2);
          graphics.fillCircle(x * CELL + 43, y * CELL + 40, 1.5);
        }
      }
    graphics.lineStyle(2, 0xb6bba0, 0.22);
    graphics.beginPath();
    PATH.forEach(([x, y], i) => {
      if (i === 0) graphics.moveTo(x * CELL, y * CELL);
      else graphics.lineTo(x * CELL, y * CELL);
    });
    graphics.strokePath();
    for (const tower of state.towers) {
      const x = tower.x * CELL;
      const y = tower.y * CELL;
      graphics.fillStyle(0x0b1c17, 0.45);
      graphics.fillEllipse(x, y + 16, 39, 16);
      graphics.fillStyle(0x98bb8a);
      graphics.fillRoundedRect(x - 17, y - 10, 34, 34, 7);
      graphics.lineStyle(2, 0xcbe4b5);
      graphics.strokeRoundedRect(x - 17, y - 10, 34, 34, 7);
      const target = state.enemies.find((enemy) => enemy.id === tower.targetId);
      const angle = target ? Math.atan2(target.y - tower.y, target.x - tower.x) : -Math.PI / 2;
      graphics.lineStyle(9, 0xd7e8ba);
      graphics.lineBetween(x, y, x + Math.cos(angle) * 24, y + Math.sin(angle) * 24);
      graphics.fillStyle(0x375a3f);
      graphics.fillCircle(x, y, 10);
      for (let i = 0; i < tower.level; i += 1) {
        graphics.fillStyle(0xe6c677);
        graphics.fillCircle(x - 6 + i * 6, y + 17, 2);
      }
    }
    for (const enemy of state.enemies) {
      const x = enemy.x * CELL;
      const y = enemy.y * CELL;
      graphics.fillStyle(0x0b1c17, 0.4);
      graphics.fillEllipse(x, y + 13, 28, 11);
      graphics.fillStyle(state.wave === 3 ? 0xdf956f : 0xd8ba89);
      graphics.fillRoundedRect(x - 12, y - 12, 24, 24, 8);
      graphics.fillStyle(0x3b362a);
      graphics.fillCircle(x - 4, y - 1, 2);
      graphics.fillCircle(x + 4, y - 1, 2);
      graphics.fillStyle(0x14231d);
      graphics.fillRoundedRect(x - 15, y - 22, 30, 4, 2);
      graphics.fillStyle(0xbada87);
      graphics.fillRoundedRect(x - 15, y - 22, 30 * Math.max(0, enemy.hp / enemy.maxHp), 4, 2);
    }
    graphics.fillStyle(0xf4dea4);
    for (const shot of state.projectiles) graphics.fillCircle(shot.x * CELL, shot.y * CELL, 4);
    for (const effect of state.effects) {
      graphics.lineStyle(2, 0xe5eaba, Math.max(0, effect.ttl / 0.22));
      graphics.strokeCircle(effect.x * CELL, effect.y * CELL, (1 - effect.ttl / 0.22) * 22 + 4);
    }
    graphics.fillStyle(0xbcd88b);
    graphics.fillCircle(11.65 * CELL, 3.5 * CELL, 16);
    graphics.lineStyle(3, 0x263e33);
    graphics.strokeTriangle(
      11.55 * CELL,
      3.55 * CELL,
      11.75 * CELL,
      3.55 * CELL,
      11.65 * CELL,
      3.35 * CELL,
    );
    return state;
  }
}
