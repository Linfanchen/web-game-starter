import type { AudioPort } from '@wgs/contracts';
import { TickInputQueue } from '@wgs/input';
import type { BrowserInputController } from '@wgs/input-browser';
import { FrameMetrics } from '@wgs/runtime-core';
import { FixedStepLoop } from '@wgs/simulation';
import { Phaser } from '@wgs/runtime-phaser';
import type { GemRunnerApplication } from '../application/gem-runner-application.js';

export class PlayScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Arc;
  private gem!: Phaser.GameObjects.Arc;
  private scoreLabel!: Phaser.GameObjects.Text;
  private bestLabel!: Phaser.GameObjects.Text;
  private readonly metrics = new FrameMetrics();
  private simulationLoop!: FixedStepLoop;
  private readonly tickInput = new TickInputQueue();

  constructor(
    private readonly application: GemRunnerApplication,
    private readonly inputController: BrowserInputController,
    private readonly audio?: AudioPort,
  ) {
    super('play');
  }

  create(): void {
    const { width, height } = this.scale;
    this.simulationLoop = new FixedStepLoop({
      stepMs: 1000 / 60,
      maxFrameMs: 250,
      maxStepsPerFrame: 5,
    });
    // Start a new input epoch without replaying menu/restart edges; preserve currently held movement.
    this.tickInput.reset({
      tick: 0,
      down: this.inputController.advanceFrame().down,
      lastSequence: 0,
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.simulationLoop.reset();
      this.tickInput.reset();
    });
    const initial = this.application.snapshot();

    this.add
      .grid(width / 2, height / 2, width, height, 32, 32, 0x0b1727, 0.15, 0x244057, 0.24)
      .setDepth(-2);
    this.add
      .text(width / 2, 28, 'GEM RUNNER', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '12px',
        color: '#7e91a9',
        letterSpacing: 4,
      })
      .setOrigin(0.5);
    this.scoreLabel = this.add.text(24, 24, `SCORE  ${initial.score}`, {
      fontFamily: 'Arial, sans-serif',
      fontSize: '15px',
      color: '#e9f3ff',
      fontStyle: 'bold',
    });
    this.bestLabel = this.add
      .text(width - 24, 24, `BEST  ${initial.highScore}`, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '12px',
        color: '#91a4bc',
      })
      .setOrigin(1, 0);
    this.player = this.add.circle(initial.player.x, initial.player.y, 15, 0x58e0b1);
    this.player.setStrokeStyle(3, 0xd4fff0, 0.8);
    this.gem = this.add.circle(initial.gem.x, initial.gem.y, 9, 0xffc857);
    this.gem.setStrokeStyle(3, 0xffedb2, 0.9);
    this.add
      .text(width / 2, height - 24, 'MOVE  ·  COLLECT  ·  BEAT YOUR BEST', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '10px',
        color: '#61758e',
        letterSpacing: 2,
      })
      .setOrigin(0.5);
  }

  update(_time: number, deltaMs: number): void {
    if (!this.player) return;
    const input = this.inputController.advanceFrame();
    this.tickInput.enqueue(this.simulationLoop.totalTicks + 1, input.transitions);
    let scoreChanged = false;
    let highScoreChanged = false;
    const bounds = { width: this.scale.width, height: this.scale.height };

    const started = performance.now();
    const frame = this.simulationLoop.advance(deltaMs, (fixedDeltaSeconds) => {
      const tick = this.tickInput.consume(this.simulationLoop.totalTicks + 1);
      const horizontal = Number(tick.isDown('move.right')) - Number(tick.isDown('move.left'));
      const vertical = Number(tick.isDown('move.down')) - Number(tick.isDown('move.up'));
      const result = this.application.update(
        { x: horizontal, y: vertical },
        fixedDeltaSeconds,
        bounds,
      );
      scoreChanged ||= result.scoreChanged;
      highScoreChanged ||= result.highScoreChanged;
    });

    this.metrics.record(deltaMs, performance.now() - started, frame.droppedMs);
    const snapshot = this.application.snapshot();
    this.player.setPosition(snapshot.player.x, snapshot.player.y);
    if (scoreChanged) {
      this.scoreLabel.setText(`SCORE  ${snapshot.score}`);
      this.gem.setPosition(snapshot.gem.x, snapshot.gem.y);
      this.audio?.play('gem.collect', { volume: 0.75 });
    }
    if (highScoreChanged) this.bestLabel.setText(`BEST  ${snapshot.highScore}`);
  }
}
