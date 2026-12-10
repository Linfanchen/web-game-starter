import { ResourceScope } from '@wgs/kernel';
import { ReplayPlayer } from '@wgs/replay';
import { type PuzzleApplication, PuzzleDriver } from '../application/puzzle-application.js';
import { SHAPES, type PuzzleState } from '../domain/puzzle-model.js';

export function mountPuzzle(
  root: HTMLElement,
  app: PuzzleApplication,
  nextSeed: () => number,
): () => Promise<void> {
  const scope = new ResourceScope();
  let selected = 0;
  let started = false;
  let playback = false;
  let replayState: PuzzleState | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let hovered = -1;
  let cursor = 0;
  let previousOverlay = '';
  root.innerHTML = `
    <header class="topbar"><a class="wordmark" href="/" aria-label="Mosaic home"><span class="brand-icon">▦</span> MOSAIC</a><span class="edition">A SMALL DAILY ESCAPE</span><button class="text-button" data-action="help">How to play <span>↗</span></button></header>
    <main><section class="intro"><div><p class="eyebrow">MAKE SPACE FOR A FRESH PERSPECTIVE</p><h1>A little room<br>to <em>think.</em></h1></div><p class="intro-copy">A few shapes. A world of possibilities.<br>Find your rhythm, one piece at a time.</p></section>
    <section class="game-layout" aria-label="Mosaic game"><div class="play-column"><div class="board-heading"><span><i></i> YOUR CANVAS</span><button class="text-button" data-action="pause">Pause <span>Ⅱ</span></button></div><div class="board-shell"><div class="board" role="group" aria-label="8 by 8 puzzle board"></div><div class="overlay" hidden></div></div><div class="tray" role="group" aria-label="Available pieces"></div><p class="board-caption">Select a shape, then tap a space. <span>Make a little room.</span></p></div>
    <aside><div class="score-card"><p class="eyebrow">YOUR SCORE</p><strong data-score>0</strong><div class="best-row"><span>✧ Personal best</span><b data-best>0</b></div><div class="score-details"><span><b data-lines>0</b> lines cleared</span><span><b data-combo>0</b> combo</span></div></div>
    <div class="tools"><button data-action="undo">↶ <span>Undo last move</span><kbd>U</kbd></button><button data-action="restart">↻ <span>New board</span><kbd>N</kbd></button><button data-action="replay">▷ <span>Replay this run</span></button><button data-action="end">□ <span>Finish run</span></button></div>
    <div class="note-card"><span class="note-mark">✳</span><h2>Less rush. More possibility.</h2><p>Complete a row or column to clear it. Clear on consecutive moves to grow your combo.</p><div class="key-hint">1–3 select · Arrows move · Enter place</div></div><p class="save-note">◌ Your progress saves after every move.</p></aside></section>
    <p class="announcement" role="status" aria-live="polite"></p><footer><span>SMALL PIECES. NEW POSSIBILITIES.</span><span>Made for a moment of calm.</span></footer></main>`;
  const board = root.querySelector<HTMLElement>('.board')!;
  const overlay = root.querySelector<HTMLElement>('.overlay')!;
  const tray = root.querySelector<HTMLElement>('.tray')!;
  for (let i = 0; i < 64; i += 1) {
    const button = document.createElement('button');
    button.className = 'cell';
    button.dataset.cell = String(i);
    button.tabIndex = i === 0 ? 0 : -1;
    board.append(button);
  }
  for (let i = 0; i < 3; i += 1) {
    const button = document.createElement('button');
    button.className = 'piece';
    button.dataset.slot = String(i);
    tray.append(button);
  }
  function announce(message: string): void {
    root.querySelector('.announcement')!.textContent = message;
  }
  function stopReplay(): void {
    if (timer) clearInterval(timer);
    timer = undefined;
    playback = false;
    replayState = undefined;
  }
  scope.defer(stopReplay);
  function render(): void {
    root.querySelector('.save-note')!.textContent =
      app.notice || 'Your progress saves after every move.';
    const state = replayState ?? app.snapshot();
    if (!state.tray[selected]) selected = state.tray.findIndex(Boolean);
    const phase = !started
      ? 'menu'
      : app.paused
        ? 'paused'
        : state.status === 'over' && !playback
          ? 'over'
          : '';
    root.querySelector('[data-score]')!.textContent = state.score.toLocaleString();
    root.querySelector('[data-best]')!.textContent = app.best.toLocaleString();
    root.querySelector('[data-lines]')!.textContent = String(state.lines);
    root.querySelector('[data-combo]')!.textContent = `×${state.combo}`;
    const preview = new Set<number>();
    const valid =
      hovered >= 0 && selected >= 0 && app.canPlace(selected, Math.floor(hovered / 8), hovered % 8);
    const piece = state.tray[selected];
    if (hovered >= 0 && piece && !phase && !playback)
      for (const [dr, dc] of SHAPES[piece.shape]!) {
        const row = Math.floor(hovered / 8) + dr;
        const col = (hovered % 8) + dc;
        if (row < 8 && col < 8) preview.add(row * 8 + col);
      }
    board.querySelectorAll<HTMLButtonElement>('button').forEach((cell, index) => {
      const color = state.board[index]!;
      cell.dataset.color = String(color);
      cell.dataset.preview = preview.has(index) ? (valid ? 'valid' : 'invalid') : '';
      cell.disabled = Boolean(phase) || playback;
      cell.setAttribute(
        'aria-label',
        `Row ${Math.floor(index / 8) + 1}, column ${(index % 8) + 1}, ${color ? 'filled' : 'empty'}`,
      );
      cell.tabIndex = index === cursor ? 0 : -1;
    });
    tray.querySelectorAll<HTMLButtonElement>('button').forEach((button, index) => {
      const item = state.tray[index];
      button.disabled = !item || Boolean(phase) || playback;
      button.setAttribute('aria-label', `Piece ${index + 1}${item ? '' : ', used'}`);
      button.setAttribute('aria-pressed', String(index === selected));
      button.innerHTML = item
        ? `<span class="piece-shape" data-color="${item.color}">${Array.from({ length: 16 }, (_, n) => `<i class="${SHAPES[item.shape]!.some(([r, c]) => r === Math.floor(n / 4) && c === n % 4) ? 'block' : ''}"></i>`).join('')}</span><small>${index + 1}</small>`
        : '<span class="piece-used">✓</span><small>placed</small>';
    });
    for (const action of ['undo', 'end', 'pause']) {
      const button = root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!;
      button.disabled =
        !started ||
        playback ||
        (action === 'undo' ? !app.canUndo || app.paused : state.status === 'over' || app.paused);
    }
    root.querySelector<HTMLButtonElement>('[data-action="replay"]')!.disabled =
      !started || app.replayLog().commands.length === 0;
    overlay.hidden = !phase;
    if (phase !== previousOverlay) {
      overlay.innerHTML =
        phase === 'menu'
          ? `<div role="dialog" aria-modal="true" aria-labelledby="overlay-title"><span class="overlay-symbol">✳</span><p class="eyebrow">WELCOME TO YOUR LITTLE ESCAPE</p><h2 id="overlay-title">A fresh perspective.</h2><p>Fit shapes into the canvas.<br>Clear full lines. Keep the possibilities open.</p><button class="primary" data-action="start">${app.restored && state.status === 'playing' ? 'Continue run' : 'Start playing'} <span>→</span></button><small>No timer. Just you and the next piece.</small></div>`
          : phase === 'paused'
            ? `<div role="dialog" aria-modal="true" aria-labelledby="overlay-title"><span class="overlay-symbol">Ⅱ</span><h2 id="overlay-title">Take your time.</h2><p>Your board will be right here.</p><button class="primary" data-action="resume">Keep playing →</button></div>`
            : phase === 'over'
              ? `<div role="dialog" aria-modal="true" aria-labelledby="overlay-title"><span class="overlay-symbol">✧</span><p class="eyebrow">A LITTLE SPACE, WELL SPENT</p><h2 id="overlay-title">Beautifully placed.</h2><p><strong>${state.score}</strong> points · ${state.lines} lines cleared</p><button class="primary" data-action="restart">A fresh board →</button><button class="text-button" data-action="replay">Replay this run</button></div>`
              : '';
      if (phase) overlay.querySelector<HTMLButtonElement>('button')?.focus();
      previousOverlay = phase;
    }
  }
  async function act(action: string): Promise<void> {
    if (action !== 'replay') stopReplay();
    if (action === 'start' || action === 'resume') {
      started = true;
      app.paused = false;
      if (app.snapshot().status === 'over') app.restart(nextSeed());
    }
    if (action === 'pause') app.paused = true;
    if (action === 'restart') {
      app.restart(nextSeed());
      started = true;
      previousOverlay = '';
      announce('A fresh board is ready.');
    }
    if (action === 'undo') {
      const accepted = await app.commands.execute('move.undo', undefined);
      announce(accepted ? 'Last move undone.' : 'No move to undo.');
    }
    if (action === 'end') {
      app.paused = false;
      await app.commands.execute('run.end', undefined);
      previousOverlay = '';
    }
    if (action === 'help') {
      announce(
        'Select a piece with 1, 2 or 3. Choose an empty anchor cell. Complete rows or columns to clear them. U undoes your last move.',
      );
    }
    if (action === 'replay') {
      stopReplay();
      app.paused = false;
      started = true;
      const log = app.replayLog();
      const driver = new PuzzleDriver(log.seed);
      const player = new ReplayPlayer(log, driver);
      playback = true;
      replayState = driver.model.snapshot();
      announce('Replaying your moves.');
      timer = setInterval(() => {
        if (driver.getTick() < log.commands.length) {
          player.advanceTo(driver.getTick() + 1);
          replayState = driver.model.snapshot();
        } else {
          stopReplay();
          announce('Replay complete. Your board is restored.');
        }
        render();
      }, 180);
    }
    render();
    if (app.notice) announce(app.notice);
  }
  const click = (event: Event) => {
    const target = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!target || target.disabled) return;
    if (target.dataset.action) {
      void act(target.dataset.action);
      return;
    }
    if (target.dataset.slot !== undefined) {
      selected = Number(target.dataset.slot);
      announce(`Piece ${selected + 1} selected. Choose a cell.`);
      render();
    }
    if (target.dataset.cell !== undefined && !playback && started) {
      const index = Number(target.dataset.cell);
      const before = app.snapshot().score;
      void app.commands
        .execute('piece.place', { slot: selected, row: Math.floor(index / 8), col: index % 8 })
        .then((accepted) => {
          hovered = -1;
          announce(
            accepted
              ? `Placed. ${app.snapshot().score - before} points. Your score is ${app.snapshot().score}.`
              : 'That shape needs more room. Try another space.',
          );
          render();
        });
    }
  };
  const hover = (event: Event) => {
    const cell = (event.target as Element).closest<HTMLElement>('[data-cell]');
    if (cell) {
      hovered = Number(cell.dataset.cell);
      render();
    }
  };
  const leave = () => {
    hovered = -1;
    render();
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Tab' && !overlay.hidden) {
      const buttons = [...overlay.querySelectorAll<HTMLButtonElement>('button')];
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (buttons.length) {
        event.preventDefault();
        buttons[(current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]!.focus();
      }
      return;
    }
    if (!started || playback || app.paused || app.snapshot().status === 'over') return;
    if (['1', '2', '3'].includes(event.key)) {
      selected = Number(event.key) - 1;
      render();
    }
    if (event.key.toLowerCase() === 'u') void act('undo');
    if (event.key === 'Escape') void act('pause');
    const deltas: Record<string, number> = {
      ArrowUp: -8,
      ArrowDown: 8,
      ArrowLeft: -1,
      ArrowRight: 1,
    };
    if (event.key in deltas) {
      event.preventDefault();
      cursor = (cursor + deltas[event.key]! + 64) % 64;
      hovered = cursor;
      render();
      board.querySelectorAll<HTMLButtonElement>('button')[cursor]!.focus();
    }
  };
  root.addEventListener('click', click);
  root.addEventListener('keydown', keys);
  board.addEventListener('pointerover', hover);
  board.addEventListener('pointerleave', leave);
  scope.defer(() => {
    root.removeEventListener('click', click);
    root.removeEventListener('keydown', keys);
    board.removeEventListener('pointerover', hover);
    board.removeEventListener('pointerleave', leave);
  });
  render();
  if (app.notice) announce(app.notice);
  return () => scope.dispose();
}
