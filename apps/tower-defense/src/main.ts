import './styles.css';
import type { Dispose } from '@wgs/contracts';
import { composeResources } from '@wgs/kernel';
import { createPhaserRuntime } from '@wgs/runtime-phaser';
import { RuntimeLifecycleController, mountBrowserGame } from '@wgs/runtime-core';
import { BattleApplication } from './application/battle-application.js';
import { BattleScene } from './presentation/battle-scene.js';
import { isPathCell } from './domain/battle-model.js';

async function boot(signal: AbortSignal): Promise<Dispose> {
  const composition = await composeResources(async (scope) => {
    const app = new BattleApplication(20261209);
    scope.defer(() => app.dispose());
    const root = document.querySelector<HTMLElement>('#app')!;
    root.innerHTML = `<header><a href="/">✳ WAYPOINT</a><span>THE WOODLAND WATCH</span></header><main><p class="eyebrow">A SMALL STRATEGY. A WORTHY CAUSE.</p><h1>Hold the <em>line.</em></h1><p class="subtitle">Build with care. Protect the clearing. Make every shot count.</p><section class="layout"><div><div class="map-title"><span>THE LONG WAY HOME</span><span data-phase>Planning</span></div><div class="map-shell"><div id="game"></div><div class="plots" role="group" aria-label="Defense map"></div></div><p class="hint">Select a green tile to build · Select a tower to upgrade · 40 credits each</p><div class="controls"><button data-action="wave">Send next wave →</button><button data-action="pause">Pause watch</button><button data-action="speed">Speed 1×</button></div></div><aside><div class="stats"><p>YOUR WATCH</p><strong data-wave>Wave 0 / 3</strong><div><span>♡ Lives <b data-lives>10</b></span><span>◈ Credits <b data-gold>120</b></span></div><div><span>Defeated <b data-kills>0</b></span><span>Towers <b data-towers>0</b></span></div></div><h2>A good place to start.</h2><p>Guard the bends for longer coverage. Upgrade existing towers for more reach and damage.</p><div class="presets"><button data-build="2,2">West bend · 40</button><button data-build="6,2">North bend · 40</button><button data-build="8,4">East bend · 40</button></div><button data-action="replay">Replay last wave</button><button data-action="restart">Start a new watch</button><p class="result" role="status" aria-live="polite"></p></aside></section><footer>THREE WAVES. ONE LITTLE CLEARING.</footer></main>`;
    const plots = root.querySelector<HTMLElement>('.plots')!;
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 12; x++) {
        const button = document.createElement('button');
        button.dataset.x = String(x);
        button.dataset.y = String(y);
        button.setAttribute('aria-label', `Build at row ${y + 1}, column ${x + 1}`);
        button.disabled = isPathCell(x, y);
        plots.append(button);
      }
    let lastNotice = '';
    function render(): void {
      const state = app.snapshot();
      root.dataset.tick = String(state.tick);
      root.dataset.phase = state.phase;
      for (const [key, value] of Object.entries({
        wave: `Wave ${state.wave} / 3`,
        lives: state.lives,
        gold: state.gold,
        kills: state.defeated,
        towers: state.towers.length,
        phase: app.replaying ? 'Replay' : app.paused ? 'Paused' : state.phase,
      }))
        root.querySelector(`[data-${key}]`)!.textContent = String(value);
      root.querySelector<HTMLButtonElement>('[data-action="wave"]')!.disabled =
        state.phase !== 'planning' || app.paused || app.replaying;
      root.querySelector<HTMLButtonElement>('[data-action="replay"]')!.disabled = !app.canReplay;
      root.querySelector('[data-action="pause"]')!.textContent = app.paused
        ? 'Resume watch'
        : 'Pause watch';
      root.querySelector('[data-action="speed"]')!.textContent = `Speed ${app.speed}×`;
      if (lastNotice !== app.notice) {
        root.querySelector('.result')!.textContent = app.notice;
        lastNotice = app.notice;
      }
      if (state.phase === 'won' || state.phase === 'lost')
        root.querySelector('[data-phase]')!.textContent =
          state.phase === 'won' ? 'Clearing protected ✧' : 'The clearing fell';
      for (const button of plots.querySelectorAll<HTMLButtonElement>('button')) {
        const x = Number(button.dataset.x),
          y = Number(button.dataset.y);
        const tower = state.towers.find((t) => t.x === x + 0.5 && t.y === y + 0.5);
        button.setAttribute(
          'aria-label',
          `${tower ? 'Upgrade tower' : 'Build'} at row ${y + 1}, column ${x + 1}`,
        );
      }
    }
    const click = (event: Event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      if (!button || button.disabled) return;
      const action = button.dataset.action;
      if (action === 'pause') app.setPaused(!app.paused);
      if (action === 'speed') app.speed = app.speed === 4 ? 1 : app.speed * 2;
      if (action === 'restart') app.restart();
      if (action === 'wave') void app.commands.execute('wave.start', undefined);
      if (action === 'replay') app.replayWave();
      if (button.dataset.x !== undefined || button.dataset.build) {
        const [x, y] = button.dataset.build
          ? button.dataset.build.split(',').map(Number)
          : [Number(button.dataset.x), Number(button.dataset.y)];
        const exists = app.snapshot().towers.some((t) => t.x === x! + 0.5 && t.y === y! + 0.5);
        void app.commands.execute(exists ? 'tower.upgrade' : 'tower.build', { x: x!, y: y! });
      }
      render();
    };
    root.addEventListener('click', click);
    scope.defer(() => root.removeEventListener('click', click));
    const runtime = createPhaserRuntime({
      parent: root.querySelector<HTMLElement>('#game')!,
      width: 720,
      height: 480,
      scenes: [new BattleScene(app, render)],
      signal,
    });
    let destroyRuntime: Dispose = () => runtime.destroy();
    scope.defer(() => destroyRuntime());
    await runtime.ready;
    signal.throwIfAborted();
    if (import.meta.env.MODE === 'performance') {
      const { instrumentEngineFrames } = await import('./presentation/engine-frame-probe.js');
      signal.throwIfAborted();
      instrumentEngineFrames(runtime.game.events, scope, () => ({
        phase: app.model.phase,
        replaying: app.replaying,
      }));
    }
    const lifecycle = new RuntimeLifecycleController({
      runtime,
      host: root.querySelector<HTMLElement>('#game')!,
      canvas: runtime.canvas,
      observeResize: false,
    });
    destroyRuntime = () => lifecycle.destroy();
    render();
  });
  return composition.dispose;
}
void mountBrowserGame(boot, { hot: import.meta.hot }).catch((error: unknown) => {
  console.error(error);
  document.querySelector('#app')!.textContent = 'Unable to start the watch. Please reload.';
});
