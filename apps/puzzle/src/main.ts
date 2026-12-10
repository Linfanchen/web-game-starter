import './styles.css';
import { composeResources } from '@wgs/kernel';
import { bindBrowserLifetime } from '@wgs/runtime-core';
import { LocalSaveStore } from '@wgs/persistence';
import { PuzzleApplication } from './application/puzzle-application.js';
import { mountPuzzle } from './presentation/puzzle-view.js';

let store: LocalSaveStore | undefined;
try {
  store = new LocalSaveStore(window.localStorage);
} catch {
  /* Play remains available without storage. */
}
const root = document.querySelector<HTMLElement>('#app')!;
const seed = () => Date.now() >>> 0;
const app = new PuzzleApplication(20261209, store);
const composition = await composeResources((scope) => {
  scope.defer(() => app.commands.clear());
  scope.defer(mountPuzzle(root, app, seed));
});
bindBrowserLifetime({ dispose: composition.dispose, hot: import.meta.hot });
