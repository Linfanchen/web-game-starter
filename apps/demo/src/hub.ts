import './hub.css';

// The library only navigates; each game owns its runtime and resources.
function gameUrl(port: number, productionPath: string): string {
  if (!import.meta.env.DEV) return productionPath;
  const url = new URL(window.location.href);
  url.port = String(port);
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  return url.href;
}
const destinations = {
  puzzle: import.meta.env.VITE_PUZZLE_URL || gameUrl(5174, './puzzle/'),
  tower: import.meta.env.VITE_TOWER_DEFENSE_URL || gameUrl(5175, './tower-defense/'),
};
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-game-link]')) {
  const game = link.dataset.gameLink;
  if (game === 'puzzle' || game === 'tower') link.href = destinations[game];
}

const search = document.querySelector<HTMLInputElement>('input[type="search"]')!;
const filters = [...document.querySelectorAll<HTMLButtonElement>('[data-filter]')];
const cards = [...document.querySelectorAll<HTMLElement>('.game-card')];
const empty = document.querySelector<HTMLElement>('.empty-state')!;
const results = document.querySelector<HTMLElement>('[data-results]')!;
let category = 'all';

function updateResults(): void {
  const query = search.value.trim().toLocaleLowerCase();
  let count = 0;
  for (const card of cards) {
    const matches =
      (category === 'all' || card.dataset.category === category) &&
      (card.dataset.search ?? '').includes(query);
    card.hidden = !matches;
    if (matches) count++;
  }
  empty.hidden = count > 0;
  results.textContent = `找到 ${count} 款游戏`;
  for (const filter of filters) {
    filter.setAttribute('aria-pressed', String(filter.dataset.filter === category));
  }
}
for (const filter of filters) {
  filter.addEventListener('click', () => {
    category = filter.dataset.filter!;
    updateResults();
  });
}
search.addEventListener('input', updateResults);
document.querySelector('[data-reset]')!.addEventListener('click', () => {
  category = 'all';
  search.value = '';
  updateResults();
  search.focus();
});
updateResults();
